/**
 * Where a group of new blocks lands on the Canvas, and how big its pictures
 * are.
 *
 * Asked by Sora, 2026-12-09: one rule wherever a block is added -- on the
 * Canvas, or in another mode and placed when the Canvas opens -- with less
 * space between blocks, and several pictures "ordered ... to find the best
 * shape for it to take most of the screen and not go further ... without
 * making the blocks to small". Design and the choices behind it:
 * docs/superpowers/specs/2026-12-09-canvas-placement-design.md. Tests in
 * Sora's words: test/canvasPacking.test.js.
 *
 * - An empty view fills from its upper left; with blocks in view, a group
 *   starts next to them.
 * - Pictures scale together, keeping their shapes, as large as fits -- never
 *   under the floor; other blocks keep their size.
 * - What fits goes in view; the rest go to the nearest empty area just past
 *   it, and `outsideBox` says where, so the Canvas can scroll there.
 * - Blocks already there never move.
 *
 * This decides only. App.svelte reads the view, calls this, writes the
 * positions and scrolls.
 */

/** The space between a new block and its neighbour, in canvas px. Sora: "should alow for 0px ... between 2 and 4px". */
export const GAP = 4;

/** A picture's largest size: 94% of the view, as pictures have opened since 2025. */
const FIT = 0.94;

/**
 * A picture's size -- the side of a square of the same area -- is never under
 * this share of the view's shorter side. Its size, not its height: a wide
 * picture may be short and still easy to make out (staging b16).
 */
const FLOOR_SHARE = 0.25;

const ORDERS = [
  () => 0,
  (a, b) => b.item.height - a.item.height,
  (a, b) => b.item.width - a.item.width,
  (a, b) => b.item.width * b.item.height - a.item.width * a.item.height
];

const sizeAt = (item, s) => item.scales
  ? { width: item.width * s, height: (item.height - item.header) * s + item.header }
  : { width: item.width, height: item.height };

const apart = (a, b, gap) =>
  a.x + a.width + gap <= b.x || b.x + b.width + gap <= a.x ||
  a.y + a.height + gap <= b.y || b.y + b.height + gap <= a.y;

const touches = (a, r) => a.x < r.x + r.width && a.x + a.width > r.x && a.y < r.y + r.height && a.y + a.height > r.y;

function distance(a, b) {
  const dx = Math.max(0, b.x - (a.x + a.width), a.x - (b.x + b.width));
  const dy = Math.max(0, b.y - (a.y + a.height), a.y - (b.y + b.height));
  return Math.hypot(dx, dy);
}

/**
 * Puts `sizes` into `region` one after another, each at the free spot nearest
 * the `anchors` (then highest, then leftmost), or highest then leftmost when
 * there are none. Spots are the region's corner and every side of what is
 * there, one gap away -- never a grid, so nothing lands further off than the
 * gap. With `skip`, one that does not fit is left out; without, the first
 * that does not fit ends the try (null).
 */
function pack(region, obstacles, sizes, gap, { anchors = [], skip = false } = {}) {
  if (!anchors.length) return packRows(region, obstacles, sizes, gap, { skip });
  const taken = obstacles.slice();
  const near = anchors.slice();
  const out = [];
  // The same gap at the view's far edges as at its near ones, so nothing
  // ends flush against the bottom or right of the screen.
  const right = region.x + region.width - gap;
  const bottom = region.y + region.height - gap;
  for (const size of sizes) {
    const xs = new Set([region.x + gap]);
    const ys = new Set([region.y + gap]);
    for (const o of taken) {
      xs.add(o.x + o.width + gap);
      xs.add(o.x - gap - size.width);
      ys.add(o.y + o.height + gap);
      ys.add(o.y - gap - size.height);
    }
    let best = null;
    let bestKey = null;
    for (const x of xs) {
      if (x < region.x || x + size.width > right + 1e-6) continue;
      for (const y of ys) {
        if (y < region.y || y + size.height > bottom + 1e-6) continue;
        const spot = { x, y, width: size.width, height: size.height };
        if (!taken.every(o => apart(spot, o, gap - 1e-6))) continue;
        const d = near.length ? Math.round(Math.min(...near.map(a => distance(spot, a)))) : 0;
        const key = [d, y, x];
        if (!bestKey || key[0] < bestKey[0] || (key[0] === bestKey[0] && (key[1] < bestKey[1] || (key[1] === bestKey[1] && key[2] < bestKey[2])))) {
          best = spot;
          bestKey = key;
        }
      }
    }
    if (!best) {
      if (!skip) return null;
      out.push(null);
      continue;
    }
    taken.push(best);
    if (near.length) near.push(best);
    out.push(best);
  }
  return out;
}

