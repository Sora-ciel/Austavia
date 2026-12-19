<script>
  import { savePicture } from '../utils/savePicture.js';
  import { scrollKeepingAnchor, zoomTargetAfterWheel, easedScale, wheelPixels } from '../utils/canvasZoom.js';
  import { scrollTargetAfterWheel, glidedScroll, wheelGlide } from '../utils/canvasScroll.js';
  import { onMenuEvent, onRightRelease } from '../utils/rightPress.js';
  import { createEventDispatcher, onMount, onDestroy, tick } from 'svelte';
  import { setCanvasScale, setCanvasRef } from '../canvasState.js';
  import ModeBackground from '../components/ModeBackground.svelte';
  import { MIN_CANVAS_WIDTH, MIN_ZOOM, MAX_ZOOM, getInitialCanvasScale, canvasExtent, CANVAS_ROOM } from '../utils/canvasFit.js';
  import { htmlToText as htmlToPlainText } from '../utils/htmlToText.js';
  import Block from '../components/Block.svelte';
  import { galleryOf } from '../utils/gallery.js';
  import { cropBlockUpdate } from '../utils/cropImage.js';
  import Lightbox from '../components/Lightbox.svelte';
  import BlockContextMenu from '../components/BlockContextMenu.svelte';
  import { usesPortraitBackground } from '../utils/modeBackground.js';
  import { nestedScrollerTakesWheel, canvasMustTakeWheel } from '../utils/scrollOwnership.js';
  import { scrollerUnderPointer } from '../utils/scrollerUnderPointer.js';
  import { recallScroll, rememberScroll } from '../utils/scrollMemory.js';
  import { blocksOnCanvas, canvasChoice } from '../utils/canvasShown.js';
  import { pictureUrl } from '../utils/pictureStore.js';


  export let mode;
  // The folder currently open. Only used to notice when it changes, so the
  // zoom can go back to where a folder is meant to open at.
  export let openFolder = '';

  // The music library, and what the app's one player is doing with it. A
  // music block is a view onto these rather than a player of its own.
  export let library = { tracks: [], playlists: [] };
  export let nowPlayingId = null;
  export let isPlaying = false;
  // The folder's wallpaper, the same settings Single Note uses. Normalising is
  // in utils/modeBackground.js and the drawing is ModeBackground.svelte, so the
  // two modes cannot drift apart.
  export let backgroundSettings = {};
  export let blocks;
  // What the Canvas shows: not the blocks inside a page, which their page
  // block previews, nor any hidden from it (utils/canvasShown.js).
  $: shown = blocksOnCanvas(blocks);

  export let canvasRef;
  export let focusedBlockId;
  export let canvasColors = {};

  // Keep shared state module in sync so App can read viewport without bind:this
  $: setCanvasScale(scale);
  $: setCanvasRef(canvasRef);

  const MIN_CANVAS_HEIGHT = 320;
  const BLOCK_MARGIN_LEFT = 5;
  const BLOCK_MARGIN_RIGHT = 5;
  const MOBILE_BREAKPOINT = 1024;
  const BLOCK_MARGIN_BOTTOM = 20;

  // Worked out here rather than passed in, the same way Single Note does it —
  // a wallpaper can differ between a phone and a desktop, and the mode that
  // draws it is the one that knows which screen it is on.
  // By the screen's shape, as every other mode and a resize here already
  // chose (usesPortraitBackground). It started by width alone, so a screen
  // 1024px wide or less held sideways -- a tablet, a small laptop -- opened
  // the Canvas on the tall picture, or none, while every other mode showed
  // the wide one (found 2026-12-19, looking into "three different
  // backgrounds" on a tablet, a PC and a phone).
  let isMobileViewport =
    typeof window !== 'undefined' &&
    usesPortraitBackground({ width: window.innerWidth, height: window.innerHeight });

  let scale = 1;
  let lastDistance = null;
  let lastMidpoint = null;
  let canvasWidth = MIN_CANVAS_WIDTH;
  let canvasHeight = MIN_CANVAS_HEIGHT;
  let contentOffsetX = 0;

  // ── Lightbox ─────────────────────────────────────────────────────
  let lbOpen = false;
  let gallery = { images: [], blockIds: [], crops: {}, start: 0 };

  // Every picture of the folder, in order, and which block each is
  // (utils/gallery.js), so the viewer can crop the one shown.
  function openCanvasLightbox(event) {
    gallery = galleryOf(shown, event.detail.src);
    lbOpen = true;
  }

  // Right-click grab pan
  let isPanning = false;
  let hasPanned = false;
  let panStartX = 0;
  let panStartY = 0;
  let panScrollLeft = 0;
  let panScrollTop = 0;
  const PAN_MOVE_THRESHOLD = 4;

  const dispatch = createEventDispatcher();


  function deleteBlockHandler(event) {
   dispatch ('delete', event.detail);
  }

  function updateBlockHandler(event) {
    const detail = { ...event.detail };
    const nextPosition = detail?.position;

    if (nextPosition) {
      const x = Number(nextPosition.x);
      const y = Number(nextPosition.y);

      detail.position = {
        ...nextPosition,
        ...(Number.isFinite(x) ? { x: Math.max(0, x) } : {}),
        ...(Number.isFinite(y) ? { y: Math.max(0, y) } : {})
      };
    }

    dispatch('update', detail);
  }

  function focusToggleHandler(event) {
    dispatch('focusToggle', event.detail);
  }


  function getDistance(touches) {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function getMidpoint(touches) {
    return {
      x: (touches[0].clientX + touches[1].clientX) / 2,
      y: (touches[0].clientY + touches[1].clientY) / 2
    };
  }

  function getHorizontalMargins() {
    if (typeof window !== 'undefined' && window.innerWidth <= MOBILE_BREAKPOINT) {
      return { left: 0, right: 0 };
    }

    return { left: BLOCK_MARGIN_LEFT, right: BLOCK_MARGIN_RIGHT };
  }

  // Measured in canvasFit.js (canvasExtent), where the rule that left is
  // held like top is written down and tested.
  function measureCanvasFromBlocks() {
    const margins = getHorizontalMargins();
    return canvasExtent(shown, {
      marginLeft: margins.left,
      marginRight: margins.right,
      marginBottom: BLOCK_MARGIN_BOTTOM,
      minWidth: MIN_CANVAS_WIDTH,
      minHeight: MIN_CANVAS_HEIGHT,
      // A screen past the last block, to bring it to the middle (canvasFit.js).
      roomRight: CANVAS_ROOM.right,
      roomBottom: CANVAS_ROOM.bottom
    });
  }

  function getViewportScaleFloor() {
    const controlsHeight = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--controls-height')) || 56;
    const availableWidth = Math.max(window.innerWidth, 1);
    const availableHeight = Math.max(window.innerHeight - controlsHeight, 1);
    const fittedScale = Math.min(availableWidth / canvasWidth, availableHeight / canvasHeight);
    return Math.min(1, fittedScale);
  }

  // Deterministic "home" zoom based purely on screen size (not content),
  // so first mount and the Ctrl+middle-click reset always land on the same
  // zoom. Shared with App.svelte's media-fit/placement math (canvasFit.js)
  // so both pieces always agree on what "the screen at opening zoom" means.
  function getInitialScale() {
    return getInitialCanvasScale();
  }

  function getMinAllowedScale() {
    return Math.min(MIN_ZOOM, getViewportScaleFloor());
  }

  function fitToViewport() {
    zoomTarget = null;
    stopScrollGlide();
    if (!canvasRef) return;
    scale = getInitialScale();
    canvasRef.scrollLeft = 0;
    canvasRef.scrollTop = 0;
  }

  function onTouchStart(event) {
    if (event.touches.length !== 2) return;
    lastDistance = getDistance(event.touches);
    lastMidpoint = getMidpoint(event.touches);
  }

  function onTouchMove(event) {
    if (event.touches.length !== 2 || !lastDistance || !canvasRef) return;
    if (event.cancelable) event.preventDefault();

    const newDistance = getDistance(event.touches);
    const newMidpoint = getMidpoint(event.touches);
    const oldScale = scale;
    const nextScale = Math.max(getMinAllowedScale(), Math.min(MAX_ZOOM, oldScale * (newDistance / lastDistance)));
    if (nextScale === oldScale) return;

    const rect = canvasRef.getBoundingClientRect();
    const anchorX = (lastMidpoint?.x ?? newMidpoint.x) - rect.left;
    const anchorY = (lastMidpoint?.y ?? newMidpoint.y) - rect.top;
    // Follows the fingers, so no glide; the scroll still waits for the new size.
    zoomTarget = null;
    stopScrollGlide();
    zoomTo(nextScale, anchorX, anchorY);

    lastDistance = newDistance;
    lastMidpoint = newMidpoint;
  }


  // What is under the pointer, as the rule in utils/scrollOwnership.js needs it.
  //
  // The rule is not here because it was deleted from here once — it looked like
  // the cause of a different scrolling complaint, nothing failed when it went,
  // and the only record that anyone had wanted it was a conversation months
  // earlier. Walking the DOM needs a DOM and stays here; what gets decided does
  // not.
  // Shared with Simple Note (utils/scrollerUnderPointer.js).
  function nestedScrollerUnderPointer(event) {
    return scrollerUnderPointer(event, canvasRef, {
      blockSelector: '[data-block-id]',
      isFocused: block => block.classList.contains('focused')
    });
  }

  function onWheel(event) {
    if (!canvasRef) return;

    if (!event.ctrlKey) {
      const found = nestedScrollerUnderPointer(event);
      if (nestedScrollerTakesWheel(found)) return;

      const canScrollHorizontally = canvasRef.scrollWidth > canvasRef.clientWidth;
      const canScrollVertically = canvasRef.scrollHeight > canvasRef.clientHeight;

      // Which way it goes (utils/canvasScroll.js wheelGlide): one way only,
      // that way; both ways -- every canvas with blocks, now that it reaches
      // a screen past the last one (CANVAS_ROOM, asked 2026-12-17) -- down
      // with the wheel, sideways with Shift + wheel. Taken by the canvas
      // either way, so it glides rather than jumping a notch (2026-12-12).
      const move = wheelGlide(event, { x: canScrollHorizontally, y: canScrollVertically });
      if (!move) {
        // Nothing to scroll here -- but a block that has been refused the
        // wheel would still get it from the browser, so it is kept from it.
        if (canvasMustTakeWheel(found) && event.cancelable) event.preventDefault();
        return;
      }
      if (event.cancelable) event.preventDefault();
      glideBy(move.dx, move.dy);
      return;
    }

    if (event.cancelable) event.preventDefault();
    stopScrollGlide();

    // Where the zoom is headed; it glides there a part of the way each frame
    // (utils/canvasZoom.js).
    const rect = canvasRef.getBoundingClientRect();
    zoomAnchor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    zoomTarget = zoomTargetAfterWheel(zoomTarget ?? scale, wheelPixels(event), { min: getMinAllowedScale(), max: MAX_ZOOM });
    if (!zoomFrame) zoomFrame = requestAnimationFrame(glideZoom);
  }

  // Where the Canvas's own wheel scrolling is headed; the view glides there a
  // share of the way each frame instead of jumping a notch at once (asked
  // 2026-12-12, "can we have it not being jumpy"; utils/canvasScroll.js). The
  // position is kept here as a fraction, since the element rounds scrollTop.
  // Asked for less motion, it moves at once as before.
  let scrollTarget = null;
  let scrollAt = null;
  let scrollFrame = 0;
  const reducedMotion = () =>
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function glideBy(dx, dy) {
    if (!canvasRef) return;
    if (reducedMotion()) {
      canvasRef.scrollLeft += dx;
      canvasRef.scrollTop += dy;
      return;
    }
    if (!scrollTarget) {
      scrollAt = { left: canvasRef.scrollLeft, top: canvasRef.scrollTop };
      scrollTarget = { ...scrollAt };
    }
    scrollTarget = {
      left: scrollTargetAfterWheel(scrollTarget.left, dx, { max: canvasRef.scrollWidth - canvasRef.clientWidth }),
      top: scrollTargetAfterWheel(scrollTarget.top, dy, { max: canvasRef.scrollHeight - canvasRef.clientHeight })
    };
    if (!scrollFrame) scrollFrame = requestAnimationFrame(glideScroll);
  }
  function glideScroll() {
    if (!canvasRef || !scrollTarget) return stopScrollGlide();
    scrollAt = {
      left: glidedScroll(scrollAt.left, scrollTarget.left),
      top: glidedScroll(scrollAt.top, scrollTarget.top)
    };
    canvasRef.scrollLeft = scrollAt.left;
    canvasRef.scrollTop = scrollAt.top;
    if (scrollAt.left === scrollTarget.left && scrollAt.top === scrollTarget.top) return stopScrollGlide();
    scrollFrame = requestAnimationFrame(glideScroll);
  }
  function stopScrollGlide() {
    if (scrollFrame) cancelAnimationFrame(scrollFrame);
    scrollFrame = 0;
    scrollTarget = null;
    scrollAt = null;
  }
  onDestroy(stopScrollGlide);

  let zoomTarget = null;
  let zoomAnchor = { x: 0, y: 0 };
  let zoomFrame = 0;
  onDestroy(() => { if (zoomFrame) cancelAnimationFrame(zoomFrame); zoomFrame = 0; zoomTarget = null; });
  async function glideZoom() {
    if (!canvasRef || zoomTarget == null) { zoomFrame = 0; zoomTarget = null; return; }
    await zoomTo(easedScale(scale, zoomTarget), zoomAnchor.x, zoomAnchor.y);
    if (zoomTarget == null || scale === zoomTarget) { zoomFrame = 0; zoomTarget = null; return; }
    zoomFrame = requestAnimationFrame(glideZoom);
  }

  /**
   * The zoom set to `next`, the point under (`anchorX`, `anchorY`) kept where
   * it is. The scroll is set once the board has its new size: set before, it
   * was cut short at the old size's edge, and the view jumped.
   */
  async function zoomTo(next, anchorX, anchorY) {
    if (!canvasRef || next === scale) return;
    const { left, top } = scrollKeepingAnchor({
      scrollLeft: canvasRef.scrollLeft, scrollTop: canvasRef.scrollTop, anchorX, anchorY, from: scale, to: next
    });
    scale = next;
    await tick();
    if (!canvasRef) return;
    canvasRef.scrollLeft = left;
    canvasRef.scrollTop = top;
  }




  function startRightClickPan(event) {
    if (!canvasRef) return;
    isPanning = true;
    hasPanned = false;
    panStartX = event.clientX;
    panStartY = event.clientY;
    panScrollLeft = canvasRef.scrollLeft;
    panScrollTop = canvasRef.scrollTop;
    document.addEventListener('mousemove', onPanMove);
    document.addEventListener('mouseup', stopRightClickPan);
  }

  function onPanMove(event) {
    if (!isPanning || !canvasRef) return;
    const dx = event.clientX - panStartX;
    const dy = event.clientY - panStartY;
    if (!hasPanned && (Math.abs(dx) > PAN_MOVE_THRESHOLD || Math.abs(dy) > PAN_MOVE_THRESHOLD)) {
      hasPanned = true;
    }
    canvasRef.scrollLeft = panScrollLeft - dx;
    canvasRef.scrollTop  = panScrollTop  - dy;
  }

  function stopRightClickPan() {
    if (!isPanning) return;
    isPanning = false;
    document.removeEventListener('mousemove', onPanMove);
    document.removeEventListener('mouseup', stopRightClickPan);
    // A menu asked for during the press (Linux) opens now, unless it was a
    // roam (utils/rightPress.js).
    const waiting = menuWaiting;
    menuWaiting = null;
    if (onRightRelease({ menuWaiting: Boolean(waiting), panned: hasPanned }) === 'open') {
      hasPanned = false;
      openMenuAt(waiting);
    }
  }
  let menuWaiting = null;

  function onMouseDown(event) {
    if (event.ctrlKey && event.button === 1) {
      if (event.cancelable) event.preventDefault();
      // Reset to the deterministic screen-based home zoom (same as first mount)
      zoomTarget = null;
      if (canvasRef) {
        scale = getInitialScale();
        canvasRef.scrollLeft = 0;
        canvasRef.scrollTop = 0;
      }
      return;
    }
    if (event.button === 2) {
      // The block pressed, kept for the menu: by the time the menu event
      // comes, a press on a block's header has reached the Canvas instead of
      // the block, which left the header with no menu (reported 2026-11-26).
      rightPressBlockId = event.target?.closest?.('[data-block-id]')?.dataset.blockId || null;
      event.preventDefault();
      startRightClickPan(event);
    }
  }
  let rightPressBlockId = null;

  // Canvas block context menu
  let canvasCtxMenu = { open: false, x: 0, y: 0 };
  let canvasCtxBlock = null;
  let canvasLongPressTimer;
  let canvasLongPressBlockId = null;

  function closeCanvasCtxMenu() {
    canvasCtxMenu = { open: false, x: 0, y: 0 };
    canvasCtxBlock = null;
  }

  function openCanvasCtxMenuForBlock(blockId, x, y) {
    const block = blocks.find(b => b.id === blockId);
    if (!block) return;
    canvasCtxBlock = block;
    canvasCtxMenu = { open: true, x, y };
  }

  function onContextMenu(event) {
    event.preventDefault();
    const blockId = event.target?.closest?.('[data-block-id]')?.dataset.blockId || rightPressBlockId;
    const at = { blockId, x: event.clientX, y: event.clientY };
    // On Linux this comes at the press, while the right button is still held
    // for a roam; on Windows, after it is let go (utils/rightPress.js).
    const outcome = onMenuEvent({ pressed: isPanning, panned: hasPanned });
    if (outcome === 'later') {
      menuWaiting = at;
      return;
    }
    hasPanned = false;
    rightPressBlockId = null;
    if (outcome === 'open') openMenuAt(at);
  }

  function openMenuAt({ blockId, x, y }) {
    rightPressBlockId = null;
    if (!blockId) return;
    openCanvasCtxMenuForBlock(blockId, x, y);
  }

  function onCanvasTouchStart(event) {
    if (event.touches?.length !== 1) return;
    const blockEl = event.target?.closest?.('[data-block-id]');
    if (!blockEl) return;
    const blockId = blockEl.dataset.blockId;
    const touch = event.touches[0];
    canvasLongPressBlockId = blockId;
    clearTimeout(canvasLongPressTimer);
    canvasLongPressTimer = setTimeout(() => {
      openCanvasCtxMenuForBlock(canvasLongPressBlockId, touch.clientX, touch.clientY);
    }, 550);
  }

  function onCanvasTouchMove() {
    clearTimeout(canvasLongPressTimer);
  }

  function onCanvasTouchEnd() {
    clearTimeout(canvasLongPressTimer);
  }

  function buildCanvasMenuItems(block) {
    if (!block) return [];
    const items = [];
    if (block.type === 'image') {
      const src = typeof block.src === 'string' ? block.src : (block.resolvedSrc || '');
      if (src) {
        items.push({ id: 'saveMedia', label: 'Save image' });
        items.push({ id: 'copyMedia', label: 'Copy to clipboard' });
      }
    }
    if (block.type === 'text' || block.type === 'cleantext') {
      if (block.content) items.push({ id: 'copyText', label: 'Copy text' });
    }
    // Off the Canvas only: still in the folder, its pages and every other
    // mode; Add block > From this folder brings it back. A block pressed
    // inside a page's preview is not loose on the Canvas: it can be put there.
    items.push(shown.some(b => b.id === block.id)
      ? { id: 'hideFromCanvas', label: 'Hide from Canvas' }
      : { id: 'showOnCanvas', label: 'Show on Canvas too' });
    items.push({ id: 'delete', label: 'Delete block', variant: 'danger' });
    return items;
  }

  function handleCanvasColorChange(detail) {
    if (!canvasCtxBlock) return;
    const changed = {};
    if (detail.bgColor !== undefined) changed.bgColor = detail.bgColor;
    if (detail.textColor !== undefined) changed.textColor = detail.textColor;
    const keys = Object.keys(changed);
    if (!keys.length) return;
    // Live drag = no history; release (commit) = snapshot. Bump either way so
    // the canvas block (which caches its colors) re-renders for live preview.
    updateBlockHandler({ detail: { id: canvasCtxBlock.id, ...changed, changedKeys: keys, pushToHistory: !!detail.commit, bumpVersion: true } });
    // keep the open menu's swatches in sync
    canvasCtxBlock = { ...canvasCtxBlock, ...changed };
  }

  async function handleCanvasMenuAction(actionId) {
    const block = canvasCtxBlock;
    closeCanvasCtxMenu();
    if (!block) return;

    if (actionId === 'hideFromCanvas' || actionId === 'showOnCanvas') {
      const fields = canvasChoice(actionId === 'showOnCanvas');
      updateBlockHandler({ detail: { id: block.id, ...fields, changedKeys: Object.keys(fields), pushToHistory: true } });
    } else if (actionId === 'delete') {
      deleteBlockHandler({ detail: { id: block.id } });
    } else if (actionId === 'saveMedia') {
      // The screenshot's own way out (utils/savePicture.js, 2026-12-19): a
      // download link did nothing in the apps.
      const src = typeof block.src === 'string' ? block.src : (block.resolvedSrc || '');
      savePicture({ src, copy: block.copy || '' }).catch(error => console.warn('Could not save the picture:', error));
    } else if (actionId === 'copyMedia') {
      const src = typeof block.src === 'string' ? pictureUrl(block.src) : (block.resolvedSrc || '');
      if (src) {
        try {
          const res = await fetch(src);
          const blob = await res.blob();
          if (blob.type.startsWith('image/')) {
            await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
            return;
          }
        } catch {}
        try { await navigator.clipboard.writeText(src); } catch {}
      }
    } else if (actionId === 'copyText') {
      const text = htmlToPlainText(block.content);
      if (text) await navigator.clipboard.writeText(text).catch(() => {});
    }
  }

  function onTouchEnd(event) {
    if (event.touches.length < 2) {
      lastDistance = null;
      lastMidpoint = null;
    }
  }

  export function refitCanvas() {
    const measured = measureCanvasFromBlocks();
    canvasWidth = measured.width;
    canvasHeight = measured.height;
    contentOffsetX = measured.offsetX ?? 0;
    fitToViewport();
  }

  const defaultCanvasColors = {
    outerBg: '#000000',
    innerBg: '#000000'
  };

  $: canvasTheme = { ...defaultCanvasColors, ...(canvasColors || {}) };
  $: canvasCssVars = `--canvas-outer-bg: ${canvasTheme.outerBg}; --canvas-inner-bg: ${canvasTheme.innerBg};`;


  // Opening another folder used to keep whatever zoom the last one was left
  // at. The component is not rebuilt when the folder changes — only its blocks
  // are replaced — so the one refit on mount had already happened, and a folder
  // opened at 3x stayed at 3x while showing entirely different work.
  //
  // Guarded on the name having actually changed rather than on the blocks,
  // which change constantly while typing and would snap the zoom back
  // mid-edit.
  let fittedForFolder = null;
  $: if (canvasRef && openFolder !== fittedForFolder) {
    fittedForFolder = openFolder;
    refitCanvas();
  }

  onMount(() => {
    refitCanvas();

    const onResize = () => {
      isMobileViewport = usesPortraitBackground({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    // Some phones fire this before the new dimensions have settled into a
    // resize, so both are listened for and the handler is idempotent.
    window.addEventListener('orientationchange', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      stopRightClickPan();
    };
  });
</script>


<style>
.canvas {
  position: fixed;
  top: var(--bar-top, var(--controls-height, 56px));
  left: var(--bar-left, 0px);
  right: 0;
  bottom: var(--bar-bottom, 0px);
  background: var(--canvas-outer-bg, rgb(0, 0, 0));
  overflow: auto;
  touch-action: pan-x pan-y;
  --sb-track: var(--canvas-outer-bg, #000000);
  --sb-thumb: var(--canvas-inner-bg, #1a1a1a);
}

.canvas.panning {
  cursor: grabbing;
}
.canvas.panning * {
  pointer-events: none;
  user-select: none;
}



/* The board paints nothing at all.
 *
 * It used to fill itself with the inner background, which put an opaque sheet
 * between the viewport and everything behind it — so a wallpaper was covered
 * up, and the canvas showed two colours meeting at the board's edge whenever
 * the inner and outer ones differed at all.
 *
 * With the board transparent there is exactly one colour on the canvas, the
 * outer one, and a wallpaper is seen whole rather than through a hole the
 * shape of the board.
 */
.canvas-inner {
  position: absolute;
  inset: 0 auto auto 0;
  transform-origin: top left;
  background: transparent;
}

 .canvas-zoom-shell {
  position: relative;
  /* Above the wallpaper, which sits at the bottom of the viewport's stack. */
  z-index: 1;
  /* Transparent for the same reason the board is: it is the same sheet, one
     layer out. */
  background: transparent;
}

/* Pinned to the window and deliberately outside everything the zoom
   transforms, so the wallpaper neither scales with the board nor scrolls with
   it — it stays filling the screen the way Single Note's does. Clipped,
   because the layer inside bleeds past its edges to hide the soft border a
   blur would otherwise leave.

   Pinned to the window from its very top, behind the toolbar rather than
   below it, so a toolbar with any see-through in it shows the wallpaper
   instead of a strip of plain colour. Asked for on 2026-09-27: "the
   backgrounds of modes and folders should consider the controls space too,
   so when the controls have an opacity you can see the background behind
   them." The toolbar stays above it -- it is sticky at z-index 1000 -- so
   nothing here can cover a button. */
.canvas-bg-holder {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 0;
}

.canvas-content {
  width: 100%;
  height: 100%;
}



@media (max-width: 1024px) {
  .canvas {
  position: fixed;
  top: var(--bar-top, var(--controls-height, 56px));
  left: var(--bar-left, 0px);
  right: 0;
  bottom: var(--bar-bottom, 0px);
  background: var(--canvas-outer-bg, #141414);
  overflow: auto;
  }

  .canvas-zoom-shell {
    min-width: 100%;
  }
}

</style>




<div
  class="canvas"
  class:simple-note={mode === 'simple'}
  class:panning={isPanning}
  role="region"
  aria-label="Canvas viewport"
  bind:this={canvasRef}
  style={canvasCssVars}
  on:touchstart={(e) => { onTouchStart(e); onCanvasTouchStart(e); }}
  on:touchmove={(e) => { onTouchMove(e); onCanvasTouchMove(); }}
  on:touchend={(e) => { onTouchEnd(e); onCanvasTouchEnd(); }}
  on:wheel|nonpassive={onWheel}
  on:mousedown={onMouseDown}
  on:contextmenu={onContextMenu}
>
    <!-- Fixed to the canvas viewport rather than placed on the board, which is
         the whole point: the board is what the zoom scales, so a wallpaper
         inside it would grow and shrink with every zoom step. Out here it
         stays exactly where it is and keeps filling the screen, the way Single
         Note's does. -->
    <div class="canvas-bg-holder" aria-hidden="true">
      <ModeBackground settings={backgroundSettings} isMobile={isMobileViewport} />
    </div>

    <div
      class="canvas-zoom-shell"
      style:width={`${canvasWidth * scale}px`}
      style:height={`${canvasHeight * scale}px`}
      >
      <div
        class="canvas-inner"
        style:width={`${canvasWidth}px`}
        style:height={`${canvasHeight}px`}
        style:transform={`scale(${scale})`}
      >
      <div class="canvas-content" style:transform={`translateX(${contentOffsetX}px)`}>
      {#each shown as block (`${block.id}-${block._version || 0}`)}
        <Block
          {block}
          focused={block.id === focusedBlockId}
          canvasScale={scale}
          fileKey={openFolder}
          {library}
          {nowPlayingId}
          {isPlaying}
          on:delete={deleteBlockHandler}
          on:update={updateBlockHandler}
          on:focusToggle={focusToggleHandler}
          on:lightbox={openCanvasLightbox}
          on:play
          on:toggle
        />
      {/each}
      </div>
      </div>
    </div>
</div>

{#if lbOpen}
  <Lightbox
    images={gallery.images}
    startIndex={gallery.start}
    blockIds={gallery.blockIds}
    crops={gallery.crops}
    on:close={() => (lbOpen = false)}
    on:cropBlock={async (e) => {
      const block = blocks.find(b => b.id === e.detail.blockId);
      if (block) dispatch('update', await cropBlockUpdate(block, e.detail.crop));
    }}
    on:newImage={(e) => dispatch('addImage', { src: e.detail.src })}
  />
{/if}

{#if canvasCtxMenu.open}
  <BlockContextMenu
    x={canvasCtxMenu.x}
    y={canvasCtxMenu.y}
    items={buildCanvasMenuItems(canvasCtxBlock)}
    colorEdit={true}
    bgColor={canvasCtxBlock?.bgColor || '#000000'}
    textColor={canvasCtxBlock?.textColor || '#ffffff'}
    on:action={(e) => handleCanvasMenuAction(e.detail)}
    on:colorChange={(e) => handleCanvasColorChange(e.detail)}
    on:close={closeCanvasCtxMenu}
  />
{/if}
