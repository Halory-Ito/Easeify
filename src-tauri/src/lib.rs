use serde::Serialize;
use std::collections::hash_map::RandomState;
use std::collections::BTreeSet;
use std::fs;
use std::hash::{BuildHasher, Hasher};
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Condvar, Mutex, OnceLock};
use std::time::{Duration, Instant, UNIX_EPOCH};
use tauri::Manager;

const SUPPORTED_EXTENSIONS: &[&str] = &[
    "mp3", "flac", "wav", "m4a", "aac", "ogg", "opus", "aiff", "aif", "wma", "webm", "alac", "lrc",
];

static SYSTEM_FONTS_CACHE: OnceLock<Vec<String>> = OnceLock::new();

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct LocalServerConfig {
    base_url: String,
    token: String,
}

#[derive(Clone)]
enum ServerStatus {
    Disabled,
    Starting,
    Ready(LocalServerConfig),
    Failed(String),
}

struct NodeSidecarState {
    status: Mutex<ServerStatus>,
    ready_signal: Condvar,
    child: Mutex<Option<Child>>,
}

impl NodeSidecarState {
    fn new(initial: ServerStatus) -> Arc<Self> {
        Arc::new(Self {
            status: Mutex::new(initial),
            ready_signal: Condvar::new(),
            child: Mutex::new(None),
        })
    }

    fn set_status(&self, next: ServerStatus) {
        if let Ok(mut guard) = self.status.lock() {
            *guard = next;
            self.ready_signal.notify_all();
        }
    }

    fn wait_ready(&self, timeout: Duration) -> Result<Option<LocalServerConfig>, String> {
        let mut guard = self.status.lock().map_err(|_| "服务状态锁异常".to_string())?;
        let deadline = Instant::now() + timeout;
        loop {
            match &*guard {
                ServerStatus::Disabled => return Ok(None),
                ServerStatus::Ready(cfg) => return Ok(Some(cfg.clone())),
                ServerStatus::Failed(err) => return Err(err.clone()),
                ServerStatus::Starting => {
                    let remaining = deadline.saturating_duration_since(Instant::now());
                    if remaining.is_zero() {
                        return Err("内置 Node 服务启动超时".to_string());
                    }
                    let (next_guard, wait_res) = self
                        .ready_signal
                        .wait_timeout(guard, remaining)
                        .map_err(|_| "等待内置服务时锁异常".to_string())?;
                    guard = next_guard;
                    if wait_res.timed_out() && matches!(*guard, ServerStatus::Starting) {
                        return Err("内置 Node 服务启动超时".to_string());
                    }
                }
            }
        }
    }

