#!/bin/bash
parent-of-parent() {
  dirname "$(dirname "$1")"
}
