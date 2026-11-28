/**
 * The markdown lab's table for the line editor (the line model, 2026-11-28):
 * every marker typed into every kind of line, and what the rules
 * (utils/lineRules.js) say it should give. The lab types each one into the
 * real editor and checks it did exactly that (src/lab/lineRun.js). The table
 * for today's editor, still used for notes lines cannot hold, is
 * markdownCombos.js; the markers are the same.
 */
import { PLAIN, afterMarker, afterEnter, normaliseLevels, arrowsWithNothingInside } from './lineRules.js';
import { shortcutFor, markShortcutFor, LEAF as RULES_LEAF } from './markdownShortcuts.js';
import { CARET, LAB_PICTURE, MARKERS } from './markdownCombos.js';

export { MARKERS };

const PICTURE = { type: 'image', attrs: { src: LAB_PICTURE } };
const BREAK = { type: 'hardBreak' };
const LEAF = '￼';

/** A line of the table: settings, then writing, pictures and breaks. */
const L = (attrs, ...parts) => ({
  type: 'line',
  attrs: { ...PLAIN, ...attrs },
  content: parts.flatMap(p => (typeof p === 'string' ? (p ? [{ type: 'text', text: p }] : []) : [p]))
});
const C = text => ({ type: 'codeBlock', attrs: { ...PLAIN, kind: 'code', language: null }, content: [{ type: 'text', text }] });

export const LINE_PLACES = [
  { id: 'emptyLine', label: 'an empty line', lines: [L({}, CARET)] },
  { id: 'startOfWriting', label: 'the start of writing', lines: [L({}, `${CARET}Some writing`)] },
  { id: 'afterWriting', label: 'after writing', lines: [L({}, `Some writing ${CARET}`)] },
  { id: 'heading', label: 'a title', lines: [L({ kind: 'heading1' }, `${CARET}Title`)] },
  { id: 'bullet', label: 'a bullet line', lines: [L({ list: 'bullet' }, `${CARET}Item`)] },
  { id: 'numbered', label: 'a numbered line', lines: [L({ list: 'numbered' }, `${CARET}Item`)] },
  { id: 'checkbox', label: 'a checkbox line', lines: [L({ list: 'checkbox' }, `${CARET}Task`)] },
  { id: 'checked', label: 'a ticked checkbox line', lines: [L({ list: 'checkbox', checked: true }, `${CARET}Done`)] },
  { id: 'quote', label: 'a quote line', lines: [L({ kind: 'quote' }, `${CARET}Quote`)] },
  { id: 'arrowTitle', label: "an arrow's title", lines: [L({ arrow: 'open' }, `${CARET}Title`), L({ level: 1 }, 'Inside')] },
  { id: 'insideArrow', label: 'inside an arrow', lines: [L({ arrow: 'open' }, 'Title'), L({ level: 1 }, `${CARET}Inside`)] },
  // Sora's first report: a title made a numbered list.
  { id: 'numberedHeading', label: 'a numbered title', lines: [L({ kind: 'heading1', list: 'numbered' }, `${CARET}Title`), L({ list: 'numbered' }, 'after')] },
  { id: 'deeperBullet', label: 'a bullet one level in', lines: [L({ list: 'bullet' }, 'Outer'), L({ list: 'bullet', level: 1 }, `${CARET}Inner`)] },
  { id: 'continues', label: 'a line under an item', lines: [L({ list: 'bullet' }, 'Item'), L({ list: 'continues' }, `${CARET}more`)] },
  // Sora's second report: `1. ` under a list left with `. ` continued at 4.
  { id: 'afterList', label: 'a line after a numbered list', lines: [L({ list: 'numbered' }, 'one'), L({ list: 'numbered' }, 'two'), L({ list: 'numbered' }, 'three'), L({}, CARET)] },
  { id: 'afterPicture', label: 'straight after a picture', lines: [L({}, PICTURE, CARET)] },
  { id: 'afterLineBreak', label: 'after a line break', lines: [L({}, 'Some writing', BREAK, CARET)] },
  { id: 'code', label: 'code', lines: [C(`${CARET}x`)] }
];

/**
 * The block's text up to the caret, as the editor hands its input rules: a
 * picture as markdownShortcuts' LEAF, a line break as a new line. (`shown`
 * is the same with a picture as one character, as the lab reads writing.)
 */
