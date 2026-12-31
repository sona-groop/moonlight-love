// SPDX-License-Identifier: AGPL-3.0-or-later
// Moonlight Love for Linux: GTK 3, run with GJS. Copyright (C) 2026 Carol and Josh (jhdrummer3).
// A romantic fantasy for two, for adults, played by ear. The game, the
// sounds and the pictures are shared with Windows and Android (in ../www); this file draws the
// pages the game describes, plays the sounds, and speaks with the Piper AI voices.
imports.gi.versions.Gtk = "3.0";
imports.gi.versions.Gdk = "3.0";
imports.gi.versions.Atk = "1.0";
imports.gi.versions.Soup = "3.0";
const { Gtk, Gdk, GLib, Gio, Atk, Soup } = imports.gi;
const Cairo = imports.cairo;
const System = imports.system;
let Gst = null;
try { imports.gi.versions.Gst = "1.0"; Gst = imports.gi.Gst; Gst.init(null); } catch (e) { Gst = null; }

const APP_ID = "org.sona.MoonlightLove";
const HERE = GLib.path_get_dirname(System.programPath || System.programInvocationName);
const WWW = GLib.getenv("BP_WWW") || GLib.build_filenamev([HERE, "..", "www"]);
const SILENT = !!GLib.getenv("BP_SILENT");            // tests: no speech, no sound
const TEST_AUDIO = !!GLib.getenv("BP_TEST_AUDIO");    // tests: real voices, but every sound goes to a silent output
function readText(path) { const [, bytes] = GLib.file_get_contents(path); return new TextDecoder().decode(bytes); }
const { MVD, MVS, MV, MVDR } = (0, eval)(["tale.js", "life.js", "sounds.js", "arcade.js", "game.js", "draw.js"].map(f => readText(GLib.build_filenamev([WWW, f]))).join("\n;\n") + "\n;({ MVD, MVS, MV, MVDR })");
const NAME = MV.NAME;

// ---- Files -------------------------------------------------------------------------------------------
// The game was called Moonlight Vows before 1.1.0, and Adult Love before 2.0.0. Love stories, voices and sounds stay in the moonlight-vows folders.
const CONFIG_DIR = GLib.build_filenamev([GLib.get_user_config_dir(), "moonlight-vows"]);
const SAVE = GLib.build_filenamev([CONFIG_DIR, "save.json"]);
const DATA_DIR = GLib.build_filenamev([GLib.get_user_data_dir(), "moonlight-vows"]);
const VOICE_DIR = GLib.build_filenamev([DATA_DIR, "voices"]);
const CACHE_DIR = GLib.build_filenamev([GLib.get_user_cache_dir(), "moonlight-vows"]);
const SOUND_DIR = GLib.build_filenamev([CACHE_DIR, "sounds-" + MV.VERSION]);
const LINES_DIR = GLib.build_filenamev([CACHE_DIR, "lines"]);
function loadSave() { try { return JSON.parse(readText(SAVE)); } catch (e) { return null; } }
function writeSave(v) { try { GLib.mkdir_with_parents(CONFIG_DIR, 0o700); GLib.file_set_contents(SAVE + ".new", JSON.stringify(v)); GLib.rename(SAVE + ".new", SAVE); return true; } catch (e) { log("not saved: " + e); return false; } }
function screenReaderRunning() { try { const [, out] = GLib.spawn_command_line_sync("pgrep -f -i -c /linda-|orca"); return parseInt(new TextDecoder().decode(out), 10) > 0; } catch (e) { return false; } }

// ---- The app voice (help and menus), and the people when Piper is not there -------------------------
class Speaker {
  constructor() {
    this.pipe = null; this.proc = null; this.waiting = {}; this.next = 1;
    if (SILENT || TEST_AUDIO) return;
    try {
      this.proc = Gio.Subprocess.new(["python3", GLib.build_filenamev([HERE, "speak_helper.py"])], Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_PIPE);
      this.pipe = this.proc.get_stdin_pipe(); this.out = new Gio.DataInputStream({ base_stream: this.proc.get_stdout_pipe() }); this.listen();
    } catch (e) { this.proc = null; }
  }
  listen() {
    this.out.read_line_async(GLib.PRIORITY_DEFAULT, null, (s, r) => {
      let line = null; try { [line] = s.read_line_finish_utf8(r); } catch (e) { line = null; }
      if (line === null) { for (const k in this.waiting) this.waiting[k](); this.waiting = {}; return; }
      const m = /^DONE (\d+)$/.exec(line); if (m && this.waiting[m[1]]) { const f = this.waiting[m[1]]; delete this.waiting[m[1]]; f(); }
      this.listen();
    });
  }
  send(line) { if (!this.pipe) return; try { this.pipe.write_all(new TextEncoder().encode(line + "\n"), null); } catch (e) { this.pipe = null; } }
  say(text, urgent, rate) { if (GLib.getenv("BP_SAY")) print("SAY " + text); this.send("SAY " + Math.round(175 * (rate || 1)) + " " + (urgent ? 1 : 0) + " " + String(text).replace(/\s+/g, " ")); }
  // The screen reader says it (on Sona, Linda takes it from the agent speech socket). The helper falls back to the computer voice.
  reader(text, rate) {
    return new Promise(res => {
      if (!this.pipe) { GLib.timeout_add(GLib.PRIORITY_DEFAULT, SILENT ? 10 : 400, () => { res(); return false; }); return; }
      const id = String(this.next++); this.waiting[id] = res;
      this.send("READER " + id + " " + Math.round(175 * (rate || 1)) + " " + String(text).replace(/\s+/g, " "));
    });
  }
  read(text, rate, pitch) {
    return new Promise(res => {
      if (!this.pipe) { GLib.timeout_add(GLib.PRIORITY_DEFAULT, SILENT ? 10 : 400, () => { res(); return false; }); return; }
      const id = String(this.next++); this.waiting[id] = res;
      this.send("READP " + id + " " + Math.round(175 * (rate || 1)) + " " + Math.round(pitch || 0) + " " + String(text).replace(/\s+/g, " "));
    });
  }
  stop() { this.send("STOP"); }
  close() { this.stop(); if (this.proc) this.proc.force_exit(); }
}

