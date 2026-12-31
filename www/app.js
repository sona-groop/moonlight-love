// SPDX-License-Identifier: AGPL-3.0-or-later
// Moonlight Love for Windows and Android (and a web browser, with the browser's voices).
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
// The game, the sounds and the pictures are the same files the Linux app uses. This file only
// draws the pages that game.js describes, plays the sounds, and speaks.
"use strict";
const $ = id => document.getElementById(id);
const KEY = "moonlight-vows";   // the save keeps the name from before 1.1.0 (Moonlight Vows; then Adult Love, until 2.0.0), so love stories are kept

// ---- The host: Windows (Electron) or Android give us the AI voices -------------------------------------------
const host = (() => {
  if (window.AppHost) return window.AppHost;
  const n = window.AppNative;
  if (n && n.request) {
    const waiting = {}; let next = 1; const listeners = [];
    window.appReply = (id, ok, data) => { const w = waiting[id]; if (!w) return; delete waiting[id]; let v = data; try { v = JSON.parse(data); } catch (e) { /* text */ } ok ? w.res(v) : w.rej(new Error(String(v))); };
    window.appEvent = data => { let v; try { v = JSON.parse(data); } catch (e) { return; } listeners.forEach(f => f(v)); };
    return { platform: "android", call: (m, a) => new Promise((res, rej) => { const id = next++; waiting[id] = { res, rej }; n.request(id, m, JSON.stringify(a || {})); }), on: f => listeners.push(f), screenReader: () => !!(n.isScreenReaderOn && n.isScreenReaderOn()) };
  }
  return { platform: "web", screenReader: () => false, on: () => {}, call: () => Promise.reject(new Error("not here")) };
})();
const WINDOWS = host.platform === "windows", ANDROID = host.platform === "android", TEST = !!host.test;
let stored = null, firstRun = true;
try { stored = JSON.parse(localStorage.getItem(KEY)); firstRun = !stored; } catch (e) { stored = null; }
const plat = { name: host.platform, voiceChoice: true, piper: WINDOWS, canQuit: WINDOWS, phoneVoices: [] };
const G = MV.newGame(stored, plat), S = G.S;
if (firstRun) { S.speech = !host.screenReader(); }
if (TEST) { S.sounds = false; S.ambience = false; S.speech = false; }
let lost = false;
function persist() { G.dirty = false; try { localStorage.setItem(KEY, JSON.stringify(G.store)); lost = false; } catch (e) { if (!lost || G.askedSave) { lost = true; setTimeout(() => say(MV.NOT_SAVED, true, true), 600); } } G.askedSave = false; }
host.on(e => { if (e && e.type === "voice") status(e.text); });

