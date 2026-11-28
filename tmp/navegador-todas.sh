#!/usr/bin/env bash
# roda o teste de navegador em 4 pedaços paralelos
set -uo pipefail
cd "$(dirname "$0")/.."
rm -f /tmp/nav-*.log
ls *.html | sort > /tmp/nav-lista.txt
linhas=$(wc -l < /tmp/nav-lista.txt)
tam=$(( (linhas + 3) / 4 ))
split -l "$tam" -d /tmp/nav-lista.txt /tmp/nav-parte-
for parte in /tmp/nav-parte-*; do
  (xargs -a "$parte" -r node tools/testar-navegador.js > "/tmp/nav-$(basename "$parte").log" 2>&1; echo "FIM rc=$?" >> "/tmp/nav-$(basename "$parte").log") &
done
wait
grep -h "^1 página\|página(s)\|FIM\|com problema" /tmp/nav-parte-*.log 2>/dev/null | tail -20
