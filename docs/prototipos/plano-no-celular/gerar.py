import subprocess, os
os.chdir('/home/claude/plano-celular')
CSS = '''
*{box-sizing:border-box}body{margin:0;font-family:Geist,Inter,system-ui,sans-serif;background:#0B0C0E;color:#EDEFEA}
.rot{font:600 11px/1.3 ui-monospace,monospace;letter-spacing:.1em;color:#8E968C;text-transform:uppercase}
.cel{width:390px;height:844px;background:#141619;border-radius:44px;border:10px solid #2A2E33;overflow:hidden;display:flex;flex-direction:column;padding:54px 20px 26px;gap:14px;position:relative}
.topo{display:flex;align-items:center;gap:12px}
.voltar{width:44px;height:44px;border-radius:22px;background:#1E2125;display:grid;place-items:center;color:#EDEFEA;font-size:20px}
.mono{font:500 12px ui-monospace,monospace;letter-spacing:.12em;color:#8E968C;text-transform:uppercase}
h1{font-size:26px;line-height:1.2;margin:0;letter-spacing:-.01em}
.sub{color:#B4BBB2;font-size:14px;line-height:1.45;margin:0}
.card{background:#1E2125;border:1px solid #2C3036;border-radius:20px;padding:16px;display:flex;flex-direction:column;gap:10px}
.card.sel{border:1.5px solid #C6F135;background:#1f2a14}
.linha{display:flex;align-items:center;gap:12px}
.bola{width:40px;height:40px;border-radius:20px;background:#2A3A12;color:#C6F135;display:grid;place-items:center;flex:none}
.forte{font-weight:600;font-size:16px}
.preco{font:600 22px ui-monospace,monospace;white-space:nowrap;flex:none}
.selo{font:600 10.5px ui-monospace,monospace;letter-spacing:.08em;border-radius:10px;padding:4px 8px;background:#2A3A12;color:#C6F135;text-transform:uppercase}
.btn{height:54px;border-radius:16px;background:#C6F135;color:#141619;font-weight:700;font-size:16px;display:grid;place-items:center}
.btn.sec{background:#1E2125;color:#EDEFEA;border:1px solid #2C3036}
.btn.ap{background:#000;color:#fff;border:1px solid #444;font-size:18px}
.link{color:#C6F135;font-weight:600;font-size:14px;text-align:center}
.seg{display:flex;background:#1E2125;border-radius:14px;padding:4px;gap:4px}
.seg span{flex:1;text-align:center;padding:10px;border-radius:10px;font-weight:600;font-size:14px;color:#B4BBB2}
.seg span.on{background:#C6F135;color:#141619}
.pc-mini{display:flex;justify-content:space-between;font-size:14px;color:#B4BBB2;padding:6px 0;border-bottom:1px solid #2A2E33}
.pc-mini b{color:#EDEFEA;font-weight:500}
.ponto{width:8px;height:8px;border-radius:4px;background:#C6F135;display:inline-block;margin-right:6px}
.aviso{border-radius:14px;padding:12px 14px;font-size:13.5px;line-height:1.45;background:#22262B;color:#B4BBB2}
.ok{background:#1f2a14;color:#d8f58a;border:1px solid #3c5214}
.folha{position:absolute;left:0;right:0;bottom:0;background:#F2F2F7;color:#111;border-radius:22px 22px 0 0;padding:20px 20px 34px;display:flex;flex-direction:column;gap:12px}
.folha .l{display:flex;justify-content:space-between;font-size:15px;padding:8px 0;border-bottom:1px solid #ddd}
.escuro{position:absolute;inset:0;background:rgba(0,0,0,.55)}
.pc{width:1280px;height:800px;background:#141619;border-radius:12px;overflow:hidden;border:1px solid #2C3036;display:grid;grid-template-columns:230px 1fr}
.menu{background:#0f1113;padding:26px 18px;display:flex;flex-direction:column;gap:6px;font-size:14px;color:#B4BBB2}
.menu b{color:#EDEFEA;font-size:18px;margin-bottom:18px;letter-spacing:.1em}
.menu span{padding:10px 12px;border-radius:10px}.menu span.on{background:#2A3A12;color:#C6F135}
.pcorpo{padding:36px 44px;display:flex;flex-direction:column;gap:18px}
.tres{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
table{border-collapse:collapse;width:100%;font-size:14px}td,th{padding:10px;border-bottom:1px solid #2A2E33;text-align:left;vertical-align:top;color:#B4BBB2}th{font:600 11px ui-monospace,monospace;letter-spacing:.08em;color:#8E968C;text-transform:uppercase}td b{color:#EDEFEA}
.chip{font:600 10.5px ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase;border-radius:9px;padding:4px 8px;white-space:nowrap}
.c-pago{background:#1f2a14;color:#C6F135;border:1px solid #3c5214}
.c-erro{background:#3a1714;color:#FF8A80;border:1px solid #6b2620}
.c-esp{background:#3a2c12;color:#F2B14A;border:1px solid #5e4618}
.c-prox{background:transparent;color:#B4BBB2;border:1px dashed #4a4f56}
.c-dev{background:#22262B;color:#B4BBB2;border:1px solid #2C3036}
.pg{display:grid;grid-template-columns:44px minmax(0,1fr) auto auto;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid #2A2E33;font-size:14px}
.pg:last-child{border:0}.pg .d{font:500 12.5px ui-monospace,monospace;color:#8E968C}.pg .v{font:600 14px ui-monospace,monospace;color:#EDEFEA;white-space:nowrap}
.pg .t{color:#B4BBB2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}.erro-box{border-radius:14px;padding:12px 14px;background:#3a1714;border:1px solid #6b2620;color:#ffd9d5;font-size:13.5px;line-height:1.45;display:flex;flex-direction:column;gap:10px}
.btn.verm{background:#F05A4F;color:#fff;height:44px;font-size:15px}
'''
SVG = {
 'pc': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
 'cartao': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/></svg>',
 'check': '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
 'estrela': '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>',
}
def page(nome, corpo, w):
    open(f'{nome}.html', 'w').write(f'<!doctype html><meta charset="utf-8"><style>{CSS}body{{width:{w}px;padding:28px}}</style><div style="display:flex;gap:26px;align-items:flex-start">{corpo}</div>')
