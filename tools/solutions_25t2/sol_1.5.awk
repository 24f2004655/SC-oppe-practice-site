BEGIN { FS = OFS = "," }
{
    s = 0
    for (i = 1; i <= 7; i++) { s += $i; col[i] += $i }
    print $0, s
}
END {
    for (i = 1; i <= 7; i++) printf "%s%s", col[i], (i < 7 ? "," : "\n")
}
