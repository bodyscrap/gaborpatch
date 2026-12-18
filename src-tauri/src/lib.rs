use std::fs;
use std::io;
use std::path::Path;
use tauri::Manager;

fn read_settings(path: &Path) -> io::Result<Option<String>> {
    match fs::read_to_string(path) {
        Ok(contents) => Ok(Some(contents)),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
}

fn write_settings(path: &Path, settings: &str) -> io::Result<()> {
    let directory = path
        .parent()
        .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidInput, "設定フォルダーがありません"))?;
    fs::create_dir_all(directory)?;
    let temporary_path = path.with_extension("json.tmp");
    fs::write(&temporary_path, settings)?;
    fs::rename(temporary_path, path)?;
    Ok(())
}

#[tauri::command]
fn load_game_settings(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let path = app
        .path()
        .app_config_dir()
        .map_err(|error| error.to_string())?
        .join("settings.json");
    read_settings(&path).map_err(|error| format!("{}: {}", path.display(), error))
}

#[tauri::command]
fn save_game_settings(app: tauri::AppHandle, settings: String) -> Result<(), String> {
    let path = app
        .path()
        .app_config_dir()
        .map_err(|error| error.to_string())?
        .join("settings.json");
    write_settings(&path, &settings).map_err(|error| format!("{}: {}", path.display(), error))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            load_game_settings,
            save_game_settings
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn settings_file_is_created_and_replaced() {
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let directory = std::env::temp_dir().join(format!(
            "gaborpatch-settings-{}-{unique}",
            std::process::id()
        ));
        let path = directory.join("settings.json");
        assert!(read_settings(&path).unwrap().is_none());
        write_settings(&path, "{\"gridSize\":4}").unwrap();
        assert_eq!(
            read_settings(&path).unwrap().as_deref(),
            Some("{\"gridSize\":4}")
        );
        write_settings(&path, "{\"gridSize\":20}").unwrap();
        assert_eq!(
            read_settings(&path).unwrap().as_deref(),
            Some("{\"gridSize\":20}")
        );
        fs::remove_file(&path).unwrap();
        fs::remove_dir(&directory).unwrap();
    }
}
