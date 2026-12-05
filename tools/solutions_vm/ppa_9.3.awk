{ n[FILENAME] = FNR }
END {
  for (f in n) if (n[f] > max || (n[f] == max && f < best)) { max = n[f]; best = f }
  print best
}
