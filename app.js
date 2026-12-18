import { LocalRunner, WebVMRunner, WEBVM_DEFAULTS } from "./runner.js?v=20261218d";
import { highlight } from "./highlight.js";

const P = window.PROBLEMS || [];

// ---------------------------------------------------------------- topics (weeks of the course)
const TOPICS = {
  basics: ["Weeks 1-3", "Basics"],
  grep: ["Week 4", "grep & find"],
  script: ["Weeks 5-7", "Scripting"],
  sed: ["Week 8", "sed"],
  awk: ["Week 9", "awk"],
};
// Hand-checked corrections where the solution only uses a tool incidentally (or an awk/sed script has no tool name in it).
const TOPIC_FIX = {
  "22t2-oppe2-set_1-3": "awk", "22t2-oppe2-set_1-6": "awk", "22t2-oppe2-set_1-7": "script",
  "23t2-oppe1-set_1-1": "script", "23t2-oppe1-set_2-4": "basics",
  "23t1-oppe2-set_2-7": "basics", "23t1-oppe2-set_2-8": "basics", "23t1-oppe2-set_1-8": "grep",
  "23t2-oppe2-set_2-6": "script",
  "23t3-oppe1-set_1-4": "script", "23t3-oppe1-set_2-4": "script", "vm-oppe-practice-10": "script",
  "23t3-oppe1-set_1-5": "basics", "23t3-oppe1-set_2-5": "basics", "vm-oppe-practice-11": "basics", "vm-nppe_1.1": "basics",
  "vm-oppe-practice-6": "grep", "vm-oppe-practice-12": "grep",
  "23t3-oppe2-set_1-6": "grep", "23t3-oppe2-set_2-6": "grep",
  "25t3-oppe-1.1": "basics", "25t3-oppe-2.1": "basics", "25t3-oppe-1.2": "grep", "25t3-oppe-2.2": "grep",
  "25t3-oppe-1.3": "script", "25t3-oppe-2.3": "script",
  "24t1-oppe1-s1-1": "basics", "24t1-oppe1-s1-2": "basics", "24t1-oppe1-s1-3": "grep", "24t1-oppe1-s1-4": "grep",
  "24t1-oppe1-s2-1": "script", "24t1-oppe1-s2-2": "script",
  "24t2-oppe-2": "grep", "24t2-oppe-3": "grep",
  "22t1-oppe1-q3": "basics", "22t1-oppe1-q4": "script",
};
const CLS_TOPIC = { W1: "basics", W2: "basics", W3: "basics", W4: "grep", W5: "script", W6: "script", W7: "sed", W8: "sed", W9: "awk", W10: "awk" };
function topicOf(p) {
  if (TOPIC_FIX[p.id]) return TOPIC_FIX[p.id];
  if (p.term === "cls" && CLS_TOPIC[p.week]) return CLS_TOPIC[p.week];
  const q = /^vm-q-(bash|awk|grep|sed)-/.exec(p.id);
  if (q) return q[1] === "bash" ? "script" : q[1];
  const ppa = /^vm-ppa_(\d+)\./.exec(p.id);
  if (ppa) { const w = +ppa[1]; return w <= 3 ? "basics" : w === 4 ? "grep" : w <= 7 ? "script" : w === 8 ? "sed" : "awk"; }
  const sol = p.solution || "";
  if (p.kind === "awk" || /\bg?awk\b/.test(sol)) return "awk";
  if (p.kind === "sed" || /\bsed\b/.test(sol)) return "sed";
  if (/\b(e?grep|find)\b/.test(sol) || /\bregular expression|regex\b/i.test(p.statement || "")) return "grep";
  if (/\b(function|while|for|if|case|getopts)\b|\$[1-9@#]/.test(sol) || /\bfunction\b/i.test(p.name || "")) return "script";
  return "basics";
}
P.forEach((p) => { p.topic = topicOf(p); });
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------------------------------------------------------------- storage
const KEY = "oppe-practice-v1";
let store = { done: {}, code: {}, last: {}, inputs: {}, collapsed: {}, exam: null, examHistory: [], runner: { type: "none", url: "http://127.0.0.1:8787", token: "", cx: WEBVM_DEFAULTS.cx, disk: WEBVM_DEFAULTS.disk } };
try {
  const raw = localStorage.getItem(KEY);
  if (raw) {
    const s = JSON.parse(raw);
    store = { ...store, ...s, runner: { ...store.runner, ...(s.runner || {}) } };
  }
} catch (e) { /* storage unavailable: keep in memory */ }
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* ignore */ }
}

// ---------------------------------------------------------------- markdown
if (window.marked) {
  window.marked.use({
    renderer: {
      // statements contain literal HTML examples: never inject raw HTML
      html(h) { return esc(typeof h === "string" ? h : (h.text || h.raw || "")); },
    },
  });
}
const md = (s) => (window.marked ? window.marked.parse(s) : "<pre>" + esc(s) + "</pre>");

// ---------------------------------------------------------------- runner
let runner = null;
let runnerState = "off";

function compactRunner(text) {
  if (!/^Runner ready/.test(text)) return text;
  const v = (re) => (re.exec(text) || [])[1];
  const kind = /local helper/i.test(text) ? "Local helper" : /webvm|debian|cheerpx/i.test(text) ? "In-browser Debian" : "Runner";
  const parts = [["bash", v(/bash, version (\d+\.\d+)/)], ["sed", v(/GNU sed\) (\d+\.\d+)/)], ["gawk", v(/GNU Awk (\d+\.\d+)/)]].filter((x) => x[1]).map((x) => x[0] + " " + x[1]);
  return "Ready · " + kind + (parts.length ? " · " + parts.join(" · ") : "");
}
// The in-browser Debian cannot be restarted in place, so when it freezes we reload the page (your code is saved) and boot a fresh one.
let vmRestarting = false;
function vmStuck(e) {
  const m = String((e && e.message) || e || "");
  if (!/Reload this page/.test(m) || vmRestarting) return;
  vmRestarting = true;
  setRunnerBar("err", "In-browser Debian froze, restarting it in 3 seconds. Your code is saved.");
  setTimeout(() => location.reload(), 3000);
}
// The in-browser Debian wedges after a couple of hundred runs in one session (it ran 185 and 189 trivial runs before stopping).
// So before a run that would push it past a safe count, reload the page to boot a fresh one and carry on with the same run.
const VM_RUN_LIMIT = +new URLSearchParams(location.search).get("vmlimit") || 90;
function refreshVmIfNeeded(need, act) {
  if (!(runner instanceof WebVMRunner) || vmRestarting || runner.counter <= 8 || runner.counter + need <= VM_RUN_LIMIT) return false;
  vmRestarting = true;
  try { sessionStorage.setItem("oppe-resume", JSON.stringify({ h: location.hash, act })); } catch (e) { /* ignore */ }
  setRunnerBar("busy", "Refreshing the in-browser Debian so it stays reliable (about 10 seconds). Your run continues afterwards.");
  setTimeout(() => location.reload(), 300);
  return true;
}
function resumeAfterRefresh() {
  let rs = null;
  try { rs = JSON.parse(sessionStorage.getItem("oppe-resume") || "null"); sessionStorage.removeItem("oppe-resume"); } catch (e) { /* ignore */ }
  if (!rs || rs.h !== location.hash) return;
  const id = { pub: "#b-pub", all: "#b-all", own: "#own-run", cmp: "#own-cmp" }[rs.act];
  setTimeout(() => { const el = id && $(id); if (el && !el.disabled) el.click(); }, 400);
}
function setRunnerBar(state, text) {
  runnerState = state;
  $("#runner-dot").className = "dot " + state;
  $("#runner-text").textContent = compactRunner(text);
  $("#runner-text").title = text;
  $("#runner-text").dataset.full = text;
  document.querySelectorAll("[data-needs-runner]").forEach((b) => { b.disabled = state !== "ok"; });
  if ($("#welcome") && typeof renderHome === "function" && !current && !$(".notes") && !location.hash) renderHome(true);
}

