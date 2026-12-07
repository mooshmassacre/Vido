<p align="center">
  <img src="docs/banner.png" alt="Brisa: um jeito calmo de assistir YouTube no Mac" width="100%">
</p>

<h1 align="center">Brisa</h1>

<p align="center"><b>Um feed realmente seu. Focado nos conteúdos que você se inscreveu pra assistir.</b></p>

<p align="center">Inscrições primeiro · Sem Shorts · Sem anúncios · Modo cinema · Picture-in-Picture · YouTube Music</p>

<p align="center">
  <img alt="macOS 13+" src="https://img.shields.io/badge/macOS-13%2B-16191d?style=for-the-badge&logo=apple&logoColor=white&labelColor=3a3f45">
  <img alt="Versão 1.3.0" src="https://img.shields.io/badge/vers%C3%A3o-1.3.0-3a8fb7?style=for-the-badge&labelColor=3a3f45">
  <img alt="Apple Silicon e Intel" src="https://img.shields.io/badge/Apple%20Silicon%20%2B%20Intel-universal-6aa889?style=for-the-badge&labelColor=3a3f45">
  <img alt="Licença MIT" src="https://img.shields.io/badge/licen%C3%A7a-MIT-e8eef2?style=for-the-badge&labelColor=3a3f45">
</p>

<p align="center">
  <a href="#instalar"><b>Instalar</b></a> ·
  <a href="#o-que-ele-faz">Recursos</a> ·
  <a href="#atalhos">Atalhos</a> ·
  <a href="#ajustes">Ajustes</a> ·
  <a href="#como-é-feito-pra-quem-quer-mexer">Como é feito</a> ·
  <a href="https://github.com/mooshmassacre/Brisa/releases">Versões</a>
</p>

---

![O Brisa aberto nas Inscrições: grade com os vídeos mais novos dos canais assinados](docs/inscricoes.png)

O Brisa é um app nativo do macOS que abre o YouTube numa janela limpa, no estilo dos apps da Apple: a página inicial é o feed das suas inscrições, os Shorts não aparecem e o vídeo ganha espaço. No macOS 26, a barra de cima usa o Liquid Glass do sistema.

> O Brisa não é afiliado ao YouTube nem ao Google. YouTube é marca do Google LLC. O app mostra o site do YouTube, com a sua conta, dentro de uma janela própria.

## O que ele faz

- **Seu feed primeiro.** O app já abre nos vídeos dos canais que você assina, em ordem de data, do mais novo pro mais antigo, sem a seção "Mais relevantes" no meio.
- **Sem Shorts.** Eles somem das listas, das buscas e dos canais. Link de Short abre como vídeo normal.
- **Abas na barra de cima, num menu retrátil:** Inscrições, Assistir mais tarde, Indicações (a página inicial do YouTube), Histórico, Playlists, Canais e Música. A barra mostra só o botão **Menu**; um clique abre todas as abas com animação, e o menu se recolhe ao escolher uma, ao clicar fora ou depois de 6 segundos. Dá pra esconder as abas que você não usa.
- **YouTube Music numa aba.** A aba Música abre o YouTube Music com a mesma conta, já logado. A música continua tocando enquanto você navega pelas outras abas, e a busca da barra procura no Music quando ele está aberto.
- **Página do vídeo arejada:** player de borda a borda, no formato do vídeo, com descrição e comentários embaixo e as recomendações ao lado. As recomendações podem ser desligadas, pra ficar só o player e os comentários.
- **Modo cinema** (⌘⇧C): só o vídeo na janela, com controles em vidro que somem sozinhos. O Esc não tira do modo cinema (no máximo sai da tela cheia), e o player nunca mais volta com um vazio em cima.
- **Picture-in-Picture** (⌘P): o vídeo flutua sobre as outras janelas, com o botão de PiP do próprio macOS na barra. ⌘P de novo traz de volta.
- **Sem anúncios.** O anúncio é tirado da resposta do player antes de ser servido. Se algum escapar, ele fica invisível e mudo, é pulado na hora (inclusive com um clique de verdade no botão Pular) e, no pior caso, aparece só um instante de tela preta.
- **Qualidade máxima automática:** com conexão de 100 Mbps ou mais (medida pelo próprio player), o vídeo fica travado na maior qualidade disponível (4K, 1440p, 1080p…). Abaixo disso, fica no automático do YouTube.
- **Grade que se adapta à janela:** de 1 a 6 colunas, conforme a largura.
- **Tema claro e escuro**, e **zoom da interface** com ⌘+ e ⌘−.
- **Português, inglês e espanhol.** O app segue o idioma do Mac. Nos ajustes dá pra escolher outro, e aí os botões do YouTube e do YouTube Music mudam junto.
- **Pré-carregamento das abas** (opcional): as abas carregam por trás e a troca fica instantânea. Cada aba carregada usa uns 400 a 650 MB de memória, por isso vem desligado.
- **Sua conta fica no seu Mac.** O login é feito com a sua conta do Google, dentro do app, e fica salvo só no seu computador. O Brisa não coleta nem envia dado nenhum.

## Instalar

Precisa de macOS 13 (Ventura) ou mais novo. Funciona em Mac com chip Apple e com Intel.

