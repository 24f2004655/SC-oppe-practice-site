find . -mindepth 1 -maxdepth 1 -type d -perm -o=rwx -printf '%f\n' | sort