async function connectRunner() {
  const cfg = store.runner;
  runner = null;
  if (cfg.type === "local") {
    runner = new LocalRunner(cfg.url, cfg.token);
  } else if (cfg.type === "webvm") {
    if (!window.crossOriginIsolated) {
      if (!("serviceWorker" in navigator) || !window.isSecureContext) {
        setRunnerBar("err", "In-browser Debian needs HTTPS (or localhost) and service workers.");
        return;
      }
      setRunnerBar("busy", "Enabling cross-origin isolation (the page will reload once)…");
      const s = document.createElement("script");
      s.src = "coi-serviceworker.js";
      document.head.appendChild(s);
      return;
    }
    runner = new WebVMRunner({ cx: cfg.cx, disk: cfg.disk });
  } else {
    setRunnerBar("off", "No runner connected. Open Runner settings to enable running and grading.");
    return;
  }
  setRunnerBar("busy", "Connecting…");
  try {
    await runner.init((m) => setRunnerBar("busy", m));
    setRunnerBar("ok", "Runner ready · " + runner.describe());
    resumeAfterRefresh();
  } catch (e) {
    runner = null;
    setRunnerBar("err", String(e.message || e));
  }
}

// Free hosts put the runner to sleep after ~15 idle minutes; a light ping while this tab is visible keeps it warm.
setInterval(() => {
  if (document.visibilityState !== "visible" || !runner || !(runner instanceof LocalRunner)) return;
  if (/^https?:\/\/(127\.0\.0\.1|localhost)/.test(runner.url)) return;
  runner._fetch("/ping").catch(() => {});
}, 4 * 60 * 1000);

// ---------------------------------------------------------------- comparing output
const norm = (s) => s.split("\n").map((l) => l.replace(/\s+$/, "")).join("\n").replace(/\n+$/, "");
const collapse = (s) => s.split(/\s+/).filter(Boolean).join(" ");
function compare(got, exp) {
  if (norm(got) === norm(exp)) return "exact";
  if (!exp.includes("\t") && norm(got.replace(/\t/g, "    ")) === norm(exp)) return "exact";
  if (collapse(got) === collapse(exp)) return "ws";
  return "fail";
}

// ---------------------------------------------------------------- list
const termName = (t) => (t === "vm" ? "Course VM" : t.toUpperCase());
const label = (p) => p.group || `${p.term.toUpperCase()} ${p.paper.toUpperCase()}${!p.set || p.set === "set_1" ? "" : " · " + p.set.replace("_", " ")}`;
const probLabel = (p) => (p.section ? p.section + " · " : "") + p.title;
let current = null;

function fillTermFilter() {
  const terms = [...new Set(P.map((p) => p.term))].sort((x, y) => (x === "vm") - (y === "vm") || (x < y ? -1 : x > y ? 1 : 0));
  $("#f-term").innerHTML = '<option value="">All sets</option>' + terms.map((t) => `<option value="${t}">${termName(t)}</option>`).join("");
}

const lastOf = (p) => store.last[p.id];
function visible() {
  if (examActive()) return store.exam.ids.map((id) => P.find((p) => p.id === id)).filter(Boolean);
  const q = $("#f-search").value.trim().toLowerCase();
  const term = $("#f-term").value, kind = $("#f-kind").value, status = $("#f-status").value, topic = $("#f-topic").value;
  const rel = $("#f-reliable").checked;
  return P.filter((p) => {
    if (term && p.term !== term) return false;
    if (kind && p.kind !== kind) return false;
    if (topic && p.topic !== topic) return false;
    const d = !!store.done[p.id], l = lastOf(p);
    if (status === "done" && !d) return false;
    if (status === "todo" && d) return false;
    if (status === "failed" && !(l && l.pass < l.total && !d)) return false;
    if (status === "tried" && !(l && !d)) return false;
    if (status === "new" && (l || d)) return false;
    if (rel && p.state !== "pass") return false;
    if (q && !(p._hay || (p._hay = (p.name + " " + p.title + " " + p.tags.join(" ") + " " + p.statement).toLowerCase())).includes(q)) return false;
    return true;
  });
}

function renderList() {
  const items = visible();
  const groups = [];
  for (const p of items) {
    const g = label(p);
    let G = groups[groups.length - 1];
    if (!G || G.name !== g) { G = { name: g, items: [] }; groups.push(G); }
    G.items.push(p);
  }
  const searching = $("#f-search").value.trim() !== "";
  let html = "";
  for (const G of groups) {
    const solved = G.items.filter((p) => store.done[p.id]).length;
    const closed = !searching && !!store.collapsed[G.name];
    const hasCur = G.items.some((p) => p.id === current);
    html += `<div class="group ${closed ? "closed" : ""} ${hasCur ? "has-active" : ""}" ${hasCur && closed ? 'title="Your open problem is in this group"' : ""} data-group="${esc(G.name)}" role="button" tabindex="0" aria-expanded="${!closed}">
      <span class="chev">▾</span><span class="gname">${esc(G.name)}</span><span class="gcount">${solved}/${G.items.length}</span></div>`;
    if (closed) continue;
    for (const p of G.items) {
      const warn = p.state === "fail" || p.state === "partial" ? '<span class="badge warn" title="The reference solution did not pass every test here">check</span>'
        : p.state === "no-tests" ? '<span class="badge" title="No tests available">no tests</span>' : "";
      html += `<div class="item ${store.done[p.id] ? "done" : ""} ${current === p.id ? "active" : ""}" data-id="${p.id}" tabindex="0" role="button">
        <span class="tick"></span>
        <div><div class="t">${esc(probLabel(p))}${p.marks ? ` <span class="muted">(${p.marks})</span>` : ""}</div><div class="s">${esc(p.name)}</div></div>
        <div>${p.kind !== "bash" ? `<span class="badge">${p.kind}</span> ` : ""}${warn}${lastBadge(p)}</div></div>`;
    }
  }
  $("#list").innerHTML = html || '<div class="empty">No problems match these filters.</div>';
  const solved = P.filter((p) => store.done[p.id]).length;
  $("#progress").textContent = `${solved} / ${P.length} solved · showing ${items.length}`;
  $("#bar > i").style.width = (P.length ? (100 * solved) / P.length : 0) + "%";
}

