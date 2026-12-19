/**
 * The line model's rules: what a typed marker, Enter and Tab do to a line,
 * and the number each numbered line shows.
 *
 * Asked by Sora, 2026-11-28: rules "with a hierarchy ... same rules for things
 * that are basically the same ... rules that doesn't contradict". Every line
 * is one thing with a few settings, each about one thing only, and a marker
 * sets one setting and nothing else. Design:
 * docs/superpowers/specs/2026-11-28-line-model-design.md. The editor only
 * carries these out; tests in test/lineRules.test.js, in Sora's words.
 *
 * A line's settings:
 * - kind: 'plain' | 'heading1'..'heading6' | 'quote' | 'code'
 * - list: 'none' | 'bullet' | 'numbered' | 'checkbox' | 'continues'
 * - level: 0, 1, 2 ... (lists and arrow contents only)
 * - checked: checkbox lines only
 * - start: a number where the numbering restarts, or null
 * - arrow: 'none' | 'open' | 'closed' -- the line is an arrow's title
 */

export const PLAIN = Object.freeze({ kind: 'plain', list: 'none', level: 0, checked: false, start: null, arrow: 'none' });

const LIST_OF = { bulletList: 'bullet', orderedList: 'numbered', taskList: 'checkbox' };

/**
 * Rules 1-4: a marker typed at the start of a line sets one setting; settings
 * combine; `. ` and `\ ` make the line plain; the marker of a setting the line
 * already has stays as typed.
 *
 * `found` is a `shortcutFor` result. Returns `{ line }`, `{ refused: true }`
 * (the characters stay), or null for what is not a line marker (a divider,
 * which sits inside a line). An arrow also gives `inside`, the line to write
 * in under its title, unless the line after (`nextLevel`) is already in it.
 */
export function afterMarker(line, found, { lineHasObjects = false, nextLevel = null } = {}) {
  if (!found) return null;
  const refused = { refused: true };
  // Inside code nothing is markdown.
  if (line.kind === 'code') return refused;
  const set = changes => {
    const next = { ...line, ...changes };
    const same = Object.keys(next).every(k => next[k] === line[k]);
    return same ? refused : { line: next };
  };

  switch (found.kind) {
    case 'paragraph':
      return set({ ...PLAIN });
    case 'heading':
      return set({ kind: `heading${found.level}` });
    case 'blockquote':
      return set({ kind: 'quote' });
    case 'codeBlock':
      // Code is one block holding lines of its own; an arrow's title is a line.
      if (line.arrow !== 'none') return refused;
      return set({ kind: 'code' });
    case 'details':
      if (line.arrow !== 'none' || lineHasObjects) return refused;
      return {
        ...set({ arrow: 'open' }),
        ...(nextLevel != null && nextLevel > (line.level || 0) ? {} : { inside: { ...PLAIN, level: (line.level || 0) + 1 } })
      };
    case 'bulletList':
    case 'orderedList':
    case 'taskList': {
      const list = LIST_OF[found.kind];
      // The list the line already has: its marker stays as typed, whatever
      // number or tick was typed with it (rule 4).
      if (line.list === list) return refused;
      return set({
        list,
        checked: list === 'checkbox' ? Boolean(found.checked) : false,
        // Rule 6: a typed `n. ` starts the count at n, whatever is above it.
        start: list === 'numbered' ? found.start : null
      });
    }
    case 'horizontalRule':
      // A divider sits inside a line (the editor puts it there), but an
      // arrow's title holds writing only, as it is stored.
      return line.arrow !== 'none' ? refused : null;
    default:
      return null;
  }
}

/**
 * Rule 7, Enter. `{ split }` is the line Enter makes after this one;
 * `{ becomes }` is what an empty line turns into instead of splitting;
 * `{ above, keeps }` (Enter at the start of a line with writing) is an
 * empty line put above it, and what the line itself keeps. Away from the
 * end, both halves stay what the line was (the final review, 2026-11-28:
 * Enter at the start of a title made the title plain writing).
 */
