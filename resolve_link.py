"""Resolve a link token (or exact path). Prints EXACT <path> FRESH/STALE/MISSING.

Usage: python3 resolve_link.py <token> | --path <relpath>
Index: ./links.json (INDEX env overrides). Root: ORB_ROOT env or index root.
"""
import hashlib
import json
import os
import sys

argv = sys.argv[1:]
INDEX = os.environ.get("INDEX")
if "--index" in argv:
    i = argv.index("--index")
    INDEX = argv[i + 1]
    del argv[i:i + 2]
if not INDEX:
    INDEX = os.path.join(os.getcwd(), "links.json")


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def load_json(path):
    with open(path) as f:
        return json.load(f)


def chase(index_path, mode, want, depth, seen):
    """Resolve in one index, following name:path outlinks (max depth 4, no cycles)."""
    if depth > 4 or index_path in seen:
        return None, None
    seen = seen | {index_path}
    try:
        data = load_json(index_path)
    except (OSError, ValueError, KeyError):
        return None, None
    if ":" in want:
        name, _, rest = want.partition(":")
        try:
            outs = load_json(os.path.join(os.path.dirname(index_path), "outlinks.json"))
        except (OSError, ValueError):
            outs = {}
        tgt = outs.get(name) or {}
        if tgt.get("index") and tgt["index"] not in seen:
            return chase(tgt["index"], mode, rest, depth + 1, seen)
    root = os.environ.get("ORB_ROOT") or data.get("root") or os.getcwd()
    files = data.get("files", [])
    key = "link" if mode == "--token" else "path"
    return next((e for e in files if e.get(key) == want), None), root


def main():
    if len(argv) == 1:
        mode, want = "--token", argv[0]
    elif len(argv) == 2 and argv[0] == "--path":
        mode, want = "--path", argv[1]
    else:
        print("usage: resolve_link.py [--index <i>] <token> | --path <relpath>")
        return 2
    hit, root = chase(INDEX, mode, want, 0, set())
    if not hit:
        print("UNKNOWN " + want)
        return 1
    full = os.path.join(root, hit["path"])
    if not os.path.exists(full):
        print("EXACT %s MISSING (was %d bytes)" % (hit["path"], hit["size"]))
        return 1
    state = "FRESH" if sha256(full) == hit["sha256"] else "STALE"
    print("EXACT %s %s link=%s" % (hit["path"], state, hit["link"]))
    return 0 if state == "FRESH" else 1


if __name__ == "__main__":
    sys.exit(main())
