#!/bin/bash
grep -oE '<a [^>]*href="[^"]*"' | sed -E 's/.*href="([^"]*)"/\1/'