/**
 * Where nothing is in view to start from: rows. Each block goes to the
 * leftmost free spot on the current row; when the row has no room for it,
 * the next row starts at the left, just under the row above (Sora,
 * 2026-12-09: "the second line of blocks a start a lot farther than the
 * others" -- placed at the highest free spot, the next row began under
 * whichever block was shortest).
 */
function packRows(region, obstacles, sizes, gap, { skip = false } = {}) {
  const taken = obstacles.slice();
  const out = [];
  const right = region.x + region.width - gap;
  const bottom = region.y + region.height - gap;
  let rowY = region.y + gap;
  let rowBottom = null; // the lowest edge of what this row holds so far
  for (const size of sizes) {
    let spot = null;
    let y = rowY;
    let bottomSoFar = rowBottom;
    while (!spot && y + size.height <= bottom + 1e-6) {
      const xs = [region.x + gap, ...taken.map(o => o.x + o.width + gap)].sort((a, b) => a - b);
      for (const x of xs) {
        if (x < region.x || x + size.width > right + 1e-6) continue;
        const tryAt = { x, y, width: size.width, height: size.height };
        if (taken.every(o => apart(tryAt, o, gap - 1e-6))) { spot = tryAt; break; }
      }
      if (spot) break;
      // The next row: under this one when it holds something, otherwise
      // under the nearest thing in the way.
      const below = bottomSoFar != null
        ? bottomSoFar + gap
        : Math.min(...taken.map(o => o.y + o.height + gap).filter(v => v > y + 1e-6), Infinity);
      if (!Number.isFinite(below)) break;
      y = below;
      bottomSoFar = null;
    }
    if (!spot) {
      if (!skip) return null;
      out.push(null);
      continue;
    }
    if (spot.y !== rowY) { rowY = spot.y; rowBottom = null; }
    rowBottom = Math.max(rowBottom ?? -Infinity, spot.y + spot.height);
    taken.push(spot);
    out.push(spot);
  }
  return out;
}

/**
 * Pictures in gallery rows (Sora, 2026-12-09, staging b16: "try for
 * different heights on blocks to try and get the most in the view"): each
 * row is scaled so it fills the width exactly, so a row of wide pictures is
 * shorter and a row of narrow ones taller; the last row keeps the height
 * aimed for rather than being stretched. Rows follow each other with one
 * gap, past the bottom of the view if they must ("it should still put the
 * other line after the one before").
 *
 * `aim` is the content height rows aim for; a row is never under `floor`
 * nor over `tallest`. Returns spots in the order of `entries`, and how far
 * down the rows go.
 */
function galleryRows(entries, region, gap, aim, { floor, tallest }) {
  const left = region.x + gap;
  const avail = region.width - 2 * gap;
  const aspect = e => e.item.width / Math.max(1, e.item.height - e.item.header);
  // The lowest a row may be: where its narrowest picture reaches the floor
  // (a picture's size, FLOOR_SHARE).
  const lowest = list => Math.max(...list.map(e => floor / Math.sqrt(aspect(e))));
  const rows = [];
  let row = [];
  let sum = 0;
  for (const e of entries) {
    const a = aspect(e);
    // Aimed at, but never under the floor of what the row would hold.
    const target = Math.max(aim, lowest([...row, e]));
    const widthWith = (sum + a) * target + row.length * gap;
    if (row.length && widthWith > avail) {
      // Taking it in makes the row shorter than aimed, leaving it out makes
      // the row taller: whichever is nearer the aim, and never under the floor.
      const withIt = (avail - row.length * gap) / (sum + a);
      const without = (avail - (row.length - 1) * gap) / sum;
      if (withIt >= lowest([...row, e]) && Math.abs(withIt - target) <= Math.abs(without - target)) {
        row.push(e); sum += a;
        rows.push({ row, sum, full: true });
        row = []; sum = 0;
        continue;
      }
      rows.push({ row, sum, full: true });
      row = []; sum = 0;
    }
    row.push(e); sum += a;
  }
  if (row.length) rows.push({ row, sum, full: false });

  const spots = new Map();
  let y = region.y + gap;
  for (const { row: r, sum: total, full } of rows) {
    const fill = (avail - (r.length - 1) * gap) / total;
    // A full row is exactly as wide as the view; the last one keeps the
    // height aimed at, and neither is ever wider than the view.
    const h = full ? Math.min(tallest, fill) : Math.min(tallest, fill, Math.max(aim, lowest(r)));
    let x = left;
    let header = 0;
    for (const e of r) {
      const w = aspect(e) * h;
      spots.set(e, { x, y, width: w, height: h + e.item.header });
      header = Math.max(header, e.item.header);
      x += w + gap;
    }
    y += h + header + gap;
  }
  return { spots: entries.map(e => spots.get(e)), bottom: y - gap };
}

