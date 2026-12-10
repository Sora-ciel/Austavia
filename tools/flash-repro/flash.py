import sys, gi, time, json, tempfile
gi.require_version('Gtk', '3.0'); gi.require_version('WebKit2', '4.1'); gi.require_version('Gdk','3.0')
from gi.repository import Gtk, WebKit2, GLib, Gdk
import numpy as np
probe = open(sys.argv[1]).read()
d = tempfile.mkdtemp()
dm = WebKit2.WebsiteDataManager(base_data_directory=d+'/data', base_cache_directory=d+'/cache')
ctx = WebKit2.WebContext.new_with_website_data_manager(dm)
wv = WebKit2.WebView.new_with_context(ctx)
wv.get_settings().set_enable_write_console_messages_to_stdout(True)
win = Gtk.Window(); win.set_default_size(1280, 800); win.move(0,0); win.add(wv); win.show_all()
frames = []
capturing = [False]
def loaded(v, ev):
    if ev == WebKit2.LoadEvent.FINISHED:
        GLib.timeout_add(6000, lambda: (wv.evaluate_javascript(probe, -1, None, None, None, None, None), False)[1])
wv.connect('load-changed', loaded)
def grab():
    if not capturing[0]: return False
    root = Gdk.get_default_root_window()
    pb = Gdk.pixbuf_get_from_window(root, 0, 0, 1280, 800)
    a = np.frombuffer(pb.get_pixels(), dtype=np.uint8).reshape(pb.get_height(), pb.get_rowstride())[:, :pb.get_width()*pb.get_n_channels()].reshape(pb.get_height(), pb.get_width(), pb.get_n_channels())[:, :, :3].astype(int)
    sat = (a.max(2) - a.min(2)) > 90
    frames.append((time.time(), float(sat.mean())))
    return True
def title(v, p):
    t = wv.get_title() or ''
    if t == 'SCROLL':
        capturing[0] = True; GLib.timeout_add(16, grab)
    if t.startswith('R:'):
        capturing[0] = False
        f = [x[1] for x in frames]
        drops = sum(1 for i in range(1, len(f)-1) if f[i] < 0.6*min(f[i-1], f[i+1]))
        print('RESULT', t[2:], flush=True)
        print('FRAMES', len(f), 'median', round(float(np.median(f)),3) if f else None, 'min', round(min(f),3) if f else None, 'dips', drops, flush=True)
        open(sys.argv[2], 'w').write(json.dumps(f))
        Gtk.main_quit()
wv.connect('notify::title', title)
GLib.timeout_add_seconds(200, lambda: (print('TIMEOUT', flush=True), Gtk.main_quit()))
wv.load_uri('http://localhost:5173/')
Gtk.main()