// ---- Sounds: uncompressed WAV files, played with GStreamer ----------------------------------------------------
class Sounds {
  constructor(win) {
    this.win = win; this.playing = new Set(); this.loops = {};
    this.ok = Gst !== null && Gst.ElementFactory.find("playbin") !== null && !SILENT;
    this.track = null; this.asked = new Set(); this.maker = null;
    if (this.ok) { try { this.maker = Gio.Subprocess.new(["gjs", GLib.build_filenamev([HERE, "makesounds.js"]), SOUND_DIR, WWW], Gio.SubprocessFlags.STDIN_PIPE); this.pipe = this.maker.get_stdin_pipe(); } catch (e) { this.maker = null; } }
  }
  path(name) { return GLib.build_filenamev([SOUND_DIR, name + ".wav"]); }
  has(name) { return GLib.file_test(this.path(name), GLib.FileTest.EXISTS); }
  // Another program (makesounds.js) makes the sounds, so the window never stops. This asks for one that is missing.
  tell(word, name) { if (this.pipe) try { this.pipe.write_all(new TextEncoder().encode(word + " " + name + "\n"), null); } catch (e) { this.pipe = null; } }
  ensure(name) { if (this.has(name)) { this.asked.delete(name); return true; } if (!this.asked.has(name)) { this.asked.add(name); this.tell("MAKE", name); } return false; }
  prep(names) { for (const n of names) if (!this.ensure(n)) continue; else this.tell("KEEP", n); }
  ready(names) { if (!this.ok || !this.maker) return true; for (const n of names) if (!this.has(n)) { this.ensure(n); return false; } return true; }
  // Calls back when the sound is there: at once, or after at most MS milliseconds.
  when(name, ms, yes, no) {
    if (this.ensure(name)) { yes(); return; } let t = 0;
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 30, () => { if (this.ensure(name)) { yes(); return false; } t += 30; if (t < ms && this.maker) return true; if (no) no(); return false; });
  }
  bin(path, vol) {
    const pb = Gst.ElementFactory.make("playbin", null); if (!pb) return null;
    if (path) pb.set_property("uri", GLib.filename_to_uri(path, null)); pb.set_property("volume", Math.max(0, Math.min(1.5, vol)));
    if (TEST_AUDIO) { const sink = Gst.ElementFactory.make("fakesink", null); sink.set_property("sync", true); pb.set_property("audio-sink", sink); }
    return pb;
  }
  // Players are kept and used again. A new GStreamer player for every sound opens files that are
  // only closed when JavaScript gets round to freeing it, and a long game ran out of them.
  player() {
    const idle = this.idle || (this.idle = []);
    if (idle.length) return idle.pop();
    const pb = this.bin(null, 1); if (!pb) return null;
    const pano = Gst.ElementFactory.make("audiopanorama", null); if (pano) pb.set_property("audio-filter", pano);
    const ent = { pb, pano, done: null, loop: false };
    const bus = pb.get_bus(); bus.add_signal_watch();
    bus.connect("message", (_b, msg) => {
      if (msg.type !== Gst.MessageType.EOS && msg.type !== Gst.MessageType.ERROR) return;
      if (ent.loop && msg.type === Gst.MessageType.EOS) { pb.seek_simple(Gst.Format.TIME, Gst.SeekFlags.FLUSH, 0); return; }
      this.halt(pb);
    });
    pb._ent = ent; return ent;
  }
  // Stops a sound, says it is done, and puts its player back.
  halt(pb) {
    if (!pb || !pb._ent || !this.playing.has(pb)) return;
    const ent = pb._ent, done = ent.done; ent.done = null;
    pb.set_state(Gst.State.NULL); this.playing.delete(pb);
    if (this.idle.length < 24) this.idle.push(ent);
    if (done) done();
  }
  start(path, vol, done, pan, loop) {
    // At most 20 sounds at once: the oldest stops for a new one, so there are never more players than that.
    if (this.playing.size >= 20) this.halt(this.playing.values().next().value);
    const ent = this.player(); if (!ent) { if (done) done(); return null; }
    const pb = ent.pb; ent.done = done || null; ent.loop = !!loop;
    pb.set_property("uri", GLib.filename_to_uri(path, null)); pb.set_property("volume", Math.max(0, Math.min(1.5, vol)));
    if (ent.pano) ent.pano.set_property("panorama", Math.max(-1, Math.min(1, pan || 0)));
    this.playing.add(pb); pb.set_state(Gst.State.PLAYING);
    return pb;
  }
  play(name, vol, pan, force) {
    const S = this.win.S; if (!this.ok || (!S.sounds && !force) || this.playing.size > 16) return;
    this.when(name, /^(step|click|tick)/.test(name) ? 250 : 1500, () => this.start(this.path(name), (vol === undefined ? 1 : vol) * S.volume / 100, null, pan));
  }
  // The music of the first page. It begins as soon as it is made, if it is still wanted then.
  playTrack(name) { this.stopTrack(); this.tune = name; if (!this.ok || !this.win.S.sounds) return; this.when(name, 20000, () => { if (this.tune === name && !this.track) this.beginTrack(name); }); }
  beginTrack(name) { const pb = this.start(this.path(name), 0.8 * this.win.S.volume / 100, () => { if (this.track === pb) this.track = null; }); this.track = pb; }
  stopTrack() { this.tune = null; if (this.track) { const t = this.track; this.track = null; this.halt(t); } }
  // The sounds that go on and on: the place you are in ("amb").
  // They play as GStreamer segments, so one round goes into the next without a gap.
  loop(ch, name, level) {
    if (!this.ok) return;
    const S = this.win.S, on = name && (ch === "amb" ? S.ambience : S.sounds), vol = on ? level * (ch === "amb" ? S.ambVolume / 40 : S.volume / 85) : 0, cur = this.loops[ch];
    if (cur && cur.name === name && vol > 0) { cur.pb.set_property("volume", vol); return; }
    this.want = this.want || {}; this.want[ch] = name; if (cur) this.stopLoop(ch); if (vol <= 0) return;
    if (!this.ensure(name)) { this.when(name, 20000, () => { if (this.want[ch] === name && !this.loops[ch] && this.win.view) this.loop(ch, name, level); }); return; }
    const pb = this.bin(this.path(name), vol); if (!pb) return;
    const bus = pb.get_bus(), end = MVS.LOOP_SECONDS[name] * Gst.SECOND, l = { name, pb, bus, begun: false }; bus.add_signal_watch(); this.loops[ch] = l;
    const seek = flags => pb.seek(1.0, Gst.Format.TIME, flags, Gst.SeekType.SET, 0, Gst.SeekType.SET, end);
    bus.connect("message", (_b, msg) => {
      if (this.loops[ch] !== l) return;
      if (msg.type === Gst.MessageType.ASYNC_DONE && !l.begun) { l.begun = true; seek(Gst.SeekFlags.FLUSH | Gst.SeekFlags.SEGMENT); pb.set_state(Gst.State.PLAYING); }
      else if (msg.type === Gst.MessageType.SEGMENT_DONE) { l.rounds = (l.rounds || 0) + 1; seek(Gst.SeekFlags.SEGMENT); }
      else if (msg.type === Gst.MessageType.EOS) seek(Gst.SeekFlags.FLUSH | Gst.SeekFlags.SEGMENT);
      else if (msg.type === Gst.MessageType.ERROR) this.stopLoop(ch);
    });
    pb.set_state(Gst.State.PAUSED);
  }
  stopLoop(ch) { const l = this.loops[ch]; if (!l) return; delete this.loops[ch]; l.pb.set_state(Gst.State.NULL); l.bus.remove_signal_watch(); }
  stopAll() { for (const pb of [...this.playing]) this.halt(pb); for (const ch of Object.keys(this.loops)) this.stopLoop(ch); this.track = null; this.want = {}; if (this.maker) { this.maker.force_exit(); this.maker = null; } }
}

