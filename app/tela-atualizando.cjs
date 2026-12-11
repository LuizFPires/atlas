// A janelinha "Atualizando o Atlas" (Luiz, 11/12/2026): aparece só quando há download da versão nova ao abrir (abertura.cjs).
// Sem preload e sem ponte: o main chama mostrar() na página; o botão "Abrir sem atualizar por enquanto" avisa pelo título.
'use strict'
const path = require('node:path')

function criarTelaAtualizando({ BrowserWindow }) {
  let janela = null
  let pular = null
  let fecharPedido = false
  let ultimo = null
  let fechandoNos = false
  const garantir = () => {
    if (janela && !janela.isDestroyed()) return janela
    janela = new BrowserWindow({
      width: 460, height: 360, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, show: false,
      backgroundColor: '#141619', title: 'Atlas', icon: path.join(__dirname, 'icone.png'), autoHideMenuBar: true,
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
    })
    janela.setMenu?.(null)
    janela.once('ready-to-show', () => { if (!janela.isDestroyed()) janela.show() })
    janela.webContents.on('did-finish-load', () => { if (ultimo) mandar(ultimo) })
    janela.webContents.on('page-title-updated', (_e, titulo) => { if (titulo === 'atlas:pular' && pular) pular() })
    // Fechar no X = abrir sem atualizar (fechar a única janela encerraria o Atlas sem ele abrir).
    janela.on('close', (ev) => { if (!fechandoNos) { ev.preventDefault(); if (pular) pular() } })
    janela.webContents.on('will-navigate', (ev) => ev.preventDefault())
    janela.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    janela.loadFile(path.join(__dirname, 'tela-atualizando.html'))
    return janela
  }
  const mandar = (estado) => {
    if (!janela || janela.isDestroyed()) return
    void janela.webContents.executeJavaScript(`mostrar(${JSON.stringify(estado)})`).catch(() => {})
  }
  return {
    mostrar(estado) { if (estado && estado.fase === 'instalando') fechandoNos = true; ultimo = estado; garantir(); mandar(estado) },
    /** O Atlas está saindo (instalar a versão nova): a janela fecha sem virar "abrir sem atualizar". */
    liberar() { fechandoNos = true },
    /** Fecha só depois que a janela do Atlas abrir (fechar a única janela antes encerraria o Atlas). */
    fechar() { fecharPedido = true },
    aoPular(cb) { pular = cb },
    /** Chamar depois de abrir a janela principal. */
    fecharAgora() { if (fecharPedido || janela) { try { fechandoNos = true; if (janela && !janela.isDestroyed()) janela.close() } catch { /* já fechou */ } } janela = null },
  }
}

module.exports = { criarTelaAtualizando }
