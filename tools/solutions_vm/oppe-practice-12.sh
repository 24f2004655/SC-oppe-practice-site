#!/bin/bash
sed -E 's/<[^>]*>//g; s/ //g; s/,$//' | grep '^"'
