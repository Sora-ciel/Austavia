/**
 * Today's nested notes <-> lines (the line model, stage A, Sora 2026-11-28).
 *
 * Notes are stored as today's HTML so an older version reads them exactly as
 * before; the line editor turns them into lines when a note opens
 * (`linesFrom`) and back when it saves (`nestedFrom`). A note that would not
 * come back with the same lines declines (`roundTrip`) and opens in today's
 * editor unchanged -- declining beats guessing (CLAUDE.md). Design:
 * docs/superpowers/specs/2026-11-28-line-model-design.md.
 *
 * Both sides are ProseMirror JSON. A lines document is a flat list of blocks,
 * each carrying a line's settings (utils/lineRules.js):
 * - `line` -- writing, pictures and marks; kind plain, heading1-6 or quote
 * - `codeBlock` -- kind 'code', one block holding several lines of text
 * - `horizontalRule`, `keptBlock` -- a divider, a part from a newer version
 * The nested side is today's schema: lists of items holding blocks, quotes,
 * `details` arrows (a heading or quote title saved as `titleKind`, which an
 * older version skips).
 */
import { PLAIN } from './lineRules.js';

const MARK_OF = { bulletList: 'bullet', orderedList: 'numbered', taskList: 'checkbox' };
const LIST_OF = { bullet: 'bulletList', numbered: 'orderedList', checkbox: 'taskList' };
const OTHER_BLOCKS = new Set(['codeBlock', 'horizontalRule', 'keptBlock']);

class Declined extends Error {}
const decline = why => { throw new Declined(why); };

const attrsOf = (base, extra) => ({ ...PLAIN, ...base, ...extra });

// ── Nested -> lines ──────────────────────────────────────────────────

/**
 * Walks a run of blocks that sit together (a document, an item, a quote, an
 * arrow's inside). `first` is the settings the first line takes (an item's
 * mark), `rest` what the others take (an item's later blocks continue it).
 */
function walkSeq(blocks, first, rest, quote, out) {
  (blocks || []).forEach((block, i) => {
    const attrs = i === 0 ? first : rest;
    if (block.type in MARK_OF) {
      if (i === 0 && attrs.list !== 'none' && attrs.list !== 'continues') decline('a list item that starts with a list');
      // A list inside an item sits one level deeper; elsewhere at this level.
      walkList(block, rest.list === 'continues' ? rest.level + 1 : rest.level, quote, out);
      return;
    }
    walkBlock(block, attrs, rest, quote, out);
  });
}

function walkList(list, level, quote, out) {
  const mark = MARK_OF[list.type];
  if (list.type === 'orderedList' && list.attrs?.type) decline('a numbered list with letters or roman numerals');
  (list.content || []).forEach((item, i) => {
    const first = {
      level,
      list: mark,
      checked: mark === 'checkbox' ? Boolean(item.attrs?.checked) : false,
      start: mark === 'numbered' && i === 0 ? (list.attrs?.start ?? 1) : null
    };
    walkSeq(item.content, first, { level, list: 'continues' }, quote, out);
  });
}

function walkBlock(block, attrs, rest, quote, out) {
  switch (block.type) {
    case 'paragraph':
      out.push(lineOf(attrsOf(attrs, { kind: quote ? 'quote' : 'plain' }), block.content));
      return;
    case 'heading':
      if (quote) decline('a heading inside a quote');
      out.push(lineOf(attrsOf(attrs, { kind: `heading${block.attrs?.level || 1}` }), block.content));
      return;
    case 'blockquote':
      if (quote) decline('a quote inside a quote');
      walkSeq(block.content, attrs, rest, true, out);
      return;
    case 'details': {
      const [summary, inside] = block.content || [];
      const titleKind = block.attrs?.titleKind || null;
      if (quote && titleKind && titleKind !== 'quote') decline('a heading inside a quote');
      const kind = titleKind || (quote ? 'quote' : 'plain');
      const title = attrsOf(attrs, { kind, arrow: block.attrs?.open === false ? 'closed' : 'open' });
      out.push(lineOf(title, summary?.content));
      const level = title.level + 1;
      walkSeq(inside?.content, { level, list: 'none' }, { level, list: 'none' }, quote, out);
      return;
    }
    default:
      if (OTHER_BLOCKS.has(block.type)) {
        if (quote) decline(`a ${block.type} inside a quote`);
        const kind = block.type === 'codeBlock' ? 'code' : 'plain';
        out.push(withContent({ type: block.type, attrs: { ...(block.attrs || {}), ...attrsOf(attrs, { kind }) } }, block.content));
        return;
      }
      decline(`a ${block.type}`);
  }
}

