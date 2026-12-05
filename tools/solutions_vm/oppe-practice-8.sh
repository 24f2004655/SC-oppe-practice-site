#!/bin/bash
for f in *.jpg; do
  [ -e "$f" ] || continue
  dir=$(date -d "${f:0:8}" +%b%Y)
  mkdir -p "$dir"
  mv "$f" "$dir/"
done