    fn shutdown(&self) {
        if let Ok(mut guard) = self.child.lock() {
            if let Some(mut child) = guard.take() {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    }
}

fn generate_server_token() -> String {
    let mut token = String::with_capacity(64);
    for round in 0..4u64 {
        let state = RandomState::new();
        let mut hasher = state.build_hasher();
        hasher.write_u64(round);
        hasher.write_u32(std::process::id());
        let nanos = std::time::SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos();
        hasher.write_u128(nanos);
        token.push_str(&format!("{:016x}", hasher.finish()));
    }
    token
}

fn resolve_bundled_node_binary() -> Option<PathBuf> {
    let exe_dir = std::env::current_exe().ok()?.parent()?.to_path_buf();
    let bin_name = if cfg!(target_os = "windows") {
        "easeify-node.exe"
    } else {
        "easeify-node"
    };
    let direct = exe_dir.join(bin_name);
    if direct.is_file() {
        return Some(direct);
    }
    None
}

fn resolve_bundled_server_entry(app: &tauri::App) -> Option<PathBuf> {
    let resource_dir = app.path().resource_dir().ok()?;
    let candidates = [
        resource_dir.join("server").join("entry.mjs"),
        resource_dir
            .join("resources")
            .join("server")
            .join("entry.mjs"),
    ];
    candidates.into_iter().find(|path| path.is_file())
}

fn spawn_bundled_node_server(app: &tauri::App, sidecar: Arc<NodeSidecarState>) {
    // In `tauri dev`, Vite dev server (`devUrl`) already serves `/_serverFn/*`.
    if cfg!(debug_assertions) {
        sidecar.set_status(ServerStatus::Disabled);
        return;
    }

    let Some(node_bin) = resolve_bundled_node_binary() else {
        sidecar.set_status(ServerStatus::Failed(
            "未找到内置 Node 运行时（easeify-node）".to_string(),
        ));
        return;
    };

    let Some(entry_path) = resolve_bundled_server_entry(app) else {
        sidecar.set_status(ServerStatus::Failed(
            "未找到内置服务端入口（server/entry.mjs）".to_string(),
        ));
        return;
    };

    let Some(server_dir) = entry_path.parent().map(Path::to_path_buf) else {
        sidecar.set_status(ServerStatus::Failed("服务端目录路径无效".to_string()));
        return;
    };

    let token = generate_server_token();
    let mut cmd = Command::new(&node_bin);
    cmd.arg(&entry_path)
        .current_dir(&server_dir)
        .env("EASEIFY_SERVER_TOKEN", &token)
        .env("NODE_ENV", "production")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::inherit());

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let mut child = match cmd.spawn() {
        Ok(child) => child,
        Err(err) => {
            sidecar.set_status(ServerStatus::Failed(format!(
                "启动内置 Node 服务失败: {err}"
            )));
            return;
        }
    };

    let stdout = match child.stdout.take() {
        Some(stdout) => stdout,
        None => {
            let _ = child.kill();
            sidecar.set_status(ServerStatus::Failed("无法读取内置服务输出流".to_string()));
            return;
        }
    };

    if let Ok(mut guard) = sidecar.child.lock() {
        *guard = Some(child);
    }

    std::thread::spawn(move || {
        let mut reader = BufReader::new(stdout);
        let mut line = String::new();
        loop {
            line.clear();
            match reader.read_line(&mut line) {
                Ok(0) => {
                    sidecar.set_status(ServerStatus::Failed(
                        "内置 Node 服务在就绪前意外退出".to_string(),
                    ));
                    break;
                }
                Ok(_) => {
                    let trimmed = line.trim();
                    if let Some(port_str) = trimmed.strip_prefix("EASEIFY_SERVER_PORT=") {
                        if let Ok(port) = port_str.parse::<u16>() {
                            sidecar.set_status(ServerStatus::Ready(LocalServerConfig {
                                base_url: format!("http://127.0.0.1:{port}"),
                                token: token.clone(),
                            }));
                            // Continue draining stdout so the child process never blocks on a full pipe.
                            loop {
                                line.clear();
                                match reader.read_line(&mut line) {
                                    Ok(0) | Err(_) => break,
                                    Ok(_) => {}
                                }
                            }
                            break;
                        }
                    }
                }
                Err(err) => {
                    sidecar.set_status(ServerStatus::Failed(format!(
                        "读取内置 Node 服务状态失败: {err}"
                    )));
                    break;
                }
            }
        }
    });
}

#[tauri::command]
async fn get_local_server_config(
    state: tauri::State<'_, Arc<NodeSidecarState>>,
) -> Result<Option<LocalServerConfig>, String> {
    let sidecar = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || sidecar.wait_ready(Duration::from_secs(15)))
        .await
        .map_err(|err| format!("查询内置服务状态失败: {err}"))?
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ScannedFileEntry {
    path: String,
    name: String,
    relative_path: String,
    size: u64,
    last_modified_ms: u64,
}

fn is_supported_file(path: &Path) -> bool {
    path.extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| SUPPORTED_EXTENSIONS.contains(&ext.to_ascii_lowercase().as_str()))
        .unwrap_or(false)
}

