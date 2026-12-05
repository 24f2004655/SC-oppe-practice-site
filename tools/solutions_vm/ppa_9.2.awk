{
  for (i = 1; i <= NF; i++) {
    w = tolower($i); gsub(/[^a-z0-9]/, "", w)
    if (w != "" && w == prev && !(w in seen)) { seen[w] = 1; print w }
    prev = w
  }
}