// ---- The people's voices: Piper AI voices ------------------------------------------------
const session = new Soup.Session({ timeout: 60, user_agent: "MoonlightLove/" + MV.VERSION });
function download(url, path) {
  return new Promise((resolve, reject) => {
    const msg = Soup.Message.new("GET", url); if (!msg) { reject(new Error("bad address")); return; }
    session.send_async(msg, GLib.PRIORITY_DEFAULT, null, (s, r) => {
      let input; try { input = s.send_finish(r); } catch (e) { reject(e); return; }
      if (msg.get_status() !== 200) { reject(new Error("HTTP " + msg.get_status())); return; }
      const file = Gio.File.new_for_path(path + ".part"); let out;
      try { out = file.replace(null, false, Gio.FileCreateFlags.REPLACE_DESTINATION, null); } catch (e) { reject(e); return; }
      const step = () => input.read_bytes_async(262144, GLib.PRIORITY_DEFAULT, null, (i, rr) => {
        let b; try { b = i.read_bytes_finish(rr); } catch (e) { reject(e); return; }
        if (b.get_size() === 0) { try { out.close(null); input.close(null); file.move(Gio.File.new_for_path(path), Gio.FileCopyFlags.OVERWRITE, null, null); resolve(path); } catch (e) { reject(e); } return; }
        try { out.write_bytes(b, null); } catch (e) { reject(e); return; }
        step();
      });
      step();
    });
  });
}
function isPiper(path) { try { const [ok, out, err] = GLib.spawn_sync(null, [path, "--help"], null, GLib.SpawnFlags.SEARCH_PATH, null); const t = new TextDecoder().decode(out) + new TextDecoder().decode(err); return ok && /--model/.test(t) && /output[-_]file/.test(t); } catch (e) { return false; } }
function findPiper() {
  const env = GLib.getenv("BP_PIPER"); if (env && GLib.file_test(env, GLib.FileTest.IS_EXECUTABLE)) return env;
  for (const app of ["moonlight-vows", "farming-life", "dr-beat", "night-owl-food-truck", "knock-knock-routes", "military-school", "combat-man", "sibling-torment", "tormentt", "sona-knockout", "sona-ballpark"]) { const own = GLib.build_filenamev([GLib.get_user_data_dir(), app, "piper", "piper"]); if (GLib.file_test(own, GLib.FileTest.IS_EXECUTABLE) && isPiper(own)) return own; }
  const onPath = GLib.find_program_in_path("piper"); if (onPath && isPiper(onPath)) return onPath;
  return null;
}
// Voices another of Carol and Josh's games already downloaded are used from there.
function sharedModel(voice) { for (const app of ["farming-life", "dr-beat", "night-owl-food-truck", "knock-knock-routes", "military-school", "combat-man", "talking-news", "sibling-torment", "tormentt", "sona-knockout", "sona-ballpark"]) { const m = GLib.build_filenamev([GLib.get_user_data_dir(), app, "voices", voice + ".onnx"]); if (GLib.file_test(m, GLib.FileTest.EXISTS) && GLib.file_test(m + ".json", GLib.FileTest.EXISTS)) return m; } return null; }
// The Piper engine of 2023 (the one downloaded for Arch, Debian, Ubuntu and Fedora) refuses voice
// files that list two-letter sounds such as "aɪ", which newer voices do. It gets a copy without them.
function isOldPiper(path) { const dir = GLib.path_get_dirname(path); return ["libpiper_phonemize.so.1", "piper_phonemize.dll"].some(f => GLib.file_test(GLib.build_filenamev([dir, f]), GLib.FileTest.EXISTS)); }
function oldConfig(model) {
  const out = GLib.build_filenamev([VOICE_DIR, GLib.path_get_basename(model) + ".old.json"]);
  if (GLib.file_test(out, GLib.FileTest.EXISTS)) return out;
  const c = JSON.parse(readText(model + ".json")), m = c.phoneme_id_map || {};
  for (const k of Object.keys(m)) if ([...k].length !== 1) delete m[k];
  GLib.mkdir_with_parents(VOICE_DIR, 0o755); GLib.file_set_contents(out + ".part", JSON.stringify(c)); GLib.rename(out + ".part", out);
  return out;
}
function voiceUrl(id) { const m = /^([a-z]{2})_([A-Z]{2})-(.+)-(x_low|low|medium|high)$/.exec(id || ""); return m ? "https://huggingface.co/rhasspy/piper-voices/resolve/main/" + m[1] + "/" + m[1] + "_" + m[2] + "/" + m[3] + "/" + m[4] + "/" + id + ".onnx" : null; }
// The voices that list two-letter sounds learned "aɪ", "eɪ" and "oʊ" as one sound each. The old engine splits them,
// and then "time" sounds like "Tim". So it is asked first how it would say the line (that takes only a moment), and
// then gets these sounds, with a sign of its own for each of the two-letter ones. It gets one sentence at a time,
// each for a file of its own: a long line in one piece would need gigabytes of memory.
function soundConfig(model) {
  const out = GLib.build_filenamev([VOICE_DIR, GLib.path_get_basename(model) + ".sounds.json"]), c = JSON.parse(readText(model + ".json")), m = c.phoneme_id_map || {};
  const two = Object.keys(m).filter(k => [...k].length > 1); if (!two.length) return null;
  if (!GLib.file_test(out, GLib.FileTest.EXISTS)) {
    two.forEach((k, i) => { m[String.fromCharCode(0xE000 + i)] = m[k]; delete m[k]; }); c.phoneme_type = "text";
    GLib.mkdir_with_parents(VOICE_DIR, 0o755); GLib.file_set_contents(out + ".part", JSON.stringify(c)); GLib.rename(out + ".part", out);
  }
  return { file: out, two };
}
function joinWavs(files, out) {
  const parts = files.map(f => GLib.file_get_contents(f)[1]), n = parts.reduce((t, b) => t + b.length - 44, 0), all = new Uint8Array(44 + n), v = new DataView(all.buffer); let at = 44;
  all.set(parts[0].subarray(0, 44)); v.setUint32(4, 36 + n, true); v.setUint32(40, n, true); for (const b of parts) { all.set(b.subarray(44), at); at += b.length - 44; }
  GLib.file_set_contents(out, all);
}
function soundsOf(said, two) { const l = []; String(said || "").replace(/Converting \d+ phoneme\(s\) to ids: ([^\r\n]+)/g, (_, p) => { two.forEach((k, i) => { p = p.split(k).join(String.fromCharCode(0xE000 + i)); }); if (p.trim()) l.push(p.trim()); }); return l; }
async function runOldPiper(args, model, text) {
  const s = soundConfig(model), plain = ["--config", oldConfig(model)]; if (!s) return runPiper(args.concat(plain), text);
  const first = args.slice(), at = first.indexOf("--output_file") + 1, tmp = first[at] + ".first.wav"; first[at] = tmp; first[first.indexOf("--length_scale") + 1] = "0.05";
  const sounds = soundsOf(await runPiper(first.concat(plain, "--debug"), text).finally(() => GLib.unlink(tmp)), s.two); if (!sounds.length) return runPiper(args.concat(plain), text);
  const out = args[at], files = sounds.map((_, i) => out + "." + i + ".wav");
  try { await runPiper(args.concat("--config", s.file, "--json-input"), sounds.map((t, i) => JSON.stringify({ text: t, output_file: files[i] })).join("\n") + "\n"); joinWavs(files, out); } finally { files.forEach(f => GLib.unlink(f)); }
}
// Each Piper takes about 100 megabytes, so at most two run at once and at most four lines wait. The
// newest line goes first; older ones are dropped. Without this, lines skipped quickly piled up until
// the computer ran out of memory and the screen reader lost its speech.
const PIPER_MAX = 2, PIPER_WAIT = 4, piperJobs = [];
let piperRunning = 0;
function runPiper(args, text) { return new Promise((res, rej) => { piperJobs.push({ args, text, res, rej }); piperNext(); while (piperJobs.length > PIPER_WAIT) piperJobs.shift().rej(new Error("the line is not needed any more")); }); }
function piperNext() {
  while (piperRunning < PIPER_MAX && piperJobs.length) {
    const job = piperJobs.pop(); let proc;
    try { proc = Gio.Subprocess.new(job.args, Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_SILENCE | Gio.SubprocessFlags.STDERR_PIPE); } catch (e) { job.rej(e); continue; }
    piperRunning++;
    // One that never finishes is stopped after a minute, so it cannot hold its place forever.
    let timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 60, () => { timer = 0; proc.force_exit(); return false; });
    proc.communicate_utf8_async(job.text, null, (pr, r) => {
      if (timer) GLib.source_remove(timer);
      piperRunning--;
      try { const said = pr.communicate_utf8_finish(r)[2]; if (pr.get_successful()) job.res(said); else job.rej(new Error("piper failed")); } catch (e) { job.rej(e); }
      piperNext();
    });
  }
}
class Booth {
  constructor(win) { this.win = win; this.piper = SILENT ? null : findPiper(); this.old = !!this.piper && isOldPiper(this.piper); this.queue = []; this.playing = false; this.token = 0; this.cur = null; this.getting = {}; this.made = new Map(); this.spoken = 0; }
  role(id) { return MV.ROLES.find(r => r.id === id) || MV.ROLES[0]; }
  usePiper() { return this.voiceKind() === "piper"; }
  model(voice) {
    const m = GLib.build_filenamev([VOICE_DIR, voice + ".onnx"]);
    if (GLib.file_test(m, GLib.FileTest.EXISTS) && GLib.file_test(m + ".json", GLib.FileTest.EXISTS)) return Promise.resolve(m);
    const shared = sharedModel(voice); if (shared) return Promise.resolve(shared);
    if (this.getting[voice]) return this.getting[voice];
    const url = voiceUrl(voice); if (!url) return Promise.reject(new Error("bad voice"));
    GLib.mkdir_with_parents(VOICE_DIR, 0o755);
    this.win.status("Downloading a voice, 60 to 120 megabytes. This happens only once.");
    this.getting[voice] = download(url + ".json", m + ".json").then(() => download(url, m)).then(() => { delete this.getting[voice]; return m; }, e => { delete this.getting[voice]; throw e; });
    return this.getting[voice];
  }
  // Each line is kept as a WAV file, so it is said at once the next time.
  synth(text, who) {
    const voice = this.win.S.voices[who] || this.role(who).voice, rate = this.win.S.voiceRate * this.role(who).rate;
    const key = GLib.compute_checksum_for_string(GLib.ChecksumType.SHA1, voice + "|" + rate + "|" + text + (isOldPiper(this.piper) ? "|2" : ""), -1);
    const out = GLib.build_filenamev([LINES_DIR, key + ".wav"]);
    if (GLib.file_test(out, GLib.FileTest.EXISTS)) return Promise.resolve(out);
    if (this.made.has(key)) return this.made.get(key);
    const p = this.model(voice).then(model => new Promise((res, rej) => {
      GLib.mkdir_with_parents(LINES_DIR, 0o700);
      try {
        const args = [this.piper, "--model", model, "--output_file", out + ".part.wav", "--length_scale", String(Math.round(1000 / rate) / 1000), "--sentence_silence", "0.15"];
        const line = String(text).replace(/\bMs\. /g, "Miz ").replace(/\s+/g, " ") + "\n";
        (isOldPiper(this.piper) ? runOldPiper(args, model, line) : runPiper(args, line)).then(() => {
          GLib.rename(out + ".part.wav", out);
          const keep = GLib.getenv("BP_KEEP_WAV"); if (keep) { try { Gio.File.new_for_path(out).copy(Gio.File.new_for_path(GLib.build_filenamev([keep, (Date.now() % 1e8) + "-" + who + ".wav"])), Gio.FileCopyFlags.OVERWRITE, null, null); } catch (e) { /* tests only */ } }
          res(out);
        }).catch(rej);
      } catch (e) { rej(e); }
    })).finally(() => this.made.delete(key));
    this.made.set(key, p);
    return p;
  }
  // Urgent lines go first and cut off the rest.
  // Lines that will be needed soon are made ahead of time.
  pre(texts, who) { if (this.win.S.voicesOn && this.usePiper()) for (const t of texts) this.synth(t, who).catch(() => {}); }
  // A sound in the line: it waits for the words before it.
  // A soft one only opens the scene: after a second, the story goes on over it.
  after(name, soft) { this.queue.push({ sound: name, soft: soft }); this.pump(); }
  add(text, who, urgent) {
    if (!this.win.S.voicesOn) { this.win.say(text); return; }
    if (urgent) { this.queue = this.queue.filter(q => q.urgent); if (this.cur && this.curItem && !this.curItem.urgent) { const c = this.cur; this.cur = null; this.win.sounds.halt(c); } this.queue.push({ text, who, urgent: true }); }
    else { if (this.queue.length >= 40) { const i = this.queue.findIndex(q => !q.urgent); if (i >= 0) this.queue.splice(i, 1); } this.queue.push({ text, who }); }
    this.pump();
  }
  busy() { return this.playing || this.queue.length > 0; }
  // How long a line may take to say, at most. Nothing ever waits longer than this, so a voice that
  // never says it finished cannot stop the game.
  limit(text, rate) { return Math.round((2 + String(text).split(/\s+/).length * 0.5 / (rate || 1)) * 1000); }
  wait(p, ms) { return new Promise(res => { let fin = false; const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { if (!fin) { fin = true; res("late"); } return false; }); p.then(v => { if (!fin) { fin = true; GLib.source_remove(id); res(v); } }, () => { if (!fin) { fin = true; GLib.source_remove(id); res("failed"); } }); }); }
  // "piper": the AI voices. "reader": your screen reader says the lines. "system": the computer's voice.
  voiceKind() { const k = this.win.S.voiceKind; if (SILENT) return "system"; return k === "reader" ? "reader" : k === "system" || !this.piper ? "system" : "piper"; }
  async pump() {
    if (this.playing) return; this.playing = true; const my = this.token;
    while (this.queue.length && my === this.token) {
      const item = this.queue.shift(); this.curItem = item;
      if (item.sound && item.soft) { const so = this.win.sounds; if (so.ok && this.win.S.sounds) { so.play(item.sound, 0.85); await this.wait(new Promise(() => {}), 1100); if (my !== this.token) return; } continue; }
      if (item.sound) { const so = this.win.sounds; if (so.ok && this.win.S.sounds) await this.wait(new Promise(res => so.when(item.sound, 8000, () => { if (my !== this.token) { res(); return; } this.cur = so.start(so.path(item.sound), this.win.S.volume / 100, res); if (!this.cur) res(); }, res)), 33000); if (my !== this.token) return; if (this.cur) { const c = this.cur; this.cur = null; so.halt(c); } continue; }
      this.win.status(item.text);
      const r = this.role(item.who), rate = this.win.S.voiceRate * r.rate, kind = this.voiceKind(), lim = this.limit(item.text, rate) + 4000;
      let said = false;
      try {
        if (kind === "piper") {
          const nx = this.queue.find(q => q.text); if (nx) this.synth(nx.text, nx.who).catch(() => {});
          // A line not made yet (the first time, or while a voice downloads) is said by the computer voice instead of keeping the game waiting.
          const path = await this.wait(this.synth(item.text, item.who), 6000);
          if (my !== this.token) return;
          if (typeof path === "string" && path !== "late" && path !== "failed") {
            await this.wait(new Promise(res => { if (!this.win.sounds.ok) { res(); return; } this.cur = this.win.sounds.start(path, Math.min(1.2, this.win.S.volume / 75), res); if (!this.cur) res(); }), lim);
            said = true;
          } else if (TEST_AUDIO) log("a voice fell back: " + path);
        } else if (kind === "reader") { await this.wait(this.win.speaker.reader(item.text, rate), lim); said = true; }
        if (!said && my === this.token) await this.wait(this.win.speaker.read(item.text, rate, Math.round((r.pitch - 1) * 120)), lim);
      } catch (e) { log("voice: " + e); }
      if (my !== this.token) return;   // stopped: another line may be playing by now
      if (this.cur) { const c = this.cur; this.cur = null; this.win.sounds.halt(c); }
      this.spoken++;
    }
    if (my === this.token) { this.cur = null; this.playing = false; }
  }
  stop() { this.token++; this.queue.length = 0; if (this.cur) { const c = this.cur; this.cur = null; this.win.sounds.halt(c); } this.playing = false; this.win.speaker.stop(); }
}

