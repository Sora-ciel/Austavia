<script>
  import ControlIcon from '../components/ControlIcon.svelte';
  import AdvancedSettingsPage from './AdvancedSettingsPage.svelte';
  import { DEFAULT_SCALES } from '../utils/typeScale.js';
  export let typeScales = DEFAULT_SCALES;
  // Which Austavia this is, and its version as shown (utils/releaseChannel.js).
  export let channel = 'production';
  export let versionLabel = '';
  export let folderSnapshots = [];
  export let currentSaveName = '';
  export let savedList = [];
  // The server's stored-byte record for this account: { bytes, limit, full }.
  // Null when signed out, or before the first snapshot arrives.
  export let storageUsage = null;
  // What the account bought and what is happening to it: status, period end,
  // grace. Written by the server only -- see subscribeSubscription.
  export let subscriptionRecord = null;
  export let load;
  export let deleteSave;
  /** A copy of a folder under the next free name -- see App's duplicateFolder. */
  export let duplicateFolder = async () => {};
  /** How many folders are in the bin, and opening it -- see App's bin. */
  export let binCount = 0;
  export let openBin = () => {};
  export let createNewFile;
  /** A starter folder, made if needed and opened: 'newcomer' or 'planner' -- see App's STARTER_FOLDERS. */
  export let openStarterFolder = async () => {};
  // The newcomer pages, where the newcomer folder's button was (asked 2026-12-17).
  export let openNewcomerPages = () => {};
  export let controlColors = {};
  export let themes = [];
  export let selectedThemeId = 'default-dark';
  export let firebaseReady = false;
  export let authUser = null;
  export let uploadInProgress = false;
  export let downloadInProgress = false;
  export let autoSyncEnabled = false;
  // Supplied by App, which is the only place that knows the whole picture.
  export let collectDiagnostics = async () => 'diagnostics unavailable';
  export let blocksFollowTheme = false;
  export let blocksFollowThemeAll = false;

  import { createEventDispatcher, onMount, onDestroy } from "svelte";
  import { solidColor } from "../utils/cssColor.js";
  import BlockContextMenu from '../components/BlockContextMenu.svelte';
  import { createLongPress } from '../utils/longPress.js';

  // A folder's menu: right click, or a long press on a phone -- asked for on
  // 2026-10-05. Duplicate, and Delete now that a deleted folder goes to the
  // bin and can be restored for 15 days (2026-10-06).
  let folderMenu = null; // { x, y, name }
  let heldFolder = null;
  let swallowFolderClick = false;
  const folderPress = createLongPress({
    onLongPress: point => {
      if (heldFolder) folderMenu = { x: point.x, y: point.y, name: heldFolder };
    }
  });

  function openFolderMenu(event, name) {
    event.preventDefault();
    folderMenu = { x: event.clientX, y: event.clientY, name };
  }

  // The line at the top of Settings: the version, then how the sync stands
  // (utils/settingsStatus.js) -- a full storage first.
  $: storageState = storageUsage ? describeStorageUsage(storageUsage).state : 'ok';
  $: statusNote = settingsStatus({
    syncReady: firebaseReady,
    signedIn: Boolean(authUser),
    autoSync: autoSyncEnabled,
    syncing: uploadInProgress || downloadInProgress,
    storageWarning: storageState === 'full' ? 'Storage full' : storageState === 'nearly' ? 'Storage nearly full' : ''
  });

  // The ⋯ beside a folder opens the same menu, under the button.
  function openFolderMenuFrom(event, name) {
    const box = event.currentTarget.getBoundingClientRect();
    folderMenu = { x: box.right - 160, y: box.bottom + 4, name };
  }

  function folderHoldStart(event, name) {
    if (event.pointerType === 'mouse') return;
    heldFolder = name;
    folderPress.start({ x: event.clientX, y: event.clientY });
  }

  function folderHoldEnd() {
    swallowFolderClick = folderPress.finish();
    heldFolder = null;
  }

  function folderClicked(event, name) {
    if (swallowFolderClick) {
      swallowFolderClick = false;
      event.preventDefault();
      return;
    }
    handleSelect(name);
  }

  function folderMenuAction(event) {
    const name = folderMenu?.name;
    folderMenu = null;
    if (name === undefined) return;
    if (event.detail === 'duplicate') duplicateFolder(name);
    else if (event.detail === 'delete') deleteSave(name);
  }
  import { subscribeSyncLog, clearSyncLog, formatSyncLog } from '../utils/syncLog.js';
  import { describeStorageUsage, storageMessageFor } from '../utils/storageUsage.js';
  import { upgradeOffer, portalUrlFor } from '../utils/checkout.js';
  // Payment pages go to the system browser on the desktop app; see the file.
  import { openPaymentLink } from '../utils/externalLinks.js';
  import UpdateLine from '../components/UpdateLine.svelte';
  import SettingsPageHead from '../components/SettingsPageHead.svelte';
  import { settingsStatus } from '../utils/settingsStatus.js';
  import { subscriptionView } from '../utils/subscriptionStatus.js';

  // Sync writes down what it decided; this is where you read it. There is no
  // console in the packaged app, and the questions that matter — what did it
  // think changed, which side sent what — can only be answered by looking.
  let syncLogEntries = [];
  let showSyncLog = false;
  let syncLogCopied = false;
  let stopSyncLog = () => {};
  onMount(() => { stopSyncLog = subscribeSyncLog(list => { syncLogEntries = list; }); });
  onDestroy(() => stopSyncLog());

  // Newest first: a loop is happening now, not at the start of the session.
  $: recentSyncLog = [...syncLogEntries].reverse();

  // The whole state in one paste. The app knows all of this about itself;
  // before this button the only way to get it was to ask, one fact at a time,
  // and the fact that mattered was usually the one nobody thought to mention.
  let diagnosticsCopied = false;
  async function copyDiagnostics() {
    const text = await collectDiagnostics();
    try {
      await navigator.clipboard.writeText(text);
      diagnosticsCopied = true;
      setTimeout(() => { diagnosticsCopied = false; }, 1800);
    } catch {
      // Clipboard refused (an insecure origin, or a webview that says no).
      // Better to hand it over some other way than to fail silently.
      dispatch('showDiagnostics', text);
    }
  }
  async function copySyncLog() {
    try {
      await navigator.clipboard.writeText(formatSyncLog(syncLogEntries));
      syncLogCopied = true;
      setTimeout(() => { syncLogCopied = false; }, 1800);
    } catch { /* clipboard refused; the lines are on screen to read anyway */ }
  }

  function syncLogTime(at) {
    return new Date(at).toLocaleTimeString();
  }
  import StylePresetPage from "./StylePresetPage.svelte";
  import ThemeSample from "./ThemeSample.svelte";

  const dispatch = createEventDispatcher();

  let pc = true; // default until detected
  let isOpen = true;
  // Which page the settings area is showing. The panel is a place rather than
  // a list now: 'main' is what it has always shown, 'advanced' replaces it with
  // the settings that are set once and lived with.
  let settingsPage = 'main';
  const PAGE_TITLES = { account: 'Account', themes: 'Themes', help: 'Help', advanced: 'Advanced settings' };
  $: currentTheme = themes.find(theme => theme.id === selectedThemeId) || null;
  let hasMounted = false;
  let resizeHandler;
  let outsideClickHandler;
  let rightControlsRef;
  const RIGHT_CONTROLS_OPEN_KEY = "rightControlsOpen";

  const defaultColors = {
    panelBg: "#222222",
    textColor: "#ffffff",
    buttonBg: "#222222",
    buttonText: "#ffffff",
    borderColor: "#444444"
  };

  $: rightTheme = {
    ...defaultColors,
    ...((controlColors && controlColors.right) || {})
  };

  $: rightCssVars = Object.entries({
    "--right-panel-bg": rightTheme.panelBg,
    // The panel colour with its transparency taken off -- see solidColor.
    "--right-panel-solid": solidColor(rightTheme.panelBg, "#222222"),
    "--right-text-color": rightTheme.textColor,
    "--right-button-bg": rightTheme.buttonBg,
    "--right-button-text": rightTheme.buttonText,
    "--right-border-color": rightTheme.borderColor
  })
    .map(([name, value]) => `${name}: ${value}`)
    .join("; ");

  function loadStoredOpenState() {
    if (typeof localStorage === "undefined") return null;
    try {
      const stored = localStorage.getItem(RIGHT_CONTROLS_OPEN_KEY);
      if (stored === null) return null;
      return JSON.parse(stored);
    } catch (error) {
      return null;
    }
  }

  function persistOpenState(open) {
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(RIGHT_CONTROLS_OPEN_KEY, JSON.stringify(open));
    } catch (error) {
      /* ignore persistence failures */
    }
  }

  $: if (hasMounted) {
    persistOpenState(isOpen);
  }

  // Detect PC vs mobile
  onMount(() => {
    const storedOpenState = loadStoredOpenState();
    if (typeof storedOpenState === "boolean") {
      isOpen = storedOpenState;
    }
    const evaluate = () => {
      pc = window.innerWidth > 1024;
    };
    evaluate();
    resizeHandler = () => evaluate();
    outsideClickHandler = (event) => {
      if (!isOpen) return;
      if (!rightControlsRef) return;

      // Asked where the click *started*, not where its target is now.
      //
      // `contains(event.target)` reads the DOM after the fact, and by the time
      // a window listener runs the clicked button may not be in the document
      // any more: pressing "Advanced settings" swaps the panel's page, which
      // removes the very button that was pressed. A detached node is contained
      // by nothing, so the panel decided the click had been outside itself and
      // shut -- every time, from the one button whose whole job is to stay in
      // there. The same for "< Settings" coming back.
      //
      // composedPath() is taken when the event is dispatched, so it still
      // holds the panel whatever the click went on to change. `contains` is
      // kept after it for anything that does not implement composedPath.
      const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
      if (path.includes(rightControlsRef)) return;
      if (rightControlsRef.contains(event.target)) return;

      isOpen = false;
    };
    window.addEventListener("resize", resizeHandler);
    window.addEventListener("click", outsideClickHandler);
    hasMounted = true;
  });

  onDestroy(() => {
    if (resizeHandler) {
      window.removeEventListener("resize", resizeHandler);
    }
    if (outsideClickHandler) {
      window.removeEventListener("click", outsideClickHandler);
    }
  });

  // Settings stays open, as it does for a theme: the folder is seen opening
  // beside it, and the next one is a tap away (asked 2026-12-23).
  function handleSelect(name) {
    load(name);
  }

  function handleCreateNewFile() {
    createNewFile?.();
    if (!pc) {
      isOpen = false;
    }
  }

  function signIn() {
    dispatch("googleSignIn");
  }

  function signOut() {
    dispatch("googleSignOut");
  }

  function uploadNow() {
    dispatch("uploadNow");
  }

  function downloadNow() {
    dispatch("downloadNow");
  }

  function toggleAutoSync() {
    dispatch("toggleAutoSync");
  }


  // Settings stays open: themes are tried one after another, and closing
  // after each meant opening it again to try the next (asked 2026-12-23).
  function handleThemeSelect(event) {
    dispatch("selectTheme", event.detail);
  }

  function openAdvancedCssPage() {
    dispatch("openAdvancedCss");
    if (!pc) {
      isOpen = false;
    }
  }
