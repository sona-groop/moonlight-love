// SPDX-License-Identifier: AGPL-3.0-or-later
// Moonlight Love: the games that run in real time, played by ear: the word search, the starlight dance, the dragon
// flight and the moon harp. Copyright (C) 2026 Carol and Josh (jhdrummer3).
//   MVK.search / dance / flight / harp (options) -> L     MVK.tick(L, seconds, busy) -> events     MVK.key(L, key) -> events
//   MVK.buttons(L) -> [[label, key]]      MVK.autoKey(L) -> the key a perfect player would press now (for tests)
"use strict";
var MVK = (function () {
function makeRng(seed) {
  var a = (seed >>> 0) || 1, r = function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.pick = function (l) { return l[Math.floor(r() * l.length)]; };
  r.shuffle = function (l) { l = l.slice(); for (var i = l.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), x = l[i]; l[i] = l[j]; l[j] = x; } return l; };
  return r;
}
var rng = makeRng((Date.now() & 0x7fffffff) || 7);
function say(t, who) { return { say: t, who: who || "narrator" }; }
function snd(n, pan, vol) { return { sound: n, pan: pan || 0, vol: vol === undefined ? 1 : vol }; }
// Letters and short answers: at once, in the app voice or the screen reader's.
function quick(L, t) { return { say: t, who: "help", urgent: true, force: !!L.force }; }
var HUSH = { hush: true };

// ---- The word search ------------------------------------------------------------------------------------------------------
var GRID = { easy: [7, 4, [[0, 1], [1, 0]]], normal: [9, 6, [[0, 1], [1, 0], [1, 1]]], hard: [11, 8, [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0]]] };
function fits(g, w, r, c, d) { for (var i = 0; i < w.length; i++) { var y = r + d[0] * i, x = c + d[1] * i; if (y < 0 || x < 0 || y >= g.length || x >= g.length || (g[y][x] && g[y][x] !== w[i])) return false; } return true; }
function search(o) {
  var k = GRID[o.level] || GRID.easy, n = k[0], g, places, tries, i, all, w, r, c, d, t;
  for (tries = 0; tries < 200; tries++) {
    g = []; for (i = 0; i < n; i++) g.push(new Array(n).fill("")); places = []; all = rng.shuffle(o.words.filter(function (x) { return x.length <= n; }));
    for (i = 0; i < all.length && places.length < k[1]; i++) { w = all[i]; for (t = 0; t < 80; t++) { d = rng.pick(k[2]); r = Math.floor(rng() * n); c = Math.floor(rng() * n); if (fits(g, w, r, c, d)) { for (var j = 0; j < w.length; j++) g[r + d[0] * j][c + d[1] * j] = w[j]; places.push({ w: w, r: r, c: c, d: d, found: false }); break; } } }
    if (places.length === k[1]) break;
  }
  for (r = 0; r < n; r++) for (c = 0; c < n; c++) if (!g[r][c]) g[r][c] = "ABCDEGHILMNOPRSTVWY".charAt(Math.floor(rng() * 19));
  return { k: "search", t: 0, n: n, g: g, places: places, r: 0, c: 0, mark: null, hints: 0, lines: [], over: false, force: o.force, level: o.level, title: o.title, last: "" };
}
function left(L) { return L.places.filter(function (p) { return !p.found; }); }
function spell(w) { return w.split("").join(", "); }
function panOf(L) { return L.n > 1 ? (L.c / (L.n - 1)) * 1.6 - 0.8 : 0; }
function wordsLeft(L) { var l = left(L); return l.length ? (l.length === 1 ? "One word left: " : l.length + " words left: ") + l.map(function (p) { return p.w.toLowerCase(); }).join(", ") + "." : "All words are found."; }
function between(L, a, b) { var dr = b[0] - a[0], dc = b[1] - a[1], m = Math.max(Math.abs(dr), Math.abs(dc)), s = ""; if (!m || (dr && dc && Math.abs(dr) !== Math.abs(dc))) return null; for (var i = 0; i <= m; i++) s += L.g[a[0] + dr / m * i][a[1] + dc / m * i]; return s; }
function searchKey(L, k) {
  var D = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] }[k], i, s, p, a;
  if (D) { var r = L.r + D[0], c = L.c + D[1]; if (r < 0 || c < 0 || r >= L.n || c >= L.n) return [snd("bump", panOf(L), 0.7), quick(L, "Edge. " + L.g[L.r][L.c])]; L.r = r; L.c = c; return [snd("tick", panOf(L), 0.5), quick(L, L.g[r][c])]; }
  if (k === "space") {
    if (!L.mark) { L.mark = [L.r, L.c]; return [snd("mark", panOf(L)), quick(L, "Start at " + L.g[L.r][L.c] + ". Go to the last letter, and press Space.")]; }
    a = L.mark; L.mark = null; if (a[0] === L.r && a[1] === L.c) return [quick(L, "The start is taken away.")];
    s = between(L, a, [L.r, L.c]); if (!s) return [snd("bad"), quick(L, "Not a straight line. Start again.")];
    p = left(L).filter(function (x) { return x.w === s || x.w === s.split("").reverse().join(""); })[0]; if (!p) return [snd("bad"), quick(L, s.split("").join(" ") + ": that is not one of the words.")];
    p.found = true; L.lines.push([a, [L.r, L.c]]); L.last = p.w; if (!left(L).length) { L.over = true; return [snd("sparkle"), quick(L, "You found " + p.w.toLowerCase() + ". That was the last one!")]; }
    return [snd("good", panOf(L)), quick(L, "You found " + p.w.toLowerCase() + "! " + wordsLeft(L))];
  }
  if (k === "w") return [quick(L, wordsLeft(L))];
  if (k === "r") return [quick(L, "Row " + (L.r + 1) + ", column " + (L.c + 1) + ", letter " + L.g[L.r][L.c] + "." + (L.mark ? " The start is at row " + (L.mark[0] + 1) + ", column " + (L.mark[1] + 1) + "." : ""))];
  if (k === "1") return [quick(L, "Row " + (L.r + 1) + ": " + spell(L.g[L.r].join("")) + ".")];
  if (k === "2") { s = ""; for (i = 0; i < L.n; i++) s += L.g[i][L.c]; return [quick(L, "Column " + (L.c + 1) + ": " + spell(s) + ".")]; }
  if (k === "h") { p = left(L)[0]; if (!p) return []; L.hints++; return [snd("page"), quick(L, "Hint: " + p.w.toLowerCase() + " begins in row " + (p.r + 1) + ", column " + (p.c + 1) + ", and goes " + wayOf(p.d) + ".")]; }
  return [];
}
function wayOf(d) { var a = d[0] > 0 ? "down" : d[0] < 0 ? "up" : "", b = d[1] > 0 ? "to the right" : d[1] < 0 ? "to the left" : ""; return a && b ? a + " and " + b : a || b; }
function toward(L, r, c) { return L.r < r ? "down" : L.r > r ? "up" : L.c < c ? "right" : L.c > c ? "left" : "space"; }

