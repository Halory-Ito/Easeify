use serde::Serialize;
use std::collections::hash_map::RandomState;
use std::collections::BTreeSet;
use std::fs;
use std::hash::{BuildHasher, Hasher};
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex, OnceLock};
use std::time::{Duration, Instant, UNIX_EPOCH};
use tauri::{
    Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};

const DESKTOP_LYRICS_LABEL: &str = "desktop-lyrics";
const DESKTOP_LYRICS_DEFAULT_WIDTH: f64 = 680.0;
const DESKTOP_LYRICS_DEFAULT_HEIGHT: f64 = 152.0;
const DESKTOP_LYRICS_LOCKED_HOVER_EVENT: &str = "desktop-lyrics:locked-hover";
const DESKTOP_LYRICS_UNLOCK_WIDTH_LOGICAL: f64 = 80.0;
const DESKTOP_LYRICS_UNLOCK_TOP_LOGICAL: f64 = 12.0;
const DESKTOP_LYRICS_UNLOCK_HEIGHT_LOGICAL: f64 = 28.0;
const DESKTOP_LYRICS_UNLOCK_TOLERANCE_LOGICAL: f64 = 2.0;
const DESKTOP_LYRICS_LOCK_POLL_INTERVAL: Duration = Duration::from_millis(50);

struct DesktopLyricsLockState {
    locked: AtomicBool,
    generation: AtomicU64,
}

impl DesktopLyricsLockState {
    fn new() -> Arc<Self> {
        Arc::new(Self {
            locked: AtomicBool::new(false),
            generation: AtomicU64::new(0),
        })
    }

    fn stop(&self) {
        self.generation.fetch_add(1, Ordering::SeqCst);
        self.locked.store(false, Ordering::SeqCst);
    }
}

fn compute_desktop_lyrics_cursor_hit(
    cursor_x: f64,
    cursor_y: f64,
    win_x: i32,
    win_y: i32,
    win_width: u32,
    win_height: u32,
    scale: f64,
) -> Option<(bool, bool)> {
    if scale <= 0.0 || win_width == 0 || win_height == 0 {
        return None;
    }

    let rel_x = (cursor_x - win_x as f64) / scale;
    let rel_y = (cursor_y - win_y as f64) / scale;
    let win_w = win_width as f64 / scale;
    let win_h = win_height as f64 / scale;

    let in_window = rel_x >= 0.0 && rel_x <= win_w && rel_y >= 0.0 && rel_y <= win_h;
    if !in_window {
        return Some((false, false));
    }

    let half_w = DESKTOP_LYRICS_UNLOCK_WIDTH_LOGICAL / 2.0 + DESKTOP_LYRICS_UNLOCK_TOLERANCE_LOGICAL;
    let center_x = win_w / 2.0;
    let unlock_top =
        (DESKTOP_LYRICS_UNLOCK_TOP_LOGICAL - DESKTOP_LYRICS_UNLOCK_TOLERANCE_LOGICAL).max(0.0);
    let unlock_bottom = DESKTOP_LYRICS_UNLOCK_TOP_LOGICAL
        + DESKTOP_LYRICS_UNLOCK_HEIGHT_LOGICAL
        + DESKTOP_LYRICS_UNLOCK_TOLERANCE_LOGICAL;

    let in_unlock_zone = rel_x >= (center_x - half_w)
        && rel_x <= (center_x + half_w)
        && rel_y >= unlock_top
        && rel_y <= unlock_bottom;

    Some((true, in_unlock_zone))
}

fn evaluate_desktop_lyrics_cursor(win: &tauri::WebviewWindow) -> Option<(bool, bool)> {
    if !win.is_visible().unwrap_or(false) {
        return Some((false, false));
    }
    let cursor = win.cursor_position().ok()?;
    let pos = win.inner_position().ok()?;
    let size = win.inner_size().ok()?;
    let scale = win.scale_factor().ok()?;
    compute_desktop_lyrics_cursor_hit(
        cursor.x,
        cursor.y,
        pos.x,
        pos.y,
        size.width,
        size.height,
        scale,
    )
}