// Cairo pen for the pictures.
function cairoPen(cr) {
  const set = c => cr.setSourceRGB(c[0], c[1], c[2]);
  return {
    rect(x, y, w, h, c) { set(c); cr.rectangle(x, y, w, h); cr.fill(); },
    circle(x, y, r, c) { set(c); cr.newSubPath(); cr.arc(x, y, Math.max(0.5, r), 0, 2 * Math.PI); cr.fill(); },
    ring(x, y, r, c, w) { set(c); cr.setLineWidth(w || 2); cr.newSubPath(); cr.arc(x, y, Math.max(0.5, r), 0, 2 * Math.PI); cr.stroke(); },
    line(x1, y1, x2, y2, c, w) { set(c); cr.setLineWidth(w || 2); cr.setLineCap(Cairo.LineCap.ROUND); cr.moveTo(x1, y1); cr.lineTo(x2, y2); cr.stroke(); },
    poly(pts, c) { set(c); cr.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) cr.lineTo(p[0], p[1]); cr.closePath(); cr.fill(); },
    text(s, x, y, size, c, align) { set(c); cr.selectFontFace("Sans", Cairo.FontSlant.NORMAL, Cairo.FontWeight.BOLD); cr.setFontSize(Math.max(8, size)); const ext = cr.textExtents(s); cr.moveTo(align === "center" ? x - ext.width / 2 : x, y); cr.showText(s); }
  };
}

