import subprocess, os
from PIL import Image
exec(open('/home/claude/reps/gerar.py').read().split('# ---------- ADMIN 1')[0])
CSS+='''
.et{display:grid;grid-template-columns:34px 1fr;gap:10px;padding:12px 0;border-top:1px solid #2A2E33}
.et .n{font-family:GeistMono,monospace;font-size:13px;color:#C6F135;font-weight:600}
.et b{font-size:15.5px}.et small{display:block;font-size:13.5px;color:#A9B0A7;margin-top:2px}
.tf{display:flex;gap:8px;align-items:flex-start;font-size:13.5px;color:#D5D9D2;margin-top:6px}
.cx{flex:none;width:16px;height:16px;border-radius:5px;border:1.5px solid #5A6068;margin-top:2px}
.cx.ok{background:#C6F135;border-color:#C6F135}
.novo{display:inline-flex;height:20px;align-items:center;padding:0 8px;border-radius:10px;background:#C6F135;color:#141619;font-family:GeistMono,monospace;font-size:10px;font-weight:600;letter-spacing:.08em;margin-left:6px;vertical-align:middle}
.igual{display:inline-flex;height:20px;align-items:center;padding:0 8px;border-radius:10px;border:1px solid #5A6068;color:#A9B0A7;font-family:GeistMono,monospace;font-size:10px;letter-spacing:.08em;margin-left:6px;vertical-align:middle}
.tab{display:grid;grid-template-columns:1.25fr .8fr .95fr;gap:0}
.tab>div{padding:11px 8px;border-bottom:1px solid #2A2E33;font-size:13.5px}
.tab .c{font-family:GeistMono,monospace;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:#8E968C}
.tab .v{font-family:GeistMono,monospace}
.q{border-left:3px solid #C6F135;padding:2px 0 2px 12px;font-size:14px}
'''
IC.update({'ok':'<path d="M5 12.5l4.500 4.500L19 7.500"/>','doc':'<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>','rel':'<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>'})
def tela(nome,rot,titulo,corpo,sub=''):
    pagina(nome,430,f'<div class="col" style="gap:14px"><div class="topo">{logo()}<span class="mono">Protótipo · projeto da obra</span></div><div><span class="mono lime">{rot}</span><h2 style="margin-top:4px">{titulo}</h2>{f"<span class=mute style=font-size:13.5px>{sub}</span>" if sub else ""}</div>{corpo}</div>')
def et(n,nome,desc,tarefas=None,ok=0):
    t=''.join(f'<div class="tf"><span class="cx{" ok" if i<ok else ""}"></span><span>{x}</span></div>' for i,x in enumerate(tarefas or []))
    return f'<div class="et"><span class="n">{n}</span><div><b>{nome}</b><small>{desc}</small>{t}</div></div>'
BTN='<span class="btn" style="width:100%">Começar a obra →</span>'
PREV=lambda dias: f'<div class="card col" style="gap:6px"><span class="mono">Previsão no seu plano</span><span><span class="big">{dias}</span> <span class="mute">com pausas da cota</span></span></div>'

# 1 — Aprovar hoje
tela('a1','Como é hoje','Aprovar o plano da obra',
 '<div class="card" style="padding:6px 18px 10px">'
 +et('M1','Entrada e cadastro','Tela de entrar, cadastro do dono e da equipe')
 +et('M2','Produtos e estoque','Cadastro de produtos, entrada e saída de peças')
 +et('M3','Vendas','Registrar venda e baixar do estoque')
 +et('M4','Avisos e relatório','Aviso de peça acabando e o que mais vende')
 +'</div>'+PREV('2 dias')+BTN
 +'<span class="mute" style="font-size:13px">Espera para o plano aparecer: cerca de 1 minuto e meio (é o que a tela mostra hoje).</span>',
 'Exemplo: sistema de estoque de uma loja de roupas.')

# 2 — Aprovar proposto
tela('a2','Como fica','A mesma tela, o mesmo botão',
 '<span class="mono">O que cada etapa entrega <span class="novo">NOVO</span></span><div class="card" style="padding:6px 18px 10px">'
 +et('M1','Entrada e cadastro','Tela de entrar, cadastro do dono e da equipe',['O dono entra com e-mail e senha','O dono cadastra uma vendedora','A vendedora só vê o que é dela','Esqueci a senha funciona'])
 +et('M2','Produtos e estoque','Cadastro de produtos, entrada e saída de peças',['Cadastrar produto com tamanho e cor','Dar entrada de peças','O estoque nunca fica negativo'])
 +et('M3','Vendas','Registrar venda e baixar do estoque',['Registrar venda de várias peças','A venda baixa o estoque na hora','Desconto só com a senha do dono'])
 +et('M4','Avisos e relatório','Aviso de peça acabando e o que mais vende',['Aviso com 3 peças ou menos','Lista do que mais vendeu no mês'])
 +'</div>'+PREV('2 dias')+BTN
 +'<div class="q">Nenhuma tela nova, nenhuma pergunta nova, nenhuma aprovação a mais. O que muda: cada etapa mostra o que vai ser entregue.</div>',
 'O cliente lê se quiser. Para começar, continua sendo um toque só.')

