#!/bin/bash
grep -v '^ *[0-9]* l' | sort -n -u -k1,1