// ---- Sound: every effect is made by sounds.js, uncompressed --------------------------------------------------------------
let ac = null; const sbuf = new Map(), loops = {}; let track = null, wantTrack = null;
function audio() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: MVS.RATE }); } catch (e) { try { ac = new AudioContext(); } catch (e2) { ac = null; } } } if (ac && ac.state === "suspended") ac.resume(); return ac; }
function toBuffer(b) { const a = audio(); if (!a) return null; const x = a.createBuffer(2, b.l.length, MVS.RATE); x.copyToChannel(b.l, 0); x.copyToChannel(b.r, 1); return x; }
// Sounds are kept once made, up to 260 seconds of them (about 100 MB); then the one not heard for the longest time goes, and is made again when needed.
const KEEP_SECONDS = 260; let kept = 0;
function getBuf(name) {
  let b = sbuf.get(name); if (b) { sbuf.delete(name); sbuf.set(name, b); return b; }
  b = toBuffer(MVS.make(name)); if (b) { sbuf.set(name, b); kept += b.duration; for (const [n, o] of sbuf) { if (kept <= KEEP_SECONDS) break; if (n !== name) { sbuf.delete(n); kept -= o.duration; } } } return b;
}
function playBuf(buffer, vol, pan, loop) {
  const a = audio(); if (!a || !buffer) return null;
  const src = a.createBufferSource(); src.buffer = buffer; src.loop = !!loop; const g = a.createGain(); g.gain.value = vol;
  let node = src.connect(g);
  if (pan && a.createStereoPanner) { const p = a.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); node = node.connect(p); }
  node.connect(a.destination); src.start(); src.gainNode = g; return src;
}
function play(name, pan, vol, force) { if ((!S.sounds && !force) || TEST) return; playBuf(getBuf(name), (vol === undefined ? 1 : vol) * S.volume / 100, pan); }
// The music of the first page.
function playTrack(name) {
  wantTrack = name;
  if (track) { const t = track; track = null; try { t.src.stop(); } catch (e) { /* done */ } } if (!name || !S.sounds || TEST) return;
  const b = getBuf(name), src = b && playBuf(b, 0.8 * S.volume / 100, 0); if (!src) return; const t = track = { src, at: ac.currentTime }; src.onended = () => { if (track === t) track = null; };
}
// The sounds that go on and on: the place you are in ("amb").
const wanted = {};
function loop(ch, name, level) {
  if (TEST) return; const a = audio(); if (!a) return;
  const on = name && (ch === "amb" ? S.ambience : S.sounds), target = on ? level * (ch === "amb" ? S.ambVolume / 40 : S.volume / 85) : 0, cur = loops[ch];
  if (cur && (cur.name !== name || target === 0)) { cur.src.gainNode.gain.setTargetAtTime(0, a.currentTime, ch === "amb" ? 0.3 : 0.06); setTimeout(() => { try { cur.src.stop(); } catch (e) { /* done */ } }, 1500); delete loops[ch]; }
  if (target === 0) { delete wanted[ch]; return; }
  if (!loops[ch]) { wanted[ch] = [name, level]; const src = playBuf(getBuf(name), 0, 0, true); if (!src) return; loops[ch] = { name, src }; }
  loops[ch].src.gainNode.gain.setTargetAtTime(target, a.currentTime, ch === "amb" ? 0.4 : 0.06);
}
function applyLooks() { document.body.classList.toggle("contrast", !!S.contrast); document.body.classList.toggle("big", !!S.large); }
// Make the rest of the sounds a little at a time, so none has to wait later.
function warm() { for (const ch in wanted) if (!loops[ch]) loop(ch, wanted[ch][0], wanted[ch][1]); const names = MVS.SOUND_NAMES.filter(n => !sbuf.has(n)); if (!names.length || !S.sounds || TEST || kept > KEEP_SECONDS - 30) return; if (!G.live) getBuf(names[0]); setTimeout(warm, 60); }

