import { mount } from 'svelte'
import './app.css'
import { installIdleScrollbars } from './utils/idleScrollbar.js'
import { installKeyboardCaret } from './utils/keyboardCaret.js'
import { installScrollFrames } from './utils/scrollFrames.js'

// Every scrollbar shows only while its scroller is scrolling.
installIdleScrollbars()
// On a phone, putting the keyboard away takes the caret with it.
installKeyboardCaret()
// Every scroll timed, for "Copy diagnostics" (utils/scrollFrames.js).
installScrollFrames()

// The same page opens as the app, or -- with ?popup=clock -- as one of the
// small always-on-top windows for a clock block's timer or alarm on the
// Windows app (utils/clockPopups.js). Only what is shown differs; both read
// the same local storage, which is what keeps them in step.
const popup = new URLSearchParams(location.search).get('popup') === 'clock'

const app = popup
  ? import('./popup/ClockPopup.svelte').then(({ default: ClockPopup }) =>
      mount(ClockPopup, { target: document.getElementById('app') }))
  : import('./App.svelte').then(({ default: App }) =>
      mount(App, { target: document.getElementById('app') }))

export default app
