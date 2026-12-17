const conversa = document.getElementById("conversa");
const formulario = document.getElementById("formulario");
const campo = document.getElementById("campo");
const botaoVoz = document.getElementById("voz");
const estadoVoz = document.getElementById("estado-voz");

// A senha não é mais usada no navegador: quem autentica é o cookie do aparelho.
localStorage.removeItem("evy_senha");

function rolarParaOFim() {
  conversa.scrollTop = conversa.scrollHeight;
}

function mostrar(papel, texto) {
  const balao = document.createElement("div");
  balao.className = "mensagem " + papel;
  balao.textContent = texto;
  conversa.appendChild(balao);
  rolarParaOFim();
  return balao;
}

function mostrarStatusVoz(texto) {
  estadoVoz.textContent = texto || "";
  estadoVoz.classList.toggle("ativo", Boolean(texto));
}

// ---------- Voz (fala da Evy) ----------
const vozAtivadaSalva = localStorage.getItem("evy_voz_fala") === "1";
let falaAtivada = vozAtivadaSalva;

function escolherVozPtBr() {
  const vozes = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
  return vozes.find((v) => v.lang && v.lang.toLowerCase().startsWith("pt-br"))
    || vozes.find((v) => v.lang && v.lang.toLowerCase().startsWith("pt"))
    || null;
}

function falarTexto(texto) {
  if (!falaAtivada || !("speechSynthesis" in window) || !texto) return;
  const fala = new SpeechSynthesisUtterance(texto);
  fala.lang = "pt-BR";
  const voz = escolherVozPtBr();
  if (voz) fala.voice = voz;
  fala.rate = 1;
  fala.pitch = 1;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(fala);
}

if ("speechSynthesis" in window) {
  window.speechSynthesis.onvoiceschanged = () => escolherVozPtBr();
}

function mostrarErro(texto) {
  const aviso = document.createElement("div");
  aviso.className = "erro";
  aviso.textContent = texto;
  conversa.appendChild(aviso);
  rolarParaOFim();
}

async function chamar(url, opcoes = {}) {
  const resposta = await fetch(url, {
    ...opcoes,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
  });
  if (resposta.status === 401) {
    location.href = "/parear";
    throw new Error("Aparelho não pareado.");
  }
  const dados = await resposta.json();
  if (!resposta.ok) {
    throw new Error(dados.erro || "Erro desconhecido.");
  }
  return dados;
}

// ---------- Chat ----------
// ---------- Notificações locais (APK / Capacitor) ----------
const ehAppNativo = () =>
  Boolean(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());

async function sincronizarNotificacoesLocais() {
  if (!ehAppNativo()) return;
  const LN = window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
  if (!LN) return;
  try {
    const perm = await LN.checkPermissions();
    if (perm.display !== "granted") return;

    const dados = await chamar("/api/lembretes");
    const pendentes = await LN.getPending();
    if (pendentes.notifications && pendentes.notifications.length) {
      await LN.cancel({ notifications: pendentes.notifications.map((n) => ({ id: n.id })) });
    }

    const agora = Date.now();
    const vistos = new Set();
    const agendar = (dados.lembretes || [])
      .filter((l) => !l.avisado && l.quando_ts * 1000 > agora + 2000)
      .filter((l) => {
        const base = parseInt(String(l.id).replace(/\D/g, "").slice(-8) || "0", 10);
        const id = (base % 2147483640) + 1;
        if (vistos.has(id)) return false;
        vistos.add(id);
        l._nid = id;
        return true;
      })
      .slice(0, 50)
      .map((l) => ({
        id: l._nid,
        title: "Evy",
        body: l.texto,
        schedule: { at: new Date(l.quando_ts * 1000), allowWhileIdle: true },
        channelId: "lembretes",
        smallIcon: "ic_launcher",
        extra: { lembreteId: l.id },
      }));

    if (agendar.length) await LN.schedule({ notifications: agendar });
  } catch (e) {
    console.warn("Falha ao sincronizar notificações locais:", e);
  }
}

