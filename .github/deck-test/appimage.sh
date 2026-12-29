# The single file for Steam Deck, as made on Windows. No "set -e": every check reports for itself.
R=/tmp/results; mkdir -p $R "$HOME/Downloads folder"; fails=0
dest="$HOME/Applications/SplurgeLauncher"; bin="$dest/splurge-launcher-bin"; file="$HOME/Downloads folder/SplurgeLauncher-SteamDeck.AppImage"
say() { if eval "$2"; then echo "PASS  $1"; else echo "FAIL  $1"; fails=$((fails+1)); fi; }
running() { pgrep -f "^$bin" >/dev/null; }
stop() { pkill -TERM -f "^$bin"; for i in $(seq 50); do running || return; sleep 0.2; done; pkill -KILL -f "^$bin"; sleep 1; }
open() { "$file" --remote-debugging-port=9333 >$R/$1.log 2>&1 & node .github/deck-test/drive.cjs page; }
cp /tmp/appimage/*.AppImage "$file"; chmod +x "$file"   # the desktop does the chmod after its question
steam="$HOME/.local/share/Steam"; mkdir -p "$steam/userdata/123/config" "$steam/steamapps" ~/.steam; ln -sfn "$steam" ~/.steam/steam; ln -sfn "$steam" ~/.steam/root
want="$(node -p "require('./package.json').version")"

echo "== First time"; start=$(date +%s)
"$file" --remote-debugging-port=9333 >$R/first.log 2>&1 & sleep 1.2; import -window root $R/installing.png
say "installs and opens by itself" "node .github/deck-test/drive.cjs page"; echo "      took $(( $(date +%s) - start ))s"; import -window root $R/installed.png
say "right version" "[ \"\$(cat $dest/splurge-version)\" = $want ]"
say "in the app menu" "grep -q '$dest/splurge-launcher' ~/.local/share/applications/splurge-launcher.desktop"
say "in the Steam library" "grep -aq '$dest/splurge-launcher' '$steam/userdata/123/config/shortcuts.vdf'"
say "runs the installed copy" "running"
say "app doesn't think it is the download" "! tr '\\0' '\\n' </proc/\$(pgrep -f '^$bin' | head -1)/environ | grep -E '^(APPIMAGE|APPDIR|ARGV0|OWD)='"
say "nothing left behind" "[ \"\$(ls $HOME/Applications)\" = SplurgeLauncher ]"
cat ~/.cache/splurge-launcher-install.log

echo "== Opened again"; touch "$dest/marker"
timeout 20 "$file" >/dev/null 2>&1; say "while it is open: the open one stays" "running && [ -e $dest/marker ]"; stop
say "after closing: just opens" "open again && [ -e $dest/marker ]"; stop
echo 99.0.0 >"$dest/splurge-version"; say "newer version installed: kept" "open newer && [ -e $dest/marker ]"; stop
echo 0.0.9 >"$dest/splurge-version"; say "older version installed: replaced" "open older && [ ! -e $dest/marker ] && [ \"\$(cat $dest/splurge-version)\" = $want ]"; stop
rm "$dest/splurge-version"; touch "$dest/marker"; say "v0.6.0 or before installed: replaced" "open unknown && [ ! -e $dest/marker ]"; stop
say "still in Steam once" "[ \$(grep -ao '$dest/splurge-launcher' '$steam/userdata/123/config/shortcuts.vdf' | wc -l) = 1 ]"

echo "== Can't install"; echo 0.0.9 >"$dest/splurge-version"; chmod 555 "$HOME/Applications"
"$file" >$R/fail.log 2>&1 & sleep 5; import -window root $R/cant-install.png
say "says so" "pgrep -af 'zenity --error'"; pkill zenity; chmod 755 "$HOME/Applications"
say "old copy still there" "[ -x '$dest/splurge-launcher' ] && ! running"
echo "$fails failed"; exit $fails
