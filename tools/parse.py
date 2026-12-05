#!/usr/bin/env python3
"""Parse System Commands OPPE markdown papers into structured JSON.

Usage: python3 -I parse.py <question_papers_dir> <out.json>
"""
import json
import os
import re
import sys

PAPERS = [
    ("22t2", "oppe1", "set_1.md"),
    ("22t2", "oppe2", "set_1.md"),
    ("22t3", "oppe1", "set_1.md"),
    ("22t3", "oppe2", "set_1.md"),
    ("23t1", "oppe1", "set_1.md"),
    ("23t1", "oppe1", "set_2.md"),
    ("23t1", "oppe2", "set_1.md"),
    ("23t1", "oppe2", "set_2.md"),
    ("23t2", "oppe1", "set_1.md"),
    ("23t2", "oppe1", "set_2.md"),
    ("23t2", "oppe2", "set_1.md"),
    ("23t2", "oppe2", "set_2.md"),
    ("23t3", "oppe1", "set_1.md"),
    ("23t3", "oppe1", "set_2.md"),
    ("23t3", "oppe2", "set_1.md"),
    ("23t3", "oppe2", "set_2.md"),
]

FENCE = re.compile(r"^(\s*)(`{3,}|~{3,})(.*)$")


def split_blocks(lines):
    """Yield (kind, payload) in order. kind: 'text' (str line) or 'code' (lang, str)."""
    out = []
    i = 0
    while i < len(lines):
        m = FENCE.match(lines[i])
        if m:
            indent, fence, lang = m.group(1), m.group(2), m.group(3).strip()
            j = i + 1
            body = []
            while j < len(lines):
                m2 = FENCE.match(lines[j])
                if m2 and m2.group(2)[0] == fence[0] and len(m2.group(2)) >= len(fence) and not m2.group(3).strip():
                    break
                body.append(lines[j])
                j += 1
            # strip common indent
            if indent:
                body = [b[len(indent):] if b.startswith(indent) else b for b in body]
            out.append(("code", (lang, "\n".join(body))))
            i = j + 1
        else:
            out.append(("text", lines[i]))
            i += 1
    return out


def sections(blocks, level):
    """Split block stream on headings of the given level (outside code fences)."""
    pat = re.compile(r"^" + "#" * level + r"\s+(.*?)\s*$")
    cur_title, cur = None, []
    res = []
    for kind, p in blocks:
        if kind == "text":
            m = pat.match(p)
            if m:
                res.append((cur_title, cur))
                cur_title, cur = m.group(1), []
                continue
        cur.append((kind, p))
    res.append((cur_title, cur))
    return res


def text_of(blocks):
    parts = []
    for kind, p in blocks:
        if kind == "text":
            parts.append(p)
        else:
            lang, body = p
            parts.append("```" + lang)
            parts.append(body)
            parts.append("```")
    return "\n".join(parts).strip("\n")


def first_code(blocks):
    for kind, p in blocks:
        if kind == "code":
            return p[1]
    return None


def parse_table(blocks):
    """Parse a markdown table into list of rows (list of str)."""
    rows = []
    for kind, p in blocks:
        if kind != "text":
            continue
        s = p.strip()
        if s.startswith("|"):
            cells = [c.strip() for c in s.strip("|").split("|")]
            if all(re.fullmatch(r":?-{2,}:?", c) for c in cells if c):
                continue
            rows.append(cells)
    return rows


