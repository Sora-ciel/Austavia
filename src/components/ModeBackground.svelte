<script>
  // A mode's wallpaper, drawn as one layer behind everything else.
  //
  // Single Note had this written into it; Canvas mode wanted the same thing.
  // Rather than a second copy that drifts, both modes render this and both
  // normalise through utils/modeBackground.js.
  //
  // What it does *not* do is decide where it sits. That is the whole reason it
  // is a component and not a rule: in Single Note it belongs behind the note,
  // and in Canvas mode it has to sit outside the element the zoom transforms,
  // or the picture would scale with the board and the wallpaper would grow and
  // shrink as you zoom. The parent positions it; this only paints it.
  import { backgroundLayerStyle } from '../utils/modeBackground.js';
  import { pictureUrl, pictureUrls } from '../utils/pictureStore.js';

  export let settings = {};
  export let isMobile = false;

  $: layer = backgroundLayerStyle(settings, { isMobile });
  // The copy kept on this device when there is one, so a background from the
  // cloud shows offline too (pictureStore.js keepCloudPictures, 2026-12-19).
  $: image = layer ? pictureUrl(layer.image, $pictureUrls) : '';

  // A cropped background (asked 2026-12-17) is drawn as a window on the part
  // kept, the way a cropped picture is (CroppedPicture.svelte): an SVG whose
  // view is the crop, filling the layer as cover or contain does. It needs
  // the picture's own size, read once it loads.
  let natural = { src: '', w: 0, h: 0 };
  $: if (layer?.crop && image && image !== natural.src && typeof Image !== 'undefined') {
    const src = image;
    const probe = new Image();
    probe.onload = () => { natural = { src, w: probe.naturalWidth, h: probe.naturalHeight }; };
    probe.src = src;
  }
  $: cut = layer?.crop && natural.src === image && natural.w ? layer.crop : null;
</script>

{#if layer && cut}
  <svg
    class="mode-bg-layer"
    aria-hidden="true"
    viewBox="{cut.x * natural.w} {cut.y * natural.h} {cut.w * natural.w} {cut.h * natural.h}"
    preserveAspectRatio={layer.size === 'contain' ? 'xMidYMid meet' : 'xMidYMid slice'}
    style="opacity: {layer.opacity}; filter: {layer.filter}; inset: -{layer.bleed}px; width: calc(100% + {2 * layer.bleed}px); height: calc(100% + {2 * layer.bleed}px);"
  >
    <image href={image} width={natural.w} height={natural.h} />
  </svg>
{:else if layer}
  <div
    class="mode-bg-layer"
    aria-hidden="true"
    style="
      background-image: url('{image}');
      opacity: {layer.opacity};
      filter: {layer.filter};
      background-size: {layer.size};
      inset: -{layer.bleed}px;
    "
  ></div>
{/if}

<style>
  .mode-bg-layer {
    position: absolute;
    background-position: center;
    background-repeat: no-repeat;
    /* Behind the mode's own content, and never in the way of a click. */
    z-index: 0;
    pointer-events: none;
  }
</style>