const shown = text => text.split(RULES_LEAF).join(LEAF);
function before(block) {
  let text = '';
  for (const part of block.content || []) {
    if (part.type === 'text') {
      const at = part.text.indexOf(CARET);
      if (at >= 0) return text + part.text.slice(0, at);
      text += part.text;
    } else {
      text += part.type === 'hardBreak' ? '\n' : RULES_LEAF;
    }
  }
  return text;
}

const settings = block => {
  const { kind, list, level, checked, start, arrow } = block.attrs;
  return { kind, list, level, checked, start, arrow };
};
const textWithout = (block, typed = '') => {
  const out = [];
  for (const part of block.content || []) {
    if (part.type === 'text') out.push(part.text.replace(CARET, typed));
    else out.push(part.type === 'hardBreak' ? '\n' : LEAF);
  }
  return out.join('');
};

/**
 * What typing `markerId` in `placeId` should give: `outcome` ('applies',
 * 'refused', 'mark' or 'separator'), and `lines` -- every line's settings and
 * text afterwards, the caret's line and where in it the caret stands.
 */
export function lineExpectedFor(placeId, markerId) {
  const place = LINE_PLACES.find(p => p.id === placeId);
  const marker = MARKERS.find(m => m.id === markerId);
  if (!place || !marker) throw new Error(`no such square: ${placeId} · ${markerId}`);
  const at = place.lines.findIndex(l => JSON.stringify(l).includes(CARET));
  const block = place.lines[at];
  const rulesBefore = before(block);
  const textBefore = shown(rulesBefore);
  const others = (i, text) => place.lines.map((l, j) => ({ settings: settings(l), text: j === i ? text : textWithout(l) }));
  const refused = { outcome: 'refused', lines: others(at, textWithout(block, marker.typed)), caret: { line: at, offset: textBefore.length + marker.typed.length } };

  if (block.type === 'codeBlock') return refused;
  // In the editor's order: line markers, then marks.
  const found = shortcutFor(rulesBefore + marker.typed);
  const rest = textWithout(block).slice(textBefore.length);
  if (!found) {
    const markFound = markShortcutFor(rulesBefore + marker.typed);
    if (!markFound) return refused;
    const typedBefore = shown((rulesBefore + marker.typed).slice(0, markFound.index));
    return { outcome: 'mark', lines: others(at, typedBefore + markFound.content + rest), caret: { line: at, offset: typedBefore.length + markFound.content.length } };
  }
  if (found.kind === 'horizontalRule') {
    if (afterMarker(settings(block), found)?.refused) return refused;
    const typedBefore = shown((rulesBefore + marker.typed).slice(0, found.index));
    return { outcome: 'separator', lines: others(at, typedBefore + LEAF + rest), caret: { line: at, offset: typedBefore.length + 1 } };
  }
  const splitFirst = found.afterLineBreak && rulesBefore.endsWith('\n');
  const base = splitFirst ? afterEnter(settings(block), { empty: false }).split : settings(block);
  const lineHasObjects = /\ufffc/.test(splitFirst ? rest : textWithout(block));
  const next = place.lines[at + 1];
  const decided = afterMarker(base, found, { lineHasObjects, nextLevel: next ? next.attrs.level : null });
  if (!decided || decided.refused || (decided.line.kind === 'code' && lineHasObjects)) return refused;
  const changed = { settings: decided.line, text: splitFirst ? rest : shown(rulesBefore.slice(0, found.index)) + rest };
  const lines = place.lines.flatMap((l, i) => {
    if (i !== at) return [{ settings: settings(l), text: textWithout(l) }];
    const made = splitFirst ? [{ settings: settings(l), text: textBefore.slice(0, -1) }, changed] : [changed];
    return decided.inside ? [...made, { settings: decided.inside, text: '' }] : made;
  });
  // Levels as the editor works them out after every change, and a line in
  // every arrow.
  const levels = normaliseLevels(lines.map(l => l.settings));
  const after = lines.map((l, i) => ({ ...l, settings: levels[i] }));
  let caretLine = splitFirst ? at + 1 : at;
  for (const i of arrowsWithNothingInside(levels).reverse()) {
    after.splice(i + 1, 0, { settings: { ...PLAIN, level: levels[i].level + 1 }, text: '' });
    if (i < caretLine) caretLine += 1;
  }
  return {
    outcome: 'applies',
    lines: after,
    caret: { line: caretLine, offset: splitFirst ? 0 : shown(rulesBefore.slice(0, found.index)).length }
  };
}

/** Every kind of line with every marker. */
export function lineSquares() {
  return LINE_PLACES.flatMap(place => MARKERS.map(marker => ({ place, marker, expected: lineExpectedFor(place.id, marker.id) })));
}
