// Ratux Desktop: abre o seu Ratux (Cloudflare Worker) numa janela própria.
const { app, BrowserWindow, Menu, shell, session, desktopCapturer, ipcMain, dialog } = require("electron");
const fs = require("fs");
const path = require("path");

app.setAppUserModelId("app.ratux.desktop");

// ---- registro de erros: se algo falhar, o app mostra o motivo e guarda um arquivo de log ----
const logArq = () => path.join(app.getPath("userData"), "ratux-log.txt");
function log(...a) {
  try { fs.mkdirSync(app.getPath("userData"), { recursive: true }); fs.appendFileSync(logArq(), new Date().toISOString() + " " + a.map(x => (x && x.stack) || String(x)).join(" ") + "\n"); } catch {}
}
function mostrarErro(titulo, e) {
  log(titulo, e);
  try { dialog.showErrorBox("Ratux - " + titulo, String((e && e.message) || e) + "\n\nDetalhes salvos em:\n" + logArq()); } catch {}
}
process.on("uncaughtException", e => mostrarErro("erro inesperado", e));
process.on("unhandledRejection", e => log("promessa recusada", e));

// Modo compatível: se a placa de vídeo derrubar o app, ele reabre sozinho sem aceleração de vídeo.
const semGpuArq = () => path.join(app.getPath("userData"), "sem-gpu.flag");
if (fs.existsSync(semGpuArq())) app.disableHardwareAcceleration();
app.on("child-process-gone", (_e, d) => {
  if (d.type === "GPU" && d.reason !== "clean-exit" && !fs.existsSync(semGpuArq())) {
    log("processo de vídeo caiu:", d.reason);
    try { fs.writeFileSync(semGpuArq(), "1"); } catch {}
    app.relaunch(); app.exit(0);
  }
});

// Só uma janela do Ratux por vez. Se a primeira estiver aberta (ou travada sem janela), a segunda tentativa traz ela de volta.
const temTrava = app.requestSingleInstanceLock();
if (!temTrava) app.quit();

const URL_PADRAO = "https://ratuxai.gabrielsiti123.workers.dev";   // endereço do Ratux embutido no app
const arquivoUsuario = () => path.join(app.getPath("userData"), "config.json");
function lerUrl() {
  try { const u = JSON.parse(fs.readFileSync(arquivoUsuario(), "utf8")).url; if (u) return u; } catch {}
  try { const u = JSON.parse(fs.readFileSync(path.join(__dirname, "ratux.config.json"), "utf8")).url; if (u) return u; } catch {}
  return URL_PADRAO;
}
function normalizar(u) {
  u = String(u || "").trim(); if (!u) return null;
  if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  try { const x = new URL(u); return x.origin; } catch { return null; }
}

let janela = null, origem = "";
let escolhaTela = null;   // { id, audio } escolhido na janelinha "Compartilhar tela"
const doRatux = e => Boolean(origem) && String(e.senderFrame?.url || "").startsWith(origem);
ipcMain.handle("tela-fontes", async e => {
  if (!doRatux(e)) return [];
  const f = await desktopCapturer.getSources({ types: ["screen", "window"], thumbnailSize: { width: 256, height: 144 }, fetchWindowIcons: true });
  return f.map(x => ({
    id: x.id, name: x.name, tipo: x.id.startsWith("screen:") ? "screen" : "window",
    thumb: x.thumbnail && !x.thumbnail.isEmpty() ? "data:image/jpeg;base64," + x.thumbnail.toJPEG(60).toString("base64") : "",
    icone: x.appIcon && !x.appIcon.isEmpty() ? x.appIcon.toDataURL() : ""
  }));
});
ipcMain.handle("tela-escolher", (e, id, audio) => { if (!doRatux(e)) return false; escolhaTela = id ? { id: String(id), audio: Boolean(audio) } : null; return true; });
const HOSTS_LOGIN = /^(accounts\.google\.com|[a-z0-9-]+\.google\.com|oauth2\.googleapis\.com)$/i;