const withContent = (node, content) => (content && content.length ? { ...node, content } : node);
const lineOf = (attrs, content) => withContent({ type: 'line', attrs }, content);

/**
 * Keeps a numbering restart only where it changes a number: a list that
 * starts at 1 after other writing would start there anyway.
 */
function normaliseStarts(blocks) {
  // One pass, counting as numbers() does (lineRules.js): a start is kept
  // where it differs from the number the line would show without it. Once
  // per line over the whole note was quadratic -- two seconds for 5000 lines
  // in many lists (the final review, 2026-11-28).
  const counts = [];
  return blocks.map(block => {
    const a = block.attrs;
    const level = a.level || 0;
    counts.length = Math.min(counts.length, level + 1);
    if (a.list === 'numbered') {
      const wouldBe = counts[level] != null ? counts[level] + 1 : 1;
      counts[level] = a.start != null ? a.start : wouldBe;
      return a.start != null && a.start === wouldBe ? { ...block, attrs: { ...a, start: null } } : block;
    }
    if (a.list !== 'continues') counts[level] = null;
    return block;
  });
}

/** Today's nested document as lines, or why it cannot be. */
export function linesFrom(nested) {
  try {
    const out = [];
    walkSeq(nested?.content, { level: 0, list: 'none' }, { level: 0, list: 'none' }, false, out);
    return { doc: { type: 'doc', content: normaliseStarts(out) } };
  } catch (error) {
    if (error instanceof Declined) return { declined: error.message };
    throw error;
  }
}

// ── Lines -> nested ──────────────────────────────────────────────────

const BLOCK_ATTRS = ['kind', 'list', 'level', 'checked', 'start', 'arrow'];

/** A line or other block as today's node, before quotes are grouped. */
function blockFor(block, inside) {
  const a = block.attrs || PLAIN;
  if (block.type === 'line') {
    if (a.arrow !== 'none') {
      const open = { open: a.arrow !== 'closed' };
      if (a.kind !== 'plain') open.titleKind = a.kind;
      return {
        type: 'details',
        attrs: open,
        content: [
          withContent({ type: 'detailsSummary' }, block.content),
          { type: 'detailsContent', content: inside && inside.length ? inside : [{ type: 'paragraph' }] }
        ]
      };
    }
    if (a.kind.startsWith('heading')) return withContent({ type: 'heading', attrs: { level: Number(a.kind.slice(7)) } }, block.content);
    const paragraph = withContent({ type: 'paragraph' }, block.content);
    return a.kind === 'quote' ? { type: 'blockquote', content: [paragraph] } : paragraph;
  }
  const own = Object.fromEntries(Object.entries(a).filter(([k]) => !BLOCK_ATTRS.includes(k)));
  return withContent(Object.keys(own).length ? { type: block.type, attrs: own } : { type: block.type }, block.content);
}

const isMark = list => list === 'bullet' || list === 'numbered' || list === 'checkbox';

/** The lines from i to end, all at `base` or deeper, as nested blocks. */
function buildSeq(lines, i, end, base) {
  const out = [];
  let openList = null;
  while (i < end) {
    const line = lines[i];
    const a = line.attrs;
    if (a.level > base) {
      // Lines deeper than this run: a list inside the item above.
      let k = i;
      while (k < end && lines[k].attrs.level > base) k++;
      out.push(...buildSeq(lines, i, k, base + 1));
      openList = null;
      i = k;
      continue;
    }
    // An arrow folds the deeper lines straight after it.
    let k = i + 1;
    if (line.type === 'line' && a.arrow !== 'none') while (k < end && lines[k].attrs.level > base) k++;
    const first = blockFor(line, k > i + 1 ? buildSeq(lines, i + 1, k, base + 1) : null);
    if (!isMark(a.list)) {
      out.push(first);
      openList = null;
      i = k;
      continue;
    }
    // An item: this line, then the lines that belong to it -- deeper ones,
    // and the ones that continue it.
    let m = k;
    while (m < end && (lines[m].attrs.level > base || lines[m].attrs.list === 'continues')) m++;
    const content = [first, ...buildSeq(lines, k, m, base)];
    const item = a.list === 'checkbox'
      ? { type: 'taskItem', attrs: { checked: Boolean(a.checked) }, content }
      : { type: 'listItem', content };
    const type = LIST_OF[a.list];
    if (!openList || openList.type !== type || (type === 'orderedList' && a.start != null)) {
      openList = type === 'orderedList' ? { type, attrs: { start: a.start ?? 1, type: null }, content: [] } : { type, content: [] };
      out.push(openList);
    }
    openList.content.push(item);
    i = m;
  }
  return out;
}

/** Whether every line of a list is a quote, so the quote can hold the list. */
function allQuote(node) {
  if (node.type in MARK_OF) return (node.content || []).every(item => (item.content || []).every(allQuote));
  return node.type === 'blockquote';
}