// ---- The dance and the flight: a sound from the left, the right, rising or falling, and you answer with that arrow ------------------
var TIME = { easy: 5, normal: 3, hard: 1.7 }, SIDE = { left: -0.85, right: 0.85, up: 0, down: 0 }, KEYNAME = { left: "Left", right: "Right", up: "Up", down: "Down" };
var CUES = {
  dance: { left: ["d_side", "A flute on your left: step to the left", "step"], right: ["d_side", "A flute on your right: step to the right", "step"], up: ["d_up", "Notes that climb: lift your love up", "lift"], down: ["d_down", "Notes that fall: dip your love low", "dip"] },
  flight: { left: ["g_ring", "A star ring on your left: lean to the left", "whoosh"], right: ["g_ring", "A star ring on your right: lean to the right", "whoosh"], up: ["g_peak", "A deep rumble: a mountain! Fly up", "whoosh"], down: ["g_geese", "Geese above you: dive down", "whoosh"] }
};
function moves(k, o) { var L = { k: k, t: 0, wait: 1.2, level: o.level || "easy", noRush: !!o.noRush, known: o.known || {}, n: o.n || 14, i: 0, cue: null, right: 0, streak: 0, best: 0, missed: 0, over: false, last: "", list: [] }, l = ["left", "right", "up", "down"]; for (var i = 0; i < L.n; i++) L.list.push(rng.pick(l)); return L; }
function limit(L) { return L.noRush ? Infinity : (TIME[L.level] || TIME.easy) * (1 - 0.35 * L.i / L.n); }
function cueSound(L) { return snd(CUES[L.k][L.cue][0], SIDE[L.cue]); }
function movesTick(L, dt, busy) {
  if (L.cue) {
    L.rep -= dt; if (!busy || !L.teach) L.at += dt;
    if (L.at > limit(L) * (L.teach ? 2 : 1)) { var c = L.cue; L.cue = null; L.missed++; L.streak = 0; L.wait = 0.9; L.last = "missed"; return [snd("bump", SIDE[c], 0.7), { status: "Missed: " + KEYNAME[c] + "." }]; }
    if (L.rep <= 0 && !busy) { L.rep = 1.4; return [cueSound(L)]; } return [];
  }
  if (busy) return []; L.wait -= dt; if (L.wait > 0) return []; if (L.i >= L.n) { L.over = true; return []; }
  L.cue = L.list[L.i++]; L.at = 0; L.rep = 1.4; var id = L.k + L.cue; L.teach = (L.known[id] || 0) < 2; L.known[id] = (L.known[id] || 0) + 1; L.last = KEYNAME[L.cue];
  return [cueSound(L)].concat(L.teach ? [say(CUES[L.k][L.cue][1] + ". Press " + KEYNAME[L.cue] + ".")] : []);
}
function movesKey(L, k) {
  if (k === "r") return [HUSH].concat(L.cue ? [cueSound(L), say(CUES[L.k][L.cue][1] + ".")] : [say("Listen. " + (L.n - L.i) + " more to come.")]);
  if (!SIDE.hasOwnProperty(k) || !L.cue) return [];
  if (k !== L.cue) { L.streak = 0; return [snd("bad", SIDE[k], 0.6)]; }
  var ev = [HUSH, snd(CUES[L.k][k][2], SIDE[k])]; L.cue = null; L.right++; L.streak++; L.best = Math.max(L.best, L.streak); L.wait = L.noRush ? 0.9 : 0.85 - 0.3 * L.i / L.n; L.last = L.streak + " in a row";
  if (L.streak === 5 || L.streak === 10) ev.push(snd("sparkle", 0, 0.7), { status: L.streak + " in a row!" }); return ev;
}

