const { contextBridge, ipcRenderer } = require("electron");
// Ponte segura entre o Ratux (site) e o app de PC: lista de telas/janelas e escolha da fonte.
contextBridge.exposeInMainWorld("ratuxDesktop", {
  desktop: true,
  fontes: () => ipcRenderer.invoke("tela-fontes"),
  escolher: (id, audio) => ipcRenderer.invoke("tela-escolher", id, audio),
});
