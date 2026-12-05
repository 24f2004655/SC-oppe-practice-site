file=${@: -1}
while getopts "lwns:" opt; do
  case $opt in
    l) sed -n '$=' "$file" ;;
    w) grep -o '[^ ]\+' "$file" | sed -n '$=' ;;
    n) grep -c '^[0-9]\+$' "$file" ;;
    s) grep -c -- "$OPTARG" "$file" ;;
  esac
done
