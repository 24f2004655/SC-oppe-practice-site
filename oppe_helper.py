#!/usr/bin/env python3
"""Local helper for the OPPE practice site.

Runs the programs the website sends (your solution wrapped in the exam harness)
with the real bash / sed / gawk on THIS machine, so grading is instant and
matches the course tools. No dependencies beyond Python 3.8+ and bash.

    python3 oppe_helper.py                    # listens on 127.0.0.1:8787
    python3 oppe_helper.py --origin https://YOURNAME.github.io

Hosted mode (Docker / Render / Cloud Run): see Dockerfile and DEPLOY.md. Set
OPPE_TOKEN (>= 16 chars), OPPE_ORIGINS (comma separated site origins) and
--host 0.0.0.0 (the container does this); per-run resource limits are applied.

Safety: it only accepts requests that carry the secret token printed at
start-up, only binds to 127.0.0.1, and only answers browsers whose Origin is
localhost or the --origin you pass. It still runs whatever code the page sends,
which is the whole point: it is the code YOU typed. Stop it with Ctrl+C when
you are done.
"""
import argparse
import json
import os
import secrets
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
try:
    import resource
except ImportError:  # Windows
    resource = None
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TIMEOUT = 10
MAX_BODY = 5 * 1024 * 1024
MAX_OUT = 1024 * 1024          # bytes of stdout / stderr kept per run
MAX_PARALLEL = int(os.environ.get("OPPE_MAX_PARALLEL", "4"))
_slots = threading.BoundedSemaphore(MAX_PARALLEL)


def _limits():
    """Applied in the child before exec (POSIX only). Keeps a runaway program from
    eating the machine: CPU seconds, file size, open files, processes, address space."""
    if resource is None:
        return None

    def apply():
        def lim(kind, value):
            try:
                resource.setrlimit(kind, (value, value))
            except (ValueError, OSError):
                pass
        lim(resource.RLIMIT_CPU, TIMEOUT + 2)
        lim(resource.RLIMIT_FSIZE, MAX_OUT)
        lim(resource.RLIMIT_NOFILE, 256)
        lim(resource.RLIMIT_CORE, 0)
        if os.environ.get("OPPE_HOSTED"):
            lim(resource.RLIMIT_AS, 512 * 1024 * 1024)
        # RLIMIT_NPROC counts every process of the same UID on the whole host, which on shared
        # container hosts (Render etc.) includes other tenants, so it is off unless you opt in.
        if os.environ.get("OPPE_NPROC"):
            lim(resource.RLIMIT_NPROC, int(os.environ["OPPE_NPROC"]))
    return apply


def first_line(cmd):
    try:
        out = subprocess.run(cmd, capture_output=True, text=True, timeout=5)
        return (out.stdout or out.stderr).splitlines()[0].strip()
    except Exception:
        return None


def tool_versions():
    awk = shutil.which("gawk") and first_line(["gawk", "--version"]) or first_line(["awk", "--version"]) or first_line(["awk", "-W", "version"])
    return {
        "bash": first_line(["bash", "--version"]),
        "sed": first_line(["sed", "--version"]),
        "awk": awk,
        "gawk": bool(shutil.which("gawk")),
        "root": hasattr(os, "geteuid") and os.geteuid() == 0,
    }


def run_program(program, stdin_text):
    if not _slots.acquire(timeout=TIMEOUT):
        return {"stdout": "", "stderr": "server busy, try again in a moment", "code": -1, "timeout": False}
    try:
        return _run_program(program, stdin_text)
    finally:
        _slots.release()


def _run_program(program, stdin_text):
    d = tempfile.mkdtemp(prefix="oppe_")
    path = os.path.join(d, "prog.sh")
    try:
        with open(path, "w", newline="\n") as f:
            f.write(program)
        env = dict(os.environ, LC_ALL="C.UTF-8" if os.name != "nt" else "C", HOME=d)
        for k in ("OPPE_TOKEN", "OPPE_ORIGINS"):   # never expose the secret to submitted code
            env.pop(k, None)
        # the course VM's `awk` is gawk; make that true here too (Ubuntu defaults to mawk)
        gawk = shutil.which("gawk")
        if gawk:
            bindir = os.path.join(d, "_bin")
            os.mkdir(bindir)
            os.symlink(gawk, os.path.join(bindir, "awk"))
            env["PATH"] = bindir + os.pathsep + env.get("PATH", "")
        # output goes to files (size-capped by RLIMIT_FSIZE) rather than pipes held in memory
        out_path, err_path = os.path.join(d, ".stdout"), os.path.join(d, ".stderr")
        with open(out_path, "wb") as fo, open(err_path, "wb") as fe:
            proc = subprocess.Popen(
                ["bash", path], cwd=d, env=env, stdin=subprocess.PIPE,
                stdout=fo, stderr=fe,
                start_new_session=True, preexec_fn=_limits(),
            )
            timed_out = False
            try:
                proc.communicate(stdin_text.encode(), timeout=TIMEOUT)
            except subprocess.TimeoutExpired:
                timed_out = True
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except Exception:
                    proc.kill()
                proc.communicate()
            except BrokenPipeError:
                proc.wait()
            else:
                pass
            # kill anything the program left running in its own process group
            try:
                os.killpg(proc.pid, signal.SIGKILL)
            except Exception:
                pass
        with open(out_path, "rb") as f:
            out = f.read(MAX_OUT)
        with open(err_path, "rb") as f:
            err = f.read(4000)
        return {
            "stdout": out.decode(errors="replace"),
            "stderr": err.decode(errors="replace"),
            "code": proc.returncode,
            "timeout": timed_out,
        }
    finally:
        shutil.rmtree(d, ignore_errors=True)


