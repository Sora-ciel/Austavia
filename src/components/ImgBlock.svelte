<script>
  /**
   * A picture or a short video in a block. The frame -- where it sits, its
   * size, its colours, its header, dragging, resizing, focus -- is
   * BlockShell's, as for every block (moved onto it 2026-11-04, so that a page
   * can draw it without a frame: PENDING, "Page mode"). What is left here is
   * the picture: choosing it, fitting the block to it, and keeping its shape
   * while the block is resized (BlockShell's `aspect`).
   */
  import { getContext, createEventDispatcher } from 'svelte';
  import BlockShell from './BlockShell.svelte';
  import { normalizeCrop, croppedAspect } from '../utils/crop.js';
  import { isDoubleTap } from '../utils/doubleTap.js';
  import { readAsDataUrl } from '../utils/dataUrl.js';
  import { keptPicture, pictureUrl, pictureUrls, resolvePicture } from '../utils/pictureStore.js';
  import { isWebPicture, shownPicture } from '../utils/webPictures.js';
  import { copyWebPicture } from '../utils/webPictureCopy.js';
  import { keepWebCopy } from '../utils/webPictureSetting.js';
  import { onMount } from 'svelte';

  const appDialogs = getContext('appDialogs');
  const dispatch = createEventDispatcher();

  export let id;
  export let initialPosition = { x: 100, y: 100 };
  export let initialSize = { width: 300, height: 200 };
  export let initialBgColor = '#ffffff';
  export let initialTextColor = '#ffffff';
  export let initialSrc = '';
  export let initialResolvedSrc = null;
  export let initialAttachmentRequiresAuth = false;
  export let focused = false;
  export let canvasScale = 1;
  export let placement = 'canvas';
  /**
   * The part of the picture kept, `{ x, y, w, h }` as fractions, or none --
   * set in Page mode's edit mode (utils/crop.js, asked 2026-11-10), shown
   * wherever the picture is.
   */
  export let initialCrop = null;
  // Our copy of a picture from a website, beside its link (utils/webPictures.js).
  export let initialCopy = null;
  $: crop = normalizeCrop(initialCrop);

  const HEADER_HEIGHT = 30;
  const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
  const DEFAULT_BLOCK_WIDTH = 300;
  const DEFAULT_BLOCK_HEIGHT = 200;
  const MAX_MEDIA_WIDTH = 400;
  const MAX_MEDIA_HEIGHT = 300;

  let shell;
  let size = { ...initialSize };
  let src = initialSrc;
  let resolvedSrc = initialResolvedSrc;
  let attachmentRequiresAuth = initialAttachmentRequiresAuth;
  let aspectRatio = size.width / (size.height - HEADER_HEIGHT);

  // A picture kept on the device by reference (utils/pictureStore.js) is
  // shown from there; '' for the moment it takes to look up.
  // A picture from a website shows our copy or its link, as the setting
  // says, and the copy when the link does not load (asked 2026-12-19).
  let copy = initialCopy;
  let linkFailed = false;
  $: shownSrc = typeof src === 'string' ? shownPicture({ src, copy }, { keepCopy: $keepWebCopy, linkFailed }) : src;
  $: mediaSrc = typeof src === 'string' ? pictureUrl(shownSrc, $pictureUrls) : resolvedSrc || '';
  function onMediaError() {
    if (copy && shownSrc === src && !linkFailed) linkFailed = true;
  }
  // No copy yet of a picture from a website: one is made and kept beside the
  // link, not as a step anybody undoes.
  function askForCopy() {
    if (!isWebPicture(src) || copy) return;
    const wanted = src;
    copyWebPicture(wanted).then(ref => {
      if (!ref || src !== wanted || copy) return;
      copy = ref;
      shell?.commit(['copy'], { pushToHistory: false }, { src, copy });
    });
  }
  onMount(askForCopy);
  $: hasStorageAttachment = src && typeof src === 'object' && src.type === 'storage';
  let attemptedInitialAutoFit = false;

  const headerHeight = () => shell?.headerHeight() || HEADER_HEIGHT;

  /** The block fitted round media of this size, and saved. */
  function fitTo(naturalWidth, naturalHeight, keys, opts) {
    const { width, height } = getFittedMediaSize(naturalWidth, naturalHeight);
    aspectRatio = width / height;
    size = { width, height: height + headerHeight() };
    shell?.setSize(size);
    shell?.commit(keys, opts, { src, copy });
  }

  async function onMediaChange(e) {
    shell?.ensureFocus();
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type.startsWith('video/') && file.size > MAX_VIDEO_BYTES) {
      await appDialogs.alert('Video files must be 100MB or smaller to render.');
      e.target.value = '';
      return;
    }

    e.target.value = '';
    // A picture is kept on the device and the block holds its reference; a
    // video stays in the block as it was.
    const video = file.type.startsWith('video/');
    src = video ? await readAsDataUrl(file) : await keptPicture(file);
    copy = null;
    linkFailed = false;
    resolvedSrc = null;
    attachmentRequiresAuth = false;
    attemptedInitialAutoFit = true;

    if (!video) {
      const img = new Image();
      img.src = (await resolvePicture(src).catch(() => null)) || pictureUrl(src) || src;
      img.onload = () => fitTo(img.width, img.height, ['src', 'size']);
    } else {
      const videoEl = document.createElement('video');
      videoEl.src = src;
      videoEl.onloadedmetadata = () => fitTo(videoEl.videoWidth, videoEl.videoHeight, ['src', 'size']);
    }
  }

  function getFittedMediaSize(width, height) {
    if (!width || !height) {
      return { width: DEFAULT_BLOCK_WIDTH, height: DEFAULT_BLOCK_HEIGHT - HEADER_HEIGHT };
    }

    const naturalRatio = width / height;
    let targetWidth = MAX_MEDIA_WIDTH;
    let targetHeight = targetWidth / naturalRatio;

    if (targetHeight > MAX_MEDIA_HEIGHT) {
      targetHeight = MAX_MEDIA_HEIGHT;
      targetWidth = targetHeight * naturalRatio;
    }

    return { width: targetWidth, height: targetHeight };
  }

  function isAtDefaultSize() {
    return (
      Math.abs(size.width - DEFAULT_BLOCK_WIDTH) < 0.5 &&
      Math.abs(size.height - DEFAULT_BLOCK_HEIGHT) < 0.5
    );
  }

  function autoFitFromExistingSource() {
    if (!mediaSrc || attemptedInitialAutoFit || !isAtDefaultSize()) return;

    attemptedInitialAutoFit = true;
    const mediaLooksLikeVideo = mediaSrc.startsWith('data:video') || mediaSrc.endsWith('.mp4');

    if (mediaLooksLikeVideo) {
      const videoEl = document.createElement('video');
      videoEl.src = mediaSrc;
      videoEl.onloadedmetadata = () => fitTo(videoEl.videoWidth, videoEl.videoHeight, ['size'], { pushToHistory: false });
      return;
    }

    const img = new Image();
    img.src = mediaSrc;
    img.onload = () => fitTo(img.width, img.height, ['size'], { pushToHistory: false });
  }

  $: autoFitFromExistingSource();

  // On a page the picture's own shape sets the box, whatever size the block
  // was left at on the Canvas: a box of another shape drew the picture
  // centred inside it, lower than the writing beside it (asked 2026-11-10,
  // "make the upper part of the first line of text start at the same place
  // as the start of the image").
  let naturalAspect = 0;
  let natural = { w: 0, h: 0 };
  function noteNaturalSize(event) {
    const el = event.currentTarget;
    const w = el.naturalWidth || el.videoWidth;
    const h = el.naturalHeight || el.videoHeight;
    if (w > 0 && h > 0) {
      naturalAspect = w / h;
      natural = { w, h };
    }
  }
  $: pageAspect = croppedAspect(naturalAspect || aspectRatio, crop);
  // Cropped, a picture is drawn as the part of it kept, fitted to the box the
  // way the whole one is -- an SVG viewBox does exactly that, on every engine.
  $: showCrop = Boolean(crop && natural.w && mediaSrc && !mediaSrc.startsWith('data:video'));

  // A click selects the block; a double-click, or a double tap, opens the
  // picture in the viewer -- as in Simple Note, asked 2026-11-11 for every
  // place a picture opens (utils/doubleTap.js). A second single click on a
  // focused block used to open it.
  function handleMediaClick() {
    if (!focused) shell?.ensureFocus();
  }
  function openViewer() {
    shell?.ensureFocus();
    // The picture as the block stores it -- a reference, say -- so the viewer
    // finds it among the folder's pictures (utils/gallery.js).
    if (mediaSrc) dispatch('lightbox', { src: typeof src === 'string' ? src : mediaSrc });
  }
  // A finger: a double-click is not reliably sent for two taps.
  const taps = new Map();
  function handleMediaTouchEnd(event) {
    if (event.touches?.length) return;
    if (isDoubleTap(taps, 'media')) {
      event.preventDefault();
      openViewer();
    }
  }
