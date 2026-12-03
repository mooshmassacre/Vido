#!/bin/zsh
# Monta o Brisa.app (Intel e Apple Silicon num app só, macOS 13 ou mais novo).
#   ./montar.sh             monta, instala em /Applications e abre
#   ./montar.sh --sem-abrir monta e instala, sem abrir
#   ./montar.sh --pacote    monta e gera dist/Brisa-<versão>.zip, sem instalar
# Precisa das ferramentas de linha de comando do Xcode (xcode-select --install).
set -e
AQUI="$(cd "$(dirname "$0")" && pwd)"
NOME="Brisa"
VERSAO=$(/usr/libexec/PlistBuddy -c "Print CFBundleShortVersionString" "$AQUI/Info.plist")
OBRA="$(mktemp -d)"
APPB="$OBRA/$NOME.app"
RES="$APPB/Contents/Resources"
mkdir -p "$APPB/Contents/MacOS" "$RES/pt-BR.lproj" "$RES/en.lproj" "$RES/es.lproj"
cp -R "$AQUI/fonte" "$AQUI/web" "$AQUI/icone.svg" "$AQUI/Info.plist" "$OBRA/"
cp "$OBRA/web/estilo.css" "$OBRA/web/tela.js" "$OBRA/web/adblock.js" "$RES/"
cp "$OBRA/Info.plist" "$APPB/Contents/Info.plist"
# uma pasta por idioma: o macOS usa pra traduzir os textos dele (menu Janela, painel Sobre)
touch "$RES/pt-BR.lproj/InfoPlist.strings" "$RES/en.lproj/InfoPlist.strings" "$RES/es.lproj/InfoPlist.strings"

# ícone
SET="$OBRA/icone.iconset"; mkdir -p "$SET"
sips -s format png "$OBRA/icone.svg" --out "$OBRA/icone-1024.png" >/dev/null
for t in 16 32 128 256 512; do
  sips -z $t $t "$OBRA/icone-1024.png" --out "$SET/icon_${t}x${t}.png" >/dev/null
  sips -z $((t*2)) $((t*2)) "$OBRA/icone-1024.png" --out "$SET/icon_${t}x${t}@2x.png" >/dev/null
done
iconutil -c icns "$SET" -o "$RES/icone.icns"

# compila pros dois processadores e junta num arquivo só
for arq in arm64 x86_64; do
  swiftc -O -swift-version 5 -target $arq-apple-macos13.0 \
    -framework AppKit -framework WebKit \
    "$OBRA"/fonte/*.swift -o "$OBRA/$NOME-$arq"
done
lipo -create "$OBRA/$NOME-arm64" "$OBRA/$NOME-x86_64" -output "$APPB/Contents/MacOS/$NOME"
codesign --force --deep --sign - -i app.brisa.mac "$APPB" >/dev/null 2>&1

if [[ "$1" == "--pacote" ]]; then
  mkdir -p "$AQUI/dist"
  rm -f "$AQUI/dist/$NOME-$VERSAO.zip"
  ditto -c -k --norsrc --noextattr --keepParent "$APPB" "$AQUI/dist/$NOME-$VERSAO.zip"
  rm -rf "$OBRA"
  echo "Pacote: $AQUI/dist/$NOME-$VERSAO.zip"
  exit 0
fi

pkill -x "$NOME" 2>/dev/null || true
rm -rf "/Applications/$NOME.app"
ditto "$APPB" "/Applications/$NOME.app"
rm -rf "$OBRA"
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "/Applications/$NOME.app"
[[ "$1" == "--sem-abrir" ]] || open "/Applications/$NOME.app"
echo "Instalado: /Applications/$NOME.app"
