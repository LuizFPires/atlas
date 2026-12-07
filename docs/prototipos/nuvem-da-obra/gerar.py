import os
os.chdir('/home/claude/nuvem-obra')
exec(open('/home/claude/nuvem-obra/base.py').read())
os.chdir('/home/claude/nuvem-obra')
CSS+='''
.lug{display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:14px;background:#1E2125;border:1px solid #2C3036;font-size:14px}
.lug small{display:block;color:#A9B0A7;font-size:12.5px}
.ponto{width:10px;height:10px;border-radius:5px;flex:none}
.opc{display:flex;gap:12px;padding:14px 16px;border-radius:16px;border:1px solid #2C3036;background:#1A1D21}
.opc.sel{border-color:#C6F135;background:#1E2615}
.radio{flex:none;width:20px;height:20px;border-radius:10px;border:2px solid #5A6068;margin-top:2px}
.opc.sel .radio{border-color:#C6F135;box-shadow:inset 0 0 0 4px #1E2615;background:#C6F135}
.amb{background:#2A2312;border:1px solid #E0A93B;border-radius:16px;padding:14px 16px}
.verm{background:#2A1614;border:1px solid #E06B5B;border-radius:16px;padding:14px 16px}
.tag{display:inline-flex;height:20px;align-items:center;padding:0 8px;border-radius:10px;font-family:GeistMono,monospace;font-size:10px;font-weight:600;letter-spacing:.08em}
.flu{display:grid;grid-template-columns:1fr 60px 1fr 60px 1fr;align-items:center;gap:0}
.cx2{display:flex;gap:8px;align-items:flex-start;font-size:13.5px}
.cxq{flex:none;width:18px;height:18px;border-radius:5px;border:1.5px solid #5A6068;margin-top:1px}
.tabT{display:grid;grid-template-columns:1.4fr 1fr 1fr}.tabT>div{padding:10px 8px;border-bottom:1px solid #2A2E33;font-size:13.5px}
.tabT .c{font-family:GeistMono,monospace;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:#8E968C}
'''
IC.update({'pc':'<rect x="3.500" y="5" width="17" height="11" rx="1.500"/><path d="M2 19h20"/>',
 'nuvem':'<path d="M7 18h10a4 4 0 0 0 .600-7.950A5.500 5.500 0 0 0 6.900 9.100 4.500 4.500 0 0 0 7 18z"/>',
 'cadeado':'<rect x="5" y="10.500" width="14" height="10" rx="2"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3"/>',
 'aberto':'<rect x="5" y="10.500" width="14" height="10" rx="2"/><path d="M8 10.500V7.500a4 4 0 0 1 7.700-1.500"/>',
 'relogio':'<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
 'troca':'<path d="M4 9h13l-3.500-3.500M20 15H7l3.500 3.500"/>'})
def ico(n,cor='#EDEFEA',t=18): return svg(IC[n],cor,t)
SALDO=lambda usado,txt,cor='#C6F135': f'<div class="card col" style="gap:8px"><div class="f" style="justify-content:space-between;align-items:center"><span class="mono">Minutos grátis do GitHub</span><span class="num" style="font-size:13px">{usado}</span></div><div class="barra" style="height:8px"><i style="width:{usado.split("%")[0]}%;background:{cor}"></i></div><span class="mute" style="font-size:13px">{txt}</span></div>'

def celt(nome,rot,corpo):
    open(f'{nome}.html','w').write(f'<!doctype html><meta charset="utf-8"><style>{CSS}body{{width:430px;padding:0}}</style><div style="padding:18px 18px 22px" class="col" style="gap:14px"><div class="f" style="justify-content:space-between;align-items:center"><span class="mono">← Obras</span><span class="mono lime">{rot}</span></div>{corpo}</div>')