/**
 * The gallery for an empty view: a height chosen (the slider), or the one
 * that fills the view best -- every height from the floor up is tried, in
 * every order, and the arrangement that keeps the most in view, covering the
 * most of it, wins.
 */
function bestGallery(entries, view, gap, chosen) {
  const header = Math.max(0, ...entries.map(e => e.item.header));
  const floor = Math.min(view.width, view.height) * FLOOR_SHARE;
  const tallest = Math.max(floor, view.height * FIT - header);
  const limits = { floor, tallest };
  const bottom = view.y + view.height - gap;
  const judge = layout => {
    const inside = layout.spots.filter(r => r.y + r.height <= bottom + 1e-6);
    return { inside: inside.length, area: inside.reduce((sum, r) => sum + r.width * r.height, 0) };
  };
  let best = null;
  for (const order of ORDERS) {
    const ordered = entries.slice().sort(order);
    const aims = chosen ? [chosen] : Array.from({ length: 48 }, (_, i) => floor * Math.pow(tallest / floor, i / 47));
    for (const aim of aims) {
      const layout = galleryRows(ordered, view, gap, aim, limits);
      const score = judge(layout);
      const better = !best || score.inside > best.score.inside ||
        (score.inside === best.score.inside && score.area > best.score.area * 1.001);
      if (better) best = { score, ordered, layout, aim };
    }
  }
  return best;
}

/** The scales a group of pictures may take: [floor, largest]. */
function scaleRange(items, view) {
  const floor = Math.min(view.width, view.height) * FLOOR_SHARE;
  let lo = 0;
  let hi = Infinity;
  for (const item of items) {
    if (!item.scales) continue;
    const content = Math.max(1, item.height - item.header);
    hi = Math.min(hi, (view.width * FIT) / item.width, (view.height * FIT - item.header) / content);
    // The floor is on a picture's size (FLOOR_SHARE).
    lo = Math.max(lo, floor / Math.sqrt(item.width * content));
  }
  if (hi === Infinity) return { lo: 1, hi: 1 };
  hi = Math.max(hi, 1e-3);
  return { lo: Math.min(lo, hi), hi };
}

/**
 * The largest scale in [lo, hi] at which every entry fits, packed in order,
 * with its spots; null when not even `lo` fits.
 */
function largestFit(region, obstacles, entries, gap, anchors, lo, hi) {
  const at = s => pack(region, obstacles, entries.map(e => sizeAt(e.item, s)), gap, { anchors });
  let spots = at(hi);
  if (spots) return { scale: hi, spots };
  spots = at(lo);
  if (!spots) return null;
  let good = lo;
  for (let i = 0; i < 18 && hi - good > good * 0.005; i++) {
    const mid = (good + hi) / 2;
    const tried = at(mid);
    if (tried) { good = mid; spots = tried; } else hi = mid;
  }
  return { scale: good, spots };
}

const boxOf = rects => {
  const x = Math.min(...rects.map(r => r.x));
  const y = Math.min(...rects.map(r => r.y));
  return {
    x, y,
    width: Math.max(...rects.map(r => r.x + r.width)) - x,
    height: Math.max(...rects.map(r => r.y + r.height)) - y
  };
};

