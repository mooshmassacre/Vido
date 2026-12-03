#!/bin/zsh
# Atualiza a receita do Homebrew (repositório homebrew-brisa) pra versão do Info.plist.
# Rodar depois de publicar a versão no GitHub (gh release create ...), com o zip em dist/.
#   ./homebrew.sh            atualiza, salva e envia a receita
#   TAP=/caminho ./homebrew.sh   se o homebrew-brisa não estiver ao lado desta pasta
set -e
AQUI="$(cd "$(dirname "$0")" && pwd)"
TAP="${TAP:-$AQUI/../homebrew-brisa}"
VERSAO=$(/usr/libexec/PlistBuddy -c "Print CFBundleShortVersionString" "$AQUI/Info.plist")
ZIP="$AQUI/dist/Brisa-$VERSAO.zip"
[ -f "$ZIP" ] || { echo "Falta o $ZIP: rode ./montar.sh --pacote e publique a versão antes."; exit 1; }
# a receita usa o zip publicado: confere que o do GitHub é o mesmo daqui
NO_AR=$(curl -sL "https://github.com/pinhoco/Brisa/releases/download/v$VERSAO/Brisa-$VERSAO.zip" | shasum -a 256 | cut -d' ' -f1)
AQUI_SHA=$(shasum -a 256 "$ZIP" | cut -d' ' -f1)
[ "$NO_AR" = "$AQUI_SHA" ] || { echo "O zip da versão $VERSAO no GitHub não é igual ao de dist/ (ou ainda não foi publicado)."; exit 1; }
RECEITA="$TAP/Casks/brisa.rb"
sed -i '' -E "s/^  version \".*\"/  version \"$VERSAO\"/; s/^  sha256 \".*\"/  sha256 \"$AQUI_SHA\"/" "$RECEITA"
cd "$TAP"
if git diff --quiet; then echo "A receita já está na versão $VERSAO."; exit 0; fi
git commit -q -am "Brisa $VERSAO" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push -q
echo "Receita do Homebrew atualizada pra $VERSAO."
