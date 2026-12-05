// Concept notes shown in the "Notes" panel. Written for this site; topics follow the course weeks.
window.NOTES = [
  {
    id: "basics", short: "Files & links", title: "Redirection, pipes, files and links", weeks: "Weeks 1-3",
    md: `
**Streams.** Every program has stdin (0), stdout (1), stderr (2).

| Syntax | Meaning |
|---|---|
| \`cmd > f\` / \`cmd >> f\` | stdout to file (overwrite / append) |
| \`cmd 2> f\` | stderr to file |
| \`cmd > f 2>&1\` | both to the same file (order matters) |
| \`cmd < f\` | read stdin from a file |
| \`a \\| b\` | stdout of a becomes stdin of b |
| \`cmd1 && cmd2\` / \`cmd1 \\|\\| cmd2\` | run cmd2 only if cmd1 succeeded / failed |
| \`cmd > /dev/null\` | throw output away |

**Exit status.** \`$?\` holds the last status; 0 means success. \`test -e f\`, \`[ -d d ]\`, \`[ "$a" = "$b" ]\`, \`[ $n -gt 3 ]\` return 0/1.

**Files.** \`ls -l\` shows \`drwxr-xr-x\`: type, then owner/group/other as rwx. Numeric modes: r=4, w=2, x=1, so \`chmod 750 f\`. \`file f\` guesses the type. \`touch\`, \`mkdir -p\`, \`cp -r\`, \`mv\`, \`rm -r\`.

**Links.** \`ln target name\` makes a hard link (same inode, survives deleting the original; \`ls -li\` shows the inode and link count). \`ln -s target name\` makes a symbolic link (a pointer by path; shown as \`l...\` and \`name -> target\`).

**Useful slicing.** \`head -n 5\`, \`tail -n 3\`, \`tail -n +2\` (from line 2), \`cut -d, -f1,3\`, \`cut -c1-10\`, \`wc -l\`.`,
  },
  {
    id: "grep", short: "grep & find", title: "Pattern matching: grep, regex and find", weeks: "Week 4",
    md: `
**grep.** \`grep PATTERN file\` prints matching lines. Options you will use: \`-i\` ignore case, \`-v\` invert, \`-c\` count lines, \`-n\` line numbers, \`-w\` whole word, \`-o\` print only the matched part, \`-E\` extended regex (same as \`egrep\`), \`-r\` recurse, \`-q\` quiet (use the exit status), \`-F\` fixed string, \`-f file\` patterns from a file.

**Regex (use \`grep -E\`).**

| Pattern | Meaning |
|---|---|
| \`.\` | any one character |
| \`*\` \`+\` \`?\` | 0 or more, 1 or more, 0 or 1 of the previous item |
| \`{2,4}\` | between 2 and 4 repeats |
| \`^\` \`$\` | start / end of line |
| \`[abc]\` \`[^abc]\` \`[a-z0-9]\` | character classes |
| \`[[:digit:]]\` \`[[:space:]]\` \`[[:upper:]]\` | named classes |
| \`(ab\\|cd)\` | grouping and alternation |
| \`\\.\` | a literal dot |

\`grep -o\` is the quick way to **extract**: \`grep -oE '[0-9]+' file\` prints every number.

**find.** \`find DIR -name '*.txt' -type f\`. Tests: \`-type f|d|l\`, \`-name\`, \`-iname\`, \`-size +1M\`, \`-mtime -2\`, \`-perm -o=rwx\`, \`-maxdepth 1\`. Act on results: \`-exec cmd {} \\;\`, or \`find ... -print0 | xargs -0 cmd\`. \`-printf '%f\\n'\` prints just the file name.`,
  },
  {
    id: "script", short: "Scripting", title: "Bash scripting: variables, arguments, loops, functions", weeks: "Weeks 5-7",
    md: `
**Variables.** \`name=value\` with no spaces; read with \`$name\` or \`\${name}\`. Always quote: \`"$name"\`. Command output: \`x=$(date +%Y)\`. Arithmetic: \`n=$((n + 1))\`. \`export V\` passes it to child programs.

**Special variables.** \`$0\` script name, \`$1 $2 ...\` arguments, \`$#\` argument count, \`$@\` all arguments (quote it: \`"$@"\`), \`$?\` last exit status, \`$$\` process id.

**Input.** \`read -r line\` reads one line from stdin; \`while read -r line; do ...; done\` loops over all lines. \`read a b c\` splits on spaces. Arrays: \`mapfile -t arr < file\`, \`\${arr[0]}\`, \`\${#arr[@]}\`.

**Conditions.**
\`\`\`bash
if [ "$n" -gt 10 ] && [ -f "$file" ]; then echo big
elif [[ $s == a* ]]; then echo starts-with-a
else echo other; fi
case "$x" in
  a|b) echo ab ;;
  *)   echo other ;;
esac
\`\`\`
Numbers: \`-eq -ne -lt -le -gt -ge\`. Strings: \`= != -z -n\`. Files: \`-e -f -d -r -w -x\`.

**Loops.** \`for f in *.txt; do ...; done\`, \`for ((i=1; i<=n; i++)); do ...; done\`, \`for x in $(seq 1 5)\`, \`while [ cond ]; do ...; done\`. \`break\` and \`continue\` work as usual.

**Functions.**
\`\`\`bash
add() { local s=$(( $1 + $2 )); echo "$s"; }
r=$(add 2 3)        # capture what it prints
\`\`\`
\`return\` only gives an exit status (0-255); print the value to pass data back.

**Options.** \`while getopts "ab:" opt; do case $opt in a) ... ;; b) val=$OPTARG ;; esac; done\`.

**String tricks.** \`\${s#prefix}\`, \`\${s%suffix}\`, \`\${s^^}\` upper, \`\${s,,}\` lower, \`\${#s}\` length, \`\${s:2:3}\` slice, \`\${s/old/new}\`. \`basename\`, \`dirname\`.

**Debug.** \`bash -x script.sh\` shows each command as it runs.`,
  },
  {
    id: "textutils", short: "Text tools", title: "Text utilities that save you from sed and awk", weeks: "Weeks 4-7",
    md: `
- \`sort\` (\`-n\` numeric, \`-r\` reverse, \`-u\` unique, \`-k2,2\` by field 2, \`-t,\` field separator). Sorting order depends on the locale.
- \`uniq\` only collapses **adjacent** duplicates, so \`sort | uniq\`. \`uniq -c\` counts, \`uniq -d\` shows duplicated lines.
- \`tr 'a-z' 'A-Z'\`, \`tr -d '[:punct:]'\`, \`tr -s ' '\` (squeeze repeats), \`tr ' ' '\\n'\`.
- \`cut -d: -f1\`, \`paste -sd,\` (join lines with commas), \`paste a b\`, \`column -t\`.
- \`wc -l -w -c\`, \`head\`, \`tail\`, \`tac\` (reverse lines), \`rev\`, \`seq 1 2 9\`.
- \`xargs\` turns lines into arguments; \`tee file\` writes and passes through.
- Common pattern: **count frequencies** \`... | sort | uniq -c | sort -rn | head -5\`.`,
  },
  {
    id: "sed", short: "sed", title: "sed: the stream editor", weeks: "Week 8",
    md: `
sed reads a line, runs your commands on it, prints it. \`sed -n\` stops the automatic printing; \`-E\` enables extended regex (use it: \`(a|b)\`, \`+\`, \`()\` without backslashes); \`-i\` edits the file.

| Command | Does |
|---|---|
| \`s/old/new/\` \`s/old/new/g\` | replace first / every match on the line (\`I\` ignore case, \`p\` print) |
| \`d\` | delete the line |
| \`p\` | print (with \`-n\`) |
| \`y/abc/xyz/\` | translate characters |
| \`a text\` \`i text\` \`c text\` | append after, insert before, change the line |
| \`=\` | print the line number |
| \`q\` | quit |

**Addresses** pick which lines a command applies to: \`3d\`, \`2,5d\`, \`$d\` (last), \`/regex/d\`, \`/start/,/end/d\`, \`1~2\` (every second line), \`/re/!d\` (not matching).

**Groups and back-references.** \`s/([0-9]+)-([0-9]+)/\\2-\\1/\` swaps two numbers. \`&\` is the whole match. GNU sed also has \`\\U \\L \\u \\E\` for case: \`s/^(.)/\\u\\1/\`.

**Several lines.** \`N\` appends the next line to the pattern space, \`D\`/\`P\` work on the first line, \`H\`/\`G\` use the hold space. \`:a; N; $!ba; s/\\n/,/g\` joins all lines.

**Tips.** Use another delimiter when the pattern has slashes: \`s|/usr|/opt|\`. A sed script file can hold one command per line; run it with \`sed -f script.sed\`.`,
  },
  {
    id: "awk", short: "awk", title: "awk: fields, patterns and arrays", weeks: "Week 9",
    md: `
awk splits each line into fields \`$1 $2 ...\` (\`$0\` is the whole line, \`NF\` the field count, \`NR\` the line number). A program is a list of \`pattern { action }\` pairs.

\`\`\`awk
BEGIN { FS = ","; OFS = "\\t" }           # runs once before input
$3 > 50 { print $1, $3 }                 # pattern then action
/error/ { n++ }                          # regex pattern
END { print n + 0, "errors" }            # runs once after input
\`\`\`

- Set the separator with \`-F,\` or \`FS\`. Default splits on runs of blanks.
- \`NR==1\` first line, \`NR>1\` skip a header, \`FNR\` line number per file.
- **Associative arrays:** \`count[$1]++\` then \`for (k in count) print k, count[k]\`. Great for group-by, sums and unique values: \`!seen[$0]++\` prints each line the first time it appears.
- Strings: \`length(s)\`, \`substr(s, start, len)\`, \`index\`, \`split(s, arr, sep)\`, \`sub(/re/, "x")\`, \`gsub\`, \`toupper\`, \`tolower\`, \`sprintf("%.2f", x)\`.
- \`printf "%-10s %5.1f\\n", $1, $2\` formats output.
- Variables from the shell: \`awk -v n="$n" '$2 > n'\`.
- Order of keys in \`for (k in a)\` is not defined. gawk can sort: \`n = asorti(a, keys)\` or \`PROCINFO["sorted_in"] = "@ind_str_asc"\`.
- CSV with quoted commas: gawk's \`FPAT\` (for example \`FPAT = "([^,]+)|(\\"[^\\"]+\\")"\`).`,
  },
  {
    id: "exam", short: "Exam habits", title: "Exam habits", weeks: "All weeks",
    md: `
1. **Read the exact output format.** Spaces, trailing newline, ordering and "print nothing else" decide the tests.
2. **Try your own input** (box on each problem) with an empty file, one line, and the largest case you can imagine.
3. **Tests compare stdout only.** Send debug output to stderr (\`>&2\`) or remove it.
4. **Locale matters for sorting.** If order is part of the answer, think about \`sort\` and case.
5. **Prefer simple tools.** If \`cut\`, \`grep -o\`, \`sort | uniq -c\` do the job, use them before sed or awk. The week of the problem tells you which tools you have been taught.
6. **Quote variables** and use \`"$@"\`.
7. **Test with a pipe**, for example \`printf 'a b\\nc d\\n' | ./script.sh\`.
8. When stuck, solve the smallest case first, then generalise.`,
  },
];
