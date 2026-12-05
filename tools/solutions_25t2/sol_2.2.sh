#!/usr/bin/env bash
read -r line
a=${line%%+*}
b=${line##*+}
a=${a//[\[\]]/}
b=${b//[\[\]]/}
IFS=, read -ra x <<< "$a"
IFS=, read -ra y <<< "$b"
out=()
for i in "${!x[@]}"; do
    out+=( $(( x[i] + y[i] )) )
done
( IFS=,; echo "[${out[*]}]" )
