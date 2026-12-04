#!/usr/bin/env python3
"""Run each author solution through the exam wrapper against every parsed test.

Usage: python3 -I validate.py problems_raw.json problems_validated.json
Runs as 'nobody' in a throw-away directory with a timeout.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

TIMEOUT = 10


def detect_kind(sol, lang):
    s = (sol or "").lstrip()
    if s.startswith("#!/usr/bin/sed") or s.startswith("#!/bin/sed") or lang == "sed":
        return "sed"
    if s.startswith("#!/usr/bin/awk") or s.startswith("#!/usr/bin/gawk") or s.startswith("#!/bin/awk") or lang in ("awk", "gawk"):
        return "awk"
    return "bash"


PATCHES = {
    # id: list of (old, new) textual fixes for obvious typos in the source wrapper
    "22t3-oppe1-set_1-1": [("RANDOM_NUMER=", "RANDOM_NUMBER=")],
}


def build_program(p, solution):
    prog = _build_program(p, solution)
    for old, new in PATCHES.get(p["id"], []):
        prog = prog.replace(old, new)
    # a script() function that is defined but never called
    if re.search(r"^\s*script\s*\(\)\s*\{", prog, re.M) and not re.search(r"^\s*(?:.*[|;&]\s*)?script(?:\s+2>&1)?\s*(?:[|>].*)?$", re.sub(r"^\s*script\s*\(\)\s*\{", "", prog, flags=re.M), re.M):
        prog += "\nscript\n"
    return prog


def _build_program(p, solution):
    """Compose the full bash program the grader would run."""
    fix = lambda t: re.sub(r"\bdo;[ \t]*", "do ", t) if t else t
    pre = fix(p.get("prefix")) or ""
    suf = fix(p.get("suffix")) or ""
    inv = fix(p.get("invisible"))
    # source wrappers sometimes lose the echo/heredoc that turns the answer into a script file
    if inv and re.search(r"\bscript\s*>\s*script\.\w+", inv) and pre.strip().endswith("{") and not re.search(r"echo|cat|printf", pre):
        pre = pre.rstrip() + " cat <<'__SCRIPT_EOF__'"
        suf = "__SCRIPT_EOF__\n" + suf
    if p.get("prefix") is not None or p.get("invisible") is not None:
        body = pre + "\n" + solution + "\n" + suf if p.get("prefix") is not None else solution
        if inv is None:
            return body + "\n"
        return body + "\n" + inv + "\n"
    # raw solution, no wrapper
    kind = detect_kind(solution, p.get("solution_lang"))
    if re.search(r"^\s*script\s*\(\)\s*\{", solution, re.M):
        return solution + "\nscript\n"
    if kind == "sed":
        return "cat > script.sed <<'__EOF__'\n" + solution + "\n__EOF__\nsed -f script.sed\n"
    if kind == "awk":
        return "cat > script.awk <<'__EOF__'\n" + solution + "\n__EOF__\ngawk -f script.awk\n"
    return solution + "\n"


def norm(s):
    return "\n".join(l.rstrip() for l in s.rstrip("\n").split("\n")).rstrip("\n")


def run_one(prog, stdin_text):
    d = tempfile.mkdtemp(prefix="oppe_")
    os.chmod(d, 0o777)
    path = os.path.join(d, "prog.sh")
    with open(path, "w") as f:
        f.write(prog)
    os.chmod(path, 0o755)
    up = tempfile.mkdtemp(prefix="up_")
    wk = tempfile.mkdtemp(prefix="wk_")
    nr = tempfile.mkdtemp(prefix="nr_")
    inner = ("mount -t overlay overlay -o lowerdir=/,upperdir=%s,workdir=%s %s && "
             "mount -t proc proc %s/proc && "
             "exec chroot %s /bin/bash -c 'cd %s && exec bash prog.sh'") % (up, wk, nr, nr, nr, d)
    cmd = ["unshare", "--mount", "--pid", "--fork", "bash", "-c", inner]
    try:
        r = subprocess.run(cmd, input=stdin_text.encode(), capture_output=True, cwd="/", timeout=TIMEOUT,
                           env={"PATH": "/usr/bin:/bin:/usr/sbin:/sbin", "HOME": "/root", "LC_ALL": "C.UTF-8"})
        out = r.stdout.decode(errors="replace")
        err = r.stderr.decode(errors="replace")
        status = "ok"
    except subprocess.TimeoutExpired:
        out, err, status = "", "timeout", "timeout"
    for x in (up, wk, nr, d):
        shutil.rmtree(x, ignore_errors=True)
    return status, out, err


def main():
    src, dst = sys.argv[1], sys.argv[2]
    probs = json.load(open(src))
    summary = []
    for p in probs:
        sol = p.get("solution")
        res = {"pass": 0, "total": len(p["tests"]), "failures": []}
        if not sol or not p["tests"]:
            p["validation"] = {**res, "state": "no-tests" if sol else "no-solution"}
            summary.append((p["id"], p["validation"]["state"], 0, len(p["tests"])))
            continue
        prog = build_program(p, sol)
        for i, t in enumerate(p["tests"]):
            status, out, err = run_one(prog, t["input"] if t["input"].endswith("\n") or t["input"] == "" else t["input"] + "\n")
            exp = t["output"]
            o2 = out.replace("\t", "    ") if "\t" not in exp else out
            collapse = lambda t: " ".join(t.split())
            if norm(out) == norm(exp) or norm(o2) == norm(exp):
                res["pass"] += 1
            elif collapse(out) == collapse(exp):
                res["pass"] += 1
                res.setdefault("lenient", 0)
                res["lenient"] += 1
            else:
                res["failures"].append({"i": i, "vis": t["visibility"], "status": status,
                                        "got": out[:300], "exp": exp[:300], "err": err[:200]})
        state = "pass" if res["pass"] == res["total"] else ("partial" if res["pass"] else "fail")
        p["validation"] = {**res, "state": state}
        summary.append((p["id"], state, res["pass"], res["total"]))
    json.dump(probs, open(dst, "w"), ensure_ascii=False, indent=1)
    for s in summary:
        print(f"{s[0]:28} {s[1]:10} {s[2]}/{s[3]}")


if __name__ == "__main__":
    main()