export function afterEnter(line, { empty, atStart = false, atEnd = true, nextEmptyInside = false }) {
  if (!empty && atStart) {
    // The empty line above takes the line's place -- its numbering restart
    // included -- and an arrow stays with its title.
    return {
      above: { ...line, arrow: 'none', checked: false },
      keeps: { ...line, start: null }
    };
  }
  if (!empty && !atEnd && line.arrow === 'none') return { split: { ...line, start: null, checked: false } };
  if (empty) {
    if (line.list !== 'none' && line.level > 0) {
      return { becomes: { ...line, level: line.level - 1, start: null, checked: false } };
    }
    if (line.list !== 'none' || line.kind !== 'plain' || line.arrow !== 'none') return { becomes: { ...PLAIN } };
    // An empty plain line inside an arrow leaves it, one level out.
    if (line.level > 0) return { becomes: { ...PLAIN, level: line.level - 1 } };
  }
  // An arrow's title: the next line is the first one inside it -- the empty
  // one already there, if there is one (`>> ` makes it), rather than a
  // second (Sora, 2026-11-28).
  if (line.arrow !== 'none' && atEnd && nextEmptyInside) return { moveTo: 'next' };
  if (line.arrow !== 'none') return { split: { ...PLAIN, level: line.level + 1 } };
  return {
    split: {
      ...PLAIN,
      kind: line.kind === 'quote' ? 'quote' : 'plain',
      list: line.list,
      level: line.level
    }
  };
}

/** Rule 7, Tab and Shift+Tab: a list line moves one level in or out. */
export function afterTab(line, { shift }) {
  // A line continuing an item belongs to it: moved in, it would have no
  // item to sit under (the final review, 2026-11-28).
  if (line.list === 'none' || line.list === 'continues') return line;
  const level = Math.max(0, line.level + (shift ? -1 : 1));
  return level === line.level ? line : { ...line, level };
}

const MARKS = new Set(['bullet', 'numbered', 'checkbox']);

/**
 * How deep a plain line may sit at `i`: inside every arrow it is under, and
 * no deeper -- only lists and arrow contents have levels (the design).
 */
function plainLevelAt(lines, i, level) {
  let want = level;
  for (let j = i - 1; j >= 0 && want > 0; j--) {
    const above = lines[j];
    if ((above.level || 0) >= want) continue;
    // The nearest line above that is shallower: an arrow's title one level
    // up holds this line; anything else does not.
    if (above.arrow !== 'none' && above.level === want - 1) return want;
    want = above.level || 0;
    if (above.arrow !== 'none') return want + 1;
  }
  return 0;
}

/**
 * Backspace at the start of line `i`: its marks come off one at a time, the
 * one nearest the writing first -- the list's mark, then the arrow, then the
 * kind -- and only a plain line joins the line above (null: the editor's
 * own Backspace). A list line keeps its place under the item above as a line
 * that continues it, as a word processor keeps the indent.
 */
export function afterBackspace(lines, i) {
  const line = lines[i];
  if (!line) return null;
  const level = line.level || 0;
  if (MARKS.has(line.list)) {
    for (let j = i - 1; j >= 0; j--) {
      const above = lines[j];
      if ((above.level || 0) > level) continue;
      if ((above.level || 0) === level && above.list !== 'none') return { ...line, list: 'continues', checked: false, start: null };
      break;
    }
    return { ...line, list: 'none', checked: false, start: null, level: plainLevelAt(lines, i, level) };
  }
  if (line.list === 'continues') return { ...line, list: 'none', level: plainLevelAt(lines, i, level) };
  if (line.arrow !== 'none') return { ...line, arrow: 'none' };
  if (line.kind !== 'plain' && line.kind !== 'code') return { ...line, kind: 'plain' };
  return null;
}

/**
 * Every line's level made one it can have, worked out from the whole note
 * (the first rule in CLAUDE.md: what is kept by events gets recomputed, and
 * absolutely). Only lists and what an arrow holds have levels: a list line
 * sits at most one level under an item or an arrow above it; a plain line
 * only inside the arrows it is under; a line continuing an item needs the
 * item. Lines already right are returned as they were.
 */
export function normaliseLevels(lines) {
  const out = [];
  lines.forEach((line, i) => {
    const level = line.level || 0;
    let next = line;
    const prev = out[i - 1];
    if (MARKS.has(line.list)) {
      const holds = prev && (prev.list !== 'none' || prev.arrow !== 'none');
      const allowed = prev ? (prev.level || 0) + (holds ? 1 : 0) : 0;
      if (level > allowed) next = { ...line, level: allowed };
    } else if (line.list === 'continues') {
      let item = false;
      for (let j = i - 1; j >= 0; j--) {
        const above = out[j];
        if ((above.level || 0) > level) continue;
        item = (above.level || 0) === level && above.list !== 'none';
        break;
      }
      if (!item) next = { ...line, list: 'none', level: plainLevelAt(out, i, level) };
    } else {
      // plainLevelAt reads only the lines above i, which are `out`.
      const allowed = plainLevelAt(out, i, level);
      if (allowed !== level) next = { ...line, level: allowed };
    }
    out.push(next);
  });
  return out;
}

/**
 * The arrows with no line inside them (by index): an arrow always holds one,
 * as it is stored, so the editor gives each a line to write in rather than
 * one appearing the next time the note opens.
 */