function lastBadge(p) {
  const l = lastOf(p);
  if (!l || store.done[p.id]) return "";
  return `<div class="last ${l.pass < l.total ? "bad" : "good"}" title="Last run: ${l.pass} of ${l.total} tests passed">${l.pass}/${l.total}</div>`;
}

function neighbours(id) {
  const list = visible();
  const i = list.findIndex((p) => p.id === id);
  return { prev: i > 0 ? list[i - 1] : null, next: i >= 0 && i < list.length - 1 ? list[i + 1] : null, pos: i, total: list.length };
}

// ---------------------------------------------------------------- problem view
function starterFor(p) { return store.code[p.id] ?? p.starter ?? ""; }

function openProblem(id) {
  const p = P.find((x) => x.id === id);
  if (!p) return;
  current = id; store.lastOpen = id; save();
  document.title = probLabel(p) + " · " + (p.term || "").toUpperCase() + " · SC OPPE practice";
  try { history.replaceState(null, "", "#" + id); } catch (e) { /* ignore */ }
  const rel = p.state === "pass";
  const notices = [];
  if (p.state === "fail" || p.state === "partial")
    notices.push(`<div class="notice"><b>Tests may be unreliable.</b> The reference solution from the source repo passed ${p.refPass} of ${p.refTotal} tests when I ran it with real GNU tools. The wrapper or expected output in the source notes may be incomplete, so a failing test here does not always mean your answer is wrong. ${p.note ? `<br><span class="muted">${esc(p.note)}</span>` : ""}</div>`);
  if (p.solutionBy === "claude")
    notices.push(`<div class="notice info"><b>Solution by me, not the source.</b> ${esc(p.note || "")}</div>`);
  else if (p.note) notices.push(`<div class="notice info">${esc(p.note)}</div>`);
  if (p.state === "no-tests")
    notices.push('<div class="notice info"><b>No tests in the source.</b> Compare with the sample in the statement and with the reference solution.</div>');
  if (p.testsBy === "claude")
    notices.push('<div class="notice info"><b>Tests written by me.</b> The source repo has no usable tests for this question, so the inputs are mine and the expected outputs come from my reference solution (and the setup code is my reconstruction of the exam harness). Good for practice, but it is not the exam\'s own checker.</div>');
  else if (p.testsBy === "mixed")
    notices.push('<div class="notice info"><b>Some tests were corrected or added by me</b> because the source tests were inconsistent with the statement.</div>');
  else if (p.tests.some((t) => t.derived))
    notices.push('<div class="notice info">These tests were taken from the sample input/output in the statement (the source has no separate test cases).</div>');
  if (p.needsRoot)
    notices.push('<div class="notice info"><b>Writes outside the working directory.</b> The local helper refuses to run this one for safety. Use the in-browser Debian runner, or copy the full program and run it in a throwaway VM or container.</div>');

  const hasWrapper = p.prefix || p.suffix;
  const resultsHtml = `<div class="results"><h3>Tests <span class="muted" id="testcount"></span></h3><div id="summary"></div><div id="tests"></div></div>`;
  const editor = `
    <div class="editor">
      <h3>Your answer</h3>
      <div class="win">
        <div class="win-bar"><i></i><i></i><i></i><span class="fname">${esc(fileName(p))}</span><span class="spacer"></span><span>${esc(p.kind)}</span></div>
        ${p.prefix ? `<pre class="ctxblock">${esc(p.prefix)}</pre>` : ""}
        <div class="ed">
          <div class="gutter" id="gutter" aria-hidden="true"></div>
          <div class="ed-main">
            <pre class="hl" aria-hidden="true"><code id="hl"></code></pre>
            <textarea id="code" class="code-ta" spellcheck="false" autocomplete="off" autocapitalize="off" wrap="off"
              placeholder="${p.kind === "sed" ? "Write your sed script here" : p.kind === "awk" ? "Write your awk script here" : "Write your bash code here"}">${esc(starterFor(p))}</textarea>
          </div>
        </div>
        ${p.suffix ? `<pre class="ctxblock">${esc(p.suffix)}</pre>` : ""}
        <div class="win-foot"><span id="pos">Ln 1, Col 1</span><span>Spaces: 4</span><span class="spacer"></span><span><kbd>Ctrl</kbd>+<kbd>Enter</kbd> run public tests</span></div>
      </div>
      ${hasWrapper ? '<div class="hint">The dimmed "exam" lines are added around your answer, as in the exam.</div>' : ""}
      <div class="btnrow">
        <button id="b-pub" data-needs-runner>Run public tests</button>
        <button id="b-all" class="ghost" data-needs-runner>Run all tests</button>
        <button id="b-copy" class="ghost" title="Copy the complete program to run in your own terminal">Copy full program</button>
        <button id="b-done" class="ghost">${store.done[p.id] ? "Mark as not solved" : "Mark as solved"}</button>
        <span id="runchip" class="runchip" aria-live="polite"></span>
        <span class="spacer"></span>
        <button id="b-reset" class="ghost">Reset</button>
        <button id="b-sol" class="ghost">Show reference solution</button>
      </div>
      <div id="solbox"></div>
    </div>
    <div class="own">
      <h3>Try your own input</h3>
      <div class="hint">Type any input (it is sent as standard input). The site runs your answer and the reference solution on it and shows where they differ. Useful when a problem has no tests or you want to try an edge case.${p.state === "fail" || p.state === "partial" ? " <b>The reference solution is unreliable for this problem, so a difference does not prove your answer is wrong.</b>" : ""}</div>
      <textarea id="own-in" class="code own-in" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="Standard input for the program (can be empty)"></textarea>
      <div class="btnrow">
        <select id="own-load" title="Fill the box from a test or from the statement"><option value="">Load an input…</option></select>
        <button id="own-run" class="ghost" data-needs-runner>Run mine</button>
        <button id="own-cmp" data-needs-runner>Compare with reference</button>
      </div>
      <div id="own-out"></div>
    </div>`;

  const nb = neighbours(p.id);
  $("#content").innerHTML = `
    <article class="problem split">
      <div class="phead">
        <div>
          <div class="muted">${esc(label(p))}${p.section ? " · " + esc(p.section) : ""}</div>
          <h2>${esc(p.title)} ${p.marks ? `<span class="muted" style="font-size:15px">· ${p.marks} marks</span>` : ""}</h2>
        </div>
        <div class="pnav">
          <button id="b-prev" class="ghost" ${nb.prev ? "" : "disabled"} title="Previous problem in the list">← Prev</button>
          <span class="muted">${nb.pos >= 0 ? nb.pos + 1 + " / " + nb.total : ""}</span>
          <button id="b-next" class="ghost" ${nb.next ? "" : "disabled"} title="Next problem in the list">Next →</button>
        </div>
      </div>
      <div class="meta"><span class="badge" title="Detected from the problem">${esc(TOPICS[p.topic][0])} · ${esc(TOPICS[p.topic][1])}</span>${p.tags.filter((t) => !/^week \d/.test(t)).map((t) => `<span class="badge">${esc(t)}</span>`).join("")}
        <button id="b-notes" class="ghost notelink" style="padding:1px 9px;font-size:12px">Concept notes</button>
        ${rel ? '<span class="badge ok">tests verified</span>' : ""}
        ${store.done[p.id] ? '<span class="badge ok">solved</span>' : ""}</div>
      <div class="cols">
        <section class="col-l">${notices.join("")}<div class="statement">${md(p.statement)}</div>${resultsHtml}</section>
        <section class="col-r">${editor}</section>
      </div>
    </article>`;
  $("#b-notes").onclick = () => openNotes(p.topic);
  if (examActive()) { const sb = $("#b-sol"); if (sb) sb.remove(); }
  $("#b-prev").onclick = () => nb.prev && openProblem(nb.prev.id);
  $("#b-next").onclick = () => nb.next && openProblem(nb.next.id);
  document.body.classList.remove("nav-open");

  renderTests(p, null);
  let wantScroll = false;
  for (const id of ["#b-pub", "#b-all"]) $(id).addEventListener("click", () => { wantScroll = true; });
  const toResults = () => { const r = $(".results"); if (r) r.scrollIntoView({ behavior: "smooth", block: "start" }); };
  $("#runchip").onclick = toResults;
  new MutationObserver(() => { const s = $("#summary .summaryline"), c = $("#runchip"); if (s && wantScroll && /pass|fail|\d/i.test(s.textContent) && !/…|running/i.test(s.textContent)) { wantScroll = false; const r = $(".results"), b = $(".btnrow"); if (r && b && r.getBoundingClientRect().top > innerHeight * 0.55) toResults(); } if (c) { c.textContent = s ? s.textContent.replace(/….*$/, "…") : ""; c.className = "runchip " + (s && s.classList.contains("ok") ? "ok" : s && s.classList.contains("bad") ? "bad" : ""); } }).observe($("#summary"), { childList: true, subtree: true, characterData: true });
  const ta = $("#code");
  const refresh = setupEditor(ta, p);
  ta.addEventListener("input", () => { store.code[p.id] = ta.value; save(); });
  ta.addEventListener("keydown", (e) => {
    if (e.key === "Tab" && !e.shiftKey) {
      e.preventDefault();
      const s = ta.selectionStart;
      ta.setRangeText("    ", s, ta.selectionEnd, "end");
      ta.dispatchEvent(new Event("input"));
    } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      runTests(p, "public");
    }
  });
  $("#b-pub").onclick = () => runTests(p, "public");
  $("#b-all").onclick = () => runTests(p, "all");
  $("#b-copy").onclick = async () => {
    const prog = p.pre + ta.value + p.post;
    try { await navigator.clipboard.writeText(prog); flash("#b-copy", "Copied"); } catch (e) { flash("#b-copy", "Copy failed"); }
  };
  $("#b-done").onclick = () => { store.done[p.id] = !store.done[p.id]; save(); renderList(); openProblem(p.id); };
  $("#b-reset").onclick = () => {
    if (!confirm("Discard your code for this problem?")) return;
    delete store.code[p.id]; save(); openProblem(p.id);
  };
  if ($("#b-sol")) $("#b-sol").onclick = () => {
    const box = $("#solbox");
    if (box.innerHTML) { box.innerHTML = ""; $("#b-sol").textContent = "Show reference solution"; return; }
    box.innerHTML = `<div class="solution"><div class="muted">${p.solutionBy === "claude" ? "Reference solution written by me (the source repo has none)" : "Reference solution from the source repo"}${p.state === "pass" ? "" : " (it did not pass every test here, so treat it as a hint)"}:</div><pre><code>${esc(p.solution)}</code></pre></div>`;
    $("#b-sol").textContent = "Hide reference solution";
  };
  setupOwn(p);
  setRunnerBar(runnerState, $("#runner-text").dataset.full || $("#runner-text").textContent);
  renderList();
  const act = $("#list .item.active"); if (act && act.scrollIntoView) act.scrollIntoView({ block: "nearest" });
}