</script>

<BlockShell
  bind:this={shell}
  {id}
  {initialPosition}
  {initialSize}
  {initialBgColor}
  initialTextColor={initialTextColor || '#000000'}
  {focused}
  {canvasScale}
  {placement}
  label="image"
  className="picture-block"
  minWidth={50}
  aspect={aspectRatio}
  fields={{ src }}
  on:update
  on:delete
  on:focusToggle
>
  <svelte:fragment slot="header-controls">
    <label title="Change Image" class="media-btn" data-focus-guard on:click|stopPropagation on:pointerdown|stopPropagation on:touchstart|stopPropagation>
      <input type="file" accept="image/*,video/mp4" on:change={onMediaChange} data-focus-guard />
      <span class="emoji" data-focus-guard>⏏</span>
    </label>
  </svelte:fragment>

  <!-- On a page the picture sets the height: its own shape, as wide as its
       place, and never taller than most of the screen. -->
  <div
    class="media-container"
    class:on-page={placement === 'page'}
    class:empty={!mediaSrc && !hasStorageAttachment}
    style={placement === 'page' && pageAspect > 0 && mediaSrc
      ? `flex: none; aspect-ratio: ${pageAspect}; width: calc(70vh * ${pageAspect}); max-width: 100%;`
      : ''}
  >
    {#if mediaSrc}
      {#if mediaSrc.startsWith('data:video')}
        <!-- svelte-ignore a11y-click-events-have-key-events -->
        <!-- svelte-ignore a11y-no-static-element-interactions -->
        <!-- svelte-ignore a11y-media-has-caption -->
        <video
          src={mediaSrc}
          class:clickable={true}
          autoplay loop muted playsinline
          on:loadedmetadata={noteNaturalSize}
          on:click|stopPropagation={handleMediaClick}
          on:dblclick|stopPropagation={openViewer}
          on:touchend={handleMediaTouchEnd}
        ></video>
      {:else}
        <!-- svelte-ignore a11y-click-events-have-key-events -->
        <!-- svelte-ignore a11y-no-static-element-interactions -->
        <img
          src={mediaSrc}
          alt=""
          class:clickable={true}
          class:hidden-under-crop={showCrop}
          on:load={noteNaturalSize}
          on:error={onMediaError}
          on:click|stopPropagation={handleMediaClick}
          on:dblclick|stopPropagation={openViewer}
          on:touchend={handleMediaTouchEnd}
        />
        {#if showCrop}
          <!-- svelte-ignore a11y-click-events-have-key-events -->
          <!-- svelte-ignore a11y-no-static-element-interactions -->
          <svg
            class="cropped clickable"
            viewBox="{crop.x * natural.w} {crop.y * natural.h} {crop.w * natural.w} {crop.h * natural.h}"
            preserveAspectRatio={placement === 'page' ? 'xMinYMin meet' : 'xMidYMid meet'}
            on:click|stopPropagation={handleMediaClick}
            on:dblclick|stopPropagation={openViewer}
            on:touchend={handleMediaTouchEnd}
          >
            <image href={mediaSrc} width={natural.w} height={natural.h} />
          </svg>
        {/if}
      {/if}
    {:else if hasStorageAttachment}
      <div style="flex-grow:1; display:flex; align-items:center; justify-content:center; color:#777; text-align:center; padding: 8px;">
        {#if attachmentRequiresAuth}
          Sign in to view this attachment
        {:else}
          Attachment unavailable
        {/if}
      </div>
    {:else}
      <!-- Empty: the whole block is the way to add a picture, with a big
           sign in its middle -- asked 2026-11-22, "make it so that the logo
           is in the center and bigger to click and add an image. and that if
           you click anywhere inside the block it lets you add an image". It
           was the words "No image loaded" and a small ⏏ in the header. -->
      <label class="media-empty" data-focus-guard on:click|stopPropagation on:pointerdown|stopPropagation on:touchstart|stopPropagation>
        <input type="file" accept="image/*,video/mp4" on:change={onMediaChange} data-focus-guard />
        <svg class="media-empty-sign" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <circle cx="9" cy="9.5" r="1.8" />
          <path d="M4 17l5-5 4 4 2.5-2.5L20 17" />
        </svg>
        <span class="media-empty-label">Add a picture</span>
      </label>
    {/if}
  </div>
</BlockShell>

<style>
  input[type="file"] {
    display: none;
  }

  /* The empty block, all of it pressable; drawn in the block's own writing
     colour, as everything in a block is (CLAUDE.md, theme colours). */
  /* Empty, the whole width of its place: the sizing below is for a picture's
     shape, and there is none yet. */
  .media-container.empty {
    display: flex;
    width: 100%;
    /* As tall as its contents on a page, which has no height to share out;
       the whole block on the Canvas. */
    flex: 1 0 auto;
  }
  .media-empty {
    flex: 1 1 auto;
    min-height: 140px;
    box-sizing: border-box;
    border: 1.5px dashed color-mix(in srgb, var(--text) 35%, transparent);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    color: var(--text);
    cursor: pointer;
    border-radius: 8px;
    transition: background 0.15s ease;
  }
  .media-empty:hover {
    background: color-mix(in srgb, var(--text) 8%, transparent);
  }
  .media-empty-sign {
    width: 56px;
    height: 56px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
    opacity: 0.75;
  }
  .media-empty-label {
    font-size: 0.95rem;
    opacity: 0.75;
  }

  /* The whole button, the header's size (BlockShell), its sign centred. */
  .media-btn .emoji {
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    min-width: 24px;
    color: var(--block-media-button-text, var(--block-header-text, var(--text)));
    background: var(--block-media-button-bg, transparent);
    padding: 0;
    border-radius: var(--block-control-radius, 6px);
    cursor: pointer;
    font-size: 1rem;
    line-height: 1;
  }

  .media-container {
    flex: 1 1 0;
    min-height: 0;
    position: relative;
  }

  /* Use absolute fill so height:100% resolves correctly regardless of parent sizing method */
  .media-container img,
  .media-container video {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
    cursor: default;
  }

  /* Top edge to the top edge of the box, so it lines up with the writing
     beside it even before its own shape is known. */
  .media-container.on-page img,
  .media-container.on-page video {
    object-position: left top;
  }

  .media-container img.hidden-under-crop {
    visibility: hidden;
  }

  .media-container svg.cropped {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    cursor: zoom-in;
  }

  .media-container img.clickable,
  .media-container video.clickable {
    cursor: zoom-in;
  }
</style>
