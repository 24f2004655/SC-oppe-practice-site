BEGIN { FS = OFS = "," }
{ id[NR] = $1; name[NR] = $2; cnt[$3]++ }
END { for (i = 1; i <= NR; i++) print id[i], name[i], cnt[id[i]] + 0 }