// ---- The window: draws whatever page the game describes ---------------------------------------------------------------
const LIVE_KEYS = { Up: "up", Down: "down", Left: "left", Right: "right", space: "space", Return: "enter", KP_Enter: "enter", r: "r", p: "p", w: "w", h: "h", Escape: "escape" };
for (let i = 1; i <= 9; i++) LIVE_KEYS[i] = String(i);
class Win {
  constructor(app) {
    this.app = app;
    this.plat = { name: "linux", voiceChoice: true, piper: false, piperMissing: false, canQuit: true, speakMenusOption: true, speakMenus: !!GLib.getenv("BP_SAY") || !screenReaderRunning() };
    this.G = MV.newGame(loadSave(), this.plat); this.S = this.G.S;
    if (SILENT) { this.S.sounds = false; this.S.ambience = false; }
    this.speaker = new Speaker(); this.sounds = new Sounds(this); this.booth = new Booth(this);
    this.plat.piper = !!this.booth.piper; this.plat.piperMissing = !this.booth.piper && !SILENT;
    this.timer = 0; this.shownPv = 0; this.shownId = ""; this.widgets = []; this.entries = {}; this.held = new Set();
    this.win = new Gtk.ApplicationWindow({ application: app, title: NAME, default_width: 980, default_height: 860 });
    this.css = new Gtk.CssProvider();
    Gtk.StyleContext.add_provider_for_screen(Gdk.Screen.get_default(), this.css, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
    const outer = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL });
    this.stack = new Gtk.Stack({ vexpand: true });
    this.statusLabel = new Gtk.Label({ label: "", wrap: true, xalign: 0, margin: 8, selectable: true, lines: 3, ellipsize: 3 });
    this.statusLabel.get_style_context().add_class("status");
    outer.pack_start(this.stack, true, true, 0); outer.pack_start(this.statusLabel, false, false, 0);
    this.win.add(outer);
    this.win.connect("key-press-event", (_w, ev) => this.onKey(ev, true));
    this.win.connect("key-release-event", (_w, ev) => this.onKey(ev, false));
    this.win.connect("set-focus", (_w, widget) => this.onFocus(widget));
    this.win.connect("delete-event", () => { this.quit(); return false; });
    this.applyStyle();
    this.run(MV.start(this.G));
    this.win.show_all();
  }
  persist() { this.G.dirty = false; if (writeSave(this.G.store)) this.lost = false; else if (!this.gone && (!this.lost || this.G.askedSave)) { this.lost = true; GLib.timeout_add(GLib.PRIORITY_DEFAULT, 600, () => { if (!this.gone) this.say(MV.NOT_SAVED, true, true); return false; }); } this.G.askedSave = false; }
  status(t) { this.statusLabel.set_text(t); }
  say(text, urgent, force) { if (!text) return; this.status(text); if (this.S.speech || force) this.speaker.say(text, urgent, this.S.rate); }
  name(w, name, desc) { const acc = w.get_accessible(); if (acc) { if (name) Atk.Object.prototype.set_name.call(acc, name); if (desc) Atk.Object.prototype.set_description.call(acc, desc); } return w; }
  applyStyle() {
    const S = this.S, size = S.large ? 24 : 17;
    const colors = S.contrast
      ? "window, scrolledwindow, viewport, box, label { background: #000; color: #fff; } button, combobox button, entry { background: #000; color: #ffde00; border: 3px solid #ffde00; } button:focus { background: #ffde00; color: #000; } button label { background: transparent; color: inherit; }"
      : "window, viewport { background: #fdf6f9; color: #2a1420; } button { background: #fff; border: 2px solid #7a2450; border-radius: 12px; } button:focus { background: #fbe0ec; outline: 4px solid #1d4ed8; } .status { background: #f3dbe6; } .main { background: #7a2450; } .main:focus { background: #56163a; } .main label { color: #fff; }";
    this.css.load_from_data(`* { font-size: ${size}px; } .title { font-size: ${size + 10}px; font-weight: bold; } button { padding: 8px; } ${colors}`);
  }
  // ---- Events from the game
  run(evs) {
    for (const e of evs || []) {
      if (e.hush) { this.booth.stop(); this.speaker.stop(); }
      if (e.sound) this.sounds.play(e.sound, e.vol, e.pan, e.force);
      if (e.loop) this.sounds.loop(e.loop, e.name, e.level);
      if (e.after) this.booth.after(e.after, e.soft);
      if (e.status) this.status(e.status);
      if (e.prep) this.sounds.prep(e.prep);
      if (e.pre) this.booth.pre(e.pre, e.who);
      if (e.track) this.sounds.playTrack(e.track); else if (e.track === null) this.sounds.stopTrack();
      if (e.say) { if (e.who === "help") this.say(e.say, e.urgent, e.force); else this.booth.add(e.say, e.who, e.urgent); }
      if (e.quit) { GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { this.quit(); return false; }); }
    }
    if (this.G.dirty) this.persist();
    if (this.styled !== this.S.large + "," + this.S.contrast) { this.styled = this.S.large + "," + this.S.contrast; this.applyStyle(); }
    if (this.G.pv !== this.shownPv) this.render(); else if (this.area && GLib.get_monotonic_time() - (this.drawnAt || 0) > 38000) { this.drawnAt = GLib.get_monotonic_time(); this.area.queue_draw(); }   // 25 pictures a second are enough
  }
  act(a, value) { this.run(MV.act(this.G, a, value, this.values())); }
  values() { const v = {}; for (const id in this.entries) v[id] = this.entries[id].get_text(); return v; }
  // ---- Pages
  render() {
    const v = MV.view(this.G), same = v.id === this.shownId, focused = this.win.get_focus(), was = same ? this.widgets.indexOf(focused) : -1;
    this.shownPv = this.G.pv; this.shownId = v.id; this.view = v; this.widgets = []; this.entries = {}; this.area = null;
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 8, margin: 16 });
    const title = new Gtk.Label({ label: v.title, wrap: true, xalign: 0 }); title.get_style_context().add_class("title"); box.pack_start(title, false, false, 0);
    if (v.scene && this.S.pictures) {
      const da = new Gtk.DrawingArea({ height_request: v.live ? 420 : 260, hexpand: true });
      da.connect("draw", (_w, cr) => { const sc = MV.picture(this.G); this.frames = (this.frames || 0) + 1; if (sc) MVDR.scene(cairoPen(cr), sc, da.get_allocated_width(), da.get_allocated_height(), this.S.contrast); cr.$dispose(); return false; });
      box.pack_start(da, false, false, 0); this.area = da;
    }
    const labels = [];
    for (const t of v.lines || []) { const l = new Gtk.Label({ label: t, wrap: true, xalign: 0, selectable: true, can_focus: true }); this.name(l, t); box.pack_start(l, false, false, 0); labels.push(l); }
    const holder = v.live ? new Gtk.FlowBox({ selection_mode: Gtk.SelectionMode.NONE, max_children_per_line: 4, min_children_per_line: 2, homogeneous: true }) : new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 6 });
    let focus = null;
    v.items.forEach((it, i) => {
      let node = null, target = null;
      if (it.t === "button") {
        const b = new Gtk.Button({ label: it.label }); b.get_child().set_line_wrap(true); b.get_child().set_xalign(v.live ? 0.5 : 0);
        b.connect("clicked", () => { if (!v.live) this.sounds.play("click", 0.4); this.act(it.act); });
        this.name(b, it.label, it.desc || (it.key ? "Key " + (it.key.length === 1 ? it.key.toUpperCase() : it.key) : null));
        if (it.main) { b.get_style_context().add_class("main"); if (!focus) focus = b; }
        node = target = b;
      } else if (it.t === "text") { node = target = new Gtk.Label({ label: it.text, wrap: true, xalign: 0, selectable: true, can_focus: true }); this.name(node, it.text); labels.push(node); }
      else if (it.t === "check") { const c = new Gtk.CheckButton({ label: it.label, active: !!it.value }); this.name(c, it.label); c.connect("toggled", () => this.act(it.act, c.get_active())); node = target = c; }
      else if (it.t === "choose") {
        const row = new Gtk.Box({ spacing: 8 }), combo = new Gtk.ComboBoxText(), l = new Gtk.Label({ label: it.label + ":", xalign: 0 });
        for (const [id, text] of it.options) combo.append(String(id), text);
        if (!combo.set_active_id(String(it.value))) combo.set_active(0);
        l.set_mnemonic_widget(combo); this.name(combo, it.label);
        // Ask for the list's accessible parts now, so a screen reader hears its first entry (LESSONS.md).
        try { const pa = combo.get_popup_accessible(); const menu = pa && pa.get_widget ? pa.get_widget() : null; if (menu) { menu.get_accessible(); menu.get_children().forEach((c, k) => { c.get_accessible();
          // The app voice says each entry you move to in the open list (a screen reader does that by itself).
          c.connect("select", () => { if (menu.get_mapped() && this.S.speech && this.S.speakMenus && it.options[k]) this.speaker.say(it.options[k][1], true, this.S.rate); }); }); } } catch (e) { /* older GTK */ }
        combo.connect("changed", () => this.act(it.act, combo.get_active_id()));
        row.pack_start(l, false, false, 0); row.pack_start(combo, false, false, 0); node = row; target = combo; if (it.first && !focus) focus = combo;
      } else if (it.t === "entry") {
        const row = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 4 }), e = new Gtk.Entry({ max_length: it.max || 30, visibility: !it.secret, text: it.value || "" }), l = new Gtk.Label({ label: it.label, xalign: 0 });
        l.set_mnemonic_widget(e); this.name(e, it.label); if (it.secret) e.set_input_purpose(Gtk.InputPurpose.PIN);
        if (it.submit) e.connect("activate", () => this.act(it.submit));
        this.entries[it.id] = e; row.pack_start(l, false, false, 0); row.pack_start(e, false, false, 0); node = row; target = e; if (!focus && !it.later) focus = e;
      }
      this.widgets[i] = target;
      if (node) holder.add(node);
      if (v.live && node) node.get_parent().set_can_focus(false);   // the box around a button is not a place of its own
    });
    box.pack_start(holder, false, false, 0);
    const scroll = new Gtk.ScrolledWindow({ hscrollbar_policy: Gtk.PolicyType.NEVER }); scroll.add(box); this.shownScroll = scroll;
    const old = this.stack.get_children(); this.stack.add_named(scroll, v.id + Date.now()); scroll.show_all(); this.stack.set_visible_child(scroll);
    for (const c of old) this.stack.remove(c);
    this.win.set_title(v.title + " - " + NAME);
    if (was >= 0 && this.widgets[was]) focus = this.widgets[was];
    if (!focus) focus = this.widgets.find(w => w instanceof Gtk.Button) || title;
    this.quiet = true; focus.grab_focus(); this.quiet = false;
    // GTK selects all of a selectable label's text when it is shown; nobody asked for that.
    GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { if (this.shownScroll === scroll) for (const l of labels) { try { l.select_region(0, 0); } catch (e) { /* gone */ } } return false; });
    if (v.live && !this.timer) { this.last = GLib.get_monotonic_time(); this.timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 15, () => this.tick()); }
  }
  tick() {
    if (!this.view || !this.view.live || !this.G.live) { this.timer = 0; return false; }
    const now = GLib.get_monotonic_time(), dt = Math.min(0.1, (now - this.last) / 1e6); this.last = now;
    // An error must never stop the game's clock: it is written to the log, and the game goes on.
    try { this.run(MV.tick(this.G, dt, this.booth.busy())); }
    catch (e) { this.errors = (this.errors || 0) + 1; logError(e, "game tick"); if (this.errors > 50) { this.timer = 0; this.say("Sorry, something went wrong. Your progress is saved.", true); return false; } }
    return true;
  }
  onFocus(w) {
    if (!w || this.quiet || !this.S.speech || !this.S.speakMenus || (this.view && this.view.live)) return;
    w = w.get_ancestor(Gtk.ComboBoxText) || w;   // in a list, GTK gives the focus to a nameless button inside it
    const acc = w.get_accessible(); let t = acc ? Atk.Object.prototype.get_name.call(acc) || "" : "";
    if (w instanceof Gtk.CheckButton) t += w.get_active() ? ", on" : ", off";
    if (w instanceof Gtk.ComboBoxText) t += ", " + (w.get_active_text() || "");
    if (t) this.speaker.say(t, true, this.S.rate);
  }
  // ---- Keys
  onKey(ev, down) {
    const name = Gdk.keyval_name(ev.get_keyval()[1]) || "", live = !!(this.view && this.view.live);
    if (!down) { this.held.delete(name); if (live && name === "space") return true; return false; }
    if (ev.get_state()[1] & (Gdk.ModifierType.CONTROL_MASK | Gdk.ModifierType.MOD1_MASK)) return false;
    const fkey = /^F[1-4]$/.test(name) ? name.toLowerCase() : null;
    let k = fkey;
    if (!k && live) { k = LIVE_KEYS[name.length === 1 ? name.toLowerCase() : name] || null; if (!k) return false; if (this.held.has(name)) return true; this.held.add(name);
      // Enter presses the button you are on, at once (GTK itself waits a quarter of a second).
      if (k === "enter") { const it = this.view.items[this.widgets.indexOf(this.win.get_focus())]; if (it && it.act) this.act(it.act); return true; } }
    if (!k) {
      if (name === "Escape") k = "escape";
      else { if (this.win.get_focus() instanceof Gtk.Entry) return false; if (name.length !== 1) return false; k = name.toLowerCase(); }
    }
    const evs = MV.key(this.G, k);
    if (evs) { this.run(evs); return true; }
    return false;
  }
  quit() { if (this.gone) return; this.gone = true; this.shownScroll = null; if (this.timer) GLib.source_remove(this.timer); this.timer = 0; this.booth.stop(); this.sounds.stopAll(); this.speaker.close(); this.persist(); this.win.destroy(); }
}