// ---- The moon harp: listen, and play it back. It gets one note longer each time ----------------------------------------------------------
var NOTES = ["left", "down", "up", "right"];
function harp(o) { return { k: "harp", t: 0, level: o.level || "easy", seq: [rng.pick(NOTES), rng.pick(NOTES)], phase: "show", i: 0, wait: 1, lives: 2, right: 0, over: false, last: "", lit: "", force: o.force }; }
function harpTick(L, dt, busy) {
  if (L.phase !== "show" || busy) return []; L.wait -= dt; if (L.wait > 0) return [];
  if (L.i >= L.seq.length) { L.phase = "play"; L.i = 0; L.lit = ""; L.last = "your turn"; return [snd("tick"), { status: "Your turn. " + L.seq.length + " notes." }]; }
  var n = L.seq[L.i++]; L.lit = n; L.last = "listen"; L.wait = { easy: 0.85, normal: 0.6, hard: 0.42 }[L.level] || 0.85; return [snd("h_" + n, SIDE[n] * 0.8)];
}
function harpKey(L, k) {
  if (k === "r") { if (L.phase === "play") { L.phase = "show"; L.i = 0; L.wait = 0.3; } return [HUSH]; }
  if (NOTES.indexOf(k) < 0) return []; if (L.phase !== "play") return [];
  L.lit = k; if (k !== L.seq[L.i]) { L.lives--; L.i = 0; if (!L.lives) { L.over = true; return [snd("bad")]; } L.phase = "show"; L.wait = 0.8; L.last = "listen again"; return [snd("bad"), say("Not quite. Listen once more. That was your second chance.")]; }
  var ev = [snd("h_" + k, SIDE[k] * 0.8)]; L.i++; if (L.i < L.seq.length) return ev;
  L.right = L.seq.length; if (L.right >= 16) { L.over = true; return ev; } L.seq.push(rng.pick(NOTES)); L.phase = "show"; L.i = 0; L.wait = 1.2; L.last = L.right + " notes!"; ev.push({ status: "Right! Now " + L.seq.length + " notes." }); return ev;
}