fn apply_desktop_lyrics_lock_state(
    app: &tauri::AppHandle,
    state: &Arc<DesktopLyricsLockState>,
    locked: bool,
) -> Result<(), String> {
    let generation = state.generation.fetch_add(1, Ordering::SeqCst) + 1;
    let Some(win) = app.get_webview_window(DESKTOP_LYRICS_LABEL) else {
        state.locked.store(false, Ordering::SeqCst);
        return Ok(());
    };

    state.locked.store(locked, Ordering::SeqCst);
    win.set_ignore_cursor_events(locked)
        .map_err(|err| format!("更新桌面歌词锁定状态失败: {err}"))?;

    if !locked {
        let _ = app.emit_to(DESKTOP_LYRICS_LABEL, DESKTOP_LYRICS_LOCKED_HOVER_EVENT, false);
        return Ok(());
    }

    let app_handle = app.clone();
    let state_clone = state.clone();
    std::thread::spawn(move || {
        let mut prev_hover = false;
        let mut prev_ignoring = true;

        while state_clone.locked.load(Ordering::SeqCst)
            && state_clone.generation.load(Ordering::SeqCst) == generation
        {
            let Some(win) = app_handle.get_webview_window(DESKTOP_LYRICS_LABEL) else {
                break;
            };

            if let Some((in_window, in_unlock_zone)) = evaluate_desktop_lyrics_cursor(&win) {
                if state_clone.generation.load(Ordering::SeqCst) != generation {
                    break;
                }

                if in_window != prev_hover {
                    prev_hover = in_window;
                    let _ = app_handle.emit_to(
                        DESKTOP_LYRICS_LABEL,
                        DESKTOP_LYRICS_LOCKED_HOVER_EVENT,
                        in_window,
                    );
                }

                let desired_ignoring = !in_unlock_zone;
                if desired_ignoring != prev_ignoring {
                    prev_ignoring = desired_ignoring;
                    let _ = win.set_ignore_cursor_events(desired_ignoring);
                }
            }

            std::thread::sleep(DESKTOP_LYRICS_LOCK_POLL_INTERVAL);
        }
    });

    Ok(())
}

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

fn is_bounds_visible_on_any_monitor(
    app: &tauri::AppHandle,
    x: i32,
    y: i32,
    width: u32,
    height: u32,
) -> bool {
    let Ok(monitors) = app.available_monitors() else {
        return false;
    };
    let w = width as i32;
    let h = height as i32;
    monitors.into_iter().any(|monitor| {
        let pos = monitor.position();
        let size = monitor.size();
        let mx1 = pos.x;
        let my1 = pos.y;
        let mx2 = pos.x + size.width as i32;
        let my2 = pos.y + size.height as i32;
        let overlap_x = (x + w).min(mx2) - x.max(mx1);
        let overlap_y = (y + h).min(my2) - y.max(my1);
        overlap_x >= 80 && overlap_y >= 40
    })
}

fn default_desktop_lyrics_position(
    app: &tauri::AppHandle,
    width_logical: f64,
    height_logical: f64,
) -> Option<(f64, f64)> {
    let monitor = app.primary_monitor().ok().flatten()?;
    let scale = monitor.scale_factor();
    let pos = monitor.position();
    let size = monitor.size();
    let mon_x = pos.x as f64 / scale;
    let mon_y = pos.y as f64 / scale;
    let mon_w = size.width as f64 / scale;
    let mon_h = size.height as f64 / scale;
    let x = mon_x + (mon_w - width_logical) / 2.0;
    let y = mon_y + mon_h - height_logical - 84.0;
    Some((x, y))
}

#[tauri::command]
async fn open_desktop_lyrics_window(
    app: tauri::AppHandle,
    lock_state: tauri::State<'_, Arc<DesktopLyricsLockState>>,
    x: Option<i32>,
    y: Option<i32>,
    width: Option<u32>,
    height: Option<u32>,
    locked: Option<bool>,
) -> Result<(), String> {
    let is_locked = locked.unwrap_or(false);

    if let Some(existing) = app.get_webview_window(DESKTOP_LYRICS_LABEL) {
        let _ = existing.show();
        apply_desktop_lyrics_lock_state(&app, lock_state.inner(), is_locked)?;
        if !is_locked {
            let _ = existing.set_focus();
        }
        return Ok(());
    }

    let mut builder = WebviewWindowBuilder::new(
        &app,
        DESKTOP_LYRICS_LABEL,
        WebviewUrl::App("desktop-lyrics".into()),
    )
    .title("Easeify 桌面歌词")
    .inner_size(DESKTOP_LYRICS_DEFAULT_WIDTH, DESKTOP_LYRICS_DEFAULT_HEIGHT)
    .min_inner_size(360.0, 96.0)
    .decorations(false)
    .transparent(true)
    .always_on_top(true)
    .skip_taskbar(true)
    .shadow(false)
    .resizable(true)
    .visible(false);

    let has_valid_saved = match (x, y, width, height) {
        (Some(sx), Some(sy), Some(sw), Some(sh))
            if sw >= 280 && sh >= 72 && is_bounds_visible_on_any_monitor(&app, sx, sy, sw, sh) =>
        {
            true
        }
        _ => false,
    };

    if !has_valid_saved {
        if let Some((dx, dy)) = default_desktop_lyrics_position(
            &app,
            DESKTOP_LYRICS_DEFAULT_WIDTH,
            DESKTOP_LYRICS_DEFAULT_HEIGHT,
        ) {
            builder = builder.position(dx, dy);
        }
    }

    let window = builder
        .build()
        .map_err(|err| format!("创建桌面歌词窗口失败: {err}"))?;

    if has_valid_saved {
        if let (Some(sx), Some(sy), Some(sw), Some(sh)) = (x, y, width, height) {
            let _ = window.set_size(PhysicalSize::new(sw, sh));
            let _ = window.set_position(PhysicalPosition::new(sx, sy));
        }
    }

    let app_handle = app.clone();
    let lock_state_for_destroy = lock_state.inner().clone();
    window.on_window_event(move |event| {
        if let WindowEvent::Destroyed = event {
            lock_state_for_destroy.stop();
            let _ = app_handle.emit_to("main", "desktop-lyrics:closed", ());
        }
    });

    window
        .show()
        .map_err(|err| format!("显示桌面歌词窗口失败: {err}"))?;

    apply_desktop_lyrics_lock_state(&app, lock_state.inner(), is_locked)?;

    Ok(())
}

