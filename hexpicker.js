/* Hexagon theme picker: a zigzag strip of small rounded hexagons, one per theme, name on hover.
   It drives the (hidden on wide screens) <select id="theme">, so saving and applying the theme works as before. */
(function () {
  var P = {"daylight": ["#f6f8fa", "#ffffff", "#1f2933", "#0969da"], "dracula": ["#1e1f29", "#282a36", "#f8f8f2", "#bd93f9"], "nord": ["#2b303b", "#333a47", "#eceff4", "#88c0d0"], "solarized": ["#002b36", "#073642", "#eee8d5", "#2aa198"], "gruvbox": ["#1d2021", "#282828", "#ebdbb2", "#fabd2f"], "terminal": ["#050805", "#0a100a", "#b8f5b8", "#39ff14"], "paper": ["#fbf8f1", "#f4efe3", "#2b2a26", "#b5532a"], "solarlight": ["#fdf6e3", "#f5eed8", "#3c4f56", "#268bd2"], "tokyo": ["#16161e", "#1a1b26", "#c0caf5", "#7aa2f7"], "mocha": ["#181825", "#1e1e2e", "#cdd6f4", "#cba6f7"], "onedark": ["#21252b", "#282c34", "#abb2bf", "#61afef"], "rosepine": ["#191724", "#1f1d2e", "#e0def4", "#ebbcba"], "monokai": ["#1e1f1c", "#272822", "#f8f8f2", "#a6e22e"], "ember": ["#000000", "#0b0b0b", "#ffffff", "#ffb000"], "latte": ["#eff1f5", "#e6e9ef", "#4c4f69", "#8839ef"], "github": ["#ffffff", "#f6f8fa", "#1f2328", "#0969da"], "sakura": ["#fff7f9", "#fdeef2", "#3a2a33", "#d6336c"], "mint": ["#f3faf7", "#e6f4ee", "#17332a", "#12805c"], "midnight": ["#0d1117", "#161b22", "#e6edf3", "#58a6ff"]};
  var mount = document.getElementById("hexmount"), sel = document.getElementById("theme");
  if (!mount || !sel || !window.THEMES) return;
  var R = 9, W = Math.sqrt(3) * R, H = 2 * R, SX = W / 2 + 1.5, DY = H * 0.75 + 1.1, cx = W / 2, cy = H / 2;
  function hexPath(r) {
    var pts = [], d = "", i;
    for (i = 0; i < 6; i++) { var a = Math.PI / 180 * (60 * i - 90); pts.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]); }
    for (i = 0; i < 6; i++) {
      var p = pts[i], pr = pts[(i + 5) % 6], nx = pts[(i + 1) % 6];
      var v1 = [pr[0] - p[0], pr[1] - p[1]], v2 = [nx[0] - p[0], nx[1] - p[1]], l1 = Math.hypot(v1[0], v1[1]), l2 = Math.hypot(v2[0], v2[1]);
      var a1 = [p[0] + v1[0] / l1 * r, p[1] + v1[1] / l1 * r], a2 = [p[0] + v2[0] / l2 * r, p[1] + v2[1] / l2 * r];
      d += (i ? "L" : "M") + a1[0].toFixed(2) + " " + a1[1].toFixed(2) + "Q" + p[0].toFixed(2) + " " + p[1].toFixed(2) + " " + a2[0].toFixed(2) + " " + a2[1].toFixed(2);
    }
    return d + "Z";
  }
  var D = hexPath(3.4), n = window.THEMES.length, strip = document.createElement("div");
  strip.className = "hexstrip"; strip.setAttribute("role", "group"); strip.setAttribute("aria-label", "Theme");
  strip.style.width = Math.ceil((n - 1) * SX + W) + "px"; strip.style.height = Math.ceil(DY + H) + "px";
  window.THEMES.forEach(function (t, i) {
    var id = t[0], lab = t[1];
    var c = id === "auto" ? [P.midnight[0], P.midnight[1], P.daylight[0], P.daylight[3]] : P[id];
    if (!c) return;
    var b = document.createElement("button");
    b.type = "button"; b.className = "hex"; b.dataset.theme = id; b.setAttribute("aria-label", lab + " theme");
    b.style.left = (i * SX) + "px"; b.style.top = ((i % 2) * DY) + "px";
    var cid = "hc" + i + Math.round(Math.random() * 1e6);
    var fill = id === "auto"
      ? '<rect width="' + W + '" height="' + H + '" fill="' + c[0] + '"/><path d="M' + W + ' 0V' + H + 'H0Z" fill="' + c[2] + '"/>'
      : '<rect width="' + W + '" height="' + H + '" fill="' + c[0] + '"/><rect y="' + (H * 0.52) + '" width="' + W + '" height="' + H + '" fill="' + c[1] + '"/><circle cx="' + cx + '" cy="' + (cy + 1) + '" r="3.4" fill="' + c[3] + '"/>';
    b.innerHTML = '<svg width="' + W.toFixed(1) + '" height="' + H + '" viewBox="0 0 ' + W.toFixed(1) + ' ' + H + '" aria-hidden="true"><defs><clipPath id="' + cid + '"><path d="' + D + '"/></clipPath></defs><g clip-path="url(#' + cid + ')">' + fill + '</g><path class="hexline" d="' + D + '" fill="none" stroke-width="1.3" stroke-linejoin="round"/><path class="hexhit" d="' + D + '"/></svg><span class="hextip">' + lab + '</span>';
    b.onclick = function () {
      sel.value = id;
      sel.dispatchEvent(new Event("input", { bubbles: true }));
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    };
    strip.appendChild(b);
  });
  mount.appendChild(strip);
  function mark() { var v = sel.value; strip.querySelectorAll(".hex").forEach(function (x) { var on = x.dataset.theme === v; x.classList.toggle("on", on); x.setAttribute("aria-pressed", on ? "true" : "false"); }); }
  sel.addEventListener("change", mark); mark();
})();