async function configurarNotificacoesLocais() {
  if (!ehAppNativo()) return;
  const LN = window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
  if (!LN) return;
  try {
    await LN.createChannel({
      id: "lembretes",
      name: "Lembretes",
      description: "Lembretes da Evy",
      importance: 5,
      visibility: 1,
      sound: "default",
      vibration: true,
    });
  } catch (e) {
    // canal pode já existir ou plugin sem suporte a canal
  }
  try {
    const perm = await LN.checkPermissions();
    if (perm.display !== "granted") {
      await LN.requestPermissions();
    }
  } catch (e) {
    // segue; o usuário pode ativar pelo painel
  }
  await sincronizarNotificacoesLocais();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) sincronizarNotificacoesLocais();
  });
}


let assinaturaHistorico = "";

function assinatura(mensagens) {
  return JSON.stringify(mensagens.map((m) => [m.papel, m.texto]));
}

function renderizarHistorico(mensagens) {
  const pertoDoFim = conversa.scrollHeight - conversa.scrollTop - conversa.clientHeight < 80;
  conversa.textContent = "";
  mensagens.forEach((m) => mostrar(m.papel, m.texto));
  if (pertoDoFim) rolarParaOFim();
}

async function carregarHistorico(silencioso = false) {
  try {
    const dados = await chamar("/api/historico");
    const nova = assinatura(dados.mensagens || []);
    if (nova === assinaturaHistorico) return;
    assinaturaHistorico = nova;
    renderizarHistorico(dados.mensagens || []);
  } catch (erro) {
    if (!silencioso) mostrarErro(erro.message);
  }
}

function iniciarSincronizacaoChat() {
  setInterval(() => {
    if (document.hidden) return;
    if (campo.disabled) return;
    carregarHistorico(true);
  }, 4000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) carregarHistorico(true);
  });
}

// Altura do campo: cresce com o texto até 152px (≈ 5 linhas); depois rola.
// (O CSS com field-sizing já faz isso nos navegadores novos; isto cobre os demais.)
const ALTURA_MAXIMA_CAMPO = 152;

function ajustarAlturaDoCampo() {
  campo.style.height = "auto";
  campo.style.height = Math.min(campo.scrollHeight, ALTURA_MAXIMA_CAMPO) + "px";
}

campo.addEventListener("input", ajustarAlturaDoCampo);

// Em computador (mouse/teclado): Enter envia, Shift+Enter quebra linha.
// No celular: Enter quebra linha e o botão envia.
const temTecladoFisico = window.matchMedia("(hover: hover) and (pointer: fine)");

campo.addEventListener("keydown", (evento) => {
  if (evento.key === "Enter" && !evento.shiftKey && !evento.isComposing && temTecladoFisico.matches) {
    evento.preventDefault();
    formulario.requestSubmit();
  }
});

// ---------- Voz (microfone -> texto) ----------
const ReconhecimentoVoz = window.SpeechRecognition || window.webkitSpeechRecognition;
let reconhecimento = null;
let ouvindo = false;
let textoAntesDeOuvir = "";

function definirOuvindo(ativo) {
  ouvindo = ativo;
  botaoVoz.classList.toggle("ouvindo", ativo);
  botaoVoz.setAttribute("aria-pressed", String(ativo));
  botaoVoz.setAttribute("aria-label", ativo ? "Parar de ouvir" : "Falar com a Evy");
  mostrarStatusVoz(ativo ? "Ouvindo você... toque no microfone para enviar." : "");
}

if (ReconhecimentoVoz) {
  reconhecimento = new ReconhecimentoVoz();
  reconhecimento.lang = "pt-BR";
  reconhecimento.continuous = false;
  reconhecimento.interimResults = true;

  reconhecimento.onresult = (evento) => {
    let transcricao = "";
    let final = false;
    for (let i = evento.resultIndex; i < evento.results.length; i++) {
      transcricao += evento.results[i][0].transcript;
      if (evento.results[i].isFinal) final = true;
    }
    campo.value = (textoAntesDeOuvir ? textoAntesDeOuvir + " " : "") + transcricao.trim();
    ajustarAlturaDoCampo();
    if (final) {
      definirOuvindo(false);
      const texto = campo.value.trim();
      if (texto) formulario.requestSubmit();
    }
  };

  reconhecimento.onerror = (evento) => {
    definirOuvindo(false);
    if (evento.error === "not-allowed" || evento.error === "service-not-allowed") {
      mostrarErro("Permita o acesso ao microfone para falar com a Evy.");
    } else if (evento.error !== "aborted" && evento.error !== "no-speech") {
      mostrarErro("Não consegui ouvir agora. Tente de novo.");
    }
  };

  reconhecimento.onend = () => {
    if (ouvindo) definirOuvindo(false);
  };
} else {
  botaoVoz.classList.add("indisponivel");
  botaoVoz.title = "Ditado por voz não suportado neste aparelho";
}