fn walk_dir(root: &Path, current: &Path, out: &mut Vec<ScannedFileEntry>) {
    let Ok(entries) = fs::read_dir(current) else {
        return;
    };

    for entry in entries.flatten() {
        let path = entry.path();
        let Ok(file_type) = entry.file_type() else {
            continue;
        };

        if file_type.is_dir() {
            walk_dir(root, &path, out);
            continue;
        }

        if !file_type.is_file() || !is_supported_file(&path) {
            continue;
        }

        let Ok(metadata) = entry.metadata() else {
            continue;
        };

        let name = path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or_default()
            .to_string();

        let relative_path = path
            .strip_prefix(root)
            .ok()
            .map(|p| p.to_string_lossy().replace('\\', "/"))
            .unwrap_or_else(|| name.clone());

        let last_modified_ms = metadata
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);

        out.push(ScannedFileEntry {
            path: path.to_string_lossy().to_string(),
            name,
            relative_path,
            size: metadata.len(),
            last_modified_ms,
        });
    }
}

#[tauri::command]
async fn scan_music_folder(dir_path: String) -> Result<Vec<ScannedFileEntry>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = Path::new(&dir_path);
        if !root.exists() || !root.is_dir() {
            return Err("目录不存在或无法访问".to_string());
        }
        let mut results = Vec::new();
        walk_dir(root, root, &mut results);
        Ok(results)
    })
    .await
    .map_err(|err| format!("后台扫描任务失败: {err}"))?
}

#[tauri::command]
async fn read_local_file_bytes(file_path: String) -> Result<tauri::ipc::Response, String> {
    let bytes = tauri::async_runtime::spawn_blocking(move || {
        fs::read(&file_path).map_err(|err| format!("读取本地文件失败: {err}"))
    })
    .await
    .map_err(|err| format!("后台读取任务失败: {err}"))??;

    Ok(tauri::ipc::Response::new(bytes))
}

#[tauri::command]
async fn list_system_fonts() -> Result<Vec<String>, String> {
    if let Some(cached) = SYSTEM_FONTS_CACHE.get() {
        return Ok(cached.clone());
    }

    let fonts = tauri::async_runtime::spawn_blocking(|| {
        let mut db = fontdb::Database::new();
        db.load_system_fonts();

        let mut families = BTreeSet::new();
        for face in db.faces() {
            for (name, _) in &face.families {
                let trimmed = name.trim();
                if !trimmed.is_empty() && !trimmed.starts_with('@') {
                    families.insert(trimmed.to_string());
                }
            }
        }
        families.into_iter().collect::<Vec<String>>()
    })
    .await
    .map_err(|err| format!("读取系统字体失败: {err}"))?;

    let _ = SYSTEM_FONTS_CACHE.set(fonts.clone());
    Ok(fonts)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SavedFileResult {
    path: String,
    size: u64,
    last_modified_ms: u64,
}

fn is_safe_single_segment(name: &str) -> bool {
    let trimmed = name.trim();
    !trimmed.is_empty()
        && trimmed != "."
        && trimmed != ".."
        && !trimmed.contains(':')
        && !trimmed.contains('/')
        && !trimmed.contains('\\')
}

#[tauri::command]
async fn save_file_in_folder(
    dir_path: String,
    sub_dir: Option<String>,
    file_name: String,
    bytes: Vec<u8>,
) -> Result<SavedFileResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if !is_safe_single_segment(&file_name) {
            return Err("文件名不合法".to_string());
        }
        let root = Path::new(&dir_path);
        if !root.exists() || !root.is_dir() {
            return Err("目标目录不存在或无法访问".to_string());
        }

        let root = root.canonicalize().map_err(|err| format!("读取下载目录失败: {err}"))?;
        let mut target_dir = root.clone();
        if let Some(sub) = sub_dir.as_deref().filter(|s| !s.is_empty()) {
            let parts: Vec<_> = sub.split('/').collect();
            if !parts.iter().all(|part| is_safe_single_segment(part)) {
                return Err("下载子目录名称不合法".to_string());
            }
            for part in parts {
                let nested = target_dir.join(part.trim());
                fs::create_dir_all(&nested).map_err(|err| format!("创建下载目录失败: {err}"))?;
                target_dir = nested.canonicalize().map_err(|err| format!("读取子目录失败: {err}"))?;
                if !target_dir.starts_with(&root) {
                    return Err("子目录超出下载目录".to_string());
                }
            }
        }

        let full_path = target_dir.join(file_name.trim());
        fs::write(&full_path, &bytes).map_err(|err| format!("写入文件失败: {err}"))?;

        let metadata = fs::metadata(&full_path).ok();
        let last_modified_ms = metadata
            .as_ref()
            .and_then(|m| m.modified().ok())
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);
        let size = metadata.map(|m| m.len()).unwrap_or(bytes.len() as u64);

        Ok(SavedFileResult {
            path: full_path.to_string_lossy().to_string(),
            size,
            last_modified_ms,
        })
    })
    .await
    .map_err(|err| format!("保存文件任务失败: {err}"))?
}

