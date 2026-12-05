import re, json
src=open('/home/claude/atlas/src/web/mapa-brasil.ts').read()
EST=re.findall(r"\{ uf: '(\w\w)', nome: '([^']+)', regiao: '\w+', d: '([^']+)' \}",src)
CEN=dict((u,(float(x),float(y))) for u,x,y in re.findall(r"(\w\w): \[([\d.]+), ([\d.]+)\]",src[src.index('CENTRO_UF'):]))
F='file:///home/claude/atlas/node_modules/@fontsource-variable'
P='file:///home/claude/representantes'
CSS=f'''
@font-face{{font-family:Geist;src:url({F}/geist/files/geist-latin-wght-normal.woff2);font-weight:100 900}}
@font-face{{font-family:GeistMono;src:url({F}/geist-mono/files/geist-mono-latin-wght-normal.woff2);font-weight:100 900}}
*{{box-sizing:border-box;margin:0}}body{{background:#141619;font-family:Geist,sans-serif;color:#EDEFEA;font-size:15px;line-height:1.45}}
.mono{{font-family:GeistMono,monospace;font-size:11px;letter-spacing:.12em;text-transform:uppercase;font-weight:500;color:#B4BBB2}}.lime{{color:#C6F135}}.mute{{color:#B4BBB2}}
.num{{font-family:GeistMono,monospace;font-weight:500}}
h1{{font-size:26px;line-height:1.15;font-weight:600;letter-spacing:-.02em}}h2{{font-size:18px;font-weight:600}}
.card{{background:#1E2125;border:1px solid #2C3036;border-radius:18px;padding:18px}}
.sel{{background:#2A3A12;border-color:#C6F135}}
.topo{{display:flex;align-items:center;justify-content:space-between;padding-bottom:14px;border-bottom:1px solid #2C3036}}
.logo{{display:flex;align-items:center;gap:8px}}.logo .mg{{height:18px}}.logo .nm{{height:11px}}
.chip{{display:inline-flex;align-items:center;height:28px;padding:0 12px;border-radius:14px;border:1px solid #3A3F46;font-size:12.5px;white-space:nowrap}}
.chip.on{{background:#2A3A12;border-color:#C6F135;color:#C6F135}}.chip.av{{border-color:#E0A93B;color:#E0A93B}}.chip.er{{border-color:#E5604D;color:#F08A7A}}
.btn{{display:inline-flex;align-items:center;justify-content:center;height:46px;padding:0 18px;border-radius:12px;background:#C6F135;color:#141619;font-weight:600;font-size:14.5px;white-space:nowrap}}
.btn.sec{{background:transparent;border:1px solid #3A3F46;color:#EDEFEA}}.btn.per{{background:transparent;border:1px solid #E5604D;color:#F08A7A}}
.bola{{flex:none;width:32px;height:32px;border-radius:16px;background:#C6F135;display:grid;place-items:center}}
.g{{display:grid;gap:12px}}.f{{display:flex;gap:12px}}.col{{display:flex;flex-direction:column;gap:12px}}
.big{{font-family:GeistMono,monospace;font-size:22px;color:#C6F135;font-weight:500;white-space:nowrap}}
.lin{{display:grid;gap:10px;align-items:center;padding:11px 0;border-bottom:1px solid #2A2E33;font-size:14px}}.lin.cab{{font-size:11px;color:#8E968C;font-family:GeistMono,monospace;letter-spacing:.1em;text-transform:uppercase;padding:6px 0}}
.r{{text-align:right}}
.barra{{height:10px;border-radius:5px;background:#2C3036;overflow:hidden}}.barra i{{display:block;height:100%;background:#C6F135;border-radius:5px}}
.abas{{display:flex;gap:6px;flex-wrap:wrap}}
.nota{{position:absolute;right:14px;top:14px}}
'''
def svg(p,cor='#141619',t=17): return f'<svg width="{t}" height="{t}" viewBox="0 0 24 24" fill="none" stroke="{cor}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">{p}</svg>'
IC={'link':'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>','graf':'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>','pes':'<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>','din':'<circle cx="12" cy="12" r="8.5"/><path d="M14.5 9.5c-.5-1-1.5-1.5-2.7-1.5-1.5 0-2.6.8-2.6 2s1 1.700 2.800 2 2.800.8 2.800 2-1.200 2-2.800 2c-1.300 0-2.300-.6-2.800-1.600M12 6.500v11"/>','mapa':'<path d="M9 4 3.5 6v14L9 18l6 2 5.500-2V4L15 6z"/><path d="M9 4v14M15 6v14"/>','seta':'<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>','alerta':'<path d="M12 4 2.500 20h19z"/><path d="M12 10v5M12 17.500v.5"/>'}
def bola(i): return f'<span class="bola">{svg(IC[i])}</span>'
def logo(): return f'<span class="logo"><img class="mg" src="{P}/monograma-fundo-escuro.png"><img class="nm" src="{P}/nome-atlas.png"></span>'
def mapa(pontos,w=300):
    paths=''.join(f'<path d="{d}" fill="#23272C" stroke="#3A3F46" stroke-width="1"/>' for u,n,d in EST)
    dots=''.join(f'<circle cx="{CEN[u][0]}" cy="{CEN[u][1]}" r="{9+min(n,300)**.5*1.5}" fill="#C6F135" fill-opacity=".85"/><text x="{CEN[u][0]}" y="{CEN[u][1]+5}" text-anchor="middle" font-family="GeistMono" font-size="15" font-weight="600" fill="#141619">{n}</text>' for u,n in pontos)
    return f'<svg viewBox="0 0 660 597" width="{w}">{paths}{dots}</svg>'