botaoVoz.addEventListener("click", () => {
  if (!reconhecimento) {
    mostrarErro("Este aparelho/navegador não suporta ditado por voz.");
    return;
  }
  if (ouvindo) {
    reconhecimento.stop();
    return;
  }
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  textoAntesDeOuvir = campo.value.trim();
  const iniciar = () => {
    try {
      reconhecimento.start();
      definirOuvindo(true);
    } catch (erro) {
      definirOuvindo(false);
      mostrarErro("Não foi possível iniciar o microfone.");
    }
  };
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
      stream.getTracks().forEach((t) => t.stop());
      iniciar();
    }).catch(() => {
      mostrarErro("Permita o acesso ao microfone para falar com a Evy.");
    });
  } else {
    iniciar();
  }
});

formulario.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  if (ouvindo && reconhecimento) reconhecimento.stop();
  const texto = campo.value.trim();
  if (!texto) return;
  campo.value = "";
  campo.style.height = "auto";
  mostrar("user", texto);
  const pensando = mostrar("model", "...");
  campo.disabled = true;
  botaoVoz.disabled = true;
  try {
    const dados = await chamar("/api/mensagem", {
      method: "POST",
      body: JSON.stringify({ mensagem: texto }),
    });
    pensando.textContent = dados.resposta;
    rolarParaOFim();
    falarTexto(dados.resposta);
    sincronizarNotificacoesLocais();
  } catch (erro) {
    pensando.remove();
    mostrarErro(erro.message);
  } finally {
    campo.disabled = false;
    botaoVoz.disabled = false;
    campo.focus();
  }
});

// ---------- Menu lateral ----------
const menu = document.getElementById("menu");
const fundoMenu = document.getElementById("fundo-menu");

function abrirMenu() {
  menu.classList.add("aberto");
  fundoMenu.hidden = false;
}

function fecharMenu() {
  menu.classList.remove("aberto");
  fundoMenu.hidden = true;
}

document.getElementById("abrir-menu").addEventListener("click", abrirMenu);
document.getElementById("fechar-menu").addEventListener("click", fecharMenu);
fundoMenu.addEventListener("click", fecharMenu);

// ---------- Painéis ----------
const painel = document.getElementById("painel-memoria");
const tituloPainel = document.getElementById("titulo-painel");
const listaMemoria = document.getElementById("lista-memoria");
const controlesAvisos = document.getElementById("controles-avisos");
const estadoAvisos = document.getElementById("estado-avisos");

function itemVazio(texto) {
  const vazio = document.createElement("li");
  vazio.className = "vazio";
  vazio.textContent = texto;
  return vazio;
}

function botaoApagar(rotulo, aoClicar) {
  const botao = document.createElement("button");
  botao.type = "button";
  botao.textContent = rotulo;
  botao.addEventListener("click", aoClicar);
  return botao;
}

// Memória
async function carregarMemoria() {
  listaMemoria.textContent = "";
  try {
    const dados = await chamar("/api/memoria");
    if (dados.fatos.length === 0) {
      listaMemoria.appendChild(itemVazio("Nada guardado ainda."));
      return;
    }
    dados.fatos.forEach((fato) => {
      const item = document.createElement("li");
      const texto = document.createElement("span");
      texto.textContent = fato;
      item.append(texto, botaoApagar("Apagar", () => apagarFato(fato)));
      listaMemoria.appendChild(item);
    });
  } catch (erro) {
    listaMemoria.textContent = erro.message;
  }
}

async function apagarFato(fato) {
  if (!confirm("Apagar esta lembrança?\n\n" + fato)) return;
  try {
    await chamar("/api/memoria/apagar", {
      method: "POST",
      body: JSON.stringify({ fato }),
    });
    await carregarMemoria();
  } catch (erro) {
    alert(erro.message);
  }
}