#[tauri::command]
async fn reveal_in_folder(file_path: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let path = Path::new(&file_path);
        if !path.exists() {
            return Err("文件不存在或已被移动".to_string());
        }

        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            let normalized = path.to_string_lossy().replace('/', "\\");
            let escaped = normalized.replace('"', "");
            Command::new("explorer")
                .raw_arg(format!("/select,\"{escaped}\""))
                .spawn()
                .map_err(|err| format!("无法打开资源管理器: {err}"))?;
        }

        #[cfg(target_os = "macos")]
        {
            Command::new("open")
                .args(["-R", &file_path])
                .spawn()
                .map_err(|err| format!("无法打开访达: {err}"))?;
        }

        #[cfg(all(unix, not(target_os = "macos")))]
        {
            let target_dir = path.parent().unwrap_or(path);
            Command::new("xdg-open")
                .arg(target_dir)
                .spawn()
                .map_err(|err| format!("无法打开文件管理器: {err}"))?;
        }

        Ok(())
    })
    .await
    .map_err(|err| format!("打开目录任务失败: {err}"))?
}

#[tauri::command]
async fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim().to_string();
    let is_http = trimmed.starts_with("https://") || trimmed.starts_with("http://");
    if !is_http || trimmed.chars().any(|ch| ch.is_whitespace() || ch.is_control()) {
        return Err("仅支持打开合法的 HTTP/HTTPS 链接".to_string());
    }

    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(target_os = "windows")]
        {
            Command::new("rundll32")
                .args(["url.dll,FileProtocolHandler", &trimmed])
                .spawn()
                .map_err(|err| format!("无法打开外部链接: {err}"))?;
        }

        #[cfg(target_os = "macos")]
        {
            Command::new("open")
                .arg(&trimmed)
                .spawn()
                .map_err(|err| format!("无法打开外部链接: {err}"))?;
        }

        #[cfg(all(unix, not(target_os = "macos")))]
        {
            Command::new("xdg-open")
                .arg(&trimmed)
                .spawn()
                .map_err(|err| format!("无法打开外部链接: {err}"))?;
        }

        Ok(())
    })
    .await
    .map_err(|err| format!("打开外部链接任务失败: {err}"))?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let sidecar = NodeSidecarState::new(ServerStatus::Starting);
    let sidecar_for_setup = sidecar.clone();
    let sidecar_for_exit = sidecar.clone();

    let app = tauri::Builder::default()
        .manage(sidecar)
        .setup(move |app| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.center();
            }
            spawn_bundled_node_server(app, sidecar_for_setup);
            Ok(())
        })
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            get_local_server_config,
            scan_music_folder,
            read_local_file_bytes,
            save_file_in_folder,
            list_system_fonts,
            reveal_in_folder,
            open_external_url
        ])
        .build(tauri::generate_context!())
        .expect("error while building Easeify");

    app.run(move |_app_handle, event| {
        if let tauri::RunEvent::Exit = event {
            sidecar_for_exit.shutdown();
        }
    });
}
