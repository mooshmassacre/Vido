// Textos do app em cada idioma. A chave é o texto em português; as traduções ficam ao lado.
// Pra acrescentar um idioma: um caso novo em Idioma, uma coluna nova em cada linha de TRADUCOES
// e um bloco novo em textosDaPagina().
//
// Qual idioma usar: o que a pessoa escolheu nos Ajustes do app (Idioma) ou, no Automático, o do Mac
// (Ajustes do Sistema > Geral > Idioma e Região). Mac em português mostra português, em espanhol mostra
// espanhol e, em qualquer outro idioma, inglês. O site do YouTube dentro do app segue o idioma da conta dele.
import Foundation

enum Idioma: String, CaseIterable {
  case pt, en, es
  var nome: String {
    switch self {
    case .pt: return "Português"
    case .en: return "English"
    case .es: return "Español"
    }
  }
}

// "auto", "pt", "en" ou "es", salvo nos ajustes
var escolhaDeIdioma: String { UserDefaults.standard.string(forKey: "idioma") ?? "auto" }

var idiomaAtual: Idioma {
  if let i = Idioma(rawValue: escolhaDeIdioma) { return i }
  let doMac = Locale.preferredLanguages.first?.lowercased() ?? "en"
  if doMac.hasPrefix("pt") { return .pt }
  if doMac.hasPrefix("es") { return .es }
  return .en
}

// tr("Inscrições") devolve o texto no idioma atual; sem tradução, devolve o próprio português
func tr(_ pt: String) -> String {
  switch idiomaAtual {
  case .pt: return pt
  case .en: return TRADUCOES[pt]?.en ?? pt
  case .es: return TRADUCOES[pt]?.es ?? pt
  }
}

let TRADUCOES: [String: (en: String, es: String)] = [
  // abas
  "Inscrições": ("Subscriptions", "Suscripciones"),
  "Assistir mais tarde": ("Watch later", "Ver más tarde"),
  "Indicações": ("Recommended", "Recomendados"),
  "Histórico": ("History", "Historial"),
  "Playlists": ("Playlists", "Listas"),
  "Canais": ("Channels", "Canales"),
  "Música": ("Music", "Música"),
  "Inscrições fica sempre na barra": ("Subscriptions always stays in the bar", "Suscripciones siempre queda en la barra"),

  // barra de cima
  "Voltar": ("Back", "Atrás"),
  "Avançar": ("Forward", "Adelante"),
  "Navegar": ("Navigate", "Navegar"),
  "Seções": ("Sections", "Secciones"),
  "Buscar no YouTube": ("Search YouTube", "Buscar en YouTube"),
  "Tema": ("Theme", "Tema"),
  "Voltar ao topo": ("Back to top", "Volver arriba"),
  "Curtir vídeo": ("Like video", "Me gusta el video"),
  "Curtido": ("Liked", "Te gusta"),
  "Curtida removida": ("Like removed", "Ya no te gusta"),
  "PiP automático ao trocar de app": ("Auto Picture-in-Picture when switching apps", "PiP automático al cambiar de app"),
  "Alternar modo claro e escuro": ("Switch between light and dark mode", "Cambiar entre modo claro y oscuro"),
  "Conta": ("Account", "Cuenta"),

  // menu da conta
  "Conta do YouTube": ("YouTube account", "Cuenta de YouTube"),
  "Entrar na conta do Google": ("Sign in with Google", "Iniciar sesión con Google"),
  "Trocar de conta": ("Switch account", "Cambiar de cuenta"),
  "Notificações": ("Notifications", "Notificaciones"),
  "Configurações do YouTube": ("YouTube settings", "Configuración de YouTube"),
  "Sair da conta": ("Sign out", "Cerrar sesión"),

  // ajustes do app
  "Ajustes do app": ("App settings", "Ajustes de la app"),
  "Abas na barra": ("Tabs in the bar", "Pestañas en la barra"),
  "Escuro": ("Dark", "Oscuro"),
  "Claro": ("Light", "Claro"),
  "Recomendações ao lado dos comentários": ("Recommendations next to comments", "Recomendaciones junto a los comentarios"),
  "Tamanho: %d%%": ("Size: %d%%", "Tamaño: %d%%"),
  "Aumentar": ("Zoom In", "Ampliar"),
  "Diminuir": ("Zoom Out", "Reducir"),
  "Tamanho normal": ("Actual Size", "Tamaño real"),
  "Tamanho da interface": ("Interface size", "Tamaño de la interfaz"),
  "Desligado (carrega ao clicar)": ("Off (loads when clicked)", "Desactivado (carga al hacer clic)"),
  "Principais": ("Main tabs", "Principales"),
  "e": ("and", "y"),
  "Todas as abas": ("All tabs", "Todas las pestañas"),
  "Cada aba carregada usa uns 400 a 650 MB de memória": ("Each loaded tab uses about 400 to 650 MB of memory", "Cada pestaña cargada usa unos 400 a 650 MB de memoria"),
  "Pré-carregar abas": ("Preload tabs", "Precargar pestañas"),
  "Idioma": ("Language", "Idioma"),
  "Automático (do Mac)": ("Automatic (Mac language)", "Automático (idioma del Mac)"),

  // menus de cima
  "Sobre o Vido": ("About Vido", "Acerca de Vido"),
  "Ocultar Vido": ("Hide Vido", "Ocultar Vido"),
  "Ocultar Outros": ("Hide Others", "Ocultar otros"),
  "Encerrar Vido": ("Quit Vido", "Salir de Vido"),
  "Editar": ("Edit", "Edición"),
  "Desfazer": ("Undo", "Deshacer"),
  "Refazer": ("Redo", "Rehacer"),
  "Recortar": ("Cut", "Cortar"),
  "Copiar": ("Copy", "Copiar"),
  "Colar": ("Paste", "Pegar"),
  "Selecionar Tudo": ("Select All", "Seleccionar todo"),
  "Visualizar": ("View", "Visualización"),
  "Abas na Barra": ("Tabs in Bar", "Pestañas en la barra"),
  "Tamanho Real": ("Actual Size", "Tamaño real"),
  "Recarregar": ("Reload", "Volver a cargar"),
  "Tela Cheia": ("Enter Full Screen", "Pantalla completa"),
  "Janela": ("Window", "Ventana"),
  "Minimizar": ("Minimize", "Minimizar"),
  "Zoom": ("Zoom", "Zoom"),
]

// textos que aparecem dentro da página ("A seguir"), entregues ao tela.js
func textosDaPagina() -> [String: String] {
  switch idiomaAtual {
  case .pt: return ["aSeguir": "A seguir", "desinscrever": "Cancelar inscrição", "desinscrito": "Inscrição cancelada:", "falhou": "Não deu pra cancelar a inscrição"]
  case .en: return ["aSeguir": "Up next", "desinscrever": "Unsubscribe", "desinscrito": "Unsubscribed from", "falhou": "Couldn't unsubscribe"]
  case .es: return ["aSeguir": "A continuación", "desinscrever": "Anular suscripción", "desinscrito": "Suscripción anulada:", "falhou": "No se pudo anular la suscripción"]
  }
}
