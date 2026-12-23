<script>
  import { blocksOffCanvas } from '../utils/canvasShown.js';
  import { blockPickName } from '../utils/pageLayout.js';
  import { htmlToText } from '../utils/htmlToText.js';
  import ControlIcon from '../components/ControlIcon.svelte';
  import { createEventDispatcher, onMount, afterUpdate } from "svelte";
  import { getModeDefinition, getModeOptions, hasWallpaper } from "../Modes/modeRegistry.js";
  import ModeIcon from "../components/ModeIcon.svelte";
  import { getBlockDefinitions, getBlockDefinition } from "../components/blockRegistry.js";
  import { snapToNeutral } from '../utils/sliderSnap.js';
  import { addBackgroundPatch, usesPortraitBackground, backgroundCropKey, cropBackgroundPatch } from '../utils/modeBackground.js';
  import CropEditor from '../components/CropEditor.svelte';
  import { fitControls } from '../utils/controlsOverflow.js';
  import { readAsDataUrl } from '../utils/dataUrl.js';
  import { phoneMenuTiles, phoneMenuSections, MORE_ACTIONS } from '../utils/phoneMenu.js';

  export let mode;
  export let modeLabels = {};
  export let currentSaveName;
  export let focusedBlockId = null;
  /** The folder's blocks: on the Canvas, Add block also offers those it does not show. */
  export let blocks = [];
  export let simpleNoteColumnCount = 2;
  export let singleNoteSettings = {};
  export let canvasBackgroundSettings = {};
  export let colors = {};
  /**
   * Asked before a background is applied: a background is kept inside the
   * folder, and one too large stops the whole folder syncing. App answers,
   * because the answer needs the account -- see inlinePictureVerdict.
   */
  export let mayUseBackground = async () => true;


  const dispatch = createEventDispatcher();
  let fileInputRef;
  let compactUI = false; // now for <= 1024px
  let showMobileMenu = false;
  let menuRef;
  let toggleRef;
  let modeMenuRef;
  let modeButtonRef;
  let modeMenuDesktopRef;
  let modeButtonDesktopRef;
  let addBlockMenuRef;
  let addBlockButtonRef;
  let addBlockMenuDesktopRef;
  let addBlockButtonDesktopRef;
  let mobileQuickActionsRef;
  let showModeLadder = false;
  let showAddBlockMenu = false;

  /** The modes offered, in the order chosen on this device (App, utils/controlsLayout.js); every mode when not given. */
  export let modeIds = null;
  $: modeOptions = Array.isArray(modeIds) && modeIds.length
    ? modeIds.map(id => ({ id, label: getModeDefinition(id).label, locked: false }))
    : getModeOptions();
  $: activeModeDefinition = getModeDefinition(mode);

  const defaultColors = {
    panelBg: "#111111b0",
    textColor: "#ffffff",
    buttonBg: "#333333",
    buttonText: "#ffffff",
    borderColor: "#444444",
    inputBg: "#1d1d1d"
  };

  $: theme = { ...defaultColors, ...(colors || {}) };
  $: leftCssVars = Object.entries({
    // A bar is the colour of the text around it and its groove is the
    // background behind it. In this panel the text around it is button text:
    // almost everything in the left controls is a button, so that is what the
    // controls read as. `textColor` is a second, usually paler colour that only
    // the Bg panel's prose was using — which is exactly why that panel looked
    // like it belonged to something else.
    "--sb-track": theme.panelBg,
    "--sb-thumb": theme.buttonText,
    "--left-panel-bg": theme.panelBg,
    "--left-text-color": theme.textColor,
    "--left-button-bg": theme.buttonBg,
    "--left-button-text": theme.buttonText,
    "--left-border-color": theme.borderColor,
    "--left-input-bg": theme.inputBg
  })
    .map(([name, value]) => `${name}: ${value}`)
    .join("; ");


  $: isSimpleNoteMode = Boolean(activeModeDefinition?.settings?.simpleColumns);
  // Every mode draws the folder's one wallpaper, kept in Canvas's
  // settings -- see hasWallpaper in modeRegistry.js. The others read it with a
  // theme's own wallpaper filled in where the folder has none, which Canvas
  // deliberately does not; that is the only difference between them.
  $: usesSharedWallpaper = mode !== "default" && hasWallpaper(mode);
  $: hasModeBackground = hasWallpaper(mode);

  // ── How much of the bar fits on one line ──────────────────────────
  //
  // Above the 1024px breakpoint the bar used to hold everything and simply
  // wrap, which costs a strip of the window on every screen that is not 1920
  // wide. Now the controls there is no room for go behind a More button, least
  // used first — the decision, and why it is measured rather than guessed from
  // breakpoints, is in utils/controlsOverflow.js.
  //
  // At 1024 and under nothing changes: the whole bar is already a panel behind
  // the Menu button, so everything belongs on it.
  let barWidth = 0;
  let menuButtonWidth = 0;
  let controlWidths = {};
  let moreOpen = false;
  let moreRef;

  $: presentControls = [
    'mode',
    'addBlock',
    'moveBlock',
    'clear',
    'export',
    'import',
    'undo',
    'redo',
    'fileName',
    ...(isSimpleNoteMode ? ['columns'] : []),
    ...(hasModeBackground ? ['bg'] : [])
  ];

  $: layout = compactUI
    ? { bar: presentControls, menu: [] }
    : fitControls({
        present: presentControls,
        widths: controlWidths,
        available: barWidth,
        gap: 8,
        menuWidth: menuButtonWidth || 96,
        // Getting to another mode and putting something on the page are what
        // the bar is for; they are drawn outside the loop and so must stay.
        alwaysOnBar: ['mode', 'addBlock']
      });

  $: barControls = layout.bar.filter((id) => id !== 'mode' && id !== 'addBlock');
  $: if (!layout.menu.length) moreOpen = false;

  // Widths are read back off the bar rather than written down anywhere: a
  // control is as wide as this theme's font and this mode's labels make it, and
  // the only thing that knows that is the browser. A control that has moved
  // into the menu keeps the width it had on the bar, which is what lets it come
  // back when the window is widened again.
  //
  // Only measured on the wide bar. In the compact panel every control is
  // stretched to the panel's width, and recording that would say a button is
  // 236px wide for ever after.
  // The room the bar has is not always the width it currently occupies.
  //
  // When everything fits, it is: the bar grows to fill the header's line, so
  // the width it is given is exactly the width it may use. That measurement
  // costs nothing and does not depend on what the bar is holding, which is what
  // keeps this from chasing its own tail.
  //
  // When it does not fit, the number is a lie in the expensive direction. The
  // header is a wrapping row, so an overlong bar makes the header wrap and hands
  // the bar a whole line of its own — at which point it measures as having more
  // room than ever, having just taken a second line to get it. So a bar that has
  // wrapped anything is told it has a pixel less than it is using, which puts
  // one control into the menu; the next pass measures an unwrapped bar and gets
  // the truth. It settles in a frame or two and never oscillates, because the
  // squeeze only ever applies while something is still wrapped.
  //
  // Arithmetic was tried first — the header's width, less each of the other
  // things on it — and it is not worth repeating. Margins have to be counted or
  // a band of widths around 1320px wraps anyway; and once they are counted, the
  // `margin-left: auto` that pushes the right-hand controls over reads as a
  // thousand pixels of cost rather than as the free space it actually is.
  function rowOf(el) {
    const box = el.getBoundingClientRect();
    return box.height ? Math.round(box.top) : null;
  }

  function measureAvailable() {
    const header = menuRef?.closest('.controls');
    if (!header || compactUI) return;

    const items = [...menuRef.querySelectorAll(':scope > [data-control]')];
    const moreButton = menuRef.querySelector('.lc-more');
    const onBar = moreButton ? [...items, moreButton] : items;
    if (!onBar.length) return;

    const rows = new Set();
    for (const el of onBar) {
      const row = rowOf(el);
      if (row !== null) rows.add(row);
    }
    for (const sibling of header.children) {
      if (sibling.contains(menuRef)) continue;
      const row = rowOf(sibling);
      if (row !== null) rows.add(row);
    }

    const style = getComputedStyle(menuRef);
    const gap = parseFloat(style.columnGap || style.gap) || 0;
    const using = onBar.reduce(
      (total, el, index) => total + el.getBoundingClientRect().width + (index ? gap : 0),
      0
    );

    // Measured the same way as every other width, and not with a clientWidth
    // binding. clientWidth leaves out the border, so the button was counted two
    // or three pixels wider here than it was budgeted for over there — and a
    // squeeze of one pixel cannot survive a discrepancy of three. The bar sat
    // wrapped at every width under 1175 because of it.
    if (moreButton) {
      const width = moreButton.getBoundingClientRect().width;
      if (width && Math.abs(menuButtonWidth - width) > 0.5) menuButtonWidth = width;
    }

    const room = rows.size > 1 ? using - 1 : menuRef.getBoundingClientRect().width;
    if (Math.abs(barWidth - room) > 0.5) barWidth = room;
  }

  function measureControls() {
    measureAvailable();
    if (compactUI || !menuRef) return;

    let changed = false;
    const next = { ...controlWidths };
    for (const el of menuRef.querySelectorAll(':scope > [data-control]')) {
      const id = el.dataset.control;
      const width = el.getBoundingClientRect().width;
      if (!width) continue;
      if (Math.abs((next[id] || 0) - width) > 0.5) {
        next[id] = width;
        changed = true;
      }
    }
    if (changed) controlWidths = next;
  }

  afterUpdate(measureControls);
  $: backgroundSettingsKey = "default";
  $: backgroundSettings = usesSharedWallpaper ? singleNoteSettings : canvasBackgroundSettings;
  $: availableAddBlockTypes = activeModeDefinition?.addBlockTypes || [];
  $: canAddBlock = (type) => availableAddBlockTypes.includes(type);
  $: addBlockDefinitions = getBlockDefinitions(availableAddBlockTypes);

  function addBlock(type) {
    if (!canAddBlock(type)) return;
    dispatch("addBlock", type);
  }

  $: phoneTiles = phoneMenuTiles(availableAddBlockTypes, type => getBlockDefinition(type).label);
  $: phoneSections = phoneMenuSections(presentControls);
  let phoneMoreOpen = false;
  $: if (!showMobileMenu) phoneMoreOpen = false;

  // A tile closes the menu: the new block is drawn underneath it.
  function addFromMenu(type) {
    addBlock(type);
    showMobileMenu = false;
  }

  // On the Canvas, the folder's blocks it does not show -- inside a page, or
  // hidden from it -- offered back under Add block (utils/canvasShown.js,
  // asked 2026-11-22: "you can easily add a block that just doesn't show yet
  // on canvas").
  $: offCanvas = mode === 'default' ? blocksOffCanvas(blocks) : [];
  function showOnCanvas(id) {
    showAddBlockMenu = false;
    dispatch("showOnCanvas", id);
  }

  function clear() {
    dispatch("clear");
  }


  function exportJSON() {
    dispatch("exportJSON");
  }

  // The folder's name. Typing changes nothing until Enter or leaving the
  // field, and then the folder is renamed -- not a second folder made under
  // the new name, which is what writing straight into the open folder's name
  // used to do. Escape puts the name back. Asked for on 2026-10-05.
  let nameDraft = currentSaveName || '';
  let editingName = false;
  $: if (!editingName) nameDraft = currentSaveName || '';

  function commitName(event) {
    editingName = false;
    const to = nameDraft.trim();
    if (to && to !== currentSaveName) dispatch('renameFolder', { to });
    nameDraft = currentSaveName || '';
    // Written back by hand: when the draft returns to the value last drawn,
    // Svelte sees no change and leaves whatever was typed in the field. A
    // refused rename then still showed the refused name. The new name
    // arrives through currentSaveName once the rename is done.
    if (event?.currentTarget) event.currentTarget.value = nameDraft;
  }

  function onNameKey(event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.currentTarget.blur();
    } else if (event.key === 'Escape') {
      nameDraft = currentSaveName || '';
      event.currentTarget.blur();
    }
  }

  function importJSON(event) {
    dispatch("importJSON", event);
  }

  function triggerFileInput() {
    fileInputRef.click();
  }

  function toggleModeMenu() {
    showModeLadder = !showModeLadder;
    if (showModeLadder) showAddBlockMenu = false;
    if (compactUI && showModeLadder) showMobileMenu = false;
  }

  function toggleAddBlockMenu() {
    showAddBlockMenu = !showAddBlockMenu;
    if (showAddBlockMenu) showModeLadder = false;
    if (compactUI && showAddBlockMenu) showMobileMenu = false;
  }

  function selectMode(nextMode) {
    dispatch("setMode", nextMode);
    showModeLadder = false;
  }

  // "moveUp" moves a block earlier in the mode's order and "moveDown" later.
  // What that looks like on screen depends on the mode, which is why these are
  // named for the direction the arrow points rather than for the event.
  //
  // Simple Note lays blocks out in reading order, so earlier is higher up and
  // the arrows mean exactly what they show. Everywhere else the order runs the
  // other way against the layout, and the buttons were wired accordingly —
  // which left Simple Note with two arrows that each did the opposite of their
  // icon.
  $: arrowsFollowReadingOrder = mode === 'simple';

  function moveTowardsTop() {
    if (!focusedBlockId) return;
    dispatch(arrowsFollowReadingOrder ? 'moveUp' : 'moveDown');
  }

  function moveTowardsBottom() {
    if (!focusedBlockId) return;
    dispatch(arrowsFollowReadingOrder ? 'moveDown' : 'moveUp');
  }

  function handleSimpleColumnInput(event) {
    const next = Math.max(1, Number.parseInt(event.currentTarget.value, 10) || 1);
    dispatch("modeSettingChange", { columnCount: next });
  }

  // The wallpaper's two pictures, a tall one and a wide one. The panel reads
  // and writes whichever this screen is showing, chosen by its shape as every
  // mode chooses (usesPortraitBackground). It went by the toolbar's 1024px
  // breakpoint, so a phone held sideways showed the wide picture while the
  // panel changed the tall one (2026-10-26).
  let bgPanelOpen = false;
  let portraitScreen = false;
  $: bgImageKey = portraitScreen ? 'backgroundImageMobile' : 'backgroundImage';
  // Read from and written to whichever mode is showing, so one panel serves
  // both. Everything below is otherwise identical between them.
  $: bgImage = backgroundSettings?.[bgImageKey] || '';
  $: bgOpacity = backgroundSettings?.bgOpacity ?? 100;
  $: bgBlur = backgroundSettings?.bgBlur ?? 0;
  $: bgLuminosity = backgroundSettings?.bgLuminosity ?? 100;
  // Pictures pasted into the note. They follow the wallpaper unless told not
  // to, so the two extra dials are only shown once that is turned off — a pair
  // of sliders that cannot do anything is worse than no sliders.
  $: imagesFollowBackground = backgroundSettings?.imagesFollowBackground === true;
  $: imageOpacity = backgroundSettings?.imageOpacity ?? 100;
  $: imageLuminosity = backgroundSettings?.imageLuminosity ?? 100;
  $: bgSize = backgroundSettings?.bgSize || 'cover';

  // A 0–200 range has more values than the panel has pixels, so dragging skips
  // roughly two in five of them — 100 among them, which is the one people want
  // back. A drag is pulled onto it; the arrow keys are not, because they could
  // always reach every value and this must not take that away. See
  // utils/sliderSnap.js.
  let draggingSlider = false;
  function startSliderDrag() { draggingSlider = true; }
  function endSliderDrag() { draggingSlider = false; }

  function luminosityFromEvent(event) {
    return snapToNeutral(Number(event.target.value), 100, { snapping: draggingSlider });
  }

  function setBgSetting(patch) {
    dispatch('modeSettingChange', { [backgroundSettingsKey]: patch });
  }
  async function onBgFileChange(event) {
    const file = event.target?.files?.[0];
    if (!file) return;
    // Captured now: the slot follows the window width, which can change
    // while the answer is being waited for.
    const key = bgImageKey;
    event.target.value = '';
    const src = await readAsDataUrl(file);
    if (!(await mayUseBackground(src.length))) return;
    setBgSetting(addBackgroundPatch(backgroundSettings, key, src));
  }
  // Cropping the background (asked 2026-12-17: "being able to crop
  // background images so that you can better choose how an image is shown as
  // background, using the crop component"): the crop editor pictures use,
  // saved beside this screen's picture in the folder (utils/modeBackground.js).
  // Reset then Crop is the whole picture again.
  let croppingBg = false;
  let croppingKey = 'backgroundImage';
  let croppingSrc = '';
  function startBgCrop() {
    croppingKey = bgImageKey;
    croppingSrc = bgImage;
    croppingBg = true;
  }
  function applyBgCrop(crop) {
    croppingBg = false;
    setBgSetting(cropBackgroundPatch(croppingKey, crop));
  }

  function clearBgImage() {
    // Clearing the slot is enough for an image the reader picked, but a
    // background the theme supplied isn't stored in the file at all — it has
    // to be opted out of, or it would reappear on the next render.
    if (backgroundSettings?.backgroundFromTheme) {
      setBgSetting({ backgroundImage: '', backgroundImageMobile: '', bgThemeOptOut: true });
      return;
    }
    setBgSetting({ [bgImageKey]: '', [backgroundCropKey(bgImageKey)]: null });
  }

  function checkWidth() {
    compactUI = window.innerWidth <= 1024;
    portraitScreen = usesPortraitBackground({ width: window.innerWidth, height: window.innerHeight });
    measureAvailable();
  }

  function elementContainsTarget(element, target) {
    return Boolean(element && target && element.contains(target));
  }

  function clickedInsideAny(target, elements = []) {
    return elements.some((element) => elementContainsTarget(element, target));
  }

  // Close when clicking outside to put for after button click on mobile phones and right controls too 
  function handleClickOutside(event) {
    const target = event.target;
    if (moreOpen && !elementContainsTarget(moreRef, target)) moreOpen = false;

    if (
      showMobileMenu &&
      !clickedInsideAny(target, [menuRef, toggleRef, mobileQuickActionsRef])
    ) {
      showMobileMenu = false;
    }

    if (
      showModeLadder &&
      !clickedInsideAny(target, [
        modeMenuRef,
        modeButtonRef,
        modeMenuDesktopRef,
        modeButtonDesktopRef
      ])
    ) {
      showModeLadder = false;
    }

    // The Bg panel closes the same way the mode menu does: any click outside
    // it, and nothing else -- a scroll is not a click, so it stays open while
    // the page is scrolled. Asked for on 2026-09-28. Found by class rather
    // than by one element, because the panel is drawn in whichever place the
    // Bg button is -- the bar, or the More menu.
    if (bgPanelOpen && !target?.closest?.('.bg-settings-wrap')) {
      bgPanelOpen = false;
    }

    if (
      showAddBlockMenu &&
      !clickedInsideAny(target, [
        addBlockMenuRef,
        addBlockButtonRef,
        addBlockMenuDesktopRef,
        addBlockButtonDesktopRef
      ])
    ) {
      showAddBlockMenu = false;
    }
  }


