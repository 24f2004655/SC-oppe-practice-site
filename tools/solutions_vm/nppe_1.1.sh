#!/bin/bash
sed 's/.*\././' | tr 'A-Z' 'a-z' | sort | uniq -c | sort -k1,1nr -k2,2r
