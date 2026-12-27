'use strict'
// Copiar e colar no Atlas inteiro (Luiz, 26/12/2026 21h40: "ctrl v não funciona nos inputs do ATLAS. vamos melhorar isso geral").
// O que havia: o Ctrl+V funcionava, mas o botão de copiar dos sites abertos dentro do Atlas (Fly.io, Vercel...) era bloqueado em
// silêncio, então não havia nada para colar; e não existia o menu do botão direito em lugar nenhum.
//  - lerTexto: o que está copiado, só quando a pessoa toca em "Colar" (canal do próprio app; os sites nunca leem).
//  - itensDoMenu: o menu do botão direito, só com o que serve ali.
const MAX = 20_000
function lerTexto(area) {
  const texto = String(area.readText() || '')
  if (texto.trim()) return { texto: texto.slice(0, MAX) }
  return { vazio: area.readImage().isEmpty() ? 'nada' : 'imagem' }
}
const ROTULOS = { pt: { cut: 'Recortar', copy: 'Copiar', paste: 'Colar', selectAll: 'Selecionar tudo' }, en: { cut: 'Cut', copy: 'Copy', paste: 'Paste', selectAll: 'Select all' } }
/** Itens do Menu do Electron para o ponto clicado ([] = sem menu). `p` = params do evento context-menu. */
function itensDoMenu(p, idioma = 'pt') {
  const r = ROTULOS[idioma === 'en' ? 'en' : 'pt']; const f = (p && p.editFlags) || {}
  const item = (role, enabled) => ({ role, label: r[role], enabled: !!enabled })
  if (p && p.isEditable) return [item('cut', f.canCut), item('copy', f.canCopy), item('paste', f.canPaste), { type: 'separator' }, item('selectAll', f.canSelectAll)]
  if (p && String(p.selectionText || '').trim()) return [item('copy', f.canCopy)]
  return []
}
module.exports = { lerTexto, itensDoMenu }
