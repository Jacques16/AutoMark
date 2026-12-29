# Execute the same on-disk launcher as the manual test and retain its exit status.
bash tests/cross.sh > reports/cross.log 2>&1
result=$?
echo "exit=$result" >> reports/cross.log
cat reports/cross.log
exit "$result"
