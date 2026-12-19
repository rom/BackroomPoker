#!/usr/bin/env bash
# Removes BackroomPoker installed by scripts/install.sh.
#
# Usage: sudo scripts/uninstall.sh [--purge] [-n]
#   --purge       also delete the configuration and TLS files
#                 (/etc/backroompoker), the data with scores and profiles
#                 (/var/lib/backroompoker), the Let's Encrypt deploy hook
#                 and the system user. Without it they are kept.
#   -n, --dry-run print what would be done
#   -h, --help    this help
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
usage() { awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "$0"; }
purge=0 dry=0
while [ $# -gt 0 ]; do
  case "$1" in
    --purge) purge=1 ;;
    -n|--dry-run) dry=1 ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; exit 2 ;;
  esac
  shift
done
run() {
  if [ "$dry" -eq 1 ]; then echo "+ $*"; else "$@"; fi
}
[ "$dry" -eq 1 ] || [ "$(id -u)" -eq 0 ] || { echo "uninstall: run as root (sudo)" >&2; exit 1; }

units=(backroompoker.service backroompoker-certs-reload.path backroompoker-certs-reload.service)
if [ -d /run/systemd/system ]; then
  run systemctl disable --now backroompoker-certs-reload.path backroompoker.service 2>/dev/null || true
fi
for u in "${units[@]}"; do run rm -f "/etc/systemd/system/$u"; done
if [ -d /run/systemd/system ]; then run systemctl daemon-reload; fi

run rm -f /usr/local/bin/backroompoker
run rm -rf /usr/local/share/doc/backroompoker

if command -v semodule >/dev/null && semodule -l 2>/dev/null | grep -qw backroompoker; then
  run "$root/deploy/selinux/build.sh" --remove
fi
if [ -f /etc/apparmor.d/usr.local.bin.backroompoker ]; then
  if command -v apparmor_parser >/dev/null; then
    run apparmor_parser -R /etc/apparmor.d/usr.local.bin.backroompoker 2>/dev/null || true
  fi
  run rm -f /etc/apparmor.d/usr.local.bin.backroompoker
fi

if [ "$purge" -eq 1 ]; then
  run rm -rf /etc/backroompoker /var/lib/backroompoker
  run rm -f /etc/letsencrypt/renewal-hooks/deploy/backroompoker.sh
  if getent passwd backroompoker >/dev/null; then run userdel backroompoker; fi
  if getent group backroompoker >/dev/null; then run groupdel backroompoker 2>/dev/null || true; fi
  echo "BackroomPoker removed, including configuration, data and the system user."
  echo "A Let's Encrypt certificate, if any, remains in /etc/letsencrypt (certbot delete --cert-name DOMAIN)."
else
  echo "BackroomPoker removed. Kept: /etc/backroompoker (configuration, TLS) and"
  echo "/var/lib/backroompoker (scores, profiles), and the user backroompoker. Use --purge to delete them."
fi
