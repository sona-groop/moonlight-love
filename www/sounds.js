// SPDX-License-Identifier: AGPL-3.0-or-later
// Moonlight Love: the sounds. Every effect, every background and every tune is made here, by the game itself.
// All of it is uncompressed, at 48,000 samples a second in 24-bit stereo: nothing is squeezed into MP3 or OGG.
// The Linux app saves the sounds as WAV files; Windows and Android use Web Audio.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
"use strict";
function MoonlightLoveSounds() {
var RATE = 48000, PI2 = Math.PI * 2;
function buf(sec) { var n = Math.max(1, Math.ceil(sec * RATE)); return { l: new Float32Array(n), r: new Float32Array(n) }; }
var seed = 1;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
function noise() { return rnd() * 2 - 1; }
function put(b, i, v, pan) { if (i < 0 || i >= b.l.length) return; var p = pan || 0; b.l[i] += v * Math.min(1, 1 - p); b.r[i] += v * Math.min(1, 1 + p); }
function bandpass(f, q) {
  var b0, b2, a1, a2, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  var run = function (x) { var y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
  run.set = function (fr) { var w = PI2 * Math.min(fr, RATE * 0.45) / RATE, a = Math.sin(w) / (2 * q), a0 = 1 + a; b0 = a / a0; b2 = -a / a0; a1 = -2 * Math.cos(w) / a0; a2 = (1 - a) / a0; };
  run.set(f); return run;
}
function lowpass(f) { var k = 1 - Math.exp(-PI2 * f / RATE), y = 0; return function (x) { y += k * (x - y); return y; }; }
function highpass(f) { var lp = lowpass(f); return function (x) { return x - lp(x); }; }
function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
function at(t) { return Math.floor(t * RATE); }
function mix(a, b2, k, off) { var o0 = at(off || 0), n = Math.max(a.l.length, b2.l.length + o0), o = buf(n / RATE); for (var i = 0; i < n; i++) { o.l[i] = (a.l[i] || 0); o.r[i] = (a.r[i] || 0); } for (var j = 0; j < b2.l.length; j++) { o.l[j + o0] += b2.l[j] * k; o.r[j + o0] += b2.r[j] * k; } return o; }
function loopify(b, fade) { var n = b.l.length, f = at(fade); for (var i = 0; i < f; i++) { var k = i / f; b.l[i] = b.l[i] * k + b.l[n - f + i] * (1 - k); b.r[i] = b.r[i] * k + b.r[n - f + i] * (1 - k); } return { l: b.l.subarray(0, n - f), r: b.r.subarray(0, n - f) }; }

// ---- Building blocks ------------------------------------------------------------------------------------------
// A burst of filtered noise. shape(t 0..1) gives the loudness.
function burst(b, t0, dur, f, q, vol, pan, shape) { var bp = bandpass(f, q), s0 = at(t0), n = at(dur); for (var i = 0; i < n; i++) { var k = i / n; put(b, s0 + i, bp(noise()) * vol * (shape ? shape(k) : Math.exp(-k * 6)), pan); } }
function sweep(b, t0, dur, f0, f1, q, vol, pan) { var s0 = at(t0), n = at(dur), bp = bandpass(f0, q); for (var i = 0; i < n; i++) { var k = i / n; if (i % 64 === 0) bp.set(f0 + (f1 - f0) * k); put(b, s0 + i, bp(noise()) * Math.sin(Math.PI * k) * vol, pan); } }
function thump(b, t0, f, decay, vol, pan, noiseAmt) { var s0 = at(t0), n = at(Math.min(1.2, 6 / decay)), lp = lowpass(f * 4); for (var i = 0; i < n; i++) { var t = i / RATE; put(b, s0 + i, (Math.sin(PI2 * f * t * (1 - t * 0.6)) + lp(noise()) * (noiseAmt || 0.4)) * Math.exp(-t * decay) * vol, pan); } }
function click(b, t0, f, vol, pan, len) { var s0 = at(t0), n = at(len || 0.02), bp = bandpass(f, 2); for (var i = 0; i < n; i++) put(b, s0 + i, (bp(noise()) * 1.5 + noise() * 0.3) * Math.exp(-i / (n / 5)) * vol, pan); }
function tone(b, t0, dur, f, vol, pan, o) {
  o = o || {}; var s0 = at(t0), n = at(dur), ph = 0, f1 = o.to || f, atk = o.attack || 0.005, rel = o.release || 0.03;
  for (var i = 0; i < n; i++) {
    var t = i / RATE, k = i / n, fr = (o.exp ? f * Math.pow(f1 / f, k) : f + (f1 - f) * k) * (1 + (o.vib || 0) * Math.sin(PI2 * (o.vibRate || 6) * t));
    ph += PI2 * fr / RATE; var w = o.wave === "square" ? (Math.sin(ph) > 0 ? 0.6 : -0.6) : o.wave === "saw" ? ((ph / PI2) % 1) * 1.2 - 0.6 : o.wave === "tri" ? Math.asin(Math.sin(ph)) * 0.64 : Math.sin(ph);
    var e = Math.min(1, t / atk) * Math.min(1, (dur - t) / rel) * (o.decay ? Math.exp(-t * o.decay) : 1);
    put(b, s0 + i, w * e * vol, pan);
  }
}
// Instruments for the tunes.
function bell(b, t0, f, vol, pan, len) { var s0 = at(t0), n = at(len || 1.6); for (var i = 0; i < n; i++) { var t = i / RATE; put(b, s0 + i, (Math.sin(PI2 * f * t) * Math.exp(-t * 2.5) + 0.5 * Math.sin(PI2 * f * 2.76 * t) * Math.exp(-t * 5) + 0.3 * Math.sin(PI2 * f * 5.4 * t) * Math.exp(-t * 8)) * Math.min(1, i / 30) * vol, pan); } }
function box(b, t0, f, vol, pan) { var s0 = at(t0), n = at(1.2); for (var i = 0; i < n; i++) { var t = i / RATE; put(b, s0 + i, (Math.sin(PI2 * f * t) + 0.25 * Math.sin(PI2 * f * 4 * t) * Math.exp(-t * 12) + 0.1 * Math.sin(PI2 * f * 6.3 * t) * Math.exp(-t * 20)) * Math.exp(-t * 3.5) * Math.min(1, i / 20) * vol, pan); } }
function pluck(b, t0, f, vol, pan, dur, bright) {
  var N = Math.max(2, Math.round(RATE / f)), line = new Float32Array(N), s0 = at(t0), n = at(dur || 1.2), idx = 0, damp = bright || 0.5;
  for (var j = 0; j < N; j++) line[j] = noise();
  for (var i = 0; i < n; i++) { var a = line[idx], c = line[(idx + 1) % N]; line[idx] = (a * damp + c * (1 - damp)) * 0.996; put(b, s0 + i, a * vol * Math.min(1, (n - i) / 400), pan); idx = (idx + 1) % N; }
}
function piano(b, t0, f, vol, pan, dur) {
  var s0 = at(t0), n = at(dur || 1.4);
  for (var i = 0; i < n; i++) { var t = i / RATE, v = 0; for (var h = 1; h <= 6; h++) v += Math.sin(PI2 * f * h * (1 + 0.0004 * h * h) * t) * Math.exp(-t * (1.5 + h * 1.2)) / h; put(b, s0 + i, v * Math.min(1, i / 40) * Math.min(1, (n - i) / 600) * vol, pan); }
  click(b, t0, 2500, vol * 0.1, pan, 0.01);
}
function organ(b, t0, dur, f, vol, pan) { var s0 = at(t0), n = at(dur); for (var i = 0; i < n; i++) { var t = i / RATE, w = PI2 * f * t, e = Math.min(1, t / 0.02) * Math.min(1, (dur - t) / 0.05); put(b, s0 + i, (Math.sin(w) + 0.5 * Math.sin(2 * w) + 0.3 * Math.sin(3 * w) + 0.15 * Math.sin(4 * w)) * e * vol * 0.4, (pan || 0) + 0.2 * Math.sin(PI2 * 5 * t)); } }
function brass(b, t0, dur, f, vol, pan) { var s0 = at(t0), n = at(dur), y = 0, ph = 0; for (var i = 0; i < n; i++) { var t = i / RATE, e = Math.min(1, t / 0.04) * Math.min(1, (dur - t) / 0.06), fc = 400 + 3000 * Math.min(1, t / 0.08) * (0.6 + 0.4 * e), k = 1 - Math.exp(-PI2 * fc / RATE); ph += PI2 * f * (1 + 0.004 * Math.sin(PI2 * 5.5 * t)) / RATE; y += k * ((((ph / PI2) % 1) * 2 - 1) - y); put(b, s0 + i, y * e * vol, pan); } }
function marimba(b, t0, f, vol, pan) { var s0 = at(t0), n = at(0.6); for (var i = 0; i < n; i++) { var t = i / RATE; put(b, s0 + i, (Math.sin(PI2 * f * t) * Math.exp(-t * 7) + 0.3 * Math.sin(PI2 * f * 4 * t) * Math.exp(-t * 25)) * Math.min(1, i / 15) * vol, pan); } }
// Notes: [midi or [chord], beats, instrument]. Plays a tune.
function tune(notes, tempo, inst, vol, tail, pan) {
  var beat = 60 / tempo, total = 0; notes.forEach(function (x) { total += x[1]; });
  var b = buf(total * beat + (tail || 1)), t = 0;
  notes.forEach(function (x) {
    var ms = x[0] === null ? [] : Array.isArray(x[0]) ? x[0] : [x[0]], d = x[1] * beat, ins = x[2] || inst;
    ms.forEach(function (m) { var f = mtof(m), v = vol / Math.sqrt(ms.length);
      if (ins === "bell") bell(b, t, f, v * 0.5, pan); else if (ins === "box") box(b, t, f, v * 0.5, pan); else if (ins === "pluck") pluck(b, t, f, v * 0.5, pan, Math.max(0.6, d * 1.5)); else if (ins === "harp") pluck(b, t, f, v * 0.45, pan, 1.6, 0.35);
      else if (ins === "piano") piano(b, t, f, v * 0.5, pan, Math.max(0.5, d * 1.3)); else if (ins === "organ") organ(b, t, d * 0.95, f, v, pan); else if (ins === "brass") brass(b, t, d * 0.92, f, v * 0.35, pan);
      else if (ins === "marimba") marimba(b, t, f, v * 0.6, pan);
      else if (ins === "bassoon") tone(b, t, d * 0.7, f, v * 0.3, pan, { wave: "square", release: 0.04 }); else tone(b, t, d * 0.9, f, v * 0.4, pan); });
    t += d;
  });
  return b;
}
// A voice-like sound: a buzzing source shaped by the mouth (formants). Used for the wolf, the geese, the laugh and the
// baby. vowel: [F1, F2, F3].
var VOW = { a: [800, 1200, 2500], e: [450, 1900, 2600], i: [300, 2300, 3000], o: [500, 850, 2400], u: [350, 750, 2300], m: [260, 1100, 2300], uh: [600, 1300, 2400] };
function voice(b, t0, dur, f0, vowel, vol, pan, o) {
  o = o || {}; var V = VOW[vowel] || vowel, s0 = at(t0), n = at(dur), ph = 0, f1 = o.to || f0;
  var F = V.map(function (f, k) { return bandpass(f * (o.size || 1), k === 0 ? 5 : 8); }), g = [1, 0.6, 0.3], h = highpass(150);
  for (var i = 0; i < n; i++) {
    var t = i / RATE, k = i / n, fr = (f0 + (f1 - f0) * k) * (1 + (o.vib || 0.01) * Math.sin(PI2 * 5.5 * t)), e = Math.min(1, t / (o.attack || 0.03)) * Math.min(1, (dur - t) / (o.release || 0.05));
    ph += fr / RATE; var src = (ph % 1) * 2 - 1, br = noise() * (o.breath || 0.08);
    if (o.flutter) src *= 0.6 + 0.4 * Math.sin(PI2 * o.flutter * t);
    var v = 0; for (var j = 0; j < 3; j++) v += F[j](src + br) * g[j];
    put(b, s0 + i, h(v) * e * vol, pan);
  }
}
function glass(b, t0, f, vol, pan) { var s0 = at(t0), n = at(0.7); for (var i = 0; i < n; i++) { var t = i / RATE; put(b, s0 + i, (Math.sin(PI2 * f * t) + 0.6 * Math.sin(PI2 * f * 2.32 * t) * Math.exp(-t * 8) + 0.4 * Math.sin(PI2 * f * 3.9 * t) * Math.exp(-t * 14)) * Math.exp(-t * 6) * vol, pan); } click(b, t0, f * 1.5, vol * 0.4, pan, 0.005); }
function bubbles(dur, vol) { var b = buf(dur); for (var t = 0; t < dur - 0.1; t += 0.03 + rnd() * 0.09) { var f = 300 + rnd() * 900; tone(b, t, 0.04 + rnd() * 0.04, f, vol * (0.4 + rnd() * 0.6), rnd() - 0.5, { to: f * 2.2, exp: true, attack: 0.002, release: 0.01 }); } var lp = lowpass(200); for (var i = 0; i < b.l.length; i++) put(b, i, lp(noise()) * vol * 0.8, 0); return b; }
function chirps(b, t0, dur, vol) { for (var t = t0; t < t0 + dur; t += 0.5 + rnd() * 0.4) { var f = 4200 + rnd() * 500, p = rnd() * 1.6 - 0.8; for (var k = 0; k < 3; k++) tone(b, t + k * 0.05, 0.03, f, vol, p, { attack: 0.003, release: 0.01 }); } }
function roomTone(b, vol, f) { var lp = lowpass(f || 300); for (var i = 0; i < b.l.length; i++) { var v = lp(noise()) * vol; b.l[i] += v; b.r[i] += lp(noise()) * vol; } }
function chime(notes, vol) { var b = buf(notes.length * 0.12 + 1.5); notes.forEach(function (m, k) { bell(b, k * 0.12, mtof(m), vol || 0.4, 0); }); return b; }

// ---- Moonlight Love ------------------------------------------------------------------------------------------
function fade(b, a, r) { var n = b.l.length; for (var i = 0; i < n; i++) { var k = Math.min(1, i / at(a)) * Math.min(1, (n - i) / at(r)); b.l[i] *= k; b.r[i] *= k; } return b; }
function rainy(dur, vol) { var b = buf(dur), hp = highpass(1800), hr = highpass(1500); for (var i = 0; i < b.l.length; i++) { b.l[i] = hp(noise()) * vol; b.r[i] = hr(noise()) * vol; } for (var k = 0; k < dur * 60; k++) click(b, rnd() * dur, 1500 + rnd() * 4000, vol, rnd() * 2 - 1, 0.01); return b; }
function windy(dur, vol, f0) { var b = buf(dur), bp = bandpass(f0, 1.5), lp = lowpass(500); for (var i = 0; i < b.l.length; i++) { var t = i / RATE; if (i % 64 === 0) bp.set(f0 * (1 + 0.5 * Math.sin(t * 1.1) + 0.2 * Math.sin(t * 2.7))); var v = (bp(noise()) * 1.2 + lp(noise()) * 0.7) * vol * (0.6 + 0.4 * Math.sin(t * 0.9 + 1)); put(b, i, v, 0.4 * Math.sin(t * 0.7)); } return b; }
function stream(dur, vol) { var b = buf(dur), a = bandpass(700, 0.6), c = bandpass(900, 0.6); for (var i = 0; i < b.l.length; i++) { b.l[i] = a(noise()) * vol * 0.4; b.r[i] = c(noise()) * vol * 0.4; } for (var t = 0; t < dur - 0.1; t += 0.015 + rnd() * 0.06) { var f = 350 + rnd() * 900; tone(b, t, 0.03 + rnd() * 0.05, f, vol * (0.1 + rnd() * 0.3), rnd() * 1.4 - 0.7, { to: f * 1.8, exp: true, attack: 0.002, release: 0.01 }); } return b; }
function bird(b, t, kind, vol, pan) {
  var k, f; if (kind === 0) for (k = 0; k < 5; k++) { f = 2300 + rnd() * 1500; tone(b, t + k * 0.17, 0.13, f, vol, pan, { to: f * (0.8 + rnd() * 0.5), attack: 0.015, release: 0.03, vib: 0.02, vibRate: 22 }); }
  else if (kind === 1) { tone(b, t, 0.32, 3900, vol, pan, { attack: 0.03, release: 0.06 }); tone(b, t + 0.4, 0.42, 3350, vol, pan, { attack: 0.03, release: 0.08 }); }
  else for (k = 0; k < 13; k++) tone(b, t + k * 0.055, 0.035, 4500 - k * 45, vol, pan, { to: 5000, attack: 0.004, release: 0.01 });
}
function birds(b, dur, vol, many) { for (var k = 0; k < many; k++) bird(b, (k + rnd() * 0.7) * (dur - 1.2) / many, Math.floor(rnd() * 3), vol * (0.4 + rnd() * 0.6), rnd() * 1.8 - 0.9); return b; }
function rustle(b, t, dur, vol, pan) { for (var k = 0; k < dur * 60; k++) click(b, t + rnd() * dur, 2500 + rnd() * 4500, vol * (0.3 + rnd() * 0.7), pan + rnd() * 0.2 - 0.1, 0.012); burst(b, t, dur, 4200, 0.5, vol * 0.4, pan, function (x) { return Math.sin(Math.PI * x); }); }
function splash(b, t, vol, pan) { burst(b, t, 0.5, 900, 0.6, vol, pan, function (x) { return Math.exp(-x * 4); }); burst(b, t, 0.35, 3000, 0.7, vol * 0.6, pan); for (var k = 0; k < 16; k++) { var f = 700 + rnd() * 1400; tone(b, t + 0.1 + rnd() * 0.8, 0.04, f, vol * 0.15, pan, { to: f * 2, exp: true, attack: 0.001, release: 0.01 }); } }
function fire(b, vol) { var d = b.l.length / RATE; for (var k = 0; k < d * 9; k++) click(b, rnd() * (d - 0.1), 900 + rnd() * 3200, vol * (0.2 + rnd() * rnd()), rnd() * 0.8 - 0.4, 0.014); roomTone(b, vol * 1.6, 150); return b; }
function murmur(b, n, vol) { var d = b.l.length / RATE; for (var k = 0; k < n; k++) { var f = 105 + rnd() * 120; voice(b, rnd() * (d - 0.5), 0.12 + rnd() * 0.22, f, ["a", "e", "o", "uh"][Math.floor(rnd() * 4)], vol, rnd() * 1.8 - 0.9, { to: f * 0.9, breath: 0.2 }); } return b; }
function pad(b, t0, dur, notes, vol) { notes.forEach(function (m, k) { tone(b, t0, dur, mtof(m), vol, k * 0.5 - 0.5, { wave: "tri", attack: dur * 0.35, release: dur * 0.4, vib: 0.003, vibRate: 4.5 }); }); }
function bellsRing(dur, vol) { var b = buf(dur + 2.5), l = [79, 76, 74, 72, 67], t = 0, k = 0; while (t < dur) { bell(b, t, mtof(l[k % 5]), vol, k % 2 ? 0.4 : -0.4, 2.4); t += 0.27 + (k % 5 === 4 ? 0.27 : 0); k++; } return b; }
// The love theme, in three-four time. Original.
var LOVE = [[76, 2], [74, 1], [72, 2], [67, 1], [69, 1], [72, 1], [76, 1], [74, 3], [74, 2], [72, 1], [71, 2], [67, 1], [65, 1], [69, 1], [74, 1], [72, 3], [76, 2], [77, 1], [79, 2], [76, 1], [81, 1], [79, 1], [77, 1], [76, 3], [74, 1], [76, 1], [77, 1], [76, 2], [69, 1], [71, 1], [74, 1], [71, 1], [72, 3]];
var UNDER = [48, 52, 53, 55, 55, 55, 50, 48, 48, 52, 53, 48, 50, 45, 55, 48], TRIADS = { 48: [60, 64], 52: [59, 64], 53: [60, 65], 55: [59, 65], 50: [57, 62], 45: [60, 64] };
function under() { var o = []; UNDER.forEach(function (r) { o.push([r, 1], [TRIADS[r], 1], [TRIADS[r], 1]); }); return o; }
function loveTune(tempo, lead, soft) { return mix(tune(LOVE, tempo, lead, soft ? 0.9 : 1.1, 2, 0.15), tune(under(), tempo, "harp", 0.9, 1.5, -0.25), soft ? 0.7 : 0.8); }
var M = {
  click: function () { var b = buf(0.06); click(b, 0, 1800, 0.6, 0, 0.02); return b; },
  tick: function () { var b = buf(0.12); click(b, 0, 2200, 0.8, 0, 0.03); tone(b, 0, 0.06, 1100, 0.3, 0, { decay: 40 }); return b; },
  mark: function () { var b = buf(0.6); bell(b, 0, 1318, 0.5, 0, 0.5); return b; },
  good: function () { return chime([76, 81], 0.5); },
  bad: function () { var b = buf(0.5); marimba(b, 0, mtof(52), 0.8, 0); marimba(b, 0.14, mtof(48), 0.8, 0); return b; },
  bump: function () { var b = buf(0.4); thump(b, 0, 80, 18, 1, 0, 0.7); return b; },
  sparkle: function () { var b = buf(1.8); [72, 76, 79, 84, 88, 91, 96].forEach(function (m, k) { box(b, k * 0.07, mtof(m), 0.5, k * 0.2 - 0.6); }); return b; },
  page: function () { var b = buf(0.4); sweep(b, 0, 0.3, 1800, 4200, 0.7, 0.6, 0.2); return b; },
  cash: function () { var b = buf(1.3); thump(b, 0, 130, 30, 0.6, 0, 0.8); bell(b, 0.12, 2093, 0.5, 0.1, 1); glass(b, 0.3, 3700, 0.2, 0.2); glass(b, 0.38, 4100, 0.2, -0.1); return b; },
  badge: function () { return chime([72, 76, 79, 84], 0.5); },
  fanfare: function () { return tune([[[60, 67, 72], 0.5], [[60, 67, 72], 0.25], [[64, 72, 76], 0.75], [[62, 71, 74], 0.5], [[64, 72, 79], 2]], 130, "brass", 1.6, 0.8); },
  hearts: function () { var b = buf(1.8); [67, 72, 76, 79].forEach(function (m, k) { pluck(b, k * 0.11, mtof(m), 0.8, k * 0.2 - 0.3, 1.4, 0.4); }); return b; },
  kiss: function () { var b = buf(0.5); burst(b, 0, 0.05, 1400, 2, 0.5, 0); sweep(b, 0.05, 0.12, 1700, 3400, 4, 0.9, 0); click(b, 0.17, 2600, 1, 0, 0.02); return b; },
  heartbeat: function () { var b = buf(2.6); [0, 0.85, 1.7].forEach(function (t) { thump(b, t, 62, 16, 1, 0, 0.15); thump(b, t + 0.24, 52, 18, 0.75, 0, 0.15); }); return b; },
  laugh: function () { var b = buf(1.4); [0, 0.17, 0.34, 0.5, 0.65].forEach(function (t, k) { voice(b, t, 0.12, 330 - k * 22, "a", 0.8 - k * 0.1, 0, { to: 250 - k * 18, breath: 0.35 }); }); return b; },
  door: function () { var b = buf(1.3); for (var k = 0; k < 26; k++) tone(b, k * 0.02, 0.025, 210 + k * 6 + rnd() * 40, 0.16, 0, { wave: "saw", attack: 0.004, release: 0.008 }); thump(b, 0.6, 95, 18, 0.9, 0, 0.7); click(b, 0.95, 2400, 0.8, 0.1, 0.03); return b; },
  candle: function () { var b = buf(0.7); burst(b, 0, 0.5, 1100, 0.5, 0.9, 0, function (x) { return Math.sin(Math.PI * Math.min(1, x * 1.3)) * (1 - x); }); return b; },
  glasses: function () { var b = buf(1.1); glass(b, 0, 2500, 0.7, -0.2); glass(b, 0.03, 2790, 0.6, 0.2); return b; },
  gift: function () { var b = buf(1.6); rustle(b, 0, 0.5, 0.5, 0); return mix(b, chime([74, 79, 83], 0.4), 0.9, 0.45); },
  magic: function () { var b = buf(1.9); sweep(b, 0, 0.8, 800, 6000, 3, 0.5, 0); for (var k = 0; k < 14; k++) box(b, 0.2 + k * 0.07, mtof(84 + (k * 5) % 17), 0.3, rnd() * 1.6 - 0.8); return b; },
  dragon: function () { var b = buf(2.2); voice(b, 0, 1.5, 62, "o", 1, 0, { to: 48, breath: 0.6, flutter: 21, attack: 0.15, release: 0.5, size: 0.7 }); [0.2, 0.9, 1.6].forEach(function (t) { sweep(b, t, 0.45, 260, 90, 0.8, 0.9, 0); }); return b; },
  ember: function () { var b = buf(0.8); voice(b, 0, 0.16, 520, "i", 0.7, 0, { to: 800 }); voice(b, 0.2, 0.22, 640, "e", 0.7, 0, { to: 980 }); return b; },
  bells: function () { return bellsRing(3.2, 0.5); },
  boom: function () { var b = buf(2.6); [0, 0.55, 1].forEach(function (t, k) { var p = k * 0.7 - 0.7; tone(b, t, 0.3, 500, 0.15, p, { to: 1700, exp: true }); thump(b, t + 0.32, 58, 7, 0.9, p, 0.9); for (var q = 0; q < 26; q++) click(b, t + 0.4 + rnd() * 0.8, 3000 + rnd() * 4000, 0.4 * rnd(), p + rnd() * 0.6 - 0.3, 0.02); }); return b; },
  baby: function () { var b = buf(1.7); [0, 0.55, 1.1].forEach(function (t, k) { voice(b, t, 0.42, 430 + k * 25, "a", 0.8, 0, { to: 360, vib: 0.03, attack: 0.05, release: 0.12, size: 1.35 }); }); return b; },
  tiny1: function () { return tiny(1); }, tiny2: function () { return tiny(2); }, tiny3: function () { return tiny(3); }, tiny4: function () { return tiny(4); },
  birds: function () { return birds(buf(3), 3, 0.5, 4); },
  // For the pairs
  owl: function () { var b = buf(1.5); tone(b, 0, 0.32, 392, 0.8, 0, { attack: 0.06, release: 0.12 }); tone(b, 0.5, 0.75, 370, 0.8, 0, { attack: 0.06, release: 0.25, vib: 0.02 }); return b; },
  harp: function () { var b = buf(2.4); [60, 64, 67, 71, 72, 76, 79, 84].forEach(function (m, k) { pluck(b, k * 0.1, mtof(m), 0.7, k * 0.2 - 0.7, 1.6, 0.35); }); return b; },
  horse: function () { var b = buf(1.7); [0, 0.13, 0.26, 0.56, 0.69, 0.82, 1.12, 1.25, 1.38].forEach(function (t, k) { thump(b, t, 230 - (k % 3) * 40, 44, 0.8, k * 0.15 - 0.6, 0.6); click(b, t, 1200, 0.5, k * 0.15 - 0.6, 0.02); }); return b; },
  rain: function () { return fade(rainy(1.8, 0.4), 0.2, 0.5); },
  sword: function () { var b = buf(1.5); sweep(b, 0, 0.3, 2500, 7000, 2, 0.6, 0); [3100, 4370, 5230].forEach(function (f) { tone(b, 0.3, 1.1, f, 0.3, 0, { decay: 4, attack: 0.001 }); }); click(b, 0.3, 4000, 1, 0, 0.02); return b; },
  wolf: function () { var b = buf(2); voice(b, 0, 0.5, 300, "u", 0.8, 0, { to: 520, attack: 0.1, release: 0.02 }); voice(b, 0.48, 1.4, 520, "o", 0.8, 0, { to: 400, vib: 0.02, attack: 0.02, release: 0.5 }); return b; },
  // The dance and the flight. Side sounds are made in the middle; the game puts them left or right.
  d_side: function () { var b = buf(0.8); tone(b, 0, 0.3, 784, 0.6, 0, { attack: 0.03, release: 0.08, vib: 0.01 }); tone(b, 0.24, 0.45, 1046, 0.6, 0, { attack: 0.03, release: 0.2, vib: 0.012 }); return b; },
  d_up: function () { var b = buf(1.2); [60, 64, 67, 72, 76, 79].forEach(function (m, k) { pluck(b, k * 0.075, mtof(m), 0.9, 0, 0.8, 0.45); }); return b; },
  d_down: function () { var b = buf(1.2); [79, 74, 69, 65, 60, 55].forEach(function (m, k) { pluck(b, k * 0.075, mtof(m), 0.9, 0, 0.8, 0.45); }); return b; },
  step: function () { var b = buf(0.4); thump(b, 0, 120, 30, 0.6, 0, 0.5); rustle(b, 0, 0.2, 0.35, 0); return b; },
  lift: function () { var b = buf(0.8); sweep(b, 0, 0.5, 600, 2600, 0.9, 0.7, 0); bell(b, 0.3, 1568, 0.3, 0, 0.5); return b; },
  dip: function () { var b = buf(0.8); sweep(b, 0, 0.5, 2400, 500, 0.9, 0.7, 0); thump(b, 0.4, 85, 20, 0.5, 0, 0.3); return b; },
  g_ring: function () { var b = buf(0.9); [84, 88, 91, 96].forEach(function (m, k) { bell(b, k * 0.06, mtof(m), 0.4, 0, 0.7); }); return b; },
  g_peak: function () { var b = buf(1.1), lp = lowpass(120); for (var i = 0; i < b.l.length; i++) { var t = i / RATE; put(b, i, lp(noise()) * 5 * Math.min(1, t * 6) * Math.min(1, (1.1 - t) * 3), 0); } tone(b, 0, 1, 55, 0.5, 0, { attack: 0.1, release: 0.4 }); return b; },
  g_geese: function () { var b = buf(1); [0, 0.22, 0.5, 0.72].forEach(function (t, k) { voice(b, t, 0.15, 480 + (k % 2) * 90, "e", 0.8, 0, { to: 400, breath: 0.3 }); }); return b; },
  whoosh: function () { var b = buf(0.7); sweep(b, 0, 0.6, 500, 1800, 0.8, 0.9, 0); return b; },
  h_left: function () { return string(55); }, h_down: function () { return string(60); }, h_up: function () { return string(64); }, h_right: function () { return string(72); },
  // Music, all original
  theme: function () { return loveTune(104, "harp", false); },
  lullaby: function () { return tune([[79, 2], [76, 1], [79, 2], [76, 1], [81, 1], [79, 1], [76, 1], [74, 3], [77, 2], [74, 1], [77, 2], [74, 1], [79, 1], [77, 1], [74, 1], [72, 3]], 92, "box", 1.1, 2); },
  march: function () { var b = mix(tune([[[60, 64, 67], 1.5], [[62, 65, 71], 0.5], [[64, 67, 72], 2], [[64, 67, 72], 1], [[65, 69, 74], 1], [[67, 72, 76], 2], [[69, 72, 77], 1.5], [[67, 72, 76], 0.5], [[65, 71, 74], 1], [[62, 67, 71], 1], [[64, 67, 72], 3]], 96, "organ", 1.4, 1.5), tune([[36, 4], [36, 2], [43, 2], [41, 2], [43, 2], [36, 3]], 96, "organ", 1.2, 1.5), 0.8); return mix(b, bellsRing(3, 0.35), 0.7, 5); },
  // Places, looped
  amb_garden: function () { var b = buf(12); roomTone(b, 0.12, 220); chirps(b, 0, 10.8, 0.05); chirps(b, 0.27, 10.4, 0.035); tone(b, 5, 0.3, 392, 0.05, -0.7, { attack: 0.06, release: 0.12 }); tone(b, 5.45, 0.7, 370, 0.05, -0.7, { attack: 0.06, release: 0.2 }); return loopify(b, 1); },
  amb_tavern: function () { var b = fire(murmur(buf(12), 44, 0.12), 0.2); for (var k = 0; k < 7; k++) glass(b, rnd() * 11, 2500 + rnd() * 1500, 0.05, rnd() * 1.6 - 0.8); pluckLine(b, 0.05); return loopify(b, 1); },
  amb_home: function () { return loopify(fire(buf(10), 0.35), 1); },
  amb_water: function () { var b = stream(12, 0.3); chirps(b, 0.5, 10, 0.02); return loopify(b, 1); },
  amb_forest: function () { var b = windy(13, 0.16, 420); chirps(b, 0, 11.5, 0.03); birds(b, 13, 0.06, 5); return loopify(b, 1); },
  amb_sky: function () { return loopify(windy(13, 0.3, 520), 1); },
  amb_sea: function () { var b = buf(13), a = lowpass(900), c = lowpass(800); for (var i = 0; i < b.l.length; i++) { var t = i / RATE, w = Math.pow(0.5 + 0.5 * Math.sin(PI2 * t / 6), 2) * 0.9 + 0.1; b.l[i] = a(noise()) * w; b.r[i] = c(noise()) * w * (0.8 + 0.2 * Math.sin(t)); } return loopify(b, 1); },
  // Behind the bedroom door: a low fire, soft slow chords, now and then one string.
  amb_bedroom: function () { var b = fire(buf(17), 0.16); [[48, 55, 64], [45, 52, 60], [41, 53, 57], [43, 50, 59]].forEach(function (n, k) { pad(b, k * 4, 5, n, 0.12); pluck(b, k * 4 + 1.5, mtof(n[2] + 12), 0.12, 0.3, 1.6, 0.3); pluck(b, k * 4 + 2.6, mtof(n[1] + 12), 0.1, -0.3, 1.6, 0.3); }); return loopify(b, 1); },
  amb_waltz: function () { var b = loveTune(120, "bell", true), n = at(24); return { l: b.l.subarray(0, n), r: b.r.subarray(0, n) }; },
  amb_hall: function () { var b = murmur(buf(11), 16, 0.05); roomTone(b, 0.2, 300); for (var k = 0; k < 9; k++) box(b, rnd() * 9, mtof([72, 74, 76, 79, 81][Math.floor(rnd() * 5)]), 0.06, rnd() * 1.6 - 0.8); return loopify(b, 1); }
};
function string(m) { var b = buf(1.7); pluck(b, 0, mtof(m), 1, 0, 1.6, 0.4); box(b, 0, mtof(m), 0.25, 0); return b; }
function tiny(n) { var b = buf(3); for (var k = 0; k < n; k++) for (var t = k * 0.11; t < 2.7; t += 0.42 + k * 0.017) { thump(b, t, 105 + k * 26, 34, 0.7, n > 1 ? k / (n - 1) * 1.6 - 0.8 : 0, 0.1); thump(b, t + 0.13, 90 + k * 24, 38, 0.45, n > 1 ? k / (n - 1) * 1.6 - 0.8 : 0, 0.1); } return b; }
function pluckLine(b, vol) { [62, 65, 69, 67, 65, 62, 60, 62, 65, 69, 72, 69, 67, 65, 62, 62].forEach(function (m, k) { pluck(b, 0.6 + k * 0.62, mtof(m), vol * 2, 0.5, 1, 0.5); }); }
var SOUND_NAMES = Object.keys(M);
var LEVEL = { click: 0.3, tick: 0.35, mark: 0.4, good: 0.55, bad: 0.45, bump: 0.5, cash: 0.5, page: 0.3, badge: 0.6, hearts: 0.5, kiss: 0.5, theme: 0.5, lullaby: 0.45, step: 0.35, dragon: 0.6, baby: 0.4, ember: 0.4, boom: 0.6,
  amb_garden: 0.14, amb_tavern: 0.16, amb_home: 0.15, amb_water: 0.15, amb_forest: 0.16, amb_sky: 0.14, amb_sea: 0.18, amb_bedroom: 0.17, amb_waltz: 0.2, amb_hall: 0.13 };
// For the sound list: [sound, what it means, left or right]
var GUIDE = [["d_side", "Dance: a flute, here on the left. Press Left", -0.85], ["d_side", "Dance: a flute, here on the right. Press Right", 0.85], ["d_up", "Dance: notes that climb. Press Up"], ["d_down", "Dance: notes that fall. Press Down"], ["g_ring", "Flight: a star ring, here on the left. Press Left", -0.85], ["g_ring", "Flight: a star ring, here on the right. Press Right", 0.85], ["g_peak", "Flight: a mountain. Press Up"], ["g_geese", "Flight: geese above you. Press Down"],
  ["h_left", "Moon harp: the string Left, the lowest"], ["h_down", "Moon harp: the string Down"], ["h_up", "Moon harp: the string Up"], ["h_right", "Moon harp: the string Right, the highest"], ["mark", "Word search: the first letter is marked"], ["hearts", "Your love grows"], ["cash", "Coins"], ["badge", "You earned a badge"], ["bad", "Not right"]];

function normalize(b, peak) { var m = 0; for (var i = 0; i < b.l.length; i++) m = Math.max(m, Math.abs(b.l[i]), Math.abs(b.r[i])); if (m > 0) { var k = peak / m; for (var j = 0; j < b.l.length; j++) { b.l[j] *= k; b.r[j] *= k; } } return b; }
function make(name) { seed = 12345 + name.length * 977 + name.charCodeAt(0) * 31; return normalize((M[name] || M.click)(), LEVEL[name] || 0.6); }
function wavBytes(b) {
  var n = b.l.length, out = new Uint8Array(44 + n * 6), v = new DataView(out.buffer);
  var w = function (o, s) { for (var i = 0; i < s.length; i++) out[o + i] = s.charCodeAt(i); };
  w(0, "RIFF"); v.setUint32(4, 36 + n * 6, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 6, true); v.setUint16(32, 6, true); v.setUint16(34, 24, true); w(36, "data"); v.setUint32(40, n * 6, true);
  for (var i = 0, o = 44; i < n; i++) for (var c = 0; c < 2; c++) { var x = Math.max(-1, Math.min(1, (c ? b.r : b.l)[i])), s = Math.round(x * 8388607); if (s < 0) s += 16777216; out[o++] = s & 255; out[o++] = (s >> 8) & 255; out[o++] = (s >> 16) & 255; }
  return out;
}
var LOOPS = SOUND_NAMES.filter(function (n) { return /^amb_/.test(n); }), LOOP_SECONDS = { amb_garden: 11, amb_tavern: 11, amb_home: 9, amb_water: 11, amb_forest: 12, amb_sky: 12, amb_sea: 12, amb_bedroom: 16, amb_waltz: 24, amb_hall: 10 };
return { RATE: RATE, SOUND_NAMES: SOUND_NAMES, LOOPS: LOOPS, LOOP_SECONDS: LOOP_SECONDS, GUIDE: GUIDE, make: make, wavBytes: wavBytes };
}
var MVS = MoonlightLoveSounds();
if (typeof module !== "undefined") module.exports = MVS;