const FILES = { bash: "script.sh", sed: "script.sed", awk: "script.awk" };
function fileName(p) {
  const m = /saved as ([\w.-]+)/.exec(p.prefix || "");
  return m ? m[1] : FILES[p.kind] || "script.sh";
}

// line numbers + syntax highlighting overlay behind the transparent textarea
const LH = 21, PAD = 10;
function setupEditor(ta, p) {
  const hl = $("#hl"), gut = $("#gutter"), pos = $("#pos");
  const paint = () => {
    const v = ta.value;
    hl.innerHTML = highlight(v, p.kind) + (v.endsWith("\n") ? " " : "");
    const n = v.split("\n").length;
    const rows = Math.max(n, Math.ceil((ta.clientHeight || 400) / LH) + 1);
    const cur = v.slice(0, ta.selectionStart).split("\n").length;
    let g = "";
    for (let i = 1; i <= rows; i++) g += `<div${i === cur ? ' class="cur"' : ""}>${i}</div>`;
    gut.innerHTML = g;
    status();
  };
  const sync = () => {
    hl.style.transform = `translate(${-ta.scrollLeft}px, ${-ta.scrollTop}px)`;
    gut.scrollTop = ta.scrollTop;
  };
  const status = () => {
    const s = ta.value.slice(0, ta.selectionStart).split("\n");
    pos.textContent = `Ln ${s.length}, Col ${s[s.length - 1].length + 1}`;
    gut.querySelectorAll(".cur").forEach((x) => x.classList.remove("cur"));
    const el = gut.children[s.length - 1]; if (el) el.classList.add("cur");
  };
  ta.addEventListener("input", paint);
  ta.addEventListener("scroll", sync);
  ["keyup", "click", "focus"].forEach((ev) => ta.addEventListener(ev, status));
  if (window.ResizeObserver) new ResizeObserver(() => paint()).observe(ta);
  paint(); sync();
  return paint;
}

function flash(sel, text) {
  const b = $(sel); const old = b.textContent; b.textContent = text; setTimeout(() => { b.textContent = old; }, 1200);
}

