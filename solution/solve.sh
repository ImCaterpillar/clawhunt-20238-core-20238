#!/usr/bin/env sh
set -eu
cp /solution/main.py /task/main.py
python3 -m py_compile /task/main.py
printf '%s\n' 'oracle capacity solution deployed to /task/main.py'