# ===== C1 — computador: instalação, passo "Onde a obra anda" =====
comp('c1','1 · No computador, uma vez só',
 '<div style="display:grid;grid-template-columns:1fr 420px;gap:22px">'
 '<div class="col" style="gap:14px">'
 '<span class="mono">Passo 4 de 4 · Onde a sua obra vai trabalhar</span>'
 '<h2 style="font-size:26px;max-width:640px">Quer que a obra continue mesmo com o computador desligado?</h2>'
 '<span class="mute" style="font-size:15px;max-width:640px">Quando o computador desliga, a obra pode seguir numa máquina do GitHub, que é seu. Você acompanha e decide tudo pelo celular. Quando o computador liga de novo, a obra volta para ele sozinha.</span>'
 f'<div class="opc sel"><span class="radio"></span><div class="col" style="gap:4px"><b>Computador ou nuvem <span class="tag" style="background:#C6F135;color:#141619">RECOMENDADO</span></b><span class="mute" style="font-size:13.5px">Ligado, a obra anda no computador. Desligado, anda na nuvem do seu GitHub. Usa os minutos grátis do GitHub (cerca de 33 horas de obra por mês).</span></div></div>'
 f'<div class="opc"><span class="radio"></span><div class="col" style="gap:4px"><b>Só com o computador ligado</b><span class="mute" style="font-size:13.5px">Desligou o computador, a obra espera. O celular continua mostrando tudo e guardando os seus pedidos.</span></div></div>'
 '<div class="q">Dá para trocar depois, em Conta.</div>'
 '</div>'
 '<div class="card col" style="gap:12px;align-self:start"><span class="mono">O que o Atlas faz agora (≈ 1 minuto)</span>'
 +''.join(f'<div class="lug">{bola(i)}<div><b>{t}</b><small>{s}</small></div><span class="seta" style="margin-left:auto;color:{c}">{e}</span></div>' for i,t,s,e,c in [
   ('nuvem','Autorizar o Claude na nuvem','Você só clica em Autorizar no navegador','✓','#C6F135'),
   ('link','Liberar o Atlas no seu GitHub','Um clique: o Atlas só pode dar a partida na obra','…','#E0A93B'),
   ('cadeado','Guardar a chave no cofre do GitHub','O Atlas faz sozinho. A chave não fica em arquivo nem com o Atlas','','#5A6068')])
 +'<span class="btn" style="width:100%">Continuar</span><span class="mute" style="font-size:12.5px;text-align:center">Pagamento de minutos extras, se um dia precisar, é com o GitHub. O Atlas não cobra nada por isso.</span></div>'
 '</div>',titulo='Instalação do Atlas')

# ===== C2 — computador: tela da obra mostrando onde está rodando =====
comp('c2','2 · Tela da obra no computador',
 '<div style="display:grid;grid-template-columns:1fr 380px;gap:18px">'
 '<div class="c3d" style="height:520px"><div class="sobre" style="left:14px;top:14px"><span class="mono lime">● Trabalhando neste computador</span><br><span style="font-size:13px">Etapa 5 de 8 · Confirmação por WhatsApp</span></div></div>'
 '<div class="col" style="gap:12px">'
 f'<div class="card col" style="gap:10px"><span class="mono">Onde a obra está trabalhando</span>'
 f'<div class="lug" style="border-color:#C6F135">{bola("pc")}<div><b>Neste computador</b><small>Mais rápido e não gasta minutos</small></div><span class="ponto" style="background:#C6F135;margin-left:auto"></span></div>'
 f'<div class="lug">{bola("nuvem")}<div><b>Nuvem do GitHub</b><small>Assume sozinha se você desligar</small></div><span class="ponto" style="background:#3A3F46;margin-left:auto"></span></div>'
 '<span class="mute" style="font-size:13px">Pode desligar quando quiser. O Atlas guarda o trabalho no GitHub e a nuvem continua do mesmo ponto em 1 a 2 minutos.</span></div>'
 +SALDO('29% usado','1.420 de 2.000 minutos sobrando · dá para ~23 h de obra · renova dia 1º')
 +'</div></div>')

# ===== P1 — celular: computador desligado, rodando na nuvem =====
celt('p1','3 · Celular, computador desligado',
 '<h2 style="font-size:22px">Agenda da Barbearia do Zé</h2>'
 '<div class="c3dcel" style="height:230px"><div class="sobre" style="left:10px;top:10px;padding:8px 12px"><span class="mono lime">● Trabalhando na nuvem</span><br><span class="num" style="font-size:26px;color:#C6F135">54%</span> <span class="mute" style="font-size:12.5px">etapa 5 de 8</span></div></div>'
 f'<div class="lug">{bola("nuvem")}<div><b>Seu computador está desligado</b><small>A obra seguiu na nuvem do seu GitHub às 22:14</small></div></div>'
 +SALDO('71% usado','580 minutos sobrando · dá para ~9 h de obra · renova dia 1º')
 +f'<div class="atl">{bola("olho")}<div><b>Ver como está ficando</b></div><span class="seta">›</span></div>'
 f'<div class="atl">{bola("fala")}<div><b>Pedir mudança</b></div><span class="seta">›</span></div>'
 '<div class="q">Tudo funciona igual daqui: aprovar, pedir mudança, ligar contas, colocar no ar.</div>')