// ---------------------------------------------------------------- tests
function renderTests(p, results) {
  $("#testcount").textContent = p.tests.length ? `(${p.tests.filter((t) => t.vis === "public").length} public, ${p.tests.filter((t) => t.vis !== "public").length} private)` : "";
  if (!p.tests.length) { $("#tests").innerHTML = '<p class="muted">This problem has no test cases in the source.</p>'; return; }
  $("#tests").innerHTML = p.tests.map((t, i) => {
    const r = results && results[i];
    const cls = !r ? "pend" : r.status === "fail" ? "fail" : "pass";
    const st = !r ? "not run" : r.status === "exact" ? "passed" : r.status === "ws" ? "passed (whitespace differs)" : r.status === "skip" ? "skipped" : "failed";
    const open = r && r.status === "fail" ? "open" : "";
    return `<details class="test ${cls}" ${open}>
      <summary><span class="st">${st}</span><span>Test ${i + 1}</span><span class="badge">${t.vis}</span></summary>
      <div class="body">
        <div><h4>Input</h4><pre><code>${esc(t.input)}</code></pre></div>
        <div><h4>Expected output</h4><pre><code>${esc(t.output)}</code></pre></div>
        ${r && r.status !== "skip" ? `<div><h4>Your output${r.timeout ? " (timed out)" : ""}</h4><pre><code>${esc(r.stdout)}</code></pre></div>` : ""}
        ${r && r.stderr ? `<div><h4>stderr</h4><pre><code>${esc(r.stderr)}</code></pre></div>` : ""}
      </div></details>`;
  }).join("");
}

