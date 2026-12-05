#!/bin/bash
tr -d '[:punct:]' | tr 'A-Z' 'a-z' | tr ' ' '\n' | sort | uniq -c | sort -rn | sed -n '6,10p' | tr -s ' ' | cut -d' ' -f3