def pagina(nome,largura,corpo):
    open(f'{nome}.html','w').write(f'<!doctype html><meta charset="utf-8"><style>{CSS}body{{width:{largura}px;padding:22px}}</style>{corpo}')

# ---------- ADMIN 1: lista ----------
reps=[('Marina Duarte','Belo Horizonte, MG','MARINA','438','R$ 130.086,00','25,00%','R$ 32.521,50','on','Ativa'),
('Caio Figueiredo','Campinas, SP','CAIO','262','R$ 77.814,00','22,50%','R$ 17.508,15','on','Ativo'),
('Helena Prado','Recife, PE','HELENA','97','R$ 28.809,00','20,00%','R$ 5.761,80','on','Ativa'),
('Otávio Nunes','Curitiba, PR','OTAVIO','41','R$ 12.177,00','20,00%','R$ 2.435,40','av','Suspenso'),
('Bruna Teles','Goiânia, GO','BRUNA · recebe até 11/2027','18','R$ 5.346,00','20,00%','R$ 1.069,20','er','Desligada')]
cols='grid-template-columns:1.5fr 1.1fr .6fr 1.1fr .7fr 1.1fr 1.3fr'
linhas=''.join(f'<div class="lin" style="{cols}"><span><b>{n}</b><br><span class="mute" style="font-size:12.5px">código {c}</span></span><span class="mute">{ci}</span><span class="num r">{cl}</span><span class="num r">{fa}</span><span class="num r lime">{px}</span><span class="num r lime">{rc}</span><span class="r"><span class="chip {st}">{sr}</span></span></div>' for n,ci,c,cl,fa,px,rc,st,sr in reps)
abas=''.join(f'<span class="chip{" on" if a=="Representantes" else ""}">{a}</span>' for a in ['Clientes','Mapa','Travas','Radar','Representantes'])
pagina('admin-1',1000,f'''<div class="col" style="gap:16px">
<div class="topo">{logo()}<span class="mono">Painel do administrador</span></div>
<div class="abas">{abas}</div>
<div class="f" style="justify-content:space-between;align-items:flex-end"><div><span class="mono lime">Representantes</span><h1>Quem vende o Atlas e quanto cada um carrega</h1></div><span class="btn">Novo representante</span></div>
<div class="g" style="grid-template-columns:repeat(4,1fr)">
 <div class="card"><span class="mono">Representantes ativos</span><div class="big">3</div><span class="mute" style="font-size:13px">1 suspenso · 1 desligada</span></div>
 <div class="card"><span class="mono">Clientes nas carteiras</span><div class="big">856</div><span class="mute" style="font-size:13px">de 1.203 clientes do Atlas</span></div>
 <div class="card"><span class="mono">Faturamento das carteiras</span><div class="big">R$ 254.232,00</div><span class="mute" style="font-size:13px">em dezembro, até hoje</span></div>
 <div class="card sel"><span class="mono lime">Vai para os representantes</span><div class="big">R$ 59.296,05</div><span class="mute" style="font-size:13px">separado sozinho em cada pagamento</span></div>
</div>
<div class="card"><div class="lin cab" style="{cols}"><span>Representante</span><span>Cidade</span><span class="r">Clientes</span><span class="r">Faturou no mês</span><span class="r">Faixa</span><span class="r">Recebe no mês</span><span class="r">Situação</span></div>{linhas}
<p class="mute" style="font-size:12.5px;margin-top:10px">A faixa de cada mês é a que a carteira fechou no mês anterior. Toque em um representante para ver a carteira dele, suspender ou desligar.</p></div>
<div class="card" style="border-color:#E0A93B"><div class="f" style="align-items:flex-start">{bola('alerta')}<div><b>2 vendas sem representante definido</b><p class="mute" style="font-size:13.5px">Chegaram por um link que não é de ninguém. Você pode ligar cada uma a um representante ou deixar sem.</p></div><span class="btn sec" style="margin-left:auto">Resolver</span></div></div>
</div>''')