#[tauri::command]
async fn close_desktop_lyrics_window(
    app: tauri::AppHandle,
    lock_state: tauri::State<'_, Arc<DesktopLyricsLockState>>,
) -> Result<(), String> {
    lock_state.stop();
    if let Some(win) = app.get_webview_window(DESKTOP_LYRICS_LABEL) {
        win.close()
            .map_err(|err| format!("关闭桌面歌词窗口失败: {err}"))?;
    }
    Ok(())
}

#[tauri::command]
async fn set_desktop_lyrics_locked(
    app: tauri::AppHandle,
    lock_state: tauri::State<'_, Arc<DesktopLyricsLockState>>,
    locked: bool,
) -> Result<(), String> {
    apply_desktop_lyrics_lock_state(&app, lock_state.inner(), locked)?;
    let _ = app.emit("desktop-lyrics:lock-changed", locked);
    Ok(())
}

#[tauri::command]
async fn is_desktop_lyrics_open(app: tauri::AppHandle) -> Result<bool, String> {
    Ok(app.get_webview_window(DESKTOP_LYRICS_LABEL).is_some())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let sidecar = NodeSidecarState::new(ServerStatus::Starting);
    let sidecar_for_setup = sidecar.clone();
    let sidecar_for_exit = sidecar.clone();
    let desktop_lyrics_lock = DesktopLyricsLockState::new();
    let desktop_lyrics_lock_for_exit = desktop_lyrics_lock.clone();

    let app = tauri::Builder::default()
        .manage(sidecar)
        .manage(desktop_lyrics_lock)
        .setup(move |app| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.center();
                let app_handle = app.handle().clone();
                window.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { .. } | WindowEvent::Destroyed = event {
                        if let Some(lyrics_win) =
                            app_handle.get_webview_window(DESKTOP_LYRICS_LABEL)
                        {
                            let _ = lyrics_win.close();
                        }
                    }
                });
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
            open_external_url,
            open_desktop_lyrics_window,
            close_desktop_lyrics_window,
            set_desktop_lyrics_locked,
            is_desktop_lyrics_open
        ])
        .build(tauri::generate_context!())
        .expect("error while building Easeify");

    app.run(move |_app_handle, event| {
        if let tauri::RunEvent::Exit = event {
            desktop_lyrics_lock_for_exit.stop();
            sidecar_for_exit.shutdown();
        }
    });
}

#[cfg(test)]
mod tests {
    use super::compute_desktop_lyrics_cursor_hit;

    #[test]
    fn detects_window_hover_and_unlock_hotzone_across_dpi_scales() {
        // Logical 680x152 window at (100, 200) on 150% DPI (physical 1020x228).
        let scale = 1.5;
        let win_x = 150;
        let win_y = 300;
        let win_w = 1020;
        let win_h = 228;

        // Outside the window.
        assert_eq!(
            compute_desktop_lyrics_cursor_hit(100.0, 350.0, win_x, win_y, win_w, win_h, scale),
            Some((false, false))
        );

        // Over the lyrics body (logical center y = 90) -> hovered, but still click-through.
        assert_eq!(
            compute_desktop_lyrics_cursor_hit(
                win_x as f64 + 340.0 * scale,
                win_y as f64 + 90.0 * scale,
                win_x,
                win_y,
                win_w,
                win_h,
                scale,
            ),
            Some((true, false))
        );

        // Directly over the top-center unlock button (logical x = 340, y = 26).
        assert_eq!(
            compute_desktop_lyrics_cursor_hit(
                win_x as f64 + 340.0 * scale,
                win_y as f64 + 26.0 * scale,
                win_x,
                win_y,
                win_w,
                win_h,
                scale,
            ),
            Some((true, true))
        );

        // Top-right corner inside the window (outside the centered unlock button).
        assert_eq!(
            compute_desktop_lyrics_cursor_hit(
                win_x as f64 + 620.0 * scale,
                win_y as f64 + 26.0 * scale,
                win_x,
                win_y,
                win_w,
                win_h,
                scale,
            ),
            Some((true, false))
        );
    }

    #[test]
    fn supports_negative_secondary_monitor_coordinates() {
        let win_x = -800;
        let win_y = 100;
        assert_eq!(
            compute_desktop_lyrics_cursor_hit(-800.0 + 340.0, 126.0, win_x, win_y, 680, 152, 1.0),
            Some((true, true))
        );
        assert_eq!(
            compute_desktop_lyrics_cursor_hit(-800.0 + 100.0, 126.0, win_x, win_y, 680, 152, 1.0),
            Some((true, false))
        );
    }
}
