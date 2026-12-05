// Shared theme list: fills every <select id="theme"> and handles choosing a theme (front page and app).
(function () {
  var THEMES = [['auto', 'Auto', null], ['midnight', 'Midnight', 1], ['daylight', 'Daylight', 0], ['dracula', 'Dracula', 1], ['nord', 'Nord', 1], ['solarized', 'Solarized dark', 1], ['gruvbox', 'Gruvbox', 1], ['terminal', 'Terminal green', 1], ['paper', 'Paper', 0], ['solarlight', 'Solarized light', 0], ['tokyo', 'Tokyo Night', 1], ['mocha', 'Catppuccin Mocha', 1], ['onedark', 'One Dark', 1], ['rosepine', 'Rosé Pine', 1], ['monokai', 'Monokai', 1], ['ember', 'Ember (high contrast)', 1], ['latte', 'Catppuccin Latte', 0], ['github', 'GitHub light', 0], ['sakura', 'Sakura', 0], ['mint', 'Mint', 0]];
  window.THEMES = THEMES;
  // fade colours for a moment whenever the theme changes
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    var fadeT;
    new MutationObserver(function () { var r = document.documentElement; r.classList.add("theme-fade"); clearTimeout(fadeT); fadeT = setTimeout(function () { r.classList.remove("theme-fade"); }, 380); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  }
  var KEY = "oppe-theme";
  function effective(t) { return t === "auto" ? (matchMedia("(prefers-color-scheme: light)").matches ? "daylight" : "midnight") : t; }
  function apply(t) { document.documentElement.dataset.theme = effective(t); }
  var sels = document.querySelectorAll("select#theme");
  var cur = "auto"; try { cur = localStorage.getItem(KEY) || "auto"; } catch (e) {}
  if (!THEMES.some(function (x) { return x[0] === cur; })) cur = "auto";
  sels.forEach(function (s) {
    var dark = THEMES.filter(function (x) { return x[2] === 1; }), light = THEMES.filter(function (x) { return x[2] === 0; });
    var o = function (x) { return '<option value="' + x[0] + '">' + x[1] + "</option>"; };
    s.innerHTML = o(THEMES[0]) + '<optgroup label="Dark">' + dark.map(o).join("") + '</optgroup><optgroup label="Light">' + light.map(o).join("") + "</optgroup>";
    s.value = cur;
  });
  window.__themeSelectReady = true;
})();