# ---------- ADMIN 2: detalhe ----------
cl=[('Padaria Trigo de Ouro','Team · mensal','R$ 297,00','on','Em dia'),('Clínica Sorriso Certo','Master · anual','R$ 3.811,20','on','Em dia'),('Oficina do Tonho','Start · mensal','R$ 197,00','av','Atrasado há 3 dias'),('Studio Corpo Leve','Team · mensal','R$ 297,00','on','Em dia'),('Mercadinho Bom Preço','Team · mensal','R$ 297,00','er','Cancelou em 28/11')]
c2='grid-template-columns:1.6fr 1.1fr .9fr 1.1fr'
lc=''.join(f'<div class="lin" style="{c2}"><b>{n}</b><span class="mute">{p}</span><span class="num r">{v}</span><span class="r"><span class="chip {s}">{t}</span></span></div>' for n,p,v,s,t in cl)
pagina('admin-2',1000,f'''<div class="col" style="gap:16px">
<div class="topo">{logo()}<span class="mono">Painel do administrador · Representantes</span></div>
<span class="mute">← Voltar aos representantes</span>
<div class="f" style="justify-content:space-between;align-items:flex-start"><div><span class="mono lime">Representante desde 03/2026</span><h1>Marina Duarte</h1><span class="mute">Belo Horizonte, MG · marina@exemplo.com.br · (31) 90000-0000</span></div><span class="chip on">Ativa</span></div>
<div class="g" style="grid-template-columns:1.2fr 1fr 1fr">
 <div class="card sel col" style="gap:8px"><span class="mono lime">Faixa de dezembro</span><div class="big">25,00%</div><span class="mute" style="font-size:13px">A carteira fechou novembro com R$ 124.740,00.</span><div class="barra"><i style="width:87%"></i></div><span style="font-size:13px">Faltam <b>R$ 19.914,00</b> para fechar dezembro na faixa de 27,50%.</span></div>
 <div class="card col" style="gap:6px"><span class="mono">Carteira</span><div class="big">438 clientes</div><span class="mute" style="font-size:13px">+21 em dezembro · 6 cancelaram</span><span class="mono" style="margin-top:6px">Faturou no mês</span><div class="big">R$ 130.086,00</div></div>
 <div class="card col" style="gap:6px"><span class="mono">Recebe no mês</span><div class="big">R$ 32.521,50</div><span class="mute" style="font-size:13px">separado sozinho em cada pagamento</span><span class="mono" style="margin-top:6px">Conta para receber</span><span class="chip on" style="align-self:flex-start">Stripe ligado</span></div>
</div>
<div class="g" style="grid-template-columns:1.6fr 1fr">
 <div class="card"><h2>Clientes da carteira</h2><div class="lin cab" style="{c2}"><span>Cliente</span><span>Plano</span><span class="r">Pagou no mês</span><span class="r">Situação</span></div>{lc}<p class="mute" style="font-size:12.5px;margin-top:10px">Mostrando 5 de 438. A carteira é do Atlas: o representante tem direito à participação, não aos clientes.</p></div>
 <div class="col">
  <div class="card col" style="gap:8px"><h2>Link e código dela</h2><div class="f" style="align-items:center">{bola('link')}<div><span class="num">atlas-ia.app.br/r/marina</span><br><span class="mute" style="font-size:13px">código MARINA</span></div></div><span class="btn sec">Ligar um cliente a ela à mão</span></div>
  <div class="card col" style="gap:8px"><h2>Se der problema</h2><span class="btn sec">Suspender</span><span class="mute" style="font-size:12.5px">Para de receber vendas novas agora. A carteira e o que ela recebe continuam.</span><span class="btn per">Desligar</span><span class="mute" style="font-size:12.5px">Encerra a parceria. Ela segue recebendo pelos clientes que trouxe, por até 12 meses, com o percentual de hoje (25,00%).</span></div>
 </div>
</div></div>''')