// Lembretes
async function carregarLembretes() {
  listaMemoria.textContent = "";
  try {
    const dados = await chamar("/api/lembretes");
    if (dados.lembretes.length === 0) {
      listaMemoria.appendChild(itemVazio("Nenhum lembrete pendente."));
      return;
    }
    dados.lembretes.forEach((lembrete) => {
      const item = document.createElement("li");
      const bloco = document.createElement("span");
      const quando = document.createElement("strong");
      quando.textContent =
        lembrete.descricao + (lembrete.vencido ? " (já passou)" : "");
      if (lembrete.vencido) quando.className = "vencido";
      const texto = document.createElement("div");
      texto.textContent = lembrete.texto;
      bloco.append(quando, texto);
      item.append(bloco, botaoApagar("Apagar", () => apagarLembrete(lembrete)));
      listaMemoria.appendChild(item);
    });
    sincronizarNotificacoesLocais();
  } catch (erro) {
    listaMemoria.textContent = erro.message;
  }
}

async function apagarLembrete(lembrete) {
  if (!confirm("Apagar este lembrete?\n\n" + lembrete.texto)) return;
  try {
    await chamar("/api/lembretes/apagar", {
      method: "POST",
      body: JSON.stringify({ id: lembrete.id }),
    });
    await carregarLembretes();
  } catch (erro) {
    alert(erro.message);
  }
}

// Dispositivos
async function carregarDispositivos() {
  listaMemoria.textContent = "";
  try {
    const dados = await chamar("/api/dispositivos");
    dados.dispositivos.forEach((d) => {
      const item = document.createElement("li");
      const bloco = document.createElement("span");
      const nome = document.createElement("strong");
      nome.textContent = d.nome;
      const uso = document.createElement("div");
      uso.textContent =
        "Último uso: " +
        new Date(d.ultimo_uso * 1000).toLocaleString("pt-BR", {
          dateStyle: "short",
          timeStyle: "short",
        });
      bloco.append(nome, uso);
      item.append(bloco, botaoApagar("Revogar", () => revogarDispositivo(d)));
      listaMemoria.appendChild(item);
    });
    listaMemoria.appendChild(
      itemVazio("Para parear outro aparelho, rode  venv/bin/python parear.py  no YhwBook.")
    );
  } catch (erro) {
    listaMemoria.textContent = erro.message;
  }
}

async function revogarDispositivo(d) {
  const aviso =
    "Revogar este aparelho?\n\n" +
    d.nome +
    "\n\nSe for o aparelho que você está usando, será preciso parear de novo.";
  if (!confirm(aviso)) return;
  try {
    await chamar("/api/dispositivos/revogar", {
      method: "POST",
      body: JSON.stringify({ id: d.id }),
    });
    await carregarDispositivos();
  } catch (erro) {
    alert(erro.message);
  }
}

const paineis = {
  memoria: { titulo: "O que a Evy lembra", carregar: carregarMemoria, avisos: false },
  lembretes: { titulo: "Seus lembretes", carregar: carregarLembretes, avisos: true },
  dispositivos: { titulo: "Dispositivos pareados", carregar: carregarDispositivos, avisos: false },
};

// ---------- Voz: leitura das respostas ----------
const botaoFalarRespostas = document.createElement("button");
botaoFalarRespostas.type = "button";
botaoFalarRespostas.className = "item-menu";
function atualizarBotaoFala() {
  const suportado = "speechSynthesis" in window;
  botaoFalarRespostas.textContent = !suportado
    ? "Voz da Evy: indisponível"
    : falaAtivada
      ? "Voz da Evy: ligada"
      : "Voz da Evy: desligada";
  botaoFalarRespostas.disabled = !suportado;
}
botaoFalarRespostas.addEventListener("click", () => {
  falaAtivada = !falaAtivada;
  localStorage.setItem("evy_voz_fala", falaAtivada ? "1" : "0");
  atualizarBotaoFala();
  if (falaAtivada) {
    falarTexto("Oi, eu sou a Evy.");
  } else if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
});
const seletorTema = document.querySelector(".seletor-tema");
seletorTema.parentNode.insertBefore(botaoFalarRespostas, seletorTema);
atualizarBotaoFala();

function abrirPainel(nome) {
  const p = paineis[nome];
  tituloPainel.textContent = p.titulo;
  controlesAvisos.hidden = !p.avisos;
  painel.hidden = false;
  p.carregar();
  if (p.avisos) atualizarEstadoAvisos();
}

