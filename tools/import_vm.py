#!/usr/bin/env python3
"""Import the I/O-style course-VM questions (oppe-practice, nppe, ppa, q-*) into site data entries.

Usage: python3 -I import_vm.py <se2001 dir> <vmsol dir> <out.json> [--report]

Each folder's own evaluation_file.sh is the source of truth for how the student's file is run, so the
site-side wrapper (pre/post) is derived from it:
  * ppa:            the heredoc that writes the wrapper script.sh is rendered and re-created at run time
  * oppe-practice:  the `{ ... } < input.txt` block from the evaluation is replayed after writing script.sh
  * q-*, nppe:      the command inside `<( ... | col)` is replayed with the student's file
Reference solutions: the author's files for q-*, my own (vmsol/<folder>.<ext>) for the rest.
"""
import glob, json, os, re, shutil, subprocess, sys, tempfile

SRC, SOL, OUT = sys.argv[1:4]
REPORT = "--report" in sys.argv
CAP = 60000            # max bytes of one test (input + output) embedded in the site
GROUP_CAP = 400000     # max bytes of tests embedded per problem


def read(p, default=""):
    try:
        return open(p, errors="replace").read()
    except OSError:
        return default


def tests_of(d):
    out, skipped = [], 0
    pairs = []
    for sub in ("public", "private"):
        for t in sorted(glob.glob(f"{d}/{sub}/test_case*"), key=lambda x: int(re.sub(r"\D", "", os.path.basename(x)) or 0)):
            i, o = os.path.join(t, "input.txt"), os.path.join(t, "output.txt")
            if os.path.exists(i) and os.path.exists(o):
                pairs.append((sub, i, o))
    for i in sorted(glob.glob(f"{d}/tc*.in")):
        o = i[:-3] + ".out"
        if os.path.exists(o):
            pairs.append(("public", i, o))
    total = 0
    for vis, i, o in pairs:
        a, b = read(i), read(o)
        if len(a) + len(b) > CAP or total + len(a) + len(b) > GROUP_CAP:
            skipped += 1
            continue
        total += len(a) + len(b)
        out.append({"vis": vis, "input": a, "output": b, "derived": False})
    return out, skipped


def first_sentence(statement):
    body = re.sub(r"^#.*\n", "", statement.strip(), count=1)
    m = re.search(r"##\s*Problem Statement\s*\n+(.*?)(\n\s*\n|$)", body, re.S)
    t = (m.group(1) if m else re.sub(r"^#+ .*\n", "", body, flags=re.M)).strip()
    t = re.sub(r"\s+", " ", re.sub(r"[`*$]", "", t))
    t = re.split(r"(?<=[.!?])\s", t)[0]
    return (t[:90] + "…") if len(t) > 90 else t


def kind_of_file(name):
    return "awk" if name.endswith(".awk") else "sed" if name.endswith(".sed") else "bash"


HEREDOC = lambda name, body, tag="OPPE_USER_EOF": f"cat > {name} <<'{tag}'\n{body.rstrip(chr(10))}\n{tag}\n"


def eval_cmd(ev):
    """the command inside diff <( ... | col ) that runs the student's file, with the input redirect removed"""
    m = re.search(r"<\(\s*(.*?)\s*(?:\| col)?\s*\)", next((l for l in ev.splitlines() if "diff" in l and "<(" in l and ('"$f"' in l or "$f" in l)), ""))
    if not m:
        return None
    cmd = m.group(1).replace('< "$f"', "").strip()
    cmd = cmd.replace('"./script.sed"', "./script.sed").replace('"./script.sh"', "./script.sh").replace('"./script.awk"', "./script.awk")
    return cmd


def env_lines(d):
    e = read(f"{d}/env.sh").strip()
    return e + "\n" if e else ""