onMount(() => {
  checkWidth();
  window.addEventListener("resize", checkWidth);
  window.addEventListener("orientationchange", checkWidth);
  window.addEventListener("click", handleClickOutside); // << add this

  // The window is not the only thing that changes the room on this line. The
  // controls on the right of the header grow and shrink on their own — a sync
  // status appearing, a file name getting longer — and none of that is a window
  // resize. Watching the header itself catches both.
  const header = menuRef?.closest('.controls');
  const watcher =
    header && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measureAvailable) : null;
  if (watcher && header) watcher.observe(header);

  return () => {
    window.removeEventListener("resize", checkWidth);
    window.removeEventListener("orientationchange", checkWidth);
    window.removeEventListener("click", handleClickOutside); // << cleanup
    watcher?.disconnect();
  };
});

</script>

{#snippet fromThisFolder()}
  {#if offCanvas.length}
    <div class="add-from-folder" role="presentation">From this folder</div>
    {#each offCanvas as block (block.id)}
      <!-- Its kind beside its name: a course's notes and its task list are
           both called "Mathematics". -->
      <button class="add-from-folder-item" title="Show on the Canvas" on:click={() => showOnCanvas(block.id)}>↩ {blockPickName(block, htmlToText)} <span class="add-from-folder-kind">{getBlockDefinition(block.type).label}</span></button>
    {/each}
  {/if}
{/snippet}



<style>
  .left-controls-wrapper {
    display: contents;
  }

  .left-controls {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    flex-grow: 1;
    color: var(--left-text-color, inherit);
  }

  /* What did not fit. The button looks like the others because it is one of
     them — it is where a control went, not a different kind of thing. */
  .lc-more {
    position: relative;
    display: inline-flex;
  }

  .lc-more-menu {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    z-index: 1002;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
    min-width: 190px;
    padding: 8px;
    border-radius: 12px;
    /* The panel the compact menu uses, so the two are one thing wearing two
       shapes rather than two panels that have to be kept looking alike. */
    background: var(--app-popup-bg, var(--left-panel-bg, #111111f0));
    /* What this pop-up sits on, for what is drawn inside it -- a checkbox's
       tick, a slider's groove. The panel's own colour is clear on a
       see-through theme, which left a filled box with no tick. */
    --sb-track: var(--app-popup-bg, var(--left-panel-bg, #111111f0));
    box-shadow: 0 6px 14px rgba(0, 0, 0, 0.35);
    /* The Bg panel is anchored inside its own control and has to be able to
       reach past this box; clipping it would be a panel with no bottom. */
    overflow: visible;
  }

  .lc-more-menu > :global([data-control]) {
    width: 100%;
    justify-content: flex-start;
  }

  .lc-more-menu :global(.thin-button-row) {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
  }


  /* Not checkboxes: they are drawn by the shared rule in app.css, and a border
     and padding meant for a text field turns one back into a grey box. */
  .left-controls-wrapper button,
  .left-controls-wrapper input:not([type="checkbox"]) {
    border-radius: 6px;
    border: 1px solid var(--left-border-color, #444444);
    transition: background 0.2s ease, color 0.2s ease, border-color 0.2s ease;
  }

  /* The toolbar buttons declare the theme's button colours but were rendering
     the #333/#fff fallbacks on every theme — the palette reaches the element
     (the field below resolves the same variables correctly) but this rule was
     losing the cascade. Restating it one level deeper settles it, so the
     buttons and their icons finally follow the theme. */
  .left-controls-wrapper .left-controls button {
    background: var(--left-button-bg, #333333);
    color: var(--left-button-text, #ffffff);
  }

  /* The folder name sits among the buttons but isn't one, so it reads as a
     quieter field: no filled background, just a hairline that firms up when
     focused. Text follows the button colour so it belongs to the same set. */
  .file-name-field {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    /* border-box so the hairline doesn't push it 2px taller than the buttons */
    box-sizing: border-box;
    min-height: 42px;
    padding: 0 11px;
    border-radius: 8px;
    border: 1px solid color-mix(in srgb, var(--left-button-text, #ffffff) 26%, transparent);
    background: color-mix(in srgb, var(--left-button-text, #ffffff) 7%, transparent);
    color: var(--left-button-text, #ffffff);
    transition: border-color 0.15s ease, background 0.15s ease;
  }
  .file-name-field:focus-within {
    border-color: color-mix(in srgb, var(--left-button-text, #ffffff) 60%, transparent);
    background: color-mix(in srgb, var(--left-button-text, #ffffff) 12%, transparent);
  }
  .left-controls-wrapper .file-name-field input {
    border: none;
    background: none;
    color: inherit;
    padding: 0;
    min-height: 0;
    width: 11ch;
    /* Same type as the buttons, so the name sits among them as an equal
       rather than reading as small print. */
    font: inherit;
    outline: none;
  }
  .left-controls-wrapper .file-name-field input::placeholder {
    color: inherit;
    opacity: 0.5;
  }

  .mode-switcher {
    position: relative;
    display: inline-flex;
    align-items: center;
  }

  .mode-ladder {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    min-width: 200px;
    background: var(--app-popup-bg, var(--left-panel-bg, #111111));
    /* What this pop-up sits on, for what is drawn inside it -- a checkbox's
       tick, a slider's groove. The panel's own colour is clear on a
       see-through theme, which left a filled box with no tick. */
    --sb-track: var(--app-popup-bg, var(--left-panel-bg, #111111));
    border: 1px solid var(--left-border-color, #333333);
    border-radius: 10px;
    padding: 6px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    z-index: 1002;
    box-shadow: 0 12px 20px rgba(0, 0, 0, 0.35);
  }

  .mode-ladder button {
    width: 100%;
    text-align: left;
    padding: 8px 10px;
  }

  .mode-ladder button.active {
    background: color-mix(in srgb, var(--left-text-color, #ffffff) 20%, transparent);
    border-color: color-mix(in srgb, var(--left-text-color, #ffffff) 45%, transparent);
  }


  .add-block-menu {
    position: relative;
    display: inline-flex;
    align-items: center;
  }

  /* Blocks the Canvas does not show, under the kinds to add. */
  .add-from-folder {
    margin: 6px 4px 2px;
    padding-top: 6px;
    border-top: 1px solid color-mix(in srgb, currentColor 20%, transparent);
    font-size: 0.75rem;
    opacity: 0.65;
  }
  .add-from-folder-kind {
    opacity: 0.55;
    font-size: 0.8em;
  }
  .add-from-folder-item {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 260px;
  }

  .add-block-list {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    min-width: 190px;
    background: var(--app-popup-bg, var(--left-panel-bg, #111111));
    /* What this pop-up sits on, for what is drawn inside it -- a checkbox's
       tick, a slider's groove. The panel's own colour is clear on a
       see-through theme, which left a filled box with no tick. */
    --sb-track: var(--app-popup-bg, var(--left-panel-bg, #111111));
    border: 1px solid var(--left-border-color, #333333);
    border-radius: 10px;
    padding: 6px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    z-index: 1002;
    box-shadow: 0 12px 20px rgba(0, 0, 0, 0.35);
  }

  .add-block-list button {
    width: 100%;
    text-align: left;
    padding: 8px 10px;
  }


  .left-controls-wrapper button {
    background: var(--left-button-bg, #333333);
    color: var(--left-button-text, #ffffff);
    padding: 8px 12px;
    min-height: 42px;
    cursor: pointer;
    /* Icon and label on one baseline, with a consistent gap, now that the
       icons are elements rather than glyphs inside the text. */
    display: inline-flex;
    align-items: center;
    gap: 7px;
    white-space: nowrap;
  }

  .left-controls-wrapper button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .left-controls-wrapper input:not([type="checkbox"]) {
    background: var(--left-input-bg, #1d1d1d);
    color: var(--left-text-color, #ffffff);
    padding: 6px 8px;
  }


  .thin-button-row {
    display: inline-flex;
    gap: 8px;
  }

  .thin-action-btn {
    width: 54px;
    min-width: 54px;
    padding-inline: 0;
    justify-content: center;
  }

  .compact-toggle-btn {
    display: none;
  }

  .mobile-quick-actions {
    display: none;
    position: static;
    align-items: center;
    flex-wrap: nowrap;
    gap: 8px;
    white-space: nowrap;
  }

  /* Matches the buttons it sits between: same height, same type, and the
     button text colour rather than the panel's. */
  .simple-columns-control {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--left-button-text, #ffffff);
    font: inherit;
    /* Buttons carry 500 from the base stylesheet; `font: inherit` alone picks
       up the panel's 400 and the control reads lighter than its neighbours. */
    font-weight: 500;
    background: var(--left-button-bg, #333333);
    border: 1px solid var(--left-border-color, #444444);
    border-radius: 6px;
    padding: 0 10px;
    height: 42px;
    box-sizing: border-box;
  }

  /* Only the width is set here. The track, thumb and colour come from the
     shared range styling, which follows the theme — the old max-height
     squashed the thumb flat and the accent-color pinned it to one colour. */
  .simple-columns-control input[type="range"] {
    width: min(150px, 18vw);
    cursor: pointer;
  }

  .simple-columns-value {
    min-width: 1.25rem;
    text-align: center;
  }

  /* ── Single Note Mode background image ─────────────────── */
  .bg-settings-wrap { position: relative; display: inline-flex; align-items: center; }
  /* No colour of its own while open, like every other button on the bar --
     asked for on 2026-09-28. (The phone menu still turns its ▾ over.) */
  .bg-panel {
    position: absolute;
    /* The Bg button sits at the end of the toolbar, so open leftwards —
       anchoring left ran the panel off the right edge of the window. */
    right: 0;
    top: calc(100% + 6px);
    z-index: 1002;
    width: 260px;
    background: var(--app-popup-bg, var(--left-panel-bg, #111111));
    /* What this pop-up sits on, for what is drawn inside it -- a checkbox's
       tick, a slider's groove. The panel's own colour is clear on a
       see-through theme, which left a filled box with no tick. */
    --sb-track: var(--app-popup-bg, var(--left-panel-bg, #111111));
    border: 1px solid var(--left-border-color, #333333);
    border-radius: 10px;
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 9px;
    box-shadow: 0 12px 28px rgba(0,0,0,0.55);
  }
  .bg-panel-row { display: flex; gap: 6px; }

  .bg-section-divider {
    height: 1px;
    background: color-mix(in srgb, var(--left-button-text, #ffffff) 18%, transparent);
  }
  .bg-check-row {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    color: var(--left-button-text, #ffffff);
  }
  .bg-check-row input {
    cursor: pointer;
  }
  .bg-file-btn {
    flex: 1;
    text-align: center;
    background: var(--left-button-bg, #333333);
    border: 1px solid var(--left-border-color, #444444);
    border-radius: 7px;
    color: var(--left-button-text, #ffffff);
    padding: 6px 8px;
    font-size: 0.8rem;
    cursor: pointer;
  }
  .bg-clear-btn {
    background: rgba(255,90,90,0.15);
    border: 1px solid rgba(255,90,90,0.4);
    border-radius: 7px;
    color: #ff9b9b;
    padding: 6px 8px;
    font-size: 0.8rem;
    cursor: pointer;
  }
  .bg-slider-row {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.78rem;
    color: var(--left-button-text, #ffffff);
  }
  .bg-slider-row > span:first-child { width: 62px; flex-shrink: 0; }

  /* Coloured from --sb-thumb and --sb-track like every other slider and
     scrollbar in the app. In this panel those are the panel's own text and
     background, so a bar matches the writing next to it — which is the rule
     everywhere: text colour for text and for bars, background colour for
     backgrounds.

     The geometry below stays, because it fixes something the shared rule does
     not. */
  /* The native thumb can only travel between half-a-thumb from each end, so a
     full-width track always leaves a gap the handle can never reach. Draw the
     track ourselves inset by that same half-thumb (--r) and the handle lines
     up with both ends exactly. */
  .bg-slider {
    /* --r is half the thumb; the thumb is exactly as tall as the input and its
       track, so it centres on the drawn bar without any nudging. */
    --r: 8px;
    position: relative;
    flex: 1;
    min-width: 0;
    height: calc(var(--r) * 2);
    display: block;
  }
  .bg-slider::before,
  .bg-slider::after {
    content: '';
    position: absolute;
    left: var(--r);
    right: var(--r);
    top: 50%;
    height: 4px;
    margin-top: -2px;
    border-radius: 999px;
    pointer-events: none;
  }
  .bg-slider::before {
    background: color-mix(in srgb, var(--sb-thumb, #ffffff) 28%, var(--sb-track, transparent));
  }
  .bg-slider::after {
    right: auto;
    width: calc((100% - var(--r) * 2) * var(--fill, 0%) / 100%);
    background: var(--sb-thumb, #ffffff);
  }

  .bg-slider input[type="range"] {
    -webkit-appearance: none;
    appearance: none;
    display: block;
    position: relative;
    z-index: 1;
    width: 100%;
    height: calc(var(--r) * 2);
    margin: 0;
    padding: 0;
    /* the UA border would add 1px a side and shove the thumb off the bar */
    border: none;
    box-sizing: border-box;
    background: transparent;
    cursor: pointer;
  }
  .bg-slider input[type="range"]::-webkit-slider-runnable-track {
    height: calc(var(--r) * 2);
    background: transparent;
    border: none;
  }
  .bg-slider input[type="range"]::-moz-range-track {
    height: calc(var(--r) * 2);
    background: transparent;
    border: none;
  }
  .bg-slider input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: calc(var(--r) * 2);
    height: calc(var(--r) * 2);
    margin-top: 0; /* thumb == track height, so no offset is needed */
    border-radius: 50%;
    background: var(--sb-thumb, #ffffff);
    border: none;
    cursor: pointer;
  }
  .bg-slider input[type="range"]::-moz-range-thumb {
    width: calc(var(--r) * 2);
    height: calc(var(--r) * 2);
    border-radius: 50%;
    background: var(--sb-thumb, #ffffff);
    border: none;
    cursor: pointer;
  }

  .bg-val { width: 42px; text-align: right; flex-shrink: 0; font-variant-numeric: tabular-nums; opacity: 0.85; }
  .bg-size-toggle { display: flex; gap: 4px; flex: 1; }
  .bg-size-toggle button {
    flex: 1;
    background: var(--left-button-bg, #333333);
    border: 1px solid var(--left-border-color, #444444);
    border-radius: 6px;
    color: var(--left-button-text, #ffffff);
    padding: 4px;
    font-size: 0.76rem;
    cursor: pointer;
  }
  /* Tinted from the panel's own text rather than a fixed blue, which belonged
     to no theme and was simply the colour somebody had to hand. */
  .bg-size-toggle button.active {
    background: color-mix(in srgb, var(--left-button-text, #ffffff) 22%, transparent);
    border-color: color-mix(in srgb, var(--left-button-text, #ffffff) 45%, transparent);
    color: var(--left-button-text, #ffffff);
  }

  @media (max-width: 1024px) {
    /* Phone controls don't need desktop's 42px hit targets — trimming them is
       what lets the header bar itself get short. */
    .left-controls-wrapper button {
      min-height: 36px;
      padding: 5px 11px;
      font-size: 0.98rem;
    }

    .left-controls {
      display: none;
      flex-direction: column;
      align-items: stretch;
      gap: 3px;
      background: var(--app-popup-bg, var(--left-panel-bg, #111111f0));
      /* What this pop-up sits on, for what is drawn inside it -- a checkbox's
         tick, a slider's groove. The panel's own colour is clear on a
         see-through theme, which left a filled box with no tick. */
      --sb-track: var(--app-popup-bg, var(--left-panel-bg, #111111f0));
      padding: 12px;
      border-radius: 12px;
      position: fixed;
      top: var(--popup-top, calc(var(--controls-height, 56px) + 8px));
      bottom: var(--popup-bottom, auto);
      left: 8px;
      right: auto;
      /* Wide enough for the buttons' words and the folder's name (asked
         2026-11-10: "the menu settings area isn't wide enough"). */
      width: min(200px, calc(100vw - 16px));
      max-height: calc(100dvh - var(--controls-height, 56px) - 16px);
      overflow: auto;
      z-index: 1002;
      box-shadow: 0 6px 14px rgba(0, 0, 0, 0.35);
    }

    /* The bg panel needs real room for its sliders — widen the whole
       menu column while it's open instead of squeezing the panel into
       the narrow button-width column (or letting it get clipped by
       this list's own overflow:auto escaping it). */
    .left-controls.bg-panel-open {
      width: min(260px, calc(100vw - 16px));
    }

    .left-controls > button,
    .left-controls > input,
    .left-controls > .mode-switcher,
    .left-controls > .add-block-menu,
    .left-controls > .bg-settings-wrap {
      width: 100%;
    }

    .left-controls > input {
      max-width: 100%;
      box-sizing: border-box;
    }

    /* The folder's name, as wide as the buttons and no wider: the field sat
       in a label the rule above never reached. */
    .left-controls > .file-name-field {
      width: 100%;
      min-width: 0;
    }
    .left-controls > .file-name-field input {
      width: 100%;
      min-width: 0;
      box-sizing: border-box;
    }

    .left-controls .thin-button-row {
      width: 100%;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }

    .left-controls .thin-action-btn {
      width: 100%;
      min-width: 0;
    }
    .left-controls.show {
      display: flex;
    }
    .compact-toggle-btn {
      display: inline-flex;
    }

    .mobile-quick-actions {
      display: inline-flex;
    }

    .mobile-only {
      display: none;
    }

    /* The phone Menu (utils/phoneMenu.js). Everything takes the panel's own
       button text, tinted for what stands out -- no colour of its own. */
    /* Not the whole width (asked 2026-12-23): four tiles still fit. */
    .left-controls:has(.pm-tiles) {
      width: min(calc(100vw - 16px), 288px);
      box-sizing: border-box;
      gap: 8px;
    }
    .pm-head,
    .pm-move {
      display: flex;
      align-items: center;
      gap: 6px;
      width: 100%;
    }
    .left-controls-wrapper .pm-name {
      width: 100%;
      box-sizing: border-box;
      field-sizing: content;
      min-height: 40px;
      resize: none;
      overflow: hidden;
      padding: 8px 10px;
      font: inherit;
      font-size: 0.98rem;
      line-height: 1.35;
      overflow-wrap: anywhere;
      color: var(--left-button-text, #ffffff);
      background: color-mix(in srgb, var(--left-button-text, #ffffff) 8%, transparent);
      border: 1px solid color-mix(in srgb, var(--left-button-text, #ffffff) 22%, transparent);
      border-radius: 8px;
    }
    .left-controls-wrapper .pm-name::placeholder {
      color: color-mix(in srgb, var(--left-button-text, #ffffff) 55%, transparent);
    }
    .left-controls-wrapper .pm-icon {
      width: 40px;
      min-width: 40px;
      height: 40px;
      padding: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .pm-label {
      font-size: 0.72rem;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      opacity: 0.65;
      color: var(--left-button-text, #ffffff);
      margin-top: 2px;
    }
    .pm-tiles {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 6px;
      width: 100%;
    }
    .left-controls-wrapper .pm-tile {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      min-height: 58px;
      padding: 6px 2px;
      font-size: 0.78rem;
      min-width: 0;
    }
    .pm-tile span {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .pm-folder {
      display: flex;
      flex-direction: column;
      gap: 3px;
      width: 100%;
    }
    .pm-move span {
      flex: 1;
      color: var(--left-button-text, #ffffff);
      font-size: 0.92rem;
    }
    .left-controls-wrapper .pm-more {
      width: 100%;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .pm-more::after {
      content: '▾';
      font-size: 0.7rem;
      opacity: 0.7;
      transition: transform 0.15s ease;
    }
    .pm-more.active::after {
      transform: rotate(180deg);
    }
    .pm-more-list {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 6px;
      width: 100%;
    }
    .pm-more-list :global(button) {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      min-width: 0;
      padding: 5px 4px;
    }

    .simple-columns-control {
      display: none;
    }

    .mode-ladder,
    .add-block-list {
      position: fixed;
      top: var(--popup-top, calc(var(--controls-height, 56px) + 8px));
      bottom: var(--popup-bottom, auto);
      left: 8px;
      right: auto;
      max-height: calc(100dvh - var(--controls-height, 56px) - 16px);
      overflow: auto;

    }

    .mode-ladder {
      width: min(220px, calc(100vw - 16px));
      min-width: 200px;
    }

    .add-block-list {
      width: min(140px, calc(100vw - 16px));
      min-width: 120px;
    }

    /* The bg panel expands inline in the mobile menu instead of floating
       as a detached popover — it's part of the same scrollable list as
       every other control here, so it should behave like one. */
    .bg-settings-wrap {
      display: flex;
      flex-direction: column;
      align-items: stretch;
    }

    .bg-settings-wrap > button {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .bg-settings-wrap > button::after {
      content: '▾';
      font-size: 0.7rem;
      opacity: 0.7;
      transition: transform 0.15s ease;
    }

    .bg-settings-wrap > button.active::after {
      transform: rotate(180deg);
    }

    .bg-panel {
      position: static;
      width: 100%;
      box-sizing: border-box;
      margin-top: 6px;
    }

  }

  .mode-ladder button {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  /* A phone with the bar at the bottom: the modes as a sheet rising from the
     bar, three to a row, an icon over each name (asked 2026-11-10). */
  @media (max-width: 700px) {
    :global(.app.phone-bar-bottom) .mode-sheet {
      left: 8px;
      right: 8px;
      width: auto;
      min-width: 0;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 6px;
      padding: 10px;
    }
    :global(.app.phone-bar-bottom) .mode-sheet button {
      flex-direction: column;
      justify-content: center;
      gap: 4px;
      min-height: 64px;
      font-size: 0.78rem;
      text-align: center;
    }
    /* Short of width (Page's buttons, or music in the bar): the icons alone. */
    :global(.app.crowded-bar) .bar-label {
      display: none;
    }
  }
</style>

<div class="left-controls-wrapper" style={leftCssVars}>
  <!-- Toggle button for <= 1024px -->
  {#if compactUI}


    <!-- Mode first, then Menu. Asked for: "the mode should always be the first
         button". It is the same order the bar has on a computer, where Mode
         leads and everything else follows it, and the one control that is
         never behind anything else should not be the one you reach past. -->
    <div class="mobile-quick-actions" bind:this={mobileQuickActionsRef}>
      <div class="mode-switcher">
        <button
          bind:this={modeButtonRef}
          on:click={toggleModeMenu}
          aria-haspopup="listbox"
          aria-expanded={showModeLadder}
        >
          <ControlIcon name="mode" />
          <span class="bar-label">Mode</span>
        </button>
        {#if showModeLadder}
          <!-- On a phone with the bar at the bottom, a sheet of every mode
               rising from it, an icon and a name each (stage b). -->
          <div class="mode-ladder mode-sheet" data-popup bind:this={modeMenuRef} role="listbox">
            {#each modeOptions as option}
              <button
                class:active={option.id === mode}
                on:click={() => selectMode(option.id)}
                role="option"
                aria-selected={option.id === mode}
                disabled={option.locked}
              >
                <ModeIcon mode={option.id} size={20} />
                <span>{option.label}</span>
              </button>
            {/each}
          </div>
        {/if}
      </div>

      <button
        class="compact-toggle-btn"
        bind:this={toggleRef}
        on:click={() => (showMobileMenu = !showMobileMenu)}
      >
        <ControlIcon name={showMobileMenu ? 'close' : 'menu'} />
        <span class="bar-label">{showMobileMenu ? "Close" : "Menu"}</span>
      </button>
    </div>
  {/if}

  <!-- Controls -->
  <div
    class="left-controls {showMobileMenu ? 'show' : ''}"
    data-popup={compactUI ? '' : undefined}
    class:bg-panel-open={hasModeBackground && bgPanelOpen}
    bind:this={menuRef}
  >
    <div class="mode-switcher mobile-only" data-control="mode">
      <button
        bind:this={modeButtonDesktopRef}
        on:click={toggleModeMenu}
        aria-haspopup="listbox"
        aria-expanded={showModeLadder}
      >
        <ControlIcon name="mode" />
        {modeLabels?.[mode] ?? mode}
      </button>
      {#if showModeLadder}
        <div class="mode-ladder" data-popup bind:this={modeMenuDesktopRef} role="listbox">
          {#each modeOptions as option}
            <button
              class:active={option.id === mode}
              on:click={() => selectMode(option.id)}
              role="option"
              aria-selected={option.id === mode}
              disabled={option.locked}
            >
              {option.label}
            </button>
          {/each}
        </div>
      {/if}
    </div>
    <div class="add-block-menu mobile-only" data-control="addBlock">
      <button
        bind:this={addBlockButtonDesktopRef}
        on:click={toggleAddBlockMenu}
        aria-haspopup="listbox"
        aria-expanded={showAddBlockMenu}
      >
        <ControlIcon name="plus" />
        Add block
      </button>
      {#if showAddBlockMenu}
        <div class="add-block-list" data-popup bind:this={addBlockMenuDesktopRef} role="listbox">
          {#each addBlockDefinitions as blockDef}
            <button on:click={() => addBlock(blockDef.type)}>{blockDef.icon} {blockDef.label}</button>
          {/each}
          {@render fromThisFolder()}
        </div>
      {/if}
    </div>
    {#if compactUI}
      {@render phoneMenu()}
    {:else}
    {#each barControls as id (id)}
      {@render overflowControl(id)}
    {/each}

    {#if layout.menu.length}
      <div class="lc-more" bind:this={moreRef}>
        <button
          class="lc-more-btn"
          class:active={moreOpen}
          title="The controls there is no room for"
          aria-expanded={moreOpen}
          on:click={() => (moreOpen = !moreOpen)}
        >
          <ControlIcon name="menu" /> More
        </button>
        {#if moreOpen}
          <div class="lc-more-menu" data-popup>
            {#each layout.menu as id (id)}
              {@render overflowControl(id)}
            {/each}
          </div>
        {/if}
      </div>
    {/if}

    {/if}

    <input
      type="file"
      accept="application/json,.json,application/zip,.zip"
      on:change={importJSON}
      bind:this={fileInputRef}
      style="display: none"
    />
  </div>
</div>

{#snippet phoneMenu()}
  <!-- A phone: the agreed short menu (utils/phoneMenu.js, asked 2026-12-23).
       A computer keeps the long buttons above. -->
  {#each phoneSections as section (section)}
    {#if section === 'history'}
      <div class="pm-head">
        <button class="pm-icon" on:click={() => dispatch('undo')} aria-label="Undo" title="Undo"><ControlIcon name="undo" size={18} /></button>
        <button class="pm-icon" on:click={() => dispatch('redo')} aria-label="Redo" title="Redo"><ControlIcon name="redo" size={18} /></button>
      </div>
      <!-- The folder's name on a line of its own, wrapping, so a long one is
           seen whole, in the panel's own writing (asked 2026-12-23). Enter
           keeps it, as in the field on a computer. -->
      <textarea
        class="pm-name"
        rows="1"
        value={nameDraft}
        placeholder="Folder name"
        aria-label="Folder name"
        on:focus={() => (editingName = true)}
        on:input={(event) => (nameDraft = event.currentTarget.value.replace(/\n/g, ''))}
        on:keydown={onNameKey}
        on:blur={commitName}
      ></textarea>
    {:else if section === 'add'}
      <div class="pm-label">Add</div>
      <div class="pm-tiles">
        {#each phoneTiles as tile (tile.type)}
          <button class="pm-tile" on:click={() => addFromMenu(tile.type)}>
            <ControlIcon name={`block-${tile.type}`} size={20} />
            <span>{tile.label}</span>
          </button>
        {/each}
      </div>
      {#if offCanvas.length}
        <div class="pm-folder">{@render fromThisFolder()}</div>
      {/if}
    {:else if section === 'background'}
      {@render overflowControl('bg')}
    {:else if section === 'move'}
      <div class="pm-move">
        <span>Move the block</span>
        <button class="pm-icon" on:click={moveTowardsTop} disabled={!focusedBlockId} aria-label="Move block up" title="Move block up"><ControlIcon name="up" size={18} /></button>
        <button class="pm-icon" on:click={moveTowardsBottom} disabled={!focusedBlockId} aria-label="Move block down" title="Move block down"><ControlIcon name="down" size={18} /></button>
      </div>
    {:else if section === 'more'}
      <button class="pm-more" class:active={phoneMoreOpen} aria-expanded={phoneMoreOpen} on:click={() => (phoneMoreOpen = !phoneMoreOpen)}>More</button>
      {#if phoneMoreOpen}
        <div class="pm-more-list">
          {#each MORE_ACTIONS as id (id)}
            {@render overflowControl(id)}
          {/each}
        </div>
      {/if}
    {/if}
  {/each}
{/snippet}

{#snippet overflowControl(id)}
  {#if id === 'moveBlock'}
    <div data-control="moveBlock" class="thin-button-row">
      <button
        class="thin-action-btn"
        on:click={moveTowardsBottom}
        disabled={!focusedBlockId}
        aria-label="Move block down"
        title="Move block down"
      >
        <ControlIcon name="down" />
      </button>
      <button
        class="thin-action-btn"
        on:click={moveTowardsTop}
        disabled={!focusedBlockId}
        aria-label="Move block up"
        title="Move block up"
      >
        <ControlIcon name="up" />
      </button>
    </div>
  {:else if id === 'clear'}
    <button data-control="clear" on:click={clear}><ControlIcon name="trash" /> Clear</button>
  {:else if id === 'export'}
    <button data-control="export" on:click={exportJSON}><ControlIcon name="export" /> Export</button>
  {:else if id === 'import'}
    <button data-control="import" on:click={triggerFileInput}><ControlIcon name="import" /> Import</button>
  {:else if id === 'undo'}
    <button data-control="undo" on:click={() => dispatch('undo')}><ControlIcon name="undo" /> Undo</button>
  {:else if id === 'redo'}
    <button data-control="redo" on:click={() => dispatch('redo')}><ControlIcon name="redo" /> Redo</button>
  {:else if id === 'fileName'}
    <label data-control="fileName" class="file-name-field">
      <input
        value={nameDraft}
        placeholder="File name"
        on:focus={() => (editingName = true)}
        on:input={(event) => (nameDraft = event.currentTarget.value)}
        on:keydown={onNameKey}
        on:blur={commitName}
      />
    </label>
  {:else if id === 'columns'}
      <label data-control="columns" class="simple-columns-control mobile-only">
        Columns
        <input
          type="range"
          min="1"
          max="6"
          step="1"
          value={simpleNoteColumnCount}
          on:input={handleSimpleColumnInput}
        />
        <span class="simple-columns-value">{simpleNoteColumnCount}</span>
      </label>
  {:else if id === 'bg'}
      <div data-control="bg" class="bg-settings-wrap">
        <button
          class:active={bgPanelOpen}
          on:click={() => (bgPanelOpen = !bgPanelOpen)}
        >
          {compactUI ? 'Background' : 'Bg'}
        </button>
        {#if bgPanelOpen}
          <div class="bg-panel" data-popup>
            <div class="bg-panel-row">
              <label class="bg-file-btn">
                {bgImage ? 'Change image' : 'Choose image'}
                <input type="file" accept="image/*" on:change={onBgFileChange} hidden />
              </label>
              {#if bgImage && !backgroundSettings?.backgroundFromTheme}
                <button class="bg-clear-btn" on:click={startBgCrop}>Crop</button>
              {/if}
              {#if bgImage}
                <button class="bg-clear-btn" on:click={clearBgImage}>Remove</button>
              {/if}
            </div>
            {#if bgImage}
              <label class="bg-slider-row">
                <span>Opacity</span>
                <span class="bg-slider" on:pointerdown={startSliderDrag} on:pointerup={endSliderDrag} on:pointercancel={endSliderDrag} on:pointerleave={endSliderDrag} style="--fill: {bgOpacity}%">
                  <input type="range" min="0" max="100" step="1" value={bgOpacity}
                    on:input={(e) => setBgSetting({ bgOpacity: Number(e.target.value) })} />
                </span>
                <span class="bg-val">{Math.round(bgOpacity)}%</span>
              </label>
              <label class="bg-slider-row">
                <span>Blur</span>
                <span class="bg-slider" on:pointerdown={startSliderDrag} on:pointerup={endSliderDrag} on:pointercancel={endSliderDrag} on:pointerleave={endSliderDrag} style="--fill: {(bgBlur / 20) * 100}%">
                  <input type="range" min="0" max="20" step="1" value={bgBlur}
                    on:input={(e) => setBgSetting({ bgBlur: Number(e.target.value) })} />
                </span>
                <span class="bg-val">{bgBlur}px</span>
              </label>
              <label class="bg-slider-row">
                <span>Luminosity</span>
                <span class="bg-slider" on:pointerdown={startSliderDrag} on:pointerup={endSliderDrag} on:pointercancel={endSliderDrag} on:pointerleave={endSliderDrag} style="--fill: {(bgLuminosity / 200) * 100}%">
                  <input type="range" min="0" max="200" step="1" value={bgLuminosity}
                    on:input={(e) => setBgSetting({ bgLuminosity: luminosityFromEvent(e) })} />
                </span>
                <span class="bg-val">{Math.round(bgLuminosity)}%</span>
              </label>

              <div class="bg-slider-row">
                <span>Fit</span>
                <div class="bg-size-toggle">
                  <button class:active={bgSize === 'cover'} on:click={() => setBgSetting({ bgSize: 'cover' })}>Cover</button>
                  <button class:active={bgSize === 'contain'} on:click={() => setBgSetting({ bgSize: 'contain' })}>Contain</button>
                </div>
              </div>
            {/if}
            <!-- Outside the wallpaper condition on purpose: a picture pasted
                 into a note is whatever brightness it happened to be, and that
                 is worth turning down whether or not the folder has a
                 background.

                 "Follow" is only offered when there is a wallpaper to follow.
                 With none, it hid these sliders behind a choice that did
                 nothing, and the pictures had no dials anyone could see --
                 reported as the option having been removed. See
                 picturesFollowWallpaper in utils/modeBackground.js. -->
            <div class="bg-section-divider" role="presentation"></div>

            {#if bgImage}
              <label class="bg-check-row">
                <input
                  type="checkbox"
                  checked={imagesFollowBackground}
                  on:change={(e) => setBgSetting({ imagesFollowBackground: e.target.checked, imagesFollowChosen: true })}
                />
                <span>Pictures in the note follow these</span>
              </label>
            {/if}

            {#if !bgImage || !imagesFollowBackground}
              <label class="bg-slider-row">
                <span>Picture opacity</span>
                <span class="bg-slider" on:pointerdown={startSliderDrag} on:pointerup={endSliderDrag} on:pointercancel={endSliderDrag} on:pointerleave={endSliderDrag} style="--fill: {imageOpacity}%">
                  <input type="range" min="0" max="100" step="1" value={imageOpacity}
                    on:input={(e) => setBgSetting({ imageOpacity: Number(e.target.value) })} />
                </span>
                <span class="bg-val">{Math.round(imageOpacity)}%</span>
              </label>
              <label class="bg-slider-row">
                <span>Picture luminosity</span>
                <span class="bg-slider" on:pointerdown={startSliderDrag} on:pointerup={endSliderDrag} on:pointercancel={endSliderDrag} on:pointerleave={endSliderDrag} style="--fill: {(imageLuminosity / 200) * 100}%">
                  <input type="range" min="0" max="200" step="1" value={imageLuminosity}
                    on:input={(e) => setBgSetting({ imageLuminosity: luminosityFromEvent(e) })} />
                </span>
                <span class="bg-val">{Math.round(imageLuminosity)}%</span>
              </label>
            {/if}
          </div>
        {/if}
      </div>
  {/if}
{/snippet}

{#if croppingBg}
  <CropEditor
    src={croppingSrc}
    crop={backgroundSettings?.[backgroundCropKey(croppingKey)] || null}
    on:apply={(e) => applyBgCrop(e.detail)}
    on:close={() => (croppingBg = false)}
  />
{/if}
