#!/usr/bin/env bash
read -r line
line=${line//[\[\]]/}
IFS=, read -ra nums <<< "$line"
sum=0
for n in "${nums[@]}"; do
    (( n < 0 )) && n=$(( -n ))
    (( sum += n ))
done
echo "$sum"