/**
 * The pictures of a group made one height, each keeping its shape, so they
 * sit in tidy rows: at different heights, the next row began under whichever
 * picture was shortest, part-way across (Sora, 2026-12-09, staging b12: "the
 * second line of blocks a start a lot farther than the others").
 */
function sameHeight(items, view) {
  const contents = items.filter(i => i.scales).map(i => i.height - i.header);
  if (contents.length < 2) return items;
  const tallest = Math.max(...contents);
  return items.map(i => {
    if (!i.scales) return i;
    const content = Math.max(1, i.height - i.header);
    // No wider than the view: a very wide picture is shorter instead, rather
    // than making every picture in the group small.
    const k = Math.min(tallest / content, (view.width * FIT) / i.width);
    return { ...i, width: i.width * k, height: content * k + i.header };
  });
}

/**
 * Places `items` -- `{ width, height, scales, header }`, pictures at their
 * fitted size -- among `existing` blocks (`{ position, size }`, the shown
 * ones), looking at `view` (`{ x, y, width, height }`, canvas units).
 *
 * Returns `{ placed, outside, outsideBox }`: `placed[i]` is item i's
 * `{ x, y, width, height }`; `outside` lists the items that landed past the
 * view; `outsideBox` is the box they make, or null.
 */
export function placeGroup({ view, existing = [], items: given, gap = GAP, pictureHeight = null }) {
  if (!given.length) return { placed: [], outside: [], outsideBox: null, pictureHeight: null };
  const items = sameHeight(given, view);
  // The pictures' content height at scale 1, after sameHeight: a chosen
  // height (the size slider) is that times the scale.
  const contents = items.filter(i => i.scales).map(i => i.height - i.header);
  const unit = contents.length ? Math.max(...contents) : null;
  const fixed = pictureHeight > 0 && unit ? pictureHeight / unit : null;
  const range = (list, area) => (fixed ? { lo: fixed, hi: fixed } : scaleRange(list, area));
  const all = existing.map(b => ({
    x: Number(b.position?.x) || 0,
    y: Number(b.position?.y) || 0,
    width: Number(b.size?.width ?? 420) || 0,
    height: Number(b.size?.height ?? 280) || 0
  }));
  const inView = all.filter(r => touches(r, view));
  const entries = items.map((item, index) => ({ item, index }));

  // An empty view and only pictures: gallery rows from its upper left.
  if (!inView.length && items.every(i => i.scales)) {
    const gallery = bestGallery(entries.map(e => ({ ...e, item: given[e.index] })), view, gap, pictureHeight > 0 ? pictureHeight : null);
    const placed = new Array(items.length).fill(null);
    gallery.ordered.forEach((e, i) => { placed[e.index] = gallery.layout.spots[i]; });
    const bottom = view.y + view.height - gap;
    const outside = placed.map((r, i) => (r.y + r.height > bottom + 1e-6 ? i : -1)).filter(i => i >= 0);
    return { placed, outside, outsideBox: outside.length ? boxOf(outside.map(i => placed[i])) : null, pictureHeight: gallery.aim };
  }

  // In view: for each order, which fit at the floor, then how large those
  // can go. The order that puts the most in view wins, then the larger
  // scale, then the one nearer the upper left, then the order as added.
  let best = null;
  for (const order of ORDERS) {
    const ordered = entries.slice().sort(order);
    const { lo, hi } = range(items, view);
    const atFloor = pack(view, inView, ordered.map(e => sizeAt(e.item, lo)), gap, { anchors: inView, skip: true });
    const fits = ordered.filter((_, i) => atFloor[i]);
    if (!fits.length) continue;
    const fit = largestFit(view, inView, fits, gap, inView, lo, hi) ||
      { scale: lo, spots: atFloor.filter(Boolean) };
    const reach = fit.spots.reduce((sum, r) => sum + r.x - view.x + r.y - view.y, 0);
    const score = [fits.length, fit.scale, -reach];
    const better = !best || score[0] > best.score[0] ||
      (score[0] === best.score[0] && (score[1] > best.score[1] * 1.001 ||
        (Math.abs(score[1] - best.score[1]) <= best.score[1] * 0.001 && score[2] > best.score[2] + 1)));
    if (better) best = { score, fits, spots: fit.spots };
  }
  const heightAt = scale => (unit ? unit * scale : null);

  const placed = new Array(items.length).fill(null);
  if (best) best.fits.forEach((e, i) => { placed[e.index] = best.spots[i]; });

  const rest = entries.filter(e => !placed[e.index]);
  if (!rest.length) return { placed, outside: [], outsideBox: null, pictureHeight: heightAt(best.score[1]) };

  // The rest: a view-sized region just below or just right of what is in
  // view, whichever is nearer the view's centre, packed against every block
  // on the Canvas as if it were an empty view.
  const here = [...inView, ...placed.filter(Boolean)];
  const columns = here.filter(r => r.x < view.x + view.width && r.x + r.width > view.x);
  const rows = here.filter(r => r.y < view.y + view.height && r.y + r.height > view.y);
  // Right under what is there, even inside the view: the next row follows
  // the one before (Sora, 2026-12-09, staging b16).
  const belowY = columns.length ? Math.max(...columns.map(r => r.y + r.height)) : view.y + view.height;
  const rightX = Math.max(view.x + view.width, ...rows.map(r => r.x + r.width));
  const below = belowY - (view.y + view.height / 2) <= rightX - (view.x + view.width / 2);
  const region = below
    ? { x: view.x, y: belowY, width: view.width, height: view.height }
    : { x: rightX, y: view.y, width: view.width, height: view.height };
  const obstacles = [...all, ...placed.filter(Boolean)];
  const restItems = rest.map(e => e.item);
  const { lo, hi } = range(restItems, region);
  let fit = null;
  for (const order of ORDERS) {
    const ordered = rest.slice().sort(order);
    const tried = largestFit(region, obstacles, ordered, gap, [], lo, hi);
    if (tried && (!fit || tried.scale > fit.scale * 1.001)) fit = { ...tried, ordered };
  }
  if (!fit) {
    // Not even at the floor: they stay at the floor and carry on downward.
    const open = { ...region, height: Infinity };
    fit = { ordered: rest, spots: pack(open, obstacles, rest.map(e => sizeAt(e.item, lo)), gap, { skip: true }) };
  }
  fit.ordered.forEach((e, i) => { placed[e.index] = fit.spots[i]; });
  const outside = rest.map(e => e.index).sort((a, b) => a - b);
  return {
    placed,
    outside,
    outsideBox: boxOf(outside.map(i => placed[i])),
    pictureHeight: heightAt(best ? best.score[1] : (fit.scale ?? lo))
  };
}