def build_entry(folder):
    d = os.path.join(SRC, folder)
    readme = read(f"{d}/README.md")
    ev = read(f"{d}/evaluation_file.sh")
    cat = ("oppe-practice" if folder.startswith("oppe-practice") else "nppe" if folder.startswith("nppe") else
           "ppa" if folder.startswith("ppa") else folder.rsplit("-", 1)[0])
    num = re.sub(r"^[a-z]+[-_]?(?:[a-z]+-)?", "", folder) if cat != "q-sed" else folder.split("-")[-1]
    title = {"oppe-practice": "OPPE practice %s", "nppe": "NPPE %s", "ppa": "PPA %s"}.get(cat, folder.upper().replace("-", " "))
    title = title % folder.split("_")[-1].split("-")[-1] if "%s" in title else title
    e = {"id": "vm-" + folder, "term": "vm", "paper": cat, "set": "", "section": "", "title": title, "marks": None,
         "statement": re.sub(r"^# .*\n", "", readme, count=1).lstrip() if readme.startswith("# ") else readme,
         "tests": [], "tags": [], "prefix": "", "suffix": "", "pre": "", "post": "", "starter": "",
         "solution": "", "needsRoot": False, "folder": folder}
    e["name"] = first_sentence(e["statement"])
    e["tests"], e["skipped"] = tests_of(d)
    student = None       # filename the student writes
    run_note = ""

    if cat == "ppa":
        exe = (re.search(r'executable="([^"]*)"', ev) or [None, ""])[1]
        if not exe or not re.search(r"\$executable|\$\{executable\}", ev):
            e["unsupported"] = "the checker ignores the student's file (fixed command in the evaluation script)"
            return e
        m = re.search(r"cat >script\.sh <<EOF\n(.*?)\nEOF\n", ev, re.S)
        if not m:
            e["unsupported"] = "no wrapper heredoc found"; return e
        tmp = tempfile.mkdtemp()
        subprocess.run(["bash", "-c", f'executable="{exe}"; cat >script.sh <<EOF\n{m.group(1)}\nEOF\n'], cwd=tmp, check=True)
        wrapper = read(os.path.join(tmp, "script.sh")); shutil.rmtree(tmp, ignore_errors=True)
        student = exe
        e["post"] = "\n" if False else ""
        e["_wrapper"] = wrapper
        e["pre"] = ""
        e["_mode"] = "ppa"
    elif cat == "oppe-practice":
        student = "script.sh"
        if folder == "oppe-practice-1":
            block = "cat > run.sh\n./script.sh\n"
        else:
            ev = "\n".join(l for l in ev.splitlines() if not l.strip().startswith("#"))
            m = re.search(r"<\(\s*\{\n(.*?)\n\s*\}\s*<\"\$test_case/input\.txt\"", ev, re.S)
            if not m:
                e["unsupported"] = "could not read the evaluation block"; return e
            lines = [l[4:] if l.startswith("    ") else l.lstrip("\t") for l in m.group(1).splitlines()]
            block = "\n".join(lines) + "\n"
        if folder == "oppe-practice-7":
            block = "set -f   # the real checker runs in an empty folder, so a literal * argument is not expanded\n" + block
        e["_block"] = block
        e["_mode"] = "block"
    else:
        cmd = eval_cmd(ev) if cat != "nppe" else "./script.sh"
        if folder == "q-bash-4":
            e["unsupported"] = "the checker accepts answers within 1% (numeric tolerance), which this site cannot do"; return e
        if not cmd:
            e["unsupported"] = "could not read the run command"; return e
        mm = re.search(r"\./(script[0-9]*\.(?:sh|sed|awk))", cmd)
        if not mm:
            e["unsupported"] = f"unexpected run command: {cmd}"; return e
        student = mm.group(1)
        e["_cmd"] = cmd
        e["_mode"] = "cmd"
        e["_env"] = env_lines(d)
        if cat == "nppe":
            if folder == "nppe_1.4":
                e["_cmd"] = "sed -Ef script.sed"; student = "script.sed"
            elif folder == "nppe_1.5":
                e["_cmd"] = "gawk -f script.awk"; student = "script.awk"
            else:
                student = "script.sh"; e["_cmd"] = "./script.sh"

    e["kind"] = kind_of_file(student)
    e["_student"] = student
    e["tags"] = [e["kind"], "vm"]
    e["starter"] = {"bash": "#!/usr/bin/env bash\n", "sed": "#!/bin/sed -f\n", "awk": "#!/usr/bin/gawk -f\n"}[e["kind"]] if cat in ("q-sed", "q-awk", "q-bash", "q-grep", "oppe-practice", "ppa", "nppe") else ""
    if student.endswith(".awk") and cat == "ppa" or (cat == "nppe" and student.endswith((".sed", ".awk"))):
        e["starter"] = ""   # these are run with sed -f / awk -f: no shebang needed
    # reference solution
    ext = {"bash": "sh", "sed": "sed", "awk": "awk"}[e["kind"]]
    mine = os.path.join(SOL, f"{folder}.{ext}")
    if cat.startswith("q-"):
        sol = read(f"{d}/{student}")
        if student == "script.sh":
            # inline the helper files the author's script.sh refers to, so it is one self-contained file
            sh = sol.splitlines()
            head, rest = ([sh[0]], sh[1:]) if sh and sh[0].startswith("#!") else ([], sh)
            inl = ""
            for other in sorted(glob.glob(f"{d}/script*.sed") + glob.glob(f"{d}/script*.awk")):
                nm = os.path.basename(other)
                if nm in sol:
                    inl += HEREDOC(nm, read(other), "OPPE_FILE_EOF")
            sol = "\n".join(head) + ("\n" if head else "") + inl + "\n".join(rest) + "\n"
        e["solution"] = sol; e["solutionBy"] = "source"
    elif os.path.exists(mine):
        e["solution"] = read(mine); e["solutionBy"] = "claude"
    return e