// ---- Speaking: the app's own voice for menus, and the characters' voices --------------------------------------------------
let alt = false;
// quiet: a voice is saying these words already, so the screen reader is not asked to say them too.
function status(text, quiet) { alt = !alt; $("status").setAttribute("aria-live", quiet ? "off" : "polite"); $("status").textContent = text + (alt ? "" : " "); }
function say(text, urgent, force) {
  if (!text) return; status(text);
  if (!S.speech && !force) return;
  if (ANDROID && window.AppNative.speak) window.AppNative.speak(text, S.rate, !!urgent);
  else if (window.speechSynthesis && !TEST) { if (urgent) speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = S.rate; u.lang = "en-US"; speechSynthesis.speak(u); }
}
function hush() { if (ANDROID && window.AppNative.stop) window.AppNative.stop(); else if (window.speechSynthesis) speechSynthesis.cancel(); }
let alt2 = false;
const booth = (() => {
  const queue = []; let playing = false, token = 0, cur = null, curItem = null; const cache = new Map();
  const role = id => MV.ROLES.find(r => r.id === id) || MV.ROLES[0];
  const kind = () => S.voiceKind === "reader" ? "reader" : S.voiceKind === "piper" && WINDOWS ? "piper" : "system";
  const usePiper = () => kind() === "piper";
  // How long a line may take, at most. Nothing waits longer, so a voice that never says it finished cannot stop the game.
  const limit = (text, rate) => (2 + String(text).split(/\s+/).length * 0.5 / (rate || 1)) * 1000 + 4000;
  const wait = (p, ms) => new Promise(res => { let fin = false; const id = setTimeout(() => { if (!fin) { fin = true; res("late"); } }, ms); p.then(v => { if (!fin) { fin = true; clearTimeout(id); res(v); } }, () => { if (!fin) { fin = true; clearTimeout(id); res("failed"); } }); });
  // Your screen reader says it: the words go into a live region that NVDA, JAWS, Narrator and TalkBack read at once.
  function reader(text, who) {
    return new Promise(res => {
      const box = $("announce"); alt2 = !alt2; box.textContent = text + (alt2 ? "" : " ");
      setTimeout(res, TEST ? 15 : 600 + String(text).split(/\s+/).length * 60000 / (175 * 1.3 * S.voiceRate * role(who).rate));
    });
  }
  function synth(text, who) {
    const key = S.voices[who] + "|" + S.voiceRate + "|" + text;
    if (cache.has(key)) return cache.get(key);
    const p = host.call("synth", { text, voice: S.voices[who], rate: S.voiceRate * role(who).rate }).then(r => { const bytes = Uint8Array.from(atob(r.wav), c => c.charCodeAt(0)); return audio().decodeAudioData(bytes.buffer); });
    p.catch(() => cache.delete(key));
    cache.set(key, p); if (cache.size > 80) cache.delete(cache.keys().next().value);
    return p;
  }
  function system(text, who) {
    return new Promise(res => {
      if (TEST) { setTimeout(res, 15); return; }
      const r = role(who);
      if (ANDROID) { host.call("say", { text, rate: S.voiceRate * r.rate, pitch: r.pitch, voice: S.phoneVoices[who] || "" }).then(res, res); return; }
      if (!window.speechSynthesis) { setTimeout(res, 300); return; }
      const u = new SpeechSynthesisUtterance(text); u.rate = S.voiceRate * r.rate; u.pitch = r.pitch; u.lang = "en-US"; u.onend = res; u.onerror = res; speechSynthesis.speak(u);
    });
  }
  async function pump() {
    if (playing) return; playing = true; const my = token;
    while (queue.length && my === token) {
      const item = queue.shift(), lim = item.sound ? 0 : limit(item.text, S.voiceRate * role(item.who).rate); curItem = item;
      if (item.sound && item.soft) { if (S.sounds && !TEST) { play(item.sound, 0, 0.85); await wait(new Promise(() => {}), 1100); if (my !== token) return; } continue; }
      if (item.sound) { await wait(new Promise(res => { const b = S.sounds && !TEST ? getBuf(item.sound) : null; cur = b ? playBuf(b, S.volume / 100, 0) : null; if (!cur) return res(); cur.onended = res; }), 25000); if (my !== token) return; if (cur) { try { cur.stop(); } catch (e) { /* done */ } cur = null; } continue; }
      if (kind() !== "reader") status(item.text, true);
      try {
        if (usePiper() && !TEST) {
          { const nx = queue.find(q => q.text); if (nx) synth(nx.text, nx.who).catch(() => {}); }
          const b = await wait(synth(item.text, item.who), 6000); if (my !== token) return;
          if (b && b !== "late" && b !== "failed") await wait(new Promise(res => { cur = playBuf(b, Math.min(1.2, S.volume / 75), 0); if (!cur) return res(); cur.onended = res; }), lim);
          else await wait(system(item.text, item.who), lim);
        } else if (kind() === "reader") await wait(reader(item.text, item.who), lim);
        else await wait(system(item.text, item.who), lim);
      } catch (e) { console.log("voice: " + e); }
      if (my !== token) return;   // stopped: another line may be playing by now
      if (cur) { try { cur.stop(); } catch (e) { /* done */ } cur = null; }
    }
    if (my === token) { cur = null; playing = false; }
  }
  return {
    // Lines that will be needed soon are made ahead of time.
    pre(texts, who) { if (S.voicesOn && usePiper() && !TEST) texts.forEach(t => synth(t, who).catch(() => {})); },
    // A sound in the line: it waits for the words before it.
    after(name, soft) { queue.push({ sound: name, soft }); pump(); },   // a soft one only opens the scene: after a second, the story goes on over it
    add(text, who, urgent) {
      if (!S.voicesOn) { say(text); return; }
      if (urgent) { for (let i = queue.length - 1; i >= 0; i--) if (!queue[i].urgent) queue.splice(i, 1); if (cur && curItem && !curItem.urgent) { try { cur.stop(); } catch (e) { /* done */ } } queue.push({ text, who, urgent: true }); }
      else { if (queue.length >= 40) queue.splice(queue.findIndex(q => !q.urgent), 1); queue.push({ text, who }); }
      pump();
    },
    busy: () => playing || queue.length > 0,
    stop() { token++; queue.length = 0; if (cur) { try { cur.stop(); } catch (e) { /* done */ } } cur = null; playing = false; if (ANDROID) host.call("hush", {}).catch(() => {}); else if (window.speechSynthesis) speechSynthesis.cancel(); }
  };
})();