// ---------------------------------------------------------------- try your own input
function sampleInputs(p) {
  // "Sample Input" / "Input" headings followed by a fenced block in the statement
  const out = [];
  const rx = /(?:^|\n)[#*\s]*(?:sample\s+)?input[^\n]*\n+(?:[^`\n][^\n]*\n+)?```[A-Za-z]*\n([\s\S]*?)```/gi;
  let m;
  while ((m = rx.exec(p.statement || ""))) { if (m[1].trim() && !out.includes(m[1])) out.push(m[1]); }
  return out;
}

function lineDiff(aText, bText) {
  // returns [aFlags, bFlags]: true where the line is not part of the common subsequence
  const a = aText.replace(/\n$/, "").split("\n"), b = bText.replace(/\n$/, "").split("\n");
  const key = (s) => s.replace(/\s+$/, "");
  if (a.length * b.length > 250000) { // too big for the DP: compare by position
    const n = Math.max(a.length, b.length);
    const fa = [], fb = [];
    for (let i = 0; i < n; i++) { const d = i >= a.length || i >= b.length || key(a[i]) !== key(b[i]); if (i < a.length) fa.push(d); if (i < b.length) fb.push(d); }
    return [a, b, fa, fb];
  }
  const dp = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--)
    dp[i][j] = key(a[i]) === key(b[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const fa = a.map(() => true), fb = b.map(() => true);
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (key(a[i]) === key(b[j])) { fa[i] = false; fb[j] = false; i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++;
  }
  return [a, b, fa, fb];
}

function diffPane(lines, flags, cls) {
  return lines.map((l, i) => `<div class="dl ${flags[i] ? cls : ""}">${esc(l) || "&nbsp;"}</div>`).join("");
}

function setupOwn(p) {
  const box = $("#own-in");
  box.value = store.inputs[p.id] ?? "";
  box.addEventListener("input", () => { store.inputs[p.id] = box.value; save(); });
  const sel = $("#own-load");
  const opts = [];
  p.tests.forEach((t, i) => opts.push({ label: `Test ${i + 1} (${t.vis})`, text: t.input }));
  sampleInputs(p).forEach((s, i) => opts.push({ label: `Sample ${i + 1} from the statement`, text: s }));
  sel.innerHTML = '<option value="">Load an input…</option>' + opts.map((o, i) => `<option value="${i}">${esc(o.label)}</option>`).join("");
  sel.onchange = () => {
    if (sel.value === "") return;
    box.value = opts[+sel.value].text; box.dispatchEvent(new Event("input")); sel.value = "";
  };
  $("#own-run").onclick = () => runOwn(p, false);
  $("#own-cmp").onclick = () => runOwn(p, true);
}

async function runOwn(p, both) {
  if (running) return;
  if (!runner || runnerState !== "ok") { alert("Connect a runner first (Runner settings, top right)."); return; }
  if (p.needsRoot && runner instanceof LocalRunner) {
    alert("This problem writes to the filesystem root, so the local helper will not run it on your real machine. Use the in-browser Debian runner for it.");
    return;
  }
  const code = $("#code").value;
  const out = $("#own-out");
  if (!code.trim() && !both) { out.innerHTML = '<div class="notice">Write your answer first.</div>'; return; }
  if (!code.trim() && both) { out.innerHTML = '<div class="notice">Write your answer first; then compare it with the reference.</div>'; return; }
  let stdin = $("#own-in").value;
  if (stdin !== "" && !stdin.endsWith("\n")) stdin += "\n";
  if (refreshVmIfNeeded(both ? 2 : 1, both ? "cmp" : "own")) return;
  running = true;
  document.querySelectorAll("[data-needs-runner]").forEach((b) => { b.disabled = true; });
  const exec = async (program) => {
    try { return await runner.run(program, stdin); }
    catch (e) { vmStuck(e); return { stdout: "", stderr: String(e.message || e), code: -1, timeout: false }; }
  };
  try {
    out.innerHTML = '<div class="summaryline">Running your program…</div>';
    const mine = await exec(p.pre + code + p.post);
    let ref = null;
    if (both) {
      out.innerHTML = '<div class="summaryline">Running the reference solution…</div>';
      ref = await exec(p.pre + p.solution + p.post);
    }
    const info = (r) => `${r.timeout ? "timed out" : "exit code " + r.code}`;
    const errBox = (r, who) => (r.stderr ? `<div><h4>${who} stderr</h4><pre><code>${esc(r.stderr)}</code></pre></div>` : "");
    if (!both) {
      out.innerHTML = `<div class="own-res"><div><h4>Your output <span class="muted">(${info(mine)})</span></h4><pre><code>${esc(mine.stdout)}</code></pre></div>${errBox(mine, "Your")}</div>`;
    } else {
      const st = compare(mine.stdout, ref.stdout);
      const verdict = st === "exact" ? '<div class="summaryline ok">Same output as the reference ✓</div>'
        : st === "ws" ? '<div class="summaryline ok">Same output apart from whitespace</div>'
        : '<div class="summaryline bad">Different output</div>';
      const [la, lb, fa, fb] = lineDiff(mine.stdout, ref.stdout);
      const refNote = ref.timeout || ref.stderr ? `<div class="notice info">The reference solution ${ref.timeout ? "timed out" : "wrote to stderr (shown below)"}; its output may not be what the exam expects for this input.</div>` : "";
      out.innerHTML = `${verdict}${refNote}
        <div class="own-res">
          <div><h4>Your output <span class="muted">(${info(mine)})</span></h4><div class="diffbox">${diffPane(la, fa, "dl-del")}</div></div>
          <div><h4>Reference output <span class="muted">(${info(ref)})</span></h4><div class="diffbox">${diffPane(lb, fb, "dl-add")}</div></div>
          ${errBox(mine, "Your")}${errBox(ref, "Reference")}
        </div>
        <div class="muted" style="font-size:12.5px">Highlighted lines are the ones that appear in only one of the outputs. Trailing spaces are ignored.</div>`;
    }
  } finally {
    running = false;
    document.querySelectorAll("[data-needs-runner]").forEach((b) => { b.disabled = runnerState !== "ok"; });
  }
}

let running = false;
async function runTests(p, which) {
  if (running) return;
  if (!runner || runnerState !== "ok") { alert("Connect a runner first (Runner settings, top right)."); return; }
  if (p.needsRoot && runner instanceof LocalRunner) {
    alert("This problem writes to the filesystem root (for example /potato_recipes), so the local helper will not run it on your real machine. Use the in-browser Debian runner for it, or copy the full program and run it inside a throwaway VM or container.");
    return;
  }
  const code = $("#code").value;
  const program = p.pre + code + p.post;
  const idxs = p.tests.map((t, i) => i).filter((i) => which === "all" || p.tests[i].vis === "public");
  if (!idxs.length) { $("#summary").innerHTML = '<div class="summaryline">No tests to run for this selection.</div>'; return; }
  if (refreshVmIfNeeded(idxs.length, which === "all" ? "all" : "pub")) return;
  running = true;
  document.querySelectorAll("[data-needs-runner]").forEach((b) => { b.disabled = true; });
  const results = p.tests.map(() => null);
  let pass = 0;
  try {
    // the local helper and the hosted runner can run several programs at once; the in-browser VM runs one at a time
    const conc = runner instanceof LocalRunner ? 4 : 1;
    const queue = [...idxs];
    let done = 0, frame = 0;
    const paint = () => { frame = 0; renderTests(p, results); };
    const worker = async () => {
      while (queue.length) {
        const i = queue.shift();
        $("#summary").innerHTML = `<div class="summaryline">Running tests… ${done} / ${idxs.length} done</div>`;
        const t = p.tests[i];
        const stdin = t.input === "" || t.input.endsWith("\n") ? t.input : t.input + "\n";
        let r;
        try {
          r = await runner.run(program, stdin);
        } catch (e) {
          vmStuck(e);
          r = { stdout: "", stderr: String(e.message || e), code: -1, timeout: false };
        }
        const status = compare(r.stdout, t.output);
        results[i] = { ...r, status };
        if (status !== "fail") pass++;
        done++;
        if (!frame) frame = requestAnimationFrame(paint);
      }
    };
    await Promise.all(Array.from({ length: Math.min(conc, idxs.length) }, worker));
    if (frame) cancelAnimationFrame(frame);
    renderTests(p, results);
  } finally {
    running = false;
    document.querySelectorAll("[data-needs-runner]").forEach((b) => { b.disabled = runnerState !== "ok"; });
  }
  const ok = pass === idxs.length;
  $("#summary").innerHTML = `<div class="summaryline ${ok ? "ok" : "bad"}">${pass} / ${idxs.length} passed${ok ? " ✓" : ""}</div>`;
  store.last[p.id] = { pass, total: idxs.length, which, ts: Date.now() };
  if (ok && which === "all" && p.state === "pass") { store.done[p.id] = true; }
  if (ok && which === "all" && examActive()) { store.exam.passed[p.id] = true; updateExamBar(); }
  save();
  renderList();
  if (ok && which === "all" && p.state === "pass") $("#b-done").textContent = "Mark as not solved";
}

// ---------------------------------------------------------------- runner dialog
function openRunnerDialog() {
  const c = store.runner;
  document.querySelectorAll('input[name=rtype]').forEach((r) => { r.checked = r.value === c.type; });
  $("#in-url").value = c.url; $("#in-token").value = c.token; $("#in-cx").value = c.cx; $("#in-disk").value = c.disk;
  $("#dlg-runner").showModal();
}
$("#btn-runner").onclick = openRunnerDialog;
$("#dlg-runner").addEventListener("close", () => {
  if ($("#dlg-runner").returnValue !== "ok") return;
  const type = (document.querySelector("input[name=rtype]:checked") || {}).value || "none";
  store.runner = { type, url: $("#in-url").value.trim(), token: $("#in-token").value.trim(), cx: $("#in-cx").value.trim() || WEBVM_DEFAULTS.cx, disk: $("#in-disk").value.trim() || WEBVM_DEFAULTS.disk };
  save();
  connectRunner();
});

// ---------------------------------------------------------------- export / import
$("#btn-export").onclick = () => {
  const blob = new Blob([JSON.stringify({ app: "oppe-practice", version: 1, exportedAt: new Date().toISOString(), done: store.done, code: store.code, last: store.last, inputs: store.inputs, examHistory: store.examHistory }, null, 1)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "oppe-progress.json"; a.click();
  try { localStorage.setItem("oppe-lastbackup", String(Date.now())); } catch (e) { /* ignore */ }
  if ($("#backup-card")) renderHome(true);
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$("#btn-import").onclick = () => $("#file-import").click();
$("#file-import").onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (d.app !== "oppe-practice") throw new Error("Not an OPPE practice export");
    Object.assign(store.done, d.done || {}); Object.assign(store.code, d.code || {}); Object.assign(store.last, d.last || {}); Object.assign(store.inputs, d.inputs || {});
    save(); renderList(); if (current) openProblem(current);
    alert("Progress imported.");
  } catch (err) { alert("Import failed: " + err.message); }
  e.target.value = "";
};

// ---------------------------------------------------------------- wiring
function toggleGroup(g) { store.collapsed[g.dataset.group] = !g.classList.contains("closed"); save(); renderList(); }
$("#list").addEventListener("click", (e) => {
  const g = e.target.closest(".group"); if (g) return toggleGroup(g);
  const it = e.target.closest(".item"); if (it) openProblem(it.dataset.id);
});
$("#list").addEventListener("keydown", (e) => {
  if (e.key !== "Enter" && e.key !== " ") return;
  const g = e.target.closest(".group"); if (g) { e.preventDefault(); return toggleGroup(g); }
  const it = e.target.closest(".item"); if (it) { e.preventDefault(); openProblem(it.dataset.id); }
});
const wide = () => matchMedia("(min-width: 801px)").matches;
function setSide(off) { document.documentElement.classList.toggle("side-off", off); try { localStorage.setItem("oppe-side-off", off ? "1" : "0"); } catch (e) {} }
$("#btn-menu").onclick = () => (wide() ? setSide(!document.documentElement.classList.contains("side-off")) : document.body.classList.toggle("nav-open"));
$("#btn-collapse").onclick = () => (wide() ? setSide(true) : document.body.classList.remove("nav-open"));
document.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "b" && !e.shiftKey) { e.preventDefault(); $("#btn-menu").click(); } });
(() => {
  const rz = $("#resizer"), root = document.documentElement;
  const set = (w) => { w = Math.max(250, Math.min(560, Math.round(w))); root.style.setProperty("--side", w + "px"); return w; };
  rz.addEventListener("pointerdown", (e) => {
    e.preventDefault(); rz.setPointerCapture(e.pointerId); document.body.classList.add("resizing");
    const mv = (ev) => set(ev.clientX);
    const up = (ev) => { rz.removeEventListener("pointermove", mv); rz.removeEventListener("pointerup", up); document.body.classList.remove("resizing"); try { localStorage.setItem("oppe-side", String(set(ev.clientX))); } catch (e2) {} };
    rz.addEventListener("pointermove", mv); rz.addEventListener("pointerup", up);
  });
  rz.addEventListener("dblclick", () => { root.style.removeProperty("--side"); try { localStorage.removeItem("oppe-side"); } catch (e) {} });
  rz.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { const cur = $("#sidebar").getBoundingClientRect().width; const w = set(cur + (e.key === "ArrowRight" ? 20 : -20)); try { localStorage.setItem("oppe-side", String(w)); } catch (e2) {} } });
})();
$("#scrim").onclick = () => document.body.classList.remove("nav-open");
document.addEventListener("keydown", (e) => {
  if (e.target.closest("input, textarea, select, dialog") || e.ctrlKey || e.metaKey || e.altKey || !current) return;
  if (e.key === "j" || e.key === "k") { const n = neighbours(current); const t = e.key === "j" ? n.next : n.prev; if (t) openProblem(t.id); }
});
let searchTimer = 0;
$("#f-search").addEventListener("input", () => { clearTimeout(searchTimer); searchTimer = setTimeout(renderList, 120); });
["#f-term", "#f-kind", "#f-topic", "#f-status", "#f-reliable"].forEach((s) => $(s).addEventListener("input", renderList));

