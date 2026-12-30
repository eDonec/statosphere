what=$1; seconds=$2; slots=8; here=$PWD
node -p 'process.version + " v8 " + process.versions.v8 + " cpus " + require("os").cpus().length'
node --v8-options | grep -A1 -E '^\s+--(maglev|turbofan|sparkplug|concurrent-sparkplug) ' | grep -E 'default|--'
sudo sysctl -q -w kernel.core_pattern=/tmp/core.%p; ulimit -c unlimited
mkdir -p /tmp/out; end=$((SECONDS + seconds))
one() {
  at=/tmp/slot$1; cp -a "$here" "$at"; n=0
  while [ $SECONDS -lt $end ]; do
    n=$((n + 1)); log=/tmp/out/$1-$n.log
    if [ "$what" = test ]; then (cd "$at" && exec node --test-reporter=tap test/all-errors.test.ts) > "$log" 2>&1; code=$?
    else (cd "$at/examples/site" && exec node ../../dist/cli/main.js build) > "$log" 2>&1; code=$?; fi
    echo "$code" >> /tmp/out/codes-$1
    if [ $code -ne 0 ]; then echo "slot $1 run $n exit $code"; tail -n 5 "$log"; else rm "$log"; fi
  done
}
for i in $(seq $slots); do one "$i" & done; wait
echo "exit codes:"; cat /tmp/out/codes-* | sort | uniq -c
for core in $(ls /tmp/core.* 2>/dev/null | head -4); do echo "== $core"; gdb -batch -ex 'info threads' -ex 'bt 30' "$(which node)" "$core" 2>/dev/null | cut -c1-260 | tail -n 60; done