// ---- Events from the game --------------------------------------------------------------------------------------------------
function run(evs) {
  for (const e of evs || []) {
    if (e.hush) { booth.stop(); hush(); }
    if (e.sound) play(e.sound, e.pan, e.vol, e.force);
    if (e.loop) loop(e.loop, e.name, e.level);
    if (e.after) booth.after(e.after, e.soft);
    if (e.status) status(e.status, !!G.live);   // in the live games, the screen reader stays quiet
    if (e.pre) booth.pre(e.pre, e.who);
    if (e.track !== undefined) playTrack(e.track);
    if (e.say) { if (e.who === "help") say(e.say, e.urgent, e.force); else booth.add(e.say, e.who, e.urgent); }
    if (e.quit) { persist(); host.call("quit", {}).catch(() => {}); }
  }
  if (G.dirty) { persist(); }
  applyLooks();
  if (G.pv !== shownPv) render(); else if (canvas) draw();
}
function act(a, value) { audio(); run(MV.act(G, a, value, values())); }
function values() { const v = {}; document.querySelectorAll("[data-entry]").forEach(e => { v[e.dataset.entry] = e.value; }); return v; }

// ---- Drawing the page ---------------------------------------------------------------------------------------------------------
// In a live game, a button counts when the finger comes down, not when it leaves. The click that follows is then skipped.
let touched = -1e4;
let shownPv = 0, shownId = "", canvas = null, timer = 0, lastT = 0, drawn = 0;
function el(tag, props, kids) {
  const e = document.createElement(tag);
  for (const k in props || {}) { if (k === "text") e.textContent = props[k]; else if (k === "cls") e.className = props[k]; else if (k === "on") e.addEventListener("click", props[k]); else if (props[k] !== null && props[k] !== undefined) e.setAttribute(k, props[k]); }
  for (const c of kids || []) if (c) e.appendChild(c);
  return e;
}
function render() {
  const v = MV.view(G), m = $("main"), same = v.id === shownId;
  const focusedIndex = same && document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.i : undefined;
  shownPv = G.pv; shownId = v.id; m.textContent = "";
  const h = el("h1", { text: v.title, tabindex: "-1" }); m.appendChild(h);
  document.title = v.title + " - " + MV.NAME;
  canvas = null;
  if (v.scene && S.pictures) { canvas = el("canvas", { width: "900", height: v.live ? "480" : "300", "aria-hidden": "true" }); m.appendChild(canvas); }
  (v.lines || []).forEach(t => m.appendChild(el("p", { text: t })));
  const box = el("div", { cls: v.live ? "row" : "items" }); m.appendChild(box);
  let focus = null;
  v.items.forEach((it, i) => {
    let node = null, target = null;
    if (it.t === "button") { node = target = el("button", { type: "button", cls: it.main ? "main" : "", "aria-keyshortcuts": it.key ? (it.key.length === 1 ? it.key.toUpperCase() : it.key) : null, "aria-description": it.desc || null, on: () => { if (v.live) { if (performance.now() - touched > 700) act(it.act); return; } play("click", 0, 0.5); act(it.act); } }); if (v.live) node.addEventListener("pointerdown", ev => { if (ev.button) return; touched = performance.now(); act(it.act); }); node.appendChild(el("span", { text: it.label })); if (it.main && !focus) focus = node; }
    else if (it.t === "text") node = target = el("p", { text: it.text, tabindex: "0" });
    else if (it.t === "check") { const id = "c" + i, c = el("input", { type: "checkbox", id }); c.checked = !!it.value; c.addEventListener("change", () => act(it.act, c.checked)); target = c; node = el("div", { cls: "check" }, [c, el("label", { for: id, text: it.label })]); }
    else if (it.t === "choose") { const id = "s" + i, s = el("select", { id }); it.options.forEach(o => { const op = el("option", { value: String(o[0]), text: o[1] }); if (String(o[0]) === String(it.value)) op.selected = true; s.appendChild(op); }); s.addEventListener("change", () => act(it.act, s.value)); target = s; node = el("div", { cls: "entry" }, [el("label", { for: id, text: it.label }), s]); if (it.first && !focus) focus = s; }
    else if (it.t === "entry") { const id = "e" + i, inp = el("input", { id, type: it.secret ? "password" : "text", autocomplete: "off", maxlength: String(it.max || 30), "data-entry": it.id }); inp.value = it.value || ""; inp.addEventListener("focus", () => inp.select()); inp.addEventListener("keydown", ev => { if (ev.key === "Enter" && it.submit) { ev.preventDefault(); act(it.submit); } }); target = inp; node = el("div", { cls: "entry" }, [el("label", { for: id, text: it.label }), inp]); if (!focus && !it.later) focus = inp; }
    if (target) target.dataset.i = String(i);
    if (node) box.appendChild(node);
  });
  if (focusedIndex !== undefined) { const f = m.querySelector('[data-i="' + focusedIndex + '"]'); if (f) focus = f; }
  if (!focus) focus = m.querySelector("button") || h;
  focus.focus();
  if (canvas) { drawn = 0; draw(); }   // a new page is always drawn, however soon after the last one
  if (v.live && !timer) { lastT = performance.now(); timer = setInterval(tick, 20); if (ANDROID && window.AppNative.keepAwake) window.AppNative.keepAwake(true); }
  if (!v.live && timer) { clearInterval(timer); timer = 0; if (ANDROID && window.AppNative.keepAwake) window.AppNative.keepAwake(false); }
}
function draw() { if (!canvas || performance.now() - drawn < 30) return; drawn = performance.now(); const sc = MV.picture(G); if (sc) MVDR.scene(MVDR.canvasPen(canvas.getContext("2d")), sc, canvas.width, canvas.height, S.contrast); }
// An error must never stop the game: it goes to the log, and the game goes on.
function tick() { const now = performance.now(), dt = Math.min(0.1, (now - lastT) / 1000); lastT = now; try { run(MV.tick(G, dt, booth.busy())); } catch (e) { console.log("game tick: " + (e && e.stack || e)); } }