export function arrowsWithNothingInside(lines) {
  const out = [];
  lines.forEach((line, i) => {
    if (line.arrow === 'none') return;
    const next = lines[i + 1];
    if (!next || (next.level || 0) <= (line.level || 0)) out.push(i);
  });
  return out;
}

/**
 * The closed arrow that hides line `i`, by index, or -1: the outermost one,
 * which is the one to open so the line can be seen (a caret must never be
 * where nobody can see it -- the final review, 2026-11-28).
 */
export function foldingArrowOf(lines, i) {
  let found = -1;
  let level = lines[i]?.level || 0;
  for (let j = i - 1; j >= 0 && level > 0; j--) {
    const above = lines[j];
    if ((above.level || 0) >= level) continue;
    level = above.level || 0;
    if (above.arrow === 'closed') found = j;
  }
  return found;
}

/**
 * Pressing line `i`'s arrow: it opens or closes, and if closing it would hide
 * the caret (on `caretLine`), the caret goes to the title of the arrow now
 * hiding it -- otherwise the caret being out of sight opens the arrow again
 * at once, and an arrow just written in would not close (Sora, 2026-11-28).
 */
export function afterArrowPress(lines, i, caretLine) {
  const arrow = lines[i]?.arrow === 'closed' ? 'open' : 'closed';
  const after = lines.map((l, j) => (j === i ? { ...l, arrow } : l));
  const hiding = foldingArrowOf(after, caretLine);
  return { arrow, caretLine: hiding >= 0 ? hiding : caretLine };
}

/**
 * Rule 6, the number each line shows (null for a line with none).
 * Numbered lines at the same level count 1, 2, 3; a deeper line does not
 * interrupt the count; a line with `start` begins it again there; a line at
 * the same level or shallower that is not numbered ends it.
 */
export function numbers(lines) {
  const counts = [];
  return lines.map(attrs => {
    const level = attrs?.level || 0;
    // Every count deeper than this line ends here: a new parent starts its
    // own children's numbering.
    counts.length = Math.min(counts.length, level + 1);
    if (attrs?.list === 'numbered') {
      const count = attrs.start != null ? attrs.start : (counts[level] != null ? counts[level] + 1 : 1);
      counts[level] = count;
      return count;
    }
    // A line that continues the item above belongs to it, so the count goes on.
    if (attrs?.list !== 'continues') counts[level] = null;
    return null;
  });
}

// ── A closed arrow is one line for the keys ─────────────────────────────
//
// Decided by Sora, 2026-12-19 ("the arrow, we said keys skip it"): a closed
// arrow opens or closes only when it is pressed. It used to open by itself
// when the caret landed in the lines it hides (foldingArrowOf, the folds
// rule -- so nobody wrote into writing they could not see). The same promise
// is kept another way: the caret never goes in. lineExtensions.js and
// lineInput.js carry these out.

/** The last line a closed arrow at `title` hides, by index. */
function lastHidden(lines, title) {
  const level = lines[title]?.level || 0;
  let end = title;
  for (let j = title + 1; j < lines.length && (lines[j].level || 0) > level; j++) end = j;
  return end;
}

/**
 * Where the caret goes when it lands on line `i` hidden by a closed arrow,
 * coming from line `from`: past the arrow going down (the first line after
 * what it hides, or its title at the very end), its title going up. Null
 * when line `i` is not hidden. `at` is 'start' or 'end' of that line.
 */
export function caretPastFold(lines, i, { from = i } = {}) {
  const title = foldingArrowOf(lines, i);
  if (title < 0) return null;
  // Coming from the title or above: going down, past what it hides.
  if (from <= title) {
    const after = lastHidden(lines, title) + 1;
    return after < lines.length ? { line: after, at: 'start' } : { line: title, at: 'end' };
  }
  // Coming from below: going up, onto the title.
  return { line: title, at: 'end' };
}

/** Backspace at the start of line `i`: to the end of a closed arrow's title above it, deleting nothing; else null. */
export function backspaceAtFold(lines, i) {
  if (i <= 0) return null;
  const title = foldingArrowOf(lines, i - 1);
  if (title >= 0 && foldingArrowOf(lines, i) < 0) return { line: title, at: 'end' };
  if (lines[i - 1]?.arrow === 'closed' && (lines[i].level || 0) <= (lines[i - 1].level || 0)) return { line: i - 1, at: 'end' };
  return null;
}

/** Delete at the end of line `i`: true when it is a closed arrow's title, which takes nothing from below. */
export function deleteAtFold(lines, i) {
  return lines[i]?.arrow === 'closed' && lastHidden(lines, i) > i;
}
