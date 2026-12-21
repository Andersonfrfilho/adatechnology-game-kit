#!/bin/sh
# Turns the GPU daily run on, off, or runs it now (CONTRIBUTING.md, "GPU daily run").
#   sh tools/gpu/systemd/install-nightly.sh          install and enable the timer (04:30 every day)
#   sh tools/gpu/systemd/install-nightly.sh off      disable and remove it
#   sh tools/gpu/systemd/install-nightly.sh now      run it now, in the background, as the timer would
set -e
units="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
here=$(cd "$(dirname "$0")" && pwd)
# the git directory (shared by every worktree, and it works in a bare repo) is all the launcher needs, to fetch from and to add the nightly worktree to
repo=$(git -C "$here" rev-parse --path-format=absolute --git-common-dir)
case "${1:-on}" in
  off)
    systemctl --user disable --now game-kit-nightly-gpu.timer 2>/dev/null || true
    rm -f "$units/game-kit-nightly-gpu.service" "$units/game-kit-nightly-gpu.timer"
    systemctl --user daemon-reload
    echo "GPU daily run: off" ;;
  now)
    systemctl --user start --no-block game-kit-nightly-gpu.service
    echo "GPU daily run: started (journalctl --user -u game-kit-nightly-gpu -f)" ;;
  on)
    cache="${XDG_CACHE_HOME:-$HOME/.cache}/adatechnology-game-kit"
    mkdir -p "$units" "$cache"
    # the service runs this copy, which runs the nightly-gpu.mjs of origin/main: it does not depend on the checkout it was installed from
    launcher="$cache/nightly-launcher.mjs"
    cp "$here/../nightly-launcher.mjs" "$launcher"
    node_dir=$(dirname "$(command -v node)")
    sed -e "s|@REPO@|$repo|g" -e "s|@LAUNCHER@|$launcher|g" -e "s|@NODE@|$(command -v node)|g" -e "s|@NODE_PATH@|$node_dir:$(dirname "$(command -v pnpm)")|g" "$here/game-kit-nightly-gpu.service" > "$units/game-kit-nightly-gpu.service"
    cp "$here/game-kit-nightly-gpu.timer" "$units/"
    systemctl --user daemon-reload
    systemctl --user enable --now game-kit-nightly-gpu.timer
    systemctl --user list-timers game-kit-nightly-gpu.timer --no-pager ;;
  *) echo "usage: install-nightly.sh [on|off|now]" >&2; exit 2 ;;
esac