def foto(nome, w, h):
    subprocess.run(['google-chrome', '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', f'--window-size={w},{h}', '--force-device-scale-factor=1.5', f'--screenshot=/home/claude/plano-celular/{nome}.png', f'file:///home/claude/plano-celular/{nome}.html'], capture_output=True)
def cel(r, c): return f'<div style="display:flex;flex-direction:column;gap:10px"><span class="rot">{r}</span><div class="cel">{c}</div></div>'
topo = lambda t: f'<div class="topo"><div class="voltar">‹</div><span class="mono">{t}</span></div>'

# 1 · quem já assina (Luiz 08/12: só os últimos 6 pagamentos, com etiqueta colorida; ocupar a tela)
def pg(d, t, v, chip, cls): return f'<div class="pg"><span class="d">{d}</span><span class="t">{t}</span><span class="v">{v}</span><span class="chip {cls}">{chip}</span></div>'
PLANO = '<div class="card"><div class="linha"><div class="bola">' + SVG['estrela'] + '</div><div style="flex:1"><div class="forte">Plano Team · mensal</div><div class="sub">R$ 297 por mês</div></div></div><div class="btn" style="height:48px">Trocar de plano</div></div>'
PCS = '<div class="card" style="padding:10px 16px"><div class="pc-mini" style="border:0"><span><span class="ponto"></span><b>Notebook do escritório</b></span><span>1 de 2 · <span class="link" style="font-size:13px">ligar outro</span></span></div></div>'
PE = '<div class="linha" style="justify-content:space-between;margin-top:auto"><span class="link">Trocar o cartão</span><span class="link" style="color:#B4BBB2">Cancelar a assinatura</span></div>'
CAB = '<div class="linha" style="justify-content:space-between"><span class="mono">Pagamentos</span><span class="sub" style="font-size:12px">a próxima e os últimos 6</span></div>'
ok_lista = ''.join([pg('28/12','Team','R$ 297','Próxima','c-prox'), pg('28/11','Team','R$ 297','Pago','c-pago'), pg('28/10','Team','R$ 297','Pago','c-pago'), pg('28/09','Team','R$ 297','Pago','c-pago'), pg('15/09','Subiu p/ Team','R$ 33,30','Pago','c-pago'), pg('28/08','Start','R$ 197','Pago','c-pago'), pg('28/07','Start','R$ 197','Pago','c-pago')])
c1 = cel('1 · Plano e computadores · tudo em dia', topo('Conta') + '<h1>Plano e computadores</h1>' + PLANO + PCS + CAB + '<div class="card" style="padding:6px 16px;gap:0">' + ok_lista + '</div>' + PE)
erro_lista = ''.join([pg('28/12','Team','R$ 297','Próxima','c-prox'), pg('28/11','Team','R$ 297','Não passou','c-erro'), pg('28/10','Team','R$ 297','Pago','c-pago'), pg('28/09','Team','R$ 297','Pago','c-pago'), pg('03/09','Pix · Team','R$ 297','Aguardando','c-esp'), pg('28/08','Team','R$ 297','Devolvido','c-dev'), pg('28/07','Team','R$ 297','Pago','c-pago')])
c1b = cel('1b · Quando um pagamento não passou', topo('Conta') + '<h1>Plano e computadores</h1>' + '<div class="erro-box"><b style="color:#fff">O pagamento de 28/11 não passou.</b>O banco recusou o cartão Visa •••• 6411. Pague agora para o Atlas não parar no dia 05/12.<div class="btn verm">Pagar agora · R$ 297</div></div>' + PCS + CAB + '<div class="card" style="padding:6px 16px;gap:0">' + erro_lista + '</div>' + PE)
leg = ('<div style="display:flex;flex-direction:column;gap:10px;width:300px"><span class="rot">As etiquetas</span><div class="card" style="gap:12px">'
 '<div class="linha"><span class="chip c-pago">Pago</span><span class="sub">caiu certinho</span></div>'
 '<div class="linha"><span class="chip c-prox">Próxima</span><span class="sub">a próxima cobrança, com a data</span></div>'
 '<div class="linha"><span class="chip c-esp">Aguardando</span><span class="sub">Pix ainda não confirmado</span></div>'
 '<div class="linha"><span class="chip c-erro">Não passou</span><span class="sub">cartão recusado ou vencido: aparece o aviso vermelho com &ldquo;Pagar agora&rdquo; no topo</span></div>'
 '<div class="linha"><span class="chip c-dev">Devolvido</span><span class="sub">estorno (ex.: desistiu em 7 dias)</span></div>'
 '<p class="sub" style="font-size:12.5px">Mostra a próxima e os últimos 6. Cada recibo também vai por e-mail.</p></div></div>')

