# SPDX-License-Identifier: AGPL-3.0-or-later
# Moonlight Love. Copyright (C) 2026 Carol and Josh (jhdrummer3).
# The listener of accessibility-test.sh. Run it only through that script: it makes the private folders first.
import os, subprocess, sys, time
T, D = os.environ["TEST_DIR"], os.environ["DISPLAY"]
assert D != ":0" and os.environ["XDG_RUNTIME_DIR"].startswith(T) and os.environ["HOME"].startswith(T)
launcher = subprocess.Popen([os.environ["AT_SPI_LAUNCHER"], "--launch-immediately"], stderr=subprocess.DEVNULL); time.sleep(1)
where = subprocess.run(["gdbus", "call", "--session", "--dest", "org.a11y.Bus", "--object-path", "/org/a11y/bus", "--method", "org.a11y.Bus.GetAddress"], capture_output=True, text=True).stdout
print("accessibility bus:", where.strip()); assert T in where, "this is not a private accessibility bus"
import gi
gi.require_version("Atspi", "2.0")
from gi.repository import Atspi, GLib
Atspi.init(); heard = []; twice = []; bad = []; n = 0
def words(o):
    r = o.get_role_name(); s = o.get_state_set(); t = o.get_name() or ""
    if r == "check box": t += ", " + ("checked" if s.contains(Atspi.StateType.CHECKED) else "not checked")
    # GTK gives the focus to a nameless button inside a list. Linda and Orca then read the list above it, and what is chosen in it.
    if r == "toggle button" and not t:
        p = o.get_parent()
        while p and p.get_role_name() not in ("combo box", "frame"): p = p.get_parent()
        if p and p.get_role_name() == "combo box": return chosen(p)
    return (r, t)
def chosen(p):
    q = Atspi.Accessible.get_selection_iface(p); c = q.get_selected_child(0) if q and q.get_n_selected_children() else None
    return ("combo box", (p.get_name() or "") + ", " + ((c.get_name() if c else "") or ""))
def on(e):
    try:
        if e.type.startswith("object:state-changed:focused") and e.detail1: heard.append(words(e.source))
    except GLib.Error: pass
lis = Atspi.EventListener.new(on); lis.register("object:state-changed:focused")
app = subprocess.Popen(["gjs", "linux/main.js"], stdout=open(T + "/said", "w"), stderr=open(T + "/log", "w"))
loop = GLib.MainContext.default()
def settle(s=0.35):
    end = time.time() + s
    while time.time() < end:
        while loop.pending(): loop.iteration(False)
        time.sleep(0.01)
def x(*a): return subprocess.run(["xdotool", *a], capture_output=True, text=True).stdout.strip()
win = ""
for _ in range(60):
    settle(0.2); win = x("search", "--onlyvisible", "--name", "Moonlight Love").split("\n")[0]
    if win: break
assert win, "no window: " + open(T + "/log").read()[-500:]
x("windowfocus", win); settle(1.5)
def press(k, s=0.35):   # a busy computer gets up to 4 seconds more to answer
    heard.clear(); x("key", k); settle(s); end = time.time() + 4
    while not heard and k != "Escape" and time.time() < end: settle(0.1)
    if heard: settle(0.05)
    return heard[-1] if heard else None
def must(ok, what):
    global n; n += 1
    if not ok: bad.append(what); print("NOT OK " + what)
def frame():
    d = Atspi.get_desktop(0)
    for i in range(d.get_child_count()):
        a = d.get_child_at_index(i)
        if a and a.get_child_count(): return a.get_child_at_index(0)
def inside(o):   # a list has the focus when a part of it has
    return bool(o) and (o.get_state_set().contains(Atspi.StateType.FOCUSED) or any(inside(o.get_child_at_index(i)) for i in range(o.get_child_count())))
def walk(o, out):
    if not o: return out
    s = o.get_state_set()
    if not s.contains(Atspi.StateType.SHOWING) and o.get_role_name() not in ("frame",): pass
    out.append((o.get_role_name(), chosen(o)[1] if o.get_role_name() == "combo box" else o.get_name() or "", s.contains(Atspi.StateType.FOCUSABLE), s.contains(Atspi.StateType.VISIBLE), inside(o) if o.get_role_name() == "combo box" else s.contains(Atspi.StateType.FOCUSED)))
    if o.get_role_name() != "combo box":
        for i in range(o.get_child_count()): walk(o.get_child_at_index(i), out)
    return out
