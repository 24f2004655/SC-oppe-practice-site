/* Themed dropdown lists for every <select>. The native select stays in the page (it keeps the value, the label and focus);
   only its popup list is replaced, on devices with a mouse. Touch devices keep their native picker. */
(() => {
  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  let pop = null, sel = null, rows = [], cur = -1, typed = "", typedAt = 0;

  const close = () => {
    if (!pop) return;
    pop.remove(); pop = null;
    sel.setAttribute("aria-expanded", "false");
    document.removeEventListener("mousedown", onOutside, true);
    window.removeEventListener("resize", close);
    window.removeEventListener("scroll", onScroll, true);
    sel = null; rows = []; cur = -1;
  };
  const onOutside = (e) => { if (pop && !pop.contains(e.target) && e.target !== sel) close(); };
  const onScroll = (e) => { if (pop && !pop.contains(e.target)) close(); };

  const commit = (i) => {
    const s = sel, r = rows[i];
    if (!r || r.opt.disabled) return;
    close();
    if (s.selectedIndex !== r.opt.index) {
      s.selectedIndex = r.opt.index;
      s.dispatchEvent(new Event("input", { bubbles: true }));
      s.dispatchEvent(new Event("change", { bubbles: true }));
    }
    s.focus();
  };

  const setCur = (i, scroll = true) => {
    if (cur >= 0 && rows[cur]) rows[cur].el.classList.remove("is-cur");
    cur = i;
    if (rows[i]) { rows[i].el.classList.add("is-cur"); if (scroll) rows[i].el.scrollIntoView({ block: "nearest" }); }
  };
  const step = (from, dir) => {
    for (let i = from + dir; i >= 0 && i < rows.length; i += dir) if (!rows[i].opt.disabled) return i;
    return from;
  };

  const open = (select) => {
    close();
    sel = select;
    pop = document.createElement("div");
    pop.className = "dd-pop";
    pop.setAttribute("role", "listbox");
    const add = (opt) => {
      const el = document.createElement("div");
      el.className = "dd-opt" + (opt.disabled ? " is-disabled" : "") + (opt.value === "" ? " is-empty" : "");
      el.setAttribute("role", "option");
      el.setAttribute("aria-selected", opt.selected ? "true" : "false");
      if (opt.selected) el.classList.add("is-sel");
      const t = document.createElement("span"); t.textContent = opt.textContent; el.appendChild(t);
      const idx = rows.length;
      el.addEventListener("mousemove", () => { if (cur !== idx) setCur(idx, false); });
      el.addEventListener("mousedown", (e) => { e.preventDefault(); commit(idx); });
      pop.appendChild(el);
      rows.push({ opt, el });
    };
    for (const n of select.children) {
      if (n.tagName === "OPTION") { if (!n.hidden) add(n); }
      else if (n.tagName === "OPTGROUP") {
        const g = document.createElement("div"); g.className = "dd-grp"; g.textContent = n.label; g.setAttribute("role", "presentation"); pop.appendChild(g);
        for (const o of n.children) if (!o.hidden) add(o);
      }
    }
    (select.closest("dialog") || document.body).appendChild(pop);
    const r = select.getBoundingClientRect();
    pop.style.minWidth = Math.max(r.width, 150) + "px";
    pop.style.maxHeight = "min(340px, 60vh)";
    const h = pop.offsetHeight, below = innerHeight - r.bottom - 8, above = r.top - 8;
    const up = h > below && above > below;
    pop.style.maxHeight = Math.min(340, 0.6 * innerHeight, Math.max(120, up ? above - 4 : below - 4)) + "px";
    const left = Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8));
    pop.style.left = left + "px";
    if (up) { pop.style.bottom = innerHeight - r.top + 4 + "px"; pop.classList.add("up"); } else pop.style.top = r.bottom + 4 + "px";
    select.setAttribute("aria-expanded", "true");
    const si = rows.findIndex((x) => x.opt.selected);
    setCur(si >= 0 ? si : step(-1, 1));
    document.addEventListener("mousedown", onOutside, true);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", onScroll, true);
  };

  document.addEventListener("mousedown", (e) => {
    const s = e.target.closest && e.target.closest("select");
    if (!s || s.multiple || s.size > 1 || s.disabled || !fine.matches || e.button !== 0) return;
    e.preventDefault();
    s.focus();
    if (pop && sel === s) close(); else open(s);
  });

  document.addEventListener("keydown", (e) => {
    const s = e.target;
    if (!s || s.tagName !== "SELECT" || s.multiple || s.size > 1 || !fine.matches) return;
    if (!pop) {
      if (e.key === " " || e.key === "Enter" || (e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp"))) { e.preventDefault(); open(s); }
      return;
    }
    if (sel !== s) return;
    const k = e.key;
    if (k === "ArrowDown") { e.preventDefault(); setCur(step(cur, 1)); }
    else if (k === "ArrowUp") { e.preventDefault(); setCur(step(cur, -1)); }
    else if (k === "Home") { e.preventDefault(); setCur(step(-1, 1)); }
    else if (k === "End") { e.preventDefault(); setCur(step(rows.length, -1)); }
    else if (k === "Enter" || k === " ") { e.preventDefault(); commit(cur); }
    else if (k === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    else if (k === "Tab") close();
    else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const now = Date.now(); typed = now - typedAt > 700 ? k.toLowerCase() : typed + k.toLowerCase(); typedAt = now;
      const n = rows.length;
      for (let j = 0; j < n; j++) {
        const i = (cur + (typed.length > 1 ? 0 : 1) + j) % n;
        if (!rows[i].opt.disabled && rows[i].opt.textContent.trim().toLowerCase().startsWith(typed)) { setCur(i); break; }
      }
    }
  }, true);
})();
