#!/bin/bash
awk '{
  if (match($0, /x[^*]*x/)) {
    s = substr($0, RSTART, RLENGTH); gsub(/./, "0", s)
    $0 = substr($0, 1, RSTART - 1) s substr($0, RSTART + RLENGTH)
  }
  gsub(/\*/, "x")
  print
}'