# ---------- REPRESENTANTE (celular) ----------
def fone(nome,ativo,corpo,alt=None):
    nav=''.join(f'<span class="chip{" on" if a==ativo else ""}">{a}</span>' for a in ['Início','Clientes','Propostas','Recebimentos'])
    pagina(nome,430,f'<div class="col" style="gap:14px"><div class="topo">{logo()}<span class="mono">Painel do representante</span></div><div class="abas">{nav}</div>{corpo}</div>')
fone('rep-1','Início',f'''
<div><span class="mono lime">Olá, Marina</span><h1>A sua carteira em dezembro</h1></div>
<div class="card sel col" style="gap:8px"><span class="mono lime">Você recebe neste mês</span><div class="big" style="font-size:28px">R$ 32.521,50</div><span style="font-size:13.5px">A sua faixa é <b>25,00%</b>, porque a carteira fechou novembro com R$ 124.740,00.</span></div>
<div class="g" style="grid-template-columns:1fr 1fr"><div class="card"><span class="mono">Clientes</span><div class="big">438</div><span class="mute" style="font-size:12.5px">+21 neste mês</span></div><div class="card"><span class="mono">Faturou no mês</span><div class="big" style="font-size:18px">R$ 130.086,00</div><span class="mute" style="font-size:12.5px">até hoje</span></div></div>
<div class="card col" style="gap:8px"><div class="f" style="align-items:center">{bola('graf')}<b>Próxima faixa: 27,50%</b></div><div class="barra"><i style="width:87%"></i></div><span style="font-size:13.5px">Faltam <b>R$ 19.914,00</b> neste mês, cerca de <b>67 clientes</b> no plano Team. Fechando dezembro acima de R$ 150.000,00, janeiro inteiro paga 27,50%.</span></div>
<div class="card col" style="gap:10px"><div class="f" style="align-items:center">{bola('link')}<div><b>O seu link de venda</b><br><span class="num" style="font-size:13.5px">atlas-ia.app.br/r/marina</span></div></div><div class="f"><span class="btn" style="flex:1">Copiar link</span><span class="btn sec" style="flex:1">Código MARINA</span></div><span class="mute" style="font-size:12.5px">Quem assina pelo link ou digita o código entra na sua carteira sozinho.</span></div>
<div class="card col" style="gap:6px"><div class="f" style="align-items:center">{bola('mapa')}<b>Onde estão os seus clientes</b></div><div style="display:grid;place-items:center">{mapa([('MG',301),('SP',74),('RJ',28),('BA',14),('GO',11),('PR',6),('PE',4)],330)}</div><span class="mute" style="font-size:12.5px">Mais clientes: Minas Gerais (301), São Paulo (74), Rio de Janeiro (28).</span></div>''')
lc2=''.join(f'<div class="card col" style="gap:6px;padding:14px"><div class="f" style="justify-content:space-between;align-items:center"><b>{n}</b><span class="chip {s}">{t}</span></div><span class="mute" style="font-size:13px">{p} · pagou {v} neste mês</span><span style="font-size:13px">Rende para você: <b class="lime num">{rv}</b></span></div>' for (n,p,v,s,t),rv in zip(cl,['R$ 74,25','R$ 952,80','R$ 0,00','R$ 74,25','R$ 0,00']))
fone('rep-2','Clientes',f'''
<div><span class="mono lime">438 clientes</span><h1>Quem está na sua carteira</h1></div>
<div class="abas"><span class="chip on">Todos</span><span class="chip">Em dia · 419</span><span class="chip av">Atrasados · 13</span><span class="chip er">Cancelados · 6</span></div>
{lc2}
<div class="card" style="border-color:#E0A93B"><div class="f" style="align-items:flex-start">{bola('alerta')}<div><b>13 clientes com pagamento atrasado</b><p class="mute" style="font-size:13px">Enquanto não pagam, não entram na sua conta do mês. Vale um contato seu.</p></div></div></div>''')
def cartao(n,d,v,extra=''): return f'<div class="card" style="padding:12px;border-radius:14px"><b style="font-size:14px">{n}</b><br><span class="mute" style="font-size:12.5px">{d}</span><br><span class="num lime" style="font-size:12.5px">{v}</span>{extra}</div>'
def coluna(t,q,cards,sel=False): return f'<div class="col" style="gap:8px;min-width:0"><div class="f" style="justify-content:space-between;align-items:center"><span class="mono{" lime" if sel else ""}">{t}</span><span class="chip">{q}</span></div>{cards}</div>'
kan=f'''<div class="g" style="grid-template-columns:repeat(4,1fr);align-items:start">
{coluna('Contato novo','3',cartao('Pet Shop Amigo Fiel','indicado pela Padaria Trigo de Ouro','Team')+cartao('Auto Escola Via Certa','veio pelo seu link','Start')+cartao('Buffet Sabor & Festa','conheceu no evento do Sebrae','Team'))}
{coluna('Conversando','2',cartao('Imobiliária Chave Nova','reunião na terça, 09/12','Master')+cartao('Academia Pulso','quer ver um sistema pronto','Team'))}
{coluna('Proposta enviada','2',cartao('Escola Pequeno Sábio','mandou o link em 02/12','Master · anual','<div style="margin-top:6px"><span class="chip av">sem resposta há 2 dias</span></div>')+cartao('Lava-jato Brilho','vai decidir até sexta','Start'))}
{coluna('Fechou','2',cartao('Clínica Sorriso Certo','assinou em 01/12','Master · anual')+cartao('Studio Corpo Leve','assinou em 30/11','Team'),True)}
</div>'''
pagina('rep-3',1000,f'''<div class="col" style="gap:14px"><div class="topo">{logo()}<span class="mono">Painel do representante</span></div>
<div class="abas"><span class="chip">Início</span><span class="chip">Clientes</span><span class="chip on">Propostas</span><span class="chip">Recebimentos</span></div>
<div class="f" style="justify-content:space-between;align-items:flex-end"><div><span class="mono lime">Suas propostas</span><h1>Arraste o cartão conforme a conversa anda</h1></div><span class="btn">Novo contato</span></div>
{kan}
<div class="f"><div class="card" style="flex:1"><span class="mono">Perdeu neste mês</span><div class="big">2</div><span class="mute" style="font-size:12.5px">ficam guardados em “Perdidos”</span></div><div class="card" style="flex:1"><span class="mono">Em negociação</span><div class="big">R$ 2.970,00</div><span class="mute" style="font-size:12.5px">por mês, se todos fecharem</span></div><div class="card sel" style="flex:1"><span class="mono lime">Quando fecha</span><span style="font-size:13.5px;display:block;margin-top:4px">Quem assina pelo seu link vai sozinho para “Fechou” e entra na carteira.</span></div></div>
<p class="mute" style="font-size:12.5px">No celular, as colunas viram uma lista de passar para o lado, e o cartão muda de coluna com um toque em “Mover”.</p></div>''')
meses=[('Dezembro (até hoje)','R$ 130.086,00','25,00%','R$ 32.521,50'),('Novembro','R$ 124.740,00','25,00%','R$ 31.185,00'),('Outubro','R$ 121.176,00','22,50%','R$ 27.264,60'),('Setembro','R$ 109.890,00','22,50%','R$ 24.725,25')]
lm=''.join(f'<div class="card col" style="gap:4px;padding:14px"><div class="f" style="justify-content:space-between"><b>{m}</b><span class="num lime">{r}</span></div><span class="mute" style="font-size:13px">carteira faturou {f} · faixa {p}</span></div>' for m,f,p,r in meses)
fone('rep-4','Recebimentos',f'''
<div><span class="mono lime">Recebimentos</span><h1>Quanto entrou para você</h1></div>
<div class="card sel col" style="gap:6px"><span class="mono lime">Como você recebe</span><span style="font-size:13.5px">A sua parte é separada sozinha em cada pagamento do cliente e cai na sua conta. No plano anual, você recebe quando o cliente paga o ano.</span><span class="chip on" style="align-self:flex-start">Conta para receber ligada</span></div>
{lm}
<div class="card col" style="gap:6px"><div class="f" style="align-items:center">{bola('din')}<b>Últimos pagamentos</b></div>
<div class="lin" style="grid-template-columns:1.4fr .8fr .9fr"><span>Clínica Sorriso Certo</span><span class="mute">01/12</span><span class="num r lime">R$ 952,80</span></div>
<div class="lin" style="grid-template-columns:1.4fr .8fr .9fr"><span>Padaria Trigo de Ouro</span><span class="mute">02/12</span><span class="num r lime">R$ 74,25</span></div>
<div class="lin" style="grid-template-columns:1.4fr .8fr .9fr"><span>Studio Corpo Leve</span><span class="mute">03/12</span><span class="num r lime">R$ 74,25</span></div></div>''')