# 2 · escolher o plano
c2 = cel('2 · Trocar de plano', topo('Plano e computadores') + '''
<h1>Escolha o plano</h1>
<div class="seg"><span class="on">Mensal</span><span>Anual −20%</span></div>
<div class="card"><div class="linha" style="justify-content:space-between"><div><div class="forte">Start</div><div class="sub">Para usar na sua empresa</div></div><span class="preco">R$ 197</span></div></div>
<div class="card" style="opacity:.75"><div class="linha" style="justify-content:space-between"><div><div class="forte">Team <span class="selo">seu plano</span></div><div class="sub">Para começar a vender</div></div><span class="preco">R$ 297</span></div></div>
<div class="card sel"><div class="linha" style="justify-content:space-between"><div><div class="forte">Master</div><div class="sub">O Atlas completo: lojas da Apple e do Google, até 4 computadores</div></div><span class="preco">R$ 397</span></div></div>
<div class="aviso">Subir vale na hora. Hoje você paga só a diferença até 28/12: <b style="color:#EDEFEA">R$ 66,70</b>. Depois, R$ 397 por mês.</div>
<div class="btn" style="margin-top:auto">Subir para o Master · R$ 66,70</div>
<span class="sub" style="text-align:center;font-size:12.5px">Paga com Apple Pay, cartão ou Pix. Sem fidelidade.</span>''')