# Every page: a title, a place to be, and a name on everything that can have the focus; Tab reaches all of it
def look(title, back=None):
    f = frame(); name = f.get_name(); must(title in name, "should be " + title + ", not " + name)
    if signing and PART in ("2", "3"): return   # part 1 looks at these pages
    last = heard[-1:]; tree = walk(f, []); can = [t for t in tree if t[2] and t[3] and t[0] not in ("frame", "panel", "scroll pane", "viewport")]
    first = [t for t in tree if t[4]] or [t for t in last if t[0] == "combo box"]; print("  %-46s first: %s, %d places" % (name, first[:1], len(can))); must(title in name, "should be " + title + ", not " + name); must(len(first) > 0 and first[0][1], name + " has no first place")
    for r, t, _a, _b, _c in can: must(t.strip() != "", "%s: a %s has no name" % (name, r))
    seen = [t[1] for t in first]
    for _ in range(len([t for t in tree if t in can or t[0] == "combo box"]) + 2):
        q = press("Tab", 0.05); twice.append(len(heard))
        if q: seen.append(q[1]); must(q[1].strip() != "", name + ": Tab comes to a nameless " + q[0]); must(q[0] != "combo box" or (", " in q[1] and not q[1].endswith(", ")), name + ": a list does not say what is chosen: " + q[1])
    missing = {t[1] for t in can if t[0] in ("push button", "button")} - set(seen); must(not missing, name + ": Tab does not reach " + ", ".join(sorted(missing)))
def go(k, title, s=0.4): h = press(k, s); must(h is not None and h[1], k + " says no first place"); look(title)
def back(title): press("Escape", 0.4); must(title in frame().get_name(), "Escape goes back to " + title + ", not " + frame().get_name())
def tab_to(ok, what):
    for _ in range(50):
        q = press("Tab", 0.05)
        if q and ok(q): return q
    must(False, "Tab finds " + what)
def lists(): return [t[1] for t in walk(frame(), []) if t[0] == "combo box"]
def end():
    log = open(T + "/log").read(); must("JS ERROR" not in log and "CRITICAL" not in log, "errors in the log: " + log[-600:]); app.terminate(); launcher.terminate()
    print("  focus messages for one Tab:", sorted(set(twice))); print("ACCESSIBILITY %s: %d checks, %d faults" % ("OK" if not bad else "NOT OK", n, len(bad))); sys.exit(1 if bad else 0)
PART = os.environ.get("TEST_PART", ""); signing = True   # 1: signing up, and half of the pages. 3: the other half. 2: what happens on them. Nothing: all. So they can run side by side
look("for adults only"); h = press("1", 0.8); must(h and h[1].startswith("N. Start"), "after the gate, a new love story is first: " + str(h)); look("Moonlight Love")
if PART not in ("2", "3"):
    go("h", "Help"); back("Moonlight Love"); go("s", "Settings")
    # A list with the arrows: open it, go down, choose; the new choice is heard
    tab_to(lambda q: q[1].startswith("How hard"), "how hard the games are"); old = lists()[0]
    heard.clear(); x("key", "space"); settle(0.5); x("key", "Down"); settle(0.3); x("key", "Return"); settle(0.5); new = lists()[0]; said = open(T + "/said").read()
    print("  a list:", new); must(new != old and new.startswith("How hard the games are, "), "choosing in a list works and is named: " + new); must("SAY " + new.split(", ", 1)[1][:12] in said, "the app voice says the entries of an open list: " + said[-300:])
    back("Moonlight Love")
go("n", "A new love story"); tab_to(lambda q: q[1] == "Your name", "the name"); x("type", "Ann"); settle(0.3); h = press("Return", 0.8); must(h and h[1].startswith("1. A woman"), "then who you are: " + str(h)); look("Who are you")
h = press("1", 0.8); must(h and h[1], "a place for the calling"); look("What are you"); h = press("2", 0.8); must(h and h[0] == "combo box" and h[1].startswith("Hair, "), "the first list of the looks is heard: " + str(h)); look("What do you look like")
tab_to(lambda q: q[1].startswith("Hair, "), "the hair"); x("key", "space"); settle(0.5); x("key", "Down"); settle(0.3); x("key", "Return"); settle(0.5); must(lists()[0] != h[1] and lists()[0].startswith("Hair, "), "choosing hair: " + lists()[0]); must("SAY Hair, " in open(T + "/said").read(), "the app voice names a list and its choice"); tab_to(lambda q: q[1].startswith("R. Surprise"), "the surprise"); x("key", "Return"); settle(0.8); must("Ann has" in open(T + "/said").read() or "Ann is" in open(T + "/said").read(), "the looks are said"); tab_to(lambda q: q[1].startswith("N. That is me"), "going on"); h = press("Return", 0.8); must(h and h[1], "a place for the love"); look("Who will you fall in love with")
for k, title in [("2", "What is your love"), ("1", "The name of your love")]: h = press(k, 0.8); must(h and h[1], "a place after " + k); look(title)
tab_to(lambda q: q[1] == "Name of your love", "the name of the love"); x("type", "Rowan"); settle(0.3); press("Return", 0.8); look("What does Rowan look like"); tab_to(lambda q: q[1].startswith("N. That is Rowan"), "going on"); h = press("Return", 0.8); must(h and h[1].startswith("1. As strangers"), "then the beginning: " + str(h)); look("Where does your tale begin"); h = press("2", 0.8); look("Who is playing"); h = press("1", 0.8); must(h and h[1].startswith("PIN"), "then the PIN: " + str(h)); h = press("Return", 0.8); print("  the tale:", h); must(h and h[1].startswith("N. Begin"), "the tale begins"); look("Once upon")
signing = False; h = press("n", 0.8); must(h and h[1].startswith("N. Next"), "the next thing is heard first: " + str(h)); look("Ann and Rowan")
if PART != "2":
    for k, title in [("1", "Where shall we go"), ("2", "Talking with Rowan"), ("3", "The Hall of Games"), ("4", "The gift shop"), ("7", "Behind the bedroom door"), ("8", "The memory book"), ("9", "Badges"), ("s", "Settings"), ("h", "Help"), ("y", "The two of you"), ("a", "Things to do together"), ("t", "Your levels"), ("u", "The daily quest"), ("p", "Your progress"), ("m", "Your money"), ("l", "What you both look like"), ("e", "All the sound effects")][{"1": slice(0, 8), "3": slice(8, 99)}.get(PART, slice(0, 99))]: go(k, title); back("Ann and Rowan")
    h = press("v", 0.6); must("Your tale is saved" in open(T + "/said").read(), "saving is said")
