//! A picture from a website, fetched by the app itself for the copy kept
//! beside its link (asked 2026-12-19; src/utils/webPictures.js and
//! docs/superpowers/specs/2026-12-19-web-pictures-design.md).
//!
//! The page cannot fetch it: sites such as Pinterest do not let another page
//! read their pictures (no Access-Control-Allow-Origin), which is a rule of
//! the browser, not of the site. The app, outside the page, is not bound by
//! it. Only web addresses, only pictures, and not more than MAX_BYTES.

use tauri::Url;

const MAX_BYTES: u64 = 25 * 1024 * 1024;

fn is_allowed(url: &Url) -> bool {
  if !matches!(url.scheme(), "http" | "https") || !url.username().is_empty() || url.password().is_some() {
    return false;
  }
  match url.host_str() {
    Some(host) => {
      let host = host.to_ascii_lowercase();
      !(host == "localhost" || host.ends_with(".localhost") || host == "127.0.0.1" || host == "[::1]")
    }
    None => false,
  }
}

#[tauri::command]
pub fn fetch_web_picture(url: String) -> Result<tauri::ipc::Response, String> {
  let parsed: Url = url.parse().map_err(|e| format!("not an address: {e}"))?;
  if !is_allowed(&parsed) {
    return Err("only pictures on websites can be fetched".into());
  }
  let mut response = ureq::get(parsed.as_str())
    .call()
    .map_err(|e| format!("could not fetch the picture: {e}"))?;
  let kind = response
    .headers()
    .get("content-type")
    .and_then(|v| v.to_str().ok())
    .unwrap_or("")
    .to_ascii_lowercase();
  if !kind.starts_with("image/") {
    return Err(format!("not a picture ({kind})"));
  }
  let bytes = response
    .body_mut()
    .with_config()
    .limit(MAX_BYTES)
    .read_to_vec()
    .map_err(|e| format!("could not read the picture: {e}"))?;
  Ok(tauri::ipc::Response::new(bytes))
}

#[cfg(test)]
mod tests {
  use super::*;

  fn allowed(address: &str) -> bool {
    address.parse::<Url>().map(|u| is_allowed(&u)).unwrap_or(false)
  }

  #[test]
  fn pictures_on_websites_are_allowed() {
    assert!(allowed("https://i.pinimg.com/736x/aa/bb/cc/test.jpg"));
    assert!(allowed("http://example.com/a.png"));
  }

  #[test]
  fn nothing_on_this_computer_is() {
    assert!(!allowed("file:///etc/passwd"));
    assert!(!allowed("http://localhost:5174/x.png"));
    assert!(!allowed("http://127.0.0.1/x.png"));
    assert!(!allowed("https://user:pass@example.com/a.png"));
  }
}