# 3 · pagar com Apple Pay
c3 = cel('3 · Pagar (página segura do Stripe)', '''<div class="topo"><span class="mono">Atlas · pagamento seguro</span></div>
<h1 style="font-size:22px">Atlas Master · diferença</h1><span class="preco">R$ 66,70</span>
<div class="btn ap">Pagar com Apple Pay</div>
<div class="sub" style="text-align:center">ou</div>
<div class="card"><div class="linha"><div class="bola">''' + SVG['cartao'] + '''</div><span>Cartão de crédito</span></div></div>
<div class="escuro"></div>
<div class="folha"><b style="font-size:17px">Apple Pay</b>
<div class="l"><span>Cartão</span><span>Visa •••• 6411</span></div>
<div class="l"><span>Pagar a</span><span>Atlas</span></div>
<div class="l"><b>Total</b><b>R$ 66,70</b></div>
<div style="text-align:center;font-size:15px;color:#333;padding-top:6px">Toque duas vezes no botão lateral para pagar</div></div>''')

# 4 · pronto
c4 = cel('4 · Pronto, de volta ao app', topo('Conta') + '''
<div style="display:flex;flex-direction:column;align-items:center;gap:14px;padding-top:40px;text-align:center">
<div class="bola" style="width:72px;height:72px;border-radius:36px;background:#C6F135;color:#141619">''' + SVG['check'] + '''</div>
<h1>Agora você está no Master</h1>
<p class="sub">Já vale no notebook: até 4 computadores, lojas da Apple e do Google e vender fora do Brasil. O recibo foi para o seu e-mail.</p></div>
<div class="aviso ok">Próxima cobrança: R$ 397 em 28/12.</div>
<div class="btn" style="margin-top:auto">Voltar para as obras</div>''')

# 5 · quem ainda não assina
c5 = cel('5 · Quem ainda não assina', topo('Conta') + '''
<h1>Assine o Atlas</h1>
<p class="sub">Você está no teste grátis. Assine aqui mesmo, sem abrir o computador. O que você já fez continua seu.</p>
<div class="seg"><span>Mensal</span><span class="on">Anual −20%</span></div>
<div class="card"><div class="linha" style="justify-content:space-between"><div><div class="forte">Start</div><div class="sub">R$ 157,60 por mês no anual</div></div><span class="preco" style="font-size:18px">R$ 1.891</span></div></div>
<div class="card sel"><div class="linha" style="justify-content:space-between"><div><div class="forte">Team <span class="selo">mais escolhido</span></div><div class="sub">R$ 237,60 por mês no anual</div></div><span class="preco" style="font-size:18px">R$ 2.851</span></div></div>
<div class="card"><div class="linha" style="justify-content:space-between"><div><div class="forte">Master</div><div class="sub">R$ 317,60 por mês no anual</div></div><span class="preco" style="font-size:18px">R$ 3.811</span></div></div>
<div class="btn" style="margin-top:auto">Assinar o Team · R$ 2.851,20 por ano</div>
<span class="sub" style="text-align:center;font-size:12.5px">Apple Pay, cartão ou Pix. 7 dias para desistir e receber tudo de volta.</span>''')
page('celular', ''.join([c1, c1b, leg]), 1260)
page('celular2', ''.join([c2, c3, c4, c5]), 1780)