if PART in ("1", "3"): h = press("o", 0.8); must(h and h[1].startswith("Open the love story of Ann and Rowan"), "signing out, and the tale is first: " + str(h)); end()
# A date
press("1", 0.6); h = press("1", 0.8); must(h and h[1].startswith("1. Walk"), "the way there: " + str(h)); look("Lantern Market"); h = press("1", 0.8); print("  a date:", h); must(h and h[1].startswith("1. "), "the first answer is heard"); look("Lantern Market"); press("1", 0.8); h = press("2", 0.8); look("Lantern Market"); h = press("1", 0.8); look("After the date"); press("n", 0.8)
# Something to do together, with a choice
press("a", 0.8); press("3", 0.8); look("horseback"); press("2", 0.8); look("horseback"); press("n", 0.8)
# A role play, and stopping it
press("7", 0.8); press("2", 0.8); look("royal"); press("1", 0.8); press("1", 0.8); look("royal"); h = press("s", 0.8); must(h and "Close together" in frame().get_name(), "S stops the role play"); press("n", 0.8)
# The massage
press("7", 0.8); h = press("m", 0.8); must(h and h[1].startswith("1. I massage"), "the massage: " + str(h)); look("A full body massage"); press("2", 0.8); look("Choose the oil"); press("1", 0.8); look("The neck and the shoulders"); press("1", 0.8); look("The back"); press("s", 0.8); press("n", 0.8)
# The costume closet: the hangers, putting a costume on, and one of your own
press("7", 0.8); h = press("k", 0.8); must(h and h[1].startswith("1. Silk"), "the first section is heard: " + str(h)); look("The costume closet"); h = press("2", 0.8); must(h and h[1].startswith("1. The leather harness"), "the first hanger is heard: " + str(h)); look("Leather"); press("1", 0.8); look("The leather harness"); h = press("1", 0.8); must(h and h[1].startswith("N. Play"), "wearing it: " + str(h)); look("The leather harness"); press("c", 0.8); h = press("w", 0.8); must(h and h[1] == "Describe the costume", "the field has a name: " + str(h)); look("Make up your own"); press("Escape", 0.6); press("b", 0.8); press("b", 0.8); look("Ann and Rowan")
# The word search: every letter is said, and the moving picture is silent
press("3", 0.8); press("2", 0.8); look("choose the words"); h = press("1", 0.8); print("  the grid:", h); look("Word search: Love"); n0 = open(T + "/said").read().count("SAY ")
for k in ["Right", "Down", "Left", "Up"]: x("key", k); settle(0.2)
said = open(T + "/said").read(); must(said.count("SAY ") >= n0 + 4, "four letters are said"); print("  letters:", said.strip().split("\n")[-4:]); x("key", "space"); settle(0.3); must("Start at" in open(T + "/said").read(), "the mark is said"); heard.clear(); settle(1.5); must(not heard, "the picture is silent"); press("Escape", 0.6); must("Hall of Games" in frame().get_name(), "Escape stops the word search")
# The dance, the mixed-up words, the pairs
h = press("4", 0.8); must(h and h[1] == "Left", "the first button of the dance is heard: " + str(h)); look("starlight dance"); press("Escape", 0.6); press("3", 0.8); look("Mixed-up"); press("Escape", 0.6); press("7", 0.8); look("Pairs"); tab_to(lambda q: q[1].startswith("Card 3"), "card 3"); x("key", "Return"); settle(0.8); f = [t for t in walk(frame(), []) if t[4]]; must(f and f[0][1].startswith("Card 3: "), "the card says what it is: " + str(f[:1])); press("Escape", 0.6); press("Escape", 0.6); look("Ann and Rowan"); end()
