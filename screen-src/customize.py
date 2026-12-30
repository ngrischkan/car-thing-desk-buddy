"""Usage: python3 customize.py <custom.json> <bundle.js>. Applies the simple text and colour choices to the built screen."""
import json, sys
cfg = json.load(open(sys.argv[1], encoding="utf-8"))
path = sys.argv[2]
s = open(path, encoding="utf-8").read()
THEMES = ["", "midnight", "electric", "michigan", "sunset", "racing", "mono"]
if cfg.get("theme", "") not in THEMES:
    sys.exit("Unknown theme %r. Choose one of: %s" % (cfg["theme"], ", ".join(t or '"" (original)' for t in THEMES)))
def swap(old, new):
    global s
    if s.count(old) != 1:
        sys.exit("Could not find the text to change: " + old)
    s = s.replace(old, new)
def text(key, default):
    return json.dumps(str(cfg.get(key, default)))
swap('get("theme")||""', 'get("theme")||' + text("theme", ""))
swap('className:"name",children:"BUDDY"', 'className:"name",children:' + text("name", "BUDDY"))
swap('blIt.sport:"BUDDY"', 'blIt.sport:' + text("name", "BUDDY"))
swap('className:"bl-l1 idle",children:"GO BLUE"', 'className:"bl-l1 idle",children:' + text("idleText", "GO BLUE"))
open(path, "w", encoding="utf-8").write(s)
