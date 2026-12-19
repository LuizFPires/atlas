// Motor do teste grátis (Luiz, 19/12/2026). Código FIXO do Atlas: o Claude só marca as telas com atributos data-*; nenhum script
// dele roda aqui. Os dados ficam no computador da pessoa (degustacao/dados.json, servido pelo próprio Atlas) e são só de experimentar.
//   href="#tela-<id>" ou data-ir="<id>"   leva para outra tela (dentro de um item da lista, leva junto o item)
//   data-lista="<coleção>"                repete o primeiro filho com data-item para cada registro; {{campo}} vira o valor
//   data-detalhe="<coleção>"              mostra o registro aberto ({{campo}})
//   <form data-salvar="<coleção>">        guarda os campos (name); com data-depois="<id>" vai para essa tela
//   data-apagar                           apaga o registro aberto (com data-depois)
//   data-contar="<coleção>"               mostra quantos registros
//   data-somar="<coleção>:<campo>"        mostra a soma do campo
//   data-buscar="<coleção>"               campo de busca que filtra a lista da mesma tela
//   data-com-o-plano                      avisa que isso chega com o plano
(function () {
  'use strict'
  var dados = { colecoes: {} }
  var ultimo = ''
  var base = location.pathname.replace(/[^/]*$/, '')

  function colecao(nome) { var c = dados.colecoes[nome]; if (!Array.isArray(c)) { c = []; dados.colecoes[nome] = c } return c }
  function novoId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7) }
  function rota() {
    var h = decodeURIComponent(location.hash.replace(/^#/, ''))
    var m = /^tela-([a-z0-9-]+)(?:\?id=([a-z0-9]+))?$/.exec(h)
    return m ? { tela: m[1], id: m[2] || null } : { tela: null, id: null }
  }
  function ir(tela, id) { location.hash = '#tela-' + tela + (id ? '?id=' + id : '') }
  function trocar(texto, reg) { return String(texto).replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, function (_, c) { var v = reg && reg[c]; return v === undefined || v === null ? '' : String(v) }) }
  function preencher(no, reg) {
    var anda = document.createTreeWalker(no, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
    var n = no
    while (n) {
      if (n.nodeType === 3) { if (n.__orig === undefined) n.__orig = n.nodeValue; n.nodeValue = trocar(n.__orig, reg) }
      else if (n.nodeType === 1) {
        if (!n.__orig) { n.__orig = {}; for (var i = 0; i < n.attributes.length; i++) { var a = n.attributes[i]; if (/\{\{/.test(a.value)) n.__orig[a.name] = a.value } }
        for (var k in n.__orig) n.setAttribute(k, trocar(n.__orig[k], reg))
        if (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA' || n.tagName === 'SELECT') { var nm = n.getAttribute('name'); if (reg && nm && reg[nm] !== undefined && n.type !== 'checkbox') n.value = reg[nm] }
      }
      n = anda.nextNode()
    }
  }
  function aviso(texto) {
    var a = document.getElementById('atlas-aviso')
    if (!a) { a = document.createElement('div'); a.id = 'atlas-aviso'; document.body.appendChild(a) }
    a.textContent = texto; a.className = 'mostra'
    clearTimeout(a.__t); a.__t = setTimeout(function () { a.className = '' }, 2200)
  }
  function guardar() {
    ultimo = JSON.stringify(dados)
    return fetch(base + 'dados', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: ultimo }).catch(function () { aviso('Não deu para guardar. O Atlas está aberto no computador?') })
  }
  function carregar() {
    return fetch(base + 'dados', { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : '' }).then(function (t) {
      if (!t || t === ultimo) return false
      try { var d = JSON.parse(t); if (d && typeof d.colecoes === 'object') { dados = d; ultimo = t; return true } } catch (e) { /* fica o que tem */ }
      return false
    }).catch(function () { return false })
  }
  function telaAtual() { var r = rota(); return r.tela && document.getElementById('tela-' + r.tela) ? r : { tela: inicial(), id: null } }
  function inicial() {
    var largo = window.innerWidth >= 700
    var t = document.querySelector('.atlas-tela[data-aparelho="' + (largo ? 'computador' : 'celular') + '"]') || document.querySelector('.atlas-tela')
    return t ? t.id.replace(/^tela-/, '') : null
  }
  function desenhar() {
    var r = telaAtual()
    var telas = document.querySelectorAll('.atlas-tela')
    for (var i = 0; i < telas.length; i++) telas[i].hidden = telas[i].id !== 'tela-' + r.tela
    var tela = document.getElementById('tela-' + r.tela)
    if (!tela) return
    var det = tela.querySelectorAll('[data-detalhe]')
    for (var d = 0; d < det.length; d++) {
      var reg = colecao(det[d].getAttribute('data-detalhe')).filter(function (x) { return x.id === r.id })[0] || null
      preencher(det[d], reg)
    }
    var forms = tela.querySelectorAll('form[data-salvar]')
    for (var f = 0; f < forms.length; f++) {
      var aberto = r.id ? colecao(forms[f].getAttribute('data-salvar')).filter(function (x) { return x.id === r.id })[0] : null
      if (aberto) preencher(forms[f], aberto)
    }
    var listas = tela.querySelectorAll('[data-lista]')
    for (var l = 0; l < listas.length; l++) desenharLista(listas[l], tela)
    var conts = tela.querySelectorAll('[data-contar]')
    for (var c = 0; c < conts.length; c++) conts[c].textContent = String(colecao(conts[c].getAttribute('data-contar')).length)
    var somas = tela.querySelectorAll('[data-somar]')
    for (var s = 0; s < somas.length; s++) {
      var p = somas[s].getAttribute('data-somar').split(':')
      var total = colecao(p[0]).reduce(function (t, x) { var v = parseFloat(String(x[p[1]] || '0').replace(/[^0-9,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return t + (isNaN(v) ? 0 : v) }, 0)
      somas[s].textContent = total.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    }
  }
  function desenharLista(lista, tela) {
    if (!lista.__modelo) {
      var m = lista.querySelector('[data-item]')
      if (!m) return
      lista.__modelo = m.cloneNode(true)
      while (lista.firstChild) lista.removeChild(lista.firstChild)
    }
    var nome = lista.getAttribute('data-lista')
    var busca = tela.querySelector('[data-buscar="' + nome + '"]')
    var termo = busca ? String(busca.value || '').toLowerCase() : ''
    while (lista.firstChild) lista.removeChild(lista.firstChild)
    colecao(nome).forEach(function (reg) {
      if (termo && JSON.stringify(reg).toLowerCase().indexOf(termo) < 0) return
      var item = lista.__modelo.cloneNode(true)
      item.setAttribute('data-id', reg.id)
      preencher(item, reg)
      lista.appendChild(item)
    })
  }
  function idDoClique(el) { var it = el.closest('[data-id]'); return it ? it.getAttribute('data-id') : rota().id }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-com-o-plano],[data-ir],[data-apagar],a[href^="#tela-"]')
    if (!el) return
    if (el.hasAttribute('data-com-o-plano')) { e.preventDefault(); aviso('Isso chega com o plano do Atlas.'); return }
    if (el.hasAttribute('data-apagar')) {
      e.preventDefault()
      var tela = el.closest('.atlas-tela'); var det = tela && tela.querySelector('[data-detalhe]')
      var nome = el.getAttribute('data-apagar') || (det && det.getAttribute('data-detalhe'))
      var id = idDoClique(el)
      if (nome && id) { dados.colecoes[nome] = colecao(nome).filter(function (x) { return x.id !== id }); guardar(); aviso('Apagado') }
      var depois = el.getAttribute('data-depois'); if (depois) ir(depois); else desenhar()
      return
    }
    if (el.hasAttribute('data-ir')) { e.preventDefault(); ir(el.getAttribute('data-ir'), el.closest('[data-id]') ? idDoClique(el) : null); return }
    var alvo = /^#tela-([a-z0-9-]+)/.exec(el.getAttribute('href'))
    if (alvo && el.closest('[data-id]')) { e.preventDefault(); ir(alvo[1], idDoClique(el)) }
  })
  document.addEventListener('submit', function (e) {
    var f = e.target
    if (!f.hasAttribute || !f.hasAttribute('data-salvar')) return
    e.preventDefault()
    var nome = f.getAttribute('data-salvar')
    var reg = {}
    var campos = f.querySelectorAll('[name]')
    for (var i = 0; i < campos.length; i++) { var c = campos[i]; reg[c.getAttribute('name')] = c.type === 'checkbox' ? (c.checked ? 'sim' : 'não') : String(c.value || '').slice(0, 2000) }
    var id = rota().id
    var lista = colecao(nome)
    var existe = id ? lista.filter(function (x) { return x.id === id })[0] : null
    if (existe) { for (var k in reg) existe[k] = reg[k] } else { reg.id = novoId(); lista.unshift(reg) }
    guardar()
    aviso('Guardado')
    f.reset()
    var depois = f.getAttribute('data-depois')
    if (depois) ir(depois); else desenhar()
  })
  document.addEventListener('input', function (e) { if (e.target.hasAttribute && e.target.hasAttribute('data-buscar')) desenhar() })
  window.addEventListener('hashchange', desenhar)
  carregar().then(desenhar)
  setInterval(function () { if (document.hidden) return; carregar().then(function (mudou) { if (mudou) desenhar() }) }, 3000)
})()
