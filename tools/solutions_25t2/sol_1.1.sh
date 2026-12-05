#!/usr/bin/env bash
while read -r line; do
    [[ -z $line ]] && continue
    user=${line%%:*}
    echo "${user,,}"
done
