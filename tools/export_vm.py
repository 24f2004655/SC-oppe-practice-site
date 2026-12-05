import json, re, sys
d = json.load(open(sys.argv[1]))
G = {"oppe-practice": "Course VM · OPPE practice", "nppe": "Course VM · NPPE", "ppa": "Course VM · PPA (programming practice)",
     "q-sed": "Course VM · sed questions", "q-awk": "Course VM · awk questions", "q-grep": "Course VM · grep questions", "q-bash": "Course VM · bash questions"}
for e in d:
    e["group"] = G[e["paper"]]
    n = e["folder"]
    if e["paper"] == "oppe-practice": e["title"] = "OPPE practice " + n.split("-")[-1]
    elif e["paper"] == "nppe": e["title"] = "NPPE " + n.split("_")[-1]
    elif e["paper"] == "ppa":
        w, q = n.split("_")[-1].split("."); e["title"] = f"PPA week {w}, question {q}"; e["tags"] = e["tags"] + [f"week {w}"]
    else: e["title"] = f"{e['paper'][2:]} question {n.split('-')[-1]}"
    e.pop("folder", None)
    if not e["tags"]: e["tags"] = [e["kind"]]
open(sys.argv[2], "w").write("window.PROBLEMS = (window.PROBLEMS || []).concat(" + json.dumps(d, ensure_ascii=False, separators=(",", ":")) + ");\n")
print(len(d), "entries,", round(len(open(sys.argv[2]).read()) / 1e6, 2), "MB")
