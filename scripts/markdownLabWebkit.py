#!/usr/bin/env python3
"""The markdown lab in WebKitGTK -- the engine of the Linux app.

    npm run lab:markdown:webkit [-- http://localhost:5173]

Opens ?lab=markdown in a WebKitGTK window (via PyGObject, WebKit2 4.1) against
a running dev server, runs every square and prints the red ones; exits 1 if
any. Added 2026-11-27: the lab was green in Chromium while Sora's Linux app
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
return { list };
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
        rules = {0: 'lab', 1: 'marker stayed', 2: 'wrong shape', 3: 'moved', 4: 'undo', 5: 'save', 6: 'caret', 7: 'refused changed'}
        reds = [r for r in out['list'] if not r['pass']]
        print(f"WebKitGTK {WebKit2.get_major_version()}.{WebKit2.get_minor_version()}: {len(out['list']) - len(reds)} of {len(out['list'])} green")
        for r in reds:
            for b in r['broken']:
                print(f"  {r['place']} · {r['marker']} · rule {b['rule']} ({rules.get(b['rule'], '?')}): {b['found'][:300]}")
        result['code'] = 1 if reds else 0
    Gtk.main_quit()

def run():
    view.call_async_javascript_function(RUN, -1, None, None, None, None, finished)
    return False

def loaded(v, event):
    if event == WebKit2.LoadEvent.FINISHED:
        GLib.timeout_add(3000, run)

def give_up():
    print('lab: timed out')
    Gtk.main_quit()
    return False

view.connect('load-changed', loaded)
GLib.timeout_add(600000, give_up)
view.load_uri(f'{base}/?lab=markdown')
Gtk.main()
shutil.rmtree(data, ignore_errors=True)
sys.exit(result['code'])
