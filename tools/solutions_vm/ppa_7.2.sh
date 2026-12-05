sum=0
for h in $(cat result); do
  path=$(grep "$h" map | cut -d' ' -f2)
  v=$(grep INVESTMENT "$path" | cut -d'$' -f2)
  sum=$((sum + v))
done
echo $sum
