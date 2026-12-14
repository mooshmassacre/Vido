<p align="center">
  <img src="docs/banner.png" alt="Vido — YouTube no Mac, sem anúncios" width="100%">
</p>

<h1 align="center">Vido</h1>

<p align="center">YouTube no Mac, sem anúncios. Um app nativo e minimalista.</p>

<p align="center">
  <a href="https://github.com/mooshmassacre/Vido/releases/latest"><b>Baixar</b></a>
  ·
  <a href="#atalhos">Atalhos</a>
  ·
  <a href="#montar-do-código">Montar</a>
</p>

---

Um app nativo do macOS que abre o YouTube numa janela limpa: **sem anúncios**, começando pelo feed das suas inscrições, sem Shorts.

- **Sem anúncios** — removidos antes do vídeo tocar
- **Pula merchan** — trechos de patrocínio marcados no [SponsorBlock](https://sponsor.ajay.app)
- **Player na janela inteira**, na proporção do vídeo
- **Picture-in-Picture** — ⌘P, ou sozinho ao trocar de app
- **Qualidade máxima** automática em conexões rápidas
- **Sem Shorts**, feed das inscrições primeiro
- Aba do **YouTube Music**

## Instalar

1. Baixe o `Vido-<versão>.zip` em [Releases](https://github.com/mooshmassacre/Vido/releases/latest).
2. Arraste o **Vido** para **Aplicativos**.
3. Na primeira vez, libere em **Ajustes do Sistema › Privacidade e Segurança › Abrir Mesmo Assim** (o app não tem a assinatura paga da Apple).

macOS 13+ · Apple Silicon e Intel.

## Atalhos

| Atalho | Ação |
|---|---|
| ⌘P | Picture-in-Picture |
| ⌘L | Curtir / descurtir o vídeo |
| Esc | Sair do vídeo |
| ⌘1 – ⌘7 | Abas |
| ⌘F | Busca |
| ⌘R | Recarregar |
| ⌘+ ⌘− ⌘0 | Zoom da interface |
| ⌃⌘F | Tela cheia |

## Montar do código

```bash
git clone https://github.com/mooshmassacre/Vido.git
cd Vido
./montar.sh
```

## Roadmap

<p align="center">
  <img src="docs/roadmap.png" alt="Roadmap do Vido: entregue, em breve, planejado e explorando" width="100%">
</p>

## Origem

Começou como um fork do [Brisa](https://github.com/pinhoco/Brisa), de pinhoco. Licença [MIT](LICENSE).

---

**English** — Vido is a native, minimal macOS app for watching YouTube without ads: it blocks ads, opens on your Subscriptions feed, hides Shorts, and skips sponsor segments, supports Picture-in-Picture (⌘P) and like/unlike (⌘L), plus max quality on fast connections. Download from [Releases](https://github.com/mooshmassacre/Vido/releases/latest). macOS 13+, Apple Silicon and Intel. MIT.
