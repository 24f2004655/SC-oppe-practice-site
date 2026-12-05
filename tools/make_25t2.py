#!/usr/bin/env python3
"""Build data entries for the 25T2 folder-based OPPE questions and verify them.

Usage: python3 -I make_25t2.py <25t2/oppe dir> <solutions dir> <out.json>
Each question: README.md + public/test_case_N/{input,output}.txt. The source repo has no solutions,
so solutions/sol_<q>.<ext> are mine; every one is run through the same wrapper the site uses.
"""
import json, os, re, subprocess, sys, tempfile, shutil

SRC, SOL, OUT = sys.argv[1:4]
QS = ["1.1", "1.2", "1.3", "1.4", "1.5", "2.1", "2.2", "2.3", "2.4", "2.5"]
SED_FLAGS = {"1.4": "-Ef", "2.4": "-nEf"}


def kind_of(readme):
    if "script.awk" in readme: return "awk"
    if "script.sed" in readme: return "sed"
    return "bash"


def wrap(q, kind):
    if kind == "bash":
        return "", ""
    if kind == "sed":
        return "cat > script.sed <<'OPPE_EOF'\n", "\nOPPE_EOF\nsed %s script.sed\n" % SED_FLAGS[q]
    return "cat > script.awk <<'OPPE_EOF'\n", "\nOPPE_EOF\ngawk -f script.awk\n"


def run(prog, stdin):
    d = tempfile.mkdtemp(prefix="t25_")
    try:
        p = os.path.join(d, "prog.sh"); open(p, "w").write(prog)
        r = subprocess.run(["bash", p], input=stdin.encode(), capture_output=True, cwd=d, timeout=10,
                           env={"PATH": "/usr/bin:/bin", "HOME": d, "LC_ALL": "C.UTF-8"})
        return r.stdout.decode(errors="replace"), r.stderr.decode(errors="replace")
    finally:
        shutil.rmtree(d, ignore_errors=True)


def norm(s):
    return "\n".join(l.rstrip() for l in s.rstrip("\n").split("\n"))


def first_sentence(statement):
    m = re.search(r"## Problem Statement\s*\n+(.*?)\n\s*\n", statement, re.S)
    t = re.sub(r"\s+", " ", re.sub(r"[`*$]", "", m.group(1) if m else "")).strip()
    t = re.split(r"(?<=[.!?])\s", t)[0]
    return (t[:90] + "…") if len(t) > 90 else t


out, report = [], []
for q in QS:
    d = os.path.join(SRC, "oppe_" + q)
    readme = open(os.path.join(d, "README.md")).read()
    kind = kind_of(readme)
    ext = {"bash": "sh", "sed": "sed", "awk": "awk"}[kind]
    sol = open(os.path.join(SOL, "sol_%s.%s" % (q, ext))).read()
    pre, post = wrap(q, kind)
    tests = []
    tdir = os.path.join(d, "public")
    for name in sorted(os.listdir(tdir), key=lambda n: int(n.split("_")[-1])):
        tests.append({"vis": "public",
                      "input": open(os.path.join(tdir, name, "input.txt")).read(),
                      "output": open(os.path.join(tdir, name, "output.txt")).read(),
                      "derived": False})
    ok = 0; exact = 0; bad = []
    for i, t in enumerate(tests):
        got, err = run(pre + sol + post, t["input"] if t["input"].endswith("\n") or not t["input"] else t["input"] + "\n")
        if got == t["output"]: exact += 1
        if norm(got) == norm(t["output"]): ok += 1
        else: bad.append((i, got[:120], t["output"][:120], err[:150]))
    report.append((q, kind, len(tests), ok, exact, bad))
    sec, num = q.split(".")
    statement = re.sub(r"^# .*\n", "", readme, count=1).lstrip()
    if kind == "bash":
        prefix = suffix = ""
        starter = "#!/usr/bin/env bash\n"
    else:
        f = "script.sed" if kind == "sed" else "script.awk"
        run_as = ("sed %s %s" % (SED_FLAGS[q], f)) if kind == "sed" else "gawk -f script.awk"
        prefix = "# Your code is saved as %s and run as: %s < input" % (f, run_as)
        suffix = ""
        starter = ""
    out.append({
        "id": "25t2-oppe-%s" % q, "term": "25t2", "paper": "oppe%s" % sec, "set": "", "section": "Section %s" % sec,
        "title": "Question %s.%s" % (sec, num), "name": first_sentence(statement), "marks": None,
        "kind": kind, "tags": [kind, "stdin"], "statement": statement,
        "prefix": prefix, "suffix": suffix, "pre": pre, "post": post, "starter": starter,
        "solution": sol, "solutionBy": "claude", "tests": tests,
        "state": "pass" if ok == len(tests) else "partial" if ok else "fail",
        "refPass": ok, "refTotal": len(tests),
        "note": "The source repo has no solution for this question. The one shown was written by me and checked against all %d public test cases in the repo." % len(tests),
        "needsRoot": False,
    })
for q, kind, n, ok, exact, bad in report:
    print("%-4s %-5s tests=%2d pass(normalised)=%2d exact=%2d" % (q, kind, n, ok, exact))
    for b in bad[:2]: print("     FAIL test", b)
json.dump(out, open(OUT, "w"), ensure_ascii=False)
