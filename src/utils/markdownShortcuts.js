/**
 * What a piece of markdown typed into the editor means, wherever it is typed.
 *
 * ## What was asked for
 *
 * "For things that use TipTap, make it so that we can aggregate markdowns — so
 * that for example we can use the `# ` markdown to have a title and then add
 * `- ` to have it making a list. Make sure all markdowns can work with that.
 * There's the separator, which would be cool to be able to put after, on the
 * same line. There's also images, where it would be cool we can use styling and
 * separation after too."
 *
 * The editor's own shortcuts only fire from a plain paragraph at the start of a
 * line. That is most of the time and none of the interesting times:
 *
 * - Inside a heading, `- ` types two literal characters. The list wrapper is
 *   refused because a list item must begin with a paragraph and the block is a
 *   heading, so the rule matches, fails, and leaves the marker behind.
 * - `---` only makes a separator on an empty line. After any writing at all it
 *   is three dashes.
 * - After a picture, nothing works — not the separator, not bold, not italic.
 *   The shortcuts all require the marker to follow a space or the start of the
 *   line, and what follows a picture is neither: the editor stands a leaf node
 *   in as the literal text "%leaf%", and none of the patterns know about it.
 *
 * ## What this decides, and what it does not
 *
 * This says what a typed run of characters means. Carrying it out — converting
 * a heading to a paragraph before wrapping it, splitting a line to put a
 * separator in — is the editor's job, and stays with the editor, which is the
 * only place that has a document to change.
 *
 * Splitting it this way is the point: the shape of a markdown shortcut is a
 * rule somebody wanted and can be argued about, and it can be argued about here
 * without an editor, a browser or a mouse.
 */

/**
 * What the editor puts in the text where a leaf node — a picture — sits.
 *
 * Its own doing, and worth knowing: it is the literal six characters "%leaf%",
 * not the object replacement character U+FFFC that a reader of ProseMirror
 * might reasonably expect. Getting that wrong means every rule below quietly
 * stops working next to a picture, which is the case they were written for.
 */
export const LEAF = '%leaf%';

/** Start of the line, a space, or the far side of a picture. */
const BOUNDARY = '(?:^|\\s|%leaf%)';

/**
 * Where a line effectively begins.
 *
 * A block shortcut turns the whole line into something, so it only means
 * anything at the start of one — which is why every rule below is anchored.
 * The anchor was `^` alone, and that is wrong next to a picture: an image here
 * is an *inline* node, so it sits inside the paragraph rather than being a
 * block of its own, and the text the editor hands these rules starts "%leaf%".
 * Nothing matched, and typing "# " after a picture left two characters sitting
 * there.
 *
 * So a picture counts as the start of the line as well. Reported as: "after an
 * image we should be able to put a title, I saw that this doesn't work" — and
 * it was every block shortcut, not only the title.
 *
 * And a line break: the editor hands one to these rules as "\n", and the
 * line after it looks like a line of its own. Reported 2026-11-27: "# anymore"
 * typed after `<br><br>` in a long paragraph stayed text. `afterLineBreak`
 * tells the editor to make the break a real new line first, so only that
 * line becomes the heading, not the paragraph above it.
 *
 * It is still an anchor. The alternation can only succeed at the beginning of
 * the string or immediately after a picture, so a dash in the middle of a word
 * is still a dash.
 */
const BLOCK_START = '(?:^|%leaf%|\n)';

/**
 * In order. The first that matches is the answer, so anything narrower has to
 * come before anything wider.
 */