// A check for tests: a new tale from the first meeting to four babies, every page and every live game, through the window's own buttons and keys.
async function selfTest(w) {
  const G = w.G, must = (ok, what) => { if (!ok) throw new Error(what); };
  const pause = ms => new Promise(r => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { r(); return false; }));
  const shots = GLib.getenv("BP_SHOTS"), calls = parseInt(GLib.getenv("BP_SELFTEST_CALLS") || "0", 10), speed = parseFloat(GLib.getenv("BP_SPEED") || "1"), taken = {}; let rounds = 0;
  const shot = async name => { if (!shots || taken[name]) return; taken[name] = 1; await pause(200); while (Gtk.events_pending()) Gtk.main_iteration(); const gw = w.win.get_window(), pb = Gdk.pixbuf_get_from_window(gw, 0, 0, gw.get_width(), gw.get_height()); if (pb) pb.savev(GLib.build_filenamev([shots, name + ".png"]), "png", [], []); };
  const press = re => { const b = w.widgets.find(x => x instanceof Gtk.Button && re.test(x.get_label())); must(b, "button " + re + " on " + w.view.id + ": " + w.view.title); b.clicked(); };
  const type = (id, t) => { must(w.entries[id], "entry " + id); w.entries[id].set_text(t); };
  const hear = async () => { if (calls) for (let i = 0; i < 2400 && w.booth.spoken < calls && w.booth.busy(); i++) await pause(50); }, fast = () => { if (!calls || w.booth.spoken >= calls) w.booth.stop(); };
  const play = async name => {
    const L = G.live, frames = w.frames; must(L, "live: " + name);
    for (let i = 0; i < 60000 && G.live === L; i++) { fast(); let k = MV.autoKey(G); if (k && L.k === "harp" && L.right > 4) k = k === "left" ? "right" : "left"; if (k && (L.k === "search" || L.t > 1)) { if (L.right === 1 || (L.lines && L.lines.length === 1)) await shot("f7-" + name); w.run(MV.key(G, k)); } for (let j = 1; j < speed && G.live === L; j++) w.run(MV.tick(G, 0.015, false)); rounds = Math.max(rounds, ...Object.values(w.sounds.loops).map(l => l.rounds || 0)); await pause(L.k === "search" ? 1 : 10); }
    must(G.live !== L, name + " ends"); must(w.view.id === "gameend", name + " has a result"); must(w.frames > frames, "the picture moves"); fast();
  };
  await shot("f0-gate"); press(/^1\. I am 18/); await shot("f0-signin"); press(/^N\. Start/); type("name", "Ann"); press(/^Next/); press(/A woman/); press(/bard/); must(w.view.id === "newlook", "your looks"); await shot("f0-looks"); press(/^R\. Surprise/); press(/^N\. That is me/); await shot("f1-love"); press(/A man/); press(/Knight/); type("lname", "Rowan"); press(/^Next/); press(/^R\. Surprise/); press(/^N\. That is Rowan/); press(/strangers/); press(/I play alone/); type("pin", "12"); press(/^Begin/);
  must(G.P && G.P.name === "Ann" && G.P.love.name === "Rowan", "a tale"); await shot("f1-begin"); await hear(); fast(); press(/^N\. Begin/); await shot("f2-home");
  for (let i = 0; i < 3000 && G.P.stage < 5; i++) { const v = w.view.id; fast(); await shot("f3-" + v); must(w.win.get_focus(), "a focus on " + v); if (v === "home") { w.run(MV.key(G, "n")); } else if (v === "vows") press(/^1\. /); else { const k = Math.max(0, w.view.items.findIndex(x => x.main)); if (w.widgets[k] instanceof Gtk.Button) w.widgets[k].clicked(); else press(/./); } await pause(2); } must(G.P.stage === 5 && G.P.lv >= 20, "married at level 20"); fast();
  w.act("honeymoon"); await shot("f4-honeymoon"); for (let i = 0; i < 5; i++) press(/^2\. /); must(G.P.honey, "the honeymoon"); w.act("home1:tree"); w.act("decor"); press(/^1\. The bedroom/); await shot("f4-themes"); for (const t of ["1", "3", "5", "8"]) { w.act("theme:" + t); await shot("f4-theme" + t); } press(/^1\. Yes/); press(/^3\. /); press(/^2\. /); must(G.P.rooms.bedroom, "decorated"); await shot("f4-room"); press(/^1\. Buy/); for (const q of ["living", "kitchen", "bath", "dining", "nursery", "music", "garden"]) { if (!MVD.ROOMS.some(z => z[0] === q)) continue; w.act("themes:" + q); w.act("theme:" + q.length); w.act("taketheme"); w.act("color:" + q.length); w.act("light:" + q.length % 3); await shot("f4-room-" + q); } w.act("future"); await shot("f4-future"); w.act("family"); press(/^H\. Have/); press(/Quadruplets/); w.act("doctors"); press(/^3\. /); must(w.view.id === "doctor", "the doctor"); await shot("f4-doctor"); press(/^3\. Ask/); G.P.belly.crave = 1; w.act("craving"); press(/^2\. /); must(w.view.id === "craved", "the craving"); w.act("listen"); await shot("f4-four"); for (let i = 0; i < 9; i++) { w.act("pass:1"); fast(); } must(G.P.birth && G.P.birth.length === 4, "four babies"); w.act("naming"); await shot("f4-names"); type("baby0", "Marigold"); press(/^These are/); must(G.P.kids.length === 4 && G.P.kids[0].n === "Marigold", "named"); w.act("family"); await shot("f4-family"); fast();
  w.act("bedroom"); await shot("f5-bedroom"); press(/^1\. /); press(/^1\. /); press(/^2\. /); await shot("f5-play"); press(/^1\. /); press(/^2\. /); must(w.view.id === "rpdoor", "the door asks"); press(/^2\. Go all/); press(/^1\. /); press(/^1\. /); must(w.view.id === "fade" && G.P.badges.way, "all the way"); G.S.way = "close"; fast(); w.act("massage"); press(/^3\. We take/); press(/^2\. Rose/); for (let i = 0; i < 7; i++) press(/^1\. /); must(w.view.id === "rubend", "from head to toe"); press(/^1\. Wrap/); w.act("own"); press(/^Go on/); press(/^2\. /); type("line", "I sing for you"); press(/^Say it/); await shot("f5-own"); press(/^Blow out/); must(G.P.badges.author, "an own role play"); fast(); w.act("bedroom"); press(/^K\. The costume closet/); await shot("f5-closet"); press(/^1\. Silk/); await shot("f5-rack"); press(/^1\. /); press(/^1\. I wear/); press(/^N\. Play/); press(/^1\. /); press(/^1\. /); press(/^2\. /); press(/^1\. /); press(/^2\. /); must(w.view.id === "rpundress", "the costume comes off"); await shot("f5-undress"); press(/^2\. /); must(w.view.id === "fade", "and the door closes"); fast();
  for (const n of ["search:love", "dance", "flight", "harp"]) { w.act("play:" + n); await play(n.split(":")[0]); } w.act("play:dance"); await pause(60); w.run(MV.key(G, "escape")); must(!G.live, "Escape stops the dance");
  for (const a of ["triviapage", "trivia:all", "riddles", "mixed", "pairs", "card:0", "match", "mcard:0", "todo", "do:ride", "do:ride-1", "money", "progress", "levels", "newgoal", "quest", "newquest", "looks", "effects", "effects:3", "effect:kiss", "potion", "drop:1", "dare", "dare:truth", "dare:dice", "words", "sounds", "shop", "talk", "facts", "letter", "book", "badges", "about", "help", "settings", "home"]) { w.act(a); fast(); await shot("f8-" + a.replace(":", "-")); }
  if (w.view.id === "chapter") press(/^N\. Go on/); press(/^V\. Save/); must(GLib.file_test(SAVE, GLib.FileTest.EXISTS), "saved"); w.S.contrast = true; w.S.large = true; w.act("talk"); await shot("f9-contrast"); w.S.contrast = false; w.S.large = false; w.act("signout"); await shot("f9-signin"); must(!G.P && w.win.get_focus() === w.widgets[0] && /^Open the love story of Ann and Rowan/.test(w.widgets[0].get_label()), "the tale is first"); w.widgets[0].clicked(); type("pin", "99"); press(/^Open/); must(!G.P, "a wrong PIN"); type("pin", "12"); press(/^Open/); must(G.P && G.P.kids.length === 4, "signed in again"); fast();
  must(!w.errors, "errors in the game's clock"); if (TEST_AUDIO) must(rounds > 0 || speed > 1, "the background sound goes round");
  print("SELFTEST OK stage " + G.P.stage + ", " + G.P.kids.length + " children, " + Object.keys(G.P.badges).length + " badges, " + w.booth.spoken + " lines spoken, the background sound went round " + rounds + " times");
  w.quit();
}
const app = new Gtk.Application({ application_id: APP_ID, flags: Gio.ApplicationFlags.FLAGS_NONE });
let main = null;
app.connect("activate", () => {
  if (main) { main.win.present(); return; }
  main = new Win(app);
  if (GLib.getenv("BP_SELFTEST")) GLib.timeout_add(GLib.PRIORITY_DEFAULT, 400, () => { selfTest(main).catch(e => { print("SELFTEST FAILED " + e + "\n" + e.stack); main.quit(); }); return false; });
});
app.run([System.programInvocationName].concat(ARGV));
