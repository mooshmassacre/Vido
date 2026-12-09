#!/usr/bin/env bash
# Regenera docs/banner.png a partir de docs/banner.svg (lado esquerdo) + docs/inscricoes.png (tela do app).
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
sips -s format png "$AQUI/banner.svg" --out "$AQUI/.banner-base.png" >/dev/null
ffmpeg -y -i "$AQUI/.banner-base.png" -i "$AQUI/inscricoes.png" \
  -filter_complex "[1]scale=-1:748[s];[0][s]overlay=902:66" -frames:v 1 "$AQUI/banner.png" >/dev/null 2>&1
rm -f "$AQUI/.banner-base.png"
echo "docs/banner.png gerado."
