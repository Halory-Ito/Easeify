use serde::Serialize;
use std::collections::BTreeSet;
use std::fs;
use std::path::Path;
use std::process::Command;
use std::sync::OnceLock;
use std::time::UNIX_EPOCH;
use tauri::Manager;

const SUPPORTED_EXTENSIONS: &[&str] = &[
    "mp3", "flac", "wav", "m4a", "aac", "ogg", "opus", "aiff", "aif", "wma", "webm", "alac", "lrc",
];

static SYSTEM_FONTS_CACHE: OnceLock<Vec<String>> = OnceLock::new();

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

        let target_dir = if let Some(sub) = sub_dir.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            if !is_safe_single_segment(sub) {
                return Err("专辑文件夹名称不合法".to_string());
            }
            let nested = root.join(sub);
            fs::create_dir_all(&nested).map_err(|err| format!("创建专辑目录失败: {err}"))?;
            nested
        } else {
            root.to_path_buf()
        };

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
    tauri::Builder::default()
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.center();
            }
            Ok(())
        })
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            scan_music_folder,
            read_local_file_bytes,
            save_file_in_folder,
            list_system_fonts,
            reveal_in_folder,
            open_external_url
        ])
        .run(tauri::generate_context!())
        .expect("error while running Easeify");
}