# ===== P2 — celular: minutos acabando, escolhas =====
celt('p2','4 · Minutos acabando',
 '<div class="amb col" style="gap:8px"><div class="f" style="align-items:center;gap:10px">'+ico('relogio','#E0A93B')+'<b>Os minutos grátis do GitHub estão acabando</b></div>'
 '<span style="font-size:14px">Sobram 40 minutos, menos de 1 hora de obra. Eles renovam dia 1º (daqui a 9 dias). Quando acabarem, a obra pausa sem perder nada. Como você quer seguir?</span></div>'
 f'<div class="opc sel"><span class="radio"></span><div class="col" style="gap:4px"><b>Esperar o computador ligar <span class="tag" style="background:#C6F135;color:#141619">RECOMENDADO</span></b><span class="mute" style="font-size:13px">Assim que você ligar, a obra volta para ele. Não gasta nada.</span></div></div>'
 f'<div class="opc"><span class="radio"></span><div class="col" style="gap:4px"><b>Esperar os minutos renovarem</b><span class="mute" style="font-size:13px">A obra retoma sozinha dia 1º.</span></div></div>'
 f'<div class="opc"><span class="radio"></span><div class="col" style="gap:4px"><b>Comprar minutos no GitHub</b><span class="mute" style="font-size:13px">Pago direto ao GitHub, no seu cartão. O Atlas não recebe nada. Cerca de US$ 0,006 por minuto (uns US$ 0,40 por hora de obra).</span></div></div>'
 f'<div class="opc"><span class="radio"></span><div class="col" style="gap:4px"><b>Deixar o código aberto por um tempo <span class="tag" style="border:1px solid #E06B5B;color:#E06B5B">TEM RISCO</span></b><span class="mute" style="font-size:13px">No GitHub, código aberto não gasta minutos. Mas qualquer pessoa pode ver e copiar.</span></div></div>'
 '<span class="btn" style="width:100%">Confirmar</span>')

# ===== P3 — celular: tela do risco de abrir o código =====
celt('p3','5 · Antes de abrir o código',
 '<h2 style="font-size:22px">Deixar o código do seu sistema aberto?</h2>'
 '<div class="verm col" style="gap:10px"><b>Entenda o risco antes de decidir</b>'
 +''.join(f'<div class="cx2">{ico(i,c,16)}<span>{t}</span></div>' for i,c,t in [
   ('aberto','#E06B5B','Enquanto estiver aberto, <b>qualquer pessoa na internet pode ver e copiar o código</b> do seu sistema, inclusive concorrentes.'),
   ('alerta','#E06B5B','Quem copiar <b>fica com a cópia para sempre</b>. Fechar depois não apaga o que já foi copiado.'),
   ('cadeado','#C6F135','<b>Ficam protegidos:</b> senhas, chaves e os dados dos seus clientes. Eles ficam no cofre do GitHub e no seu banco, não no código.'),
   ('ok','#C6F135','O Atlas confere antes de abrir que não há nenhuma senha no código. Se achar, ele não abre.')])
 +'</div>'
 '<div class="card col" style="gap:8px"><span class="mono">Quando volta a fechar</span><span style="font-size:14px">O Atlas fecha sozinho quando os minutos renovarem (dia 1º) ou quando o seu computador ligar, o que vier primeiro. Você também pode fechar a qualquer hora por aqui.</span></div>'
 '<div class="cx2"><span class="cxq"></span><span>Entendi que qualquer pessoa pode copiar o meu código enquanto estiver aberto, e que a cópia não some.</span></div>'
 '<span class="btn" style="width:100%;background:#3A3F46;color:#8E968C">Abrir até dia 1º</span>'
 '<span class="btn sec" style="width:100%">Prefiro esperar</span>')

