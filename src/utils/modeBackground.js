// A mode's wallpaper: what the settings mean, and what they come out as.
//
// Single Note grew this first — an image behind the writing, with opacity,
// blur, luminosity and a cover/contain choice. Canvas mode wants the same
// thing, so rather than a second copy that drifts, both modes normalise
// through here and render through components/ModeBackground.svelte.
//
// Pure, so the clamping and the awkward legacy case below can be tested
// without a browser.

import { normalizeCrop } from './crop.js';

export const BACKGROUND_DEFAULTS = {
  backgroundImage: '',
  backgroundImageMobile: '',
  // 0–100. 100 shows the image fully, 0 hides it.
  bgOpacity: 100,
  bgBlur: 0,
  // 0–200. 100 leaves the image alone, below blends black in, above white.
  bgLuminosity: 100,
  bgSize: 'cover',
  // Pictures pasted into a note, dimmed the same way the wallpaper is. A photo
  // pasted in is whatever brightness it happened to be, which on a dark theme
  // is usually a hole burned in the page.
  imageOpacity: 100,
  imageLuminosity: 100,
  // Off by default: the pictures in a note have their own dials unless somebody
  // ties them to the wallpaper's. It was on at first, as the simpler thing to
  // meet; asked on 2026-09-28 to be "unchecked by default".
  imagesFollowBackground: false,
  // Set only when somebody ticks or unticks that box themselves. Builds before
  // 0.8.656 saved "follow" as true into every folder simply because it was
  // the default then, so a stored true on its own is not a choice anybody
  // made -- and without this, turning the default off changed nothing for any
  // folder that already existed. Asked on 2026-09-29: "it should be unchecked
  // by default".
  imagesFollowChosen: false,
  // Set when somebody removes a background a theme supplied, so it stays
  // removed for this folder instead of coming straight back on next render.
  bgThemeOptOut: false,
  // The part of each picture shown, { x, y, w, h } as fractions (utils/crop.js),
  // or null for the whole picture. Asked 2026-12-17: "being able to crop
  // background images so that you can better choose how an image is shown".
  // The folder's, so it syncs; the wide and the tall picture have one each.
  bgCrop: null,
  bgCropMobile: null
};

