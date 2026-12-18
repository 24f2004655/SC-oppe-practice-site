# System Commands OPPE practice

A static practice site for the IITM BS *System Commands* course: 149 OPPE problems
(22T2, 22T3, 23T1, 23T2, 23T3, 25T2 from [hashkrish/se2001-notes](https://github.com/hashkrish/se2001-notes); 24T1 from [23f1002382/OPPE1_SystemCommands_Jan2024](https://github.com/23f1002382/OPPE1_SystemCommands_Jan2024); 22T1, 24T2 and 25T3 are recreated from papers shared by students, with my own wording, tests and solutions)
and 57 input/output questions from the course VM (OPPE practice, NPPE, week-wise PPAs, sed/awk/grep/bash sets).
Made by Vaikunthavaasan. Code and progress are saved in your browser (localStorage); use Export/Import to back them up.

Live site: https://24f2004655.github.io/SC-oppe-practice-site/

**Unofficial.** This is a student project and is not affiliated with or endorsed by IIT Madras.

## For students

Open the live site and pick a runner under **Runner**:

- **In-browser Debian**: no install. A real Debian shell runs in your tab (first load takes a minute).
- **Local helper**: run `oppe_helper.py` on your own computer for instant runs (see below).

Your progress and code stay in your browser. Use **Export** now and then to keep a backup.

## Features

- 263 problems (incl. 57 classroom GDB, W1 to W10) with a topic tag (course weeks), filters for failed / unsolved problems, and a random-unsolved button
- Exam mode: random problems, countdown, no reference solution until you finish
- Short concept notes per topic (written for this site)
- Run your answer against public and private tests, or against your own input and compare with the reference
- 20 themes, keyboard shortcuts, works on a phone
- Every problem says where its tests come from: the source repo, the statement's sample, or tests I wrote

## Layout

| Path | What it is |
|---|---|
| `index.html`, `landing.css` | the front page |
| `practice.html`, `app.js`, `runner.js`, `style.css` | the practice app |
| `data.js`, `data-vm.js` | the problems, tests and reference solutions (generated, see `tools/`) |
| `vendor/` | `marked.min.js` (Markdown) and a static `gawk` for the in-browser Debian |
| `coi-serviceworker.js` | enables cross-origin isolation, needed by the in-browser Debian |
| `oppe_helper.py` | the runner: run it locally, or host it with the `Dockerfile` (see `DEPLOY.md`) |
| `Dockerfile`, `DEPLOY.md` | hosted runner (Render and similar) |
| `tools/` | parsers, validators and importers that produce `data*.js`, plus my reference solutions (`solutions_*`) |

GitHub Pages serves the repo root (Settings, Pages, branch `main`, folder `/ (root)`).

## Run a runner

    python3 oppe_helper.py                                         # site on localhost
    python3 oppe_helper.py --origin https://24f2004655.github.io   # site on GitHub Pages

It prints a token; paste it in the site under **Runner settings**. It needs Python 3.8+, bash,
GNU sed and gawk (on Windows use WSL). For the VM questions it also helps to have `tree`, `cal`
(package `ncal`) and the `en_US.UTF-8` locale, because some expected outputs depend on them.
The helper runs your code on your machine: only use a token you keep private.

**Do not share a runner token and do not expose the helper or a hosted runner to the internet for others to use.**
A runner executes whatever code it is sent. Everyone should use the in-browser Debian or their own local helper.

## In-browser Debian: known limits

All 57 course-VM questions and a sample of 14 OPPE problems were run in the in-browser Debian. Nearly all pass. The exceptions:
`tree` is not installed there (PPA week 6 question 1), `uname -m` reports a 32-bit machine (PPA week 5 question 4),
and the problems already marked "check" differ for the same reasons as on a real machine. After very many runs in one tab the
in-browser VM can stop responding; the site then says so, and reloading the page restarts it.

## What "verified" means

A problem is marked verified when the reference solution passes every test when run through the real
exam wrapper with GNU tools. Some course solutions are mine (the card says so), and a few tests
depend on the VM's locale or tool versions (marked "check").

## Rebuild the data

    python3 tools/parse.py ... && python3 tools/validate.py ... && python3 tools/make_site_data.py ...
    python3 tools/import_vm.py <se2001 dir> tools/solutions_vm vm.json && python3 tools/export_vm.py vm.json data-vm.js

The scripts take their input and output paths as arguments (see the top of each file).

## Credits and licence

The code in this repository is released under the [MIT licence](LICENSE). My own notes and the reference solutions marked "by me" (`notes.js`) are released under [CC BY-NC 4.0](LICENSE-CONTENT.md): free to share and adapt with credit, not for commercial use.

The problem statements, tests and original solutions belong to their authors and to IIT Madras. They come from
[hashkrish/se2001-notes](https://github.com/hashkrish/se2001-notes) and the course VM, and are included here only so students can practise.
The concept notes, the site and the reference solutions marked "by me" are my own work.
