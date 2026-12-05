// Tiny syntax highlighter for bash / sed / awk. Output is HTML-escaped; it never changes the characters,
// so it can sit behind a transparent <textarea> and line up exactly.
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const BASH_KW = "if then else elif fi for while until do done case esac in function select return exit local export readonly break continue declare unset shift set trap source eval exec";
const AWK_KW = "BEGIN END if else for while do function return next nextfile getline print printf in delete exit length substr index split sub gsub match sprintf tolower toupper asort asorti systime strftime";
const CMDS = "echo printf read cat grep egrep fgrep sed awk gawk sort uniq cut tr wc head tail find xargs ls cp mv rm mkdir rmdir touch ln chmod chown date tee test cd pwd basename dirname paste file tar gzip gunzip zip unzip diff comm join expr bc seq rev tac nl column ps kill sleep which type uname whoami id cal tree stat du df mktemp readlink realpath";

const set = (s) => new Set(s.split(" "));
const KW = { bash: set(BASH_KW), awk: set(AWK_KW), sed: new Set() };
const CM = set(CMDS);

// order matters: first alternative that matches at a position wins
const RULES = {
  bash: [
    ["cmt", /(?<![\w$\\{#])#[^\n]*/y],
    ["str", /"(?:\\[\s\S]|[^"\\])*"?|'[^']*'?|`[^`]*`?/y],
    ["var", /\$(?:\{[^}\n]*\}?|[A-Za-z_]\w*|[0-9@#?*!$-])/y],
    ["num", /\b\d+(?:\.\d+)?\b/y],
    ["op", /\|\|?|&&?|;;?|<<-?|>>?|<|\[\[|\]\]|\$\(\(?|\(|\)|\{|\}|=/y],
    ["word", /[A-Za-z_][\w.-]*/y],
  ],
  awk: [
    ["cmt", /#[^\n]*/y],
    ["str", /"(?:\\[\s\S]|[^"\\])*"?/y],
    ["re", /\/(?:\\.|[^/\\\n])+\/(?=\s*[~!),;&|{}]|\s*$)/y],
    ["var", /\$(?:\w+|\([^)\n]*\)?)/y],
    ["num", /\b\d+(?:\.\d+)?\b/y],
    ["op", /&&|\|\||[!=<>~]=?|[-+*/%^]=?|[{}();,?:]/y],
    ["word", /[A-Za-z_]\w*/y],
  ],
  sed: [
    ["cmt", /#[^\n]*/y],
    ["sub", /\b[sy]([/|#,:@])(?:\\.|(?!\1)[^\\\n])*\1(?:\\.|(?!\1)[^\\\n])*\1?[gpiIwme0-9]*/y],
    ["re", /\/(?:\\.|[^/\\\n])*\/[IM]?/y],
    ["num", /\b\d+\b|\$/y],
    ["op", /[{}!;,~]/y],
    ["word", /[A-Za-z]/y],
  ],
};

export function highlight(src, kind) {
  const rules = RULES[kind] || RULES.bash;
  const kws = KW[kind] || KW.bash;
  let out = "", i = 0, plain = "";
  const flush = () => { if (plain) { out += esc(plain); plain = ""; } };
  const n = src.length;
  while (i < n) {
    let hit = null;
    for (const [type, rx] of rules) {
      rx.lastIndex = i;
      const m = rx.exec(src);
      if (m && m.index === i && m[0].length) { hit = [type, m[0]]; break; }
    }
    if (!hit) { plain += src[i++]; continue; }
    let [type, text] = hit;
    if (type === "word") {
      if (kws.has(text)) type = "kw";
      else if (kind === "bash" && CM.has(text)) type = "fn";
      else if (kind === "awk" && src[i + text.length] === "(") type = "fn";
      else if (kind === "sed") type = "kw";
      else { plain += text; i += text.length; continue; }
    }
    flush();
    out += `<span class="t-${type}">${esc(text)}</span>`;
    i += text.length;
  }
  flush();
  return out;
}
