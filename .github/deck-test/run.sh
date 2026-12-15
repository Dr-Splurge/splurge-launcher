# No "set -e": every check reports for itself.
R=/tmp/results; mkdir -p $R; fails=0
dest="$HOME/Applications/SplurgeLauncher"; bin="$dest/splurge-launcher-bin"
say() { if eval "$2"; then echo "PASS  $1"; else echo "FAIL  $1"; fails=$((fails+1)); fi; }
ver() { node -e "console.log(JSON.parse(require('$PWD/node_modules/@electron/asar').extractFile('$dest/resources/app.asar','package.json')).version)"; }
running() { pgrep -f "^$bin" >/dev/null; }
stop() { pkill -TERM -f "^$bin"; for i in $(seq 50); do running || return; sleep 0.2; done; pkill -KILL -f "^$bin"; sleep 1; }
install() { rm -rf /tmp/x; mkdir /tmp/x; tar -xzf "$1" -C /tmp/x; bash /tmp/x/SplurgeLauncher/install.sh </dev/null >$R/install.log 2>&1; }
shot() { import -window root $R/$1.png; }
drive() { node .github/deck-test/drive.cjs "$@"; }

node .github/deck-test/server.cjs /tmp/pkg >$R/server.log 2>&1 & server=$!
sleep 1

echo "== Released v0.4.3, packed on Windows"
install /tmp/released.tar.gz; say "installs" "[ -x '$dest/splurge-launcher' ]"
"$dest/splurge-launcher" --remote-debugging-port=9333 & sleep 1
say "opens and shows the app" "drive page"; shot released; cp ~/.cache/splurge-launcher.log $R/released.log
echo "      started with: $(pgrep -af "^$bin" | head -1 | cut -c1-160)"; stop

echo "== Update, then Restart Now"
install /tmp/pkg/9.0.0/SplurgeLauncher-SteamOS.tar.gz; say "old version installed" "[ \"\$(ver)\" = 9.0.0 ]"
"$dest/splurge-launcher" --remote-debugging-port=9333 & sleep 1
say "banner appears and Update downloads" "drive update"; shot ready
checks=$(grep -c latest-steamos $R/server.log)
say "Restart Now pressed" "drive click 'Restart Now'"; sleep 12; shot restarted
say "new version in place" "[ \"\$(ver)\" = 9.0.1 ]"
say "app reopened by itself" "running"
say "reopened app loaded its page" "[ \$(grep -c latest-steamos $R/server.log) -gt $checks ]"
say "nothing left behind" "[ \"\$(ls $HOME/Applications)\" = SplurgeLauncher ]"
cp ~/.cache/splurge-launcher.log $R/restarted.log; stop

echo "== Update, then Later, then close"
install /tmp/pkg/9.0.0/SplurgeLauncher-SteamOS.tar.gz
"$dest/splurge-launcher" --remote-debugging-port=9333 & sleep 1
say "downloads again" "drive update"; say "Later pressed" "drive click Later"
say "still the old version while open" "[ \"\$(ver)\" = 9.0.0 ]"
drive close; sleep 8
say "new version after closing" "[ \"\$(ver)\" = 9.0.1 ]"; say "stays closed" "! running"
say "nothing left behind" "[ \"\$(ls $HOME/Applications)\" = SplurgeLauncher ]"

echo "== Damaged download"
install /tmp/pkg/9.0.0/SplurgeLauncher-SteamOS.tar.gz; touch /tmp/pkg/damage
"$dest/splurge-launcher" --remote-debugging-port=9333 & sleep 1
say "refused with a message" "drive damaged"; shot damaged; drive close; sleep 5
say "old version kept" "[ \"\$(ver)\" = 9.0.0 ]"

echo "== Unpacking a game"
say "Zstandard ZIP installs" "node .github/deck-test/unpack.cjs '$dest/splurge-launcher' .github/deck-test/zstd.zip"
kill $server; echo "$fails failed"; exit $fails