// O Google bloqueia login dentro de apps que se identificam como "Electron". Aqui o app se apresenta como um Chrome comum.
app.userAgentFallback = app.userAgentFallback.replace(/\s(Electron|ratux-desktop|Ratux)\/\S+/gi, "");

function erroPagina(url, desc) {
  janela.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(
    '<body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#05070f;color:#eaf2ff;font-family:system-ui;text-align:center"><div style="max-width:460px;padding:20px"><h2>Não consegui abrir o Ratux</h2><p style="color:#9fb0cf">Endereço: ' + url +
    '<br>Motivo: ' + desc + '</p><p style="color:#9fb0cf;font-size:14px">Confira se o link abre no navegador. Para trocar o endereço: menu Ratux &gt; Trocar endereço.</p><button onclick="location.href=\'' + url + '\'" style="padding:10px 18px;border:0;border-radius:10px;background:#35e6ff;font-weight:700;cursor:pointer">Tentar de novo</button></div></body>'));
}

function abrir() {
  const url = normalizar(lerUrl());
  const webPreferences = { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false };
  const preload = path.join(__dirname, "preload.js");
  if (fs.existsSync(preload)) webPreferences.preload = preload;   // sem o arquivo, o app abre do mesmo jeito (só sem a lista de janelas)
  janela = new BrowserWindow({
    width: 1200, height: 800, minWidth: 420, minHeight: 600,
    backgroundColor: "#05070f", title: "Ratux", icon: path.join(__dirname, "build", "icon.png"),
    autoHideMenuBar: true,
    webPreferences
  });
  const wc = janela.webContents;
  wc.on("render-process-gone", (_e, d) => { log("tela do app caiu:", d.reason); if (d.reason !== "clean-exit") setTimeout(() => { try { janela?.reload(); } catch {} }, 800); });
  wc.on("preload-error", (_e, p, err) => log("preload falhou:", p, err));
  wc.on("did-fail-load", (_e, codigo, desc, urlFalha, principal) => {
    if (!principal || codigo === -3 || urlFalha.startsWith("data:") || urlFalha.startsWith("file:")) return;
    erroPagina(origem || urlFalha, desc + " (" + codigo + ")");
  });
  // Links de fora do Ratux abrem no navegador; o login do Google fica dentro do app.
  wc.setWindowOpenHandler(({ url: alvo }) => {
    try { const h = new URL(alvo).hostname; if ((origem && alvo.startsWith(origem)) || HOSTS_LOGIN.test(h)) return { action: "allow" }; } catch {}
    if (/^https?:|^mailto:|^tel:/i.test(alvo)) shell.openExternal(alvo);
    return { action: "deny" };
  });
  wc.on("will-navigate", (e, alvo) => {
    if (alvo.startsWith("data:") || alvo.startsWith("file:")) return;
    try {
      const c = new URL(alvo);
      if (c.hostname === "ratux-config.invalid") {
        e.preventDefault();
        const n = normalizar(c.searchParams.get("u"));
        if (!n) { janela.loadFile(path.join(__dirname, "setup.html"), { query: { erro: "Endereço inválido." } }); return; }
        fs.mkdirSync(app.getPath("userData"), { recursive: true });
        fs.writeFileSync(arquivoUsuario(), JSON.stringify({ url: n }));
        origem = n; janela.loadURL(n).catch(() => {}); return;
      }
    } catch {}
    try { const x = new URL(alvo); if (x.origin === origem || HOSTS_LOGIN.test(x.hostname)) return; } catch {}
    e.preventDefault(); if (/^https?:/i.test(alvo)) shell.openExternal(alvo);
  });
  janela.on("closed", () => { janela = null; });
  if (!url) { janela.loadFile(path.join(__dirname, "setup.html")); return; }
  origem = url;
  janela.loadURL(url).catch(() => {});
}


