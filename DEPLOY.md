# Hosting the runner (so nothing runs on your PC)

The practice site sends your program to a small server; the server runs it with real GNU
bash / sed / gawk and sends the output back, like the classroom does. This folder is that server.

**Read this first.** The server runs whatever code it receives. It is protected only by a secret
token and a check on which website may call it, and it applies CPU / memory / output limits and
runs as an unprivileged user. Keep the token private, do not share the URL, and if the token leaks
change it (step 4). I could not build or deploy the image from my environment, so the first
deploy is untested: if it fails, send me the build log or the error shown in the site's status bar.

## Option A: Hugging Face Spaces (no card needed, upload files in the browser)

1. Make a token (any 16+ random characters), for example:
   `python3 -c "import secrets; print(secrets.token_urlsafe(24))"`  (keep it for step 3 and 5)
2. huggingface.co -> your profile -> **New Space**. Name it e.g. `oppe-runner`, SDK **Docker**,
   hardware **CPU basic (free)**, visibility **Public** (the token protects it, not the visibility).
3. In the Space: **Settings -> Variables and secrets -> New secret**
   - `OPPE_TOKEN` = your token
   - `OPPE_ORIGINS` = `https://24f2004655.github.io`   (the site's address, no path, no trailing slash)
4. **Files -> Add file -> Upload files**: upload these three files into the Space root:
   `Dockerfile`, `oppe_helper.py`, `README.md`. Commit. Wait for the build to say **Running**.
   (To rotate a leaked token: change the secret, the Space restarts.)
5. In the practice site: **Runner settings -> Local helper**
   - URL: `https://<your-hf-username>-oppe-runner.hf.space` (shown under the Space's "Embed this Space")
   - Token: your token. **Save and connect**. The status bar should list GNU bash, sed and gawk.

Free Spaces go to sleep when idle, so the first connection after a while can take a minute.

## Option B: Render / Google Cloud Run / Fly.io

Any host that runs a Dockerfile works. Put these files in a repo (or folder) root and deploy it
as a Docker web service. Set the environment variables `OPPE_TOKEN` and `OPPE_ORIGINS` as above and
make the service listen on the port the host gives you (the server reads `PORT`; the image defaults to 7860).

## What it will not do

* The 6 problems that write to `/` (marked in the site) are still blocked: the server runs as an
  unprivileged user on purpose.
* Each program gets 10 seconds, about 1 MB of output and limited memory; up to 4 run at once.
