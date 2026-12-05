# Hosting the runner on Render (free)

Nothing runs on your PC: the practice site sends your program to a small server, which runs it
with real GNU bash / sed / gawk and returns the output.

**Read first.** The server runs whatever code it receives. It is protected by a secret token plus a
check on which website may call it, and it runs as an unprivileged user with CPU / memory / output
limits. Keep the token private. I could not build or deploy this image from my environment, so the
first deploy is untested; if it fails, send me Render's build log or the site's status-bar error
(never the token).

## Steps

1. **Update your GitHub repo** (the one with the site, SC-oppe-practice-site): upload these two files
   to the repo root, replacing the old `oppe_helper.py`: `Dockerfile` and `oppe_helper.py`.
   (The new helper still works locally exactly as before.)
2. **Make a token** (16+ random characters), e.g. in a terminal:
   `python3 -c "import secrets; print(secrets.token_urlsafe(24))"`
3. On render.com, sign up, then **New -> Web Service**. Connect your GitHub account and pick the repo
   (or paste its URL under "Public Git Repository" if the repo is public).
4. Settings: Language **Docker**, Branch `main`, Instance type **Free**. Leave Dockerfile path as `./Dockerfile`.
5. **Environment variables** (add before deploying):
   - `OPPE_TOKEN` = your token
   - `OPPE_ORIGINS` = `https://24f2004655.github.io`
6. **Create Web Service** and wait for the first build (a few minutes) until it says Live.
   Your URL looks like `https://something.onrender.com`.
7. In the practice site: **Runner settings -> Local helper**, URL = your Render URL, Token = your token,
   **Save and connect**. The status bar should list GNU bash, sed and gawk.

Free services sleep after 15 idle minutes; the first connect after that can take about a minute.
To change a leaked token: edit `OPPE_TOKEN` in Render's Environment tab and redeploy.

## Limits

* The 6 problems that write to `/` stay blocked (the server runs unprivileged on purpose).
* Each program gets 10 seconds, about 1 MB of output, limited memory; up to 4 run at once.
