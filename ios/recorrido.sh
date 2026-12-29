#!/bin/bash
# Juega una partida completa en un iPhone simulado y guarda una captura de cada pantalla.
# Uso: recorrido.sh "iPhone 17 Pro" ruta/Sabichoso.app carpeta robots|gente
set -u
UDID=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
d=[x for l in json.load(sys.stdin)['devices'].values() for x in l]
n=[x['udid'] for x in d if x['name']==sys.argv[1]]
print(n[-1] if n else '')" "$1")
[ -n "$UDID" ] || UDID=$(xcrun simctl create "$1" "$1")
mkdir -p "$3"; touch "$3/consola.txt"
xcrun simctl bootstatus "$UDID" -b
xcrun simctl status_bar "$UDID" override --time 9:41 --batteryState charged --batteryLevel 100
xcrun simctl install "$UDID" "$2"
# La primera captura de un simulador recién encendido tarda mucho: que no sea una de las buenas.
xcrun simctl io "$UDID" screenshot --type=jpeg /tmp/calentar.jpg >/dev/null 2>&1
SIMCTL_CHILD_SABICHOSO_AUTO=$4 SIMCTL_CHILD_SABICHOSO_URL=http://localhost:3000 \
  xcrun simctl launch --console-pty "$UDID" app.sabichoso.juego > "$3/consola.txt" 2>&1 &
# Más abajo, cada captura tiene 8 segundos: a veces se atascan y se perderían las demás pantallas.
hechas=0; n=0; gente=
for _ in $(seq 1 2700); do
  if [ "$4" = gente ] && [ -z "$gente" ]; then
    codigo=$(grep '^CODIGO' "$3/consola.txt" | tr -d '\r' | cut -d' ' -f2)
    if [ -n "$codigo" ]; then gente=1; npx tsx ios/pruebas/gente.mts "$codigo" > "$3/gente.txt" 2>&1 & fi
  fi
  total=$(grep -c '^PILOTO' "$3/consola.txt")
  if [ "$total" -gt "$hechas" ]; then
    hechas=$total
    que=$(grep '^PILOTO' "$3/consola.txt" | tail -1 | tr -d '\r' | cut -d' ' -f2-)
    case "$que" in FIN|ERROR*) echo "$que"; break;; esac
    n=$((n+1)); perl -e 'alarm 8; exec @ARGV' xcrun simctl io "$UDID" screenshot --type=jpeg "$3/$(printf %02d $n)-$que.jpg" >/dev/null 2>&1
  fi
  sleep 0.2
done
grep -q '^PILOTO FIN' "$3/consola.txt"