const RULES = [
  {
    // Back to ordinary writing, whatever the line had become.
    //
    // Every other shortcut turns a line into something; there was no way to
    // turn one back, and the case that hurts is a line that is *waiting* —
    // an empty heading typed by mistake, a list nobody wanted — where there is
    // no text to select and nothing obvious to undo.
    //
    // Two markers for one meaning, on purpose. `\ ` is the markdown escape
    // character, which already means "no formatting here", and `. ` is the one
    // to reach for on a keyboard where the backslash is a two-hand affair. A
    // line that genuinely begins with either is close enough to never.
    kind: 'paragraph',
    pattern: new RegExp(`${BLOCK_START}\\s*(\\\\|\\.)\\s$`),
    extra: () => ({})
  },
  {
    kind: 'heading',
    pattern: new RegExp(`${BLOCK_START}(#{1,6})\\s$`),
    extra: (match) => ({ level: match[1].length })
  },
  {
    // A checkbox. Asked 2026-10-25: "add a checkbox that actually works to our
    // tiptap, so that everywhere you can also just add a checkbox". `[ ] ` is
    // an empty one and `[x] ` a ticked one -- GitHub's markdown for a to-do,
    // and what the editor's own task item understands. Before the bullet list,
    // which would otherwise never let `[` be reached at the start of a line;
    // inside a bullet, `[ ] ` turns that line into a checkbox instead.
    kind: 'taskList',
    pattern: new RegExp(`${BLOCK_START}\\s*\\[([ xX]?)\\]\\s$`),
    extra: (match) => ({ checked: /x/i.test(match[1]) })
  },
  {
    kind: 'bulletList',
    pattern: new RegExp(`${BLOCK_START}\\s*([-+*])\\s$`),
    extra: () => ({})
  },
  {
    kind: 'orderedList',
    pattern: new RegExp(`${BLOCK_START}\\s*(\\d+)[.)]\\s$`),
    extra: (match) => ({ start: Number(match[1]) || 1 })
  },
  {
    // A fold-away arrow: the line becomes its title, with a line inside.
    // Asked 2026-11-27, `>> ` chosen by Sora -- `> ` stays a quote, so this
    // comes before it.
    kind: 'details',
    pattern: new RegExp(`${BLOCK_START}\\s*>>\\s$`),
    extra: () => ({})
  },
  {
    kind: 'blockquote',
    pattern: new RegExp(`${BLOCK_START}\\s*>\\s$`),
    extra: () => ({})
  },
  {
    kind: 'codeBlock',
    // ``` or ~~~, both markdown's code fences (~~~ was TipTap's own rule
    // until its line rules were turned off, 2026-11-27).
    pattern: new RegExp(`${BLOCK_START}\\s*(?:\`\`\`|~~~)([a-z]*)\\s$`),
    extra: (match) => ({ language: match[1] || null })
  },
  {
    // Anywhere on the line, not only on an empty one, and a picture counts as
    // something it can follow.
    kind: 'horizontalRule',
    // —- too: some keyboards turn --- into a long dash and a dash as it is
    // typed, which TipTap's own rule knew (turned off 2026-11-27).
    pattern: new RegExp(`${BOUNDARY}(?:---|—-|___|\\*\\*\\*)$`),
    extra: () => ({})
  }
];

/**
 * The mark shortcuts, which differ from the block ones in only one way: the
 * editor already handles them everywhere except after a picture. They are
 * repeated here with a boundary that knows what a picture is.
 */
const MARKS = [
  { kind: 'bold', pattern: new RegExp(`${BOUNDARY}(\\*\\*|__)([^*_]+)\\1$`) },
  { kind: 'italic', pattern: new RegExp(`${BOUNDARY}([*_])([^*_]+)\\1$`) },
  { kind: 'strike', pattern: new RegExp(`${BOUNDARY}(~~)([^~]+)\\1$`) },
  { kind: 'code', pattern: new RegExp(`${BOUNDARY}(\`)([^\`]+)\\1$`) }
];

function found(rule, match, extra = {}) {
  // The boundary, where there is one, is not part of the marker: it is the
  // space or the picture that came before it and has to stay. Taken whole —
  // a picture and any spaces after it — so that what gets replaced is the
  // marker and nothing in front of it.
  const boundary = /^(?:%leaf%)?\s*/.exec(match[0]);
  const leading = boundary ? boundary[0].length : 0;
  return {
    kind: rule.kind,
    index: match.index + leading,
    text: match[0].slice(leading),
    match,
    afterLineBreak: match[0].startsWith('\n'),
    ...extra
  };
}

/**
 * What the text typed so far in this block means, or null for ordinary writing.
 *
 * `textBefore` is the block's text up to and including the character just
 * typed, with a picture standing in as U+FFFC — which is what the editor hands
 * its input rules.
 */
export function shortcutFor(textBefore) {
  if (typeof textBefore !== 'string' || !textBefore) return null;

  for (const rule of RULES) {
    const match = rule.pattern.exec(textBefore);
    if (match) return found(rule, match, rule.extra(match));
  }
  return null;
}