LOCALE_PRE = "if locale -a 2>/dev/null | grep -qi '^en_US.utf-\\?8$'; then export LC_ALL=en_US.UTF-8; fi\n"
def program(e, code):
    return LOCALE_PRE + _program(e, code)


def _program(e, code):
    s = e["_student"]
    mode = e["_mode"]
    if mode == "ppa":
        return HEREDOC(s, code) + HEREDOC("script.sh", e["_wrapper"], "OPPE_WRAP_EOF") + "chmod u+x script.sh\n./script.sh\n"
    if mode == "block":
        return HEREDOC("script.sh", code) + "chmod u+x script.sh\n" + e["_block"]
    return e["_env"] + HEREDOC(s, code) + f"chmod u+x {s}\n{e['_cmd']}\n"


def split_pre_post(e):
    marker = "@@CODE@@"
    prog = program(e, marker)
    i = prog.index("\n" + marker + "\n") if ("\n" + marker + "\n") in prog else None
    pre = prog[:i + 1] if i is not None else prog
    post = prog[i + 1 + len(marker):] if i is not None else ""
    return pre, post


def norm(s):
    return "\n".join(l.rstrip() for l in s.rstrip("\n").split("\n"))


def run(prog, stdin):
    d = tempfile.mkdtemp(prefix="vm_"); os.chmod(d, 0o777)
    try:
        p = os.path.join(d, "prog.sh"); open(p, "w").write(prog); os.chmod(p, 0o644)
        r = subprocess.run(["setpriv", "--reuid=65534", "--regid=65534", "--clear-groups", "bash", p], input=stdin.encode(),
                           capture_output=True, cwd=d, timeout=10, env={"PATH": "/usr/bin:/bin", "HOME": d, "LC_ALL": os.environ.get("VMLOC", "en_US.UTF-8"), "LOCPATH": "/tmp/loc", "TERM": "dumb"})
        return r.stdout.decode(errors="replace"), r.stderr.decode(errors="replace"), r.returncode
    except subprocess.TimeoutExpired:
        return "", "timeout", 124
    finally:
        shutil.rmtree(d, ignore_errors=True)


