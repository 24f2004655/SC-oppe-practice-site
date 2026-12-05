#!/bin/bash
if [ -f run.sh ] && bash run.sh >/dev/null 2>&1; then
  echo SUCCESS
else
  echo FAIL
fi