> Este é um fork do [Brisa original](https://github.com/pinhoco/Brisa). O ad blocker, o Picture-in-Picture, a qualidade máxima, o menu retrátil e as correções do modo cinema só existem aqui: pra tê-los, baixe o app nas versões deste fork ou monte a partir deste repositório.

### Baixar o app pronto (este fork)

1. Baixe o `Brisa-<versão>.zip` nas [versões deste fork](https://github.com/mooshmassacre/Brisa/releases).
2. Abra o zip e arraste o **Brisa** pra pasta **Aplicativos**.
3. Na primeira vez, o macOS avisa que o app é de um desenvolvedor não identificado (o app não tem a assinatura paga da Apple). Pra liberar: tente abrir o app uma vez, depois vá em **Ajustes do Sistema > Privacidade e Segurança** e clique em **Abrir Mesmo Assim**. Ou pelo Terminal:

```bash
xattr -dr com.apple.quarantine /Applications/Brisa.app
```

### Montar a partir do código (este fork)

Precisa das ferramentas de linha de comando do Xcode (`xcode-select --install`).

```bash
git clone https://github.com/mooshmassacre/Brisa.git
cd Brisa
./montar.sh
```

O app é montado, instalado em `/Applications` e aberto. App montado no próprio Mac não passa pelo aviso do macOS de desenvolvedor não identificado.

Pra atualizar depois, dentro da pasta:

```bash
git pull
./montar.sh
```

### Versão original (sem as mudanças deste fork)

Pelo Homebrew:

```bash
brew tap pinhoco/brisa
brew trust --cask pinhoco/brisa/brisa
brew install --cask brisa
```

Ou baixe o `Brisa-<versão>.zip` nas [versões do original](https://github.com/pinhoco/Brisa/releases) e arraste o **Brisa** pra **Aplicativos**. Na primeira vez, o macOS avisa que o app é de um desenvolvedor não identificado: tente abrir uma vez, depois vá em **Ajustes do Sistema > Privacidade e Segurança** e clique em **Abrir Mesmo Assim** (ou rode `xattr -dr com.apple.quarantine /Applications/Brisa.app`).

## Atalhos

| Atalho | O que faz |
|---|---|
| ⌘1 a ⌘7 | Abre as abas, na ordem da barra |
| ⌘F ou ⌘L | Busca |
| ⌘[ e ⌘] | Voltar e avançar |
| ⌘R | Recarregar |
| ⌘P | Picture-in-Picture (vídeo flutuante); de novo, volta pra janela |
| ⌘⇧C | Modo cinema |
| ⌘+ ⌘− ⌘0 | Aumentar, diminuir e voltar o tamanho da interface |
| ⌃⌘F | Tela cheia |

No modo cinema: espaço ou K pausa, ← e → (ou J e L) pulam 10 segundos, clique duplo põe em tela cheia e Esc só sai da tela cheia. Pra sair do modo cinema, ⌘⇧C ou o botão de sair nos controles.

## Ajustes

No botão da sua foto, no canto direito da barra, ficam os **Ajustes do app**: abas na barra, tema, idioma, recomendações ao lado dos comentários, tamanho da interface e pré-carregamento das abas.

## Como é feito (pra quem quer mexer)

- `fonte/main.swift`: a janela, a barra de cima, os menus, uma página por aba e o pré-carregamento.
- `fonte/Textos.swift`: os textos do app em português, inglês e espanhol. Pra traduzir pra outro idioma, é só acrescentar uma coluna.
- `web/estilo.css`: o visual que vai por cima do YouTube.
- `web/tela.js`: as regras dentro da página (sem Shorts, modo teatro, modo cinema, troca de tema, qualidade máxima).
- `web/adblock.js`: o bloqueador de anúncios.
- `montar.sh`: compila pra Intel e Apple Silicon e instala. Com `--pacote`, gera o `.zip` em `dist/`.
- `homebrew.sh`: depois de publicar uma versão, atualiza a receita do Homebrew (repositório `homebrew-brisa`).

O YouTube muda o site de tempos em tempos. Quando algo quebrar, quase sempre o conserto é no `estilo.css` ou no `tela.js`.

Pra testar sem mexer na tela, abra o app com `open --env YT_DEPURAR=<pasta> /Applications/Brisa.app`. Nessa pasta, um `comando.js` roda na página e a resposta vai pra `resultado.txt`, um arquivo vazio `foto` vira `foto.png` da página, e `ir.txt` abre o endereço escrito nele.

## Licença

[MIT](LICENSE). Use, copie e modifique à vontade.

---

### In English

Brisa (Portuguese for "breeze") is a calm, minimal, native macOS app for watching YouTube, with a YouTube Music tab. A feed that's truly yours, focused on the channels you subscribed to: it opens on your Subscriptions feed, hides Shorts, gives videos a clean edge-to-edge player, blocks ads, supports Picture-in-Picture (⌘P), picks the highest video quality on fast connections and uses the system's Liquid Glass toolbar on macOS 26. Available in English, Portuguese and Spanish: it follows your Mac's language, and you can pick another one in the app settings (YouTube's own buttons switch too). Your Google login stays on your Mac; the app collects nothing. Requires macOS 13 or later (Apple Silicon and Intel). This is a fork of [pinhoco/Brisa](https://github.com/pinhoco/Brisa); to get this fork's features, download the zip from this fork's Releases or build it: `git clone https://github.com/mooshmassacre/Brisa.git && cd Brisa && ./montar.sh`. Homebrew and the Releases zip install the original version. Not affiliated with YouTube or Google. MIT license.