function unquote(node) {
  if (node.type in MARK_OF) return { ...node, content: node.content.map(item => ({ ...item, content: item.content.flatMap(unquote) })) };
  return node.type === 'blockquote' ? node.content : [node];
}

/**
 * Quotes grouped: a list whose every line is a quote is written as a list
 * inside a quote, as before; quotes side by side become one.
 */
function groupQuotes(nodes) {
  const out = [];
  for (const raw of nodes) {
    let node = raw.content ? { ...raw, content: groupQuotes(raw.content) } : raw;
    if (node.type in MARK_OF && allQuote(node)) node = { type: 'blockquote', content: [unquote(node)] };
    const last = out[out.length - 1];
    if (node.type === 'blockquote' && last?.type === 'blockquote') last.content = [...last.content, ...node.content];
    else out.push(node.type === 'blockquote' ? { ...node, content: [...node.content] } : node);
  }
  return out;
}

/** Lines as today's nested document, which older versions read as before. */
export function nestedFrom(linesDoc) {
  const lines = linesDoc?.content || [];
  const content = groupQuotes(buildSeq(lines, 0, lines.length, 0));
  return { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] };
}

// ── Comparing ────────────────────────────────────────────────────────

function same(a, b) {
  if (a === b) return true;
  if (a == null || b == null) return a == b; // null and undefined alike
  if (typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) if (!same(a[k], b[k])) return false;
  return true;
}

/** The same lines: every line's settings and its writing, pictures and marks, in order. */
export function sameLines(a, b) {
  const x = normaliseStarts(a?.content || []);
  const y = normaliseStarts(b?.content || []);
  return x.length === y.length && x.every((line, i) => same(line, y[i]));
}

/** Whether a nested note comes back from lines with the same lines. */
export function roundTrip(nested) {
  const first = linesFrom(nested);
  if (first.declined) return { ok: false, why: first.declined };
  const again = linesFrom(nestedFrom(first.doc));
  if (again.declined) return { ok: false, why: `written back, ${again.declined}` };
  if (!sameLines(first.doc, again.doc)) return { ok: false, why: 'the lines changed when written back' };
  return { ok: true, doc: first.doc };
}

// ── Pasting ──────────────────────────────────────────────────────────

/**
 * What is pasted, as lines: converted as opening a note is, and when it will
 * not convert, as plain lines with every word kept (the design's calls) --
 * a paste never loses writing to a structure lines cannot hold.
 */
export function linesFromPaste(nested) {
  const converted = linesFrom(nested);
  if (converted.doc) return converted.doc;
  // Block by block: what converts keeps its lists, headings and arrows; only
  // a block lines cannot hold becomes plain lines (the final review,
  // 2026-11-28: one quote in a quote flattened a whole pasted document).
  const out = [];
  const flatten = node => {
    if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'detailsSummary') {
      out.push(lineOf({ ...PLAIN }, node.content));
    } else if (OTHER_BLOCKS.has(node.type)) {
      out.push(withContent({ type: node.type, attrs: { ...(node.attrs || {}), ...PLAIN, kind: node.type === 'codeBlock' ? 'code' : 'plain' } }, node.content));
    } else {
      (node.content || []).forEach(flatten);
    }
  };
  for (const block of nested?.content || []) {
    const one = linesFrom({ type: 'doc', content: [block] });
    if (one.doc) out.push(...one.doc.content);
    else flatten(block);
  }
  return { type: 'doc', content: out.length ? normaliseStarts(out) : [{ type: 'line', attrs: { ...PLAIN } }] };
}

/**
 * Pasted lines put where they land: at the level of the line they are pasted
 * into, plain ones continuing its item when that is a list line, and the
 * last one -- joined to the rest of the line when the paste ends inside it
 * (`openEnd`) -- taking that line's settings, so the rest stays what it was
 * (the final review, 2026-11-28: a paste inside an arrow took everything
 * after it out of the arrow).
 */
export function placePasted(lines, target, { openEnd = false } = {}) {
  const base = target.level || 0;
  const inItem = target.list !== 'none';
  return lines.map((line, i) => {
    if (openEnd && i === lines.length - 1) {
      return { ...line, attrs: { ...line.attrs, kind: line.type === 'line' ? target.kind : line.attrs.kind, list: target.list, level: base, checked: false, start: null, arrow: 'none' } };
    }
    const a = line.attrs;
    const list = inItem && a.list === 'none' && (a.level || 0) === 0 && a.arrow === 'none' ? 'continues' : a.list;
    return { ...line, attrs: { ...a, level: (a.level || 0) + base, list } };
  });
}
