# No "set -e": every check reports for itself.
R=/tmp/results; mkdir -p $R; fails=0
dest="$HOME/Applications/SplurgeLauncher"; bin="$dest/splurge-launcher-bin"
running() { pgrep -f "^$bin" >/dev/null; }
stop() { pkill -TERM -f "^$bin"; for i in $(seq 50); do running || return; sleep 0.2; done; pkill -KILL -f "^$bin"; sleep 1; }
game() { pgrep -af 'Splurge Recomps/.*aaaaxy' | grep -v splurge-launcher | head -1; }
# No sound card here, and some games stop without one.
printf 'pcm.!default { type null }\nctl.!default { type null }\n' >~/.asoundrc
rm -rf "$HOME/.config/game-launcher" "$HOME/Splurge Recomps" /tmp/x /tmp/key; mkdir /tmp/x "$HOME/Desktop" 2>/dev/null
tar -xzf /tmp/pkg/9.0.0/SplurgeLauncher-SteamOS.tar.gz -C /tmp/x; bash /tmp/x/SplurgeLauncher/install.sh </dev/null >$R/install2.log 2>&1

"$dest/splurge-launcher" --remote-debugging-port=9333 & node .github/deck-test/recomps.cjs all || fails=1
cp ~/.cache/splurge-launcher.log $R/recomps.log; stop
"$dest/splurge-launcher" --tv-mode --remote-debugging-port=9333 & node .github/deck-test/recomps.cjs tv || fails=1; stop

if [ -f /tmp/key ]; then
  "$dest/splurge-launcher" --recomp "$(cat /tmp/key)" & sleep 15
  g="$(game)"; if [ -n "$g" ]; then echo "PASS  shortcut starts the game: $g"; else echo "FAIL  shortcut starts the game"; fails=1; fi
  import -window root $R/recomps-shortcut.png
  pkill -TERM -f 'Splurge Recomps/.*aaaaxy'; sleep 8
  if running; then echo "FAIL  launcher closes after the game"; fails=1; else echo "PASS  launcher closes after the game"; fi
  cp ~/.cache/splurge-launcher.log $R/recomps-shortcut.log; stop
fi
exit $fails