# ===== P4 — celular: devolvendo para o computador =====
celt('p4','6 · O computador ligou',
 '<h2 style="font-size:22px">Agenda da Barbearia do Zé</h2>'
 '<div class="card col" style="gap:12px"><span class="mono lime">● Voltando para o computador</span>'
 f'<div class="f" style="align-items:center;gap:10px">{bola("nuvem")}<span style="color:#5A6068">→</span>{bola("pc")}</div>'
 '<span style="font-size:14.5px">Seu computador ligou às 08:02. A nuvem termina a etapa que estava fazendo, guarda no GitHub e entrega a obra. <b>Falta ≈ 4 min.</b></span>'
 '<div class="barra" style="height:6px"><i style="width:70%"></i></div></div>'
 '<div class="q">Os dois nunca trabalham ao mesmo tempo. Um entrega e só então o outro pega, sempre do ponto mais novo. Assim nenhum arquivo fica desatualizado.</div>'
 +SALDO('98% usado','A nuvem para de gastar assim que entregar a obra')
 +'<span class="mute" style="font-size:13px;text-align:center">Código aberto? Fecha agora também, porque o computador ligou.</span>')

# ===== M — como não briga + impacto no tempo =====
def caixa(i,t,s,cor='#2C3036'): return f'<div class="card col" style="gap:6px;border-color:{cor}"><div class="f" style="gap:10px;align-items:center">{bola(i)}<b>{t}</b></div><span class="mute" style="font-size:13px">{s}</span></div>'
comp('m1','Como funciona por dentro',
 '<span class="mono">Um lugar só guarda a versão oficial: o GitHub do cliente</span>'
 '<div class="flu">'+caixa('pc','Computador','Trabalha e manda cada passo para o GitHub assim que termina')+'<span style="text-align:center;color:#C6F135;font-size:22px">⇄</span>'
 +caixa('link','GitHub do cliente','A versão oficial da obra: código, plano e diário','#C6F135')+'<span style="text-align:center;color:#C6F135;font-size:22px">⇄</span>'
 +caixa('nuvem','Nuvem do GitHub','Começa baixando a versão mais nova e devolve cada passo pronto')+'</div>'
 '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px">'
 +caixa('cadeado','Uma vez de cada','O servidor do Atlas guarda só "quem está com a obra agora". O outro lado nunca começa enquanto esse não entregar.')
 +caixa('troca','Entrega no fim do passo','Ninguém para no meio de um arquivo. Quem estava trabalhando termina o passo, guarda e entrega.')
 +caixa('alerta','Desligou de repente?','Perde só o passo que estava pela metade. A nuvem refaz esse passo a partir do último que foi guardado.')+'</div>'
 '<span class="mono" style="margin-top:6px">Impacto no tempo do dono</span>'
 '<div class="card" style="padding:6px 16px"><div class="tabT"><div class="c">Momento</div><div class="c">Hoje</div><div class="c">Com a nuvem</div>'
 +''.join(f'<div><b>{a}</b></div><div>{b}</div><div>{c}</div>' for a,b,c in [
   ('Instalação','—','+ ≈ 1 minuto, uma vez só'),
   ('Desligar o computador','a obra para','segue na nuvem em 1 a 2 min'),
   ('Cada etapa na nuvem','—','≈ igual ao computador (+1 a 2 min para começar)'),
   ('Ligar o computador de novo','continua','volta para ele em até ~10 min (fim do passo)'),
   ('Cliques a mais no dia a dia','—','nenhum')])
 +'</div></div>'
 '<div class="q">DECISÃO MINHA (para o Luiz conferir): o código aberto fecha sozinho quando os minutos renovam ou quando o computador liga; e o Atlas se recusa a abrir se achar alguma senha no código.</div>',titulo='Computador e nuvem sem arquivo desatualizado')

for k,n in [('c1','1-computador-instalacao'),('c2','2-computador-obra'),('m1','7-como-funciona')]: foto(k,n,1440,1.25)
for k,n in [('p1','3-celular-na-nuvem'),('p2','4-celular-minutos-acabando'),('p3','5-celular-abrir-codigo'),('p4','6-celular-computador-ligou')]: foto(k,n,430,2)