pc = '''<div style="display:flex;flex-direction:column;gap:10px"><span class="rot">6 · Computador · o mesmo, no app do Atlas (Conta › Plano)</span><div class="pc">
<div class="menu"><b>ATLAS</b><span>Obras</span><span>Ajuda</span><span class="on">Plano e computadores</span><span>Contas</span></div>
<div class="pcorpo"><span class="mono">Conta</span><h1 style="font-size:32px">Trocar de plano</h1>
<div class="seg" style="width:320px"><span class="on">Mensal</span><span>Anual −20%</span></div>
<div class="tres">
<div class="card"><div class="forte">Start</div><div class="sub">Para usar na sua empresa</div><span class="preco">R$ 197</span><div class="btn sec">Descer para o Start</div></div>
<div class="card" style="opacity:.75"><div class="forte">Team <span class="selo">seu plano</span></div><div class="sub">Para começar a vender</div><span class="preco">R$ 297</span><div class="btn sec" style="opacity:.6">Plano de hoje</div></div>
<div class="card sel"><div class="forte">Master</div><div class="sub">O Atlas completo</div><span class="preco">R$ 397</span><div class="btn">Subir · R$ 66,70 hoje</div></div></div>
<div class="aviso" style="max-width:760px">Subir vale na hora e cobra só a diferença até 28/12. Descer vale no fim do período já pago. O pagamento abre a página segura do Stripe: no Mac com Safari aparece o Apple Pay; no Windows, cartão, Google Pay ou Pix.</div>
<table style="max-width:860px"><tr><th>Hoje</th><th>Com a mudança</th></tr>
<tr><td>Celular abre o site “Minha conta”, sem botão de voltar para o app</td><td><b>Tela do próprio app, com voltar</b></td></tr>
<tr><td>Assinar ou subir de plano: só pelo site</td><td><b>No app, 3 toques + Apple Pay (uns 20 segundos)</b></td></tr>
<tr><td>Trocar o cartão e cancelar</td><td>Continuam na página segura (Stripe / site), como hoje</td></tr>
<tr><td>Taxa da Apple</td><td><b>Nenhuma:</b> o app é instalado pelo site, não pela App Store</td></tr>
<tr><td>Trabalho</td><td>1 entrega (~1 dia): tela no celular + atalho no computador, reaproveitando a troca de plano que já existe</td></tr></table>
</div></div></div>'''
page('computador', pc, 1340)
foto('celular', 1260, 980); foto('celular2', 1780, 980); foto('computador', 1340, 900)