document.querySelectorAll(".item-menu").forEach((botao) => {
  botao.addEventListener("click", () => {
    fecharMenu();
    abrirPainel(botao.dataset.painel);
  });
});

document.getElementById("fechar-painel").addEventListener("click", () => {
  painel.hidden = true;
});

// ---------- Avisos (notificações) ----------
function chaveParaBytes(chave) {
  const preenchimento = "=".repeat((4 - (chave.length % 4)) % 4);
  const base64 = (chave + preenchimento).replace(/-/g, "+").replace(/_/g, "/");
  const bruto = atob(base64);
  return Uint8Array.from(bruto, (c) => c.charCodeAt(0));
}

async function atualizarEstadoAvisos() {
  if (ehAppNativo()) {
    const LN = window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
    if (!LN) { estadoAvisos.textContent = "Avisos não disponíveis neste app."; return; }
    try {
      const perm = await LN.checkPermissions();
      estadoAvisos.textContent = perm.display === "granted"
        ? "Avisos locais ligados neste aparelho."
        : "Avisos desativados neste aparelho.";
    } catch (e) {
      estadoAvisos.textContent = "Toque em Ativar avisos para permitir.";
    }
    return;
  }
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    estadoAvisos.textContent = "Este navegador não suporta avisos.";
    return;
  }
  if (Notification.permission === "denied") {
    estadoAvisos.textContent = "Avisos bloqueados nas configurações do aparelho.";
    return;
  }
  const registro = await navigator.serviceWorker.ready;
  const inscricao = await registro.pushManager.getSubscription();
  estadoAvisos.textContent = inscricao
    ? "Avisos ativados neste aparelho."
    : "Avisos desativados.";
}

async function ativarAvisos() {
  try {
    if (ehAppNativo()) {
      const LN = window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
      if (!LN) { estadoAvisos.textContent = "Plugin de avisos indisponível."; return; }
      const perm = await LN.requestPermissions();
      if (perm.display !== "granted") { estadoAvisos.textContent = "Permissão negada."; return; }
      await configurarNotificacoesLocais();
      estadoAvisos.textContent = "Avisos locais ligados neste aparelho.";
      return;
    }
    const permissao = await Notification.requestPermission();
    if (permissao !== "granted") {
      await atualizarEstadoAvisos();
      return;
    }
    const registro = await navigator.serviceWorker.ready;
    const { chave } = await chamar("/api/push/chave");
    const inscricao = await registro.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: chaveParaBytes(chave),
    });
    await chamar("/api/push/inscrever", {
      method: "POST",
      body: JSON.stringify(inscricao.toJSON()),
    });
    await atualizarEstadoAvisos();
  } catch (erro) {
    estadoAvisos.textContent = "Não deu certo: " + erro.message;
  }
}

async function testarAviso() {
  try {
    if (ehAppNativo()) {
      const LN = window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
      if (!LN) { estadoAvisos.textContent = "Plugin de avisos indisponível."; return; }
      const perm = await LN.requestPermissions();
      if (perm.display !== "granted") { estadoAvisos.textContent = "Permissão negada."; return; }
      await LN.schedule({
        notifications: [{
          id: Math.floor(Date.now() / 1000) % 2147483647,
          title: "Evy",
          body: "Teste de aviso local da Evy.",
          schedule: { at: new Date(Date.now() + 1000) },
          smallIcon: "ic_launcher",
        }],
      });
      estadoAvisos.textContent = "Aviso de teste agendado (1s).";
      return;
    }
    await chamar("/api/push/testar", { method: "POST", body: "{}" });
    estadoAvisos.textContent = "Aviso de teste enviado.";
  } catch (erro) {
    estadoAvisos.textContent = "Falha no teste: " + erro.message;
  }
}

document.getElementById("ativar-avisos").addEventListener("click", ativarAvisos);
document.getElementById("testar-avisos").addEventListener("click", testarAviso);

// ---------- Tema (Sistema / Claro / Escuro) ----------
const botoesTema = document.querySelectorAll(".seletor-tema button");
const metaTema = document.querySelector('meta[name="theme-color"]');
const aparelhoEscuro = window.matchMedia("(prefers-color-scheme: dark)");

