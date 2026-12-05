i=0
for arg in "$@"; do
  i=$((i + 1))
  if [ $((i % 2)) -eq 1 ]; then
    echo -n "$arg "
  fi
done
echo
