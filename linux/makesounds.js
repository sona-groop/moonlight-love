// SPDX-License-Identifier: AGPL-3.0-or-later
// Moonlight Love: makes every sound as an uncompressed 24-bit, 48,000 Hz stereo WAV file, in the
// background, so the game never has to wait. Usage: gjs makesounds.js <sound folder> <www folder>
// It reads lines: MAKE <name>  (now, please)   KEEP <name>  (it is still used). It ends when its input ends.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
const { GLib, Gio } = imports.gi;
let GioUnix = Gio; try { imports.gi.versions.GioUnix = "2.0"; GioUnix = imports.gi.GioUnix; } catch (e) { /* older GLib: it is in Gio */ }
const [dir, www] = ARGV, loop = GLib.MainLoop.new(null, false);
const text = f => new TextDecoder().decode(GLib.file_get_contents(GLib.build_filenamev([www, f]))[1]);
const has = n => GLib.file_test(path(n), GLib.FileTest.EXISTS), path = n => GLib.build_filenamev([dir, n + ".wav"]);
GLib.mkdir_with_parents(dir, 0o755);
// The sounds of older versions are of no use any more. Only the game's own sound folders, next to this one, are taken away.
try {
  const here = Gio.File.new_for_path(dir), kids = f => { const l = [], en = f.enumerate_children("standard::name", Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null); let i; while ((i = en.next_file(null))) l.push(i.get_name()); en.close(null); return l; };
  for (const n of kids(here.get_parent())) if (/^sounds-\d+\.\d+\.\d+$/.test(n) && n !== here.get_basename()) { const old = here.get_parent().get_child(n); for (const w of kids(old)) if (/\.wav(\.part)?$/.test(w)) old.get_child(w).delete(null); old.delete(null); }
} catch (e) { printerr("old sounds: " + e); }
const urgent = [], idle = []; let S = null, working = false, open = true;
function load() {
  S = (0, eval)(["sounds.js"].map(text).join("\n;\n") + "\n;MVS");
  // The ones heard first come first.
  for (const n of ["click", "theme", "good", "page", "bad", "harp", "ember", "amb_garden", "hearts", "kiss", "amb_tavern", "amb_home", "tick"].concat(S.SOUND_NAMES)) if (idle.indexOf(n) < 0) idle.push(n);
}
function make(n) { if (has(n)) return; try { GLib.file_set_contents(path(n) + ".part", S.wavBytes(S.make(n))); GLib.rename(path(n) + ".part", path(n)); } catch (e) { printerr("sound " + n + ": " + e); } }
function work() {
  if (working) return; working = true;
  GLib.idle_add(GLib.PRIORITY_LOW, () => {
    if (!open) { loop.quit(); return false; } if (!S) { load(); return true; }
    const n = urgent.length ? urgent.shift() : idle.shift(); if (n) { make(n); return true; }
    working = false; return false;
  });
}
const input = new Gio.DataInputStream({ base_stream: new (GioUnix.InputStream || Gio.UnixInputStream)({ fd: 0, close_fd: false }) });
function listen() { input.read_line_async(GLib.PRIORITY_DEFAULT, null, (s, r) => { let line = null; try { [line] = s.read_line_finish_utf8(r); } catch (e) { line = null; } if (line === null) { open = false; loop.quit(); return; }
  const m = /^(MAKE|KEEP) ([\w~.-]+)$/.exec(line); if (m) { if (!has(m[2]) && urgent.indexOf(m[2]) < 0) { urgent.push(m[2]); work(); } } listen(); }); }
listen(); work(); loop.run();
