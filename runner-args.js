// Two interchangeable runners. Both expose:
//   async init(onStatus)  -> prepares the runner, throws on failure
//   async run(program, stdin) -> { stdout, stderr, code, timeout }
//   describe() -> short text for the status bar

// ---------------------------------------------------------------------------
// 1. Local helper: a tiny Python HTTP server (helper/oppe_helper.py) that runs
//    programs with the machine's real bash / sed / gawk.
// ---------------------------------------------------------------------------
// The in-browser Debian's "ls -R" wrongly descends into symlinks to directories (find and ls -l report them correctly).
// (It also reports x86_64 for uname, like the exam machine; CheerpX is 32-bit.)
// This wrapper handles plain "ls -R" and gives real-Linux output whenever such a link exists, and otherwise calls the real ls.
const LS_FIX = "ls() {\n  local a f fl=() paths=() simple=1\n  for a in \"$@\"; do\n    if [[ $a == -* ]]; then fl+=(\"$a\"); [[ $a =~ ^-[RaA1]+$ ]] || simple=0; else paths+=(\"$a\"); fi\n  done\n  local hasR=0; for f in \"${fl[@]}\"; do [[ $f == -*R* ]] && hasR=1; done\n  if [ $hasR = 1 ] && [ $simple = 1 ]; then\n    [ ${#paths[@]} -eq 0 ] && paths=(.)\n    local ok=1 p; for p in \"${paths[@]}\"; do [ -d \"$p\" ] || ok=0; done\n    if [ $ok = 1 ] && [ -n \"$(command find \"${paths[@]}\" -type l -xtype d -print -quit 2>/dev/null)\" ]; then\n      local nf=() first=1 d\n      for f in \"${fl[@]}\"; do f=${f//R/}; [ \"$f\" != \"-\" ] && nf+=(\"$f\"); done\n      for p in \"${paths[@]}\"; do\n        local dirs; dirs=$(command find \"$p\" -type d | command sed 's#/#\\x01#g' | LC_ALL=C command sort | command sed 's#\\x01#/#g')\n        while IFS= read -r d; do\n          [ $first = 1 ] || echo\n          first=0\n          echo \"$d:\"\n          command ls \"${nf[@]}\" -- \"$d\"\n        done <<< \"$dirs\"\n      done\n      return 0\n    fi\n  fi\n  command ls \"$@\"\n}\nexport -f ls\nuname() {\n  case \"$*\" in\n    \"-m\"|\"-p\"|\"-i\") echo x86_64 ;;\n    *) command uname \"$@\" | command sed 's/i[3-6]86/x86_64/g' ;;\n  esac\n}\nexport -f uname\n";

export class LocalRunner {
  constructor(url, token) {
    this.url = (url || "http://127.0.0.1:8787").replace(/\/+$/, "");
    this.token = token || "";
    this.info = null;
  }

  async _fetch(path, body) {
    const res = await fetch(this.url + path, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", "X-Token": this.token },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401) throw new Error("Helper rejected the token. Copy the token printed when you started the helper.");
    if (!res.ok) throw new Error("Helper returned HTTP " + res.status);
    return res.json();
  }

  async init(onStatus) {
    onStatus && onStatus("Connecting to the local helper…");
    try {
      this.info = await this._fetch("/ping");
    } catch (e) {
      if (e instanceof TypeError) {
        throw new Error("Cannot reach the helper at " + this.url + ". Is it running? (python3 oppe_helper.py)");
      }
      throw e;
    }
    return this.info;
  }

  describe() {
    if (!this.info) return "local helper";
    const i = this.info;
    return `local helper · ${i.bash || "bash ?"} · ${i.sed || "sed ?"} · ${i.awk || "awk ?"}`;
  }

  async run(program, stdin) {
    return this._fetch("/run", { program, stdin });
  }
}

// ---------------------------------------------------------------------------
// 2. In-browser Debian via CheerpX (WebVM). Written from the CheerpX docs
//    (https://cheerpx.io/docs). The page must be cross-origin isolated
//    (COOP/COEP); app.js loads coi-serviceworker.js for that on static hosts.
// ---------------------------------------------------------------------------
export const WEBVM_DEFAULTS = {
  cx: "https://cxrtnc.leaningtech.com/1.2.8/cx.esm.js",
  disk: "wss://disks.webvm.io/debian_large_20230522_5044875331.ext2",
};

export class WebVMRunner {
  constructor(cfg) {
    this.cfg = Object.assign({}, WEBVM_DEFAULTS, cfg || {});
    this.cx = null;
    this.data = null;
    this.buf = "";
    this.counter = 0;
    this.info = null;
    this.queue = Promise.resolve();
  }