// ---------------------------------------------------------------- home
function backupCard(solved) {
  let t = 0; try { t = +localStorage.getItem("oppe-lastbackup") || 0; } catch (e) { /* ignore */ }
  const when = t ? new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "never";
  const stale = !t ? solved > 0 : Date.now() - t > 14 * 864e5;
  return `<div id="backup-card" class="backup${stale ? " stale" : ""}">
    <div><b>Back up your progress</b><span class="muted small">Your progress and code live only in this browser. Clearing site data or switching browser or device erases them. Last backup: ${when}.</span></div>
    <div class="brow"><button class="ghost" id="h-export">Export backup</button><button class="ghost" id="h-import">Import backup</button></div>
  </div>`;
}
function renderHome(auto) {
  if (!auto) {
    current = null; renderList();
    document.title = "System Commands OPPE practice";
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* ignore */ }
  }
  const total = P.length, solved = P.filter((p) => store.done[p.id]).length;
  const retry = P.filter((p) => { const l = lastOf(p); return l && l.pass < l.total && !store.done[p.id]; });
  const last = P.find((p) => p.id === store.lastOpen);
  const ex = (store.examHistory || []).slice(-1)[0];
  const rows = Object.keys(TOPICS).map((k) => {
    const items = P.filter((p) => p.topic === k), s = items.filter((p) => store.done[p.id]).length;
    return `<button class="trow ghost" data-topic="${k}"><span class="tname"><b>${esc(TOPICS[k][0])}</b> <span class="muted">${esc(TOPICS[k][1])}</span></span><span class="tbar"><i style="width:${items.length ? (100 * s) / items.length : 0}%"></i></span><span class="tcount">${s}/${items.length}</span></button>`;
  }).join("");
  const needRunner = runnerState !== "ok";
  $("#content").innerHTML = `<div id="welcome">
    <h2>System Commands · OPPE practice</h2>
    <p class="lead">${total} problems from past OPPE papers and the course VM. Write your answer, run it in a real shell, and check it against the tests.</p>
    <div class="stats">
      <div class="stat"><b>${solved}<small> / ${total}</small></b><span>solved</span></div>
      <div class="stat"><b>${retry.length}</b><span>to retry</span></div>
      <div class="stat"><b>${ex ? `${ex.passed}<small> / ${ex.total}</small>` : "–"}</b><span>${ex ? "last exam" : "no exam yet"}</span></div>
    </div>
    <div class="cta">
      ${last ? `<button id="h-continue">Continue · ${esc(probLabel(last))}</button>` : `<button id="h-first">Start with the first problem</button>`}
      <button id="h-random" class="ghost">Random unsolved</button>
      <button id="h-exam" class="ghost">Exam mode</button>
      <button id="h-notes" class="ghost">Notes</button>
    </div>
    <h3>By topic</h3>
    <div class="topics">${rows}</div>
    ${needRunner ? `<div class="setup"><h3>Pick a runner to run your code</h3>
      <div class="rcards">
        <button class="rcard ghost" id="h-webvm"><b>In your browser</b><span>No install. A Debian shell runs in this tab; first load takes a minute.</span></button>
        <button class="rcard ghost" id="h-local"><b>On your computer</b><span>Fastest and exact GNU tools. Run <code>python3 oppe_helper.py</code> (Linux, macOS or WSL).</span></button>
      </div></div>` : ""}
    ${backupCard(solved)}
    <p class="muted small"><a href="#" id="h-about">About and credits</a></p>
  </div>`;
  const on = (id, f) => { const e = $(id); if (e) e.onclick = f; };
  on("#h-continue", () => openProblem(last.id));
  on("#h-first", () => openProblem(visible()[0].id));
  on("#h-random", () => $("#btn-random").click());
  on("#h-exam", () => $("#btn-exam").click());
  on("#h-notes", () => $("#btn-notes").click());
  on("#h-export", () => $("#btn-export").click());
  on("#h-import", () => $("#btn-import").click());
  on("#h-about", (e) => { e.preventDefault(); $("#dlg-about").showModal(); });
  on("#h-local", () => openRunnerDialog());
  on("#h-webvm", () => { store.runner.type = "webvm"; save(); connectRunner(); });
  document.querySelectorAll("[data-topic]").forEach((b) => { b.onclick = () => { $("#f-topic").value = b.dataset.topic; $("#f-status").value = "todo"; renderList(); const f = visible()[0]; if (f) openProblem(f.id); document.body.classList.add("nav-open"); }; });
  document.body.classList.remove("nav-open");
}
$("#btn-home").onclick = () => renderHome();
$("#btn-guide").onclick = () => openGuide();
for (const id of ["#btn-about", "#btn-about2"]) $(id).onclick = () => $("#dlg-about").showModal();

