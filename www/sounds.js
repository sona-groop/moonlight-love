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
// ---- The big box of sound effects -------------------------------------------------------------------------------------------------
function creak(b, t0, dur, f0, f1, vol, pan) { var n = Math.floor(dur / 0.022); for (var k = 0; k < n; k++) { var f = f0 + (f1 - f0) * k / n + rnd() * 25; tone(b, t0 + k * 0.022, 0.024, f, vol * (0.5 + rnd() * 0.5), pan, { wave: "saw", attack: 0.003, release: 0.008 }); } }
function steps(b, l, f, vol) { l.forEach(function (t, k) { thump(b, t, f, 34, vol, k % 2 ? 0.25 : -0.25, 0.6); click(b, t + 0.05, 1400, vol * 0.4, k % 2 ? 0.25 : -0.25, 0.02); }); }
function claps(b, t0, dur, many, vol) { for (var k = 0; k < many; k++) { var t = t0 + rnd() * dur, e = Math.min(1, (t - t0) * 4 + 0.2) * Math.min(1, (t0 + dur - t) * 1.5 + 0.1); burst(b, t, 0.03, 900 + rnd() * 1400, 1.2, vol * e * (0.4 + rnd() * 0.6), rnd() * 1.8 - 0.9); } }
function cheers(b, t0, dur, many, vol) { for (var k = 0; k < many; k++) voice(b, t0 + rnd() * 0.3, dur * (0.6 + rnd() * 0.35), 150 + rnd() * 260, ["a", "e", "o"][k % 3], vol, rnd() * 1.8 - 0.9, { to: 170 + rnd() * 300, breath: 0.4, attack: 0.12, release: 0.5, vib: 0.03 }); }
function breathe(b, t0, dur, f0, f1, vol, pan) { var bp = bandpass(f0, 0.9), hp = highpass(300), s0 = at(t0), n = at(dur); for (var i = 0; i < n; i++) { var k = i / n; if (i % 64 === 0) bp.set(f0 + (f1 - f0) * k); put(b, s0 + i, hp(bp(noise())) * Math.pow(Math.sin(Math.PI * k), 1.4) * vol, pan); } }
function drum(b, t, f, vol, pan) { thump(b, t, f, 14, vol, pan, 0.25); click(b, t, f * 9, vol * 0.4, pan, 0.012); }
function snare(b, t, vol, pan) { thump(b, t, 185, 34, vol * 0.6, pan, 0.3); burst(b, t, 0.14, 3600, 0.5, vol, pan); }
function cymbal(b, t, vol, pan, len) { var hp = highpass(5000), s0 = at(t), n = at(len || 1.6); for (var i = 0; i < n; i++) { var k = i / RATE; put(b, s0 + i, (hp(noise()) + 0.12 * Math.sin(PI2 * 5230 * k) + 0.1 * Math.sin(PI2 * 7411 * k)) * Math.exp(-k * 3) * vol, pan); } }
function fiddle(b, t0, dur, f, vol, pan) { var y = lowpass(3200), s0 = at(t0), n = at(dur), ph = 0; for (var i = 0; i < n; i++) { var t = i / RATE; ph += f * (1 + 0.006 * Math.sin(PI2 * 5.8 * t)) / RATE; put(b, s0 + i, y((ph % 1) * 2 - 1 + noise() * 0.06) * Math.min(1, t / 0.05) * Math.min(1, (dur - t) / 0.06) * vol, pan); } }
function knocks(b, l, f, vol) { l.forEach(function (t) { thump(b, t, f, 40, vol, 0, 0.5); click(b, t, f * 6, vol * 0.7, 0, 0.012); }); }
function waves(dur, vol, slow) { var b = buf(dur), a = lowpass(1000), c = lowpass(850); for (var i = 0; i < b.l.length; i++) { var t = i / RATE, w = Math.pow(Math.sin(Math.PI * Math.min(1, t / slow) ), 1.6); b.l[i] = a(noise()) * w * vol; b.r[i] = c(noise()) * w * vol; } return b; }
function cluck(b, t, f, vol, pan) { voice(b, t, 0.1, f, "uh", vol, pan, { to: f * 0.75, breath: 0.3, size: 1.3 }); }
Object.assign(M, {
  // Nature and animals
  splash: function () { var b = buf(1.5); splash(b, 0, 1, 0); return b; },
  drips: function () { var b = buf(2); [0, 0.55, 0.9, 1.5].forEach(function (t, k) { tone(b, t, 0.09, 620 + k * 90, 0.7, k * 0.4 - 0.6, { to: 1500 + k * 80, exp: true, attack: 0.002, release: 0.03 }); }); return b; },
  wave: function () { return waves(3.2, 1, 3.2); },
  wind: function () { return fade(windy(2.8, 0.6, 430), 0.6, 1); },
  thunder: function () { var b = buf(3.4), lp = lowpass(170), l2 = lowpass(90); for (var i = 0; i < b.l.length; i++) { var t = i / RATE, e = (Math.exp(-t * 1.3) + 0.6 * Math.exp(-Math.pow((t - 1.1) * 3, 2))) * (0.7 + 0.3 * Math.sin(t * 23)); put(b, i, (lp(noise()) * 4 + l2(noise()) * 4) * e, 0.3 * Math.sin(t * 3)); } click(b, 0, 1500, 0.6, 0.2, 0.08); return fade(b, 0.003, 0.8); },
  leaves: function () { var b = buf(1.3); rustle(b, 0, 0.5, 0.6, -0.3); rustle(b, 0.55, 0.5, 0.6, 0.3); return b; },
  snowstep: function () { var b = buf(2); [0, 0.5, 1, 1.5].forEach(function (t, k) { burst(b, t, 0.2, 2200, 0.6, 0.8, k % 2 ? 0.3 : -0.3, function (x) { return Math.sin(Math.PI * x) * (0.6 + 0.4 * rnd()); }); }); return b; },
  crickets: function () { var b = buf(2.2); chirps(b, 0, 1.7, 0.4); return b; },
  bee: function () { var b = buf(1.9), s0 = 0, ph = 0; for (var i = 0; i < at(1.9); i++) { var t = i / RATE; ph += (215 + 18 * Math.sin(t * 7)) / RATE; put(b, s0 + i, ((ph % 1) * 2 - 1) * 0.5 * Math.sin(Math.PI * t / 1.9), Math.sin(t * 3.2)); } return b; },
  gull: function () { var b = buf(1.9); [0, 0.5, 0.85, 1.15].forEach(function (t, k) { voice(b, t, k ? 0.26 : 0.42, 1050 - k * 40, "e", 0.7, k * 0.3 - 0.5, { to: 760, breath: 0.2, size: 1.5, attack: 0.04, release: 0.1 }); }); return b; },
  frog: function () { var b = buf(1.5); [0, 0.7].forEach(function (t) { voice(b, t, 0.42, 105, "o", 0.9, 0, { to: 150, flutter: 34, attack: 0.03, release: 0.08 }); }); return b; },
  duck: function () { var b = buf(1.1); [0, 0.3, 0.55].forEach(function (t, k) { voice(b, t, 0.17, 270 - k * 15, [900, 1750, 2800], 0.9, 0, { to: 215, breath: 0.35 }); }); return b; },
  dog: function () { var b = buf(1.1); [0, 0.38].forEach(function (t) { voice(b, t, 0.16, 330, "a", 1, 0, { to: 180, breath: 0.4, attack: 0.008, release: 0.07 }); burst(b, t, 0.05, 900, 1, 0.4, 0); }); return b; },
  cat: function () { var b = buf(1.1); voice(b, 0, 0.32, 520, "i", 0.7, 0, { to: 760, size: 1.2, attack: 0.05, release: 0.02 }); voice(b, 0.3, 0.6, 760, "a", 0.8, 0, { to: 430, size: 1.2, attack: 0.02, release: 0.25, vib: 0.02 }); return b; },
  purr: function () { var b = buf(2.4), lp = lowpass(420); for (var i = 0; i < b.l.length; i++) { var t = i / RATE; put(b, i, lp(noise()) * 3 * Math.pow(Math.max(0, Math.sin(PI2 * 25 * t)), 3) * (0.55 + 0.45 * Math.sin(PI2 * t / 1.2)), 0); } return fade(b, 0.2, 0.4); },
  mouse: function () { var b = buf(0.7); [0, 0.13, 0.31, 0.42].forEach(function (t, k) { tone(b, t, 0.07, 3300 + k * 180, 0.5, k * 0.3 - 0.4, { to: 4300, attack: 0.006, release: 0.02 }); }); return b; },
  neigh: function () { var b = buf(1.9); voice(b, 0, 1.4, 900, "e", 0.8, 0, { to: 380, flutter: 13, breath: 0.35, attack: 0.05, release: 0.4, vib: 0.05 }); burst(b, 1.4, 0.4, 700, 0.7, 0.5, 0, function (x) { return Math.sin(Math.PI * x) * (0.5 + 0.5 * Math.sin(x * 70)); }); return b; },
  chicken: function () { var b = buf(1.6); [0, 0.2, 0.37, 0.56].forEach(function (t) { cluck(b, t, 430, 0.7, 0); }); voice(b, 0.78, 0.5, 500, "a", 0.9, 0, { to: 760, breath: 0.25, size: 1.3, release: 0.15 }); return b; },
  wings: function () { var b = buf(2); [0, 0.45, 0.9, 1.35].forEach(function (t, k) { sweep(b, t, 0.36, 700, 160, 0.7, 1, k % 2 ? 0.2 : -0.2); thump(b, t + 0.1, 48, 16, 0.5, 0, 0.3); }); return b; },
  doves: function () { var b = buf(1.7); for (var k = 0; k < 26; k++) burst(b, k * 0.055 + rnd() * 0.02, 0.04, 1600 + rnd() * 900, 0.9, 0.7 * (1 - k / 32), rnd() * 1.4 - 0.7); [0.1, 0.6].forEach(function (t) { tone(b, t, 0.4, 470, 0.35, 0.3, { to: 410, vib: 0.05, vibRate: 18, attack: 0.06, release: 0.1 }); }); return b; },
  // The house, and everything in it
  knock: function () { var b = buf(1); knocks(b, [0, 0.2, 0.4], 190, 1); return b; },
  doorbell: function () { var b = buf(2.2); bell(b, 0, 659, 0.7, -0.1, 1.2); bell(b, 0.42, 523, 0.7, 0.1, 1.6); return b; },
  keys: function () { var b = buf(1.2); for (var k = 0; k < 11; k++) glass(b, k * 0.055 + rnd() * 0.02, 3400 + rnd() * 2600, 0.35, rnd() * 0.6 - 0.3); click(b, 0.8, 1700, 1, 0, 0.03); thump(b, 0.86, 240, 40, 0.5, 0, 0.6); return b; },
  lock: function () { var b = buf(0.7); click(b, 0, 2600, 0.8, 0, 0.02); click(b, 0.16, 1500, 1, 0, 0.03); thump(b, 0.17, 170, 38, 0.8, 0, 0.6); return b; },
  hammer: function () { var b = buf(1.7); [0, 0.36, 0.72, 1.06].forEach(function (t, k) { thump(b, t, 240 + k * 14, 32, 1, 0, 0.7); tone(b, t, 0.16, 2350 + k * 60, 0.22, 0, { decay: 26, attack: 0.001 }); }); return b; },
  saw: function () { var b = buf(1.8); [0, 0.42, 0.84, 1.26].forEach(function (t, k) { burst(b, t, 0.36, k % 2 ? 2100 : 1500, 1.4, 0.9, 0, function (x) { return Math.sin(Math.PI * x) * (0.55 + 0.45 * Math.sin(x * 210)); }); }); return b; },
  brush: function () { var b = buf(1.7); [0, 0.42, 0.84, 1.26].forEach(function (t, k) { sweep(b, t, 0.34, k % 2 ? 3400 : 2000, k % 2 ? 2000 : 3400, 0.7, 0.8, k % 2 ? 0.35 : -0.35); }); return b; },
  sofa: function () { var b = buf(1); burst(b, 0, 0.4, 420, 0.6, 1, 0); creak(b, 0.12, 0.28, 330, 260, 0.12, 0); return b; },
  clock: function () { var b = buf(2.2); [0, 0.5, 1, 1.5].forEach(function (t, k) { click(b, t, k % 2 ? 1500 : 2100, 0.9, 0, 0.018); tone(b, t, 0.05, k % 2 ? 640 : 860, 0.35, 0, { decay: 60 }); }); return b; },
  cuckoo: function () { var b = buf(2); [0, 0.85].forEach(function (t) { tone(b, t, 0.24, 784, 0.7, 0, { attack: 0.02, release: 0.07 }); tone(b, t + 0.3, 0.34, 622, 0.7, 0, { attack: 0.02, release: 0.12 }); }); return b; },
  curtain: function () { var b = buf(0.9); sweep(b, 0, 0.65, 2600, 5200, 1.2, 0.6, 0.3); for (var k = 0; k < 9; k++) click(b, k * 0.07, 3200 + k * 160, 0.4, k * 0.15 - 0.6, 0.01); return b; },
  match: function () { var b = buf(1.5); burst(b, 0, 0.16, 4200, 0.8, 0.8, 0, function (x) { return Math.sin(Math.PI * x); }); burst(b, 0.16, 1.2, 1500, 0.5, 0.9, 0, function (x) { return Math.exp(-x * 3.5); }); return b; },
  fireplace: function () { return fade(fire(buf(2.8), 0.8), 0.2, 0.8); },
  chandelier: function () { var b = buf(2); for (var k = 0; k < 20; k++) glass(b, k * 0.06 + rnd() * 0.06, 2600 + rnd() * 3600, 0.3 * (1 - k / 28), rnd() * 1.6 - 0.8); return b; },
  crash: function () { var b = buf(1.9); thump(b, 0, 90, 14, 1, 0, 0.9); for (var k = 0; k < 24; k++) glass(b, 0.04 + rnd() * rnd() * 0.9, 1800 + rnd() * 4200, 0.45 * rnd() + 0.1, rnd() * 1.6 - 0.8); return b; },
  squeak: function () { var b = buf(0.8); tone(b, 0, 0.13, 900, 0.6, 0, { to: 1750, attack: 0.01, release: 0.03, wave: "tri" }); tone(b, 0.2, 0.2, 1650, 0.6, 0, { to: 850, attack: 0.01, release: 0.06, wave: "tri" }); return b; },
  // Kitchen and table
  cork: function () { var b = buf(1.8); tone(b, 0, 0.05, 320, 1, 0, { to: 900, exp: true, attack: 0.001, release: 0.01 }); burst(b, 0, 0.05, 1200, 0.8, 1, 0); burst(b, 0.08, 1.5, 6500, 0.5, 0.28, 0, function (x) { return Math.exp(-x * 2.6); }); return b; },
  pour: function () { var b = buf(1.9); for (var t = 0; t < 1.6; t += 0.022 + rnd() * 0.02) { var f = 420 + t * 420 + rnd() * 260; tone(b, t, 0.045, f, 0.45, rnd() * 0.4 - 0.2, { to: f * 1.5, exp: true, attack: 0.003, release: 0.012 }); } burst(b, 0, 1.7, 1500, 0.5, 0.18, 0, function (x) { return Math.sin(Math.PI * x); }); return b; },
  sip: function () { var b = buf(0.9); sweep(b, 0, 0.42, 1300, 3000, 2.2, 0.8, 0); tone(b, 0.55, 0.1, 260, 0.6, 0, { to: 150, attack: 0.01, release: 0.03 }); return b; },
  chop: function () { var b = buf(1.5); [0, 0.17, 0.34, 0.51, 0.68, 0.85, 1.02].forEach(function (t) { thump(b, t, 270, 48, 0.8, 0, 0.8); click(b, t, 3300, 0.5, 0, 0.012); }); return b; },
  sizzle: function () { var b = buf(2.4), hp = highpass(3000); for (var i = 0; i < b.l.length; i++) put(b, i, hp(noise()) * 0.35, 0); for (var k = 0; k < 90; k++) click(b, rnd() * 2.3, 3500 + rnd() * 4000, 0.8 * rnd(), rnd() - 0.5, 0.008); return fade(b, 0.12, 0.9); },
  crunch: function () { var b = buf(1.1); [0, 0.28, 0.54].forEach(function (t, k) { for (var j = 0; j < 14; j++) click(b, t + rnd() * 0.11, 1300 + rnd() * 2600, 0.9 - k * 0.2, 0, 0.014); }); return b; },
  spoon: function () { var b = buf(1.7); [0, 0.2, 0.4, 0.6, 0.8, 1].forEach(function (t, k) { glass(b, t, k % 2 ? 2300 : 2050, 0.5, k % 2 ? 0.3 : -0.3); }); return b; },
  plates: function () { var b = buf(1.2); [0, 0.13, 0.21, 0.5].forEach(function (t, k) { glass(b, t, 1250 + k * 170, 0.7, k * 0.3 - 0.4); click(b, t, 2300, 0.5, 0, 0.01); }); return b; },
  kettle: function () { var b = buf(2.4); bubblesInto(b, 0, 2.2, 0.25); tone(b, 0.4, 1.8, 1500, 0.4, 0, { to: 2350, attack: 0.8, release: 0.3, vib: 0.01, vibRate: 11 }); return b; },
  oven: function () { var b = buf(1.6); bell(b, 0, 1976, 0.9, 0, 1.4); return b; },
  bubbles: function () { return fade(bubbles(2.2, 0.8), 0.1, 0.5); },
  shower: function () { return fade(rainy(2.6, 0.5), 0.3, 0.8); },
  bottle: function () { var b = buf(1); tone(b, 0, 0.6, 196, 0.7, 0, { attack: 0.06, release: 0.3 }); burst(b, 0, 0.6, 400, 0.8, 0.35, 0, function (x) { return Math.sin(Math.PI * x); }); return b; },
  // Behind the bedroom door: cloth, wood and breath
  breath: function () { var b = buf(2.6); breathe(b, 0, 1, 1100, 1700, 0.7, -0.15); breathe(b, 1.15, 1.3, 1500, 700, 0.9, 0.15); return b; },
  sigh: function () { var b = buf(1.7); breathe(b, 0, 0.5, 1300, 1900, 0.5, 0); breathe(b, 0.5, 1.1, 1500, 600, 1, 0); return b; },
  whisper: function () { var b = buf(1.4); [[0, 0.16, 2400], [0.18, 0.12, 1700], [0.34, 0.22, 3100], [0.62, 0.14, 1500], [0.8, 0.34, 2300]].forEach(function (x) { burst(b, x[0], x[1], x[2], 1.4, 0.8, 0.45, function (k) { return Math.sin(Math.PI * k); }); }); return b; },
  sheets: function () { var b = buf(1.8); sweep(b, 0, 0.7, 900, 2300, 0.6, 0.7, -0.3); sweep(b, 0.6, 0.9, 2100, 800, 0.6, 0.8, 0.3); return b; },
  silk: function () { var b = buf(1.3); sweep(b, 0, 1.1, 3200, 6200, 0.8, 0.6, 0); return b; },
  zipper: function () { var b = buf(0.9); for (var k = 0; k < 52; k++) click(b, k * 0.0125, 2200 + k * 65, 0.7, k * 0.012 - 0.3, 0.008); return b; },
  buttons: function () { var b = buf(1.5); [0, 0.4, 0.8].forEach(function (t) { rustle(b, t, 0.12, 0.35, 0); click(b, t + 0.12, 1900, 0.8, 0, 0.018); }); [0, 0.11, 0.2, 0.27, 0.32].forEach(function (t, k) { click(b, 1.05 + t, 2900, 0.7 - k * 0.12, k * 0.2, 0.012); }); return b; },
  bed: function () { var b = buf(2); [0, 0.5, 1, 1.5].forEach(function (t, k) { creak(b, t, 0.2, k % 2 ? 410 : 300, k % 2 ? 320 : 400, 0.5, 0); thump(b, t + 0.15, 75, 22, 0.55, 0, 0.4); }); return b; },
  bedfast: function () { var b = buf(2.3); for (var k = 0; k < 8; k++) { creak(b, k * 0.27, 0.11, k % 2 ? 440 : 320, k % 2 ? 340 : 430, 0.5, 0); knocks(b, [k * 0.27 + 0.12], 120, 0.6); } return b; },
  cuffs: function () { var b = buf(1.1); for (var k = 0; k < 8; k++) click(b, k * 0.035, 3600, 0.7, 0, 0.01); glass(b, 0.34, 3100, 0.7, 0.2); glass(b, 0.4, 3650, 0.6, -0.2); click(b, 0.36, 1900, 1, 0, 0.025); return b; },
  heartfast: function () { var b = buf(2.4); for (var k = 0; k < 5; k++) { thump(b, k * 0.44, 66, 17, 1, 0, 0.15); thump(b, k * 0.44 + 0.16, 54, 20, 0.75, 0, 0.15); } return b; },
  // The massage: oil, slow hands, warm stones
  oil: function () { var b = buf(2.4); [0, 0.32, 0.55].forEach(function (t, k) { tone(b, t, 0.09, 300 + k * 50, 0.7, 0, { to: 620, exp: true, attack: 0.004, release: 0.03 }); }); [0.95, 1.6].forEach(function (t, k) { sweep(b, t, 0.6, k ? 900 : 500, k ? 450 : 1000, 1.1, 0.7, k ? 0.3 : -0.3); }); for (var j = 0; j < 12; j++) tone(b, 1 + rnd() * 1.1, 0.03, 380 + rnd() * 400, 0.12, rnd() - 0.5, { to: 900, exp: true, attack: 0.002, release: 0.008 }); return b; },
  rub: function () { var b = buf(3); [0, 0.75, 1.5, 2.2].forEach(function (t, k) { sweep(b, t, 0.72, k % 2 ? 1000 : 480, k % 2 ? 430 : 950, 0.8, 0.8, k % 2 ? 0.35 : -0.35); }); return b; },
  pat: function () { var b = buf(1.8); for (var k = 0; k < 13; k++) { thump(b, k * 0.12, 150 + (k % 2) * 25, 38, 0.8, k % 2 ? 0.3 : -0.3, 0.5); burst(b, k * 0.12, 0.05, 900, 0.8, 0.35, k % 2 ? 0.3 : -0.3); } return b; },
  stones: function () { var b = buf(2.2); [0, 0.55, 1.1, 1.65].forEach(function (t, k) { click(b, t, 900 + k * 130, 1, k * 0.2 - 0.3, 0.03); tone(b, t, 0.09, 520 + k * 60, 0.5, k * 0.2 - 0.3, { decay: 45, attack: 0.001 }); thump(b, t + 0.09, 110, 30, 0.4, 0, 0.3); }); return b; },
  slap: function () { var b = buf(0.5); burst(b, 0, 0.09, 1500, 0.5, 1.2, 0); thump(b, 0, 210, 45, 0.6, 0, 0.6); return b; },
  feather: function () { var b = buf(1.4); [0, 0.35, 0.7, 0.98].forEach(function (t, k) { burst(b, t, 0.3, 5200 + k * 300, 0.6, 0.5, k * 0.4 - 0.6, function (x) { return Math.sin(Math.PI * x); }); }); return b; },
  giggle: function () { var b = buf(1.2); [0, 0.12, 0.24, 0.37, 0.52, 0.66].forEach(function (t, k) { voice(b, t, 0.08, 470 + (k % 3) * 45, "i", 0.7 - k * 0.06, 0, { to: 400, breath: 0.4, size: 1.1 }); }); return b; },
  // People
  applause: function () { var b = buf(3); claps(b, 0, 2.8, 300, 0.7); return b; },
  cheer: function () { var b = buf(2.8); cheers(b, 0, 2.2, 16, 0.4); claps(b, 0.1, 2.5, 170, 0.6); return b; },
  gasp: function () { var b = buf(0.9); for (var k = 0; k < 7; k++) breathe(b, rnd() * 0.08, 0.5, 900 + rnd() * 500, 2300 + rnd() * 900, 0.6, rnd() * 1.6 - 0.8); return b; },
  crowd: function () { return fade(murmur(buf(2.8), 26, 0.5), 0.3, 0.7); },
  sniff: function () { var b = buf(1.1); breathe(b, 0, 0.22, 2400, 3300, 0.8, 0); breathe(b, 0.35, 0.28, 2200, 3300, 0.9, 0); return b; },
  sneeze: function () { var b = buf(1.1); breathe(b, 0, 0.4, 900, 2300, 0.6, 0); burst(b, 0.47, 0.32, 2700, 0.5, 1, 0); voice(b, 0.45, 0.2, 260, "uh", 0.7, 0, { to: 160, breath: 0.6 }); return b; },
  snore: function () { var b = buf(2.6); voice(b, 0, 1.1, 58, "uh", 0.9, 0, { to: 74, flutter: 17, breath: 0.8, attack: 0.35, release: 0.2 }); breathe(b, 1.35, 1.1, 1200, 600, 0.6, 0); return b; },
  yawn: function () { var b = buf(1.8); voice(b, 0, 1.5, 210, "a", 0.6, 0, { to: 120, breath: 0.8, attack: 0.5, release: 0.6 }); return b; },
  babylaugh: function () { var b = buf(1.5); [0, 0.2, 0.38, 0.6, 0.78, 0.95].forEach(function (t, k) { voice(b, t, 0.13, 520 + (k % 2) * 90, "a", 0.8, 0, { to: 430, breath: 0.2, size: 1.4 }); }); return b; },
  babies: function () { var b = buf(2.6); for (var k = 0; k < 4; k++) for (var j = 0; j < 3; j++) voice(b, k * 0.17 + j * 0.72, 0.5, 400 + k * 42, "a", 0.5, k * 0.5 - 0.75, { to: 330 + k * 40, vib: 0.03, attack: 0.05, release: 0.14, size: 1.35 }); return b; },
  // On the way, and in town
  carriage: function () { var b = buf(2.8); for (var t = 0; t < 2.5; t += 0.31) { thump(b, t, 235, 44, 0.7, -0.2, 0.6); thump(b, t + 0.11, 200, 44, 0.6, 0.2, 0.6); glass(b, t, 3900, 0.14, 0.3); } var lp = lowpass(260); for (var i = 0; i < b.l.length; i++) put(b, i, lp(noise()) * 1.1, 0); return fade(b, 0.15, 0.6); },
  train: function () { var b = buf(3.4); [466, 587, 698].forEach(function (f) { tone(b, 0, 0.9, f, 0.3, 0, { attack: 0.08, release: 0.25, vib: 0.006 }); }); for (var t = 1; t < 3.1; t += 0.5) [0, 0.12].forEach(function (d) { thump(b, t + d, 130, 30, 0.7, 0, 0.8); burst(b, t + d, 0.1, 2400, 0.7, 0.4, 0); }); return b; },
  shiphorn: function () { var b = buf(2.4); [98, 147, 196].forEach(function (f) { tone(b, 0, 2.1, f, 0.45, 0, { wave: "saw", attack: 0.15, release: 0.5 }); }); var l1 = lowpass(700), l2 = lowpass(700); for (var i = 0; i < b.l.length; i++) { b.l[i] = l1(b.l[i]); b.r[i] = l2(b.r[i]); } return b; },
  sail: function () { var b = buf(1.9); [0, 0.32, 0.55, 0.95].forEach(function (t, k) { burst(b, t, 0.28, 480 + k * 90, 0.6, 1 - k * 0.15, k % 2 ? 0.4 : -0.4); }); creak(b, 1, 0.6, 240, 310, 0.25, 0); return b; },
  oars: function () { var b = buf(2.7); [0, 1.3].forEach(function (t) { creak(b, t, 0.35, 270, 350, 0.25, 0); splash(b, t + 0.36, 0.45, 0); }); return b; },
  coins: function () { var b = buf(1.5); for (var k = 0; k < 15; k++) glass(b, k * 0.05 + rnd() * 0.05, 3000 + rnd() * 2700, 0.45, rnd() - 0.5); return b; },
  pen: function () { var b = buf(1.7); [0, 0.24, 0.42, 0.68, 0.9, 1.2].forEach(function (t, k) { sweep(b, t, 0.16 + (k % 2) * 0.06, 3200 + k * 150, 4800, 1.6, 0.7, k * 0.15 - 0.4); }); return b; },
  scissors: function () { var b = buf(1.2); [0, 0.32, 0.64].forEach(function (t) { sweep(b, t, 0.16, 3200, 6200, 2, 0.7, 0); click(b, t + 0.17, 4300, 0.9, 0, 0.015); }); return b; },
  bowling: function () { var b = buf(2.7), lp = lowpass(210); for (var i = 0; i < at(1.35); i++) { var t = i / RATE; put(b, i, lp(noise()) * 3 * Math.min(1, t * 3) * (0.8 + 0.2 * Math.sin(t * 40)), t - 0.7); } for (var k = 0; k < 13; k++) knocks(b, [1.33 + rnd() * rnd() * 0.8], 420 + rnd() * 380, 0.7); return b; },
  arrow: function () { var b = buf(1); pluck(b, 0, 130, 0.8, -0.5, 0.25, 0.6); sweep(b, 0.04, 0.3, 3800, 1500, 1.2, 0.6, 0); thump(b, 0.36, 170, 30, 1, 0.5, 0.7); return b; },
  dice: function () { var b = buf(1.1); for (var k = 0; k < 9; k++) knocks(b, [k * 0.06 + rnd() * 0.02], 620 + rnd() * 240, 0.6); [0.68, 0.76, 0.81].forEach(function (t) { knocks(b, [t], 520, 0.9); }); return b; },
  card: function () { var b = buf(0.35); sweep(b, 0, 0.09, 2400, 5200, 1, 0.8, 0); click(b, 0.1, 1900, 0.9, 0, 0.02); return b; },
  balloon: function () { var b = buf(1.5); [0, 0.5].forEach(function (t) { tone(b, t, 0.32, 520, 0.25, 0, { to: 760, wave: "square", vib: 0.05, vibRate: 31, attack: 0.02, release: 0.05 }); }); burst(b, 1.05, 0.12, 1000, 0.5, 1.4, 0); return b; },
  bigbell: function () { var b = buf(3.4); bell(b, 0, 196, 1, 0, 3.3); bell(b, 0, 392, 0.4, 0, 2.6); return b; },
  // Music, one bar at a time
  drums: function () { var b = buf(2.6); [0, 0.25, 0.5, 0.62, 0.75, 1, 1.25, 1.5, 1.62, 1.75, 1.87, 2].forEach(function (t, k) { if (k % 4 === 0) drum(b, t, 62, 1, 0); snare(b, t, k % 3 ? 0.4 : 0.8, 0.15); }); cymbal(b, 2, 0.4, 0.4, 0.6); return b; },
  drumroll: function () { var b = buf(2.8); for (var t = 0; t < 1.8; t += 0.034) snare(b, t, 0.18 + 0.4 * t / 1.8, rnd() * 0.3 - 0.15); drum(b, 1.85, 58, 1, 0); cymbal(b, 1.85, 0.7, 0.2, 0.9); return b; },
  guitar: function () { var b = buf(2.4); [40, 47, 52, 56, 59, 64].forEach(function (m, k) { pluck(b, k * 0.035, mtof(m + 5), 0.7, k * 0.1 - 0.25, 2, 0.55); }); [64, 68, 71].forEach(function (m, k) { pluck(b, 0.9 + k * 0.16, mtof(m + 5), 0.7, 0.2, 1.1, 0.55); }); return b; },
  fiddles: function () { var b = buf(2.4); [[69, 0.18], [71, 0.18], [73, 0.18], [74, 0.18], [76, 0.36], [74, 0.18], [73, 0.18], [71, 0.18], [73, 0.18], [69, 0.5]].reduce(function (t, x) { fiddle(b, t, x[1], mtof(x[0]), 0.5, -0.2); fiddle(b, t, x[1], mtof(x[0] - 5), 0.3, 0.3); return t + x[1]; }, 0); return b; },
  tango: function () { var b = tune([[[45, 57, 60, 64], 1], [[45, 57, 60, 64], 1], [[45, 57, 60, 64], 1], [[45, 57, 60, 64], 0.5], [[52, 56, 59, 64], 0.5], [[45, 57, 60, 69], 1.5]], 124, "piano", 1.4, 0.6); fiddle(b, 0, 0.9, mtof(76), 0.25, 0.3); fiddle(b, 0.97, 0.9, mtof(75), 0.25, 0.3); fiddle(b, 1.94, 0.9, mtof(76), 0.25, 0.3); return b; },
  flute: function () { var b = buf(2.6); [[79, 0.4], [81, 0.2], [83, 0.4], [86, 0.6], [83, 0.8]].reduce(function (t, x) { tone(b, t, x[1], mtof(x[0]), 0.6, 0, { attack: 0.04, release: 0.07, vib: 0.008, vibRate: 5 }); burst(b, t, x[1], mtof(x[0]) * 2, 2, 0.08, 0, function (k) { return Math.sin(Math.PI * k); }); return t + x[1]; }, 0); return b; },
  trumpet: function () { return tune([[67, 0.33], [67, 0.33], [67, 0.34], [72, 1], [[64, 67, 76], 1.6]], 140, "brass", 1.6, 0.4); },
  musicbox: function () { return tune([[76, 1], [79, 1], [84, 1], [83, 1], [79, 1], [76, 2]], 190, "box", 1.2, 1); },
  pianochord: function () { return tune([[[48, 60, 64, 67], 0.5], [71, 0.5], [74, 0.5], [[52, 67, 72, 76], 2]], 110, "piano", 1.5, 0.8); },
  // Wonders
  stars: function () { var b = buf(2.4); for (var k = 0; k < 17; k++) box(b, k * 0.08 + rnd() * 0.05, mtof(88 + [0, 3, 5, 7, 10, 12][Math.floor(rnd() * 6)]), 0.35, rnd() * 1.8 - 0.9); return b; },
  fallingstar: function () { var b = buf(1.7); tone(b, 0, 1.1, 3600, 0.25, -0.4, { to: 700, exp: true, attack: 0.05, release: 0.3 }); sweep(b, 0, 1.1, 6500, 1200, 2, 0.5, 0.2); bell(b, 1.05, 1568, 0.4, 0.4, 0.6); return b; },
  poof: function () { var b = buf(1); burst(b, 0, 0.45, 520, 0.5, 1.2, 0); for (var k = 0; k < 7; k++) box(b, 0.12 + k * 0.05, mtof(79 + k * 3), 0.2, k * 0.2 - 0.6); return b; },
  ghost: function () { var b = buf(2.1); tone(b, 0, 1.9, 330, 0.5, 0, { to: 250, attack: 0.5, release: 0.8, vib: 0.05, vibRate: 5 }); tone(b, 0, 1.9, 497, 0.3, 0, { to: 372, attack: 0.6, release: 0.8, vib: 0.05, vibRate: 4.6 }); return b; },
  rocket: function () { var b = buf(2.2); sweep(b, 0, 0.8, 600, 4200, 2, 0.7, -0.2); thump(b, 0.85, 62, 8, 1, 0, 0.9); for (var q = 0; q < 34; q++) click(b, 0.95 + rnd() * 1.1, 3000 + rnd() * 4500, 0.6 * rnd(), rnd() * 1.6 - 0.8, 0.02); return b; },
  // More places, looped
  amb_spa: function () { var b = stream(13, 0.12); [[60, 67, 76], [57, 64, 72], [53, 60, 69]].forEach(function (n, k) { pad(b, k * 4, 5, n, 0.1); }); for (var k = 0; k < 6; k++) tone(b, 1 + rnd() * 10, 0.08, 700 + rnd() * 300, 0.1, rnd() * 1.4 - 0.7, { to: 1600, exp: true, attack: 0.002, release: 0.03 }); return loopify(b, 1); },
  amb_doctor: function () { var b = buf(9); roomTone(b, 0.12, 260); for (var k = 0; k < 9; k++) { click(b, k, 1700, 0.09, 0.5, 0.015); click(b, k + 0.5, 1300, 0.07, 0.5, 0.015); } birds(b, 9, 0.035, 3); return loopify(b, 1); },
  amb_rain: function () { return loopify(fire(rainy(11, 0.14), 0.12), 1); },
  amb_town: function () { var b = murmur(buf(13), 60, 0.1); roomTone(b, 0.14, 280); [1, 5.4, 9].forEach(function (t, k) { for (var j = 0; j < 5; j++) thump(b, t + j * 0.27, 220, 44, 0.07, k * 0.6 - 0.6, 0.6); }); bell(b, 7.2, 523, 0.04, -0.6, 2); return loopify(b, 1); },
  amb_night: function () { var b = windy(13, 0.09, 330); chirps(b, 0, 11.4, 0.03); for (var k = 0; k < 9; k++) box(b, rnd() * 11, mtof([84, 86, 88, 91, 93][Math.floor(rnd() * 5)]), 0.035, rnd() * 1.6 - 0.8); return loopify(b, 1); }
});
function bubblesInto(b, t0, dur, vol) { for (var t = t0; t < t0 + dur - 0.1; t += 0.04 + rnd() * 0.05) { var f = 260 + rnd() * 500; tone(b, t, 0.05, f, vol * (0.4 + rnd() * 0.6), rnd() - 0.5, { to: f * 2, exp: true, attack: 0.002, release: 0.01 }); } }
// Which words in the story bring which sound. The first one that fits a sentence is played, right before it is told.
var CUES = [
  ["horses trot", "carriage"],  ["bed goes|bed gives|broke the bed|bed hits|against the wall|Faster, and louder", "bedfast"], ["builds so slowly|one, slowly|slip together|above (him|her|them)|on top of|settles between", "bed"], ["pillow fight|feathers?", "feather"], ["handcuffs?|wrists", "cuffs"], ["zipper|unzips?", "zipper"], ["buttons?", "buttons"], ["whispers?|whispering", "whisper"], ["silk|velvet|satin|lace", "silk"], ["blankets?|sheets?|clothes (fall|tear)|last of your clothes|skin on skin", "sheets"], ["go to bed|bed", "sheets"],
  ["heart (beats|races|stops|jumps)|hearts like drums", "heartfast"], ["drum ?rolls?", "drumroll"], ["drums?|drum line|drummers?", "drums"], ["fiddles?|violins?", "fiddles"], ["tango", "tango"], ["guitars?", "guitar"], ["flutes?", "flute"], ["trumpets?", "trumpet"], ["music box", "musicbox"], ["piano", "pianochord"], ["harps?", "harp"],
  ["fireworks?|rockets?", "rocket"], ["thunder|lightning|storm", "thunder"], ["carriage|coach", "carriage"], ["train", "train"], ["ship (floats|takes|tips)", "shiphorn"], ["sails?|sailing", "sail"], ["rows|rowing|oars?|raft|little boat|small boat", "oars"], ["neighs?|horses|horse|saddle", "horse"], ["Biscuit|back of a dragon|dragon flies|wings", "wings"], ["pigeons?|doves?", "doves"],
  ["falling stars?|star falls", "fallingstar"], ["dogs?", "dog"], ["cats?|kitten", "cat"], ["duck|goose|geese|swans?", "duck"], ["bees?", "bee"], ["frogs?", "frog"], ["mice|mouse|squirrels?", "mouse"], ["seagulls?|gulls?", "gull"], ["chicken|hens?", "chicken"], ["ghosts?", "ghost"], ["snow|snowed", "snowstep"], ["rain|umbrella", "rain"],
  ["cork|champagne", "cork"], ["clink|nine glasses|two glasses|toast to", "glasses"], ["wine|punch|cocoa|tea", "pour"], ["soup|spoons?", "spoon"], ["sizzles?|frying|barbecue|roast", "sizzle"], ["cook|chop|dough|kitchen|onions?", "chop"], ["cookies?|crunch|crackers?|crumbs", "crunch"], ["plates?|dishes|courses", "plates"], ["oven|pizza|baked", "oven"], ["kettle", "kettle"], ["chandelier|crystals?", "chandelier"], ["lamp falls|falls down|breaks|knocks over|crash", "crash"],
  ["bathtub|bath|tub|shower|bubbles", "bubbles"], ["splash|jump in|swim|pool|fish|merfolk|fountains?", "splash"], ["beach|island|sea|sand", "wave"], ["fireplace|crackles?|firewood|fire", "fireplace"], ["candles?|lanterns?", "match"], ["clocks?|midnight", "clock"], ["hammers?|nails?", "hammer"], ["paint|painter|painting", "brush"], ["curtains?|veil", "curtain"], ["sofa|armchair|cushions", "sofa"], ["locks?|keys?", "lock"], ["knocks?", "knock"], ["door", "door"],
  ["applause|claps?|clapping", "applause"], ["cheers?|crowd|roars?", "cheer"], ["rose gasps|nobody breathes|hold their breath", "gasp"], ["cry|crying|cries|handkerchief|tears|blows his nose", "sniff"], ["sneezes?", "sneeze"], ["snores?|asleep", "snore"], ["yawns?|tired", "yawn"], ["giggles?|grin|ticklish", "giggle"], ["laughs?|laughing", "laugh"], ["sighs?|sigh", "sigh"], ["breathe|breath", "breath"], ["kiss(es)?|kissing", "kiss"],
  ["balloons?", "balloon"], ["dice", "dice"], ["cards?", "card"], ["pins|balls|bowling", "bowling"], ["arrows?", "arrow"], ["writes?|letter|pen|paper", "pen"], ["give you [0-9,]+ dollars|payday|coins|one copper", "coins"], ["bells?", "bigbell"], ["stars?", "stars"], ["green leaves|forest|garden|moss|ivy", "leaves"], ["wind", "wind"], ["crickets?", "crickets"], ["friends|guests|market", "crowd"], ["water|lake|river", "drips"], ["dance|dancing|dances", "step"]
].map(function (c) { return [new RegExp("\\b(" + c[0] + ")\\b", "i"), c[1]]; });
function cue(text) { for (var i = 0; i < CUES.length; i++) if (CUES[i][0].test(text)) return CUES[i][1]; return ""; }
// Every effect, to listen to: [the name of the shelf, [[sound, what it is]]]
var SHOW = [
  ["Nature and animals", [["splash", "A splash"], ["drips", "Drops of water"], ["wave", "A wave"], ["rain", "Rain"], ["wind", "The wind"], ["thunder", "Thunder"], ["leaves", "Leaves"], ["snowstep", "Steps in the snow"], ["crickets", "Crickets"], ["birds", "Birds"], ["owl", "An owl"], ["bee", "A bee"], ["gull", "A seagull"], ["frog", "A frog"], ["duck", "A duck"], ["dog", "A dog"], ["cat", "A cat"], ["purr", "A purring cat"], ["mouse", "A mouse"], ["horse", "A horse, walking"], ["neigh", "A horse, talking"], ["chicken", "A chicken"], ["wolf", "A wolf"], ["doves", "Doves"], ["g_geese", "Geese"]]],
  ["Your home", [["knock", "Knocking"], ["doorbell", "The doorbell"], ["door", "A door"], ["keys", "Keys"], ["lock", "A lock"], ["hammer", "A hammer"], ["saw", "A saw"], ["brush", "A paint brush"], ["sofa", "Falling onto the sofa"], ["clock", "A clock"], ["cuckoo", "A cuckoo clock"], ["curtain", "A curtain"], ["match", "Lighting a candle"], ["candle", "Blowing out a candle"], ["fireplace", "The fireplace"], ["chandelier", "A chandelier"], ["crash", "Something breaks"], ["squeak", "A rubber duck"]]],
  ["Kitchen, table and bath", [["cork", "A cork, and the fizz"], ["pour", "Pouring a glass"], ["glasses", "Two glasses"], ["sip", "A sip"], ["chop", "Chopping"], ["sizzle", "Something in the pan"], ["crunch", "A crunchy bite"], ["spoon", "Stirring"], ["plates", "Plates"], ["kettle", "The kettle"], ["oven", "The oven is ready"], ["bottle", "Blowing on a bottle"], ["bubbles", "A bubble bath"], ["shower", "The shower"]]],
  ["Love", [["kiss", "A kiss"], ["heartbeat", "A heartbeat"], ["heartfast", "A fast heartbeat"], ["breath", "Breathing"], ["sigh", "A sigh"], ["whisper", "A whisper"], ["giggle", "A giggle"], ["sheets", "The sheets"], ["silk", "Silk"], ["zipper", "A zipper"], ["buttons", "Buttons, and one gets away"], ["bed", "The bed, slowly"], ["bedfast", "The bed, not slowly"], ["cuffs", "Handcuffs"], ["feather", "A feather"], ["oil", "Massage oil"], ["rub", "Slow hands"], ["pat", "Quick hands"], ["stones", "Warm stones"], ["slap", "One small slap"]]],
  ["People and babies", [["applause", "Applause"], ["cheer", "Cheering"], ["gasp", "Everybody gasps"], ["crowd", "Many people"], ["laugh", "Laughing"], ["sniff", "Happy tears"], ["sneeze", "A sneeze"], ["snore", "Snoring"], ["yawn", "A yawn"], ["baby", "A baby"], ["babies", "Four babies at once"], ["babylaugh", "A baby laughs"], ["tiny1", "One little heart"], ["tiny4", "Four little hearts"]]],
  ["On the way, and in town", [["carriage", "A carriage"], ["train", "A train"], ["shiphorn", "A ship"], ["sail", "Sails"], ["oars", "Rowing"], ["wings", "Dragon wings"], ["dragon", "A dragon"], ["coins", "Coins"], ["cash", "The cash box"], ["pen", "A pen"], ["scissors", "Scissors"], ["bowling", "Troll bowling"], ["arrow", "An arrow"], ["dice", "Dice"], ["card", "A card"], ["balloon", "A balloon"], ["sword", "A sword"], ["bigbell", "A big bell"], ["bells", "Wedding bells"]]],
  ["Music", [["drums", "Drums"], ["drumroll", "A drum roll"], ["guitar", "A guitar"], ["fiddles", "Fiddles"], ["tango", "A tango"], ["flute", "A flute"], ["trumpet", "A trumpet"], ["musicbox", "A music box"], ["pianochord", "A piano"], ["harp", "A harp"], ["fanfare", "A fanfare"]]],
  ["Wonders", [["stars", "Stars"], ["fallingstar", "A falling star"], ["magic", "Magic"], ["sparkle", "Sparkle"], ["poof", "Poof"], ["ghost", "A ghost"], ["rocket", "A firework"], ["boom", "Many fireworks"]]]
];
function string(m) { var b = buf(1.7); pluck(b, 0, mtof(m), 1, 0, 1.6, 0.4); box(b, 0, mtof(m), 0.25, 0); return b; }
function tiny(n) { var b = buf(3); for (var k = 0; k < n; k++) for (var t = k * 0.11; t < 2.7; t += 0.42 + k * 0.017) { thump(b, t, 105 + k * 26, 34, 0.7, n > 1 ? k / (n - 1) * 1.6 - 0.8 : 0, 0.1); thump(b, t + 0.13, 90 + k * 24, 38, 0.45, n > 1 ? k / (n - 1) * 1.6 - 0.8 : 0, 0.1); } return b; }
function pluckLine(b, vol) { [62, 65, 69, 67, 65, 62, 60, 62, 65, 69, 72, 69, 67, 65, 62, 62].forEach(function (m, k) { pluck(b, 0.6 + k * 0.62, mtof(m), vol * 2, 0.5, 1, 0.5); }); }
var SOUND_NAMES = Object.keys(M);
var LEVEL = { click: 0.3, tick: 0.35, mark: 0.4, good: 0.55, bad: 0.45, bump: 0.5, cash: 0.5, page: 0.3, badge: 0.6, hearts: 0.5, kiss: 0.5, theme: 0.5, lullaby: 0.45, step: 0.35, dragon: 0.6, baby: 0.4, ember: 0.4, boom: 0.6,
  amb_garden: 0.14, amb_tavern: 0.16, amb_home: 0.15, amb_water: 0.15, amb_forest: 0.16, amb_sky: 0.14, amb_sea: 0.18, amb_bedroom: 0.17, amb_waltz: 0.2, amb_hall: 0.13, amb_spa: 0.15, amb_doctor: 0.1, amb_rain: 0.13, amb_town: 0.14, amb_night: 0.13,
  oil: 0.4, rub: 0.35, pat: 0.4, stones: 0.4, slap: 0.4, breath: 0.35, sigh: 0.35, whisper: 0.35, sheets: 0.35, silk: 0.3, feather: 0.25, bed: 0.4, bedfast: 0.45, card: 0.4, mouse: 0.35, bee: 0.35, thunder: 0.7, crash: 0.5, clock: 0.4, squeak: 0.4, snore: 0.4, babies: 0.4, applause: 0.5, cheer: 0.5, gull: 0.4, stars: 0.45, match: 0.45, curtain: 0.4, flute: 0.3, cuckoo: 0.35, kettle: 0.35, bottle: 0.35, ghost: 0.35, fiddles: 0.4, shiphorn: 0.4, pour: 0.45, shower: 0.45, purr: 0.5 };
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
var LOOPS = SOUND_NAMES.filter(function (n) { return /^amb_/.test(n); }), LOOP_SECONDS = { amb_garden: 11, amb_tavern: 11, amb_home: 9, amb_water: 11, amb_forest: 12, amb_sky: 12, amb_sea: 12, amb_bedroom: 16, amb_waltz: 24, amb_hall: 10, amb_spa: 12, amb_doctor: 8, amb_rain: 10, amb_town: 12, amb_night: 12 };
return { RATE: RATE, SOUND_NAMES: SOUND_NAMES, LOOPS: LOOPS, LOOP_SECONDS: LOOP_SECONDS, GUIDE: GUIDE, SHOW: SHOW, cue: cue, make: make, wavBytes: wavBytes };
}
var MVS = MoonlightLoveSounds();
if (typeof module !== "undefined") module.exports = MVS;
