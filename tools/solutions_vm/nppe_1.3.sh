#!/bin/bash
read -r s
if [[ ! $s =~ ^[0-9a-fA-F]+$ ]]; then echo "Not Found"; exit; fi
h=$s
for i in {1..10}; do
  h=$(echo "$h" | sha1sum | cut -d' ' -f1)
  echo "$i: $h"
  [[ ${h,,} == *"${s,,}"* ]] && exit
done
echo "Not Found"
