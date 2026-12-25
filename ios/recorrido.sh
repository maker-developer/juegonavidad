#!/bin/bash
# Juega una partida completa en un iPhone simulado y guarda una captura de cada pantalla.
# Uso: recorrido.sh "iPhone 17 Pro" ruta/Sabichoso.app carpeta
set -u
UDID=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
d=[x for l in json.load(sys.stdin)['devices'].values() for x in l]
n=[x['udid'] for x in d if x['name']==sys.argv[1]] or [x['udid'] for x in d if x['name'].startswith('iPhone')]
print(n[-1])" "$1")
mkdir -p "$3"
xcrun simctl bootstatus "$UDID" -b
xcrun simctl status_bar "$UDID" override --time 9:41 --batteryState charged --batteryLevel 100
xcrun simctl install "$UDID" "$2"
SIMCTL_CHILD_SABICHOSO_AUTO=1 SIMCTL_CHILD_SABICHOSO_URL=http://localhost:3000 \
  xcrun simctl launch --console-pty "$UDID" app.sabichoso.juego > "$3/consola.txt" 2>&1 &
hechas=0; n=0
for _ in $(seq 1 1000); do
  total=$(grep -c '^PILOTO' "$3/consola.txt" 2>/dev/null || true)
  if [ "${total:-0}" -gt "$hechas" ]; then
    hechas=$total
    que=$(grep '^PILOTO' "$3/consola.txt" | tail -1 | tr -d '\r' | cut -d' ' -f2-)
    case "$que" in FIN|ERROR*) echo "$que"; break;; esac
    n=$((n+1)); xcrun simctl io "$UDID" screenshot --type=jpeg "$3/$(printf %02d $n)-$que.jpg" >/dev/null 2>&1
  fi
  sleep 0.25
done
xcrun simctl spawn "$UDID" log show --last 6m --predicate 'process == "Sabichoso" AND messageType >= error' --style compact 2>/dev/null | grep -v CoreHaptics | tail -40 > "$3/errores.txt"
grep -q '^PILOTO FIN' "$3/consola.txt"
