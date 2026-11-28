<script>
  /**
   * The markdown lab: every marker typed into every place in the real editor,
   * checked against the rules (utils/markdownCombos.js, lab/labRun.js).
   * Asked 2026-11-27; only in staging and dev builds (main.js). Design:
   * docs/superpowers/specs/2026-11-27-markdown-lab-design.md.
   */
  import { onMount } from 'svelte';
  import { PLACES, MARKERS, squares } from '../utils/markdownCombos.js';
  import { runSquare, measureIndents, mountEditor } from './labRun.js';
  import { runLegacy } from './legacyRun.js';
  import { LINE_NOTES, mountLines, checkMarkSizes, timeLongNote } from './linesLab.js';
  import { runLineChecks } from './lineChecks.js';
  import { LINE_PLACES, lineSquares } from '../utils/lineCombos.js';
  import { runLineSquare } from './lineRun.js';
  import { linesFrom } from '../utils/noteLines.js';
  import fixtures from '../../test/fixtures/nestedNotes.json';

  const RULES = {
    0: 'the lab could not run it',
    1: 'the marker stayed',
    2: 'the wrong thing appeared',
    3: 'the writing moved',
    4: 'undo did not go back',
    5: 'saving changed it',
    6: 'the caret is elsewhere',
    7: 'a refused marker changed something',
    8: "a line's mark is not the line's size",
    9: 'the numbers are not what the rules give'
  };

  let stage;
  let replayStage;
  let results = {};
  let running = false;
  let done = 0;
  let measures = null;
  let selected = null;
  let replaying = null;
  let current = '';

  const all = squares();
  // The line editor's table (the line model): its places are kinds of line,
  // kept apart from today's by a prefix.
  const lineAll = lineSquares();
  const total = all.length + lineAll.length;
  const LINE = 'line:';
  const key = (placeId, markerId) => `${placeId}·${markerId}`;
  $: greens = Object.values(results).filter(r => r.pass).length;

  async function run() {
    if (running) return;
    running = true;
    results = {};
    done = 0;
    measures = await measureIndents(stage);
    const list = [];
    for (const square of all) {
      current = `${square.place.id}·${square.marker.id}`;
      const r = await runSquare(square, { target: stage, measures });
      const entry = { place: square.place.id, marker: square.marker.id, typed: square.marker.typed, outcome: square.expected.outcome, pass: r.pass, broken: r.broken };
      results[key(entry.place, entry.marker)] = entry;
      list.push(entry);
      done += 1;
    }
    for (const square of lineAll) {
      current = `${LINE}${square.place.id}·${square.marker.id}`;
      const r = await runLineSquare(square, { target: stage });
      const entry = { place: LINE + square.place.id, marker: square.marker.id, typed: square.marker.typed, outcome: square.expected.outcome, pass: r.pass, broken: r.broken };
      results[key(entry.place, entry.marker)] = entry;
      list.push(entry);
      done += 1;
    }
    running = false;
    return list;
  }

  async function replay(entry) {
    if (replaying) replaying();
    replaying = null;
    measures = measures || await measureIndents(stage);
    const lineSquare = entry.place.startsWith(LINE) && lineAll.find(s => LINE + s.place.id === entry.place && s.marker.id === entry.marker);
    const square = all.find(s => s.place.id === entry.place && s.marker.id === entry.marker);
    const r = lineSquare
      ? await runLineSquare(lineSquare, { target: replayStage, slow: true })
      : await runSquare(square, { target: replayStage, measures, slow: true });
    replaying = r.destroy;
  }

  // The line editor (the line model, 2026-11-28): a fixture note opened as
  // lines, and the checks on how lines are drawn.
  let linesStage;
  let linesNote = LINE_NOTES[0];
  let linesShown = null;
  let linesReport = '';
  function showLines(name = linesNote) {
    linesShown?.destroy();
    linesShown = mountLines(linesStage, linesFrom(fixtures.notes[name]).doc);
  }
  async function checkLines() {
    linesShown?.destroy();
    linesShown = null;
    const sizes = await checkMarkSizes(linesStage);
    const time = await timeLongNote(linesStage);
    const editor = await runLineChecks(stage);
    const editorProblems = Object.entries(editor).flatMap(([check, list]) => list.map(p => `${check}: ${p}`));
    linesReport = [
      `${sizes.marks - sizes.broken.length} of ${sizes.marks} marks at their line's size`,
      ...sizes.broken,
      `${time.lines} lines: converted in ${time.convert} ms, opened in ${time.open} ms, drawn in ${time.firstFrame} ms`,
      editorProblems.length ? `in the editor: ${editorProblems.length} problems` : 'in the editor: opening, saving, declining, pasting and undo hold',
      ...editorProblems
    ].join('\n');
    showLines();
    return { sizes, time, editor };
  }

  onMount(() => {
    showLines();
    window.__markdownLab = {
      lines: { check: checkLines, show: showLines, notes: LINE_NOTES },
      /** How far a run has got, and the square it is on (for the runners). */
      get progress() { return `${done} of ${total}, at ${current}`; },
      run,
      get results() { return Object.values(results); },
      /** Old notes, pastes and copies (legacyRun.js), for the runner. */
      legacy: fixtures => runLegacy(fixtures, stage),
      /**
       * A stored note as the real editor reads it (today's nested form), for
       * scripts/lineCorpus.mjs, which round-trips it into lines.
       */
      async parse(content) {
        const m = await mountEditor(stage, content);
        try { return m.editor.getJSON(); } finally { m.destroy(); }
      },
      /**
       * One square typed with real key presses by the headless runner: the
       * editor is set up and focused, `ready` is set, the runner types, then
       * calls `typed()`, and this resolves with the result.
       */
      async runWithKeys(placeId, markerId) {
        measures = measures || await measureIndents(stage);
        const type = () => new Promise(resolve => { window.__markdownLab.typed = resolve; window.__markdownLab.ready = true; });
        const lineSquare = placeId.startsWith(LINE) && lineAll.find(s => LINE + s.place.id === placeId && s.marker.id === markerId);
        const square = all.find(s => s.place.id === placeId && s.marker.id === markerId);
        const r = lineSquare
          ? await runLineSquare(lineSquare, { target: stage, type })
          : await runSquare(square, { target: stage, measures, type });
        window.__markdownLab.ready = false;
        return { place: placeId, marker: markerId, pass: r.pass, broken: r.broken };
      }
    };
  });

  const selectAll = node => { node.focus(); node.select(); };

  const summary = r => r.broken.map(b => `${RULES[b.rule]}: ${b.found}`).join('\n');

  /**
   * Every red square with its reason, as text to paste -- asked 2026-11-27:
   * tests are done in the app, Arial Staging, so what the app finds has to
   * be easy to hand over. Copied, or shown selected if copying is refused.
   */
  let report = '';
  let reportCopied = false;
  async function copyReds() {
    const reds = Object.values(results).filter(r => !r.pass);
    report = [
      `Markdown lab: ${greens} of ${total} green · ${navigator.userAgent}`,
      measures ? `indents: ${Object.entries(measures.indents).map(([k, v]) => `${k} ${v}px`).join(' · ')}` : '',
      ...reds.map(r => `${r.place} · ${r.marker}\n  ${summary(r).split('\n').join('\n  ')}`)
    ].filter(Boolean).join('\n');
    try {
      await navigator.clipboard.writeText(report);
      reportCopied = true;
    } catch {
      reportCopied = false;
    }
  }