function aplicarTema(tema) {
  if (tema === "claro" || tema === "escuro") {
    document.documentElement.dataset.tema = tema;
  } else {
    tema = "sistema";
    document.documentElement.removeAttribute("data-tema");
  }
  localStorage.setItem("tema", tema);
  const escuro = tema === "escuro" || (tema === "sistema" && aparelhoEscuro.matches);
  metaTema.setAttribute("content", escuro ? "#201A17" : "#EDE0D4");
  botoesTema.forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.tema === tema))
  );
}

botoesTema.forEach((b) =>
  b.addEventListener("click", () => aplicarTema(b.dataset.tema))
);
aparelhoEscuro.addEventListener("change", () =>
  aplicarTema(localStorage.getItem("tema") || "sistema")
);
aplicarTema(localStorage.getItem("tema") || "sistema");

// ---------- Início ----------
carregarHistorico();
iniciarSincronizacaoChat();
configurarNotificacoesLocais();
verificarAtualizacaoApp();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js");
}

// ---------- Atualização do app (APK) ----------
const VERSAO_LOCAL_APP = { version: "1.0.2", build: 3 };

async function versaoLocalApp() {
  try {
    const App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (App && App.getInfo) {
      const info = await App.getInfo();
      return { version: info.version || VERSAO_LOCAL_APP.version, build: Number(info.build) || VERSAO_LOCAL_APP.build };
    }
  } catch (e) {}
  const cfg = window.Capacitor && window.Capacitor.config;
  const v = (cfg && (cfg.appVersion || cfg.version)) || VERSAO_LOCAL_APP.version;
  const b = Number((cfg && (cfg.appBuild || cfg.build)) || VERSAO_LOCAL_APP.build);
  return { version: v, build: b };
}

function compararBuild(local, remoto) {
  const lb = Number(local.build || 0);
  const rb = Number(remoto.build || 0);
  if (rb !== lb) return rb > lb ? 1 : -1;
  const lv = String(local.version || "0").split(".").map((n) => Number(n) || 0);
  const rv = String(remoto.version || "0").split(".").map((n) => Number(n) || 0);
  for (let i = 0; i < Math.max(lv.length, rv.length); i++) {
    const a = lv[i] || 0; const b = rv[i] || 0;
    if (a !== b) return b > a ? 1 : -1;
  }
  return 0;
}

function mostrarAvisoAtualizacao(remoto) {
  if (document.getElementById("aviso-atualizacao")) return;
  const caixa = document.createElement("div");
  caixa.id = "aviso-atualizacao";
  caixa.style.cssText = "position:fixed;left:16px;right:16px;bottom:16px;z-index:9999;background:var(--superficie,#F3E9DF);color:var(--texto,#201A17);border:1px solid var(--borda,#DDB892);padding:14px 16px;border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,.2);display:flex;gap:10px;align-items:center;flex-wrap:wrap;";
  const txt = document.createElement("div");
  txt.style.cssText = "flex:1;min-width:200px;";
  txt.textContent = `Nova versão da Evy disponível (${remoto.version || "nova"}). Toque em Atualizar para baixar; depois abra o APK para instalar (sem desinstalar).`;
  const baixar = document.createElement("button");
  baixar.textContent = "Atualizar";
  baixar.style.cssText = "padding:10px 14px;border:none;border-radius:10px;background:var(--botao,#7F5539);color:var(--botao-texto,#fff);cursor:pointer;";
  baixar.onclick = () => {
    const url = remoto.apk_url;
    if (url) window.open(url, "_system");
    else alert("Atualização disponível. Peça o novo APK ao administrador.");
  };
  const depois = document.createElement("button");
  depois.textContent = "Depois";
  depois.style.cssText = "padding:10px 14px;border:1px solid var(--borda,#DDB892);border-radius:10px;background:transparent;color:inherit;cursor:pointer;";
  depois.onclick = () => caixa.remove();
  caixa.append(txt, baixar, depois);
  document.body.appendChild(caixa);
}

async function verificarAtualizacaoApp() {
  if (!ehAppNativo()) return;
  try {
    const resp = await fetch("/api/versao", { credentials: "same-origin", cache: "no-store" });
    if (!resp.ok) return;
    const remoto = await resp.json();
    const local = await versaoLocalApp();
    if (compararBuild(local, remoto) > 0) mostrarAvisoAtualizacao(remoto);
  } catch (e) {
    console.warn("Falha ao verificar atualização:", e);
  }
}

