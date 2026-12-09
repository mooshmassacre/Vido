# Assinatura e notarização — Vido

Hoje o Vido é assinado **ad-hoc** (sem conta paga), por isso o macOS mostra o aviso de "desenvolvedor não identificado" na primeira abertura. Assinar com um **Developer ID** e **notarizar** remove esse aviso — o app passa a abrir com um duplo-clique, sem o passo de "Abrir Mesmo Assim".

Precisa da conta do **Apple Developer Program** (US$ 99/ano). Tudo abaixo roda no seu Mac.

## 1. Pré-requisitos

- Conta no [Apple Developer Program](https://developer.apple.com/programs/) (US$ 99/ano).
- Command Line Tools do Xcode: `xcode-select --install`.
- Seu **Team ID** (em [developer.apple.com → Membership](https://developer.apple.com/account)).

## 2. Criar o certificado "Developer ID Application"

No Xcode: **Settings → Accounts →** sua conta **→ Manage Certificates → + → Developer ID Application**. Ele é instalado no Keychain (login).

Confira e copie o nome exato da identidade:

```bash
security find-identity -v -p codesigning
```

Procure a linha `Developer ID Application: Seu Nome (TEAMID)` — você vai usá-la ao assinar.

## 3. Senha específica de app (para notarizar)

Em [appleid.apple.com](https://appleid.apple.com) → **Login e segurança → Senhas específicas de app**, gere uma (ex.: nome "vido-notary"). Guarde — ela só aparece uma vez.

## 4. Guardar as credenciais do notarytool (uma única vez)

```bash
xcrun notarytool store-credentials "vido-notary" \
  --apple-id "seu-email@exemplo.com" \
  --team-id "TEAMID" \
  --password "senha-especifica-de-app"
```

## 5. Assinar o app (hardened runtime)

Depois de `./montar.sh` (que gera o `Vido.app`), assine com o seu Developer ID. A notarização **exige** o *hardened runtime* (`--options runtime`):

```bash
APP="/Applications/Vido.app"        # ou o caminho do build recém-gerado
codesign --force --options runtime --timestamp \
  --sign "Developer ID Application: Seu Nome (TEAMID)" "$APP"

codesign -dvvv "$APP"               # conferir (deve mostrar o seu Developer ID + runtime)
```

> O Vido usa **WKWebView** e, por ser distribuído fora da App Store, **não** é sandbox — normalmente não precisa de *entitlements* extras. Se o conteúdo web travar sob o hardened runtime, crie um `entitlements.plist` com `com.apple.security.cs.allow-jit` (valor `true`) e acrescente `--entitlements entitlements.plist` ao `codesign`.

## 6. Notarizar

```bash
ditto -c -k --keepParent "$APP" /tmp/Vido-notar.zip
xcrun notarytool submit /tmp/Vido-notar.zip --keychain-profile "vido-notary" --wait
```

Espere `status: Accepted`. Se der `Invalid`, veja o motivo:

```bash
xcrun notarytool log <id-do-envio> --keychain-profile "vido-notary"
```

## 7. Grampear (staple) e empacotar

O *staple* cola o "selo" de notarização no app, pra funcionar até offline:

```bash
xcrun stapler staple "$APP"
ditto -c -k --keepParent "$APP" dist/Vido-<versão>.zip
```

## 8. Verificar

```bash
spctl -a -vvv -t install "$APP"
```

Deve terminar com `source=Notarized Developer ID` e `accepted`. Pronto — esse `.zip` pode ir numa release e instala **sem** o aviso do Gatekeeper.

## Automação (opcional)

Dá para juntar os passos 5–8 num `notarizar.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
APP="${1:-/Applications/Vido.app}"
: "${IDENTIDADE:?defina IDENTIDADE=\"Developer ID Application: Nome (TEAMID)\"}"
PERFIL="${PERFIL:-vido-notary}"
codesign --force --options runtime --timestamp --sign "$IDENTIDADE" "$APP"
ditto -c -k --keepParent "$APP" /tmp/Vido-notar.zip
xcrun notarytool submit /tmp/Vido-notar.zip --keychain-profile "$PERFIL" --wait
xcrun stapler staple "$APP"
echo "OK — assinado, notarizado e grampeado: $APP"
```

Uso: `./montar.sh && IDENTIDADE="Developer ID Application: Seu Nome (TEAMID)" ./notarizar.sh`.

## CI (opcional, mais avançado)

Dá para notarizar no GitHub Actions, mas exige guardar como *secrets*: o certificado exportado (`.p12` em base64), a senha do `.p12`, o Apple ID, o Team ID e a senha específica de app. É mais trabalhoso; para começar, o caminho manual no seu Mac é o mais simples.

---

Depois de notarizar, o próximo passo do [roadmap](../README.md#roadmap) ("App assinado e notarizado") pode ser marcado como entregue.