function clampRange(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/**
 * Settings as stored, made safe to render.
 *
 * `keepImage` decides what survives from the stored image fields. Themes layer
 * their own wallpaper on at render time and it must never end up in a save, so
 * the caller passes a filter rather than this module knowing about themes.
 */
export function normalizeBackgroundSettings(raw = {}, { keepImage = value => value } = {}) {
  const given = raw || {};

  // Saves from before the 0–100 rewrite stored opacity as a 0–1 fraction.
  // Which format a save uses is read off bgLuminosity, which arrived with that
  // rewrite — deciding by magnitude instead turns a legitimate 1% into 100%,
  // because the two formats overlap at exactly 1.
  const rawOpacity = Number(given.bgOpacity);
  const isLegacyFraction =
    given.bgLuminosity === undefined && rawOpacity > 0 && rawOpacity <= 1;

  return {
    ...BACKGROUND_DEFAULTS,
    ...given,
    backgroundImage: keepImage(typeof given.backgroundImage === 'string' ? given.backgroundImage : '') || '',
    backgroundImageMobile:
      keepImage(typeof given.backgroundImageMobile === 'string' ? given.backgroundImageMobile : '') || '',
    bgOpacity: Number.isFinite(rawOpacity)
      ? clampRange(isLegacyFraction ? rawOpacity * 100 : rawOpacity, 0, 100, BACKGROUND_DEFAULTS.bgOpacity)
      : BACKGROUND_DEFAULTS.bgOpacity,
    bgBlur: Math.max(0, Number(given.bgBlur) || 0),
    bgLuminosity: clampRange(given.bgLuminosity, 0, 200, BACKGROUND_DEFAULTS.bgLuminosity),
    bgSize: given.bgSize === 'contain' ? 'contain' : 'cover',
    bgThemeOptOut: given.bgThemeOptOut === true,
    bgCrop: normalizeCrop(given.bgCrop),
    bgCropMobile: normalizeCrop(given.bgCropMobile),
    imageOpacity: clampRange(given.imageOpacity, 0, 100, BACKGROUND_DEFAULTS.imageOpacity),
    imageLuminosity: clampRange(given.imageLuminosity, 0, 200, BACKGROUND_DEFAULTS.imageLuminosity),
    // Only a folder that says so follows. A folder that never said is on the
    // default, which is now not to.
    imagesFollowBackground: given.imagesFollowBackground === true && given.imagesFollowChosen === true,
    imagesFollowChosen: given.imagesFollowChosen === true
  };
}

/**
 * How pictures inside a note should be dimmed.
 *
 * Two dials, and a switch deciding whether they are their own or the
 * wallpaper's. Following is the default: the usual wish is that everything in
 * the note sits at the same level, and one pair of sliders says that without
 * having to keep two in step by hand. Turning it off is for the case the
 * wallpaper wants to be faint and the pictures do not.
 *
 * Returned as numbers rather than a CSS string so the caller decides where the
 * filter goes, and so this can be checked without a browser.
 */
export function noteImageFilter(settings) {
  const s = settings || {};
  const follows = picturesFollowWallpaper(s);

  const opacity = clampRange(follows ? s.bgOpacity : s.imageOpacity, 0, 100, 100);
  const luminosity = clampRange(follows ? s.bgLuminosity : s.imageLuminosity, 0, 200, 100);

  return { opacity: opacity / 100, brightness: luminosity / 100, follows };
}

/**
 * Whether the pictures in a note take the wallpaper's dials rather than their
 * own.
 *
 * Only when there is a wallpaper to follow. With none, "follow" left the
 * pictures on dials nobody could see -- the wallpaper's sliders are only shown
 * with a wallpaper -- and the picture sliders were hidden because they were
 * following. Reported on 2026-09-28 once Single Note's own wallpaper went:
 * "being able to change the opacity, luminosity etc. of images you add in the
 * note in Single Note mode -- you removed that option." With no wallpaper the
 * pictures have their own dials, always shown.
 */
export function picturesFollowWallpaper(settings) {
  const s = settings || {};
  const hasWallpaper = Boolean(s.backgroundImage || s.backgroundImageMobile);
  return hasWallpaper && s.imagesFollowBackground === true;
}

/**
 * The same thing as a CSS filter, or null when it would do nothing.
 *
 * Null rather than `filter: none` so a note with nothing to dim carries no
 * filter at all — a filter creates a stacking context even when it changes
 * nothing, and that has a habit of moving things that were positioned.
 */
export function noteImageFilterCss(settings) {
  const { opacity, brightness } = noteImageFilter(settings);
  if (opacity === 1 && brightness === 1) return null;
  return `opacity(${opacity}) brightness(${brightness})`;
}

/**
 * Whether this screen should use the narrow image rather than the wide one.
 *
 * Decided by shape, not by size. It used to be a width threshold — the same
 * 1024px the toolbar uses to decide it is on a phone — and a phone turned
 * sideways is still under it. So rotating did nothing: the wide picture, which
 * is the one that suits a wide screen, never appeared on the device that has
 * two shapes.
 *
 * The two images are really a tall one and a wide one. A desktop is always
 * wider than it is tall and keeps the wide one exactly as before; a phone gets
 * whichever matches how it is being held.
 */
export function usesPortraitBackground({ width = 0, height = 0 } = {}) {
  const w = Number(width);
  const h = Number(height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return false;
  return h > w;
}

/**
 * How strongly a wallpaper shows when one is first put in. Asked for on
 * 2026-10-26: "the default opacity of a bg setting when adding it should be at
 * 25%" -- a picture at full strength fights the writing, and the first thing
 * everybody did was drag the slider down.
 */
export const NEW_BACKGROUND_OPACITY = 25;

/**
 * What to save when a picture goes into one of the two slots.
 *
 * The 25% is for a folder getting its first wallpaper only. Opacity is shared
 * by both slots, so adding the phone's picture to a folder whose desktop one
 * is already set at 70% must not drop the desktop one to 25%; and a folder
 * already showing a theme's wallpaper has been looked at at its strength. It
 * is not the stored default either: a folder that never saved an opacity has
 * been showing its picture at 100%, and should go on doing so.
 */
export function addBackgroundPatch(settings, key, src) {
  const s = settings || {};
  const hadPicture = Boolean(s.backgroundImage || s.backgroundImageMobile);
  // A new picture starts whole: the old one's crop means nothing on it.
  const patch = { [key]: src, bgThemeOptOut: false, [backgroundCropKey(key)]: null };
  if (!hadPicture) patch.bgOpacity = NEW_BACKGROUND_OPACITY;
  return patch;
}

/** Where a picture slot's crop is kept: `bgCrop` for the wide one, `bgCropMobile` for the tall. */
export function backgroundCropKey(imageKey) {
  return imageKey === 'backgroundImageMobile' ? 'bgCropMobile' : 'bgCrop';
}

/** What to save when a slot's picture is cropped (null: the whole picture again). */
export function cropBackgroundPatch(imageKey, crop) {
  return { [backgroundCropKey(imageKey)]: normalizeCrop(crop) };
}

/** Which of the two images this screen should show. */
export function backgroundImageFor(settings, { isMobile = false } = {}) {
  const s = settings || {};
  return (isMobile ? s.backgroundImageMobile : s.backgroundImage) || '';
}

/**
 * What the background layer should look like, ready for a style attribute.
 *
 * Blur is why the layer bleeds past its container: a blurred edge fades to
 * nothing, so without spilling over, a visible band of the colour underneath
 * appears around the picture. The bleed grows with the blur because that is
 * what it is compensating for.
 */
export function backgroundLayerStyle(settings, { isMobile = false } = {}) {
  const s = settings || {};
  const image = backgroundImageFor(s, { isMobile });
  if (!image) return null;

  const opacity = clampRange(s.bgOpacity, 0, 100, 100) / 100;
  const blur = Math.max(0, Number(s.bgBlur) || 0);
  const luminosity = clampRange(s.bgLuminosity, 0, 200, 100);

  const filters = [];
  if (blur > 0) filters.push(`blur(${blur}px)`);
  if (luminosity !== 100) filters.push(`brightness(${luminosity / 100})`);

  // A theme's own background is not the folder's picture, and the folder's
  // crop is not for it.
  const crop = s.backgroundFromTheme ? null : normalizeCrop(isMobile ? s.bgCropMobile : s.bgCrop);

  return {
    image,
    crop,
    opacity,
    filter: filters.length ? filters.join(' ') : 'none',
    size: s.bgSize === 'contain' ? 'contain' : 'cover',
    bleed: blur > 0 ? Math.ceil(blur * 2) : 0
  };
}

/** The settings that dim pictures inside a note, as opposed to the wallpaper. */
export const NOTE_PICTURE_KEYS = ['imagesFollowBackground', 'imageOpacity', 'imageLuminosity'];

/**
 * The folder's shared wallpaper settings, with the note-picture settings
 * carried over from Single Note's old ones where the shared settings have
 * none of their own.
 *
 * Single Note used to keep its own settings, and those held the dials for
 * pictures pasted into a note. When every mode moved to one wallpaper, the old
 * settings were dropped whole -- the wallpaper with them, as asked -- and the
 * picture dials went too, which nobody asked for: reported on 2026-09-28 as
 * "the parameters for the images' opacity that you put in the note, not the
 * background, you removed that". The wallpaper is still dropped; these three
 * are kept.
 *
 * Only where the shared settings have not been changed: a value set since the
 * move is the newer decision and wins. "Not changed" includes holding the
 * default -- every save writes the settings out whole, so a folder that never
 * touched these dials still carries them, at their defaults.
 */
export function carryNotePictureSettings(shared = {}, legacySingle = null) {
  const target = { ...(shared || {}) };
  if (!legacySingle || typeof legacySingle !== 'object') return target;

  for (const key of NOTE_PICTURE_KEYS) {
    const untouched = target[key] === undefined || target[key] === BACKGROUND_DEFAULTS[key];
    if (untouched && legacySingle[key] !== undefined) {
      target[key] = legacySingle[key];
    }
  }
  return target;
}
