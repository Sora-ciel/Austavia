// What the page sees of the Linux app's shell: `window.austaviaDesktop`,
// read by src/utils/desktopShell.js. Only these three things, by name.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('austaviaDesktop', {
  shell: 'electron',
  invoke: (command, args) => ipcRenderer.invoke('desktop:invoke', command, args ?? {}),
  listen: (name, handler) => {
    const channel = `desktop:event:${name}`;
    const relay = (_event, payload) => handler(payload);
    ipcRenderer.on(channel, relay);
    return () => ipcRenderer.removeListener(channel, relay);
  }
});
