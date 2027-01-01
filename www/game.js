// SPDX-License-Identifier: AGPL-3.0-or-later
// Moonlight Love: the heart of the game. Signing in, dates, talks, falling in love, the wedding, the home, the children,
// the Hall of Games, the role plays, and settings. The Linux, Windows and Android apps all use this same file.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
//
// The apps call:
//   MV.newGame(store, platform) -> G          store is the saved JSON (or null)
//   MV.start(G), MV.act(G, act, value, values), MV.key(G, key), MV.tick(G, seconds, busy) -> events
//   MV.view(G) -> the page { id, title, lines, items, back, live, scene }      G.pv changes when the page changes
// Events: { sound, pan, vol }  { say, who, urgent }  { status }  { track }  { hush }  { quit }  { loop, name, level }  { after }
"use strict";
var MV = (function () {
var VERSION = "2.4.1", NAME = "Moonlight Love", D = MVD, K = MVK, rng = K.rng, say = K.say, snd = K.snd, H = { hush: true };
function help(t) { return { say: t, who: "help", urgent: true }; }
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function low(s) { return s.charAt(0).toLowerCase() + s.slice(1); }
function count(n, one, many) { return n + " " + (n === 1 ? one : many || one + "s"); }
function coins(n) { n = Math.floor(n); return n === 1 ? "1 dollar" : (n >= 1e9 ? String(Math.floor(n / 1e7) / 100) + " billion" : String(n).replace(/\B(?=(\d{3})+$)/g, ",")) + " dollars"; }
var START = 800000, DEVELOPER = 800000000000, OWN = 99;   // dollars: what every love story gets, and what Carol's and Josh's get. OWN: an idea of your own for the wedding
function by(l, id) { return l.filter(function (x) { return (x.id || x[0]) === id; })[0]; }
function list(l) { return l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]; }
function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
function hash(s) { var h = 2166136261, i; s = String(s); for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function copy(x) { return JSON.parse(JSON.stringify(x)); }
function clean(t, n) { return String(t || "").replace(/[\u0000-\u001f{}<>|]/g, "").replace(/\s+/g, " ").trim().slice(0, n || 24).trim(); }
function B(label, act, key, main) { return { t: "button", label: (key ? key.toUpperCase() + ". " : "") + label, act: act, key: key || null, main: !!main }; }
function X(t) { return { t: "text", text: t }; }
function obj(x) { return x && typeof x === "object" && !Array.isArray(x) ? x : {}; }

// ---- Settings and tales -----------------------------------------------------------------------------------------------
var LEVELS = { easy: "Relaxed", normal: "Normal", hard: "Hard" };
var WAYS = { ask: "Ask us every time", close: "Always close the door, and leave the rest to us", way: "Always go all the way" };
var SEX = { woman: "A woman", man: "A man", other: "Neither, simply a person" };
var WORDS = { woman: { her: "her", him: "her" }, man: { her: "his", him: "him" }, other: { her: "their", him: "them" } };
var BEGIN = { strangers: "As strangers. You meet, get to know each other, and fall in love", lovers: "Already madly in love", married: "Already married, with a life to plan" };
var DEFAULTS = { adult: false, stay: false, bedroom: true, way: "ask", level: "easy", noRush: false, speech: true, speakMenus: null, voicesOn: true, voiceKind: "piper", voices: {}, phoneVoices: {}, voiceRate: 1, rate: 1,
  sounds: true, volume: 85, ambience: true, ambVolume: 40, music: true, pictures: true, large: false, contrast: false };
function fillSettings(s) {
  s = obj(s); for (var k in DEFAULTS) if (!(k in s) || (DEFAULTS[k] !== null && typeof s[k] !== typeof DEFAULTS[k])) s[k] = copy(DEFAULTS[k]);
  if (!LEVELS[s.level]) s.level = "easy"; if (!WAYS[s.way]) s.way = "ask"; if (["piper", "reader", "system"].indexOf(s.voiceKind) < 0) s.voiceKind = "piper"; if ([0.85, 1, 1.15, 1.3, 1.6].indexOf(s.voiceRate) < 0) s.voiceRate = 1; if ([50, 70, 85, 100].indexOf(s.volume) < 0) s.volume = 85; if ([20, 40, 60].indexOf(s.ambVolume) < 0) s.ambVolume = 40; if (!isNum(s.rate, 0.3, 4)) s.rate = 1; s.voices = obj(s.voices); s.phoneVoices = obj(s.phoneVoices);
  D.ROLES.forEach(function (r) { if (!by(D.PIPER_VOICES, s.voices[r.id])) s.voices[r.id] = r.voice; }); return s;
}
function newPlayer(name, pin) {
  var id = "p" + Date.now().toString(36) + Math.floor(rng() * 1e6).toString(36);
  return { id: id, name: name, sex: "woman", calling: "bard", love: { name: "Rowan", sex: "man", calling: "knight", fav: {} }, two: false, pin: pin ? hash(id + pin) : 0, hearts: 0, stage: 0, coins: START, rich: 1, look: {}, llook: {}, special: "", lspecial: "", rooms: {}, acts: {}, wedown: {}, lvow: "", doc: "", craved: 0, dates: {}, nd: 0, known: {}, mine: {}, wed: {}, vow: "", ring: false, honey: "", wedMoon: -1,
    moon: 0, home: "", dreams: {}, kids: [], belly: null, birth: null, gifted: false, wrote: false, tips: 0, plays: {}, closet: [], wear: {}, worn: {}, cnt: {}, badges: {}, lv: 1, goal: null, quest: null, qday: 0, qbest: 0, streak: 0, seen: {}, log: [], made: Date.now() };
}
function isNum(x, a, b) { return typeof x === "number" && x >= a && x <= b; }
function fixPlayer(p) {
  p = obj(p); var d = newPlayer("Traveler", ""), k, lv = p.lv; if (!p.rich) p.coins = (isNum(p.coins, 0, 1e13) ? p.coins : 0) + START; for (k in d) if (!(k in p) || (d[k] !== null && (p[k] === null || typeof p[k] !== typeof d[k] || Array.isArray(p[k]) !== Array.isArray(d[k])))) p[k] = d[k];
  p.name = clean(p.name) || "Traveler"; if (!SEX[p.sex]) p.sex = "woman"; if (!by(D.CALLINGS, p.calling)) p.calling = "bard"; p.love = obj(p.love); p.love.name = (typeof p.love.name === "string" && clean(p.love.name)) || "Rowan"; if (!SEX[p.love.sex]) p.love.sex = "man"; if (!by(D.CALLINGS, p.love.calling)) p.love.calling = "knight";
  p.love.fav = obj(p.love.fav); D.TOPICS.forEach(function (t) { if (!isNum(p.love.fav[t[0]], 0, 3)) { delete p.known[t[0]]; if (p.two) delete p.love.fav[t[0]]; else p.love.fav[t[0]] = Math.floor(rng() * 4); } if (t[0] in p.mine && !isNum(p.mine[t[0]], 0, 3)) delete p.mine[t[0]]; });
  ["dates", "plays", "known", "badges", "dreams", "cnt", "acts"].forEach(function (m) { for (var i in p[m]) if (!isNum(p[m][i], 0, 1e9) && !(m === "cnt" && i === "known")) delete p[m][i]; }); p.cnt.known = obj(p.cnt.known); for (k in p.cnt.known) if (!isNum(p.cnt.known[k], 0, 1e9)) delete p.cnt.known[k]; for (k in p.seen) if (!Array.isArray(p.seen[k])) delete p.seen[k];
  ["hearts", "moon", "nd", "craved"].forEach(function (n) { if (!isNum(p[n], 0, 1e9)) p[n] = 0; }); if (!isNum(p.coins, 0, 1e13)) p.coins = START; p.coins = Math.floor(p.coins); fixLook(p, "look", p.name); fixLook(p, "llook", p.love.name); p.special = grownUp(p.special) ? clean(p.special, 80) : ""; p.lspecial = grownUp(p.lspecial) ? clean(p.lspecial, 80) : ""; p.lvow = clean(p.lvow, 400); if (!by(D.DOCTORS, p.doc)) p.doc = "";
  for (k in p.wedown) if (!witem(k) || typeof p.wedown[k] !== "string" || !clean(p.wedown[k], 120)) delete p.wedown[k]; else p.wedown[k] = clean(p.wedown[k], 120);
  for (k in p.rooms) { var q = obj(p.rooms[k]); if (!by(D.ROOMS, k) || !D.THEMES[q.t] || !D.COLORS[q.c] || !D.LIGHTS[q.l]) delete p.rooms[k]; else p.rooms[k] = { t: +q.t, c: +q.c, l: +q.l, p: D.PIECES[k].map(function (x, i) { return Array.isArray(q.p) && q.p[i] ? 1 : 0; }) }; } if (!isNum(p.stage, 0, 5)) p.stage = 0; p.stage = Math.floor(p.stage);
  for (k in p.wed) if (!witem(k) || !(witem(k)[3][p.wed[k]] || (p.wed[k] === OWN && p.wedown[k]))) delete p.wed[k]; if (p.home && !by(D.HOMES, p.home)) p.home = "";
  p.kids = p.kids.filter(function (c) { return c && typeof c.n === "string" && isNum(c.born, -1e6, 1e9); }); p.kids.forEach(function (c) { c.n = cap(clean(c.n)) || "Star"; if (c.sex !== "girl") c.sex = "boy"; c.nature = c.nature || "sunny"; c.gift = c.gift || D.GIFTS[0]; });
  if (p.belly && !(isNum(p.belly.n, 1, 4) && isNum(p.belly.m, 0, 9))) p.belly = null; if (p.birth && !(Array.isArray(p.birth) && p.birth.length > 0 && p.birth.length < 5)) p.birth = null; p.log = p.log.filter(function (x) { return x && typeof x.t === "string" && x.t; }); p.log.forEach(function (x) { if (!isNum(x.m, 0, 1e9)) x.m = 0; x.t = clean(x.t, 600); }); p.birthNames = null; if (p.birth) p.birth = p.birth.map(function (s) { return s === "girl" ? "girl" : "boy"; }); if (p.belly && ["you", "love", "tree"].indexOf(p.belly.who) < 0) p.belly.who = "tree"; p.kids.forEach(function (c) { if (typeof c.nature !== "string") c.nature = "sunny"; if (typeof c.gift !== "string") c.gift = D.GIFTS[0]; }); p.vow = clean(p.vow, 400); if (p.belly) fixBelly(p.belly);
  p.closet = p.closet.filter(function (t) { return typeof t === "string" && clean(t, 80) && grownUp(t); }).map(function (t) { return clean(t, 80); }).slice(0, 9); ["you", "love"].forEach(function (w) { if (typeof p.wear[w] !== "string" || !costume(p, p.wear[w])) p.wear[w] = ""; }); for (k in p.worn) if (!by(D.COSTUMES, k)) delete p.worn[k];
  // A tale from before there were levels begins at the level that fits its love, and nobody loses anything
  p.lv = isNum(lv, 1, LEVELS_ALL + 1) ? Math.floor(lv) : LV_AT[p.stage]; if (p.stage === 5) p.lv = Math.max(p.lv, ALTAR); else p.lv = Math.min(p.lv, ALTAR); if (p.stage === 4) p.lv = Math.max(p.lv, ASK_AT);
  ["qday", "qbest", "streak"].forEach(function (n) { p[n] = isNum(p[n], 0, 1e7) ? Math.floor(p[n]) : 0; }); k = p.quest; p.quest = k && typeof k === "object" && typeof k.k === "string" && Object.prototype.hasOwnProperty.call(D.QUESTS, k.k) && isNum(k.day, 0, 1e7) && isNum(k.from, 0, 1e9) ? { day: Math.floor(k.day), k: k.k, n: D.QUESTS[k.k][2], from: Math.min(k.from, total(p, k.k)), done: k.done ? 1 : 0 } : null;
  k = p.goal; p.goal = k && typeof k === "object" && (PLAYFUL.indexOf(k.k) >= 0 || /^(hearts|room|dream)$/.test(k.k)) && isNum(k.n, 1, 100) && isNum(k.from, 0, 1e9) ? { k: k.k, n: Math.floor(k.n), from: Math.min(k.from, total(p, k.k)) } : null; return p;
}
function fixLook(p, k, name) { var l = {}, old = obj(p[k]); D.LOOKS.forEach(function (x) { var v = old[x[0]]; l[x[0]] = typeof v === "number" && x[2][v] !== undefined ? v : hash(name + x[0]) % x[2].length; }); p[k] = l; }
function fixBelly(b) { b.n = Math.floor(b.n); if (!Array.isArray(b.sexes) || b.sexes.length !== b.n || b.sexes.some(function (s) { return s !== "girl" && s !== "boy"; })) { b.sexes = []; for (var i = 0; i < b.n; i++) b.sexes.push(rng() < 0.5 ? "girl" : "boy"); } if (!isNum(b.seen, -1, 9)) b.seen = -1; if (!D.CRAVINGS[b.crave]) b.crave = -1; b.told = !!b.told; }
function newGame(store, plat) {
  store = obj(store); store.settings = fillSettings(store.settings); store.players = obj(store.players);
  for (var id in store.players) { store.players[id] = fixPlayer(store.players[id]); store.players[id].id = id; } if (!store.players[store.last]) store.last = null;
  plat = plat || {}; if (store.settings.speakMenus === null) store.settings.speakMenus = !!plat.speakMenus;
  return { store: store, S: store.settings, plat: plat, P: null, page: { id: "signin" }, pv: 1, live: null, run: null, dirty: false, sent: {} };
}
function dirty(G) { G.dirty = true; }
function go(G, id, extra) { G.page = Object.assign({ id: id }, extra || {}); G.pv++; dirty(G); }

// ---- Words: names, voices, lines -------------------------------------------------------------------------------------------
function calling(id) { return by(D.CALLINGS, id); }
function voiceOf(P, w) { return w === "n" ? "narrator" : w === "e" ? "ember" : w === "d" ? (by(D.DOCTORS, P.doc) || D.DOCTORS[0])[2] : w === "y" ? (P.sex === "man" ? "man" : "woman") : P.love.sex === "man" ? "man2" : P.love.sex === "woman" ? "woman2" : P.sex === "man" ? "woman2" : "man2"; }
function fill(P, t, more) {
  var w = Object.assign({ you: P.name, love: P.love.name, her: WORDS[P.love.sex].her, him: WORDS[P.love.sex].him, yher: WORDS[P.sex].her, yhim: WORDS[P.sex].him, yhair: hairText(P.look), yeyes: eyeText(P.look), lhair: hairText(P.llook), leyes: eyeText(P.llook), yscent: D.LOOKS[8][2][P.look.scent] }, more || {});
  return t.replace(/\{(\w+)\}/g, function (all, k) { return k in w ? w[k] : all; }).replace(/(^|[.!?] )([a-z])/g, function (all, a, b) { return a + b.toUpperCase(); });
}
function hairText(l) { return D.HAIRS[l.hair].replace("{c}", D.LOOKS[1][2][l.color]); }
function eyeText(l) { var e = D.LOOKS[2][2][l.eyes]; return /,/.test(e) ? "one blue eye and one green eye" : e + " eyes"; }
function lookText(P, w) {
  var l = w === "love" ? P.llook : P.look, n = w === "love" ? P.love.name : P.name, s = w === "love" ? P.lspecial : P.special, o = function (i) { return D.LOOKS[i][2][l[D.LOOKS[i][0]]]; };
  return n + " has " + hairText(l) + " and " + eyeText(l) + ". " + n + " is " + o(4) + " and " + o(5) + ", with " + o(3) + " skin and " + o(6) + ". " + n + " likes to wear " + o(7) + ", smells of " + o(8) + ", and always brings " + o(9) + "." + (s ? " And what is special about " + n + ": " + s.replace(/[.!?\s]+$/, "") + "." : "");
}
function role(P, w) { var s = w === "love" ? P.love.sex : P.sex, n = w === "love" ? P.love.name : P.name; return n + (s === "woman" ? ", the bride" : s === "man" ? ", the groom" : ""); }
function speaker(P, w) { return w === "n" ? "" : (w === "e" ? "Ember" : w === "d" ? (by(D.DOCTORS, P.doc) || D.DOCTORS[0])[1] : w === "y" ? P.name : P.love.name) + ": "; }
function pick(l) { return rng.pick(l); }
// Shows a page of the tale, and speaks it. lines: "who|text" or "#sound". items: the buttons.
function scene(G, id, title, lines, items, o) {
  o = o || {}; var P = G.P, ev = [H], ls = [], g0;
  // A game that reached the goal of the level says so, and then the way home is the first button
  if (/^(gameend|quizend)$/.test(id) && (g0 = goalOf(G)) && g0.k !== "stage" && goalAt(P, g0) >= g0.n) { lines = lines.concat(["n|That was the goal of level " + P.lv + ". Your prize is waiting at home."]); items.forEach(function (b) { b.main = b.act === "home"; }); }
  if (/^(gameend|quizend)$/.test(id) && P.quest && !P.quest.done && goalAt(P, P.quest) >= P.quest.n) { lines = lines.concat(["n|That was the daily quest! Its prize is waiting at home."]); items.forEach(function (b) { b.main = b.act === "home"; }); }
  lines = lines.map(function (l) { return l.charAt(0) === "#" ? l : l.slice(0, 2) + fill(P, l.slice(2), o.words); });
  var used = {}, cues = 0; lines.forEach(function (l, i) { var c; if (l.charAt(0) === "#") { used[l.slice(1)] = 1; ev.push(ls.length ? { after: l.slice(1) } : snd(l.slice(1))); } else {
    // The narrator mentions something? Then you hear it: at most three in a scene, and never one of them twice. Not in a quiz: it could give the answer away.
    if (l.charAt(0) === "n" && !/^(quiz|gameend|theme|room|color$|light$)/.test(id) && cues < 3 && !(i && lines[i - 1].charAt(0) === "#") && (c = MVS.cue(l.slice(2))) && !used[c] && lines.indexOf("#" + c) < 0) { used[c] = 1; cues++; ev.push(ls.length ? { after: c, soft: true } : snd(c)); }
    ls.push(speaker(P, l.charAt(0)) + l.slice(2)); ev.push(say(l.slice(2), voiceOf(P, l.charAt(0)))); } });
  go(G, id, Object.assign({ title: fill(P, title), lines: ls, items: items, told: ev, back: "home" }, o)); return ev;
}
function chooser(P, n) { return P.two ? [X((n % 2 ? P.love.name : P.name) + " chooses now.")] : []; }
function remember(P, t) { P.log.push({ m: Math.floor(P.moon), t: fill(P, t) }); if (P.log.length > 120) P.log.shift(); }
function bump(G, k) { G.P.cnt[k] = (G.P.cnt[k] || 0) + 1; dirty(G); }
function badge(G, id) { if (G.P.badges[id]) return []; var b = by(D.BADGES, id); G.P.badges[id] = Math.floor(G.P.moon) + 1; dirty(G); return [{ after: "badge" }, say("You earned a badge: " + b[1] + "!")]; }
function pay(G, n) { G.P.coins += n; dirty(G); return n > 0 ? [snd("cash", 0, 0.7)] : []; }
function love(G, n) { G.P.hearts += n; dirty(G); return n > 0 ? [snd("hearts", 0, 0.7)] : []; }
function when(m) { var y = Math.floor(m / 12), r = m % 12; return !m ? "At the beginning" : "After " + [y ? count(y, "year") : "", r ? count(r, "moon") : ""].filter(Boolean).join(" and "); }
function knownCount(P) { return Object.keys(P.known).length; }

// ---- What comes next: the N button --------------------------------------------------------------------------------------------
function freshDate(P) { var l = D.DATES.filter(function (d) { return d.stage <= Math.min(3, P.stage) && !P.dates[d.id]; }); if (!l.length) { l = D.DATES.filter(function (d) { return d.stage <= P.stage; }).sort(function (a, b) { return P.dates[a.id] - P.dates[b.id]; }); } return l[0]; }
function cost(P) { return D.WEDDING.filter(function (w) { return !(w[0] in P.wed); }); }
function cheapest(w) { return Math.min.apply(null, w[3].map(function (c) { return c[1]; })); }
function next(G) {
  var P = G.P, d = freshDate(P), missing, x; if (P.birth) return ["Meet your " + (P.birth.length > 1 ? "babies" : "baby"), "naming"];
  if (P.stage === 3 && P.hearts >= D.STAGE_AT[4] && P.lv >= ASK_AT) return ["The big question", "ask"]; if (P.stage === 2 && P.hearts >= D.STAGE_AT[3] && P.nd >= 4) return ["Something hangs in the air. Go to the garden wall", "confess"];
  if (P.stage === 4) { missing = cost(P); if (!missing.length) return P.vow ? ["Your wedding day!", "ceremony"] : ["Write your vows", "vows"]; x = missing[0]; return cheapest(x) > P.coins ? ["Earn money for the wedding, in the Hall of Games", "games"] : ["Plan the wedding: " + low(x[1]).replace("{love}", P.love.name), "wed:" + x[0]]; }
  if (P.stage === 5) { if (!P.honey) return ["Choose your honeymoon", "honeymoon"]; if (!P.home) return P.coins >= D.HOMES[0][2] ? ["Choose your first home", "homes"] : ["Earn money for your first home, in the Hall of Games", "games"]; if (P.belly && !P.doc) return ["Choose your doctor", "doctors"]; if (P.belly && P.belly.seen < Math.floor(P.belly.m)) return ["Go to the doctor", "doctor"]; if (P.belly && P.belly.crave >= 0) return ["A craving, in the middle of the night", "craving"]; if (P.belly) return ["Let a moon go by, and wait for the " + (P.belly.told && P.belly.n > 1 ? "babies" : "baby"), "pass:1"]; if (!P.kids.length && !P.cnt.asked) return ["Talk about children, if you like", "family"]; }
  if (P.nd > 0 && knownCount(P) < Math.min(D.TOPICS.length, P.nd * 2)) return ["Talk with " + P.love.name + ", and get to know " + WORDS[P.love.sex].him, "talk"];
  if (P.stage === 5 && P.coins >= 8000 && Object.keys(P.rooms).length < D.ROOMS.length && Object.keys(P.rooms).length * 2 <= (P.cnt.date || 0)) { x = D.ROOMS.filter(function (y) { return !P.rooms[y[0]]; })[0]; return ["Decorate " + low(x[1]), "themes:" + x[0]]; }
  if (P.stage === 5 && P.home) { x = D.DREAMS.filter(function (y) { return !P.dreams[y[0]] && y[2] <= P.coins; })[0]; if (x && Object.keys(P.dreams).length * 3 < (P.cnt.date || 0)) return ["Make a dream come true", "future"]; }
  x = goalGo(G); if (x) return x;
  return [(P.nd ? "Go on a date: " : "Your first date: ") + d.name, "date:" + d.id];
}

// ---- Two hundred levels ------------------------------------------------------------------------------------------------------
// P.lv is the level you are playing now, 1 to 200, and 201 when all are done. P.goal: { k: kind, n: how often, from: where the count began }
var LEVELS_ALL = 200, ALTAR = 20, ASK_AT = 15, LV_AT = [1, 4, 7, 11, 16, 21], PLAYFUL = ["date", "act", "trivia", "riddle", "know", "gift", "letter", "dance", "search", "harp", "pairs", "flight", "mixed", "potion", "dare", "match", "play", "massage", "cosy", "honey"];
var COUNTER = { dance: "g_dance", flight: "g_flight", harp: "g_harp", search: "g_search" }, HALL = { trivia: "trivia:all", riddle: "riddles", dance: "play:dance", flight: "play:flight", harp: "play:harp", search: "words", mixed: "mixed", pairs: "pairs", potion: "potion", match: "match", dare: "dare", know: "know", letter: "letter", massage: "massage", play: "bedroom", act: "todo", gift: "shop", honey: "honeymoon" };
function chapter(lv) { return D.CHAPTERS[Math.floor((lv - 1) / 10)]; }
function levelName(lv) { var t = chapter(lv)[1][(lv - 1) % 10]; return /^I /.test(t) ? t : low(t); }
function total(P, k) { return k === "hearts" ? P.hearts : k === "room" ? Object.keys(P.rooms).length : k === "dream" ? Object.keys(P.dreams).length : P.cnt[COUNTER[k] || k] || 0; }
function planned(P) { return D.WEDDING.length - cost(P).length; }
function goalAt(P, g) { return g.k === "known" ? knownCount(P) : g.k === "stage" ? P.stage : g.k === "plan" ? (P.stage > 4 ? 9 : planned(P)) : g.k === "vow" ? (P.vow || P.stage > 4 ? 1 : 0) : Math.max(0, total(P, g.k) - g.from); }
function possible(G, g) {   // can it be done at all? Otherwise there is another goal
  var P = G.P, k = g.k, left = g.n - (g.from === undefined ? 0 : goalAt(P, g)); if (k === "match") return G.S.bedroom; if (k === "play" || k === "massage") return bedroomOpen(G); if (k === "know") return knownCount(P) >= 4; if (k === "honey") return P.stage === 5; if (k === "cosy") return P.stage === 5 && Object.keys(P.rooms).length > 0;
  if (k === "room") return P.stage === 5 && !!P.home && D.ROOMS.length - Object.keys(P.rooms).length >= left; if (k === "dream") return P.stage === 5 && !!P.home && D.DREAMS.length - Object.keys(P.dreams).length >= left; return true;
}
function goalOf(G) {   // the goal of this level. It is chosen when the level begins, and stays
  var P = G.P, g = P.goal, lv = P.lv, c, l, i; if (lv > LEVELS_ALL) return null; if (lv <= ALTAR && /^(known|stage|plan|vow)$/.test(D.ROAD[lv - 1][0])) return { k: D.ROAD[lv - 1][0], n: D.ROAD[lv - 1][1], from: 0 };
  if (g && possible(G, g)) return g; c = Math.floor((lv - 1) / 10); if (lv <= ALTAR) l = [D.ROAD[lv - 1][0]]; else { l = D.LIFE[(lv - 1) % 10]; i = c % l.length; l = l.slice(i).concat(l.slice(0, i)); }
  l = l.concat(PLAYFUL).filter(function (k) { return possible(G, { k: k, n: 1 }); }); return setGoal(P, l[0]);
}
function setGoal(P, k) { var c = Math.floor((P.lv - 1) / 10), n = P.lv <= ALTAR ? (D.ROAD[P.lv - 1][0] === k ? D.ROAD[P.lv - 1][1] : 1) : k === "hearts" ? 10 + c * 2 : k === "date" ? ((P.lv - 1) % 10 ? 2 : 1) + (c > 11 ? 1 : 0) : /^(act|gift|dare|trivia|riddle)$/.test(k) ? 1 + Math.floor(c / 7) : 1; P.goal = { k: k, n: n, from: total(P, k) }; return P.goal; }
function goalText(P, g) { var t = D.GOALS[g.k]; return fill(P, (g.k === "stage" ? t[2][g.n] : t[g.n === 1 ? 0 : 1]).replace("{n}", g.n)); }
function goalSays(G) { var P = G.P, g = goalOf(G); return g ? cap(goalText(P, g)) + "." + (g.n > 1 && g.k !== "stage" ? " So far: " + Math.min(g.n, goalAt(P, g)) + " of " + g.n + "." : "") : "All two hundred levels are done."; }
function reward(lv) { return lv % 10 ? 1000 + lv * 100 : 20000 + lv * 1000; }
// Looks if the goal is reached. The news wait in G.news until you are on the first page again, so that they never talk into a story.
function climb(G) {
  var P = G.P, g, lv; G.news = G.news || []; while ((g = goalOf(G)) && goalAt(P, g) >= g.n) { lv = P.lv++; P.goal = null; P.coins += reward(lv); if (lv % 10 === 0) P.hearts += 5; if (lv === LEVELS_ALL) remember(P, "{you} and {love} finished all two hundred levels."); G.news.push(lv); dirty(G); }
}
function tellLevels(G) {
  var P = G.P, l = G.news || [], sum = 0, big = l.filter(function (x) { return x % 10 === 0; })[0], c, t; G.news = []; if (!l.length) return null; l.forEach(function (x) { sum += reward(x); });
  t = ["n|" + (l.length > 1 ? "Levels " + l[0] + " to " + l[l.length - 1] + " are" : "Level " + l[0] + ", " + levelName(l[0]) + ", is") + " done. You get " + coins(sum) + "."]; if (P.lv <= LEVELS_ALL) t.push("n|Now comes level " + P.lv + ": " + levelName(P.lv) + ". " + goalSays(G));
  if (!big) return { lines: ["#sparkle"].concat(t) }; c = chapter(big); return { big: big, lines: ["#fanfare", t[0], "n|That was chapter " + big / 10 + ": " + low(c[0]) + ". You keep something from it: " + c[2] + ".", c[3]].concat(big === LEVELS_ALL ? ["#bells", "n|You have finished the whole game, and the story goes on for as long as you like."] : t.slice(1)) };
}
function goalGo(G) {   // [what the button says, where it leads]
  var P = G.P, g = goalOf(G), k = g && g.k, x, t; if (!g) return null; t = "Level " + P.lv + ": " + low(goalText(P, g));
  if (/^(stage|date|hearts)$/.test(k)) return null; if (k === "known") return [t, "talk"]; if (k === "plan" || k === "vow") return P.stage === 4 ? [t, k === "vow" ? "vows" : "wedding"] : null; if (/^(act|gift|room|dream|honey)$/.test(k) && P.coins < 8000) return ["Earn money in the Hall of Games", "games"];
  if (k === "room") { x = D.ROOMS.filter(function (y) { return !P.rooms[y[0]]; })[0]; return [t, "themes:" + x[0]]; } if (k === "cosy") return [t, "evening:" + Object.keys(P.rooms)[(P.cnt.cosy || 0) % Object.keys(P.rooms).length]]; if (k === "dream") return [t, "future"]; return [t, HALL[k]];
}
function levels(G, note) {
  var P = G.P, g, n, items = []; climb(G); g = goalOf(G); G.run = null;
  if (g) { n = goalGo(G) || (/^(date|hearts)$/.test(g.k) ? ["Go on a date: " + freshDate(P).name, "date:" + freshDate(P).id] : next(G)); items.push(B(n[0], n[1], "n", true)); if (!/^(known|stage|plan|vow)$/.test(g.k)) items.push(B("I would like another goal", "newgoal", "g")); items.push(X("The prize for this level: " + coins(reward(P.lv)) + (P.lv % 10 ? "." : ", 5 hearts, and a keepsake."))); }
  D.CHAPTERS.forEach(function (c, i) { var a = i * 10 + 1, z = a + 9; items.push(X("Chapter " + (i + 1) + ", levels " + a + " to " + z + ": " + low(c[0]) + ". " + (P.lv > z ? "Done. Your keepsake: " + c[2] + "." : P.lv >= a ? "You are here. " + (P.lv - a) + " of 10 done." : i < 2 || P.stage === 5 ? "Still to come." : "It opens after the wedding."))); });
  items.push(B("Home", "home", "b", !g)); n = g ? "Level " + P.lv + " of 200: " + levelName(P.lv) + ". " + goalSays(G) : goalSays(G); go(G, "levels", { title: "Your levels", back: "home", lines: [n], items: items }); return [H, help((note ? note + " " : "") + n)];
}
function newGoal(G) {   // somebody does not like this one? Then the next one in the list
  var P = G.P, g, i, k, j; climb(G); g = goalOf(G); if (!g || /^(known|stage|plan|vow)$/.test(g.k)) return levels(G); i = PLAYFUL.indexOf(g.k); for (j = 1; j <= PLAYFUL.length; j++) { k = PLAYFUL[(i + j + PLAYFUL.length) % PLAYFUL.length]; if (k !== g.k && possible(G, { k: k, n: 1 })) break; } setGoal(P, k); dirty(G); return levels(G, "Here is another goal.");
}

// ---- The daily quest: one a day, by the clock of this device --------------------------------------------------------------------
// P.quest: { day, k, n, from, done }. P.streak: days in a row, P.qday: the last day a quest was done. A clock that is turned back brings no new quest.
function today(G) { var t = G.plat.now ? G.plat.now() : Date.now(); return Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / 86400000); }
function newQuest(G, day, not) {
  var P = G.P, l = Object.keys(D.QUESTS).filter(function (k) { return possible(G, { k: k, n: 1 }); }), i = hash(P.id + "q" + day) % l.length, k = l[i]; if (not) k = l[(l.indexOf(not) + 1) % l.length];
  P.quest = { day: day, k: k, n: D.QUESTS[k][2], from: total(P, k), done: 0 }; dirty(G); return P.quest;
}
function questOf(G) { var P = G.P, q = P.quest, d = today(G); return !q || d > q.day || (!q.done && !possible(G, q)) ? newQuest(G, q ? Math.max(d, q.day) : d) : q; }
function inARow(G) { return G.P.qday >= G.P.quest.day - 1 ? G.P.streak : 0; }
function questPrize(s) { return 3000 + 2000 * Math.min(s, 7) + (s % 7 ? 0 : 50000); }
// Looks if the quest is done, pays the prize, and brings the new one on a new day. Gives back what is told on the first page.
function questNews(G) {
  var P = G.P, q = P.quest, old, m, s, out = []; if (q && !q.done && possible(G, q) && goalAt(P, q) >= q.n) {
    P.streak = s = P.qday === q.day - 1 ? P.streak + 1 : 1; q.done = 1; P.qday = q.day; P.qbest = Math.max(P.qbest, s); m = questPrize(s); P.coins += m; P.hearts += s % 7 ? 2 : 10; bump(G, "quests"); dirty(G);
    out = ["#sparkle", "n|The daily quest is done: " + low(D.QUESTS[q.k][0]) + ". You get " + coins(m) + " and " + (s % 7 ? 2 : 10) + " hearts." + (s > 1 ? " That is " + s + " days in a row." : ""), s % 7 ? pick(D.QUEST_DONE) : "e|Seven days in a row! I baked a cake. It is a little bit on fire."]; }
  old = P.quest; q = questOf(G); if (q !== old && !q.done) out.push("n|A new daily quest: " + low(D.QUESTS[q.k][0]) + ". " + cap(goalText(P, q)) + "."); return out;
}
function questSays(G) { var P = G.P, q = questOf(G); return q.done ? "Done for today. The next one comes tomorrow." : cap(goalText(P, q)) + "." + (q.n > 1 ? " So far: " + Math.min(q.n, goalAt(P, q)) + " of " + q.n + "." : ""); }
function questPage(G, note) {
  var P = G.P, q, items = [], n, s; G.run = null; q = questOf(G); if (!q.done && goalAt(P, q) >= q.n) return home(G); s = inARow(G); n = cap(low(D.QUESTS[q.k][0])) + ". " + questSays(G);
  if (!q.done) items.push(B(cap(goalText(P, q)), q.k === "date" ? "date:" + freshDate(P).id : q.k === "cosy" ? "evening:" + Object.keys(P.rooms)[0] : HALL[q.k], "n", true), B("I would like another quest", "newquest", "g"), X("The prize today: " + coins(questPrize(s + 1)) + " and " + ((s + 1) % 7 ? 2 : 10) + " hearts."));
  items.push(X(s ? count(s, "day") + " in a row. Your best: " + count(P.qbest, "day") + "." : "Do a quest every day, and the prize grows. The seventh day in a row brings 50,000 dollars more."), X(count(P.cnt.quests || 0, "daily quest") + " done in all."), B("Home", "home", "b", !!q.done));
  go(G, "quest", { title: "The daily quest", back: "home", lines: [n].concat(q.done ? [] : [D.QUESTS[q.k][1]]), items: items }); return [H, help((note ? note + " " : "") + n + (q.done ? "" : " " + D.QUESTS[q.k][1]))];
}

// ---- Dates ------------------------------------------------------------------------------------------------------------------------------
function dateStart(G, id) { var d = by(D.DATES, id), P = G.P; if (!d || d.stage > P.stage) return act2(G, "dates"); G.run = { d: d, b: 0, h: 0 };
  return scene(G, "datetrip", d.name, ["n|How will you get there? You have " + coins(P.coins) + "."], chooser(P, 1).concat(D.TRIPS.map(function (t, i) { return B(t[0] + (t[1] ? ", " + coins(t[1]) : ""), "trip:" + i, String(i + 1), !i); }), [B("Somewhere else", "dates", "b")]), { back: "dates", pic: "lanterns", amb: "amb_garden" }); }
function trip(G, i) {
  var P = G.P, r = G.run, t = D.TRIPS[+i]; if (!r || !r.d || r.b || r.gone || !t) return []; if (t[1] > P.coins) return [snd("bad"), help("That costs " + coins(t[1]) + ", and you have " + coins(P.coins) + ".")]; r.gone = true; P.coins -= t[1]; r.h += t[3];
  return dateBeat(G, [t[2]].concat(P.nd ? (P.nd % 2 ? [pick(D.LOOKED)] : []) : ["n|You see {love} for the first time: {lhair}, {leyes}, and " + D.LOOKS[6][2][P.llook.face] + ".", "l|" + calling(P.love.calling).hello], r.d.open)); }
function dateBeat(G, before) {
  var P = G.P, r = G.run, b = r.d.beats[r.b], o = { amb: r.d.amb, pic: r.d.pic, back: "leavedate" };
  if (b) { r.order = rng.shuffle([0, 1, 2]); return scene(G, "date" + r.b, r.d.name, before.concat([b[0]]), chooser(P, r.b).concat(r.order.map(function (i, k) { return B(fill(P, b[1][i][0]), "dopt:" + i, String(k + 1), !k); })), o); }
  var k = P.stage >= 2 ? [["Kiss {love} good night", "kiss"], ["Hold {love} for a long time", "hug"], ["Say: one more dance, right here", "dance"]] : [["Ask: may I hold your hand on the way home?", "hand"], ["Say: I would like to see you again", "again"], ["Bow deeply, and fall over your own feet", "fall"]];
  return scene(G, "dateend", r.d.name, before.concat([r.d.end]), chooser(P, 2).concat(k.map(function (x, i) { return B(fill(P, x[0]), "dend:" + x[1], String(i + 1), !i); })), o);
}
function dateChoice(G, i) {
  var P = G.P, r = G.run, o, c = calling(P.love.calling), hit; if (!r || !r.d || !r.gone || !r.d.beats[r.b] || !(o = r.d.beats[r.b][1][+i])) return []; hit = o[2] === c.likes; r.h += hit ? 4 : 2; r.b++;
  return dateBeat(G, [o[1]].concat(!P.two ? ["l|" + (hit ? c.yes : c.ok)] : [])).concat(snd("hearts", 0, hit ? 0.7 : 0.35));
}
var GOODNIGHT = { kiss: ["#kiss", "n|It is a slow kiss, with the whole evening in it."], hug: ["#heartbeat", "n|You stand there until your hearts agree on one rhythm."], dance: ["n|There is no music. There are two people turning slowly in front of a door. It is enough."], hand: ["l|You may. I was wondering when you would ask.", "n|Two hands, one shadow, and a very slow way home."], again: ["l|Good. Because I was going to come and find you anyway."], fall: ["#laugh", "l|Are you hurt? No? Then I may laugh now."] };
function dateEnd(G, how) {
  var P = G.P, r = G.run, t = GOODNIGHT[how], ev, more = [], first, n; if (!r || !r.d || !t || r.d.beats[r.b]) return []; n = r.h + 2; first = !P.dates[r.d.id]; P.dates[r.d.id] = (P.dates[r.d.id] || 0) + 1; P.nd++; bump(G, "date"); P.gifted = P.wrote = false; P.coins += 1500; if (first) remember(P, "A date with {love}: " + r.d.name + ".");
  G.run = null; P.hearts += n; more = grow(G); var walk = P.nd % 3 ? [] : [pick(D.ANYWHERE)], tip = P.tips < D.EMBER.length && !more.length ? [D.EMBER[P.tips++]] : [], moved = pass(G, 0.25);
  ev = scene(G, "after", "After the date", t.concat(walk, more, moved, tip, ["n|" + count(n, "heart") + " more. And it was payday: you both earn 1,500 dollars."]), [B("Home", "home", "n", true)], { amb: "amb_garden", pic: "garden" }); ev.push(snd("hearts", 0, 0.7));
  return ev.concat(badge(G, "first"), P.nd >= 5 ? badge(G, "dates5") : [], Object.keys(P.dates).length === D.DATES.length ? badge(G, "dates12") : []);
}
function grow(G) {
  var P = G.P;
  if (P.stage === 0 && P.hearts >= D.STAGE_AT[1]) { P.stage = 1; remember(P, "{you} and {love} became friends."); return ["n|Something has changed. You are not strangers any more. You are friends.", "l|You feel like somebody I already know. Is that strange?"]; }
  if (P.stage === 1 && P.nd >= 2 && P.hearts >= D.STAGE_AT[2]) { P.stage = 2; remember(P, "The first kiss of {you} and {love}."); return ["n|At the door, neither of you leaves.", "l|May I kiss you?", "y|I hoped you would ask.", "#kiss", "n|It is your first kiss. It is soft, and a little clumsy, and nobody ever forgets it. You are sweethearts now."]; }
  return [];
}

// ---- The two big moments ----------------------------------------------------------------------------------------------------------------
function confess(G, i) {
  var P = G.P, C = D.CONFESS; if (P.stage !== 2 || P.hearts < D.STAGE_AT[3]) return act2(G, "home");
  if (i === undefined) return scene(G, "confess", C.title, C.lines, C.opts.map(function (o, k) { return B(fill(P, o[0]), "confess:" + k, String(k + 1), !k); }), { amb: C.amb, pic: C.pic });
  P.stage = 3; remember(P, "{you} and {love} said I love you for the first time."); return scene(G, "confessed", "Madly in love", C.opts[clamp(+i || 0, 0, 2)][1].concat(["#kiss", C.ember, "n|You are madly in love. New places are open to you, and so is the door to the bedroom."]), [B("Home", "home", "n", true)], { amb: C.amb, pic: "lanterns" }).concat(love(G, 5), badge(G, "love"));
}
function ask(G, arg) {
  var P = G.P, A = D.ASK, p = String(arg || "").split("-"); if (P.stage !== 3 || P.hearts < D.STAGE_AT[4]) return act2(G, "home"); climb(G); if (P.lv < ASK_AT) return levels(G, "The big question opens at level " + ASK_AT + ".");
  if (!arg) return scene(G, "ask", "The big question", ["e|Today? Is it today? I have polished the ring four times!", "n|You know it, and {love} knows it. Who asks?"], [B("You ask " + P.love.name, "ask:you", "1", true), B(P.love.name + " asks you", "ask:love", "2")], { pic: "garden" });
  if (p[0] === "love") { if (p[1] !== "yes") return scene(G, "ask2", "The big question", A.theirs, [B("Say yes!", "ask:love-yes", "1", true), B("Say yes, and cry a little", "ask:love-yes", "2"), B("Say: I was about to ask you!", "ask:love-yes", "3")], { pic: "garden" }); return engaged(G, ["y|Yes! Of course, yes!", "n|{love} puts the ring on your finger with shaking hands."]); }
  if (p[1] === undefined) return scene(G, "ask3", "Where do you ask?", ["n|Where should it happen?"], A.where.map(function (w, k) { return B(w[0], "ask:you-" + k, String(k + 1), !k); }), { pic: "garden" });
  var w = A.where[clamp(+p[1] || 0, 0, 3)]; if (p[2] === undefined) return scene(G, "ask4", "How do you ask?", [w[1], "n|Your heart beats up to your ears. How do you do it?", "#heartbeat"], A.how.map(function (h, k) { return B(h[0], "ask:you-" + p[1] + "-" + k, String(k + 1), !k); }), { pic: "garden" });
  return engaged(G, [A.how[clamp(+p[2] || 0, 0, 3)][1]].concat(A.yes));
}
function engaged(G, lines) { var P = G.P; P.stage = 4; P.ring = true; P.coins += 25000; remember(P, "{you} and {love} are engaged."); return scene(G, "engaged", "Engaged!", lines.concat(["#fanfare", "e|They said yes! Everybody! They said yes!", "n|Your friends give you 25,000 dollars for the wedding. Now you can plan it, one lovely thing at a time."]), [B("Plan the wedding", "wedding", "n", true), B("Home", "home", "b")], { pic: "lanterns" }).concat(badge(G, "engaged")); }

// ---- Talking ---------------------------------------------------------------------------------------------------------------------------------
function talk(G) {
  var P = G.P, open = D.TOPICS.filter(function (t) { return !P.known[t[0]]; }), l = rng.shuffle(open).slice(0, 3), items = l.map(function (t, i) { return B("Ask: " + t[1], "topic:" + t[0], String(i + 1), !i); });
  if (knownCount(P) >= 4) items.push(B("The quiz: how well do you know " + P.love.name + "?", "know", "k", !l.length)); items.push(B("What you know about each other", "facts", "f"), B("Write a love letter", "letter", "l"), B("Home", "home", "b"));
  return scene(G, "talk", "Talking with {love}", [l.length ? pick(["n|You sit close together, with something warm to drink. There is so much to ask.", "l|Ask me anything. I will tell you the truth, or something better.", "l|Come, sit. What do you want to know?"]) : "l|You know everything about me now. And you are still here. That is the best part."], items, { amb: "amb_home", pic: "home" });
}
function topicPage(G, id) {
  var P = G.P, t = by(D.TOPICS, id), a; if (!t) return talk(G);
  if (P.two && !(id in P.love.fav)) return scene(G, "topicl", cap(t[2]), ["y|" + t[1], "n|{love}, it is your turn. What do you say?"], t[3].map(function (x, i) { return B(cap(x[0]), "theirs:" + id + "-" + i, String(i + 1), !i); }), { amb: "amb_home", pic: "home", back: "talk" });
  a = t[3][P.love.fav[id]]; return scene(G, "topic", cap(t[2]), (P.two ? [] : ["y|" + t[1]]).concat(["l|" + cap(a[0]) + ". " + a[1], "l|And you?"]), t[3].map(function (x, i) { return B(cap(x[0]), "mine:" + id + "-" + i, String(i + 1), !i); }), { amb: "amb_home", pic: "home", back: "talk" });
}
function mine(G, arg) {
  var P = G.P, id = arg.split("-")[0], i = +arg.split("-")[1], t = by(D.TOPICS, id), fresh, same; if (!t || !t[3][i] || !(id in P.love.fav)) return talk(G); fresh = !P.known[id]; P.known[id] = 1; P.mine[id] = i; same = P.love.fav[id] === i; P.hearts += fresh ? (same ? 3 : 2) : 0; var more = knownCount(P) < Math.min(D.TOPICS.length, P.nd * 2);
  return scene(G, "told", cap(t[2]), ["y|" + cap(t[3][i][0]) + ".", same ? pick(["l|No! You too? I knew it. I knew it from the start.", "l|The same as me! Give me your hand."]) : pick(["l|I like that. I will remember it.", "l|That tells me so much about you. Go on.", "l|Really? I would never have guessed. I want to know everything."])].concat(grow(G)), more ? [B("Go on talking", "talk", "n", true), B("Home", "home", "b")] : [B("Home", "home", "n", true), B("Go on talking", "talk", "t")], { amb: "amb_home", pic: "home" }).concat(fresh ? [snd("hearts", 0, 0.6)] : []);
}
function facts(G) { var P = G.P, l = D.TOPICS.filter(function (t) { return P.known[t[0]]; }); go(G, "facts", { title: "What you know about each other", lines: [], back: "talk", items: (l.length ? l.map(function (t) { return X(cap(t[2]) + ". " + P.love.name + ": " + t[3][P.love.fav[t[0]]][0] + (t[0] in P.mine ? ". " + P.name + ": " + t[3][P.mine[t[0]]][0] : "") + "."); }) : [X("Nothing yet. Ask something!")]).concat([X(P.love.name + ", " + low(calling(P.love.calling).name) + ": " + calling(P.love.calling).about + "."), B("Back", "talk", "b", true)]) }); return [H, help("What you know about each other.")]; }

// ---- Quizzes: trivia, riddles, and how well you know each other --------------------------------------------------------------------------------
function quiz(G, kind, title, qs, again) { if (!qs.length) return act2(G, "games"); G.run = { quiz: kind, title: title, qs: qs, i: 0, me: 0, them: 0, again: again }; return ask1(G, []); }
function ask1(G, before) {
  var P = G.P, r = G.run, q = r.qs[r.i]; if (!q) return quizEnd(G, before);
  return scene(G, "quiz" + r.i, r.title, before.concat(["n|" + (P.two && r.quiz !== "know" ? "For " + (r.i % 2 ? P.love.name : P.name) + ". " : "") + q.q]), [X("Question " + (r.i + 1) + " of " + r.qs.length + ".")].concat(q.o.map(function (o, k) { return B(cap(o), "ans:" + k, String(k + 1), !k); })), { back: r.quiz === "know" ? "talk" : "games", pic: r.quiz === "riddle" ? "sky" : r.quiz === "know" ? "home" : "tavern", amb: r.quiz === "know" ? "amb_home" : "amb_hall" });
}
function answer(G, k) {
  var P = G.P, r = G.run, q, ok, extra = []; if (!r || !r.qs || !(q = r.qs[r.i]) || !q.o[+k]) return []; ok = q.o[+k] === q.a; r.i++;
  if (P.two && r.quiz !== "know") { if (ok) r[r.i % 2 ? "me" : "them"]++; } else { if (ok) r.me++; if (r.quiz !== "know") { if (rng() < 0.6) r.them++; } }
  extra = [ok ? pick(["n|Right!", "n|Yes, that is right!", "n|Correct!"]) : "n|No. It is: " + low2(q.a) + "."]; if (r.quiz === "know" && !P.two) extra.push(ok ? pick(["l|You remembered!", "l|Oh, you really listen to me."]) : pick(["l|We need to talk more. I would like that.", "l|I will forgive you for one kiss."]));
  var ev = ask1(G, extra); return ev.concat(snd(ok ? "good" : "bad"));
}
function low2(s) { return /^(The|A|An|About|Your|At|Its|Look|Hold|Small|Particles|Softly) ?/.test(s) ? low(s) : s; }
function quizEnd(G, before) {
  var P = G.P, r = G.run, n = r.qs.length, all = P.two && r.quiz !== "know" ? r.me + r.them : r.me, won = (all * 4 + (all === n ? 15 : 0)) * 100, t, ev; G.run = null;
  t = r.quiz === "know" ? "n|You know " + all + " of " + n + " answers." + (all === n ? " You know {love} by heart." : "") : P.two ? "n|{you} has " + r.me + ", and {love} has " + r.them + ". " + (r.me === r.them ? "A perfect match." : "The loser owes the winner a kiss.") : "n|You have " + r.me + " of " + n + ", and {love} has " + r.them + ". " + (r.me > r.them ? "You win! {love} pays with a kiss." : r.me < r.them ? "{love} wins, and collects a kiss." : "It is a tie. You both get a kiss.");
  P.coins += won; bump(G, r.quiz); ev = scene(G, "quizend", r.title, before.concat([t, "n|You earn " + coins(won) + "."]), [B("Play again", r.again, "a", true), B(r.quiz === "know" ? "Talk" : "Hall of Games", r.quiz === "know" ? "talk" : "games", "b"), B("Home", "home", "n")], { pic: "tavern", amb: "amb_hall" });
  if (r.quiz === "know") P.hearts += Math.ceil(all / 2); if (won) ev.push(snd("cash", 0, 0.7)); return ev.concat(all === n ? badge(G, { trivia: /^Trivia: adult/.test(r.title) ? "naughty" : "trivia", riddle: "riddle", know: "know" }[r.quiz]) : []);
}
function fresh(G, key, l, n) {   // questions that did not come up lately
  var P = G.P, seen = P.seen[key] || [], open = l.map(function (x, i) { return i; }).filter(function (i) { return seen.indexOf(i) < 0; }), got = rng.shuffle(open).slice(0, n); if (got.length < n) { seen = []; got = got.concat(rng.shuffle(l.map(function (x, i) { return i; }).filter(function (i) { return got.indexOf(i) < 0; })).slice(0, n - got.length)); }
  P.seen[key] = seen.concat(got); dirty(G); return got.map(function (i) { return l[i]; });
}
function trivia(G, kind) { var all = D.TRIVIA.filter(function (t) { return kind === "all" ? t[0] !== "adult" : t[0] === kind; }); return quiz(G, "trivia", "Trivia: " + low(D.TRIVIA_KINDS[kind] || "A mix of everything"), fresh(G, "t-" + kind, all, 8).map(function (t) { return { q: t[1], a: t[2], o: rng.shuffle(t.slice(2)) }; }), "trivia:" + kind); }
function riddles(G) { return quiz(G, "riddle", "Riddles of the sleepy dragon", fresh(G, "riddle", D.RIDDLES, 5).map(function (t) { return { q: t[0], a: t[1], o: rng.shuffle(t.slice(1)) }; }), "riddles"); }
function know(G) { var P = G.P, l = rng.shuffle(D.TOPICS.filter(function (t) { return P.known[t[0]]; })).slice(0, 6); if (l.length < 4) return talk(G); return quiz(G, "know", "How well do you know " + P.love.name + "?", l.map(function (t) { return { q: "What is the " + t[2] + " of " + P.love.name + "?", a: t[3][P.love.fav[t[0]]][0], o: t[3].map(function (x) { return x[0]; }) }; }), "know"); }

// ---- The Hall of Games ----------------------------------------------------------------------------------------------------------------------------
function games(G) {
  var hi = !G.P.cnt.hall; G.P.cnt.hall = 1; return scene(G, "games", "The Hall of Games", !hi ? [] : ["n|The Hall of Games is open all night. Everything you win here is paid in dollars, and a big wedding costs a lot of them."], [B("Trivia", "triviapage", "1", true), B("Word search, by ear", "words", "2"), B("Mixed-up words", "mixed", "3"), B("The starlight dance, live", "play:dance", "4"), B("Dragon flight, live", "play:flight", "5"), B("The moon harp", "play:harp", "6"), B("Pairs of sounds", "pairs", "7"), B("The potion", "potion", "8"), B("Riddles of the sleepy dragon", "riddles", "9"), B("Truth or dare, for couples", "dare", "t"), B("Learn the sounds", "sounds", "l")].concat(G.S.bedroom ? [B("Adult trivia: love after dark", "trivia:adult", "u"), B("The adult matching game", "match", "a")] : [], [B("Home", "home", "b")]), { amb: "amb_hall", pic: "tavern" }).concat(hi ? [] : [help("The Hall of Games. You have " + coins(G.P.coins) + ".")]);
}
function startLive(G, kind, arg) {
  var S = G.S, P = G.P, o = { level: S.level, noRush: S.noRush, known: P.cnt.known || (P.cnt.known = {}), force: G.plat.name === "linux" }, first = !P.cnt["did_" + kind], w;
  if (kind === "search") { w = by(D.WORDS, arg) || D.WORDS[0]; o.words = w[2]; o.title = w[1]; G.live = K.search(o); } else if (K[kind] && /^(dance|flight|harp)$/.test(kind)) G.live = K[kind](o); else return games(G);
  G.live.arg = arg; P.cnt["did_" + kind] = 1; G.run = null; go(G, "live"); var L = G.live, t = kind === "search" ? "The word search: " + L.title + ". " + K.key(L, "w")[0].say + " You are at the top left. The letter is " + L.g[0][0] + "." : { dance: "The music begins. Take " + P.love.name + " by the hand, and listen.", flight: "Biscuit spreads his wings. Hold on!", harp: "Listen to the harp." }[kind];
  return [H, snd(kind === "flight" ? "dragon" : "page")].concat(first ? [say(K.HELP[kind])] : [], [say(t)]);
}
function finish(G) {
  var L = G.live, P = G.P, k = L.k, won = 0, t, b = [], perfect; G.live = null; bump(G, "g_" + k);
  if (k === "search") { won = Math.max(10, L.places.length * 8 - L.hints * 4) * 100; t = "All " + L.places.length + " words are found, in " + time(L.t) + "."; if (!L.hints) b = badge(G, "search"); }
  else if (k === "harp") { won = L.right * 500; t = L.right ? "You played back " + count(L.right, "note") + "." : "The harp is a difficult lady. Try again."; if (L.right >= 10) b = badge(G, "harp"); }
  else { perfect = L.right === L.n; won = (L.right * 2 + (perfect ? 15 : 0)) * 100; t = L.right + " of " + L.n + " right, and " + L.best + " in a row. " + (k === "dance" ? (perfect ? "A perfect dance! " : "") + P.love.name + (L.right > L.n / 2 ? " is out of breath, and laughs." : " says that your feet are adorable.") : "Biscuit lands, and " + P.love.name + (L.right > L.n / 2 ? " cheers." : " picks a leaf out of your hair.")); if (perfect && k === "dance") b = badge(G, "dance"); }
  P.coins += won; P.cnt["best_" + k] = Math.max(P.cnt["best_" + k] || 0, L.right || 0);
  return scene(G, "gameend", { search: "The word search", dance: "The starlight dance", flight: "Dragon flight", harp: "The moon harp" }[k], ["n|" + t, "n|You earn " + coins(won) + "."], [B("Play again", k === "search" ? "words" : "play:" + k, "a", true), B("Hall of Games", "games", "b"), B("Home", "home", "n")], { pic: "tavern", amb: "amb_hall" }).concat(won ? [snd("cash", 0, 0.7)] : [], b);
}
function time(s) { s = Math.round(s); var m = Math.floor(s / 60); return (m ? count(m, "minute") + (s % 60 ? " and " : "") : "") + (s % 60 || !m ? count(s % 60, "second") : ""); }
function liveKey(G, k) { var L = G.live; if (k === "escape") { G.live = null; return games(G); } if (L.over) return []; return K.key(L, k); }
// Mixed-up words
function mix(w) { var s, n = 0; do { s = rng.shuffle(w.split("")).join(""); } while (s === w && n++ < 50); return s; }
function mixed(G) { var l = []; D.WORDS.forEach(function (w) { w[2].forEach(function (x) { if (x.length < { easy: 6, normal: 8, hard: 11 }[G.S.level] && l.indexOf(x) < 0) l.push(x); }); }); G.run = { mix: rng.shuffle(l).slice(0, 5), i: 0, won: 0, hint: 0 }; G.run.mixd = mix(G.run.mix[0]); return mixPage(G, []); }
function mixPage(G, before) {
  var r = G.run, w = r.mix[r.i], won; if (!w) { won = r.won; G.run = null; G.P.coins += won; bump(G, "mixed"); return scene(G, "gameend", "Mixed-up words", before.concat(["n|That was the last word. You earn " + coins(won) + "."]), [B("Play again", "mixed", "a", true), B("Hall of Games", "games", "b"), B("Home", "home", "n")], { pic: "tavern", amb: "amb_hall" }).concat(won ? [snd("cash")] : []); }
  var sp = r.mixd.split("").join(", "); return scene(G, "mixed" + r.i, "Mixed-up words", before.concat(["n|Word " + (r.i + 1) + " of 5. The letters are: " + sp + "." + (r.hint ? " It begins with " + w.slice(0, r.hint).split("").join(", ") + "." : "")]), [{ t: "entry", id: "word", label: "Which word is it?", max: 14, submit: "mixok" }, B("Check the word", "mixok", null, true), B("A hint", "mixhint"), B("Skip this word", "mixskip"), B("Hear the letters again", "again"), B("Hall of Games", "games")], { back: "games", pic: "tavern", amb: "amb_hall" });
}
function mixDo(G, cmd, values) {
  var r = G.run, w; if (!r || !r.mix || !(w = r.mix[r.i])) return []; if (cmd === "mixhint") { r.hint = Math.min(w.length - 1, r.hint + 1); return mixPage(G, []); }
  var got = clean(values.word).toUpperCase().replace(/[^A-Z]/g, ""), ok = cmd === "mixok" && (got === w || (got.length === w.length && got.split("").sort().join("") === w.split("").sort().join("") && D.WORDS.some(function (x) { return x[2].indexOf(got) >= 0; })));
  if (cmd === "mixok" && !ok) return [snd("bad"), help(got ? got.toLowerCase() + " is not it. Try again." : "Type the word first.")];
  if (ok) r.won += Math.max(3, 10 - r.hint * 3) * 100; r.i++; r.hint = 0; if (r.mix[r.i]) r.mixd = mix(r.mix[r.i]); return mixPage(G, [ok ? "n|Yes, " + w.toLowerCase() + "!" : "n|It was " + w.toLowerCase() + "."]).concat(snd(ok ? "good" : "page"));
}
// Pairs of sounds
function pairs(G) { var n = { easy: 4, normal: 6, hard: 8 }[G.S.level], l = rng.shuffle(D.PAIRS).slice(0, n); G.run = { deck: rng.shuffle(l.concat(l)), up: [], got: {}, tries: 0 }; pairsPage(G); return [H, snd("page"), say("Pairs of sounds. There are " + n * 2 + " cards. Turn over two of them. If they sound the same, you keep them.")]; }
function pairsPage(G) { var r = G.run; go(G, "pairs", { title: "Pairs of sounds", back: "games", pic: "tavern", amb: "amb_hall", lines: [count(r.tries, "try", "tries") + " so far."], items: r.deck.map(function (c, i) { return B("Card " + (i + 1) + (r.got[c[0]] ? ": " + low(c[1]) + ", found" : r.up.indexOf(i) >= 0 ? ": " + low(c[1]) : ""), "card:" + i, null, !i); }).concat([B("Hall of Games", "games")]) }); }
function card(G, i) {
  var r = G.run, c, a, won; i = +i; if (!r || !r.deck || !(c = r.deck[i])) return []; if (r.got[c[0]]) return [help("You have this one already.")]; if (r.up.length === 2) r.up = []; if (r.up[0] === i) return [snd(c[0]), help("Card " + (i + 1) + ": " + low(c[1]) + ".")];
  r.up.push(i); if (r.up.length < 2) { pairsPage(G); return [snd(c[0]), help(c[1] + ".")]; } r.tries++; a = r.deck[r.up[0]]; if (a[0] !== c[0]) { pairsPage(G); return [snd(c[0]), help(c[1] + ". The first one was " + low(a[1]) + ". Not a pair.")]; }
  r.got[c[0]] = 1; r.up = []; if (Object.keys(r.got).length * 2 < r.deck.length) { pairsPage(G); return [snd(c[0]), { after: "good" }, help(c[1] + ". A pair!")]; }
  won = Math.max(10, r.deck.length * 5 - r.tries) * 100; G.P.coins += won; bump(G, "pairs"); G.run = null; return scene(G, "gameend", "Pairs of sounds", ["n|All pairs are found, in " + count(r.tries, "try", "tries") + ". You earn " + coins(won) + "."], [B("Play again", "pairs", "a", true), B("Hall of Games", "games", "b"), B("Home", "home", "n")], { pic: "tavern", amb: "amb_hall" }).concat(snd("sparkle"));
}
// The adult matching game: two cards that belong together, in words
function match(G) {
  if (!G.S.bedroom) return games(G); var n = { easy: 4, normal: 6, hard: 8 }[G.S.level], d = []; rng.shuffle(D.NAUGHTY).slice(0, n).forEach(function (x, i) { d.push([i, x[0]], [i, x[1]]); }); G.run = { cards: rng.shuffle(d), up: [], got: {}, tries: 0 }; matchPage(G);
  return [H, snd("page"), say("The adult matching game. There are " + n * 2 + " naughty cards. Every card has another one that belongs to it, like the silk blindfold, and: guess who is touching you. Turn over two.")];
}
function matchPage(G) { var r = G.run; go(G, "match", { title: "The adult matching game", back: "games", pic: "bedroom", amb: "amb_bedroom", lines: [count(r.tries, "try", "tries") + " so far."], items: r.cards.map(function (c, i) { return B("Card " + (i + 1) + (r.got[c[0]] ? ": " + c[1] + ", found" : r.up.indexOf(i) >= 0 ? ": " + c[1] : ""), "mcard:" + i, null, !i); }).concat([B("Hall of Games", "games")]) }); }
function mcard(G, i) {
  var r = G.run, c, a, won, n; i = +i; if (!r || !r.cards || !(c = r.cards[i])) return []; if (r.got[c[0]]) return [help("You have this one already. " + c[1] + ".")]; if (r.up.length === 2) r.up = []; if (r.up[0] === i) return [help("Card " + (i + 1) + ": " + c[1] + ".")];
  r.up.push(i); if (r.up.length < 2) { matchPage(G); return [snd("card"), help(c[1] + ".")]; } r.tries++; a = r.cards[r.up[0]]; if (a[0] !== c[0]) { matchPage(G); return [snd("bump", 0, 0.6), help(c[1] + ". The first one was: " + a[1] + ". They do not belong together.")]; }
  r.got[c[0]] = 1; r.up = []; n = Object.keys(r.got).length; if (n * 2 < r.cards.length) { matchPage(G); return [snd(pick(["giggle", "kiss", "cuffs", "silk"])), help(c[1] + ". " + pick(["Oh yes, they belong together!", "A match! Is it warm in here?", "A match! " + G.P.love.name + " raises an eyebrow."]))]; }
  won = Math.max(10, r.cards.length * 5 - r.tries) * 100; G.P.coins += won; bump(G, "match"); G.run = null; return scene(G, "gameend", "The adult matching game", ["n|Everything belongs together now, in " + count(r.tries, "try", "tries") + ". You earn " + coins(won) + ".", pick(["l|Which one of those do we try first?", "l|I have been taking notes. All of it. In order."])], [B("Play again", "match", "a", true), B("Hall of Games", "games", "b"), B("Home", "home", "n")], { pic: "bedroom", amb: "amb_bedroom" }).concat(snd("sparkle"), badge(G, "naughty"));
}
// The potion: find the three secret ingredients and their order
function potion(G) { G.run = { secret: rng.shuffle([0, 1, 2, 3, 4, 5]).slice(0, 3), now: [], old: [] }; potionPage(G); return [H, snd("magic"), say("The love potion needs three different things, in the right order. Choose three, and the kettle tells you how close you are. You have eight tries.")]; }
function potNames(l) { return l.map(function (i) { return low(D.POTION[i]); }).join(", "); }
function potionPage(G) { var r = G.run; go(G, "potion", { title: "The potion", back: "games", pic: "tavern", amb: "amb_home", lines: ["In the kettle: " + (r.now.length ? potNames(r.now) : "nothing yet") + ". " + count(8 - r.old.length, "try", "tries") + " left."], items: D.POTION.map(function (p, i) { return B(p, "drop:" + i, String(i + 1), !i); }).concat([B("Empty the kettle", "drop:none", "e")], r.old.map(function (o, i) { return X("Try " + (i + 1) + ": " + o); }), [B("Hall of Games", "games", "b")]) }); }
function drop(G, arg) {
  var r = G.run, i = +arg, right = 0, near = 0, t, won; if (!r || !r.secret) return []; if (arg === "none") { r.now = []; potionPage(G); return [snd("bump"), help("The kettle is empty.")]; }
  if (!D.POTION[i]) return []; if (r.now.indexOf(i) >= 0) return [help(D.POTION[i] + " is already in it. Take something else.")]; r.now.push(i); if (r.now.length < 3) { potionPage(G); return [snd("bump", 0, 0.6), help(D.POTION[i] + ". " + (3 - r.now.length) + " more.")]; }
  r.now.forEach(function (x, k) { if (r.secret[k] === x) right++; else if (r.secret.indexOf(x) >= 0) near++; }); t = potNames(r.now) + ". " + (right === 3 ? "All right!" : (right ? right + " in the right place" : "") + (right && near ? ", and " : "") + (near ? near + " right, but in the wrong place" : "") + (right || near ? "." : "None of them is right.")); r.old.push(t); r.now = [];
  if (right < 3 && r.old.length < 8) { potionPage(G); return [snd("candle"), help(cap(t))]; }
  won = right === 3 ? 2000 + (8 - r.old.length) * 500 : 0; G.P.coins += won; bump(G, "potion"); G.run = null;
  return scene(G, "gameend", "The potion", [right === 3 ? "n|The kettle glows pink. That is the love potion! You earn " + coins(won) + ". {love} takes a sip, looks at you, and says:" : "n|The kettle burps, and turns green. The secret was: " + potNames(r.secret) + "."].concat(right === 3 ? ["l|I do not feel any different. I felt like this before."] : []), [B("Play again", "potion", "a", true), B("Hall of Games", "games", "b"), B("Home", "home", "n")], { pic: "tavern", amb: "amb_hall" }).concat(right === 3 ? [snd("magic")].concat(badge(G, "potion")) : [snd("bad")]);
}
function dare(G, k) {
  var P = G.P, bed = k === "dice", lines, r = G.run && G.run.turn !== undefined ? G.run : (G.run = { turn: 0 }), who;
  if (k) bump(G, "dare"); if (!k) lines = ["n|This one is for the two of you, in real life. Take turns. Everybody may always say: pass."];
  else if (bed) { if (!bedroomOpen(G)) return dare(G); var a = pick(D.DICE[0]), b = pick(D.DICE[1]), c = pick(D.DICE[2]); if (/Rub/.test(a) && /lips|ear/.test(b)) b = "the shoulder"; who = [P.name, P.love.name][r.turn++ % 2]; lines = ["n|" + who + ". " + a + " " + b + ", " + c + "."]; }
  else { who = [P.name, P.love.name][r.turn++ % 2]; lines = ["n|" + who + ". " + (k === "truth" ? "Truth. " : "Dare. ") + fresh(G, k, k === "truth" ? D.TRUTHS : D.DARES, 1)[0]]; }
  return scene(G, "dare", "Truth or dare", lines, [B("Truth", "dare:truth", "t", true), B("Dare", "dare:dare", "d")].concat(bedroomOpen(G) ? [B("The dice of love", "dare:dice", "i")] : [], [B("Back", G.page.from === "bedroom" ? "bedroom" : "games", "b")]), { pic: "tavern", amb: "amb_home", back: "games" }).concat(k ? [snd("tick")] : []);
}

// ---- Presents and letters ---------------------------------------------------------------------------------------------------------------------------------
function shop(G) { var P = G.P; go(G, "shop", { title: "The gift shop", back: "home", pic: "market", amb: "amb_town", lines: ["You have " + coins(P.coins) + ". " + (P.gifted ? P.love.name + " already got a present since your last date." : "What would make " + P.love.name + " happy?")], items: D.SHOP.map(function (s, i) { var k = P.known[s[3]] && P.love.fav[s[3]] === s[4]; return B(s[1] + ", " + coins(s[2]) + (k ? ". You know that " + P.love.name + " loves this" : ""), "buy:" + s[0], null, !i); }).concat([B("Home", "home", "b")]) }); return [H, help("The gift shop. You have " + coins(P.coins) + ".")]; }
function buy(G, id) {
  var P = G.P, s = by(D.SHOP, id), hit, n; if (!s) return shop(G); if (P.coins < s[2]) return [snd("bad"), help("That costs " + coins(s[2]) + ", and you have " + coins(P.coins) + ". The Hall of Games pays well.")];
  P.coins -= s[2]; hit = P.love.fav[s[3]] === s[4]; n = P.gifted ? 0 : (hit ? 4 : 1) + (s[2] > 100 ? 2 : 0); P.gifted = true; P.hearts += n; if (hit && !P.two) P.known[s[3]] = 1; bump(G, "gift");
  return scene(G, "gave", "A present for {love}", ["#gift", "n|" + (/^Two/.test(s[1]) ? s[1] : s[1]) + ", with a ribbon.", hit ? pick(["l|How did you know? This is exactly what I love!", "l|You remembered. Oh, come here."]) : pick(["l|For me? You are so sweet.", "l|I have never had one of these. Now I like them."])].concat(n ? [] : ["l|But you do not have to buy me anything. Just take me out again."], grow(G)), [B("Home", "home", "n", true), B("Gift shop", "shop", "b")], { pic: "market", amb: "amb_tavern" }).concat(n ? [snd("hearts")] : []);
}
function letter(G) { return scene(G, "letter", "A love letter", ["n|There is good paper, a candle, and a pen that only writes the truth."], [{ t: "entry", id: "letter", label: "Dear " + G.P.love.name, max: 200, submit: "sendletter" }, B("Seal it with a kiss", "sendletter", null, true), B("Back", "talk")], { back: "talk", pic: "library", amb: "amb_rain" }); }
function sendLetter(G, t) {
  var P = G.P; t = clean(t, 200); if (!t) return [snd("bad"), help("The paper is still empty.")]; remember(P, "A letter from {you} to {love}: " + t); var n = P.wrote ? 0 : 3; P.wrote = true; P.hearts += n; bump(G, "letter");
  return scene(G, "sent", "A love letter", ["#kiss", P.two ? "n|{love}, there is a letter for you. It says:" : "n|{love} reads it under the lamp, twice.", "y|" + t, P.two ? "n|You may answer with a kiss." : pick(["l|I will keep this one forever. It goes under my pillow.", "l|You wrote that? For me? Read it to me again, with your voice.", "l|I had an answer ready, and then I forgot every word I know."])].concat(grow(G)), [B("Home", "home", "n", true)], { pic: "library", amb: "amb_home" }).concat(n ? [snd("hearts")] : []);
}

// ---- The wedding ----------------------------------------------------------------------------------------------------------------------------------------------
function witem(id) { return by(D.WEDDING, id) || by(D.EXTRAS, id); }
function price(P, id) { return !(id in P.wed) ? 0 : P.wed[id] === OWN ? D.OWN_COST : witem(id)[3][P.wed[id]][1]; }
function wtitle(P, w) { return w[0] === "wear" ? "What " + role(P, "you") + ", wears" : w[0] === "lwear" ? "What " + role(P, "love") + ", wears" : w[1]; }
function wname(P, id) { return P.wed[id] === OWN ? "your own idea, " + P.wedown[id] : low(fill(P, witem(id)[3][P.wed[id]][0])); }
function wedding(G) {
  var P = G.P, left = cost(P), poor = left.length > 0 && cheapest(left[0]) > P.coins, ex = D.EXTRAS.filter(function (w) { return w[0] in P.wed; }).length; if (P.stage !== 4) return act2(G, "home");
  go(G, "wedding", { title: "Planning the wedding", back: "home", pic: "wedding", amb: "amb_home", lines: ["You have " + coins(P.coins) + ". " + (left.length ? count(left.length, "thing") + " to decide. Everything can be just as you dream it." : "Everything is decided.")], items: D.WEDDING.map(function (w, i) { return B(wtitle(P, w) + ": " + (w[0] in P.wed ? wname(P, w[0]) : "not decided yet"), "wed:" + w[0], String(i + 1), left[0] === w && !poor); }).concat(poor ? [B("Earn money in the Hall of Games", "games", "g", true)] : [], [B("The dream book: " + D.EXTRAS.length + " more things for the wedding of your dreams" + (ex ? ", " + ex + " chosen" : ""), "extras", "d"), B("Your own vows, for both of you: " + (P.vow ? P.lvow ? "both written" : "one written" : "not written yet"), "vows", "v", !left.length && !P.vow)], !left.length && P.vow ? [B("Get married today!", "ceremony", "n", true)] : [], [B("Home", "home", "b")]) });
  return [H, help("Planning the wedding. You have " + coins(P.coins) + ".")];
}
function extras(G) {
  var P = G.P, open; if (P.stage !== 4) return act2(G, "home"); open = D.EXTRAS.filter(function (w) { return !(w[0] in P.wed); })[0];
  go(G, "extras", { title: "The dream book", back: "wedding", pic: "wedding", amb: "amb_home", lines: ["Everything in here is an extra. Take what you dream of, or write your own idea. You have " + coins(P.coins) + "."], items: D.EXTRAS.map(function (w, i) { return B(w[1] + ": " + (w[0] in P.wed ? wname(P, w[0]) : "nothing yet"), "wed:" + w[0], String(i + 1), open === w); }).concat([B("Back to the plan", "wedding", "b", !open)]) });
  return [H, help("The dream book, for the wedding that you have always dreamed of.")];
}
function wed(G, id, i, idea) {
  var P = G.P, w = witem(id), old, cost1, extra = !!by(D.EXTRAS, id), ev; if (P.stage !== 4 || !w) return act2(G, "home"); old = price(P, id);
  var can = w[3].map(function (c) { return c[1] <= P.coins + old; }).indexOf(true), back = extra ? "extras" : "wedding";
  if (i === "drop") { if (extra && id in P.wed) { P.coins += old; delete P.wed[id]; delete P.wedown[id]; dirty(G); } return extras(G); }
  if (i === "own") { idea = clean(idea, 120).replace(/[.!?\s]+$/, ""); if (!idea) return [snd("bad"), help("Write your idea first.")]; if (!grownUp(idea) && G.S.bedroom && /\b(sex|naked|nude)\b/i.test(idea)) return refuse(G); cost1 = D.OWN_COST - old; }
  else if (i === undefined || !w[3][i]) return scene(G, "wed" + id, wtitle(P, w), ["n|" + w[2] + " You have " + coins(P.coins + old) + " for it."], chooser(P, D.WEDDING.concat(D.EXTRAS).indexOf(w)).concat(w[3].map(function (c, k) { return B(c[0].replace("{love}", P.love.name) + (c[1] ? ", " + coins(c[1]) : ""), "wedpick:" + id + "-" + k, k < 9 ? String(k + 1) : null, k === can); }), [{ t: "entry", id: "idea", label: "Or write your own idea", max: 120, value: P.wed[id] === OWN ? P.wedown[id] : "", submit: "wedown:" + id, later: true }, B("Take my own idea, " + coins(D.OWN_COST), "wedown:" + id, "o")], extra && id in P.wed ? [B("Leave it out", "weddrop:" + id, "x")] : [], [B(extra ? "Back to the dream book" : "Back to the plan", back, "b", can < 0)]), { back: back, pic: "wedding", amb: "amb_home" });
  else cost1 = w[3][i][1] - old;
  if (cost1 > P.coins) return [snd("bad"), help("That is " + coins(cost1 - P.coins) + " too much. The Hall of Games pays well, and so does every date.")]; P.coins -= cost1; if (i === "own") { P.wed[id] = OWN; P.wedown[id] = idea; } else { P.wed[id] = +i; delete P.wedown[id]; } dirty(G);
  ev = extra ? extras(G) : wedding(G); ev.splice(1, 1, snd("good"), say(pick(["Oh yes. Lovely.", "That is going to be beautiful.", "Yes! I can see it already."]), voiceOf(P, "l"))); return ev;
}
function vows(G) {
  var P = G.P; if (P.stage !== 4) return act2(G, "home"); var t = function (w) { return "The vows of " + role(P, w).replace(", the bride", " the bride").replace(", the groom", " the groom"); };
  return scene(G, "vows", "Your own vows", ["n|What do you want to promise each other? Both of you can write your own vows here. Or choose from the list."], [{ t: "entry", id: "vow", label: t("you"), max: 400, value: P.vow, submit: "vowok", later: true }, { t: "entry", id: "lvow", label: t("love"), max: 400, value: P.lvow, submit: "vowok", later: true }, B("Keep these vows", "vowok", "k")].concat(D.VOWS.map(function (v, i) { return B("For " + P.name + ": " + v, "vowpick:" + i, String(i + 1), !i); }), D.LVOWS.map(function (v, i) { return B("For " + P.love.name + ": " + fill(P, v), "lvowpick:" + i, String(i + 5)); }), [B("Back to the plan", "wedding", "b")]), { back: "wedding", pic: "wedding", amb: "amb_home" });
}
function setVow(G, t, l) { t = clean(t, 400); l = clean(l, 400); if (!t && !l) return [snd("bad"), help("Write a promise first, or choose one.")]; if (t) G.P.vow = t; if (l) G.P.lvow = l; dirty(G); return wedding(G).concat(say(G.P.vow && G.P.lvow ? "Both vows are written." : G.P.vow ? "The vows of " + G.P.name + " are written." : "The vows of " + G.P.love.name + " are written.")); }
function part(P, id) { var w = witem(id); return P.wed[id] === OWN ? [P.wedown[id], D.OWN_COST, D.OWN[id].replace("{x}", P.wedown[id])] : w[3][P.wed[id] || 0]; }
function dreamed(P, when1) { return D.EXTRAS.filter(function (w) { return w[4] === when1 && w[0] in P.wed; }).map(function (w) { return "n|" + part(P, w[0])[2]; }); }
function ceremony(G, step) {
  var P = G.P, o = { pic: "wedding", back: null }, lines, ev; if (P.stage !== 4 || cost(P).length || !P.vow) return act2(G, P.stage === 4 ? "wedding" : "home"); climb(G); if (P.lv < ALTAR) return levels(G, "The wedding opens at level " + ALTAR + "."); step = +step || 0;
  if (step === 0) return scene(G, "cer0", "Your wedding day", ["#bells", "n|" + part(P, "season")[2] + " " + part(P, "place")[2], "n|" + part(P, "flowers")[2] + " are everywhere. " + part(P, "music")[2], "n|You are " + part(P, "wear")[2] + ". And then the doors open, and there is {love}, " + part(P, "lwear")[2] + "."].concat(dreamed(P, 0), ["n|{lhair}, {leyes}, and a smile that is only for you.", "l|You are here. You are really here. Hello, my love."]), [B("Walk to the altar, hand in hand", "ceremony:1", "n", true)], Object.assign(o, { amb: "amb_garden" }));
  if (step === 1) return scene(G, "cer1", "The vows", ["n|" + part(P, "guest")[2], "n|It is quiet now. Everybody is holding their breath.", "y|" + P.vow, "l|" + (P.lvow || pick(D.LVOWS))], [B("Exchange the rings", "ceremony:2", "n", true)], Object.assign(o, { amb: "amb_garden" }));
  if (step === 2) return scene(G, "cer2", "The rings", ["n|" + part(P, "rings")[2], "#heartbeat", "y|I do.", "l|I do. I do, I do, I do!", "n|Then you may kiss."], [B("Kiss!", "ceremony:3", "n", true)], Object.assign(o, { amb: "amb_garden" }));
  P.stage = 5; P.wedMoon = Math.floor(P.moon); P.hearts += 20; P.coins += 50000; remember(P, "The wedding of {you} and {love}. " + cap(wname(P, "place")) + ". " + P.name + " said: " + P.vow + (P.lvow ? " " + P.love.name + " said: " + fill(P, P.lvow) : ""));
  lines = ["#kiss", "#march", "n|You are married! The bells ring, everybody cheers, and somebody throws a cabbage out of pure joy.", "n|" + part(P, "cake")[2]].concat(dreamed(P, 3), ["#boom", "e|I am not crying. Dragons do not cry. It is only very, very hot steam.", "n|The guests give you 50,000 dollars for your life together."]);
  ev = scene(G, "cer3", "Married!", lines, [B("Choose your honeymoon", "honeymoon", "n", true), B("Home", "home", "b")], Object.assign(o, { back: "home", pic: "party" })); return ev.concat(badge(G, "wed"), D.EXTRAS.filter(function (w) { return w[0] in P.wed; }).length >= 5 ? badge(G, "dreamday") : []);
}
function honeymoon(G, i, idea) {   // step by step: where to, how, the room, the days, the evenings
  var P = G.P, r = G.run, st, c, can, all, lines, amb; if (P.stage !== 5) return act2(G, "home"); if (i === undefined || !r || !r.honey) r = G.run = { honey: [], cost: 0 };
  st = D.HONEYPLAN[r.honey.length]; if (i === "own") { idea = clean(idea, 120).replace(/[.!?\s]+$/, ""); if (!idea) return [snd("bad"), help("Write your idea first.")]; c = [idea, D.OWN_COST, r.honey.length ? "n|You do it your own way: " + idea + "." : "n|You go exactly where you always wanted to go: " + idea + ".", "amb_garden"]; } else if (i !== undefined) c = st[3][+i];
  if (c && c[1] + r.cost > P.coins) return [snd("bad"), help("That is too much. You have " + coins(P.coins - r.cost) + " left for it.")];
  if (c) { r.honey.push(c); r.cost += c[1]; } st = D.HONEYPLAN[r.honey.length];
  if (st) { can = st[3].map(function (x) { return x[1] + r.cost <= P.coins; }).indexOf(true); return scene(G, "honey" + r.honey.length, "The honeymoon: " + low(st[1]), [st[2]], chooser(P, r.honey.length).concat(st[3].map(function (x, k) { return B(x[0] + (x[1] ? ", " + coins(x[1]) : ""), "honeymoon:" + k, String(k + 1), k === can); }), [{ t: "entry", id: "idea", label: "Or write your own idea", max: 120, submit: "honeyown", later: true }, B("Take my own idea, " + coins(D.OWN_COST), "honeyown", "o"), B("Home", "home", "b")]), { pic: "lanterns", amb: "amb_garden" }); }
  all = r.honey; G.run = null; P.coins -= r.cost; amb = all[0][3] || "amb_garden"; if (!P.honey) P.hearts += 5; P.honey = all[0][0]; bump(G, "honey"); remember(P, "The honeymoon: " + low(all[0][0]) + ". " + all[3][0] + ". " + all[4][0] + "."); lines = [all[1][2], all[0][2], all[2][2], all[3][2], all[4][2], "l|Good morning, my love. How strange, and how good that sounds. Forever."];
  return scene(G, "honeyend", "The honeymoon", lines.concat(pass(G, 1)), (P.birth ? [B("Welcome your " + (P.birth.length > 1 ? "babies" : "baby"), "naming", "n", true)] : bedroomOpen(G) ? [B("Close the door behind you", "bedroom", "n", true)] : []).concat(P.birth ? [] : [B("Home, to your life together", "home", "b", !bedroomOpen(G))]), { pic: "lanterns", amb: amb }).concat(snd("hearts"));
}

// ---- Home, dreams, time ------------------------------------------------------------------------------------------------------------------------------------------
function homes(G) { var P = G.P; if (P.stage !== 5) return act2(G, "home"); return scene(G, "homes", "Your home", ["n|" + (P.home ? "You live here: " + low(by(D.HOMES, P.home)[1]) + ". You can move." : "Where will you live?") + " You have " + coins(P.coins) + "."], D.HOMES.filter(function (h) { return h[0] !== P.home; }).map(function (h, i) { return B(h[1] + ", " + coins(h[2]), "home1:" + h[0], String(i + 1), !i); }).concat([B("Back", "future", "b")]), { back: "future", pic: "house", amb: "amb_forest" }); }
function buyHome(G, id) { var P = G.P, h = by(D.HOMES, id); if (P.stage !== 5 || !h) return act2(G, "home"); if (P.coins < h[2]) return [snd("bad"), help("That costs " + coins(h[2]) + ", and you have " + coins(P.coins) + ".")]; P.coins -= h[2]; P.home = id; P.hearts += 5; remember(P, "A new home: " + low(h[1]) + "."); return scene(G, "home1", "Welcome home", ["#door", "n|" + h[1] + ". " + h[3], "l|We are home. Say it with me. We are home."], [B("Plan the future", "future", "n", true), B("Home", "home", "b")], { pic: "house", amb: "amb_home" }).concat(snd("hearts"), badge(G, "home")); }
function future(G) {
  var P = G.P, done = Object.keys(P.dreams).length, can = P.home ? D.DREAMS.filter(function (d) { return !P.dreams[d[0]] && d[2] <= P.coins; })[0] : null; if (P.stage !== 5) return act2(G, "home");
  go(G, "future", { title: "Your future together", back: "home", pic: "house", amb: "amb_home", lines: ["You have " + coins(P.coins) + ". " + (P.home ? "You live here: " + low(by(D.HOMES, P.home)[1]) + ". " : "You have no home of your own yet. ") + done + " of " + D.DREAMS.length + " dreams have come true."], items: [B(P.home ? "Move to another home" : "Choose your first home", "homes", "1", !P.home)].concat(P.home ? [B("Decorate your home, room by room", "decor", "2")] : [], [B(P.honey ? "Go on another honeymoon" : "Plan your honeymoon", "honeymoon", "3")], D.DREAMS.map(function (d) { return P.dreams[d[0]] ? X("Done: " + low(d[1]) + ".") : B(d[1] + ", " + coins(d[2]), "dream:" + d[0], null, d === can); }), P.home && !can && done < D.DREAMS.length ? [B("Earn money in the Hall of Games", "games", "g", true)] : [], [B("Your family", "family", "f", done === D.DREAMS.length), B("Let a year go by", "pass:12", "y"), B("Home", "home", "b")]) });
  return [H, help("Your future together. You have " + coins(P.coins) + ".")];
}
function dream(G, arg) { var P = G.P, id = arg.split("-")[0], w = arg.split("-")[1], d = by(D.DREAMS, id), how; if (P.stage !== 5 || !d || P.dreams[id]) return future(G); if (P.coins < d[2]) return [snd("bad"), help("That costs " + coins(d[2]) + ", and you have " + coins(P.coins) + ". The Hall of Games pays well.")]; how = D.DREAMWAYS[id][w]; if (!how) return scene(G, "dreamway", d[1], ["l|I can see it already. And how do you want it?"], chooser(P, Object.keys(P.dreams).length).concat(D.DREAMWAYS[id].map(function (x, i) { return B(x, "dream:" + id + "-" + i, String(i + 1), !i); }), [B("Back", "future", "b")]), { back: "future", pic: "house", amb: "amb_home" }); P.coins -= d[2]; P.dreams[id] = 1; P.hearts += 4; remember(P, "A dream came true: " + low(d[1]) + "."); return scene(G, "dream", "A dream comes true", ["#sparkle", "n|" + d[3] + " You wanted it this way: " + low(how) + "." , pick(["l|Look at that. We did it.", "l|What shall we dream of next?"])].concat(pass(G, 2)), [B("Your future", "future", "n", true), B("Home", "home", "b")], { pic: "house", amb: "amb_home" }).concat(Object.keys(P.dreams).length === D.DREAMS.length ? badge(G, "dreams") : []); }
// Lets time go by. Gives back the lines about what happened. A pregnancy stops the clock at the birth.
function pass(G, moons) {
  var P = G.P, out = [], b = P.belly, was, is, k, w, x, left = moons; if (P.birth) return out;
  if (b) { was = Math.floor(b.m); left = Math.min(moons, 9 - b.m); b.m += left; is = Math.floor(b.m); for (k = was; k < is; k++) { out.push(moonLine(P, k)); if (k < 8 && b.who !== "tree" && rng() < 0.8) { do { x = rng.int ? rng.int(D.CRAVINGS.length) : Math.floor(rng() * D.CRAVINGS.length); } while (x === P.lastCrave); P.lastCrave = b.crave = x; } } if (b.crave >= 0 && b.m < 9 && is > was) out.push(motherLine(P, "n|{who} suddenly wants something to eat. Something very special.")); if (b.m >= 9) { fixBelly(b); P.birth = b.sexes.slice(); P.belly = null; out.push("#boom", "n|And then, in the middle of the night, it begins!"); if (P.doc) out.push("d|" + "I am here, I am here! Everybody breathe. You, too, " + (b.who === "love" ? P.name : P.love.name) + "."); } }
  w = P.kids.map(function (c) { return age(P, c); }); P.moon += left; P.kids.forEach(function (c, i) { var a = age(P, c); if (w[i] < 18 && a >= 18) { out.push("n|" + c.n + " is grown up, packs a bag, and goes on an adventure. There will be letters, and Sunday dinners."); remember(P, c.n + " grew up."); } }); if (P.stage === 5 && P.wedMoon >= 0 && P.moon - P.wedMoon >= 600 && !P.badges.golden) { P.badges.golden = 1; out.push("#fanfare", "n|Fifty years together! In Everglow, those who love never get old. They only get better. You earned a badge: Fifty years together!"); } dirty(G); return out;
}
function moonLine(P, k) { var b = P.belly; if (b.who === "tree") return "n|Moon " + ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine"][k] + ". " + ["The old Cradle Tree has a new bud.", "The bud glows at night.", "You sing to the tree. It hums back.", "The bud is as big as an apple, and warm.", "Something in it kicked!", "You paint the nursery, and the dragon, by accident.", "The whole village brings blankets.", "The leaves around the bud begin to open.", "Everything is ready. You sit under the tree, hand in hand."][k]; return motherLine(P, D.MOONS[k]); }
function motherLine(P, t) { var b = P.belly; return fill(P, t, { who: b.who === "love" ? P.love.name : P.name, whose: WORDS[b.who === "love" ? P.love.sex : P.sex].her, other: b.who === "love" ? P.name : P.love.name }); }
function passPage(G, n) { var P = G.P, l; if (P.stage !== 5 || !(n > 0)) return act2(G, "home"); if (P.birth) return naming(G); l = pass(G, n); if (!l.length) l = [n >= 12 ? pick(["n|A whole year goes by, with four seasons, one flood in the kitchen, and more kisses than you can count.", "n|One year later, you still laugh about the same joke.", "n|A good year. The roses gossip, the bread rises, and you dance on every full moon."]) : "n|A moon comes and goes."]; return scene(G, "passed", "Time goes by", l.concat(P.birth ? [] : ["n|" + when(Math.floor(P.moon)) + " in Everglow."]), [P.birth ? B("Welcome your " + (P.birth.length > 1 ? "babies" : "baby"), "naming", "n", true) : P.belly ? B(P.doc ? "Go to the doctor" : "Choose a doctor", P.doc ? "doctor" : "doctors", "n", true) : B("Your family", "family", "n", true), B("Home", "home", "b")], { pic: P.belly || P.birth ? "cradle" : "house", amb: "amb_home" }); }

// ---- Your home, room by room ----------------------------------------------------------------------------------------------------------------------------------------
function decor(G) {
  var P = G.P, first; if (P.stage !== 5 || !P.home) return act2(G, "future"); G.run = null; first = D.ROOMS.filter(function (r) { return !P.rooms[r[0]]; })[0];
  return scene(G, "decor", "Your home, room by room", ["n|You stand in the hall of your home. Which room shall we go into? You have " + coins(P.coins) + "."], D.ROOMS.map(function (r, i) { var q = P.rooms[r[0]]; return B(r[1] + ": " + (q ? low(D.THEMES[q.t][1]) : "still empty"), (q ? "room:" : "themes:") + r[0], String(i + 1), r === first || (!first && !i)); }).concat([B("Your future", "future", "f"), B("Home", "home", "b")]), { back: "future", pic: "house", amb: "amb_home" });
}
function roomText(P, id, q) {
  var r = by(D.ROOMS, id), t = D.THEMES[q.t], out = id === "garden", l = [t[3], t[4], r[2].replace("{wood}", t[5]).replace("{cloth}", t[6]).replace("{small}", t[7])]; if (out) { l[0] = l[0].replace("The walls", "The garden walls"); l[1] = l[1].replace("The floor", "The ground"); }
  l[2] = l[2].replace(/(^|\. )([a-z])/g, function (a, b, c) { return b + c.toUpperCase(); });
  if (q.c !== undefined) l.push(D.COLORS[q.c][0] + " is everywhere: in the cushions, in the flowers, and in all the little things."); if (q.l !== undefined) l.push("#" + ["match", "fireplace", "chandelier", "stars", "birds"][q.l], out ? D.LIGHTS[q.l][2].replace("The ceiling is", "The air is").replace("The windows are tall, and the daylight", "There is no roof, and the daylight") : D.LIGHTS[q.l][2]);
  D.PIECES[id].forEach(function (x, i) { if (q.p && q.p[i]) l.push(x[2]); }); l.push(t[8]); return l.map(function (x) { return x.charAt(0) === "#" ? x : "n|" + x; });
}
function themes(G, id) {
  var P = G.P, r = by(D.ROOMS, id), can; if (P.stage !== 5 || !P.home || !r) return act2(G, "future"); G.run = { room: id }; can = D.THEMES.map(function (t) { return t[2] + 100 <= P.coins; }).indexOf(true);
  return scene(G, "themes", r[1] + ": choose a theme", [pick(["l|So many ideas! How do we want it to look in here?", "l|I will hold the ladder, and you have the ideas. How shall it look?"])], chooser(P, D.ROOMS.indexOf(r)).concat(D.THEMES.map(function (t, i) { return B(t[1] + ", " + coins(t[2]), "theme:" + i, i < 9 ? String(i + 1) : null, i === can); }), [B("Back to the hall", "decor", "b", can < 0)]), { back: "decor", pic: "house", amb: "amb_home" });
}
function deco(G, cmd, arg) {
  var P = G.P, r = G.run, room, t, q, ev; if (P.stage !== 5 || !P.home || !r || !(room = by(D.ROOMS, r.room))) return act2(G, "decor"); var o = { back: "themes:" + room[0], pic: "room", amb: "amb_home" };
  if (cmd === "theme") { t = D.THEMES[+arg]; if (!t) return themes(G, room[0]); if (t[2] + 100 > P.coins) return [snd("bad"), help("That costs " + coins(t[2]) + ", and you have " + coins(P.coins) + ".")]; r.q = { t: +arg }; return scene(G, "theme", room[1] + ": " + low(t[1]), ["n|You close your eyes, and imagine it."].concat(roomText(P, room[0], r.q)), [B("Yes, take this theme", "taketheme", "1", true), B("Show me another theme", "themes:" + room[0], "2"), B("Back to the hall", "decor", "b")], o); }
  if (!r.q) return themes(G, room[0]);
  if (cmd === "taketheme") return scene(G, "color", room[1] + ": the color", ["n|And which color do you want for the cushions, the flowers, and all the little things?"], D.COLORS.map(function (c, i) { return B(c[0], "color:" + i, String(i + 1), !i); }), o);
  if (cmd === "color") { if (!D.COLORS[+arg]) return []; r.q.c = +arg; return scene(G, "light", room[1] + ": the light", ["n|Now the light. It makes the room."], D.LIGHTS.map(function (l, i) { return room[0] === "garden" && i === 4 ? null : B(l[0] + ", " + coins(l[1]), "light:" + i, String(i + 1), !i); }).filter(Boolean), o); }
  if (r.q.c === undefined || !D.LIGHTS[+arg]) return []; q = r.q; if (D.THEMES[q.t][2] + D.LIGHTS[+arg][1] > P.coins) return [snd("bad"), help("With this light, it is too much. You have " + coins(P.coins) + ".")];
  q.l = +arg; q.p = P.rooms[room[0]] ? P.rooms[room[0]].p : D.PIECES[room[0]].map(function () { return 0; }); P.coins -= D.THEMES[q.t][2] + D.LIGHTS[q.l][1]; P.hearts += P.rooms[room[0]] ? 0 : 3; P.rooms[room[0]] = q; G.run = null; remember(P, "You decorated " + low(room[1]) + ": " + low(D.THEMES[q.t][1]) + ".");
  ev = roomPage(G, room[0], ["#hammer", "n|You carry, paint and hammer. Ember holds the nails.", "#brush", "n|And then it is finished. You open the door.", "#door"], [D.THEMES[q.t][9]]).concat(snd("sparkle")); return Object.keys(P.rooms).length === D.ROOMS.length ? ev.concat(badge(G, "decor")) : ev;
}
function roomPage(G, id, before, after) {
  var P = G.P, r = by(D.ROOMS, id), q = P.rooms[id]; if (P.stage !== 5 || !r || !q) return act2(G, "decor");
  return scene(G, "room", r[1] + ": " + low(D.THEMES[q.t][1]), (before || []).concat(roomText(P, id, q), after || []), [B("Home", "home", "n", true), B("Spend the evening in here", "evening:" + id, "e")].concat(D.PIECES[id].map(function (x, i) { return q.p[i] ? null : B("Buy: " + low(x[0]) + ", " + coins(x[1]), "piece:" + id + "-" + i, String(i + 1)); }).filter(Boolean), [B("Decorate it all over again", "themes:" + id, "a"), B("Back to the hall", "decor", "b")]), { back: "decor", pic: "room", room: id, amb: id === "garden" ? "amb_garden" : "amb_home" });
}
function piece(G, arg) {
  var P = G.P, a = arg.split("-"), q = P.rooms[a[0]], x = q && D.PIECES[a[0]][+a[1]]; if (!x || q.p[+a[1]]) return act2(G, "decor"); if (x[1] > P.coins) return [snd("bad"), help("That costs " + coins(x[1]) + ", and you have " + coins(P.coins) + ".")];
  P.coins -= x[1]; q.p[+a[1]] = 1; dirty(G); return roomPage(G, a[0], ["n|Two strong dwarves carry it in, and take a cookie each. " + coins(P.coins).replace(/^./, function (c) { return c.toUpperCase(); }) + " left.", "#" + D.PIECE_SOUNDS[a[0]][+a[1]]]).concat(snd("coins", 0, 0.7));
}
function evening(G, id) { var P = G.P, r = by(D.ROOMS, id); if (P.stage !== 5 || !r || !P.rooms[id]) return act2(G, "decor"); if (P.cnt.evening !== P.nd + 1) { P.cnt.evening = P.nd + 1; P.hearts += 2; } bump(G, "cosy"); var l = pass(G, 0.1); return scene(G, "evening", r[1], [r[3]].concat(l), P.birth ? [B("Welcome your " + (P.birth.length > 1 ? "babies" : "baby"), "naming", "n", true)] : [B("Home", "home", "n", true), B("Back to the hall", "decor", "b")].concat(bedroomOpen(G) && id === "bedroom" ? [B("Behind the bedroom door", "bedroom", "d")] : []), { back: "decor", pic: "room", room: id, amb: id === "garden" ? "amb_garden" : id === "bath" ? "amb_spa" : id === "bedroom" ? "amb_night" : "amb_home" }).concat(snd("hearts", 0, 0.5)); }

// ---- Things to do together ----------------------------------------------------------------------------------------------------------------------------------------------
function todo(G) { var P = G.P; G.run = null; return scene(G, "todo", "Things to do together", ["n|What are you in the mood for? You have " + coins(P.coins) + "."], D.ACTIVITIES.map(function (a, i) { return B(a[1] + ", " + coins(a[2]) + (P.acts[a[0]] ? "" : ". New"), "do:" + a[0], i < 9 ? String(i + 1) : null, !i); }).concat([B("Home", "home", "b")]), { pic: "market", amb: "amb_town" }); }
function doIt(G, arg) {
  var P = G.P, a = arg.split("-"), x = by(D.ACTIVITIES, a[0]), c, n, ev; if (!x) return todo(G); if (x[2] > P.coins) return [snd("bad"), help("That costs " + coins(x[2]) + ", and you have " + coins(P.coins) + ".")]; var o = { back: "todo", pic: x[4], amb: x[3] };
  c = x[6][a[1]]; if (!c) return scene(G, "do", x[1], ["#" + D.ACT_SOUNDS[x[0]][0], x[5]], chooser(P, P.cnt.act || 0).concat(x[6].map(function (y, i) { return B(fill(P, y[0]), "do:" + x[0] + "-" + i, String(i + 1), !i); }), [B("Something else", "todo", "b")]), o);
  P.coins -= x[2]; n = P.cnt.actAt === P.nd + 1 ? 0 : 3; P.cnt.actAt = P.nd + 1; P.hearts += n; if (!P.acts[x[0]]) remember(P, "The first time: " + low(x[1]) + "."); P.acts[x[0]] = (P.acts[x[0]] || 0) + 1; bump(G, "act");
  ev = scene(G, "done", x[1], ["#" + D.ACT_SOUNDS[x[0]][+a[1] + 1], c[1]].concat(P.nd ? [pick(["l|We should do this again. Soon.", "l|I like who I am when I am with you.", "l|What are we doing tomorrow?"])] : [], grow(G)), [B("Home", "home", "n", true), B("Do something else", "todo", "t")], o).concat(n ? [snd("hearts")] : []); return Object.keys(P.acts).length === D.ACTIVITIES.length ? ev.concat(badge(G, "active")) : ev;
}

// ---- Money. The code of the developers is not in here, only its fingerprint; it is the same code as in Farm Life ------------------------------------------------
function isDeveloper(s) { s = String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); return s.length > 9 && [hash("farm life one " + s), hash(s + " two"), hash("three " + s.split("").reverse().join(""))].join("-") === "3300256582-2804942850-3200842436"; }
function money(G, note) { var P = G.P; go(G, "money", { title: "Your money", back: "home", lines: [note, "You have " + coins(P.coins) + "."].filter(Boolean), items: [X("Every love story starts with " + coins(START) + ". Every date is followed by a payday, and the Hall of Games pays for every game."), X("Money buys presents, activities, dates with a carriage, the wedding, the honeymoon, your home, and everything in it. It is only play money."), { t: "entry", id: "code", label: "Code for the developers", max: 40, submit: "code", later: true }, B("Use the code", "code"), B("Home", "home", "b", true)] }); return [H, help((note ? note + " " : "") + "You have " + coins(P.coins) + ".")]; }
function useCode(G, c) { if (!isDeveloper(c)) return [snd("bad"), help("That is not the code.")]; G.P.coins = Math.max(G.P.coins, DEVELOPER); dirty(G); return money(G, "Welcome, developer!").concat(snd("fanfare"), badge(G, "rich")); }

// ---- How far you are ---------------------------------------------------------------------------------------------------------------------------------------------------------
function progress(G) {
  var P = G.P, n = function (o) { return Object.keys(o).length; }, l = [["Your love: " + low(D.STAGES[P.stage]), P.stage, 5], ["Levels you finished", P.lv - 1, LEVELS_ALL], ["Places you went to on dates", n(P.dates), D.DATES.length], ["Things you know about " + P.love.name, knownCount(P), D.TOPICS.length], ["Activities you tried", n(P.acts), D.ACTIVITIES.length], ["Rooms you decorated", n(P.rooms), D.ROOMS.length], ["Dreams that came true", n(P.dreams), D.DREAMS.length]].concat(G.S.bedroom ? [["Role plays you played", D.PLAYS.filter(function (p) { return P.plays[p.id]; }).length, D.PLAYS.length], ["Costumes you tried on", n(P.worn), D.COSTUMES.length]] : [], [["Badges", n(P.badges), D.BADGES.length]]), all = 0; l.forEach(function (x) { all += Math.min(1, x[1] / x[2]); }); all = Math.floor(all / l.length * 100);
  go(G, "progress", { title: "Your progress", back: "home", lines: ["You have seen " + all + " percent of the story. " + when(Math.floor(P.moon)) + "."], items: l.map(function (x, i) { return X(x[0] + (i ? ": " + x[1] + " of " + x[2] : ", step " + (x[1] + 1) + " of 6") + "."); }).concat([X(count(P.hearts, "heart") + ", " + coins(P.coins) + ", and " + count(P.kids.length, "child", "children") + "."), B("Save now", "save", "v"), B("Home", "home", "b", true)]) }); return [H, help("Your progress. You have seen " + all + " percent of the story.")];
}

// ---- The doctors, and what somebody wants to eat at midnight -----------------------------------------------------------------------------------------------------------
function doctors(G, id) {
  var P = G.P, d = by(D.DOCTORS, id); if (P.stage !== 5 || !P.belly) return act2(G, "family"); if (d) { P.doc = id; dirty(G); return doctor(G, true); }
  return scene(G, "doctors", "Choose your doctor", ["l|We need somebody we trust. Who shall it be?"], D.DOCTORS.map(function (x, i) { return B(x[1] + ": " + x[3], "doctors:" + x[0], String(i + 1), !i); }).concat([B("Back", "family", "b")]), { back: "family", pic: "cradle", amb: "amb_doctor" });
}
function doctor(G, hello) {
  var P = G.P, b = P.belly, m, g, d, many, first, ev; if (P.stage !== 5 || !b) return act2(G, "family"); if (!P.doc) return doctors(G); d = by(D.DOCTORS, P.doc); m = Math.min(8, Math.floor(b.m)); g = D.GROW[m]; many = b.n > 1; first = !b.told; b.told = true; b.seen = m; bump(G, "doctor");
  ev = scene(G, "doctor", d[1], (hello ? ["#doorbell", "d|" + d[4]] : ["#knock"]).concat([motherLine(P, "n|" + (b.who === "tree" ? D.TREEMAMA : D.MAMA)[m]), "d|Moon " + ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine"][m] + " of nine. Let us listen.", "#tiny" + b.n, "d|" + (first ? D.MANY[b.n] : pick(d[5]))], first && many ? ["l|" + ["", "", "Two! We need another cradle.", "Three! We need a bigger table.", "Four! I have to sit down. Four! I am so happy, and I have to sit down."][b.n]] : [], ["d|" + (many ? "Each of them is" : "Your baby is") + " as big as " + g[0] + " now. " + g[1] + "."], m >= 2 ? rng.shuffle(D.BABYDO).slice(0, b.n).map(function (x, i) { return "d|" + (many ? "Baby " + ["one", "two", "three", "four"][i] : "Right now, your baby") + " " + x + "."; }) : []),
    [B("Ask: is everything all right?", "askdoc:health", "1"), B("Ask: is it a girl or a boy?", "askdoc:sex", "2"), B("Ask: do you have any advice?", "askdoc:advice", "3")].concat(G.S.bedroom && b.who !== "tree" ? [B("Ask: may we still make love?", "askdoc:love", "4")] : [], [B("Thank you, and see you next moon", "home", "n", true), B("Choose another doctor", "doctors", "c"), B("Your family", "family", "b")]), { back: "family", pic: "cradle", amb: "amb_doctor" });
  return P.cnt.doctor >= 9 ? ev.concat(badge(G, "doctor")) : ev;
}
function askDoctor(G, q) {
  var P = G.P, b = P.belly, d = by(D.DOCTORS, P.doc), m, l; if (P.stage !== 5 || !b || !d) return act2(G, "family"); m = Math.floor(b.m);
  l = { health: ["d|" + pick(d[5]), m >= 6 ? "d|The next time that something begins, it may be the real thing. Pack a bag. Pack cake." : "d|The heart is strong, and everything grows the way it should."], advice: ["d|" + pick(D.ADVICE)], love: G.S.bedroom && b.who !== "tree" ? ["d|" + pick(D.CLOSE), "l|I was not going to ask. But I am glad that you did."] : null,
    sex: m < 3 ? ["d|It is still too early to see that. Ask me again in moon four."] : ["d|You really want to know? Good.", "#drumroll", "d|It is " + list(b.sexes.map(function (s) { return "a " + s; })) + "!", pick(["l|I do not care what it is, and I am crying anyway.", "l|I knew it! I did not know it. But I knew it!"])] }[q]; if (!l) return doctor(G);
  return scene(G, "doctor2", d[1], l, [B("Ask something else", "doctor", "1"), B("Thank you, and see you next moon", "home", "n", true)], { back: "family", pic: "cradle", amb: "amb_doctor" });
}
function craving(G, i) {
  var P = G.P, b = P.belly, c, w, o = { back: "family", pic: "cradle", amb: "amb_night" }; if (P.stage !== 5 || !b || !(b.crave >= 0)) return act2(G, "family"); c = D.CRAVINGS[b.crave]; w = D.CRAVE_WAYS[i];
  if (!w) return scene(G, "craving", "A craving", ["#door", motherLine(P, "n|It is the middle of the night. {who} sits up in bed, and wants " + c[0] + ". Now."), b.who === "love" ? "l|I know what time it is. The baby does not know what time it is." : "l|Now? It is the middle of the night! All right. All right. What do we do?"], D.CRAVE_WAYS.map(function (x, k) { return B(x[0], "craving:" + k, String(k + 1), !k); }), o);
  if (+i === 0) P.coins = Math.max(0, P.coins - 40); b.crave = -1; P.craved++; P.hearts += 2; dirty(G); return scene(G, "craved", "A craving", ["#" + D.CRAVE_SOUNDS[+i], motherLine(P, "n|" + w[1]), "#crunch", "n|" + c[1], b.who === "love" ? "l|You are the best person in the whole world. Is there more?" : "l|Better? Good. Go back to sleep, you two."], [B("Good night", "home", "n", true), B("Your family", "family", "b")], o).concat(snd("hearts", 0, 0.5));
}

// ---- What you look like. In a new tale, and later on ------------------------------------------------------------------------------------------------------------------------
function lookItems(l, who, special) { return D.LOOKS.map(function (x, i) { return { t: "choose", label: x[1], options: x[2].map(function (o, k) { return [k, cap(o)]; }), value: l[x[0]], act: "look:" + who + "-" + x[0], first: !i }; }).concat([{ t: "entry", id: "special", label: "Something else that is special (you may leave it empty)", value: special || "", max: 80, later: true }]); }
function randomLook() { var l = {}; D.LOOKS.forEach(function (x) { l[x[0]] = Math.floor(rng() * x[2].length); }); return l; }
function lookSet(G, arg, value) {   // one list was changed, or all of them by chance
  var a = arg.split("-"), k = a[0] === "love" ? "llook" : "look", x = by(D.LOOKS, a[1]), t = G.page.v || (G.page.id === "looks" ? G.P : null); if (!t || !t[k]) return [];
  if (a[1] === "any") { t[k] = randomLook(); G.pv++; dirty(G); return [snd("sparkle"), help(lookText(t === G.P ? G.P : { name: t.name, love: { name: t.lname || "Your love" }, look: t.look, llook: t.llook, special: "", lspecial: "" }, a[0]))]; }
  if (x && x[2][+value] !== undefined) { t[k][x[0]] = +value; dirty(G); } return [];
}

// ---- Children ---------------------------------------------------------------------------------------------------------------------------------------------------------
function age(P, c) { return Math.floor((P.moon - c.born) / 12); }
function ageText(P, c) { var m = Math.floor(P.moon - c.born); return m < 1 ? "newborn" : m < 12 ? count(m, "moon") + " old" : count(age(P, c), "year") + " old" + (age(P, c) >= 18 ? ", grown up" : ""); }
function bearers(P) { return [["you", P.name, P.sex], ["love", P.love.name, P.love.sex]].filter(function (x) { return x[2] === "woman"; }); }
function family(G) {
  var P = G.P, items = [], b = P.belly; if (P.stage !== 5) return act2(G, "home"); if (P.birth) return naming(G); P.cnt.asked = 1;
  P.kids.forEach(function (c) { items.push(X(c.n + ", a " + c.nature + (age(P, c) >= 18 ? (c.sex === "girl" ? " woman" : " man") : " " + c.sex) + ", " + ageText(P, c) + ". " + c.n + " " + c.gift + ".")); });
  if (b) items.push(B("Listen to the little " + (b.told && b.n > 1 ? "heartbeats" : "heartbeat"), "listen", "l"), B(P.doc ? "Go to the doctor" : "Choose a doctor", P.doc ? "doctor" : "doctors", "d", b.seen < Math.floor(b.m))); if (b && b.crave >= 0) items.push(B("Help with the craving", "craving", "c", b.seen >= Math.floor(b.m))); if (b) items.push(B("Let a moon go by", "pass:1", "m", b.seen >= Math.floor(b.m) && b.crave < 0)); if (!b && P.kids.length < 16) items.push(B(P.kids.length ? "Have another baby, or two, or three, or four" : "Have a baby, or two, or three, or four", "baby", "h", !P.kids.length));
  D.FAMILY.forEach(function (f) { if (P.kids.some(function (c) { return able(P, c, f); })) items.push(B(f[1], "fam:" + f[0], null, !b && items.every(function (x) { return !x.main; }))); }); items.push(B("Let a year go by", "pass:12", "y"), B("Home", "home", "b"));
  go(G, "family", { title: "Your family", back: "home", pic: b || P.kids.some(function (c) { return age(P, c) < 2; }) ? "cradle" : "house", amb: "amb_home", lines: [P.kids.length ? "You have " + count(P.kids.length, "child", "children") + "." : b ? "Soon you will be more than two." : "There are two of you. For now.", b ? "It is moon " + (Math.floor(b.m) + 1) + " of nine. " + motherLine(P, "n|" + (b.who === "tree" ? D.TREEMAMA : D.MAMA)[Math.min(8, Math.floor(b.m))]).slice(2) : ""].filter(Boolean), items: items }); return [H, help("Your family." + (P.kids.length ? " You have " + count(P.kids.length, "child", "children") + "." : ""))];
}
function able(P, c, f) { var a = age(P, c); return a >= f[2] && a <= f[3]; }
function baby(G, arg) {
  var P = G.P, w = bearers(P), p = String(arg || "").split("-"), n, r, who; if (P.stage !== 5 || P.belly || P.birth || P.kids.length >= 16) return act2(G, "family");
  if (!arg && w.length === 2) return scene(G, "baby0", "A baby?", ["l|Yes. Yes! Let us have a baby. Who will carry it?"], w.map(function (x, i) { return B(x[1], "baby:" + x[0], String(i + 1), !i); }), { back: "family", pic: "cradle", amb: "amb_home" });
  who = w.length === 2 ? p[0] : w.length ? w[0][0] : "tree"; if (w.length === 2 && who !== "you" && who !== "love") return baby(G); if (p[1] === undefined) return scene(G, "baby1", "A baby?", [w.length === 2 ? "n|In Everglow, a mother can carry up to four babies at once. How many do you wish for?" : w.length ? "l|Yes. Yes! Let us have a baby. Or more than one! In Everglow, " + w[0][1] + " can carry up to four at once. How many do we wish for?" : "l|Yes. Yes! Let us go to the old Cradle Tree. It gives babies to couples who love each other, up to four at once. How many do we wish for?"], [["Let it be a surprise", 0], ["One baby", 1], ["Twins", 2], ["Triplets", 3], ["Quadruplets, four at once!", 4]].map(function (x, i) { return B(x[0], "baby:" + who + "-" + x[1], String(i + 1), !i); }), { back: "family", pic: "cradle", amb: "amb_home" });
  n = +p[1]; r = rng(); if (!(n >= 1 && n <= 4)) n = r < 0.5 ? 1 : r < 0.75 ? 2 : r < 0.9 ? 3 : 4; P.belly = { n: Math.floor(n), m: 0, who: who, told: false }; fixBelly(P.belly); dirty(G);
  return scene(G, "baby2", "A new wish", [who === "tree" ? "n|You put your hands on the old Cradle Tree, both at the same time. A bud appears between your fingers." : "n|You light a candle in the window and make a wish. A few weeks later, " + (who === "you" ? P.name : P.love.name) + " wakes up and simply knows it.", "l|We are going to be parents!", "e|I am going to be an uncle! Or an aunt! I never checked!"], [B(P.doc ? "Go to the doctor" : "Choose a doctor", P.doc ? "doctor" : "doctors", "d", true), B("Listen for the heartbeat", "listen", "l"), B("Home", "home", "b")], { pic: "cradle", amb: "amb_home" }).concat(snd("sparkle"));
}
function listen(G) { var P = G.P, b = P.belly, first; if (!b) return act2(G, "family"); first = !b.told; b.told = true; dirty(G); return scene(G, "listen", "Listen", ["n|The healer holds a silver shell to " + (b.who === "tree" ? "the bud." : "the belly.") + " Be very quiet.", "#tiny" + b.n, "n|" + D.MANY[b.n]].concat(first && b.n > 1 ? ["l|" + ["", "", "Two! We need another cradle.", "Three! We need a bigger table.", "Four! I have to sit down. Four! I am so happy, and I have to sit down."][b.n]] : []), [B("Let a moon go by", "pass:1", "n", true), B("Listen again", "listen", "l"), B("Home", "home", "b")], { back: "family", pic: "cradle", amb: "amb_home" }); }
function naming(G, note) {
  var P = G.P, b = P.birth, used = P.kids.map(function (c) { return c.n; }), items = []; if (!b) return act2(G, "family"); if (!P.birthNames || P.birthNames.length !== b.length) { P.birthNames = []; b.forEach(function (s) { var l = D.BABY_NAMES[s].filter(function (n) { return used.indexOf(n) < 0; }); if (!l.length) l = D.BABY_NAMES[s]; var n = pick(l); used.push(n); P.birthNames.push(n); }); }
  b.forEach(function (s, i) { items.push({ t: "entry", id: "baby" + i, label: (b.length > 1 ? ["First", "Second", "Third", "Fourth"][i] + " baby, a " + s : "A " + s) + ": name", max: 20, value: P.birthNames[i], submit: "named" }); }); items.push(B(b.length > 1 ? "These are their names" : "This is the name", "named", null, true));
  return scene(G, "naming", b.length > 1 ? "Welcome, little ones" : "Welcome, little one", note ? ["n|" + note] : ["#baby", "n|" + ["", "It is a " + b[0] + "!", "Twins! ", "Triplets! ", "Quadruplets! Four babies, four voices! "][b.length] + (b.length > 1 ? cap(list(b.map(function (s) { return "a " + s; }))) + "." : "") + " Everybody is healthy, and everybody is crying, most of all the dragon.", "l|Hello, you. We have waited for you. What are we going to call " + (b.length > 1 ? "them?" : b[0] === "girl" ? "her?" : "him?")], items, { back: null, pic: "cradle", amb: "amb_home" });
}
function named(G, values) {
  var P = G.P, b = P.birth, names; if (!b) return act2(G, "family"); names = b.map(function (s, i) { return cap(clean(values["baby" + i] === undefined ? P.birthNames[i] : values["baby" + i], 20)); }); if (names.some(function (n) { return !n; })) { P.birthNames = names.map(function (n, i) { return n || P.birthNames[i]; }); return naming(G, "Every baby needs a name.").concat(snd("bad")); }
  if (names.some(function (n, i) { return names.indexOf(n) !== i; })) { P.birthNames = names; return naming(G, "Two of them have the same name. That would be a lot of confusion at dinner.").concat(snd("bad")); }
  names.forEach(function (n, i) { P.kids.push({ n: n, sex: b[i], nature: pick(D.NATURES), gift: pick(D.GIFTS), born: P.moon }); }); remember(P, "Born: " + list(names) + "."); P.birth = null; P.birthNames = null; P.hearts += 10; bump(G, "births");
  return scene(G, "named", "Your family", ["#lullaby", "n|" + list(names) + ". " + (names.length > 1 ? "They fall" : "The baby falls") + " asleep between you. The fire is low, and nobody wants to move.", "l|Look what we made. Look at this."], [B("Your family", "family", "n", true), B("Home", "home", "b")], { pic: "cradle", amb: "amb_home" }).concat(badge(G, "parent"), names.length === 4 ? badge(G, "four") : []);
}
function fam(G, arg) { var P = G.P, id = arg.split("-")[0], w = arg.split("-")[1], f = by(D.FAMILY, id), l = f ? P.kids.filter(function (c) { return able(P, c, f); }) : [], c, lines; if (P.stage !== 5 || !l.length) return act2(G, "family"); if (!D.FAMWAYS[f[0]][w]) return scene(G, "famway", f[1], ["l|Oh yes. And how shall we do it today?"], D.FAMWAYS[f[0]].map(function (x, i) { return B(x[0], "fam:" + id + "-" + i, String(i + 1), !i); }).concat([B("Back", "family", "b")]), { back: "family", pic: "house", amb: "amb_home" }); c = pick(l); lines = pick(f[4]); P.hearts += 1; P.coins += 100; bump(G, "fam"); return scene(G, "fam", f[1], lines.concat(["n|" + D.FAMWAYS[f[0]][w][1]], pass(G, 0.25)), [P.birth ? B("Welcome your " + (P.birth.length > 1 ? "babies" : "baby"), "naming", "n", true) : B("Your family", "family", "n", true), B("Home", "home", "b")], { words: { kid: c.n }, back: "family", pic: "house", amb: id === "picnic" || id === "fly" ? "amb_forest" : "amb_home" }).concat(snd("hearts", 0, 0.5)); }

// ---- The bedroom: role plays in words, for two grown-ups. Kissing, closeness, and then the door closes -------------------------------------------------------------------
function bedroomOpen(G) { return !!(G.P && G.S.bedroom && G.P.stage >= 3); }
// Only grown-ups in here, also in what people write themselves.
function grownUp(t) { t = String(t).toLowerCase(); if (/\b(child|children|kids?|teens?|teenagers?|minors?|under ?age|school[ -]?(girl|boy|kid|uniform|dress|skirt|clothes)s?|pre[ -]?teens?|toddlers?|infants?|daughter|son|stepson|stepdaughter|niece|nephew|little (girl|boy)|loli|shota|pupils?|cheerleaders?)\b/.test(t)) return false; var m, re = /\b(\d{1,2})[ -]*(years?|yrs?|y\/?o)\b/g; while ((m = re.exec(t))) if (+m[1] < 18) return false; return !/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)[ -]years?[ -]old\b/.test(t); }
function refuse(G) { G.run = null; return scene(G, "refuse", "No", ["l|No. That does not belong in here. This is only for the two of us, and we are both grown-ups."], [B("Back", bedroomOpen(G) ? "bedroom" : "home", "b", true)], { pic: "home", amb: "amb_home" }); }
function bedroom(G) {
  var P = G.P; if (!bedroomOpen(G)) return act2(G, "home"); G.run = null;
  return scene(G, "bedroom", "Behind the bedroom door", ["#door", pick(["l|There you are. Lock the door. Who are we tonight?", "l|I hoped you would come. What shall we play?", "n|One candle, a soft bed, and {love}, who looks at you and smiles."])], D.PLAYS.map(function (p, i) { return B(p.name, "rp:" + p.id, String(i + 1), !i); }).concat([B("A full body massage", "massage", "m"), B("The costume closet", "closet", "k"), B("Write your own role play", "own", "w"), B("The dice of love, for the two of you", "dare:dice", "i"), B("Just hold each other", "cuddle", "c"), B("Home", "home", "b")]), { pic: "bedroom", amb: "amb_bedroom" });
}
// ---- The full body massage: who, which oil, and then from the neck to the toes, with a choice for every part ----
function massage(G, arg) {
  var P = G.P, r = G.run, o = { back: "bedroom", pic: "bedroom", amb: "amb_bedroom" }, carry, a = (arg || "").split("-"); if (!bedroomOpen(G)) return act2(G, "home");
  if (["you", "love", "both"].indexOf(a[0]) < 0) { G.run = null; return scene(G, "massage", "A full body massage", ["#match", "n|The room is warm. There are clean towels, a row of little bottles, and all the time in the world.", "l|Take everything off, and lie down. Or shall I?"], [B("I massage " + P.love.name, "massage:you", "1", true), B(P.love.name + " massages me", "massage:love", "2"), B("We take turns", "massage:both", "3"), B("Back", "bedroom", "b")], o); }
  if (!D.OILS[a[1]]) return scene(G, "oils", "Choose the oil", [a[0] === "love" ? "l|Lie down, close your eyes, and tell me which one." : "l|I am lying down already. Which one do you take?"], chooser(P, 0).concat(D.OILS.map(function (x, i) { return B(x[0], "massage:" + a[0] + "-" + i, String(i + 1), !i); }), [B("Back", "massage", "b")]), o);
  G.run = r = { rub: a[0], oil: +a[1], part: 0, mood: "tender", did: 0 }; carry = P.belly && (P.belly.who === "you" && a[0] !== "you" || P.belly.who === "love" && a[0] !== "love");
  return rubPage(G, ["#oil", "n|" + D.OILS[r.oil][1]].concat(carry ? ["n|There are pillows everywhere, so that " + (P.belly.who === "you" ? P.name : P.love.name) + " can lie on the side, round belly and all. Everything is a little softer tonight."] : []));
}
function rubbed(r) { return r.rub === "love" || (r.rub === "both" && r.part % 2 === 1); }   // true: your love massages you
function rubPage(G, before) {
  var P = G.P, r = G.run, b = D.BODY[r.part], me = rubbed(r), o = { back: "stop", pic: "bedroom", amb: "amb_bedroom" }; if (!b) return rubEnd(G, before);
  return scene(G, "rub" + r.part, b[0], before.concat(r.rub === "both" ? ["n|" + (me ? "Now it is your turn to lie down, {you}." : "Now {love} lies down.")] : [], [b[1]]), chooser(P, me ? 1 : 0).concat(b[2].map(function (x, i) { return B(fill(P, x[me ? 2 : 0]), "rub:" + i, String(i + 1), !i); }), [B("Leave this part out", "rub:skip", "l")], calm()), o);
}
function rub(G, i) {
  var r = G.run, b, x, me; if (!bedroomOpen(G) || !r || !r.rub || !(b = D.BODY[r.part])) return []; if (i === "skip") { r.part++; return rubPage(G, []); } x = b[2][+i]; if (!x) return []; me = rubbed(r); r.part++; r.did++;
  return rubPage(G, ["#" + x[4], x[me ? 3 : 1]].concat(r.part % 2 ? [pick(me ? D.ASKS : D.HUMS)] : []));
}
function rubEnd(G, before) {
  var P = G.P, r = G.run, full = r.did === D.BODY.length; r.end = true; bump(G, "massage");
  return scene(G, "rubend", "From head to toe", before.concat(["#sigh", r.rub === "love" ? "n|Every part of you is warm, and heavy, and happy. You could not say your own name." : r.rub === "you" ? "n|{love} lies there like warm honey, and looks at you as if you had hung up the moon." : "n|You both shine in the candlelight, warm and slippery, and nobody remembers whose turn it is.", pick(["l|And now?", "l|I cannot feel my bones. It is wonderful. What now?"])]), [B("Wrap up in one warm blanket, and fall asleep", "rubend:sleep", "1", true), B("The hands do not stop", "rubend:more", "2")].concat(r.rub === "both" ? [] : [B(r.rub === "you" ? "Now it is my turn" : "Now it is " + P.love.name + "'s turn", "rubend:swap", "3")], calm()), { back: "stop", pic: "bedroom", amb: "amb_bedroom" }).concat(full ? badge(G, "massage") : []);
}
function rubNext(G, a) {
  var r = G.run; if (!bedroomOpen(G) || !r || !r.end || r.door || r.way) return [];
  if (a === "swap" && r.rub !== "both") return massage(G, (r.rub === "you" ? "love" : "you") + "-" + r.oil); if (a === "more") { r.end = false; return fade(G, ["l|Good. I was hoping that you would say that. Or not say it."], "massage"); } if (a !== "sleep") return [];
  bedDone(G, "massage"); return scene(G, "rubsleep", "A warm blanket", ["#sheets", "n|One blanket, two warm bodies, and the smell of oil on everything.", "#candle", pick(["l|Tomorrow, I will do nothing. And you will do it with me.", "l|Good night, magic hands.", "n|{love} is asleep before the candle is out. One hand is still holding yours."])], [B("Good night", "home", "n", true), B("Back to the bedroom", "bedroom", "b")], { pic: "bedroom", amb: "amb_bedroom" }).concat(snd("hearts", 0, 0.5));
}
// ---- The costume closet ----
function costume(P, id) { var m = /^own(\d+)$/.exec(id || ""), t; if (m) { t = P.closet[+m[1]]; return t ? [id, "own", t, "You made this one up yourselves: " + t + ".", "You made this up? For me? You have a wonderful, wicked mind. Turn around."] : null; } return by(D.COSTUMES, id) || null; }
function wearing(P) {
  var y = costume(P, P.wear.you), l = costume(P, P.wear.love), n = function (c) { return (c[1] === "fantasy" || c[1] === "uniform" || c[0] === "commander" ? " is " : " wears ") + (c[1] === "own" ? c[2] : low(c[2])); };
  return !y && !l ? "" : (y ? "{you}" + n(y) : "") + (y && l ? ", and " : "") + (l ? "{love}" + n(l) : "") + ".";
}
var ROOM = { back: "closet", pic: "bedroom", amb: "amb_bedroom" };
function closet(G) {
  var P = G.P, w; if (!bedroomOpen(G)) return act2(G, "home"); G.run = null; w = wearing(P);
  return scene(G, "closet", "The costume closet", ["#door", w ? "n|" + w : pick(["l|Oh, this closet. Not one thing in here is decent. Who dresses up first?", "l|Pick something for me. Or for you. Something that we could never wear outside."])], D.RACKS.map(function (r, i) { return B(r[1], "rack:" + r[0], String(i + 1), !i); }).concat(P.closet.length ? [B("Your own creations", "rack:own", "6")] : [], [B("Make up your own costume", "sew", "w"), B("Surprise us both", "dressup", "r")], w ? [B("Play in these costumes", "bedroom", "p"), B("Hang everything back", "hangup", "t")] : [], [B("Back to the bedroom", "bedroom", "b")]), Object.assign({}, ROOM, { back: "bedroom" }));
}
function rack(G, id) {
  var P = G.P, r = by(D.RACKS, id), l; if (!bedroomOpen(G)) return act2(G, "home");
  l = id === "own" ? P.closet.map(function (t, i) { return costume(P, "own" + i); }) : D.COSTUMES.filter(function (c) { return c[1] === id; }); if (!l.length) return closet(G);
  return scene(G, "rack", r ? r[1] : "Your own creations", ["n|You push the hangers aside, one after the other."], l.map(function (c, i) { return B(cap(c[2]), "costume:" + c[0], i < 9 ? String(i + 1) : null, !i); }).concat([B("Back to the closet", "closet", "b")]), ROOM);
}
function hanger(G, id) {
  var P = G.P, c = costume(P, id); if (!bedroomOpen(G)) return act2(G, "home"); if (!c) return closet(G);
  return scene(G, "costume", cap(c[2]), ["n|" + c[3]], [B("I wear it", "wearit:" + id + "-you", "1", true), B("{love} wears it".replace("{love}", P.love.name), "wearit:" + id + "-love", "2"), B("Back to the hangers", "rack:" + c[1], "b")].concat(c[1] === "own" ? [B("Throw it away", "unsew:" + id, "t")] : []), Object.assign({}, ROOM, { back: "rack:" + c[1] }));
}
function wearIt(G, arg) {
  var P = G.P, a = arg.split("-"), c = costume(P, a[0]), w = a[1] === "love" ? "love" : "you", ev; if (!bedroomOpen(G)) return act2(G, "home"); if (!c) return closet(G);
  P.wear[w] = c[0]; if (c[1] !== "own") P.worn[c[0]] = 1; dirty(G);
  ev = scene(G, "worn", cap(c[2]), w === "you" ? ["n|You step out from behind the curtain. {love} puts the wine down, and misses the table.", "l|" + c[4]] : ["n|{love} steps out from behind the curtain.", pick(D.MODEL[c[1]])], [B("Play in these costumes", "bedroom", "n", true), B(w === "you" ? "Now something for " + P.love.name : "Now something for me", "closet", "c"), B("Take it off again", "takeoff:" + w, "t"), B("Back to the bedroom", "bedroom", "b")], ROOM).concat(snd("heartbeat", 0, 0.5));
  return Object.keys(P.worn).length >= 10 ? ev.concat(badge(G, "closet")) : ev;
}
function dressUp(G) {
  var P = G.P, l; if (!bedroomOpen(G)) return act2(G, "home"); l = rng.shuffle(D.COSTUMES.map(function (c) { return c[0]; })); P.wear.you = l[0]; P.wear.love = l[1]; P.worn[l[0]] = P.worn[l[1]] = 1; dirty(G);
  return scene(G, "worn", "A surprise for both of you", ["n|You both reach into the closet with closed eyes, and get dressed back to back. Then you turn around.", "n|" + wearing(P), "n|{you}: " + low(costume(P, l[0])[3]), "n|{love}: " + low(costume(P, l[1])[3]), "l|" + costume(P, l[0])[4]], [B("Play in these costumes", "bedroom", "n", true), B("Close your eyes, and try again", "dressup", "r"), B("Back to the closet", "closet", "b")], ROOM).concat(snd("sparkle"), Object.keys(P.worn).length >= 10 ? badge(G, "closet") : []);
}
function sew(G, cmd, arg, values) {
  var P = G.P, t, i; if (!bedroomOpen(G)) return act2(G, "home");
  if (cmd === "unsew") { i = +String(arg).slice(3); if (P.closet[i]) { P.closet.splice(i, 1); ["you", "love"].forEach(function (w) { var m = /^own(\d+)$/.exec(P.wear[w]); if (m) P.wear[w] = +m[1] === i ? "" : "own" + (+m[1] > i ? m[1] - 1 : +m[1]); }); dirty(G); } return closet(G); }
  if (cmd === "sew") return P.closet.length >= 9 ? [snd("bad"), help("Nine costumes of your own fit into the closet. Throw one away first.")] : scene(G, "sew", "Make up your own costume", ["l|Needle, thread, and no shame. What shall it be?"], [{ t: "entry", id: "costume", label: "Describe the costume", max: 80, submit: "sewok", value: "a leopard mask, and very little else" }, B("Sew it", "sewok", null, true), B("Back to the closet", "closet")], ROOM);
  t = clean(values.costume, 80).replace(/[.!?\s]+$/, ""); if (!t) return [snd("bad"), help("Describe the costume first.")]; if (!grownUp(t)) return refuse(G); if (P.closet.length >= 9) return closet(G); P.closet.push(t); dirty(G); return hanger(G, "own" + (P.closet.length - 1));
}
// The last step before the door closes, if somebody wears a costume.
function undress(G, before, id) {
  var P = G.P, r = G.run, w = P.wear, y = w.you !== "nothing" && !!costume(P, w.you), l = w.love !== "nothing" && !!costume(P, w.love); if (id === "married" || r.undone || !(y || l)) return fade(G, before, id);
  r.undo = D.UNDRESS[y && l ? "both" : y ? "you" : "love"]; r.fid = id;
  return scene(G, "rpundress", "The costumes", before.concat(["n|" + wearing(P) + " Not for much longer."]), r.undo.map(function (x, i) { return B(fill(P, x[0]), "undress:" + i, String(i + 1), !i); }).concat(calm()), { back: "stop", pic: "bedroom", amb: "amb_bedroom" });
}
function undressOpt(G, i) { var r = G.run, o; if (!bedroomOpen(G) || !r || !r.undo || !(o = r.undo[+i])) return []; r.undone = true; return fade(G, [o[1]], r.fid); }

function moodPage(G, act, title) { return scene(G, "mood", title, ["l|How do you want it tonight?"], Object.keys(D.MOODS).map(function (m, i) { return B(D.MOODS[m], act + m, String(i + 1), !i); }).concat([B("Back", "bedroom", "b")]), { back: "bedroom", pic: "bedroom", amb: "amb_bedroom" }); }
function rp(G, arg) {
  var a = arg.split("-"), p = by(D.PLAYS, a[0]), P = G.P; if (!bedroomOpen(G)) return act2(G, "home"); if (!p) return bedroom(G); if (!D.MOODS[a[1]]) return moodPage(G, "rp:" + p.id + "-", p.name);
  if (a[2] === undefined) return scene(G, "role", p.name, ["l|" + { tender: "Slowly, then. I like that.", playful: "Oh, you will regret that. I am very good at this.", bold: "Then come here. Quickly." }[a[1]] + " And who are you?"], p.roles.map(function (r, i) { return B(r, "rp:" + a[0] + "-" + a[1] + "-" + i, String(i + 1), !i); }).concat([B("Back", "bedroom", "b")]), { back: "bedroom", pic: "bedroom", amb: "amb_bedroom" });
  var r = a[2] === "1" ? 1 : 0; G.run = { rp: p, mood: a[1], role: r, b: 0 }; return rpBeat(G, [p.open].concat(p.id !== "married" && wearing(P) ? ["n|And tonight, " + wearing(P)] : [], ["y|" + p.first[r], "l|" + p.first[1 - r]]));
}
function calm() { return [B("Slow down, and just hold me", "slow", "h"), B("Stop here", "stop", "s")]; }
function rpBeat(G, before) {
  var P = G.P, r = G.run, b = r.rp.beats[r.b], o = { back: "stop", pic: "bedroom", amb: "amb_bedroom" }; if (!b) return undress(G, before, r.rp.id);
  return scene(G, "rp" + r.b, r.rp.name, before.concat([b[0]]), chooser(P, r.b).concat(b[1].map(function (x, i) { return B(fill(P, x[0]), "rpopt:" + i, String(i + 1), !i); }), calm()), o);
}
function rpOpt(G, i) { var r = G.run, o; if (!bedroomOpen(G) || !r || !r.rp || !r.rp.beats[r.b] || !(o = r.rp.beats[r.b][1][+i])) return []; r.b++; return rpBeat(G, [o[1], pick(D.REPLIES[r.mood])]); }
function fade(G, before, id) {   // close the door, or go all the way. It is asked every time, or decided in Settings
  var r = G.run, far = G.S.way; r.fid = id; if (far === "close") return closed(G, before, id); if (far === "way") return allWay(G, before);
  r.door = true; return scene(G, "rpdoor", "The bedroom door", before.concat(["n|You look at each other. The door is still open a little, and so is the night."]), [B("Close the door, and leave the rest to the two of you", "door:close", "1", true), B("Go all the way, and stay in the room", "door:way", "2")].concat(calm()), { back: "stop", pic: "bedroom", amb: "amb_bedroom" });
}
function doorOpt(G, a) { var r = G.run; if (!bedroomOpen(G) || !r || !r.door) return []; r.door = false; return a === "way" ? allWay(G, []) : closed(G, [], r.fid); }
function allWay(G, before) { var r = G.run, w = D.WAY[r.mood]; r.way = 1; return scene(G, "rpway1", "All the way", before.concat(["#" + D.WAY_SOUNDS[r.mood][0]], w.open), chooser(G.P, 0).concat(w.touch.map(function (x, i) { return B(fill(G.P, x[0]), "way:" + i, String(i + 1), !i); }), calm()), { back: "stop", pic: "bedroom", amb: "amb_bedroom" }); }
function wayOpt(G, i) {
  var r = G.run, w, x, own; if (!bedroomOpen(G) || !r || !r.way) return []; w = D.WAY[r.mood]; x = (r.way === 1 ? w.touch : w.deep)[+i]; if (!x) return [];
  if (r.way === 1) { r.way = 2; return scene(G, "rpway2", "All the way", ["#" + D.WAY_SOUNDS[r.mood][1], x[1], pick(["l|I want you closer. I want all of you.", "l|Please. Do not make me wait any longer.", "l|Is this good? Tell me. Yes? Yes."])], chooser(G.P, 1).concat(w.deep.map(function (y, k) { return B(fill(G.P, y[0]), "way:" + k, String(k + 1), !k); }), calm()), { back: "stop", pic: "bedroom", amb: "amb_bedroom" }); }
  own = !!r.own; own = [own, D.WAY_SOUNDS[r.mood][2]]; bedDone(G, r.fid); return scene(G, "fade", "All the way", ["#" + own[1], x[1], "#heartfast"].concat(w.end, ["#sigh", pick(D.WAY_AFTER), "#candle", pick(D.AFTER)]), [B("Fall asleep together", "home", "n", true), B("Play another one", "bedroom", "b")], { pic: "bedroom", amb: "amb_bedroom" }).concat(badge(G, "play"), badge(G, "way"), own[0] ? badge(G, "author") : []);
}
function bedDone(G, id) { var P = G.P, n = P.plays.last === P.nd ? 1 : 4; G.run = null; P.plays[id] = (P.plays[id] || 0) + 1; P.plays.last = P.nd; P.hearts += n; bump(G, "play"); }
function closed(G, before, id) {
  var m = G.run.mood, own = !!G.run.own; bedDone(G, id);
  return scene(G, "fade", "The door closes", before.concat(D.FADES[m], ["#candle", "n|Later, much later.", pick(D.AFTER)]), [B("Fall asleep together", "home", "n", true), B("Play another one", "bedroom", "b")], { pic: "bedroom", amb: "amb_bedroom" }).concat(badge(G, "play"), own ? badge(G, "author") : []);
}
function own(G, cmd, values) {
  var P = G.P, r = G.run, v; if (!bedroomOpen(G)) return act2(G, "home"); var o = { back: "stop", pic: "bedroom", amb: "amb_bedroom" };
  if (cmd === "own") { G.run = null; return scene(G, "own", "Write your own role play", ["l|Oh, I love it when you make something up. Where are we, and who are we?"], [{ t: "entry", id: "where", label: "Where does it happen?", max: 80, value: "a cabin in the snow" }, { t: "entry", id: "me", label: "Who are you?", max: 60, value: "a famous singer" }, { t: "entry", id: "them", label: "Who is " + P.love.name + "?", max: 60, value: "a secret admirer" }, B("Go on", "ownmood", null, true), B("Back", "bedroom")], Object.assign(o, { back: "bedroom" })); }
  if (cmd === "ownmood") { v = { where: clean(values.where, 80) || "a room with one candle", me: clean(values.me, 60) || "a stranger", them: clean(values.them, 60) || "another stranger" }; if (!grownUp(v.where + " " + v.me + " " + v.them)) return refuse(G); G.run = { own: v, turn: 0 }; return moodPage(G, "ownstart:", "Write your own role play"); }
  if (!r || !r.own) return bedroom(G); if (cmd.slice(0, 9) === "ownstart:") { r.mood = D.MOODS[cmd.slice(9)] ? cmd.slice(9) : "tender"; return ownPage(G, ["n|The place: " + r.own.where + ". {you} is " + r.own.me + ". {love} is " + r.own.them + "." + (wearing(P) ? " " + wearing(P) : ""), P.two ? "n|You take turns now. {you} begins." : "l|I am ready. You begin."]); }
  if (cmd === "ownend") return undress(G, [], "own"); v = clean(values.line, 200); if (!v) return [snd("bad"), help("Write what you say or do first.")]; if (!grownUp(v)) return refuse(G); r.turn++;
  return ownPage(G, P.two ? [(r.turn % 2 ? "y|" : "l|") + v] : ["y|" + v, pick(D.REPLIES[r.mood].filter(function (x) { return x !== r.lastSaid; }))]);
}
function ownPage(G, lines) { var P = G.P, r = G.run, who = P.two && r.turn % 2 ? P.love.name : P.name; r.lastSaid = lines[lines.length - 1]; return scene(G, "ownline" + r.turn, "Your own role play", lines, [{ t: "entry", id: "line", label: (P.two ? who + ", what" : "What") + " do you say or do?", max: 200, submit: "ownsay" }, B("Say it", "ownsay", null, true)].concat(r.turn ? [B("Blow out the candle, and close the door", "ownend")] : [], calm().map(function (b) { return B(b.label.slice(3), b.act); })), { back: "stop", pic: "bedroom", amb: "amb_bedroom" }); }
function gently(G, stop) { if (!bedroomOpen(G)) return act2(G, "home"); G.run = null; G.P.hearts += 1; return scene(G, "cuddle", "Close together", [D.STOPS[stop ? 1 : 0], "n|You lie in each other's arms, and listen to the fire."], [B("Good night", "home", "n", true), B("Back to the bedroom", "bedroom", "b")], { pic: "bedroom", amb: "amb_bedroom" }).concat(snd("heartbeat", 0, 0.5)); }

// ---- Pages that are not told but read --------------------------------------------------------------------------------------------------------------------------------------
function tales(G) { return Object.keys(G.store.players).sort(function (a, b) { return (b === G.store.last) - (a === G.store.last) || G.store.players[a].name.localeCompare(G.store.players[b].name); }); }
function pairName(P) { return P.name + " and " + P.love.name; }
function taken(G, n) { for (var i in G.store.players) if (G.store.players[i].name.toLowerCase() === n.toLowerCase()) return "There is already a tale of " + n + ". Please type another name, or go back and sign in."; return ""; }
function locked(t) { return [H, snd("bad"), help(t)]; }
function signin(G, t) { G.P = null; G.run = null; G.live = null; if (!G.S.adult) { go(G, "gate"); return [H, { track: null }, say("This game is only for adults. Are you 18 or older?")]; } go(G, "signin", { note: t || "" }); return [H, G.S.music ? { track: "theme" } : { track: null }, say((t ? t + " " : "") + "Welcome to Moonlight Love. " + (tales(G).length ? "Choose your love story, or start a new one." : "Start a new love story to begin."))]; }
function start(G) { var cur = G.store.players[G.store.current]; if (G.S.adult && cur && !cur.pin && G.S.stay) return signedIn(G, cur); return signin(G); }
function signedIn(G, p) { G.P = p; G.news = []; G.run = null; G.store.current = G.store.last = p.id; dirty(G); return [{ track: null }].concat(home(G, pick(["l|There you are! I missed you.", "l|{you}! I was just thinking of you.", "l|Welcome back, you."]))); }
function home(G, line) {
  var P = G.P, n, s = P.stage, items, up, qn; G.run = null; climb(G); up = tellLevels(G); n = next(G);
  if (up && up.big) return scene(G, "chapter", "Chapter " + up.big / 10 + " is done", (line ? [line] : []).concat(up.lines), [B("Go on", "home", "n", true), B("Your levels", "levels", "t")], { back: "home", pic: s === 5 ? "party" : "lanterns", amb: "amb_garden" }).concat(up.big === 100 ? badge(G, "lv100") : up.big === LEVELS_ALL ? badge(G, "lv200") : []);
  qn = questNews(G); if (qn.length) up = { lines: (up ? up.lines : []).concat(qn) }; climb(G); n = next(G);
  items = [B("Next: " + low(n[0]), n[1], "n", true), B("Go on a date", "dates", "1"), B("Talk with " + P.love.name, "talk", "2"), B("The Hall of Games", "games", "3"), B("The gift shop", "shop", "4"), B("Things to do together", "todo", "a")];
  if (s === 4) items.push(B("Plan the wedding", "wedding", "5")); if (s === 5) items.push(B("Your home and your future", "future", "5"), B("Your family", "family", "6")); if (s === 5 && P.home) items.push(B("Decorate your home", "decor", "d")); if (bedroomOpen(G)) items.push(B("Behind the bedroom door", "bedroom", "7"));
  items.push(B("The memory book", "book", "8"), B("Badges", "badges", "9"), B("The daily quest: " + (P.quest.done ? "done for today" : low(goalText(P, P.quest))), "quest", "u"), B("Your levels", "levels", "t"), B("Your progress", "progress", "p"), B("Your money", "money", "m"), B("What you both look like", "looks", "l"), B("All the sound effects", "effects", "e"), B("The two of you: names and PIN", "about", "y"), B("Save your progress", "save", "v"), B("Settings", "settings", "s"), B("Help", "help", "h"), B("Sign out", "signout", "o")); if (G.plat.canQuit) items.push(B("Save and quit", "quit", "q"));
  var goal = s < 3 ? D.STAGE_AT[s + 1] : s === 3 ? D.STAGE_AT[4] : 0, info = D.STAGES[s] + ". " + count(P.hearts, "heart") + (goal > P.hearts ? ", and at " + goal + " something happens" : "") + ". " + coins(P.coins) + ". " + (P.lv > LEVELS_ALL ? "" : "Level " + P.lv + " of 200: ") + goalSays(G); var ev = scene(G, "home", pairName(P), (line ? [line] : []).concat(up ? up.lines : []), items, { back: null, pic: s === 5 && P.home ? "house" : "lanterns", amb: "amb_garden" }); G.page.lines.push(info); if (!line && !up) ev.push(help(pairName(P) + ". " + info)); return ev.concat(P.cnt.quests ? badge(G, "quest1") : [], P.qbest >= 7 ? badge(G, "quest7") : [], P.cnt.quests >= 30 ? badge(G, "quest30") : []);
}
function entry(id, label, value, submit, o) { return Object.assign({ t: "entry", id: id, label: label, value: value || "", submit: submit, max: 24 }, o || {}); }
var FLOW = ["newname", "newsex", "newcalling", "newlook", "newlsex", "newlcalling", "newlname", "newllook", "newbegin", "newtwo", "newpin"];
function choose(id, title, line, opts, nxt, back) { return { id: id, title: title, lines: [line], items: opts.map(function (o, i) { return B(o[1], nxt + ":" + o[0], String(i + 1), !i); }).concat([B("Back", back, "b")]), back: back }; }
function view2(G) {
  var P = G.P, p = G.page, L = G.live, items = [], ids, v = p.v || {}, callings = D.CALLINGS.map(function (c) { return [c.id, c.name + ": " + c.about]; }), sexes = Object.keys(SEX).map(function (k) { return [k, SEX[k]]; });
  if (L) return { id: "live", live: true, title: { search: "Word search: " + L.title, dance: "The starlight dance", flight: "Dragon flight", harp: "The moon harp" }[L.k], lines: L.k === "search" ? ["Find: " + L.places.map(function (x) { return x.w.toLowerCase(); }).join(", ") + "."] : [], items: K.buttons(L).map(function (b, i) { return { t: "button", label: b[0], act: "k:" + b[1], key: null, main: !i }; }).concat([{ t: "button", label: "Escape: stop", act: "k:escape", key: null }]), back: "games" };
  if (p.items) return { id: p.id, title: p.title, lines: p.lines, items: p.items.concat(p.told && p.told.some(function (e) { return e.say; }) && !/^(home|mixed)/.test(p.id) ? [B("Hear it again", "again", p.items.some(function (i) { return i.key === "r"; }) ? null : "r")] : []), back: p.back };
  switch (p.id) {
    case "gate": return { id: "gate", title: "Moonlight Love: for adults only", lines: ["Moonlight Love is a love story for people who are 18 or older. It has flirting, nudity in words, romantic role plays, and love scenes that can go all the way. Everybody in it is a grown-up."], items: [B("I am 18 or older", "adult", "1", true), B("I am younger than 18", "young", "2")] };
    case "young": return { id: "young", title: "See you later", lines: ["This game is only for adults. Please close it now. There are many other lovely games for you."], items: G.plat.canQuit ? [B("Close the game", "quit", "q", true), B("Back", "signinpage")] : [B("Back", "signinpage", null, true)], back: "signinpage" };
    case "signin": ids = tales(G); ids.forEach(function (id) { var x = G.store.players[id]; items.push(B("Open the love story of " + pairName(x) + ", " + low(D.STAGES[x.stage]) + (x.pin ? ", with a PIN" : ""), "signin:" + id, null, !items.length)); }); items.push(B("Start a new love story", "newname", "n", !items.length)); if (ids.length) items.push(B("Remove a love story", "removeplayers")); items.push(B("Settings", "settings", "s"), B("Help", "help", "h")); if (G.plat.canQuit) items.push(B("Quit", "quit", "q"));
      return { id: "signin", title: "Moonlight Love", lines: [p.note, "A romantic fantasy for two, for adults. Your progress is saved by itself, on this device."].filter(Boolean), items: items };
    case "pin": return { id: "pin", title: "Your PIN", lines: [p.note || "Type your PIN, then press Enter."], items: [entry("pin", "PIN", "", "pinok", { secret: true }), B("Open", "pinok", null, true), B("Back", "signinpage")], back: "signinpage" };
    case "newname": return { id: p.id, title: "A new love story: your name", lines: [p.note || "What is your name in this tale?"], items: [entry("name", "Your name", v.name, "newsex"), B("Next", "newsex", null, true), B("Back", "signinpage")], back: "signinpage" };
    case "newsex": return choose(p.id, "Who are you?", "Everybody in this tale is a grown-up.", sexes, "newcalling", "newname");
    case "newcalling": return choose(p.id, "What are you in the realm of Everglow?", "Choose your calling.", callings, "newlook", "newsex:-");
    case "newlook": return { id: p.id, title: "What do you look like?", lines: [p.note, "Choose from the lists, or let yourself be surprised. The button, That is me, goes on."].filter(Boolean), items: lookItems(v.look, "you", v.special).concat([B("Surprise me", "look:you-any", "r"), B("That is me", "newlsex", "n", true), B("Back", "newcalling:-", "b")]), back: "newcalling:-" };
    case "newllook": return { id: p.id, title: "What does " + v.lname + " look like?", lines: [p.note, "Choose from the lists, or let yourself be surprised. The button, That is " + v.lname + ", goes on."].filter(Boolean), items: lookItems(v.llook, "love", v.lspecial).concat([B("Surprise me", "look:love-any", "r"), B("That is " + v.lname, "newbegin", "n", true), B("Back", "newlname:-", "b")]), back: "newlname:-" };
    case "looks": return { id: p.id, title: "What you both look like", lines: [lookText(P, "you"), lookText(P, "love")], items: [X(P.name + ":")].concat(lookItems(P.look, "you", P.special), [B("Surprise me", "look:you-any"), X(P.love.name + ":")], lookItems(P.llook, "love", P.lspecial).map(function (i) { i.first = false; if (i.id) i.id = "lspecial"; i.label += ", " + P.love.name; return i; }), [B("Surprise me with " + P.love.name, "look:love-any"), B("Save, and go home", "looksok", "n", true)]), back: "home" };
    case "newlsex": return choose(p.id, "Who will you fall in love with?", "Whom does your heart look for?", sexes, "newlcalling", "newlook:-");
    case "newlcalling": return choose(p.id, "What is your love in the realm of Everglow?", "Every one of them has a different heart. Some love bold words, some gentle ones, and some love to laugh.", callings, "newlname", "newlsex:-");
    case "newlname": return { id: p.id, title: "The name of your love", lines: [p.note || "What is your love called?"], items: [entry("lname", "Name of your love", v.lname, "newllook"), B("Next", "newllook", null, true), B("Back", "newlcalling:-")], back: "newlcalling:-" };
    case "newbegin": return choose(p.id, "Where does your tale begin?", "You can begin at the beginning, or in the middle.", Object.keys(BEGIN).map(function (k) { return [k, BEGIN[k]]; }), "newtwo", "newllook:-");
    case "newtwo": return choose(p.id, "Who is playing?", "You can play alone, or side by side with your partner.", [["one", "I play alone. The game plays " + (v.lname || "my love")], ["two", "We are two. We take turns on this device"]], "newpin", "newbegin:-");
    case "newpin": return { id: p.id, title: "A PIN for your tale", lines: ["You may lock your tale with a PIN, or leave it empty."], items: [entry("pin", "PIN (you may leave it empty)", "", "create", { secret: true }), B("Begin the tale", "create", null, true), B("Back", "newtwo:-")], back: "newtwo:-" };
    case "remove": tales(G).forEach(function (id) { items.push(B("Remove the tale of " + pairName(G.store.players[id]), "askremove:" + id)); }); items.push(B("Back", "signinpage", null, true)); return { id: "remove", title: "Remove a love story", lines: ["Everything in that tale will be deleted."], items: items, back: "signinpage" };
    case "askremove": var x = G.store.players[p.who]; return { id: "askremove", title: "Remove the tale of " + pairName(x) + "?", lines: [p.note || "This cannot be undone."], items: (x.pin ? [entry("pin", "PIN", "", "doremove", { secret: true })] : []).concat([B("No, keep it", "signinpage", null, true), B("Yes, remove it", "doremove")]), back: "signinpage" };
    case "about": return { id: "about", title: "The two of you", lines: [p.note, P.name + ", " + low(calling(P.calling).name) + ", and " + P.love.name + ", " + low(calling(P.love.calling).name) + ". " + D.STAGES[P.stage] + "."].filter(Boolean), items: [entry("name", "Your name", P.name, "aboutok"), entry("lname", "Name of your love", P.love.name, "aboutok"), entry("pin", P.pin ? "New PIN (leave it empty to keep the old one)" : "PIN (you may leave it empty)", "", "aboutok", { secret: true }), B("Save the changes", "aboutok", null, true)].concat(P.pin ? [B("Take the PIN away", "nopin")] : [], [{ t: "check", label: "We are two people, and take turns", value: P.two, act: "two" }, B("Back", "home")]), back: "home" };
    case "dates": D.DATES.forEach(function (d, i) { if (d.stage > P.stage) return; items.push(B(d.name + (P.dates[d.id] ? ". You were there " + (P.dates[d.id] === 1 ? "once" : P.dates[d.id] + " times") : ". New"), "date:" + d.id, items.length < 9 ? String(items.length + 1) : null, d === freshDate(P))); }); var hidden = D.DATES.filter(function (d) { return d.stage > P.stage; }).length; return { id: "dates", title: "Where shall we go?", lines: hidden ? [count(hidden, "more place", "more places") + " will open when your love grows."] : [], items: items.concat([B("Home", "home", "b")]), back: "home" };
    case "triviapage": return { id: p.id, title: "Trivia", lines: [], items: [B("A mix of everything", "trivia:all", "1", true)].concat(Object.keys(D.TRIVIA_KINDS).filter(function (k) { return k !== "adult" || G.S.bedroom; }).map(function (k, i) { return B(D.TRIVIA_KINDS[k], "trivia:" + k, String(i + 2)); }), [B("Hall of Games", "games", "b")]), back: "games" };
    case "words": return { id: p.id, title: "Word search: choose the words", lines: ["The size of the grid follows the level in Settings: " + low(LEVELS[G.S.level]) + "."], items: D.WORDS.map(function (w, i) { return B(w[1], "play:search:" + w[0], String(i + 1), !i); }).concat([B("Hall of Games", "games", "b")]), back: "games" };
    case "sounds": return { id: p.id, title: "Learn the sounds", lines: ["Press a button to hear its sound."], items: MVS.GUIDE.map(function (g, i) { return B(g[1], "hear:" + i, null, !i); }).concat([B("All the sound effects of the story", "effects", "a"), B("Hall of Games", "games", "b")]), back: "games" };
    case "effects": x = MVS.SHOW[p.shelf]; return x ? { id: p.id, title: "Sound effects: " + low(x[0]), lines: ["Press a button to hear its sound."], items: x[1].map(function (e, i) { return B(e[1], "effect:" + e[0], i < 9 ? String(i + 1) : null, !i); }).concat([B("The other shelves", "effects", "b")]), back: "effects" } : { id: p.id, title: "All the sound effects", lines: ["Every sound is made by the game itself, and none of them is compressed. Choose a shelf."], items: MVS.SHOW.map(function (e, i) { return B(e[0] + ", " + count(e[1].length, "sound"), "effects:" + i, String(i + 1), !i); }).concat([B("The sounds of the live games", "sounds", "l"), B("Home", "home", "b")]), back: "home" };
    case "book": return { id: p.id, title: "The memory book", lines: P.log.length ? [] : ["It is still empty. Go and make some memories."], items: P.log.slice().reverse().map(function (l) { return X(when(l.m) + ": " + l.t); }).concat([B("Home", "home", "b", true)]), back: "home" };
    case "badges": return { id: p.id, title: "Badges", lines: [Object.keys(P.badges).length + " of " + D.BADGES.length + "."], items: D.BADGES.map(function (b) { return X(b[1] + ": " + (P.badges[b[0]] ? "yours" : "not yet") + "."); }).concat([B("Home", "home", "b", true)]), back: "home" };
    case "settings": return settingsView(G);
    case "help": return { id: "help", title: "Help", lines: [], items: HELP.map(X).concat([B("Back", P ? "home" : "signinpage", "b", true)]), back: P ? "home" : "signinpage" };
  }
  return { id: "none", title: NAME, lines: [], items: [B("Home", P ? "home" : "signinpage", null, true)], back: P ? "home" : "signinpage" };
}
var HELP = ["Moonlight Love is a romantic fantasy for adults, 18 and older. Two people meet, go on dates, fall in love, marry, and build a life together. You can play all of it by ear.",
  "Tab and Shift+Tab move between the buttons. Enter or Space presses one. Most buttons also have a letter or a number, which is said first. Escape goes back. R tells a page of the story again.", "On a phone, swipe and double tap with TalkBack, or just touch.",
  "On the first page, N always does what comes next. You can play the whole story with N and the number keys.",
  "On dates, every answer brings hearts. Every person has a style they like the most: bold, gentle or funny. Listen to what they say, and you will find it out. Hearts bring you from strangers to friends, to sweethearts, and to being madly in love.",
  "There are 200 levels, in twenty chapters. Every level has a goal, such as a date, a dance, or a present, and N leads you there. The first 20 levels are the road to the wedding: at level 15 comes the big question, and level 20 is the wedding day. The other 180 are your married life. Every level pays dollars, and every chapter leaves you a keepsake. On the main page, T tells you your level. If you do not like a goal, take another one there.",
  "Every day brings a daily quest. U on the main page tells you what it is, and takes you there. The prize grows with every day in a row, and the seventh day pays 50,000 dollars more. If you miss a day, you simply begin again, and nothing is lost. The day changes at midnight, by the clock of your device.",
  "In talks, you ask each other questions. What you learn helps you in the gift shop and in the quiz.",
  "The Hall of Games has trivia, a word search, mixed-up words, a live dance, a dragon flight, the moon harp, pairs of sounds, a potion, riddles, and truth or dare. You win dollars. There is also an adult trivia, and an adult matching game.",
  "Every love story starts with 800,000 dollars of play money. It pays for presents, carriages, activities, the wedding, the honeymoon, your home, and everything in it. On the main page, M tells you how much you have, and P how far you are.",
  "The word search is a grid of letters. The arrow keys read them to you. Press Space on the first and on the last letter of a word. W tells the words that are left, 1 reads the row, 2 reads the column, and H gives a hint. In the live games, R tells you what to press, P is pause, and Escape stops.",
  "When you are engaged, you plan the wedding: nine things to decide, the dream book with eight more, and the vows. Everywhere you can choose from a list, or write your own idea. Both of you can write your own vows. After the wedding, you plan the honeymoon the same way.",
  "When you have a home, you can decorate it room by room. Choose a theme, a color and the light, and hear what your room looks like. Then buy things for it.",
  "Behind the bedroom door, M is a full body massage. Choose who gets it, the oil, and what the hands do, from the neck to the toes.",
  "You make your own people: hair, eyes, skin, body, clothes and more. L on the main page changes it later.",
  "When you are married, you can have children: one, or up to four at once. The mother carries them for nine moons. Choose a doctor, go there every moon, and hear how big the baby is and what it is doing. And be ready for cravings in the middle of the night. It is a tale, and no medical advice. If there is no woman in the couple, the old Cradle Tree brings them. You name them, and watch them grow up.",
  "When you are madly in love, the bedroom door opens. There are eight role plays, and you can write your own. The costume closet hangs full of shameless costumes, for you and for your love, and you can make up your own. What you wear is part of the role play. You choose the mood and the part you play. H always slows down, and S always stops, and nobody minds. The tale flirts, kisses and undresses, and then you decide: close the door, or go all the way. In Settings, you can decide that once and for all, or hide the bedroom.",
  "Two people can play together on one device. Turn it on under The two of you. Then you take turns with the questions and the choices.",
  "Your tale saves by itself, all the time, only on this device. Nothing goes over the internet. A PIN keeps other people out of your tale, but it does not encrypt the file. There is nothing to buy with real money.",
  "F1 is help. F2 turns the app voice on and off. F3 turns sounds on and off. F4 turns background sounds on and off.",
  "Moonlight Love " + VERSION + ". Developers: Carol and Josh (jhdrummer3). Copyright (C) 2026 Carol and Josh (jhdrummer3). Free software, GNU AGPL version 3 or later. All people in it are made up, and all of the lovers are adults."];
function settingsView(G) {
  var S = G.S, pl = G.plat, ck = function (label, k) { return { t: "check", label: label, value: S[k], act: "set:" + k }; }, items = [
    { t: "choose", label: "How hard the games are", options: Object.keys(LEVELS).map(function (k) { return [k, LEVELS[k]]; }), value: S.level, act: "level" }, ck("No rush: the live games wait for you", "noRush"), ck("Show the bedroom, the adult trivia, and the adult matching game", "bedroom"), { t: "choose", label: "How far the bedroom goes", options: Object.keys(WAYS).map(function (k) { return [k, WAYS[k]]; }), value: S.way, act: "wayset" }, ck("Stay signed in: open my tale at once, if it has no PIN", "stay"),
    ck("The people in the story speak", "voicesOn"), { t: "choose", label: "Whose voice", options: (pl.piper ? [["piper", "AI voices (Piper), several different ones. Each downloads the first time, about 60 to 120 MB."]] : []).concat([["reader", "Your screen reader's voice"], ["system", pl.name === "android" ? "The phone's voices" : "The computer's voices"]]), value: S.voiceKind === "piper" && !pl.piper ? "system" : S.voiceKind, act: "voicekind" }];
  if (pl.piperMissing) items.push(X("The natural AI voices (Piper) are not installed, so your computer's voices are used. Run the Linux installer again to add them."));
  D.ROLES.forEach(function (r) { if (pl.piper) items.push({ t: "choose", label: r.name, options: D.PIPER_VOICES, value: S.voices[r.id], act: "voice:" + r.id }); else if (pl.phoneVoices && pl.phoneVoices.length) items.push({ t: "choose", label: r.name, options: [["", "The phone's own voice"]].concat(pl.phoneVoices), value: S.phoneVoices[r.id] || "", act: "phonevoice:" + r.id }); });
  items.push({ t: "choose", label: "How fast they talk", options: [["0.85", "Slow"], ["1", "Normal"], ["1.15", "Fast"], ["1.3", "Very fast"], ["1.6", "Fastest"]], value: String(S.voiceRate), act: "setn:voiceRate" }, ck("Sound effects", "sounds"), { t: "choose", label: "Sound volume", options: [["50", "Quiet"], ["70", "Medium"], ["85", "Loud"], ["100", "Loudest"]], value: String(S.volume), act: "setn:volume" },
    ck("Background sounds: crickets, the fire, the sea, the dance music", "ambience"), { t: "choose", label: "Background volume", options: [["20", "Quiet"], ["40", "Medium"], ["60", "Loud"]], value: String(S.ambVolume), act: "setn:ambVolume" }, ck("Music on the first page", "music"), ck("App voice reads short messages and menus (turn off if your screen reader does)", "speech"));
  if (pl.speakMenusOption) items.push(ck("Read buttons aloud as I move", "speakMenus")); items.push(ck("Show the pictures", "pictures"), ck("Large text", "large"), ck("High contrast", "contrast"), B("Back", G.P ? "home" : "signinpage", null, true));
  return { id: "settings", title: "Settings", lines: ["Changes are saved by themselves."], items: items, back: G.P ? "home" : "signinpage" };
}

// ---- What a button does -------------------------------------------------------------------------------------------------------------------------------------------------------------
function flow(G, cmd, arg, values) {   // a new tale, step by step. "-" as the answer: only go back to that page
  var v = Object.assign({}, G.page.v || {}), x, bad, i = FLOW.indexOf(cmd), t = { newsex: "Who are you?", newcalling: "What are you in the realm of Everglow?", newlook: "What do you look like?", newllook: "What does your love look like?", newlsex: "Who will you fall in love with?", newlcalling: "What is your love?", newlname: "What is your love called?", newbegin: "Where does your tale begin?", newtwo: "Who is playing?", newpin: "You can type a PIN, or leave it empty. Then press Enter." };
  if ("name" in values) v.name = clean(values.name); if ("lname" in values) v.lname = clean(values.lname); if (cmd === "newname") { go(G, cmd, { v: v }); return [H, { track: null }, help("A new love story. Type your name.")]; }
  bad = !v.name ? "Please type your name first." : taken(G, v.name); if (bad) { go(G, "newname", { v: v, note: bad }); return locked(bad); }
  if (arg && arg !== "-") { if (cmd === "newcalling" && SEX[arg]) v.sex = arg; if (cmd === "newlook" && calling(arg)) v.calling = arg; if (cmd === "newlcalling" && SEX[arg]) { v.lsex = arg; v.lname = ""; } if (cmd === "newlname" && calling(arg)) v.lcalling = arg; if (cmd === "newtwo" && BEGIN[arg]) v.begin = arg; if (cmd === "newpin") v.two = arg === "two"; }
  if ("special" in values) { x = G.page.id === "newllook" ? "lspecial" : "special"; v[x] = clean(values.special, 80); if (!grownUp(v[x])) { v[x] = ""; go(G, G.page.id, { v: v, note: "Everybody in this tale is a grown-up." }); return locked("Everybody in this tale is a grown-up."); } }
  if (!v.look) { v.look = randomLook(); v.llook = randomLook(); }
  v.sex = v.sex || "woman"; v.lsex = v.lsex || "man"; if (cmd === "newlname" && !v.lname) v.lname = pick(D.NAMES[v.lsex].filter(function (n) { return n !== v.name; })); if (i > 6 || cmd === "create") { if (!v.lname) { go(G, "newlname", { v: v, note: "Please type a name for your love." }); return locked("Please type a name for your love."); } }
  if (cmd !== "create") { go(G, cmd, { v: v }); return [H, snd("page", 0, 0.6), help(t[cmd])]; }
  var P = newPlayer(v.name, String(values.pin || "").trim()); P.sex = v.sex; P.calling = v.calling || "bard"; P.two = !!v.two; P.love = { name: v.lname, sex: v.lsex, calling: v.lcalling || "knight", fav: {} }; P.look = v.look; P.llook = v.llook; P.special = v.special || ""; P.lspecial = v.lspecial || ""; fixPlayer(P); G.store.players[P.id] = P; G.P = P; G.store.current = G.store.last = P.id;
  if (v.begin === "lovers" || v.begin === "married") { P.stage = 3; P.hearts = 60; P.nd = 1; if (!P.two) rng.shuffle(D.TOPICS).slice(0, 4).forEach(function (x) { P.known[x[0]] = 1; }); remember(P, "{you} and {love} are madly in love."); }
  if (v.begin === "married") { P.stage = 5; P.hearts = 90; P.wedMoon = 0; P.ring = true; P.vow = D.VOWS[0]; D.WEDDING.forEach(function (w) { P.wed[w[0]] = Math.floor(rng() * 4); }); remember(P, "{you} and {love} are married."); }
  P.lv = LV_AT[P.stage]; P.goal = null; G.news = []; goalOf(G); dirty(G); return [{ track: null }].concat(scene(G, "begin", "Once upon a moonlit night", ["#harp", "n|In the realm of Everglow, the moon is a little bigger than ours, and love is a little louder."].concat(P.stage === 5 ? ["n|{you} and {love} have just come home from their wedding. There is still rice in their hair.", "l|Good evening, my love. What shall we do with the rest of our lives?"] : P.stage === 3 ? ["n|Everybody in the village knows it: {you} and {love} are madly in love. You two are a little unbearable.", "l|I counted. It has been eleven minutes since our last kiss. That is far too long."] : ["n|{you}, " + article(calling(P.calling).name) + ", has everything a heart needs, except for one thing.", "n|And on the other side of town, {love}, " + article(calling(P.love.calling).name) + ", is thinking exactly the same."], [D.EMBER[0]], P.stage ? [] : ["e|I have found somebody for you. No, do not thank me. Wear something nice!"]), [B("Begin", "home", "n", true)], { back: "home", amb: "amb_garden", pic: "lanterns" }), snd("ember"));
}
function article(s) { return "a " + low(s); }
function act2(G, a, value, values) {
  var i = a.indexOf(":"), cmd = i < 0 ? a : a.slice(0, i), arg = i < 0 ? "" : a.slice(i + 1), P = G.P, S = G.S, x; values = values || {};
  switch (cmd) {
    case "adult": S.adult = true; dirty(G); return signin(G);
    case "young": go(G, "young"); return [H, say("This game is only for adults. Please close it now.")];
    case "quit": dirty(G); return [{ quit: true }];
    case "signinpage": return signin(G);
  }
  if (!S.adult) return signin(G);
  if (FLOW.indexOf(cmd) >= 0 || cmd === "create") return flow(G, cmd, arg, values);
  switch (cmd) {
    case "signout": dirty(G); G.store.current = null; return signin(G, "Signed out. Your tale is saved.");
    case "signin": x = G.store.players[arg]; if (!x) return signin(G); if (x.pin) { go(G, "pin", { who: arg }); return [H, { track: null }, help("Type your PIN, " + x.name + ".")]; } return signedIn(G, x);
    case "pinok": x = G.store.players[G.page.who]; if (!x) return signin(G); if (hash(x.id + String(values.pin || "").trim()) === x.pin) return signedIn(G, x); go(G, "pin", { who: x.id, note: "That PIN is not right. Try again." }); return locked("That PIN is not right. Try again.");
    case "removeplayers": go(G, "remove"); return [help("Remove a love story.")];
    case "askremove": if (!G.store.players[arg]) return signin(G); go(G, "askremove", { who: arg }); return [help("Are you sure? This cannot be undone.")];
    case "doremove": x = G.store.players[G.page.who]; if (!x) return signin(G); if (x.pin && hash(x.id + String(values.pin || "").trim()) !== x.pin) { go(G, "askremove", { who: x.id, note: "That PIN is not right." }); return locked("That PIN is not right."); } delete G.store.players[x.id]; if (G.store.current === x.id) G.store.current = null; if (G.store.last === x.id) G.store.last = null; dirty(G); return signin(G, "The tale of " + pairName(x) + " was removed.");
    case "help": go(G, "help"); return [H, help("Help. Escape goes back.")];
    case "settings": go(G, "settings"); return [H, help("Settings. Changes are saved by themselves.")];
    case "wayset": if (WAYS[value]) S.way = value; dirty(G); return [];
    case "look": if (G.page.v && "special" in values) G.page.v[G.page.id === "newllook" ? "lspecial" : "special"] = clean(values.special, 80); return lookSet(G, arg, value);
    case "level": if (LEVELS[value]) S.level = value; dirty(G); return [];
    case "set": if (typeof S[arg] === "boolean" && arg !== "adult") S[arg] = !!value; dirty(G); if (arg === "ambience" || arg === "sounds") G.sent = {}; return (arg === "speech" || arg === "voicesOn") && !value ? [H] : arg === "voicesOn" ? [say("Welcome to Moonlight Love.")] : arg === "music" && !value ? [{ track: null }] : [];
    case "setn": if (["voiceRate", "volume", "ambVolume"].indexOf(arg) >= 0 && +value > 0) S[arg] = +value; dirty(G); G.sent = {}; return arg === "volume" ? [snd("harp")] : arg === "voiceRate" ? [H, say("This is how fast I talk now.")] : [];
    case "voicekind": S.voiceKind = value; dirty(G); return [H, say("This is how we sound now.", "woman2")];
    case "voice": S.voices[arg] = value; dirty(G); return [H, say("Good evening. This is my voice.", arg)];
    case "phonevoice": S.phoneVoices[arg] = value; dirty(G); return [H, say("Good evening. This is my voice.", arg)];
  }
  if (!P) return signin(G); if (G.live && cmd !== "k") return [];
  return act3(G, cmd, arg, value, values);
}
function act3(G, cmd, arg, value, values) {
  var P = G.P, S = G.S, g, t, n, j; if (P.birth && !/^(naming|named|save|again)$/.test(cmd) && cmd !== "home") return naming(G);
  switch (cmd) {
    case "home": return home(G); case "save": dirty(G); G.askedSave = true; return [snd("good"), help("Your tale is saved, " + P.name + ".")]; case "again": return (G.page.told || []).slice();
    case "k": return G.live ? liveKey(G, arg) : [];
    case "dates": case "triviapage": case "words": case "sounds": case "book": case "badges": case "about": go(G, cmd); G.run = null; return [H, snd("page", 0, 0.6), help(view2(G).title)];
    case "date": return dateStart(G, arg); case "trip": return trip(G, arg); case "dopt": return dateChoice(G, arg); case "dend": return dateEnd(G, arg); case "leavedate": G.run = null; return home(G, "l|Do you have to go already? Then another evening.");
    case "confess": return confess(G, arg || undefined); case "ask": return ask(G, arg);
    case "talk": G.run = null; return talk(G); case "topic": return topicPage(G, arg); case "theirs": t = by(D.TOPICS, arg.split("-")[0]); n = +arg.split("-")[1]; if (P.two && t && t[3][n]) P.love.fav[t[0]] = n; return topicPage(G, t ? t[0] : ""); case "mine": return mine(G, arg); case "facts": return facts(G); case "know": return know(G);
    case "letter": return letter(G); case "sendletter": return sendLetter(G, values.letter);
    case "games": G.run = null; return games(G); case "trivia": return trivia(G, D.TRIVIA_KINDS[arg] && (arg !== "adult" || S.bedroom) ? arg : "all"); case "riddles": return riddles(G); case "ans": return answer(G, arg); case "play": g = arg.split(":"); return startLive(G, g[0], g[1]);
    case "mixed": return mixed(G); case "mixok": case "mixhint": case "mixskip": return mixDo(G, cmd, values); case "pairs": return pairs(G); case "match": return match(G); case "mcard": return mcard(G, arg); case "card": return card(G, arg); case "potion": return potion(G); case "drop": return drop(G, arg); case "dare": if (!arg || arg === "dice") G.run = null; return dare(G, arg);
    case "effects": go(G, "effects", { shelf: arg === undefined || arg === "" ? -1 : +arg }); G.run = null; return [H, snd("page", 0, 0.6), help(view2(G).title)];
    case "effect": MVS.SHOW.forEach(function (x) { x[1].forEach(function (e) { if (e[0] === arg) g = e; }); }); return g ? [H, snd(g[0]), { status: g[1] }] : [];
    case "hear": g = MVS.GUIDE[+arg]; return g ? [H, snd(g[0], g[2] || 0), { status: g[1] }] : [];
    case "shop": return shop(G); case "buy": return buy(G, arg);
    case "wedding": return wedding(G); case "wed": return wed(G, arg); case "wedpick": g = arg.split("-"); return wed(G, g[0], g[1]); case "wedown": return wed(G, arg, "own", values.idea); case "weddrop": return wed(G, arg, "drop"); case "extras": return extras(G); case "vows": return vows(G); case "vowok": return P.stage === 4 ? setVow(G, values.vow, values.lvow) : home(G); case "vowpick": return P.stage === 4 ? setVow(G, D.VOWS[+arg]) : home(G); case "lvowpick": return P.stage === 4 ? setVow(G, "", fill(P, D.LVOWS[+arg] || "")) : home(G); case "ceremony": return ceremony(G, arg); case "honeymoon": return honeymoon(G, arg || undefined); case "honeyown": return honeymoon(G, "own", values.idea);
    case "decor": return decor(G); case "themes": return themes(G, arg); case "theme": case "taketheme": case "color": case "light": return deco(G, cmd, arg); case "room": return roomPage(G, arg); case "piece": return piece(G, arg); case "evening": return evening(G, arg);
    case "todo": return todo(G); case "do": return doIt(G, arg); case "money": return money(G); case "levels": return levels(G); case "newgoal": return newGoal(G); case "quest": return questPage(G); case "newquest": t = questOf(G); if (!t.done && goalAt(P, t) < t.n) newQuest(G, t.day, t.k); return questPage(G, "Here is another quest."); case "code": return useCode(G, values.code); case "progress": return progress(G); case "looks": go(G, "looks"); return [H, snd("page", 0, 0.6), help(lookText(P, "you") + " " + lookText(P, "love"))];
    case "looksok": n = clean(values.special, 80); t = clean(values.lspecial, 80); if (!grownUp(n + " " + t)) return [snd("bad"), help("Everybody in this tale is a grown-up.")]; P.special = n; P.lspecial = t; dirty(G); return home(G, "l|Let me look at you. Yes. That is you.");
    case "doctors": return doctors(G, arg); case "doctor": return doctor(G); case "askdoc": return askDoctor(G, arg); case "craving": return craving(G, arg);
    case "homes": return homes(G); case "home1": return buyHome(G, arg); case "future": return future(G); case "dream": return dream(G, arg); case "pass": return passPage(G, clamp(+arg || 1, 1, 12));
    case "family": return family(G); case "baby": return baby(G, arg); case "listen": return listen(G); case "naming": return naming(G); case "named": return named(G, values); case "fam": return fam(G, arg);
    case "bedroom": return bedroom(G); case "massage": return massage(G, arg); case "rub": return rub(G, arg); case "rubend": return rubNext(G, arg); case "closet": return closet(G); case "rack": return rack(G, arg); case "costume": return hanger(G, arg); case "wearit": return wearIt(G, arg); case "dressup": return dressUp(G); case "hangup": case "takeoff": if (bedroomOpen(G)) { if (cmd === "hangup" || arg !== "love") P.wear.you = ""; if (cmd === "hangup" || arg === "love") P.wear.love = ""; dirty(G); } return closet(G); case "sew": case "sewok": case "unsew": return sew(G, cmd, arg, values); case "undress": return undressOpt(G, arg); case "door": return doorOpt(G, arg); case "way": return wayOpt(G, arg); case "rp": return rp(G, arg); case "rpopt": return rpOpt(G, arg); case "own": case "ownmood": case "ownsay": case "ownend": return own(G, cmd, values); case "ownstart": return own(G, cmd + ":" + arg, values); case "slow": case "cuddle": return gently(G, false); case "stop": return gently(G, true);
    case "two": P.two = !!value; dirty(G); return [help(P.two ? "You are two now, and take turns." : "The game plays " + P.love.name + " now.")];
    case "nopin": P.pin = 0; dirty(G); G.pv++; return [help("The PIN is gone.")];
    case "aboutok": n = clean(values.name); t = clean(values.lname); if (!n || !t) { go(G, "about", { note: "Both of you need a name." }); return locked("Both of you need a name."); } for (j in G.store.players) if (j !== P.id && G.store.players[j].name.toLowerCase() === n.toLowerCase()) { go(G, "about", { note: "There is already a tale of " + n + "." }); return locked("There is already a tale of " + n + "."); } P.name = n; P.love.name = t; g = String(values.pin || "").trim(); if (g) P.pin = hash(P.id + g); dirty(G); return home(G).concat(help("Saved: " + pairName(P) + "."));
  }
  return [];
}
function key2(G, k) {
  var S = G.S;
  if (k === "f1") { if (G.live) return [H, say(K.HELP[G.live.k])]; return act2(G, "help"); }
  if (k === "f2") { S.speech = !S.speech; dirty(G); return [{ say: S.speech ? "App voice on." : "App voice off.", who: "help", urgent: true, force: true }]; }
  if (k === "f3") { S.sounds = !S.sounds; dirty(G); G.sent = {}; return [help(S.sounds ? "Sounds on." : "Sounds off.")]; }
  if (k === "f4") { S.ambience = !S.ambience; dirty(G); G.sent = {}; return [help(S.ambience ? "Background sounds on." : "Background sounds off.")]; }
  if (G.live) { var ev = liveKey(G, k); return ev; } var v = view2(G); if (k === "escape") return v.back ? act2(G, v.back) : null;
  for (var i = 0; i < v.items.length; i++) { var it = v.items[i]; if (it.t === "button" && it.key === k) return act2(G, it.act); } return null;
}
function tick(G, dt, busy) { var L = G.live; if (!L) return []; var ev = K.tick(L, dt, busy); return L.over && !busy ? ev.concat(finish(G)) : ev; }

// ---- The background sound of each page. Only changes are sent --------------------------------------------------------------------------------------------------------------------------------
function settle(G, ev) {
  if (!ev) return ev; var L = G.live, want = L ? { search: "amb_hall", dance: "amb_waltz", flight: "amb_sky", harp: "amb_garden" }[L.k] : G.P && G.page.items ? G.page.amb || null : null, s = want || "";
  if (G.sent.amb !== s) { G.sent.amb = s; ev.push({ loop: "amb", name: want, level: L ? (L.k === "dance" ? 0.9 : 0.45) : 0.6 }); } return ev;
}
// ---- The picture: what draw.js shows. Everything in it is also spoken -------------------------------------------------------------------------------------------------------------------------
function picture(G) {
  var P = G.P, L = G.live, s = { kind: G.page.pic || (P ? "lanterns" : "title"), stage: P ? P.stage : 3, me: P ? P.sex : "woman", love: P ? P.love.sex : "man", mc: P ? P.calling : "bard", lc: P ? P.love.calling : "knight" };
  if (L) { s.kind = L.k; s.last = L.last; if (L.k === "search") { s.g = L.g; s.r = L.r; s.c = L.c; s.mark = L.mark; s.lines = L.lines; } else { s.cue = L.k === "harp" ? L.lit : L.cue; s.streak = L.streak; } return s; }
  if (/^(settings|help|book|badges|facts|sounds|pin|remove|askremove|about|money|progress|levels|quest|looks|effects|newlook|newllook)$/.test(G.page.id)) return null; s.look = P ? P.look : null; s.llook = P ? P.llook : null; if (s.kind === "room") { var q = G.run && G.run.q ? G.run.q : P.rooms[G.page.room]; if (!q) s.kind = "house"; else { s.room = G.run && G.run.room ? G.run.room : G.page.room; s.wall = D.THEMES[q.t][10]; s.floor = D.THEMES[q.t][11]; s.acc = (D.COLORS[q.c] || D.COLORS[6])[1]; s.light = q.l; s.p = q.p || []; } } if (s.kind === "house") { s.home = P.home; s.kids = P.kids.filter(function (c) { return age(P, c) < 18; }).slice(0, 8).map(function (c) { return age(P, c); }); } if (s.kind === "cradle") s.babies = P.birth ? P.birth.length : P.belly ? (P.belly.told ? P.belly.n : 1) : Math.min(4, P.kids.filter(function (c) { return age(P, c) < 2; }).length) || 1; return s;
}
function view(G) { var v = view2(G); v.scene = picture(G); return v; }
return { VERSION: VERSION, NAME: NAME, NOT_SAVED: "Your tale could not be saved. Is this device full?", ROLES: D.ROLES, PIPER_VOICES: D.PIPER_VOICES, newGame: newGame, view: view, picture: picture, autoKey: function (G) { return G.live ? K.autoKey(G.live) : null; },
  test: { next: next, goalOf: goalOf, goalAt: goalAt, climb: climb, questOf: questOf, today: today, setGoal: setGoal, possible: possible, PLAYFUL: PLAYFUL, coins: coins, isDeveloper: isDeveloper, lookText: lookText, grownUp: grownUp, age: age, bedroomOpen: bedroomOpen },
  start: function (G) { return settle(G, start(G)); }, act: function (G, a, v, vs) { return settle(G, act2(G, a, v, vs)); }, key: function (G, k) { return settle(G, key2(G, k)); }, tick: function (G, dt, busy) { return settle(G, tick(G, dt, busy)); } };
})();
if (typeof module !== "undefined") module.exports = MV;