# Descer de plano (Luiz 08/12: "se está no Master e quer passar para o Team?")
def chk(txt, on): return f'<div class="linha" style="padding:8px 0;border-bottom:1px solid #2A2E33"><span style="width:22px;height:22px;border-radius:6px;border:2px solid {"#C6F135" if on else "#4a4f56"};background:{"#C6F135" if on else "transparent"};display:grid;place-items:center;color:#141619;font-size:14px;font-weight:800">{"✓" if on else ""}</span><span class="sub" style="color:#EDEFEA">{txt}</span></div>'
d1 = cel('7 · Descer: escolher o Team', topo('Plano e computadores') + '''
<h1>Escolha o plano</h1>
<div class="seg"><span class="on">Mensal</span><span>Anual −20%</span></div>
<div class="card"><div class="linha" style="justify-content:space-between"><div><div class="forte">Start</div><div class="sub">Para usar na sua empresa</div></div><span class="preco">R$ 197</span></div></div>
<div class="card sel"><div class="linha" style="justify-content:space-between"><div><div class="forte">Team</div><div class="sub">Para começar a vender</div></div><span class="preco">R$ 297</span></div></div>
<div class="card" style="opacity:.75"><div class="linha" style="justify-content:space-between"><div><div class="forte">Master <span class="selo">seu plano</span></div><div class="sub">O Atlas completo</div></div><span class="preco">R$ 397</span></div></div>
<div class="aviso">Descer não cobra nada hoje. Você segue no Master até <b style="color:#EDEFEA">28/12</b>, o fim do mês já pago. Depois, R$ 297 por mês.</div>
<div class="btn" style="margin-top:auto">Ver o que muda</div>''')
d2 = cel('8 · Descer: o que muda e quais computadores param', topo('Escolha o plano') + '''
<h1 style="font-size:23px">Mudar para o Team em 28/12</h1>
<span class="mono">O que deixa de ter</span>
<div class="card" style="gap:6px;padding:12px 16px">
<div class="sub">• App Store e Google Play</div><div class="sub">• Vender fora do Brasil (inglês e dólar)</div><div class="sub">• Entrevistar as pessoas do teste</div><div class="sub">• Vender mais de 1 sistema (fica o <b style="color:#EDEFEA">Agenda da Barbearia</b>)</div></div>
<div class="aviso">Nada é apagado. As obras continuam suas, no seu GitHub, e o que já está no ar segue no ar.</div>
<span class="mono">O Team usa 2 computadores. Escolha 1 que para em 28/12</span>
<div class="card" style="gap:0;padding:4px 16px">''' + chk('Notebook do escritório · este', False) + chk('PC da recepção', True) + chk('Notebook do Rafael', False).replace('border-bottom:1px solid #2A2E33','') + '''</div>
<div class="btn" style="margin-top:auto">Confirmar a mudança em 28/12</div>
<span class="link" style="color:#B4BBB2">Agora não</span>''')
d3 = cel('9 · Mudança marcada (dá para voltar atrás)', topo('Conta') + '''
<h1>Plano e computadores</h1>
<div class="card"><div class="linha"><div class="bola">''' + SVG['estrela'] + '''</div><div style="flex:1"><div class="forte">Plano Master · mensal</div><div class="sub">R$ 397 por mês</div></div></div>
<div class="aviso" style="background:#3a2c12;color:#F2D49A;border:1px solid #5e4618">Em <b>28/12</b> muda para o <b>Team</b> (R$ 297). Nesse dia, o PC da recepção para.</div>
<div class="linha" style="gap:10px"><div class="btn sec" style="flex:1;height:46px;font-size:15px">Manter o Master</div><div class="btn" style="flex:1;height:46px;font-size:15px">Trocar de plano</div></div></div>
<div class="card" style="padding:10px 16px"><div class="pc-mini" style="border:0"><span><span class="ponto"></span><b>3 computadores ligados</b></span><span>de 4</span></div></div>
<p class="sub" style="font-size:13px">Mandamos um e-mail com a mudança. Uns dias antes de 28/12 o Atlas lembra no celular.</p>''')
pcd = '''<div style="display:flex;flex-direction:column;gap:10px"><span class="rot">10 · Site e computador · a mesma descida, em Minha conta › Trocar de plano</span><div class="pc">
<div class="menu"><b>ATLAS</b><span>Obras</span><span>Ajuda</span><span class="on">Plano e computadores</span><span>Contas</span></div>
<div class="pcorpo"><span class="mono">Conta › Trocar de plano</span><h1 style="font-size:30px">Mudar para o Team em 28/12</h1>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:18px;max-width:980px">
<div class="card"><span class="mono">O que deixa de ter</span><div class="sub">• App Store e Google Play</div><div class="sub">• Vender fora do Brasil (inglês e dólar)</div><div class="sub">• Entrevistar as pessoas do teste</div><div class="sub">• Vender mais de 1 sistema</div><div class="aviso">Nada é apagado. As obras continuam suas, no seu GitHub.</div></div>
<div class="card"><span class="mono">Escolha 1 computador que para em 28/12</span>''' + chk('Notebook do escritório · este', False) + chk('PC da recepção', True) + chk('Notebook do Rafael', False) + '''</div></div>
<div class="linha" style="gap:14px"><div class="btn" style="width:320px">Confirmar a mudança em 28/12</div><span class="link" style="color:#B4BBB2">Agora não</span></div>
<table style="max-width:980px"><tr><th>Já existe hoje (site)</th><th>O que entra agora</th></tr>
<tr><td>Descer vale no fim do período pago, sem cobrar nada</td><td><b>Igual, e também no app do celular e no app do computador</b></td></tr>
<tr><td>Escolher quais computadores param</td><td><b>Igual, com o nome de cada computador (hoje: “Computador 1, 2…”)</b></td></tr>
<tr><td>“Manter o plano de hoje” para desfazer</td><td><b>Igual</b></td></tr>
<tr><td>—</td><td><b>Novo: a lista do que deixa de ter, antes de confirmar</b></td></tr>
<tr><td>—</td><td><b>Novo: lembrete no celular uns dias antes</b></td></tr></table>
</div></div></div>'''
page('descer', ''.join([d1, d2, d3]), 1290)
page('descer-pc', pcd, 1340)
foto('descer', 1290, 980); foto('descer-pc', 1340, 900)