app.whenReady().then(async () => {
  if (!temTrava) return;
  const tenta = (nome, f) => { try { f(); } catch (e) { log(nome, e); } };
  const s = session.defaultSession;
  // Depois de uma atualização do app, limpa o cache do site (evita ficar preso numa versão antiga da página).
  try {
    const verArq = path.join(app.getPath("userData"), "versao.txt"); let ant = ""; try { ant = fs.readFileSync(verArq, "utf8"); } catch {}
    if (ant !== app.getVersion()) { await s.clearCache(); await s.clearStorageData({ storages: ["serviceworkers", "cachestorage"] }); fs.mkdirSync(app.getPath("userData"), { recursive: true }); fs.writeFileSync(verArq, app.getVersion()); }
  } catch (e) { log("limpeza de cache", e); }
  tenta("permissões", () => {
    // Microfone, câmera, tela, notificações e áudio: liberados para o Ratux.
    const OK = new Set(["media", "mediaKeySystem", "display-capture", "notifications", "clipboard-read", "clipboard-sanitized-write", "fullscreen", "audioCapture", "videoCapture"]);
    s.setPermissionRequestHandler((wc, permissao, cb) => cb(OK.has(permissao) && wc.getURL().startsWith(origem || "https://")));
    s.setPermissionCheckHandler((_wc, permissao) => OK.has(permissao));
    // Compartilhar tela: a escolha é feita dentro da chamada (janelinha do Ratux); aqui só entregamos a fonte escolhida.
    s.setDisplayMediaRequestHandler(async (_req, cb) => {
      try {
        const f = await desktopCapturer.getSources({ types: ["screen", "window"], thumbnailSize: { width: 0, height: 0 } });
        const alvo = (escolhaTela && f.find(x => x.id === escolhaTela.id)) || f.find(x => x.id.startsWith("screen:")) || f[0];
        if (!alvo) return cb({});
        const comAudio = Boolean(escolhaTela && escolhaTela.audio) && process.platform === "win32";
        cb(comAudio ? { video: alvo, audio: "loopback" } : { video: alvo });
      } catch { cb({}); }
    });
  });
  tenta("menu", () => Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "Ratux", submenu: [
      { label: "Recarregar", accelerator: "CmdOrCtrl+R", click: () => janela?.reload() },
      { label: "Trocar endereço do Ratux", click: () => { try { fs.unlinkSync(arquivoUsuario()); } catch {} janela?.loadFile(path.join(__dirname, "setup.html")); } },
      { label: "Tela cheia", accelerator: "F11", click: () => janela?.setFullScreen(!janela.isFullScreen()) },
      { type: "separator" }, { label: "Ferramentas do desenvolvedor", accelerator: "F12", click: () => janela?.webContents.toggleDevTools() },
      { label: "Limpar cache e recarregar", click: async () => { try { await s.clearCache(); await s.clearStorageData({ storages: ["serviceworkers", "cachestorage"] }); } catch {} janela?.reload(); } },
      { label: "Modo compatível (sem aceleração de vídeo)", click: () => { try { fs.writeFileSync(semGpuArq(), "1"); } catch {} app.relaunch(); app.exit(0); } },
      { label: "Abrir pasta de registros", click: () => shell.openPath(app.getPath("userData")) },
      { role: "quit", label: "Sair" } ] },
    { label: "Editar", submenu: [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }] },
    { label: "Zoom", submenu: [{ role: "zoomIn" }, { role: "zoomOut" }, { role: "resetZoom" }] }
  ])));
  try { abrir(); } catch (e) { mostrarErro("não consegui abrir a janela", e); }
  app.on("activate", () => { if (!BrowserWindow.getAllWindows().length) { try { abrir(); } catch (e) { mostrarErro("não consegui abrir a janela", e); } } });
}).catch(e => mostrarErro("falha ao iniciar", e));
app.on("second-instance", () => {
  if (janela) { if (janela.isMinimized()) janela.restore(); janela.focus(); }
  else { try { abrir(); } catch (e) { mostrarErro("não consegui abrir a janela", e); } }
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
