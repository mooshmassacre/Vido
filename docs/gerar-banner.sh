#!/usr/bin/env bash
# Regenera docs/banner.png = docs/banner.svg (lado esquerdo, Tenor Sans) + docs/tela.png (print).
# Precisa da fonte Tenor Sans instalada (docs/fontes/TenorSans-Regular.ttf) para o sips renderizar o wordmark.
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
sips -s format png "$AQUI/banner.svg" --out "$AQUI/.base.png" >/dev/null
ffmpeg -y -i "$AQUI/.base.png" -i "$AQUI/tela.png" \
  -filter_complex "[1]scale=-1:792[s];[0][s]overlay=902:18" -frames:v 1 "$AQUI/banner.png" >/dev/null 2>&1
rm -f "$AQUI/.base.png"
echo "docs/banner.png gerado."