def make_handler(token, allowed_origins):
    def origin_ok(origin):
        if not origin:
            return True  # curl etc.
        if origin in allowed_origins:
            return True
        for host in ("http://localhost", "http://127.0.0.1"):
            if origin == host or origin.startswith(host + ":"):
                return True
        return False

    class H(BaseHTTPRequestHandler):
        server_version = "oppe-helper/1"

        def log_message(self, fmt, *args):
            sys.stderr.write("  %s\n" % (fmt % args))

        def _cors(self):
            origin = self.headers.get("Origin", "")
            if origin and origin_ok(origin):
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Headers", "content-type, x-token")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Private-Network", "true")

        def _json(self, status, obj):
            body = json.dumps(obj).encode()
            self.send_response(status)
            self._cors()
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _authorised(self):
            if not origin_ok(self.headers.get("Origin", "")):
                self._json(403, {"error": "origin not allowed"})
                return False
            if not secrets.compare_digest(self.headers.get("X-Token", ""), token):
                time.sleep(1)  # slows down guessing
                self._json(401, {"error": "bad token"})
                return False
            return True

        def do_OPTIONS(self):
            self.send_response(204)
            self._cors()
            self.send_header("Content-Length", "0")
            self.end_headers()

        def do_GET(self):
            if self.path == "/sandbox-check":
                # Harmless diagnostic: can this host give each run its own private root filesystem?
                def probe(cmd):
                    try:
                        r = subprocess.run(cmd, capture_output=True, text=True, timeout=10)
                        return {"rc": r.returncode, "out": (r.stdout + r.stderr).strip()[:200]}
                    except Exception as e:
                        return {"error": str(e)[:200]}
                return self._json(200, {
                    "uid": os.getuid(),
                    "userns": probe(["unshare", "--user", "--map-root-user", "--mount", "--pid", "--fork", "sh", "-c", "id -u; mount -t tmpfs tmpfs /mnt && echo tmpfs-ok"]),
                    "overlay": probe(["unshare", "--user", "--map-root-user", "--mount", "sh", "-c", "mkdir -p /tmp/o/l /tmp/o/u /tmp/o/w /tmp/o/m && mount -t overlay overlay -o lowerdir=/tmp/o/l,upperdir=/tmp/o/u,workdir=/tmp/o/w /tmp/o/m && echo overlay-ok"]),
                    "chroot": probe(["unshare", "--user", "--map-root-user", "--mount", "sh", "-c", "mkdir -p /tmp/r && mount --bind /tmp/r /tmp/r && echo bind-ok"]),
                    "bwrap": shutil.which("bwrap") or None,
                })
            if self.path != "/ping":
                return self._json(404, {"error": "not found"})
            if self._authorised():
                self._json(200, tool_versions())

        def do_POST(self):
            if self.path != "/run":
                return self._json(404, {"error": "not found"})
            if not self._authorised():
                return
            n = int(self.headers.get("Content-Length", "0") or 0)
            if n > MAX_BODY:
                return self._json(413, {"error": "too large"})
            try:
                req = json.loads(self.rfile.read(n))
                program, stdin = str(req["program"]), str(req.get("stdin", ""))
            except Exception:
                return self._json(400, {"error": "bad request"})
            self._json(200, run_program(program, stdin))

    return H


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--host", default=os.environ.get("OPPE_HOST", "127.0.0.1"),
                    help="bind address (default 127.0.0.1; use 0.0.0.0 only for hosted mode)")
    ap.add_argument("--port", type=int, default=int(os.environ.get("PORT", "8787")))
    ap.add_argument("--origin", action="append", default=[], help="extra allowed site origin, e.g. https://you.github.io")
    ap.add_argument("--token", default=os.environ.get("OPPE_TOKEN"), help="fixed token (default: random each start)")
    a = ap.parse_args()
    origins = set(a.origin) | {o.strip() for o in os.environ.get("OPPE_ORIGINS", "").split(",") if o.strip()}
    public = a.host not in ("127.0.0.1", "localhost", "::1")
    if public:
        os.environ["OPPE_HOSTED"] = "1"
        if not a.token or len(a.token) < 16:
            sys.exit("Refusing to listen on %s without a strong token: set OPPE_TOKEN to 16+ random characters." % a.host)
        if not origins:
            sys.exit("Refusing to listen on %s without OPPE_ORIGINS (e.g. https://you.github.io)." % a.host)
    token = a.token or secrets.token_urlsafe(12)
    srv = ThreadingHTTPServer((a.host, a.port), make_handler(token, origins))
    v = tool_versions()
    print("OPPE practice helper")
    print("  listening on http://%s:%d%s" % (a.host, a.port, "  (hosted mode)" if public else ""))
    if public:
        print("  token: (from OPPE_TOKEN, not printed)")
        print("  allowed origins: %s" % ", ".join(sorted(origins)))
    else:
        print("  token: %s   <- paste this into the site's runner settings" % token)
    print("  bash: %s" % v["bash"])
    print("  sed : %s" % v["sed"])
    print("  awk : %s" % v["awk"])
    if not v["gawk"]:
        print("  WARNING: gawk not found. The course uses gawk (asort, gensub...). Install it: sudo apt install gawk")
    print("Ctrl+C to stop.")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nbye")


if __name__ == "__main__":
    main()
