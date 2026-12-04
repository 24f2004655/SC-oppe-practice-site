import { LocalRunner, WebVMRunner, WEBVM_DEFAULTS } from "./runner.js";

const P = window.PROBLEMS || [];
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------------------------------------------------------------- storage
const KEY = "oppe-practice-v1";
let store = { done: {}, code: {}, last: {}, runner: { type: "none", url: "http://127.0.0.1:8787", token: "", cx: WEBVM_DEFAULTS.cx, disk: WEBVM_DEFAULTS.disk } };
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

function setRunnerBar(state, text) {
  runnerState = state;
  $("#runner-dot").className = "dot " + state;
  $("#runner-text").textContent = text;
  document.querySelectorAll("[data-needs-runner]").forEach((b) => { b.disabled = state !== "ok"; });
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
  } catch (e) {
    runner = null;
    setRunnerBar("err", String(e.message || e));
  }
}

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
const label = (p) => `${p.term.toUpperCase()} ${p.paper.toUpperCase()}${p.set === "set_1" ? "" : " · " + p.set.replace("_", " ")}`;
const probLabel = (p) => (p.section ? p.section + " · " : "") + p.title;
let current = null;

function fillTermFilter() {
  const terms = [...new Set(P.map((p) => p.term))];
  $("#f-term").innerHTML = '<option value="">All terms</option>' + terms.map((t) => `<option value="${t}">${t.toUpperCase()}</option>`).join("");
}

function visible() {
  const q = $("#f-search").value.trim().toLowerCase();
  const term = $("#f-term").value, kind = $("#f-kind").value, status = $("#f-status").value;
  const rel = $("#f-reliable").checked;
  return P.filter((p) => {
    if (term && p.term !== term) return false;
    if (kind && p.kind !== kind) return false;
    if (status === "done" && !store.done[p.id]) return false;
    if (status === "todo" && store.done[p.id]) return false;
    if (rel && p.state !== "pass") return false;
    if (q && !(p.name + " " + p.title + " " + p.tags.join(" ") + " " + p.statement).toLowerCase().includes(q)) return false;
    return true;
  });
}

function renderList() {
  const items = visible();
  let html = "", group = "";
  for (const p of items) {
    const g = label(p);
    if (g !== group) { group = g; html += `<div class="group">${esc(g)}</div>`; }
    const warn = p.state === "fail" || p.state === "partial" ? '<span class="badge warn" title="The reference solution did not pass every test here">check</span>'
      : p.state === "no-tests" ? '<span class="badge" title="No tests available">no tests</span>' : "";
    html += `<div class="item ${store.done[p.id] ? "done" : ""} ${current === p.id ? "active" : ""}" data-id="${p.id}" tabindex="0" role="button">
      <span class="tick"></span>
      <div><div class="t">${esc(probLabel(p))}${p.marks ? ` <span class="muted">(${p.marks})</span>` : ""}</div><div class="s">${esc(p.name)}</div></div>
      <div>${p.kind !== "bash" ? `<span class="badge">${p.kind}</span> ` : ""}${warn}</div></div>`;
  }
  $("#list").innerHTML = html || '<div class="group">No problems match.</div>';
  const solved = P.filter((p) => store.done[p.id]).length;
  $("#progress").textContent = `${solved} / ${P.length} solved · showing ${items.length}`;
}

// ---------------------------------------------------------------- problem view
function starterFor(p) { return store.code[p.id] ?? p.starter ?? ""; }

