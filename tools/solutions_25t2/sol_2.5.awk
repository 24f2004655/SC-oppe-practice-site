BEGIN { FS = OFS = "," }
{
    s = 0
    for (i = 1; i <= 7; i++) { s += $i; col[i] += $i }
    print $0, s / 7
    rows++
}
END {
    for (i = 1; i <= 7; i++) printf "%s%s", col[i] / rows, (i < 7 ? "," : "\n")
}