// ---------------------------------------------------------------- notes
function openNotes(id) {
  const N = window.NOTES || [];
  if (!N.length) { $("#content").innerHTML = '<div class="notes"><p class="muted">Notes file not loaded.</p></div>'; return; }
  const n = N.find((x) => x.id === id) || N[0];
  current = null; renderList();
  try { history.replaceState(null, "", "#notes-" + n.id); } catch (e) { /* ignore */ }
  $("#content").innerHTML = `<div class="notes"><h2>Notes</h2>
    <div class="muted">Short reminders per topic, grouped like the course weeks. Not a replacement for the lectures.</div>
    <div class="tabs">${N.map((x) => `<button class="ghost ${x.id === n.id ? "on" : ""}" data-note="${x.id}">${esc(x.short || x.title.split(":")[0])}</button>`).join("")}</div>
    <h3>${esc(n.title)} <span class="muted" style="font-size:13px">· ${esc(n.weeks)}</span></h3>
    <div class="body">${md(n.md)}</div></div>`;
  document.querySelectorAll("[data-note]").forEach((b) => { b.onclick = () => openNotes(b.dataset.note); });
  document.body.classList.remove("nav-open");
}

// ---------------------------------------------------------------- exam mode
function examActive() { return !!(store.exam && !store.exam.finished); }
const fmt = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); };
function updateExamBar() {
  const bar = $("#exambar");
  if (!examActive()) { bar.hidden = true; return; }
  const left = store.exam.end - Date.now();
  if (left <= 0) { finishExam(true); return; }
  const solved = Object.keys(store.exam.passed).length;
  bar.hidden = false;
  bar.innerHTML = `<b>EXAM</b><span class="time ${left < 5 * 60000 ? "low" : ""}">${fmt(left)}</span><span>${solved} / ${store.exam.ids.length} passed (run <i>all</i> tests to count)</span><span class="spacer"></span><button id="ex-finish" class="ghost">Finish exam</button>`;
  $("#ex-finish").onclick = () => { if (confirm("Finish the exam now?")) finishExam(false); };
}
function startExam(n, minutes, topic, unsolved) {
  const pool = P.filter((p) => p.state === "pass" && p.tests.length && !p.needsRoot && (!topic || p.topic === topic) && (!unsolved || !store.done[p.id]));
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const picked = pool.slice(0, n);
  if (!picked.length) { alert("No problems match those choices. Try another topic or untick 'only unsolved'."); return; }
  store.exam = { ids: picked.map((p) => p.id), start: Date.now(), end: Date.now() + minutes * 60000, passed: {}, finished: false };
  save(); renderList(); updateExamBar(); openProblem(picked[0].id);
}
function finishExam(timeUp) {
  if (!examActive()) return;
  const ex = store.exam;
  const rows = ex.ids.map((id) => { const p = P.find((x) => x.id === id); return `<tr><td>${esc(probLabel(p))} <span class="muted">${esc(label(p))}</span></td><td>${ex.passed[id] ? '<span style="color:var(--ok)">passed all tests</span>' : '<span style="color:var(--bad)">not solved</span>'}</td></tr>`; }).join("");
  const used = Math.min(Date.now(), ex.end) - ex.start;
  $("#exam-result").innerHTML = `<p>${timeUp ? "Time is up. " : ""}You passed <b>${Object.keys(ex.passed).length} of ${ex.ids.length}</b> in ${fmt(used)}.</p><table class="examtable">${rows}</table><p class="muted">The reference solutions are available again.</p>`;
  store.examHistory = [...(store.examHistory || []), { when: ex.start, total: ex.ids.length, passed: Object.keys(ex.passed).length, seconds: Math.round(used / 1000) }].slice(-50);
  store.exam = null; save();
  updateExamBar(); renderList(); if (current) openProblem(current);
  $("#dlg-result").showModal();
}
$("#btn-exam").onclick = () => {
  if (examActive()) { if (confirm("An exam is running. Finish it now?")) finishExam(false); return; }
  $("#dlg-exam").showModal();
};
$("#dlg-exam").addEventListener("close", () => {
  if ($("#dlg-exam").returnValue !== "ok") return;
  startExam(+$("#ex-n").value, +$("#ex-min").value, $("#ex-topic").value, $("#ex-unsolved").checked);
});
setInterval(updateExamBar, 1000);
$("#btn-notes").onclick = () => openNotes((current && P.find((p) => p.id === current) || {}).topic || "basics");
$("#btn-random").onclick = () => {
  const pool = visible().filter((p) => !store.done[p.id] && p.id !== current);
  if (!pool.length) { alert("Nothing left in the current list."); return; }
  openProblem(pool[Math.floor(Math.random() * pool.length)].id);
};

// ---------------------------------------------------------------- theme
const THEME_KEY = "oppe-theme";
function applyTheme(t) {
  const eff = t === "auto" ? (matchMedia("(prefers-color-scheme: light)").matches ? "daylight" : "midnight") : t;
  document.documentElement.dataset.theme = eff;
  const sel = $("#theme"); if (sel) sel.value = t;
}
let themePref = "auto";
try { themePref = localStorage.getItem(THEME_KEY) || "auto"; } catch (e) { /* ignore */ }
applyTheme(themePref);
$("#theme").addEventListener("change", (e) => {
  themePref = e.target.value; applyTheme(themePref);
  try { localStorage.setItem(THEME_KEY, themePref); } catch (err) { /* ignore */ }
});
matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => { if (themePref === "auto") applyTheme("auto"); });

fillTermFilter();
renderList();
setRunnerBar("off", "No runner connected. Open Runner settings to enable running and grading.");
window.addEventListener("hashchange", () => {
  const id = decodeURIComponent((location.hash || "").slice(1));
  if (id && id !== current && P.some((p) => p.id === id)) openProblem(id);
});
updateExamBar();
const first = decodeURIComponent((location.hash || "").slice(1));
if (first.startsWith("notes-")) openNotes(first.slice(6));
if (first.startsWith("topic-") && TOPICS[first.slice(6)]) { $("#f-topic").value = first.slice(6); $("#f-status").value = ""; renderList(); const f0 = visible()[0]; if (f0) openProblem(f0.id); }
if (first && P.some((p) => p.id === first)) openProblem(first);
else if (!first.startsWith("notes-") && !first.startsWith("topic-")) renderHome(true);
if (store.runner.type !== "none") connectRunner();

// how-to popup: once per visit, right after arriving from the front page (not on auto-restarts)
function openGuide() {
  const off = $("#guide-off"); try { off.checked = localStorage.getItem("oppe-guide-off") === "1"; } catch (e) { /* ignore */ }
  $("#dlg-guide").showModal();
}
$("#guide-off").addEventListener("change", (e) => { try { localStorage.setItem("oppe-guide-off", e.target.checked ? "1" : "0"); } catch (err) { /* ignore */ } });
try {
  if (localStorage.getItem("oppe-guide-off") !== "1" && !sessionStorage.getItem("oppe-guide-seen") && !sessionStorage.getItem("oppe-resume")) {
    sessionStorage.setItem("oppe-guide-seen", "1"); setTimeout(openGuide, 400);
  }
} catch (e) { /* ignore */ }

// touch: tap the (i) to open or close its explanation
document.addEventListener("click", e => { const t = e.target.closest(".tip"); document.querySelectorAll(".tip.open").forEach(x => { if (x !== t) x.classList.remove("open"); }); if (t) t.classList.toggle("open"); });