  async init(onStatus) {
    const say = (m) => onStatus && onStatus(m);
    if (!window.crossOriginIsolated) {
      throw new Error("This page is not cross-origin isolated yet (SharedArrayBuffer is required). Reload once; if it persists your host/browser blocks the service worker.");
    }
    say("Loading CheerpX…");
    let CheerpX;
    try {
      CheerpX = await import(this.cfg.cx);
    } catch (e) {
      throw new Error(`Could not load CheerpX from ${this.cfg.cx}. Check your connection, any content blocker, or the URL in Runner settings. (${e.message || e})`);
    }
    say("Opening the Debian disk image (first load streams it, this can take a while)…");
    let cloud;
    try {
      cloud = await CheerpX.CloudDevice.create(this.cfg.disk);
    } catch (e) {
      throw new Error(`Could not open the disk image ${this.cfg.disk}. (${e.message || e})`);
    }
    const idb = await CheerpX.IDBDevice.create("oppe-practice-block");
    const overlay = await CheerpX.OverlayDevice.create(cloud, idb);
    this.data = await CheerpX.DataDevice.create();
    say("Booting Linux…");
    this.cx = await CheerpX.Linux.create({
      mounts: [
        { type: "ext2", path: "/", dev: overlay },
        { type: "dir", path: "/oppe-run", dev: this.data },
        { type: "devs", path: "/dev" },
        { type: "devpts", path: "/dev/pts" },
        { type: "proc", path: "/proc" },
        { type: "sys", path: "/sys" },
      ],
    });
    const dec = new TextDecoder("utf-8");
    this.cx.setCustomConsole((b) => { this.buf += dec.decode(b, { stream: true }); }, 200, 50);
    say("Installing GNU awk…");
    this.gawkNote = "";
    try {
      let url = new URL("vendor/gawk-i686", document.baseURI).href;
      let res = await fetch(url);
      if (!res.ok) {
        url = new URL("gawk-i686", document.baseURI).href; // flat layout fallback
        res = await fetch(url);
      }
      if (!res.ok) throw new Error("HTTP " + res.status + " fetching " + url);
      const bin = new Uint8Array(await res.arrayBuffer());
      const want = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bin))].map((b) => b.toString(16).padStart(2, "0")).join("");
      // Pass the binary as base64 text: a raw binary written through the data device arrived corrupted (Exec format error).
      let b64 = "";
      for (let i = 0; i < bin.length; i += 0x8000) b64 += btoa(String.fromCharCode.apply(null, bin.subarray(i, i + 0x8000)));
      await this.data.writeFile("/gawk.b64", new TextEncoder().encode(b64));
      const inst = await this._exec(
        "mkdir -p /usr/local/bin && base64 -d /oppe-run/gawk.b64 > /usr/local/bin/gawk && chmod 755 /usr/local/bin/gawk && " +
        "ln -sf /usr/local/bin/gawk /usr/local/bin/awk && " +
        "ln -sf /usr/local/bin/gawk /etc/alternatives/awk 2>/dev/null; " +
        "sha256sum /usr/local/bin/gawk; /usr/local/bin/gawk --version | head -1", "", 60);
      const got = (/^([0-9a-f]{64})/m.exec(inst.stdout) || [])[1];
      if (got !== want) throw new Error("the copied file is damaged (checksum " + String(got).slice(0, 8) + " instead of " + want.slice(0, 8) + ")");
      if (!/GNU Awk/.test(inst.stdout)) throw new Error("installed file did not run: " + (inst.stderr || inst.stdout).trim().slice(0, 200));
    } catch (e) {
      this.gawkNote = " · WARNING: GNU awk not installed (" + (e.message || e) + "); awk problems may fail";
    }
    say("Installing tree…");
    this.treeNote = "";
    try {
      let res = await fetch(new URL("vendor/tree-i686", document.baseURI).href);
      if (!res.ok) res = await fetch(new URL("tree-i686", document.baseURI).href);
      if (!res.ok) throw new Error("HTTP " + res.status);
      const tb = new Uint8Array(await res.arrayBuffer());
      let t64 = "";
      for (let i = 0; i < tb.length; i += 0x8000) t64 += btoa(String.fromCharCode.apply(null, tb.subarray(i, i + 0x8000)));
      await this.data.writeFile("/tree.b64", new TextEncoder().encode(t64));
      const ti = await this._exec("mkdir -p /usr/local/bin && base64 -d /oppe-run/tree.b64 > /usr/local/bin/tree && chmod 755 /usr/local/bin/tree && /usr/local/bin/tree --version | head -1", "", 60);
      if (!/tree v/.test(ti.stdout)) throw new Error((ti.stderr || ti.stdout).trim().slice(0, 120));
    } catch (e) {
      this.treeNote = " · tree not installed (" + (e.message || e) + ")";
    }
    say("Checking tools…");
    const r = await this._exec("echo $(bash --version | head -1) '|' $(sed --version | head -1) '|' $( (gawk --version 2>&1 || awk --version 2>&1) | head -1)", "");
    this.info = r.stdout.trim() + this.gawkNote + this.treeNote;
    return this.info;
  }

  describe() {
    return "in-browser Debian" + (this.info ? " · " + this.info : "");
  }

  async _exec(shellCommand, stdin, timeoutSec = 10) {
    const n = ++this.counter;
    const tag = "OPPE" + Date.now().toString(36) + n;
    // The data device can only ever add files (never overwrite or delete), and the VM stops responding after a few hundred of them.
    // So the script and its input travel inside the command itself (base64) and no per-run files are created.
    const b64 = (str) => {
      const u = new TextEncoder().encode(str);
      let out = "";
      for (let i = 0; i < u.length; i += 0x8000) out += btoa(String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)));
      return out;
    };
    this.buf = "";
    const wrapper =
      `rm -rf /tmp/w${n} /tmp/c${n}; mkdir -p /tmp/c${n} /tmp/w${n} && ` +
      `printf %s '${b64(shellCommand)}' | base64 -d > /tmp/c${n}/cmd.sh && printf %s '${b64(stdin)}' | base64 -d > /tmp/c${n}/in.txt && ` +
      `cd /tmp/w${n} && ` +
      `( timeout ${timeoutSec} bash /tmp/c${n}/cmd.sh < /tmp/c${n}/in.txt > out.txt 2> err.txt; echo $? > rc.txt ); ` +
      `printf '\\n${tag}_OUT\\n'; cat out.txt; printf '\\n${tag}_ERR\\n'; cat err.txt; printf '\\n${tag}_RC\\n'; cat rc.txt; printf '\\n${tag}_END\\n'; cd /tmp; rm -rf /tmp/c${n} /tmp/w${n}`;
    await this.cx.run("/bin/bash", ["-c", wrapper], {
      env: ["HOME=/root", "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin", "LANG=C"],
      cwd: "/tmp", uid: 0, gid: 0,
    });
    const text = this.buf.replace(/\r\n/g, "\n");
    const pick = (a, b) => {
      const i = text.lastIndexOf(`\n${tag}_${a}\n`);
      const j = text.lastIndexOf(`\n${tag}_${b}\n`);
      if (i < 0 || j < 0 || j < i) return "";
      return text.slice(i + a.length + tag.length + 3, j);
    };
    const rc = parseInt(pick("RC", "END").trim(), 10);
    return { stdout: pick("OUT", "ERR"), stderr: pick("ERR", "RC"), code: isNaN(rc) ? -1 : rc, timeout: rc === 124 };
  }

  run(program, stdin) {
    // serialise: the VM has one console buffer
    const job = this.queue.then(async () => {
      if (this.stuck) throw new Error("The in-browser Debian is stuck from an earlier run. Reload this page to restart it.");
      // clean up state that root-path problems leave behind between tests
      const pre = "rm -rf /potato_recipes /todo.txt /newdir /a /b /file /data 2>/dev/null\n" + LS_FIX;
      // CheerpX hands bash an absolute script path when a script is run as "./script.sh", so the wrappers'
      // "../$(dirname "${BASH_SOURCE[0]}")/x.sh" lookups break. Running it as "bash ./script.sh" keeps the relative path, as on Linux.
      const text = pre + program.replace(/^([ \t]*)\.\/script\.sh(?=\s|$)/gm, "$1bash ./script.sh");
      let timer;
      const guard = new Promise((_, reject) => {
        timer = setTimeout(() => {
          this.stuck = true;
          reject(new Error("The in-browser Debian stopped responding (the program probably never finished). Reload this page to restart it, then run again."));
        }, 45000);
      });
      try { return await Promise.race([this._exec(text, stdin), guard]); } finally { clearTimeout(timer); }
    });
    this.queue = job.catch(() => {});
    return job;
  }

}
