#!/bin/bash
grep -v '^[[:space:]]*$' | grep -v -c -iwE 'a|an|the'
