//! Files slid into the window from the file manager, on Linux.
//!
//! Reported 2026-12-08: pictures could not be slid into a folder on the Linux
//! app. WebKitGTK gives the page a drop whose file list is empty (WebKit bug
//! 323277, from 2.52 on), so nothing the page does can get at them. On Linux
//! the window takes file drops itself instead (`drag_drop_enabled`, set where
//! the window is made, in lib.rs) and this tells the page which paths landed
//! where, as `files-dropped`. The page reads each one with
//! `read_dropped_file` and places it as it places a browser's drop
//! (src/utils/fileDrops.js, App.svelte placeDroppedFiles).
//!
//! Only drags that carry files are taken: wry steps in when the drag has a
//! list of file paths and leaves every other drag to the page, so pictures
//! moved inside a note are untouched.
//!
//! `read_dropped_file` reads only a path from the last drop. The page could
//! otherwise ask for any file on the computer by name, and nothing it does
//! needs more than what was just dropped on it.

use std::{collections::HashSet, path::PathBuf, sync::Mutex};
use tauri::{DragDropEvent, Emitter, WebviewWindow, WindowEvent};

/// The paths of the last drop: the only ones `read_dropped_file` reads.
#[derive(Default)]
pub struct Dropped(Mutex<HashSet<PathBuf>>);

#[derive(Clone, serde::Serialize)]
struct FilesDropped {
  paths: Vec<String>,
  x: f64,
  y: f64,
}

/// Remembers each drop on `window` and tells its page.
pub fn watch(window: &WebviewWindow, dropped: &'static Dropped) {
  let target = window.clone();
  window.on_window_event(move |event| {
    if let WindowEvent::DragDrop(DragDropEvent::Drop { paths, position }) = event {
      if let Ok(mut remembered) = dropped.0.lock() {
        remembered.clear();
        remembered.extend(paths.iter().cloned());
      }
      let _ = target.emit_to(
        target.label(),
        "files-dropped",
        FilesDropped {
          paths: paths.iter().map(|p| p.to_string_lossy().into_owned()).collect(),
          x: position.x,
          y: position.y,
        },
      );
    }
  });
}

/// One file of the last drop, as bytes.
#[tauri::command]
pub fn read_dropped_file(
  path: String,
  dropped: tauri::State<'_, &'static Dropped>,
) -> Result<tauri::ipc::Response, String> {
  let path = PathBuf::from(path);
  let allowed = dropped.0.lock().map_err(|e| e.to_string())?.contains(&path);
  if !allowed {
    return Err("only a file that was just dropped can be read".into());
  }
  std::fs::read(&path).map(tauri::ipc::Response::new).map_err(|e| e.to_string())
}
