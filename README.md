# System Commands OPPE practice

A static site for practising the System Commands OPPE questions from
[hashkrish/se2001-notes](https://github.com/hashkrish/se2001-notes) (`question_papers/`):
22T2, 22T3 and 23T1 (68 problems from 8 paper sets). Pick a problem, write your answer in the
exam-style editor, and run it against the problem's test cases.

Your code and progress are saved in the browser only (localStorage). Use **Export progress**
to back them up or move to another device.

## Run it

Serve this folder over HTTP (opening `index.html` as a file will not work because it uses ES modules):

    cd site
    python3 -m http.server 8099      # then open http://127.0.0.1:8099

or push the folder to a GitHub repo and enable **Settings -> Pages** (branch `main`, root).

### Runner 1: local helper (recommended)

Real GNU bash/sed/gawk on your machine, instant, no SSH.

    python3 helper/oppe_helper.py                      # site on localhost
    python3 helper/oppe_helper.py --origin https://YOURNAME.github.io   # site on GitHub Pages

It prints a token. In the site: **Runner settings -> Local helper**, paste the token, **Save and connect**.

* Needs Python 3.8+, bash, GNU sed and **gawk** (`sudo apt install gawk`). On Windows use WSL.
  On macOS install GNU versions (`brew install gawk gnu-sed bash`) and put them first on PATH,
  because the course uses GNU tools and BSD `sed`/`awk` behave differently.
* The helper only listens on 127.0.0.1, requires the token, and only answers localhost or the
  `--origin` you pass. It runs the code you typed, so stop it (Ctrl+C) when you are done.
* Chrome may ask permission for the site to access local network devices: allow it.
* It will not run the 6 problems that write to `/` (flagged in the UI); use runner 2 for those.

### Runner 2: in-browser Debian (WebVM / CheerpX)

No install. Written from the CheerpX documentation (https://cheerpx.io/docs), **but I could not run
it in my build environment** (the CheerpX hosts were blocked), so it is untested. If it fails, the
status bar shows the error and you can change the module/disk URLs in Runner settings. It needs
HTTPS or localhost; the page enables cross-origin isolation with `coi-serviceworker.js` and reloads once.
The first load streams the Debian image and can be slow. The stock image has no GNU awk, so the runner
copies `vendor/gawk-i686` (GNU Awk 5.2.1, static 32-bit build, see `vendor/GAWK-NOTICE.txt`) into the VM and
makes it `awk`/`gawk`. The status bar shows the version line; if it says WARNING, the install failed.

## How reliable are the tests?

I ran each problem's reference solution (from the source notes) through the exam wrapper with real
GNU bash 5.2, sed 4.9 and gawk 5.2 (`tools/validation_report.txt`):

| State | Problems | Meaning |
|---|---|---|
| tests verified | 44 | reference solution passes every test |
| check | 19 | reference fails some/all tests: wrapper or expected output in the source is incomplete or inconsistent |
| no tests | 5 | the source has only a statement and a solution |

For the 44 verified problems I also drove the real UI in Chrome (type the reference solution,
click *Run all tests*) and got the same pass counts, apart from the 2 root-path problems the
helper now refuses to run. Problems marked **check** can still be useful, but a failing test there
does not always mean your answer is wrong.

Known adjustments I made when running the source wrappers: fixed `do;` typos, a `RANDOM_NUMER` typo,
added the missing heredoc that turns a sed/awk answer into a script file, called `script` when the
wrapper defined but never called it, accepted tabs rendered as 4 spaces, and accepted whitespace-only
differences (shown as "passed (whitespace differs)").

## Rebuild the data

`tools/parse.py` (markdown -> JSON), `tools/validate.py` (runs reference solutions; Linux, needs root
for the overlay sandbox, gawk installed), `tools/make_site_data.py` (writes `data.js`). Paths inside
the scripts point at a local clone of the notes repo; edit them for your setup.

## Files

    index.html, style.css, app.js, runner.js   the site
    data.js                                    generated problem data
    vendor/marked.min.js                       markdown renderer (MIT)
    coi-serviceworker.js                       cross-origin isolation shim for static hosts (MIT)
    helper/oppe_helper.py                      local runner
    tools/                                     data pipeline and validation report

The problem texts, tests and solutions come from the se2001-notes repository and its authors.
