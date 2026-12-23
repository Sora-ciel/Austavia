/**
 * What the Linux app's Electron shell allows, decided apart from the shell so
 * it can be tested (test/electronRules.test.js). The same rules src-tauri
 * keeps for the Windows app -- external_links.rs, web_pictures.rs,
 * sign_in_window.rs -- carried over word for word in what they allow.
 * Design: docs/superpowers/specs/2026-12-23-linux-electron-design.md.
 */

function parse(address) {
  try { return new URL(address); } catch { return null; }
}

/** Polar's checkout and portal, and Austavia's release files: the only links opened in the browser. */
function opensInBrowser(address) {
  const url = parse(address);
  if (!url || url.protocol !== 'https:' || url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  return host === 'polar.sh'
    || host.endsWith('.polar.sh')
    || (host === 'github.com' && url.pathname.startsWith('/Sora-ciel/Austavia/releases/'));
}

/** A picture on a website, never anything on this computer. */
function mayFetchPicture(address) {
  const url = parse(address);
  if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  return !(host === 'localhost' || host.endsWith('.localhost') || host === '127.0.0.1' || host === '[::1]' || host === '::1');
}

/** The largest picture fetched from a website. */
const MAX_PICTURE_BYTES = 25 * 1024 * 1024;

/** Whether the sign-in window has reached the handler Google was asked to answer to. */
function isSignInAnswer(address, redirect) {
  if (!redirect || typeof address !== 'string' || !address.startsWith(redirect)) return false;
  const next = address.charAt(redirect.length);
  return next === '' || next === '#' || next === '?';
}

/** The page's file for an app:// address: the build's file, or the index for anything else. */
function pagePath(pathname, exists) {
  const clean = decodeURIComponent(pathname || '/').replace(/\\/g, '/');
  const parts = clean.split('/').filter(part => part && part !== '.' && part !== '..');
  const wanted = parts.join('/');
  return wanted && exists(wanted) ? wanted : 'index.html';
}

module.exports = { opensInBrowser, mayFetchPicture, MAX_PICTURE_BYTES, isSignInAnswer, pagePath };