/**
 * The size slider (asked 2026-12-09): `share` from 0 to 1 is a picture's
 * height, from the smallest a picture may be to the height of the view.
 */
export function pictureHeightFor(share, view, header = 30) {
  const lo = Math.min(view.width, view.height) * FLOOR_SHARE;
  const hi = Math.max(lo, view.height * FIT - header);
  return lo + Math.max(0, Math.min(1, share)) * (hi - lo);
}

/** Where a picture height sits on the slider, from 0 to 1. */
export function shareOfHeight(height, view, header = 30) {
  const lo = Math.min(view.width, view.height) * FLOOR_SHARE;
  const hi = Math.max(lo, view.height * FIT - header);
  return hi > lo ? Math.max(0, Math.min(1, (height - lo) / (hi - lo))) : 0;
}

/**
 * Where the view should go to show `box` -- just far enough to bring it into
 * sight, all of it when it fits -- or null when it is already in view.
 */
export function scrollToShow(view, box, gap = GAP) {
  if (!box) return null;
  const inside = box.x >= view.x && box.y >= view.y &&
    box.x + box.width <= view.x + view.width && box.y + box.height <= view.y + view.height;
  if (inside) return null;
  const axis = (start, length, from, size) => {
    if (from >= start && from + size <= start + length) return start;
    if (from < start || size + 2 * gap > length) return from - gap;
    return from + size + gap - length;
  };
  return {
    x: Math.max(0, axis(view.x, view.width, box.x, box.width)),
    y: Math.max(0, axis(view.y, view.height, box.y, box.height))
  };
}
