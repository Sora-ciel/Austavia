#!/usr/bin/env python3
"""The markdown lab in WebKitGTK -- the engine of the Linux app.

    npm run lab:markdown:webkit [-- http://localhost:5173]

Opens ?lab=markdown in a WebKitGTK window (via PyGObject, WebKit2 4.1) against
a running dev server, runs every square and prints the red ones; exits 1 if
any. Then the line editor's checks (marks at their line's size, a
1000-line note's time). Added 2026-11-27: the lab was green in Chromium while Sora's Linux app
showed a lot of red -- 187 squares crashed with "Applying a mismatched
transaction", because TipTap focuses at once in WebKit and a frame later in
Chromium. A lab that runs in one engine only tests that one.

Uses a throwaway data folder: WebKitGTK's private mode cannot store pictures
in IndexedDB. A window shows for the length of the run.
"""
import json, sys, tempfile, shutil
import gi
gi.require_version('WebKit2', '4.1')
gi.require_version('Gtk', '3.0')
from gi.repository import WebKit2, Gtk, GLib

base = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:5173'
RUN = """
for (let i = 0; i < 120 && !window.__markdownLab; i++) await new Promise(r => setTimeout(r, 500));
if (!window.__markdownLab) return { error: 'the lab did not open' };
const list = await window.__markdownLab.run();
const lines = window.__markdownLab.lines ? await window.__markdownLab.lines.check() : null;
return { list, lines };
"""
data = tempfile.mkdtemp(prefix='markdown-lab-webkit-')
manager = WebKit2.WebsiteDataManager(base_data_directory=data + '/data', base_cache_directory=data + '/cache')
view = WebKit2.WebView.new_with_context(WebKit2.WebContext.new_with_website_data_manager(manager))
window = Gtk.Window(title='Markdown lab (WebKitGTK)')
window.set_default_size(1280, 800)
window.add(view)
window.show_all()
result = {'code': 1}

def finished(obj, res):
    try:
        out = json.loads(view.call_async_javascript_function_finish(res).to_json(0))
    except Exception as e:
        out = {'error': str(e)}
    if 'error' in out:
        print('lab:', out['error'])
    else:
        rules = {0: 'lab', 1: 'marker stayed', 2: 'wrong shape', 3: 'moved', 4: 'undo', 5: 'save', 6: 'caret', 7: 'refused changed', 8: 'mark size', 9: 'numbers'}
        reds = [r for r in out['list'] if not r['pass']]
        print(f"WebKitGTK {WebKit2.get_major_version()}.{WebKit2.get_minor_version()}: {len(out['list']) - len(reds)} of {len(out['list'])} green")
        for r in reds:
            for b in r['broken']:
                print(f"  {r['place']} · {r['marker']} · rule {b['rule']} ({rules.get(b['rule'], '?')}): {b['found'][:300]}")
        lines = out.get('lines')
        broken = []
        if lines:
            sizes, time = lines['sizes'], lines['time']
            broken = sizes['broken']
            print(f"lines: {sizes['marks'] - len(broken)} of {sizes['marks']} marks at their line's size")
            for b in broken:
                print(f"  {b}")
            print(f"  {time['lines']} lines: converted in {time['convert']} ms, opened in {time['open']} ms, drawn in {time['firstFrame']} ms")
            problems = [f"{check}: {p}" for check, found in lines.get('editor', {}).items() for p in found]
            print(f"  in the editor: {len(problems)} problems" if problems else '  in the editor: opening, saving, declining, pasting and undo hold')
            for p in problems:
                print(f"    {p}")
            broken = broken + problems
        result['code'] = 1 if reds or broken else 0
    Gtk.main_quit()

def run():
    view.call_async_javascript_function(RUN, -1, None, None, None, None, finished)
    return False

def loaded(v, event):
    if event == WebKit2.LoadEvent.FINISHED:
        GLib.timeout_add(3000, run)

def progress():
    def shown(obj, res):
        try:
            print('  ...', json.loads(view.evaluate_javascript_finish(res).to_json(0)), flush=True)
        except Exception:
            pass
    view.evaluate_javascript('window.__markdownLab ? window.__markdownLab.progress : "opening"', -1, None, None, None, shown)
    return True

def give_up():
    print('lab: timed out')
    Gtk.main_quit()
    return False

view.connect('load-changed', loaded)
GLib.timeout_add(30000, progress)
GLib.timeout_add(1500000, give_up)  # two tables now (today's editor and lines)
view.load_uri(f'{base}/?lab=markdown')
Gtk.main()
# Closed before the folder goes: tearing WebKit down at exit with a page
# still open crashed the process after the results were out.
window.destroy()
while Gtk.events_pending():
    Gtk.main_iteration()
shutil.rmtree(data, ignore_errors=True)
sys.exit(result['code'])
