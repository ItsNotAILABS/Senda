"""Exact-file links for any folder. Stdlib only.

Index:   python3 build_links.py [root]      -> ./links.json
Resolve: python3 resolve_link.py <token> | --path <relpath>

Root defaults to the current directory (ORB_ROOT env overrides).
Key: LINK_KEY env or ./.linkkey (generated once, never commit it).
"""
import hashlib
import hmac
import json
import os
import sys

raw = sys.argv[1:]
outs = {}
pos = []
for a in raw:
    if a.startswith("--outlink="):
        n, _, r = a[len("--outlink="):].partition("=")
        if n and r:
            outs[n] = os.path.abspath(r)
    else:
        pos.append(a)
ROOT = os.environ.get("ORB_ROOT") or (pos[0] if pos else os.getcwd())
ROOT = os.path.abspath(ROOT)
KEY_FILE = os.environ.get("LINK_KEY_FILE") or os.path.join(ROOT, ".linkkey")
OUT = os.path.join(ROOT, "links.json")
SKIP_DIRS = {"__pycache__", ".git", "node_modules", ".venv"}
SKIP_FILES = {"links.json", ".linkkey", ".gitkeep"}


def key():
    if os.environ.get("LINK_KEY"):
        return os.environ["LINK_KEY"].encode()
    if os.path.exists(KEY_FILE):
        with open(KEY_FILE, "rb") as f:
            return f.read().strip()
    k = os.urandom(32).hex().encode()
    with open(KEY_FILE, "wb") as f:
        f.write(k)
    try:
        os.chmod(KEY_FILE, 0o600)
    except OSError:
        pass
    return k


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    k = key()
    files = []
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for fn in sorted(filenames):
            if fn in SKIP_FILES or fn.endswith(".log"):
                continue
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, ROOT).replace(os.sep, "/")
            tok = hmac.new(k, rel.encode(), hashlib.sha256).hexdigest()[:32]
            files.append({"path": rel, "size": os.path.getsize(full),
                          "sha256": sha256(full), "link": tok})
    with open(OUT, "w") as f:
        json.dump({"root": ROOT, "files": files}, f, indent=1)
    print("indexed %d files -> %s" % (len(files), OUT))
    if outs:
        op = os.path.join(ROOT, "outlinks.json")
        try:
            with open(op) as f:
                known = json.load(f)
        except (OSError, ValueError):
            known = {}
        for n, r in outs.items():
            known[n] = {"root": r, "index": os.path.join(r, "links.json")}
        with open(op, "w") as f:
            json.dump(known, f, indent=1)
        print("outlinks -> %s : %s" % (op, ", ".join(sorted(outs))))


if __name__ == "__main__":
    main()