// ---- Keys -----------------------------------------------------------------------------------------------------------------------
const NAMES = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", " ": "space", Escape: "escape", F1: "f1", F2: "f2", F3: "f3", F4: "f4" };
document.addEventListener("keydown", ev => {
  const live = !!G.live, k = NAMES[ev.key] || (ev.key.length === 1 ? ev.key.toLowerCase() : ev.key === "Enter" && live ? "enter" : null);
  if (!k || ev.ctrlKey || ev.altKey || ev.metaKey) return;
  const inField = /^(SELECT|INPUT)$/.test(document.activeElement && document.activeElement.tagName);
  if (inField && !/^(escape|f\d)$/.test(k)) return;
  if (!live && k === "space") return;   // Space presses the focused button
  if (live && ev.repeat) { ev.preventDefault(); return; }
  audio();
  if (live && k === "enter") return;   // Enter presses the focused button by itself
  const evs = MV.key(G, k);
  if (evs) { ev.preventDefault(); run(evs); }
});
window.appBack = () => { const v = MV.view(G); if (v.back) { run(MV.act(G, v.back)); return true; } return false; };
window.appPause = () => { if (G.live) run(MV.key(G, "escape")); };

// A self-test for the test build: a new tale from the first meeting to four babies, every page and every live game, through the buttons and keys.
window.appSelfTest = async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms)), taken = {};
  const must = (ok, what) => { if (!ok) throw new Error(what); };
  const shot = async n => { if (taken[n]) return; taken[n] = 1; await wait(150); await host.call("shot", { name: n }).catch(() => {}); };
  const click = re => { const b = [...document.querySelectorAll("main button")].find(x => re.test(x.textContent)); must(b, "button " + re + " on " + shownId); b.click(); };
  const type = (id, t) => { const e = document.querySelector('[data-entry="' + id + '"]'); must(e, "entry " + id); e.value = t; };
  const KEYS = { left: "ArrowLeft", right: "ArrowRight", up: "ArrowUp", down: "ArrowDown", space: " " }, press = k => document.dispatchEvent(new KeyboardEvent("keydown", { key: KEYS[k] || k }));
  const live = async n => { const L = G.live; must(L, n + " begins"); for (let i = 0; i < 40000 && G.live === L; i++) { const k = MV.autoKey(G); if (k && (L.k === "search" || L.t > 1) && !(L.k === "harp" && L.right > 4)) { if (L.right === 1 || L.lines && L.lines.length === 1) await shot("w4-" + n); press(k); } else if (k) press("q"); if (L.k === "harp" && L.right > 4) { press(k === "left" ? "right" : "left"); } for (let j = 0; j < 12 && G.live === L; j++) run(MV.tick(G, 0.02, false)); await wait(2); } must(G.live !== L, n + " ends"); };
  await shot("w0-gate"); click(/I am 18/); await shot("w0-signin"); click(/^N\. Start/); type("name", "Ann"); click(/^Next/); click(/A woman/); click(/bard/); must(shownId === "newlook", "your looks"); await shot("w0-looks"); click(/^R\. Surprise/); click(/^N\. That is me/); await shot("w0-love"); click(/A man/); click(/Knight/); type("lname", "Rowan"); click(/^Next/); click(/^R\. Surprise/); click(/^N\. That is Rowan/); click(/strangers/); click(/I play alone/); type("pin", "12"); click(/^Begin/); must(G.P && G.P.name === "Ann" && G.P.love.name === "Rowan", "a tale"); click(/^N\. Begin/); await shot("w1-home");
  for (let i = 0; i < 3000 && G.P.stage < 5; i++) { const v = shownId; await shot("w2-" + v); must(document.activeElement && document.activeElement !== document.body, "a focus on " + v); if (v === "home") { press("n"); } else if (v === "vows") click(/^1\. /); else if (document.querySelector("main button.main")) document.querySelector("main button.main").click(); else click(/./); } must(G.P.stage === 5 && G.P.lv >= 20, "married at level 20");
  act("honeymoon"); await shot("w4-honeymoon"); for (let i = 0; i < 5; i++) click(/^2\. /); must(G.P.honey, "the honeymoon"); act("home1:tree"); act("decor"); click(/^1\. The bedroom/); await shot("w4-themes"); for (const t of ["1", "3", "5", "8"]) { act("theme:" + t); await shot("w4-theme" + t); } click(/^1\. Yes/); click(/^3\. /); click(/^2\. /); must(G.P.rooms.bedroom, "decorated"); await shot("w4-room"); click(/^1\. Buy/); for (const q of ["living", "kitchen", "bath", "dining", "nursery", "music", "garden"]) { if (!MVD.ROOMS.some(z => z[0] === q)) continue; act("themes:" + q); act("theme:" + q.length); act("taketheme"); act("color:" + q.length); act("light:" + q.length % 3); await shot("w4-room-" + q); } act("future"); await shot("w3-future"); act("family"); click(/^H\. Have/); click(/Quadruplets/); act("doctors"); click(/^3\. /); must(shownId === "doctor", "the doctor"); await shot("w4-doctor"); click(/^3\. Ask/); G.P.belly.crave = 1; act("craving"); click(/^2\. /); must(shownId === "craved", "the craving"); act("listen"); await shot("w3-four"); for (let i = 0; i < 9; i++) act("pass:1"); must(G.P.birth && G.P.birth.length === 4, "four babies"); act("naming"); await shot("w3-names"); type("baby0", "Marigold"); click(/These are/); must(G.P.kids.length === 4 && G.P.kids[0].n === "Marigold", "named"); act("family"); await shot("w3-family");
  act("bedroom"); await shot("w5-bedroom"); click(/^1\. /); click(/^1\. /); click(/^2\. /); click(/^1\. /); click(/^2\. /); must(shownId === "rpdoor", "the door asks"); click(/^2\. Go all/); click(/^1\. /); click(/^1\. /); must(shownId === "fade" && G.P.badges.way, "all the way"); G.S.way = "close"; act("massage"); click(/^3\. We take/); click(/^2\. Rose/); for (let i = 0; i < 7; i++) click(/^1\. /); must(shownId === "rubend", "from head to toe"); click(/^1\. Wrap/); act("own"); click(/^Go on/); click(/^2\. /); type("line", "I sing for you"); click(/^Say it/); await shot("w5-own"); click(/^Blow out/); must(G.P.badges.author, "an own role play"); act("bedroom"); click(/^K\. The costume closet/); click(/^1\. Silk/); click(/^1\. /); click(/^1\. I wear/); click(/^N\. Play/); click(/^1\. /); click(/^1\. /); click(/^2\. /); click(/^1\. /); click(/^2\. /); must(shownId === "rpundress", "the costume comes off"); click(/^2\. /); must(shownId === "fade", "and the door closes");
  for (const n of ["search:love", "dance", "flight", "harp"]) { act("play:" + n); await live(n.split(":")[0]); }
  act("play:dance"); { const L = G.live; let n = 0; while (!L.cue && n++ < 5000) run(MV.tick(G, 0.02, false)); const b = [...document.querySelectorAll("main button")].find(x => x.textContent.toLowerCase() === L.cue); b.dispatchEvent(new PointerEvent("pointerdown", { button: 0 })); b.click(); must(L.right === 1, "touch counts once"); press("Escape"); must(!G.live, "Escape stops"); }
  for (const a of ["triviapage", "trivia:all", "riddles", "mixed", "pairs", "card:0", "match", "mcard:0", "todo", "do:ride", "do:ride-1", "money", "progress", "levels", "newgoal", "quest", "newquest", "looks", "effects", "effects:3", "effect:kiss", "potion", "drop:1", "dare", "dare:truth", "dare:dice", "words", "sounds", "shop", "talk", "facts", "letter", "book", "badges", "about", "help", "settings", "home"]) { act(a); await shot("w6-" + a.replace(":", "-")); }
  { const b = MVS.make("bells"); let m = 0; for (const x of b.l) m = Math.max(m, Math.abs(x)); must(m > 0.1 && m <= 1, "the bells, " + m); }
  if (audio()) { for (const n of MVS.SOUND_NAMES) must(getBuf(n), "made: " + n); let sec = 0; sbuf.forEach(b => { sec += b.duration; }); must(sec <= KEEP_SECONDS && Math.abs(sec - kept) < 0.1 && sbuf.has(MVS.SOUND_NAMES[MVS.SOUND_NAMES.length - 1]), "the sounds stay within their memory: " + sec + ", " + kept); }
  act("save"); must(JSON.parse(localStorage.getItem(KEY)).players[G.P.id].kids.length === 4, "saved"); act("signout"); await shot("w7-signin"); must(/^Open the love story of Ann and Rowan/.test(document.activeElement.textContent), "the tale is first"); document.activeElement.click(); type("pin", "99"); click(/^Open/); must(!G.P, "a wrong PIN"); type("pin", "12"); click(/^Open/); must(G.P && G.P.kids.length === 4, "signed in again");
  return "OK stage " + G.P.stage + ", " + G.P.kids.length + " children, " + Object.keys(G.P.badges).length + " badges";
};

applyLooks();
run(MV.start(G));
setTimeout(warm, 300);
if (ANDROID) host.call("voices", {}).then(v => { plat.phoneVoices = (v || []).map(x => [x.name, x.label || x.name]); }).catch(() => {});