// ---- All of them -------------------------------------------------------------------------------------------------------------------------
function tick(L, dt, busy) { if (L.over || L.paused) return []; L.t += dt; return L.k === "search" ? [] : L.k === "harp" ? harpTick(L, dt, busy) : movesTick(L, dt, busy); }
function key(L, k) {
  if (L.over) return [];
  if (k === "p") { L.paused = !L.paused; return [HUSH, say(L.paused ? "Pause. Press P to go on." : "Go on.")]; } if (L.paused) return [say("Pause. Press P to go on.")];
  return L.k === "search" ? searchKey(L, k) : L.k === "harp" ? harpKey(L, k) : movesKey(L, k);
}
function buttons(L) {
  var a = [["Left", "left"], ["Up", "up"], ["Down", "down"], ["Right", "right"]];
  return L.k === "search" ? a.concat([["Space: mark the first or the last letter", "space"], ["W: words left", "w"], ["R: where am I", "r"], ["1: read this row", "1"], ["2: read this column", "2"], ["H: hint", "h"]]) : a.concat([[L.k === "harp" ? "R: play it again" : "R: what is it", "r"], ["P: pause", "p"]]);
}
function autoKey(L) {
  if (L.over || L.paused) return null; if (L.k === "harp") return L.phase === "play" ? L.seq[L.i] : null; if (L.k !== "search") return L.cue;
  var p = left(L)[0]; if (!p) return null; return L.mark ? toward(L, p.r + p.d[0] * (p.w.length - 1), p.c + p.d[1] * (p.w.length - 1)) : toward(L, p.r, p.c);
}
var HELP = {
  search: "Move over the letters with the arrow keys. Each letter is read to you. On the first letter of a word, press Space. Go to its last letter, and press Space again. W tells the words you still have to find. R tells where you are. 1 reads the whole row, and 2 the whole column. H gives a hint. Escape ends the game.",
  dance: "Listen to the music of the stars. A flute on your left: press Left. On your right: press Right. Notes that climb: press Up, and lift your love. Notes that fall: press Down, and dip your love low. R tells you what it is. Escape ends the dance.",
  flight: "You fly on Biscuit, the old dragon. A star ring chimes on your left or your right: press that arrow and catch it. A deep rumble is a mountain: press Up. Geese are above you: press Down. R tells you what it is. Escape lands the dragon.",
  harp: "The harp has four strings: Left is the lowest, then Down, then Up, and Right is the highest. Listen to the notes, and play them back. Every time, there is one more note. R plays it again. You have one second chance. Escape ends the game."
};
return { makeRng: makeRng, rng: rng, say: say, snd: snd, search: search, dance: function (o) { return moves("dance", o); }, flight: function (o) { return moves("flight", o); }, harp: harp, tick: tick, key: key, buttons: buttons, autoKey: autoKey, HELP: HELP, between: between };
})();
if (typeof module !== "undefined") module.exports = MVK;
