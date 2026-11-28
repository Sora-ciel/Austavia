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
 * which sits inside a line).
 */
export function afterMarker(line, found, { lineHasObjects = false } = {}) {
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
      return set({ arrow: 'open' });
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
    default:
      return null;
  }
}

/**
 * Rule 7, Enter. `{ split }` is the line Enter makes after this one;
 * `{ becomes }` is what an empty line turns into instead of splitting.
 */
export function afterEnter(line, { empty }) {
  if (empty) {
    if (line.list !== 'none' && line.level > 0) {
      return { becomes: { ...line, level: line.level - 1, start: null, checked: false } };
    }
    if (line.list !== 'none' || line.kind !== 'plain' || line.arrow !== 'none') return { becomes: { ...PLAIN } };
    // An empty plain line inside an arrow leaves it, one level out.
    if (line.level > 0) return { becomes: { ...PLAIN, level: line.level - 1 } };
  }
  // An arrow's title: the next line is the first one inside it.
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
  if (line.list === 'none') return line;
  const level = Math.max(0, line.level + (shift ? -1 : 1));
  return level === line.level ? line : { ...line, level };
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