/**
 * How wide a separator is: the rest of the line, or a short divider.
 *
 * Every separator lives on a line now. It used to be two things — a block rule
 * that took a line of its own and an inline one that shared a line — and one
 * kind is easier to live with: a separator on a line has a caret position
 * either side of it, so it can be walked past, typed around and deleted with a
 * backspace like anything else. A block rule has none of that.
 *
 * On an empty line it starts at the margin and runs the full width, which is
 * what the block one looked like; after writing it starts where the writing
 * stopped and runs to the far edge. Both are the same thing: it fills what is
 * left of the line.
 *
 * Unless something is already sitting there. A separator between two things is
 * a short divider, because the alternative is filling the line and shoving
 * whatever followed onto the next one.
 *
 * `hasContentAfter` is the part this cannot see for itself: the text handed to
 * a shortcut stops at the caret, and what sits after it is a question for
 * whoever has the document.
 */
export function separatorFillsLine({ hasContentAfter = false } = {}) {
  return !hasContentAfter;
}

/**
 * The same, for the shortcuts that put a mark on a run of text.
 *
 * Separate because the editor carries these out differently — the marker is
 * replaced by its own contents wearing a mark, rather than the block changing
 * kind — and because there is nothing wrong with the editor's own versions
 * except where they meet a picture.
 */
export function markShortcutFor(textBefore) {
  if (typeof textBefore !== 'string' || !textBefore) return null;

  for (const rule of MARKS) {
    const match = rule.pattern.exec(textBefore);
    if (match) return found(rule, match, { content: match[2] });
  }
  return null;
}

const LIST_KINDS = new Set(['bulletList', 'orderedList', 'taskList']);

/**
 * Whether a shortcut of `kind` stays as the characters typed where it was
 * typed. `ancestors` are the node types around the caret, innermost first --
 * the line itself, then whatever wraps it.
 *
 * Asked 2026-11-27 with the markdown lab: a combination that does not apply
 * is plain text, stable, rather than something half-done. Two kinds:
 *
 * - Inside code nothing is markdown.
 * - An arrow's title: it holds text only, so no line marker applies in it,
 *   and a line holding a picture or a divider cannot become one
 *   (`lineHasObjects`).
 * - The marker of the list or quote the line is already in. The editor's
 *   toggle took the line *out* of it, which nobody typing "- " in a bullet
 *   list means. Only the innermost list counts: "- " in a bullet list nested
 *   in a numbered one is refused, "1. " there switches it.
 */
const LINE_KINDS = new Set(['heading', 'bulletList', 'orderedList', 'taskList', 'blockquote', 'codeBlock', 'details', 'paragraph']);

export function refusedIn(kind, ancestors = [], { lineHasObjects = false } = {}) {
  if (ancestors.includes('codeBlock')) return true;
  // An arrow's title holds text only (asked 2026-11-27): nothing turns it
  // into another kind of line, and a line with a picture or a divider in it
  // cannot become one.
  if (ancestors.includes('detailsSummary') && (LINE_KINDS.has(kind) || kind === 'horizontalRule')) return true;
  if (kind === 'details') return lineHasObjects;
  if (kind === 'blockquote') return ancestors.includes('blockquote');
  if (LIST_KINDS.has(kind)) return ancestors.find(type => LIST_KINDS.has(type)) === kind;
  return false;
}

const ITEM_OF = { bulletList: 'listItem', orderedList: 'listItem', taskList: 'taskItem' };

/**
 * How a list marker typed in a line already in another kind of list is
 * carried out, or null when the editor's own toggle does it.
 *
 * Bullet and numbered lists share their items, and the toggle switches the
 * innermost list in place. A checkbox list's items are another kind, so the
 * line leaves its list (`lift`) and is wrapped in the new one (`wrap`) --
 * wrapped, never toggled: lifted out of a checkbox list nested in a bullet
 * item, the line sits in that bullet item, and the toggle read "already a
 * bullet list" and took it out of both (the final review of the markdown
 * lab, 2026-11-27).
 */
export function listSwitch(target, ancestors = []) {
  const inList = ancestors.find(type => type in ITEM_OF);
  if (!inList || !(target in ITEM_OF) || ITEM_OF[inList] === ITEM_OF[target]) return null;
  return { lift: ITEM_OF[inList], wrap: target };
}

/**
 * Whether a shortcut only has its marker to remove: a heading already at the
 * level typed. Setting it again found nothing to change, and the editor then
 * cleared the line out of its list to make room (the markdown lab).
 */
export function onlyRemovesMarker(found, line) {
  return found?.kind === 'heading' && line?.type === 'heading' && line.level === found.level;
}
