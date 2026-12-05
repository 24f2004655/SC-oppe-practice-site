grep -E 'login\[.*session opened for user guest by' myauth.log | tail -n 1 | cut -c1-15