</script>

<main class="lab">
  <header>
    <h1>Markdown lab</h1>
    <p>Every marker typed into every place in the real editor. Green holds; red breaks — pick one to see why and replay it.</p>
    <div class="bar">
      <!-- Back to the app without restarting it (Sora, 2026-11-28): the lab
           is the same page with ?lab=markdown, so the app is that page without it. -->
      <button on:click={() => { location.href = location.pathname; }} disabled={running}>‹ Back to Austavia</button>
      <button on:click={run} disabled={running}>{running ? `Running ${done} / ${total}` : 'Run all'}</button>
      {#if done && !running}<span>{greens} of {total} green</span>{/if}
      {#if done && !running && greens < total}
        <button on:click={copyReds}>{reportCopied ? 'Copied — paste it in a message' : 'Copy the red squares'}</button>
      {/if}
      {#if measures}
        <span class="indents">indents: {Object.entries(measures.indents).map(([k, v]) => `${k} ${v}px`).join(' · ')}</span>
      {/if}
    </div>
  </header>

  {#if report && !reportCopied}
    <textarea class="report" readonly rows="8" use:selectAll>{report}</textarea>
  {/if}

  <div class="grid-wrap">
    <table class="grid">
      <thead>
        <tr>
          <th></th>
          {#each MARKERS as m}<th title={m.kind}><code>{m.typed}</code></th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each PLACES as p}
          <tr>
            <th class="place">{p.label}</th>
            {#each MARKERS as m}
              {@const r = results[key(p.id, m.id)]}
              <td>
                <button
                  class="sq"
                  class:green={r?.pass}
                  class:red={r && !r.pass}
                  class:refused={all.find(s => s.place.id === p.id && s.marker.id === m.id).expected.outcome === 'refused'}
                  class:picked={selected && selected.place === p.id && selected.marker === m.id}
                  title={r ? (r.pass ? 'holds' : summary(r)) : ''}
                  on:click={() => (selected = r || { place: p.id, marker: m.id, broken: [], pass: null })}
                  aria-label={`${p.label}, ${m.typed}`}
                ></button>
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
    <h2>The line editor</h2>
    <table class="grid">
      <thead>
        <tr>
          <th></th>
          {#each MARKERS as m}<th title={m.kind}><code>{m.typed}</code></th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each LINE_PLACES as p}
          <tr>
            <th class="place">{p.label}</th>
            {#each MARKERS as m}
              {@const r = results[key(LINE + p.id, m.id)]}
              <td>
                <button
                  class="sq"
                  class:green={r?.pass}
                  class:red={r && !r.pass}
                  class:refused={lineAll.find(s => s.place.id === p.id && s.marker.id === m.id).expected.outcome === 'refused'}
                  class:picked={selected && selected.place === LINE + p.id && selected.marker === m.id}
                  title={r ? (r.pass ? 'holds' : summary(r)) : ''}
                  on:click={() => (selected = r || { place: LINE + p.id, marker: m.id, broken: [], pass: null })}
                  aria-label={`line editor: ${p.label}, ${m.typed}`}
                ></button>
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="key"><span class="sq green"></span> holds <span class="sq red"></span> breaks <span class="sq refused"></span> should stay plain text</p>
  </div>

  {#if selected}
    <section class="detail">
      <h2>{selected.place.startsWith(LINE) ? `line editor: ${LINE_PLACES.find(p => LINE + p.id === selected.place).label}` : PLACES.find(p => p.id === selected.place).label} · <code>{MARKERS.find(m => m.id === selected.marker).typed}</code></h2>
      {#if selected.pass === true}<p>Holds.</p>{/if}
      {#each selected.broken as b}<p><strong>{RULES[b.rule]}</strong> — {b.found}</p>{/each}
      <button on:click={() => replay(selected)}>Replay slowly</button>
      <div class="replay" bind:this={replayStage}></div>
    </section>
  {/if}

  <section class="lines">
    <h2>Lines</h2>
    <p>The line editor: every line has its own settings, and its mark is drawn at the line's size.</p>
    <div class="bar">
      <select bind:value={linesNote} on:change={() => showLines()}>
        {#each LINE_NOTES as name}<option value={name}>{name}</option>{/each}
      </select>
      <button on:click={checkLines}>Check the lines</button>
    </div>
    {#if linesReport}<pre class="report">{linesReport}</pre>{/if}
    <div class="lines-stage" bind:this={linesStage}></div>
  </section>

  <div class="stage" bind:this={stage} aria-hidden="true"></div>
</main>

<style>
  .lab {
    min-height: 100vh;
    padding: 16px;
    background: var(--app-bg);
    color: var(--app-text);
    box-sizing: border-box;
    overflow: auto;
    /* The lab runs outside the app, so no theme has set the app's colours
       (App.svelte sets them on .app). A dark pair, and the tints derived from
       it exactly as App.svelte derives them. */
    --app-bg: #111317;
    --app-text: #e8e8ea;
    --app-surface: color-mix(in srgb, var(--app-text) 8%, transparent);
    --app-border: color-mix(in srgb, var(--app-text) 22%, transparent);
    /* Holds and breaks are the one meaning a theme has no colour for, so
       they are named here once (staging-only page). */
    --lab-holds: #3fb950;
    --lab-breaks: #f85149;
  }
  header p { opacity: 0.8; margin: 4px 0 10px; }
  .bar { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
  .indents { opacity: 0.7; font-size: 0.85em; }
  .grid-wrap { overflow-x: auto; margin-top: 12px; }
  .report {
    width: 100%;
    max-width: 900px;
    margin-top: 10px;
    font: 0.8em ui-monospace, monospace;
    background: var(--app-surface);
    color: var(--app-text);
    border: 1px solid var(--app-border);
    border-radius: 6px;
  }
  .grid { border-collapse: collapse; }
  .grid th { font-weight: 500; font-size: 0.8em; padding: 2px 4px; white-space: nowrap; }
  .grid th.place { text-align: right; }
  .grid td { padding: 1px; text-align: center; }
  .sq {
    all: unset;
    display: inline-block;
    width: 22px;
    height: 22px;
    border-radius: 4px;
    cursor: pointer;
    background: color-mix(in srgb, var(--app-text) 12%, transparent);
    border: 1px solid var(--app-border);
    box-sizing: border-box;
  }
  .sq.green { background: color-mix(in srgb, var(--lab-holds) 70%, var(--app-bg)); }
  .sq.red { background: color-mix(in srgb, var(--lab-breaks) 75%, var(--app-bg)); }
  .sq.refused:not(.green):not(.red) { background: repeating-linear-gradient(45deg, transparent 0 3px, color-mix(in srgb, var(--app-text) 20%, transparent) 3px 6px); }
  .sq.picked { outline: 2px solid var(--app-text); }
  .key { font-size: 0.8em; opacity: 0.8; display: flex; gap: 6px; align-items: center; }
  .key .sq { width: 12px; height: 12px; cursor: default; }
  .detail {
    margin-top: 16px;
    padding: 12px;
    border: 1px solid var(--app-border);
    border-radius: 8px;
    background: var(--app-surface);
    max-width: 720px;
  }
  .replay { margin-top: 10px; width: 420px; max-width: 100%; }
  .lines { margin-top: 20px; max-width: 720px; }
  .lines-stage { margin-top: 10px; padding: 10px; border: 1px solid var(--app-border); border-radius: 8px; }
  .stage { position: fixed; left: 16px; bottom: 16px; width: 420px; opacity: 0.01; pointer-events: none; }
</style>
