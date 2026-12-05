#!/usr/bin/env bash
while read -r line; do
    [[ -z $line ]] && continue
    shell=${line##*:}
    shell=${shell##*/}
    echo "${shell^^}"
done
