grep -E 'su: \(to [a-z0-9]+\) student ' myauth.log | cut -d' ' -f7 | tr -d ')'