def parse_tests(blocks):
    """Return list of {visibility, input, output}."""
    tests = []
    vis = "public"
    pending_input = None
    label = None
    # table form
    rows = parse_table(blocks)
    if rows:
        header = [c.lower() for c in rows[0]]
        if "input" in header and "output" in header:
            ii, oi = header.index("input"), header.index("output")
            vi = header.index("public") if False else None
            for r in rows[1:]:
                if len(r) <= max(ii, oi):
                    continue
                inp = r[ii].replace("<br>", "\n").replace("\\|", "|")
                out = r[oi].replace("<br>", "\n").replace("\\|", "|")
                tests.append({"visibility": "private", "input": inp, "output": out, "form": "table"})
        elif len(header) >= 3 and header[0] == "":
            # | | Input | Output | with Public/Private rows
            pass
    # code form
    for kind, p in blocks:
        if kind == "text":
            s = p.strip().lstrip("#").strip()
            low = s.lower().strip("*# ").rstrip(":")
            if low in ("public", "public test cases", "public test case"):
                vis = "public"
                continue
            if low in ("private", "private test cases", "private test case"):
                vis = "private"
                continue
            m = re.match(r"^\*\*(?:sample )?(input|output)[\s-]*(\d*)\*\*:?$", s, re.I)
            if m:
                label = (m.group(1).lower(), m.group(2))
            elif re.match(r"^(input|output)\s*[-:]?\s*(\d*)\s*:?$", s, re.I):
                m2 = re.match(r"^(input|output)\s*[-:]?\s*(\d*)\s*:?$", s, re.I)
                label = (m2.group(1).lower(), m2.group(2))
            continue
        if kind == "code":
            if label is None:
                continue
            what, num = label
            body = p[1]
            if what == "input":
                pending_input = body
            elif what == "output" and pending_input is not None:
                tests.append({"visibility": vis, "input": pending_input, "output": body, "form": "code"})
                pending_input = None
            label = None
    return tests


def parse_paper(path, term, paper, setname):
    with open(path, encoding="utf-8") as f:
        lines = f.read().split("\n")
    blocks = split_blocks(lines)
    # level-2 sections
    secs = sections(blocks, 2)
    problems = []
    section_label = ""
    for title, body in secs:
        if title is None:
            continue
        low = title.lower()
        if low.startswith("section") and "problem" not in low:
            section_label = title
            continue
        if "problem" not in low and not re.match(r"^problem", low):
            # skip non-problem headings (e.g. editors markdown inside text)
            continue
        subs = sections(body, 3)
        stmt_blocks = subs[0][1]
        d = {"prefix": None, "suffix": None, "invisible": None, "solution": None, "tests": [], "extra": ""}
        for st, sb in subs[1:]:
            sl = st.lower()
            if sl == "solution" or sl.startswith("solution"):
                if d["solution"] is None:
                    d["solution"] = first_code(sb)
                else:
                    d["extra"] += "\n\nAlternate solution:\n" + (first_code(sb) or "")
                lang = None
                for k, p in sb:
                    if k == "code":
                        lang = p[0]
                        break
                d["solution_lang"] = lang
            elif sl == "prefix":
                d["prefix"] = first_code(sb)
            elif sl == "suffix":
                d["suffix"] = first_code(sb)
            elif sl.startswith("invisible"):
                d["invisible"] = first_code(sb)
            elif sl.startswith("test case") or sl.startswith("public test") or sl.startswith("private test"):
                tb = sb
                if sl.startswith("public test"):
                    tb = [("text", "**Public**")] + sb
                if sl.startswith("private test"):
                    tb = [("text", "**Private**")] + sb
                d["tests"] += parse_tests(tb)
            elif sl in ("explanation", "desired output", "example", "problem"):
                stmt_blocks = stmt_blocks + [("text", f"\n#### {st}\n")] + sb
        if not d["tests"]:
            derived = parse_tests(stmt_blocks)
            for t in derived:
                t["visibility"] = "public"
                t["derived"] = True
            d["tests"] = derived
        pid = f"{term}-{paper}-{setname.replace('.md','')}-{len(problems)+1}"
        problems.append({
            "id": pid,
            "term": term,
            "paper": paper,
            "set": setname.replace(".md", ""),
            "section": section_label,
            "title": title,
            "statement": text_of(stmt_blocks),
            **d,
        })
    return problems


def main():
    root, out = sys.argv[1], sys.argv[2]
    allp = []
    for term, paper, setname in PAPERS:
        path = os.path.join(root, term, paper, setname)
        probs = parse_paper(path, term, paper, setname)
        allp += probs
    with open(out, "w", encoding="utf-8") as f:
        json.dump(allp, f, ensure_ascii=False, indent=1)
    # report
    print(f"{'id':32} {'title':28} sol pre suf inv tests(pub/priv)")
    for p in allp:
        pub = sum(1 for t in p["tests"] if t["visibility"] == "public")
        prv = sum(1 for t in p["tests"] if t["visibility"] == "private")
        print(f"{p['id']:32} {p['title'][:28]:28} {'Y' if p['solution'] else '-':3} {'Y' if p['prefix'] else '-':3} {'Y' if p['suffix'] else '-':3} {'Y' if p['invisible'] else '-':3} {pub}/{prv}")


if __name__ == "__main__":
    main()
