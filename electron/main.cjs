/**
 * The Linux app's shell: the same web app as the Windows app, in Chromium
 * rather than WebKitGTK (asked 2026-12-23; design:
 * docs/superpowers/specs/2026-12-23-linux-electron-design.md). It acts; what
 * it allows is decided in rules.cjs. The page reaches it through preload.cjs,
 * by the command and event names src-tauri uses.
 *
 * A second desktop shell kept on purpose: Windows stays on Tauri, which has
 * no Chromium outside an alpha (PENDING 3b).
 */
const { app, BrowserWindow, ipcMain, protocol, net, shell, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { opensInBrowser, mayFetchPicture, MAX_PICTURE_BYTES, isSignInAnswer, pagePath } = require('./rules.cjs');

const DIST = path.join(__dirname, 'dist');
const ORIGIN = 'app://austavia';
const SIGN_IN_EVENT = 'sign-in-window'; // SIGN_IN_EVENT in src/utils/desktopSignIn.js

// The page's own address: secure, with fetch and storage, like https.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }
]);

let main = null;

// One Austavia at a time: a second launch brings the first forward.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!main) return;
    if (main.isMinimized()) main.restore();
    main.focus();
  });
  app.whenReady().then(start);
}

function start() {
  protocol.handle('app', request => {
    const { pathname } = new URL(request.url);
    const file = pagePath(pathname, wanted => fs.existsSync(path.join(DIST, wanted)));
    return net.fetch(pathToFileURL(path.join(DIST, file)).toString());
  });

  // A save from the page goes straight into Downloads, as the page expects
  // (utils/fileDelivery.js), with a new name rather than over another file.
  session.defaultSession.on('will-download', (_event, item) => {
    const folder = app.getPath('downloads');
    const { name, ext } = path.parse(item.getFilename() || 'download');
    let target = path.join(folder, name + ext);
    for (let n = 1; fs.existsSync(target); n += 1) target = path.join(folder, `${name} (${n})${ext}`);
    item.setSavePath(target);
  });

  main = new BrowserWindow({
    width: 1280,
    height: 820,
    title: app.getName(),
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: true
    }
  });
  main.setMenuBarVisibility(false);

  // The page never becomes another site: any link that would take it away
  // opens nowhere, and a new window is refused. Links meant for the browser
  // go through open_in_browser.
  main.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  main.webContents.on('will-navigate', (event, address) => {
    if (!address.startsWith(`${ORIGIN}/`)) event.preventDefault();
  });

  main.loadURL(`${ORIGIN}/`);
  main.on('closed', () => { main = null; });
}

app.on('window-all-closed', () => app.quit());

// ── What the page asks for (src/utils/desktopShell.js) ──────────────────

const commands = {
  open_in_browser: async ({ url }) => {
    if (!opensInBrowser(url)) throw new Error("only Polar's checkout and portal, and Austavia's releases, can be opened");
    await shell.openExternal(url);
  },

  fetch_web_picture: async ({ url }) => {
    if (!mayFetchPicture(url)) throw new Error('only pictures on websites can be fetched');
    const response = await net.fetch(url, { redirect: 'follow' });
    if (!response.ok) throw new Error(`could not fetch the picture: ${response.status}`);
    const kind = (response.headers.get('content-type') || '').toLowerCase();
    if (!kind.startsWith('image/')) throw new Error(`not a picture (${kind})`);
    const length = Number(response.headers.get('content-length') || 0);
    if (length > MAX_PICTURE_BYTES) throw new Error('the picture is too large');
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > MAX_PICTURE_BYTES) throw new Error('the picture is too large');
    return bytes;
  },

  open_sign_in_window: async ({ url, redirect }) => openSignInWindow(url, redirect)
};

ipcMain.handle('desktop:invoke', async (event, command, args) => {
  // Only the app's own page may ask.
  if (!main || event.sender !== main.webContents || !event.senderFrame?.url?.startsWith(`${ORIGIN}/`)) {
    throw new Error('not the app');
  }
  const run = commands[command];
  if (!run) throw new Error(`no such command: ${command}`);
  return run(args || {});
});

function tell(name, payload) {
  main?.webContents.send(`desktop:event:${name}`, payload);
}

// ── Google sign-in, in a window of its own (as sign_in_window.rs) ───────
// Google's own page loads in it; where Google sends it at the end is caught
// before it loads and handed to the page, which checks it
// (src/utils/desktopSignIn.js). The window has no bridge to the app.

let signIn = null; // { window, answered }

async function openSignInWindow(address, redirect) {
  const url = new URL(address);
  if (url.protocol !== 'https:') throw new Error('the sign-in address must be https');

  if (signIn) {
    signIn.answered = true; // replaced: its closing is not a cancel
    signIn.window.destroy();
  }
  const mine = { answered: false, window: null };
  signIn = mine;

  const window = new BrowserWindow({
    width: 480,
    height: 640,
    parent: main || undefined,
    title: 'Sign in with Google',
    autoHideMenuBar: true,
    webPreferences: { partition: 'persist:google-sign-in', sandbox: true, contextIsolation: true, nodeIntegration: false }
  });
  mine.window = window;
  // Google refuses some sign-ins in windows it takes for embedded browsers;
  // this one presents itself as the Chrome it is.
  window.webContents.setUserAgent(window.webContents.getUserAgent().replace(/\s(Electron|austavia|arial-staging[\w-]*)\/\S+/gi, ''));
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  const report = (event, target) => {
    if (!isSignInAnswer(target, redirect)) return;
    event?.preventDefault?.();
    if (mine.answered) return;
    mine.answered = true;
    tell(SIGN_IN_EVENT, { url: target });
    setImmediate(() => {
      if (!window.isDestroyed()) window.close();
      main?.focus();
    });
  };
  window.webContents.on('will-redirect', report);
  window.webContents.on('will-navigate', report);
  window.webContents.on('did-navigate', (event, target) => report(null, target));

  window.on('closed', () => {
    if (!mine.answered) {
      mine.answered = true;
      tell(SIGN_IN_EVENT, { cancelled: true });
    }
    if (signIn === mine) signIn = null;
  });

  await window.loadURL(url.toString()).catch(() => {});
}
