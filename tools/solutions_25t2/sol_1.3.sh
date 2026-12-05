#!/usr/bin/env bash
read -r n
a=1; b=1
for (( i = 1; i <= n; i++ )); do
    row=()
    for (( j = 0; j < i; j++ )); do
        row+=( "$a" )
        t=$(( a + b )); a=$b; b=$t
    done
    echo "${row[*]}"
done