function openProblem(id) {
  const p = P.find((x) => x.id === id);
  if (!p) return;
  current = id;
  try { history.replaceState(null, "", "#" + id); } catch (e) { /* ignore */ }
  const rel = p.state === "pass";
  const notices = [];
  if (p.state === "fail" || p.state === "partial")
    notices.push(`<div class="notice"><b>Tests may be unreliable.</b> The reference solution from the source repo passed ${p.refPass} of ${p.refTotal} tests when I ran it with real GNU tools. The wrapper or expected output in the source notes may be incomplete, so a failing test here does not always mean your answer is wrong. ${p.note ? `<br><span class="muted">${esc(p.note)}</span>` : ""}</div>`);
  if (p.state === "no-tests")
    notices.push('<div class="notice info"><b>No tests in the source.</b> Compare with the sample in the statement and with the reference solution.</div>');
  if (p.tests.some((t) => t.derived))
    notices.push('<div class="notice info">These tests were taken from the sample input/output in the statement (the source has no separate test cases).</div>');
  if (p.needsRoot)
    notices.push('<div class="notice info"><b>Writes outside the working directory.</b> The local helper refuses to run this one for safety. Use the in-browser Debian runner, or copy the full program and run it in a throwaway VM or container.</div>');

  const hasWrapper = p.prefix || p.suffix;
  const editor = `
    <div class="editor">
      <h3>Your answer</h3>
      ${p.prefix ? `<pre class="ctx"><code>${esc(p.prefix)}</code></pre>` : ""}
      <textarea id="code" class="code ${hasWrapper ? "" : "solo"}" spellcheck="false" autocomplete="off" autocapitalize="off"
        placeholder="${p.kind === "sed" ? "Write your sed script here" : p.kind === "awk" ? "Write your awk script here" : "Write your bash code here"}">${esc(starterFor(p))}</textarea>
      ${p.suffix ? `<pre class="ctx bottom"><code>${esc(p.suffix)}</code></pre>` : ""}
      ${hasWrapper ? '<div class="muted" style="font-size:12.5px">The grey lines above and below are added around your answer, as in the exam.</div>' : ""}
      <div class="btnrow">
        <button id="b-pub" data-needs-runner>Run public tests</button>
        <button id="b-all" class="ghost" data-needs-runner>Run all tests</button>
        <button id="b-copy" class="ghost" title="Copy the complete program to run in your own terminal">Copy full program</button>
        <button id="b-done" class="ghost">${store.done[p.id] ? "Mark as not solved" : "Mark as solved"}</button>
        <span class="spacer"></span>
        <button id="b-reset" class="ghost">Reset</button>
        <button id="b-sol" class="ghost">Show reference solution</button>
      </div>
      <div id="solbox"></div>
    </div>
    <div class="results"><h3>Tests <span class="muted" id="testcount"></span></h3><div id="summary"></div><div id="tests"></div></div>`;

  $("#content").innerHTML = `
    <article class="problem">
      <div class="muted">${esc(label(p))}${p.section ? " · " + esc(p.section) : ""}</div>
      <h2>${esc(p.title)} ${p.marks ? `<span class="muted" style="font-size:15px">· ${p.marks} marks</span>` : ""}</h2>
      <div class="meta">${p.tags.map((t) => `<span class="badge">${esc(t)}</span>`).join("")}
        ${rel ? '<span class="badge" style="color:var(--ok);border-color:var(--ok)">tests verified</span>' : ""}</div>
      ${notices.join("")}
      <div class="statement">${md(p.statement)}</div>
      ${editor}
    </article>`;

  renderTests(p, null);
  const ta = $("#code");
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
  $("#b-sol").onclick = () => {
    const box = $("#solbox");
    if (box.innerHTML) { box.innerHTML = ""; $("#b-sol").textContent = "Show reference solution"; return; }
    box.innerHTML = `<div class="solution"><div class="muted">Reference solution from the source repo${p.state === "pass" ? "" : " (it did not pass every test here, so treat it as a hint)"}:</div><pre><code>${esc(p.solution)}</code></pre></div>`;
    $("#b-sol").textContent = "Hide reference solution";
  };
  setRunnerBar(runnerState, $("#runner-text").textContent);
  renderList();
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
  running = true;
  document.querySelectorAll("[data-needs-runner]").forEach((b) => { b.disabled = true; });
  const results = p.tests.map(() => null);
  let pass = 0;
  try {
    for (const i of idxs) {
      $("#summary").innerHTML = `<div class="summaryline">Running test ${i + 1}…</div>`;
      const t = p.tests[i];
      const stdin = t.input === "" || t.input.endsWith("\n") ? t.input : t.input + "\n";
      let r;
      try {
        r = await runner.run(program, stdin);
      } catch (e) {
        r = { stdout: "", stderr: String(e.message || e), code: -1, timeout: false };
      }
      const status = compare(r.stdout, t.output);
      results[i] = { ...r, status };
      if (status !== "fail") pass++;
      renderTests(p, results);
    }
  } finally {
    running = false;
    document.querySelectorAll("[data-needs-runner]").forEach((b) => { b.disabled = runnerState !== "ok"; });
  }
  const ok = pass === idxs.length;
  $("#summary").innerHTML = `<div class="summaryline ${ok ? "ok" : "bad"}">${pass} / ${idxs.length} passed${ok ? " ✓" : ""}</div>`;
  store.last[p.id] = { pass, total: idxs.length, which, ts: Date.now() };
  if (ok && which === "all" && p.state === "pass") { store.done[p.id] = true; }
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
  const blob = new Blob([JSON.stringify({ app: "oppe-practice", version: 1, exportedAt: new Date().toISOString(), done: store.done, code: store.code, last: store.last }, null, 1)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "oppe-progress.json"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$("#btn-import").onclick = () => $("#file-import").click();
$("#file-import").onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (d.app !== "oppe-practice") throw new Error("Not an OPPE practice export");
    Object.assign(store.done, d.done || {}); Object.assign(store.code, d.code || {}); Object.assign(store.last, d.last || {});
    save(); renderList(); if (current) openProblem(current);
    alert("Progress imported.");
  } catch (err) { alert("Import failed: " + err.message); }
  e.target.value = "";
};

// ---------------------------------------------------------------- wiring
$("#list").addEventListener("click", (e) => { const it = e.target.closest(".item"); if (it) openProblem(it.dataset.id); });
$("#list").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { const it = e.target.closest(".item"); if (it) { e.preventDefault(); openProblem(it.dataset.id); } } });
["#f-search", "#f-term", "#f-kind", "#f-status", "#f-reliable"].forEach((s) => $(s).addEventListener("input", renderList));

fillTermFilter();
renderList();
setRunnerBar("off", "No runner connected. Open Runner settings to enable running and grading.");
window.addEventListener("hashchange", () => {
  const id = decodeURIComponent((location.hash || "").slice(1));
  if (id && id !== current && P.some((p) => p.id === id)) openProblem(id);
});
const first = decodeURIComponent((location.hash || "").slice(1));
if (first && P.some((p) => p.id === first)) openProblem(first);
if (store.runner.type !== "none") connectRunner();