</script>



<style>

  .right-controls summary {
    all: unset; /* remove browser default styles */
    /* flex, not block: the icon beside the label is an element of its own and
       was being pushed onto a second line. */
    display: flex;
    align-items: center;
    gap: 7px;
    cursor: pointer;
    padding: 6px 12px;
    background: var(--right-button-bg, #222222);
    color: var(--right-button-text, #ffffff);
    border-radius: 6px;
    border: 1px solid var(--right-border-color, #444444);
    font-weight: bold;
    transition: background 0.2s ease;
    min-height: 42px;
    box-sizing: border-box;
  }

  /* A column: a page's head, then what scrolls (.controls-scroll). */
  .right-controls details[open] .dropdown-content {
    display: flex;
    flex-direction: column;
  }
  .set-page-head {
    flex: none;
    padding: 10px 10px 6px;
    border-bottom: 1px solid color-mix(in srgb, var(--right-text-color, #fff) 14%, transparent);
  }

  .right-controls details {
    position: relative;
    cursor: pointer;
  }

  .dropdown-content {
    display: none;
    position: fixed;
    top: var(--controls-height, 56px);
    right: 0;
    bottom: 0;
    width: 260px;
    background: var(--app-popup-bg, var(--right-panel-bg, #222222));
    /* What this pop-up sits on, for what is drawn inside it -- a checkbox's
       tick, a slider's groove. The panel's own colour is clear on a
       see-through theme, which left a filled box with no tick. */
    --sb-track: var(--app-popup-bg, var(--right-panel-bg, #222222));
    border-left: 1px solid var(--right-border-color, #444444);
    z-index: 999;
    box-shadow: -2px 0 10px rgba(0,0,0,0.4);
    color: var(--right-text-color, #ffffff);
  }

  .controls-scroll {
    flex: 1 1 auto;
    min-height: 0;
    padding: 16px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 18px;
    box-sizing: border-box;
    padding-bottom: 32px;
  }

  /* Optional: make it more mobile-friendly */
  @media (max-width: 1024px) {
  .right-controls {
    position: static;
    z-index: 1003;
  }

    /* Header button only — the controls inside the drawer keep their own size.
       The label is dropped so the button is just its icon: every pixel spent
       here pushes the toolbar towards needing to scroll. */
    .right-controls summary {
      min-height: 36px;
      padding: 5px 9px;
      font-size: 0.98rem;
      display: flex;
      align-items: center;
      gap: 0;
    }
    .right-controls summary .summary-label { display: none; }

    .dropdown-content {
    display: none;
    position: fixed;
    top: var(--popup-top, calc(var(--controls-height, 56px) + 8px));
    right: 8px;
    bottom: var(--popup-bottom, auto);
    /* The whole width on a phone (2026-12-23): rows wrap less, so less to
       scroll. A wider screen keeps the narrow panel. */
    width: min(calc(100vw - 16px), 360px);
    max-width: calc(100vw - 16px);
    /* Short of the screen's far edge by more than the margin: Back, at the
       top of a page, out of the way of the phone's own top edge (asked
       2026-12-23: "should start a bit lower"). */
    max-height: calc(100dvh - var(--controls-height, 56px) - 64px);
    background: var(--app-popup-bg, var(--right-panel-bg, #222222));
    /* What this pop-up sits on, for what is drawn inside it -- a checkbox's
       tick, a slider's groove. The panel's own colour is clear on a
       see-through theme, which left a filled box with no tick. */
    --sb-track: var(--app-popup-bg, var(--right-panel-bg, #222222));
    border: 1px solid var(--right-border-color, #444444);
    border-radius: 12px;
    padding: 0;
    overflow: hidden;
    z-index: 1002;
    box-shadow: -2px 0 10px rgba(0,0,0,0.4);
  }

    .controls-scroll {
      padding: 10px;
      gap: 10px;
    }

    /* Themes, a little under half the screen (asked 2026-12-23): the app
       stays in sight beside them, so a theme is seen as it is picked. The
       first page was tried this narrow too and every line wrapped (same
       day): it and the other pages keep the width. */
    .dropdown-content.narrow {
      width: min(46vw, 360px);
    }
    /* The first page, as narrow as its longest line allows and no narrower
       (asked 2026-12-23: "remove the width you can ... without adding
       lines"). A long folder name is cut short rather than widening it past
       the usual width. */
    .dropdown-content.fit {
      width: fit-content;
      max-width: min(calc(100vw - 16px), 360px);
    }
    .dropdown-content.narrow .controls-scroll {
      padding: 8px;
    }



}











  /* The two colours swap -- the writing's becomes the fill, the panel's the
     writing -- and the panel's at full opacity, so a see-through theme keeps
     its writing visible instead of clear on a filled button. */
  .delete-account-btn {
    opacity: 0.6;
    font-size: 0.85em;
  }



  /* ── Settings, from what gets used (2026-12-23) ─────────────────────
     Rows ~40px rather than tall buttons, text only, in the panel's own
     colours; a section is a small title and its rows. */
  .set-section {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .set-title {
    margin: 0 0 4px;
    font-size: 0.7rem;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    opacity: 0.6;
  }
  .set-status {
    display: block;
    width: 100%;
    padding: 2px 0;
    border: none;
    background: transparent;
    color: inherit;
    text-align: left;
    font: inherit;
    cursor: pointer;
  }
  .set-row,
  .set-folder {
    display: flex;
    align-items: center;
    width: 100%;
    min-height: 40px;
    padding: 0 10px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--right-text-color, inherit);
    font: inherit;
    font-size: 0.9rem;
    text-align: left;
    cursor: pointer;
  }
  /* Looks like what it is, a button that opens the themes. */
  .set-theme {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    border: 1px solid color-mix(in srgb, var(--right-text-color, #fff) 30%, transparent);
    background: color-mix(in srgb, var(--right-text-color, #fff) 8%, transparent);
  }
  .set-theme::after {
    content: '›';
    opacity: 0.6;
    font-size: 1.1rem;
    margin-left: -4px;
  }
  /* The theme in use, as the Themes page draws it. */
  /* The theme in use, as the Themes page draws it, and always the same
     width -- a short name made a stub of a card (Veil, 2026-12-23). */
  .set-sample {
    margin-left: auto;
    flex: none;
    width: 128px;
    padding: 4px 0;
  }
  .set-row:hover,
  .set-folder:hover,
  .set-more:hover {
    background: color-mix(in srgb, var(--right-text-color, #fff) 10%, transparent);
  }
  .set-row:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .set-row.quiet {
    opacity: 0.7;
  }
  .set-folders {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .set-folders li {
    display: flex;
    align-items: center;
    gap: 2px;
    border-radius: 8px;
  }
  /* Each folder a tile of its own, a gap between them (asked 2026-12-23:
     "make each folders easier to separate" -- a hairline was not enough). */
  .set-folders li {
    background: color-mix(in srgb, var(--right-text-color, #fff) 7%, transparent);
    border: 1px solid color-mix(in srgb, var(--right-text-color, #fff) 14%, transparent);
  }
  .set-folders li.current {
    background: color-mix(in srgb, var(--right-text-color, #fff) 18%, transparent);
    border-color: color-mix(in srgb, var(--right-text-color, #fff) 40%, transparent);
  }
  .set-folders li.current .set-folder {
    font-weight: 600;
  }
  .set-folder {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .set-more {
    flex: 0 0 36px;
    height: 36px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--right-text-color, inherit);
    opacity: 0.75;
    cursor: pointer;
  }
  .set-inline {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    min-height: 40px;
    padding: 0 2px;
    font-size: 0.85rem;
  }
  .set-inline > span {
    flex: 1 1 auto;
  }
  .set-chip {
    padding: 5px 10px;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, var(--right-text-color, #fff) 30%, transparent);
    background: transparent;
    color: var(--right-text-color, inherit);
    font: inherit;
    font-size: 0.78rem;
    cursor: pointer;
  }
  .set-chip.on {
    background: color-mix(in srgb, var(--right-text-color, #fff) 20%, transparent);
    border-color: var(--right-text-color, #fff);
  }
  .set-links {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 6px;
    padding-top: 4px;
    border-top: 1px solid color-mix(in srgb, var(--right-text-color, #fff) 15%, transparent);
    font-size: 0.85rem;
  }
  .set-links button {
    padding: 8px 2px;
    border: none;
    background: transparent;
    color: var(--right-text-color, inherit);
    font: inherit;
    text-decoration: underline;
    text-decoration-color: color-mix(in srgb, currentColor 40%, transparent);
    text-underline-offset: 3px;
    cursor: pointer;
  }
  .set-links span {
    opacity: 0.4;
  }



  .empty-state {
    font-size: 0.8rem;
    opacity: 0.65;
  }



  /* The sync log. Dense on purpose: reading it means scanning for the one line
     that repeats, so each entry has to stay small enough that a loop is visible
     as a pattern rather than as a wall of text. */
  /* Colours come from the panel's own theme variables rather than fixed
     values, because every one of these is user-controlled: a hardcoded grey
     bar vanishes on half the themes people build. */
  .storage-usage {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    margin-top: 0.5rem;
    padding: 0.55rem 0.65rem;
    border: 1px solid var(--panel-border, #444);
    border-radius: 8px;
  }

  .storage-usage-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.5rem;
    font-size: 0.78rem;
    opacity: 0.85;
  }

  .storage-usage-figure {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .storage-usage-bar {
    height: 6px;
    border-radius: 999px;
    overflow: hidden;
    background: color-mix(in srgb, currentColor 18%, transparent);
  }

  .storage-usage-bar > span {
    display: block;
    height: 100%;
    background: currentColor;
    transition: width 0.25s ease;
  }

  @media (prefers-reduced-motion: reduce) {
    .storage-usage-bar > span { transition: none; }
  }

  /* Severity is carried by colour *and* by the message below it, never by
     colour alone. */
  .storage-usage[data-state='nearly'] { color: #e0a341; }
  .storage-usage[data-state='full'] { color: #ff6b6b; }

  .storage-usage-message {
    margin: 0;
    font-size: 0.74rem;
    line-height: 1.35;
  }

  /* The plan, above the storage figure. Same box treatment as the storage
     block so the two read as one section, and every colour comes from the
     panel rather than from here — see the theme rule in CLAUDE.md. */
  .plan-box {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    margin-top: 0.5rem;
    padding: 0.55rem 0.65rem;
    border: 1px solid var(--panel-border, #444);
    border-radius: 8px;
  }

  .plan-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.5rem;
    font-size: 0.78rem;
    opacity: 0.85;
  }

  .plan-name { font-weight: 600; }

  .plan-detail {
    margin: 0;
    font-size: 0.74rem;
    line-height: 1.35;
  }

  /* A card that failed is the one state with a deadline attached, so it is the
     one that is allowed to shout. Cancelled is not a problem, only a fact, and
     it stays the panel's own colour. */
  .plan-box[data-tone='attention'] { color: #ff6b6b; }

  .plan-action {
    align-self: flex-start;
    padding: 0.3rem 0.6rem;
    border: 1px solid color-mix(in srgb, currentColor 45%, transparent);
    border-radius: 999px;
    font-size: 0.74rem;
    text-decoration: none;
    color: inherit;
    background: color-mix(in srgb, currentColor 10%, transparent);
  }

  .plan-action:hover { background: color-mix(in srgb, currentColor 20%, transparent); }

  /* Kept for the storage block's own future use. */
  .storage-upgrade {
    align-self: flex-start;
    padding: 0.3rem 0.6rem;
    border: 1px solid color-mix(in srgb, currentColor 45%, transparent);
    border-radius: 999px;
    font-size: 0.74rem;
    text-decoration: none;
    color: inherit;
    background: color-mix(in srgb, currentColor 10%, transparent);
  }

  .storage-upgrade:hover {
    background: color-mix(in srgb, currentColor 20%, transparent);
  }

  .storage-upgrade[data-tone='urgent'] {
    border-color: currentColor;
    font-weight: 600;
  }

  .sync-log {
    margin-top: 6px;
    border: 1px solid var(--dlg-border, #444);
    border-radius: 8px;
    padding: 6px;
    max-height: 260px;
    overflow-y: auto;
    font-size: 0.72rem;
  }
  .sync-log-actions {
    display: flex;
    gap: 6px;
    margin-bottom: 6px;
  }
  .sync-log-actions button {
    flex: 1;
    padding: 4px 6px;
    font-size: 0.72rem;
    border-radius: 6px;
  }
  .sync-log ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .sync-log-entry {
    display: grid;
    grid-template-columns: auto auto 1fr;
    gap: 4px 6px;
    padding: 3px 0;
    border-top: 1px solid color-mix(in srgb, var(--dlg-border, #444) 50%, transparent);
    align-items: baseline;
  }
  .sync-log-time {
    opacity: 0.55;
    font-variant-numeric: tabular-nums;
  }
  .sync-log-kind {
    text-transform: uppercase;
    font-size: 0.62rem;
    letter-spacing: 0.04em;
    opacity: 0.8;
  }
  .sync-log-entry[data-kind='error'] .sync-log-kind { color: #e2705a; }
  .sync-log-entry[data-kind='save'] .sync-log-kind,
  .sync-log-entry[data-kind='upload'] .sync-log-kind { color: #7fb2ff; }
  .sync-log-entry[data-kind='download'] .sync-log-kind,
  .sync-log-entry[data-kind='remount'] .sync-log-kind { color: #ffcc70; }
  .sync-log-message { word-break: break-word; }
  /* The diff lines are the point of the whole panel, so they get the full
     width under the entry rather than being squeezed into a column. */
  .sync-log-diff {
    grid-column: 1 / -1;
    padding-left: 8px;
    opacity: 0.75;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    word-break: break-word;
  }
</style>

<div class="right-controls" style={rightCssVars} bind:this={rightControlsRef}>
  <details bind:open={isOpen}>
    <summary><ControlIcon name="settings" /><span class="summary-label">Settings</span></summary>

    <div class="dropdown-content" data-popup class:narrow={settingsPage === 'themes'} class:fit={settingsPage === 'main'}>
      <!-- A page's Back and name stay put while the page scrolls under them
           (asked 2026-12-23: "that button to leave should always stay
           visible ... themes will scroll below it and not with it"). -->
      {#if settingsPage !== 'main'}
        <div class="set-page-head">
          <SettingsPageHead title={PAGE_TITLES[settingsPage] || ''} on:back={() => (settingsPage = 'main')} />
        </div>
      {/if}
      <div class="controls-scroll">
      {#if settingsPage === 'advanced'}
        <AdvancedSettingsPage
          {typeScales}
          {folderSnapshots}
          {currentSaveName}
          on:openControlsLayout={() => { isOpen = false; settingsPage = 'main'; dispatch('openControlsLayout'); }}
          on:typeScaleChange
          on:restoreSnapshot
          on:forgetSnapshot
        />
      {:else if settingsPage === 'account'}
        <!-- Account: what the Cloud section held, used rarely (2026-12-23). -->
        <section class="set-section">
          {#if firebaseReady}
            {#if authUser}
              <button class="set-row" type="button" on:click={uploadNow} disabled={uploadInProgress}>
                {uploadInProgress ? "Uploading…" : "Upload now"}
              </button>
              <button class="set-row" type="button" on:click={toggleAutoSync}>
                {autoSyncEnabled ? "Sync automatically: on" : "Sync automatically: off"}
              </button>
              <button class="set-row" type="button" on:click={downloadNow} disabled={downloadInProgress}>
                {downloadInProgress ? "Downloading…" : "Download now"}
              </button>
              <button class="set-row" type="button" on:click={signOut}>Sign out</button>
              <p class="empty-state">Signed in as {authUser.displayName || authUser.email || authUser.uid}</p>

              <!-- The plan comes before the storage bar on purpose: what you
                   are on, then how much of it is left. Shown even before any
                   storage record exists, because a brand new account has no
                   such record and would otherwise be offered nothing at all. -->
              {@const plan = subscriptionView({
                plan: storageUsage?.plan,
                status: subscriptionRecord?.status,
                periodEndsAt: subscriptionRecord?.periodEndsAt,
                gracePeriodEndsAt: subscriptionRecord?.gracePeriodEndsAt
              })}
              {@const offer = upgradeOffer({ usage: storageUsage, uid: authUser?.uid })}
              {@const portal = portalUrlFor()}
              <div class="plan-box" data-tone={plan.tone}>
                <div class="plan-head">
                  <span>Plan</span>
                  <span class="plan-name">{plan.label}</span>
                </div>
                <p class="plan-detail">{plan.detail}</p>

                {#if plan.action === 'upgrade' && offer.show}
                  <a class="plan-action" href={offer.url} target="_blank" rel="noopener noreferrer" on:click={(e) => openPaymentLink(e, offer.url)}>
                    Upgrade to Pro
                  </a>
                {:else if plan.action === 'manage' && portal}
                  <!-- Cancelling, changing a card and taking an invoice all
                       live behind this one link, at Polar. Anything less and
                       leaving means emailing a person, which is both a support
                       queue and, in the EU, not allowed. -->
                  <a class="plan-action" href={portal} target="_blank" rel="noopener noreferrer" on:click={(e) => openPaymentLink(e, portal)}>
                    Manage subscription
                  </a>
                {/if}
              </div>

              {#if storageUsage}
                {@const usage = describeStorageUsage(storageUsage)}
                {@const message = storageMessageFor(storageUsage)}
                <div class="storage-usage" data-state={usage.state}>
                  <div class="storage-usage-head">
                    <span>Cloud storage</span>
                    <span class="storage-usage-figure">{usage.label}</span>
                  </div>

                  {#if usage.state !== 'unlimited'}
                    <div
                      class="storage-usage-bar"
                      role="progressbar"
                      aria-valuenow={usage.percent}
                      aria-valuemin="0"
                      aria-valuemax="100"
                      aria-label="Cloud storage used"
                    >
                      <span style="width: {usage.percent}%"></span>
                    </div>
                  {/if}

                  {#if message}
                    <p class="storage-usage-message">{message}</p>
                  {/if}
                </div>
              {/if}
              <!-- Last in the section and quieter than the rest, so it is found
                   by someone looking for it rather than by a stray tap. What it
                   deletes is said in the confirmation that follows. -->
              <button class="set-row delete-account-btn" type="button" on:click={() => dispatch('deleteAccount')}>
                Delete my account
              </button>
            {:else}
              <button class="set-row" type="button" on:click={signIn}>Sign in with Google</button>
            {/if}

            <button class="set-row" type="button" on:click={copyDiagnostics}>
              {diagnosticsCopied ? "Copied — paste it in a message" : "Copy diagnostics"}
            </button>
            <button class="set-row" type="button" on:click={() => (showSyncLog = !showSyncLog)}>
              {showSyncLog ? '▾' : '▸'} Sync log ({syncLogEntries.length})
            </button>
            {#if showSyncLog}
              <div class="sync-log">
                <div class="sync-log-actions">
                  <button type="button" on:click={copySyncLog}>{syncLogCopied ? 'Copied' : 'Copy'}</button>
                  <button type="button" on:click={clearSyncLog}>Clear</button>
                </div>
                {#if !recentSyncLog.length}
                  <p class="empty-state">Nothing yet. It fills as sync runs.</p>
                {:else}
                  <ul>
                    {#each recentSyncLog as entry}
                      <li class="sync-log-entry" data-kind={entry.kind}>
                        <span class="sync-log-time">{syncLogTime(entry.at)}</span>
                        <span class="sync-log-kind">{entry.kind}</span>
                        <span class="sync-log-message">
                          {entry.folder ? `[${entry.folder}] ` : ''}{entry.message}
                        </span>
                        {#if Array.isArray(entry.detail)}
                          {#each entry.detail as diff}
                            <span class="sync-log-diff">{diff.path}: {diff.before} → {diff.after}</span>
                          {/each}
                        {:else if entry.detail}
                          <span class="sync-log-diff">
                            {Object.entries(entry.detail).map(([k, v]) => `${k}: ${v}`).join(' · ')}
                          </span>
                        {/if}
                      </li>
                    {/each}
                  </ul>
                {/if}
              </div>
            {/if}
          {:else}
            <p class="empty-state">Sync is not set up in this build.</p>
          {/if}
        </section>
      {:else if settingsPage === 'themes'}
        <StylePresetPage
          {themes}
          {selectedThemeId}
          compact
          on:selectTheme={handleThemeSelect}
          on:create={openAdvancedCssPage}
        />
      {:else if settingsPage === 'help'}
        <section class="set-section">
          <button class="set-row" type="button" title="The guide to Austavia, page by page" on:click={() => { openNewcomerPages(); if (!pc) isOpen = false; }}>Newcomer pages</button>
          <button class="set-row" type="button" title="A planner for study or work, ready to use" on:click={() => { openStarterFolder('planner'); if (!pc) isOpen = false; }}>Study &amp; work planner</button>
        </section>
      {:else}
        <!-- Settings, from what gets used (asked 2026-12-23, design in
             docs/superpowers/specs/2026-12-23-settings-and-phone-menu-design.md):
             the folders first, the look next, the rare one tap away. Text only,
             no emoji: what is drawn is in the panel's own text colour. -->
        <button class="set-status" type="button" on:click={() => (settingsPage = 'account')}>
          <UpdateLine {channel} label={versionLabel} note={statusNote} />
        </button>

        <section class="set-section">
          <h4 class="set-title">Folders</h4>
          {#if savedList.length}
            <ul class="set-folders">
              {#each savedList as name}
                <li class:current={name === currentSaveName}>
                  <!-- A folder with no name rendered as an invisible, unlabelled
                       row: nothing to read and nothing obvious to click, so the
                       one folder you might actually want to remove was the one
                       you could not see. -->
                  <button
                    class="set-folder"
                    on:click={(event) => folderClicked(event, name)}
                    on:contextmenu={(event) => openFolderMenu(event, name)}
                    on:pointerdown={(event) => folderHoldStart(event, name)}
                    on:pointermove={(event) => folderPress.move({ x: event.clientX, y: event.clientY })}
                    on:pointerup={folderHoldEnd}
                    on:pointercancel={() => folderPress.cancel()}
                  >{name || '(unnamed folder)'}</button>
                  <!-- The folder's menu, where Move to the Bin is: the bin icon
                       on every row went (2026-12-23). -->
                  <button class="set-more" type="button" aria-label={`More for ${name || 'this folder'}`} on:click={(event) => openFolderMenuFrom(event, name)}>
                    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><circle cx="4" cy="10" r="1.6" fill="currentColor"/><circle cx="10" cy="10" r="1.6" fill="currentColor"/><circle cx="16" cy="10" r="1.6" fill="currentColor"/></svg>
                  </button>
                </li>
              {/each}
            </ul>
          {:else}
            <p class="empty-state">No folders yet.</p>
          {/if}
          <button class="set-row" type="button" on:click={handleCreateNewFile}>+ New folder</button>
          <button class="set-row quiet" type="button" on:click={openBin}>Bin{binCount ? ` (${binCount})` : ''}</button>
          {#if folderMenu}
            <BlockContextMenu
              x={folderMenu.x}
              y={folderMenu.y}
              items={[{ id: 'duplicate', label: 'Duplicate' }, { id: 'delete', label: 'Move to the Bin' }]}
              on:action={folderMenuAction}
              on:close={() => (folderMenu = null)}
            />
          {/if}
        </section>

        <section class="set-section">
          <h4 class="set-title">Look</h4>
          <!-- One row, the whole list a page of its own: with every theme
               here, Settings scrolled sideways or got long (2026-12-23). -->
          <button class="set-row set-theme" type="button" on:click={() => (settingsPage = 'themes')}>
            <span>Theme</span>
            {#if currentTheme}
              <span class="set-sample"><ThemeSample theme={currentTheme} compact /></span>
            {/if}
          </button>
          <div class="set-inline">
            <span>Blocks match theme</span>
            <button
              class="set-chip"
              class:on={blocksFollowTheme}
              type="button"
              title="Recolor this folder's blocks to match the theme. Syncs with the folder."
              aria-pressed={blocksFollowTheme}
              on:click={() => dispatch('toggleBlocksFollowTheme')}
            >Folder</button>
            <button
              class="set-chip"
              class:on={blocksFollowThemeAll}
              type="button"
              title="Apply to every folder on this device. Overrides the per-folder switch."
              aria-pressed={blocksFollowThemeAll}
              on:click={() => dispatch('toggleBlocksFollowThemeAll')}
            >All</button>
          </div>
        </section>

        <nav class="set-links" aria-label="More settings">
          <button type="button" on:click={() => (settingsPage = 'account')}>Account</button>
          <span aria-hidden="true">·</span>
          <button type="button" on:click={() => { settingsPage = 'advanced'; dispatch('advancedOpened'); }}>Advanced settings</button>
          <span aria-hidden="true">·</span>
          <button type="button" on:click={() => (settingsPage = 'help')}>Help</button>
        </nav>
      {/if}
      </div>
    </div>
  </details>
</div>
