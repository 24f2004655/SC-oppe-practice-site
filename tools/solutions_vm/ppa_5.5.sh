grep 'session opened for user' myauth.log | grep -E 'login\[|gdm' | cut -d' ' -f11 | sort -u