# 3 — a obra andando
tela('a3','Durante a obra','O Atlas escreve o projeto sozinho, antes da primeira etapa',
 '<div class="card sel col" style="gap:8px;padding:16px"><div class="f" style="align-items:center">'+bola('doc')+'<div><b>Projeto da obra escrito</b> <span class="novo">NOVO</span><br><span class="mute" style="font-size:13px">5 tipos de dado · 9 regras · quem vê o quê</span></div></div><span class="mute" style="font-size:13px">O Atlas fez isso sozinho, logo que a obra começou. Você não precisa ler nem aprovar.</span><span style="font-size:13.5px;color:#C6F135;font-weight:600">Ver o projeto</span></div>'
 +'<div class="card" style="padding:14px 18px"><div class="f" style="justify-content:space-between;align-items:baseline"><span class="mono">Avanço da obra</span><span class="big">31%</span></div><div class="barra" style="margin:10px 0 4px"><i style="width:31%"></i></div>'
 +et('M1','Entrada e cadastro','Pronta',['O dono entra com e-mail e senha','O dono cadastra uma vendedora','A vendedora só vê o que é dela','Esqueci a senha funciona'],4)
 +et('M2','Produtos e estoque','Construindo agora',['Cadastrar produto com tamanho e cor','Dar entrada de peças','O estoque nunca fica negativo'],1)
 +'</div><div class="q">Hoje toda etapa tem as mesmas 3 tarefas ("Construir", "Testar", "Conferir"). Com tarefas de verdade, o avanço anda aos poucos e o cliente vê o que já funciona.</div>',
 'O cliente só acompanha, como hoje.')

# 4 — ver o projeto (opcional)
tela('a4','Opcional','"Ver o projeto": para quem quiser conferir',
 '<div class="card col" style="gap:10px"><span class="mono lime">O que o sistema guarda</span><span style="font-size:14px"><b>Produtos</b>: nome, tamanho, cor, preço, quantas peças tem<br><b>Vendas</b>: quem vendeu, quando, quais peças, valor<br><b>Pessoas</b>: o dono e as vendedoras</span></div>'
 +'<div class="card col" style="gap:10px"><span class="mono lime">Quem pode ver e mudar</span><span style="font-size:14px"><b>Dono</b>: vê e muda tudo<br><b>Vendedora</b>: vê os produtos, registra venda, vê só as vendas dela<br><b>Quem não entrou</b>: não vê nada</span></div>'
 +'<div class="card col" style="gap:10px"><span class="mono lime">Regras</span><span style="font-size:14px"><b>R1.</b> O estoque nunca fica abaixo de zero.<br><span class="mute">Exemplo: tem 2 camisas, tentar vender 3 → o sistema não deixa.</span></span><span style="font-size:14px"><b>R2.</b> Desconto acima de 10% pede a senha do dono.<br><span class="mute">Exemplo: R$ 100,00 com 15% → pede a senha.</span></span><span style="font-size:14px"><b>R3.</b> Avisa quando sobrar 3 peças ou menos.</span></div>'
 +'<span class="btn sec" style="width:100%">Algo está errado? Falar com o Atlas</span>'
 +'<div class="q">Em português simples, tirado do que o cliente contou e das telas que ele aprovou. Quem constrói cada etapa lê este arquivo, em vez de deduzir tudo de novo.</div>',
 'Ninguém é obrigado a abrir. Serve para o cliente curioso e, principalmente, para os agentes.')

# 5 — tempo
L=[('O que o cliente faz','aprova o plano','a mesma coisa'),('Telas e toques até começar','as de hoje','as mesmas'),('Espera pelo plano','~1 min 30 s','~2 min'),('Perguntas ou telas a mais','—','nenhuma'),('Escrever o projeto','não existe','3 a 5 min, sozinho, com a obra já andando'),('Cada etapa da obra','lê o relato e todas as telas de novo','lê o projeto e a tela da etapa')]
linhas='<div class="c">&nbsp;</div><div class="c">Hoje</div><div class="c">Proposta</div>'+''.join(f'<div><b>{a}</b></div><div class="v">{b}</div><div class="v">{c}</div>' for a,b,c in L)
tela('a5','Impacto no tempo','O que muda na espera do cliente',
 f'<div class="card" style="padding:8px 14px"><div class="tab">{linhas}</div></div>'
 +'<div class="card col" style="gap:8px"><div class="f" style="align-items:center">'+bola('rel')+'<b>De onde vêm esses números</b></div><span style="font-size:13.5px"><b>Vem do Atlas:</b> o "1 min 30 s" de hoje é o tempo que a própria tela anuncia ao cliente. Eu não cronometrei.<br><b>Estimado por mim, sem medir:</b> os "2 min" do plano com tarefas e os "3 a 5 min" do projeto.<br><b>Não sei ainda:</b> se cada etapa fica mais rápida ou mais lenta. A aposta é que fica mais rápida e erra menos, mas isso só o teste semanal de construção mostra.</span></div>'
 +'<div class="q">Para não decidir no escuro: eu construo, o teste semanal de construção (que já roda) passa a anotar o tempo de cada etapa, e você compara com as semanas anteriores.</div>')

N={'a1':'1-aprovar-hoje','a2':'2-aprovar-proposto','a3':'3-obra-andando','a4':'4-ver-o-projeto','a5':'5-impacto-no-tempo'}
for k,n in N.items():
    subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=2','--window-size=430,2600',f'--screenshot=/home/claude/projeto-obra/{k}.png',f'file:///home/claude/projeto-obra/{k}.html'],capture_output=True,timeout=90)
    im=Image.open(f'{k}.png').convert('RGB'); w,h=im.size; px=im.load(); bg=px[2,2]; y=h-1
    while y>0 and all(px[x,y]==bg for x in range(0,w,7)): y-=1
    im.crop((0,0,w,min(h,y+44))).save(f'{n}.png'); print(n, im.size, y)
