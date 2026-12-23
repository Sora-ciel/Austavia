import { mount } from 'svelte'
import './app.css'
import { installIdleScrollbars } from './utils/idleScrollbar.js'
import { installTouchScrollbar } from './utils/touchScrollbar.js'
import { installPopupTapGuard } from './utils/popupTap.js'
import { installKeyboardCaret } from './utils/keyboardCaret.js'
import { installScrollFrames } from './utils/scrollFrames.js'
import { runningAsLinuxApp } from './utils/linuxApp.js'

// Every scrollbar shows only while its scroller is scrolling.
installIdleScrollbars()
// On a touch screen, one scrollbar that can be held, never too short to.
installTouchScrollbar()
// A tap outside an open pop-up only closes it -- before anything else hears
// the press, so it knows a pop-up was open before one closes on it.
installPopupTapGuard()
// On a phone, putting the keyboard away takes the caret with it.
installKeyboardCaret()
// Every scroll timed, for "Copy diagnostics" (utils/scrollFrames.js).
installScrollFrames()
// The Linux app gives picture blocks a layer of their own, so pictures do
// not flash out while scrolling (utils/linuxApp.js, BlockShell.svelte).
if (runningAsLinuxApp()) document.documentElement.classList.add('linux-app')

// The same page opens as the app, or -- with ?popup=clock -- as one of the
// small always-on-top windows for a clock block's timer or alarm on the
// Windows app (utils/clockPopups.js). Only what is shown differs; both read
// the same local storage, which is what keeps them in step.
const popup = new URLSearchParams(location.search).get('popup') === 'clock'

// The markdown lab (?lab=markdown), only in staging and dev builds: the
// condition is settled when Vite builds, so a production build drops the lab
// entirely -- "so that it doesn't hold space in the real app" (2026-11-27;
// scripts/checkNoLab.mjs proves it after every production build).
const lab = import.meta.env.MODE !== 'production' &&
  new URLSearchParams(location.search).get('lab') === 'markdown'

const app = lab
  ? import('./lab/MarkdownLab.svelte').then(({ default: MarkdownLab }) =>
      mount(MarkdownLab, { target: document.getElementById('app') }))
  : popup
  ? import('./popup/ClockPopup.svelte').then(({ default: ClockPopup }) =>
      mount(ClockPopup, { target: document.getElementById('app') }))
  : import('./App.svelte').then(({ default: App }) =>
      mount(App, { target: document.getElementById('app') }))

export default app
