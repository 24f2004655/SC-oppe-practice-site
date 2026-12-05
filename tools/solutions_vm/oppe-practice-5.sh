#!/bin/bash
if grep -qwE 'System|Commands'; then echo 0; else echo 1; fi
