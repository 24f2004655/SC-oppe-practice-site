#!/usr/bin/env python3
"""Turn problems_validated.json into site/data.js (window.PROBLEMS = [...]).

Usage: python3 -I make_site_data.py problems_validated.json /home/claude/site/data.js
"""
import json
import re
import sys

import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import validate  # noqa: E402

ROOT_PATH_RE = re.compile(r"(?<![\w./~$\"'-])/(potato_recipes|todo\.txt|data(?![\w.])|newdir|a(?![\w.])|file(?![\w.]))")


def writes_outside_cwd(prog, tests):
    """Run the reference program as an unprivileged user in a plain temp dir; True if it hits permission errors."""
    import os, shutil, subprocess, tempfile
    for t in tests[:3]:
        d = tempfile.mkdtemp(prefix="nr_")
        os.chmod(d, 0o777)
        path = os.path.join(d, "prog.sh")
        open(path, "w").write(prog)
        try:
            r = subprocess.run(["setpriv", "--reuid=65534", "--regid=65534", "--clear-groups", "bash", path],
                               input=(t["input"] + "\n").encode(), capture_output=True, cwd=d, timeout=10,
                               env={"PATH": "/usr/bin:/bin", "HOME": d})
            err = r.stderr.decode(errors="replace")
        except Exception:
            err = ""
        shutil.rmtree(d, ignore_errors=True)
        if re.search(r"Permission denied|cannot create directory .?/\w+.?:|Read-only file system", err):
            return True
    return False


def clean_md(s):
    s = re.sub(r"`([^`]*)`", r"\1", s)
    s = re.sub(r"\*\*([^*]*)\*\*", r"\1", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def short_name(stmt):
    for line in stmt.split("\n"):
        t = clean_md(line)
        if t and not t.startswith(("#", "|", "-", "```", "Note", "**Note")):
            t = re.split(r"(?<=[.!?])\s", t)[0]
            return (t[:90] + "…") if len(t) > 90 else t
    return ""


def tags_for(p, kind):
    text = (p["statement"] + "\n" + (p["solution"] or "")).lower()
    tags = [kind]
    rules = [
        ("links", r"\bln\b|symbolic link|hard link|symlink"),
        ("grep", r"\bgrep\b"),
        ("find", r"\bfind\b"),
        ("functions", r"function|\w+\(\)\s*\{"),
        ("getopts", r"getopts"),
        ("processes", r"\bps\b|\bkill|killall|\bsleep\b|background"),
        ("files", r"\bmv\b|\bcp\b|\bmkdir\b|\btouch\b|\bchmod\b|\brm\b"),
        ("text-tools", r"\bcut\b|\bsort\b|\buniq\b|\btr\b|\bhead\b|\btail\b|\bwc\b"),
        ("csv", r"csv|comma"),
    ]
    for name, rx in rules:
        if name not in tags and re.search(rx, text):
            tags.append(name)
    return tags


def split_program(prog, sol):
    i = prog.find(sol)
    if i < 0:
        return None
    return prog[:i], prog[i + len(sol):]


def main():
    src, dst = sys.argv[1], sys.argv[2]
    probs = json.load(open(src))
    out = []
    for p in probs:
        sol = p.get("solution") or ""
        kind = validate.detect_kind(sol, p.get("solution_lang"))
        head = (p["title"] + " " + p["statement"][:300]).lower()
        if kind == "bash":
            if re.search(r"\bsed script\b|\(sed\)|\*\*sed script\*\*", head):
                kind = "sed"
            elif re.search(r"\bawk script\b|\(awk\)|\*\*awk script\*\*", head):
                kind = "awk"
        prog = validate.build_program(p, sol) if sol else ""
        parts = split_program(prog, sol) if sol else None
        if parts is None:
            continue
        pre, post = parts
        m = re.search(r"\[(\d+)\s*marks?\]", p["title"])
        marks = int(m.group(1)) if m else None
        v = p.get("validation", {})
        note = ""
        if v.get("failures"):
            f = v["failures"][0]
            note = f"First mismatch (test {f['i'] + 1}, {f['vis']}): expected {f['exp'][:120]!r}, reference produced {f['got'][:120]!r}"
        starter = ""
        if not p.get("prefix") and re.match(r"\s*script\s*\(\)\s*\{", sol):
            starter = "script() {\n    \n}\n"
        needs_root = bool(ROOT_PATH_RE.search(prog)) or (bool(p["tests"]) and writes_outside_cwd(prog, p["tests"]))
        out.append({
            "id": p["id"],
            "term": p["term"],
            "paper": p["paper"],
            "set": p["set"],
            "section": p["section"],
            "title": re.sub(r"\s*\[\d+\s*marks?\]", "", p["title"]),
            "name": short_name(p["statement"]),
            "marks": marks,
            "kind": kind,
            "tags": tags_for(p, kind),
            "statement": p["statement"],
            "prefix": p.get("prefix") or "",
            "suffix": p.get("suffix") or "",
            "pre": pre,
            "post": post,
            "starter": starter,
            "solution": sol,
            "tests": [{"vis": t["visibility"], "input": t["input"], "output": t["output"],
                       "derived": bool(t.get("derived"))} for t in p["tests"]],
            "state": v.get("state", "no-tests"),
            "refPass": v.get("pass", 0),
            "refTotal": v.get("total", 0),
            "note": note,
            "needsRoot": needs_root,
        })
    with open(dst, "w", encoding="utf-8") as f:
        f.write("// Generated by make_site_data.py from hashkrish/se2001-notes question papers.\n")
        f.write("window.PROBLEMS = ")
        json.dump(out, f, ensure_ascii=False)
        f.write(";\n")
    print(len(out), "problems written;", sum(1 for o in out if o["needsRoot"]), "need root paths")
    from collections import Counter
    print(Counter(o["state"] for o in out), Counter(o["kind"] for o in out))


if __name__ == "__main__":
    main()