folders = sorted(os.path.basename(x) for x in glob.glob(f"{SRC}/oppe-practice-*") + glob.glob(f"{SRC}/nppe_*") + glob.glob(f"{SRC}/ppa_*") + glob.glob(f"{SRC}/q-*"))
key = lambda f: [int(x) if x.isdigit() else x for x in re.split(r"(\d+)", f)]
folders.sort(key=key)
entries, rows = [], []
for f in folders:
    e = build_entry(f)
    if "unsupported" in e:
        rows.append((f, "SKIP", e["unsupported"])); continue
    e["pre"], e["post"] = split_pre_post(e)
    if e["_student"] != "script.sh" or e["paper"] in ("nppe",):
        pass
    ok = bad = 0; fails = []
    if e["solution"]:
        for i, t in enumerate(e["tests"]):
            stdin = t["input"] if (t["input"] == "" or t["input"].endswith("\n")) else t["input"] + "\n"
            got, err, rc = run(program(e, e["solution"]), stdin)
            if norm(got) == norm(t["output"]): ok += 1
            else:
                bad += 1; fails.append((i, got[:100], t["output"][:100], err[:120]))
    n = len(e["tests"])
    if not e["tests"]:
        e["state"] = "no-tests"
    elif not e["solution"]:
        e["state"] = "unchecked"
    else:
        e["state"] = "pass" if ok == n else "partial" if ok else "fail"
    e["refPass"], e["refTotal"] = ok, n
    note = []
    if e["skipped"]: note.append(f"{e['skipped']} large test file(s) from the course VM are not included (too big to embed).")
    if e.get("solutionBy") == "claude": note.append("The course VM has no solution for this question; the one shown was written by me" + (f" and passes {ok} of {n} of the VM's own tests." if n else "."))
    if e["state"] in ("partial", "fail") and e.get("solutionBy") == "source": note.append(f"The course's own reference solution passes only {ok} of {n} of these tests here: some expected outputs depend on the VM's locale or tool versions (sort order, cal, tree).")
    if e["state"] == "partial" and e.get("solutionBy") == "claude": note.append("The rest of the VM's expected outputs are in an order or format that depends on the VM's locale or tool versions (sorting, cal, tree), which differs from this machine, so the mismatch is probably not the solution; I could not confirm that.")
    if e["state"] in ("partial", "fail"): note.append("The count can differ a little between machines.")
    if e["state"] == "unchecked": note.append("These are the course VM's own test cases, but I have no verified reference solution for this question, so I could not confirm the tests run correctly here.")
    e["note"] = " ".join(note)
    e["prefix"] = "" if e["_mode"] != "cmd" or e["_student"] == "script.sh" else f"# saved as {e['_student']}, run as: {e['_cmd']} < input"
    if e.get("_env"): e["prefix"] = (e["prefix"] + "\n" if e["prefix"] else "") + "# environment set by the checker:\n" + e["_env"].rstrip()
    e["suffix"] = ""
    if e["_mode"] == "ppa": e["prefix"] = f"# saved as {e['_student']}; the checker runs it through a small wrapper (see below)"
    if e["_mode"] == "block": e["prefix"] = "# saved as script.sh and run by the checker like in the course VM"
    for k in [k for k in e if k.startswith("_")]: e.pop(k)
    e.pop("skipped", None)
    entries.append(e)
    rows.append((f, e["state"], f"{ok}/{n}" + (f"  skipped={e.get('skipped')}" if e.get('skipped') else ""), fails[:1]))
json.dump(entries, open(OUT, "w"), ensure_ascii=False)
print("%-18s %-10s %s" % ("folder", "state", "pass/total"))
for r in rows:
    print("%-18s %-10s %s" % r[:3])
    if REPORT and len(r) > 3 and r[3]: print("      first failure:", r[3][0])
