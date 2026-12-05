#!/bin/bash
read -r n
isprime() {
  local x=$1 d
  (( x < 2 )) && return 1
  for ((d=2; d*d<=x; d++)); do (( x % d == 0 )) && return 1; done
  return 0
}
for ((p=3; 2*p+2<=n; p+=2)); do
  isprime $p && isprime $((p+2)) && echo "($p, $((p+2)))"
done
