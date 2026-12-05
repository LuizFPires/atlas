import subprocess
from PIL import Image
src=open('gerar.py').read()
exec(src.split('# 1 — Aprovar hoje')[0])
CSS+='''
.app{display:grid;grid-template-columns:210px 1fr;gap:0;min-height:640px}
.lat{background:#0E1012;border-right:1px solid #2C3036;padding:20px 16px;display:flex;flex-direction:column;gap:6px}
.it{display:flex;align-items:center;gap:10px;height:38px;padding:0 12px;border-radius:10px;font-size:14px;color:#B4BBB2}
.it.on{background:#2A3A12;color:#C6F135;font-weight:600}
.main{padding:26px 30px;display:flex;flex-direction:column;gap:16px}
.duas{display:grid;grid-template-columns:1.45fr 1fr;gap:18px;align-items:start}
.tres{display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px;align-items:start}
.fala{display:flex;align-items:center;gap:10px;min-height:52px;border-radius:12px;border:1px solid #C6F135;background:#141619;padding:8px 8px 8px 14px;font-size:14.5px}
.micb{flex:none;width:38px;height:38px;border-radius:19px;background:#C6F135;display:grid;place-items:center;margin-left:auto}
.mud{font-size:14px;padding:8px 12px;border-radius:10px;background:#2A3A12;border:1px solid #C6F135}
.mud.sai{background:#1E2125;border-color:#5A6068}
'''
IC.update({'mic':'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21"/>'})
def app(nome,rot,titulo,sub,corpo,ativo='Obras'):
    itens=''.join(f'<span class="it{" on" if a==ativo else ""}">{a}</span>' for a in ['Início','Obras','Contas ligadas','Ajuda'])
    open(f'{nome}.html','w').write(f'<!doctype html><meta charset="utf-8"><style>{CSS}body{{width:1280px;padding:0}}</style><div class="app"><div class="lat"><div style="padding:4px 8px 16px">{logo()}</div>{itens}<span class="mono" style="margin-top:auto;padding:0 8px">Protótipo · computador</span></div><div class="main"><div><span class="mono lime">{rot}</span><h1 style="margin-top:4px">{titulo}</h1><span class="mute">{sub}</span></div>{corpo}</div></div>')
ETAPAS=lambda extra='': ('<div class="card" style="padding:6px 20px 12px">'
 +et('M1','Entrada e cadastro','Tela de entrar, cadastro do dono e da equipe',['O dono entra com e-mail e senha','O dono cadastra uma vendedora','A vendedora só vê o que é dela','Esqueci a senha funciona'])
 +et('M2','Produtos e estoque','Cadastro de produtos, entrada e saída de peças',['Cadastrar produto com tamanho e cor','Dar entrada de peças','O estoque nunca fica negativo'])
 +extra+'</div>')
M3=et('M3','Vendas','Registrar venda e baixar do estoque',['Registrar venda de várias peças','A venda baixa o estoque na hora','Desconto só com a senha do dono'])
M4=et('M4','Avisos e relatório','Aviso de peça acabando e o que mais vende',['Aviso com 3 peças ou menos','Lista do que mais vendeu no mês'])
LADO=lambda meio: ('<div class="col" style="gap:16px">'+PREV('2 dias')
 +'<div class="card col" style="gap:8px"><span class="mono">Combinado antes de começar</span><span style="font-size:14px">Você pode pausar quando quiser.<br>Pode desligar o computador: a obra é salva a cada passo.</span></div>'
 +meio+BTN+'</div>')
micb=f'<span class="micb">{svg(IC["mic"],"#141619",18)}</span>'

# W1 — aprovar no computador
app('w1','Aprovar o plano · como fica','Pronto para a obra. Confira antes de começar.','A mesma tela de hoje, em duas colunas. O que muda: cada etapa mostra o que entrega, e aparece o botão "Quero mudar algo".',
 '<div class="duas"><div class="col" style="gap:10px"><span class="mono">O que cada etapa entrega <span class="novo">NOVO</span></span>'+ETAPAS(M3+M4)+'</div>'
 +LADO('<span class="btn sec" style="width:100%">Quero mudar algo <span class="novo">NOVO</span></span>')+'</div>')

# W2 — pedindo a mudança
app('w2','Aprovar o plano · mudando algo','O cliente fala o que quer mudar','Sem formulário e sem editar texto. Ele fala ou escreve, como em todo o Atlas.',
 '<div class="duas"><div class="col" style="gap:10px"><span class="mono">O que cada etapa entrega</span>'+ETAPAS(M3+M4)+'</div>'
 +'<div class="col" style="gap:16px"><div class="card sel col" style="gap:12px"><span class="mono lime">O que você quer mudar?</span><div class="fala"><span>Tira o relatório e acrescenta controle de fiado. O desconto pode ser sem senha.</span>'+micb+'</div><span class="mute" style="font-size:13px">Pode tirar, acrescentar ou mudar. Fale do seu jeito.</span><div class="f"><span class="btn" style="flex:1">Mudar o plano</span><span class="btn sec" style="flex:1">Deixar como está</span></div></div>'
 +'<div class="q">O Atlas refaz o plano em cerca de 1 a 2 minutos (estimativa minha, sem medir). Só espera quem pede mudança.</div></div></div>')

# W3 — o que mudou
M3b=et('M3','Vendas e fiado <span class="novo">MUDOU</span>','Registrar venda, baixar do estoque e anotar o fiado',['Registrar venda de várias peças','A venda baixa o estoque na hora','Desconto livre, sem senha','Anotar venda fiado e marcar quando pagar'])
M4b=et('M4','Avisos <span class="novo">MUDOU</span>','Aviso de peça acabando',['Aviso com 3 peças ou menos'])
app('w3','Aprovar o plano · depois da mudança','O Atlas mostra o que mudou e segue','O botão de começar continua o mesmo. Se ainda não está bom, é só pedir de novo.',
 '<div class="duas"><div class="col" style="gap:10px"><span class="mono">O que cada etapa entrega</span>'+ETAPAS(M3b+M4b)+'</div>'
 +LADO('<div class="col" style="gap:8px"><span class="mono lime">O que mudou no plano</span><span class="mud">+ Controle de fiado entrou na etapa 3</span><span class="mud">O desconto ficou sem senha</span><span class="mud sai">− O relatório do que mais vende saiu da obra</span><span class="mud" style="border-color:#E0A93B;background:#1E2125">O fiado precisa de uma tela nova. <b style="color:#E0A93B">Desenhar no protótipo →</b></span></div><span class="btn sec" style="width:100%">Quero mudar algo</span>')+'</div>')

# W4 — painel + ver o projeto
proj=('<div class="tres">'
 +'<div class="card col" style="gap:10px"><span class="mono lime">O que o sistema guarda</span><span style="font-size:14px"><b>Produtos</b>: nome, tamanho, cor, preço, quantas peças tem<br><b>Vendas</b>: quem vendeu, quando, quais peças, valor<br><b>Fiado</b>: quem deve, quanto, se já pagou<br><b>Pessoas</b>: o dono e as vendedoras</span></div>'
 +'<div class="card col" style="gap:10px"><span class="mono lime">Quem pode ver e mudar</span><span style="font-size:14px"><b>Dono</b>: vê e muda tudo<br><b>Vendedora</b>: vê os produtos, registra venda, vê só as vendas dela<br><b>Quem não entrou</b>: não vê nada</span></div>'
 +'<div class="card col" style="gap:10px"><span class="mono lime">Regras</span><span style="font-size:14px"><b>R1.</b> O estoque nunca fica abaixo de zero.<br><span class="mute">Tem 2 camisas, tentar vender 3 → não deixa.</span></span><span style="font-size:14px"><b>R2.</b> Avisa quando sobrar 3 peças ou menos.</span><span style="font-size:14px"><b>R3.</b> Fiado só para cliente cadastrado.</span></div></div>')
app('w4','Durante a obra · opcional','O projeto da obra, para quem quiser ver','O Atlas escreveu sozinho quando a obra começou. Ninguém precisa abrir. Para corrigir, o cliente fala.',
 '<div class="card sel f" style="align-items:center;justify-content:space-between;padding:16px 20px"><div class="f" style="align-items:center">'+bola('doc')+'<div><b>Projeto da obra escrito</b> <span class="novo">NOVO</span><br><span class="mute" style="font-size:13px">4 tipos de dado · 3 regras · quem vê o quê · você não precisa ler nem aprovar</span></div></div><div class="f" style="align-items:center"><span class="mono">Avanço da obra</span><span class="big">31%</span></div></div>'
 +proj+'<div class="f" style="align-items:center"><span class="btn sec">Algo está errado? Falar com o Atlas</span><span class="mute" style="font-size:13.5px">O cliente diz o que está errado; o Atlas corrige o projeto e as etapas que ainda faltam.</span></div>')

N={'w1':'web-1-aprovar','w2':'web-2-quero-mudar','w3':'web-3-o-que-mudou','w4':'web-4-projeto-da-obra'}
for k,n in N.items():
    subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=1.5','--window-size=1280,1800',f'--screenshot=/home/claude/projeto-obra/{k}.png',f'file:///home/claude/projeto-obra/{k}.html'],capture_output=True,timeout=90)
    im=Image.open(f'{k}.png').convert('RGB'); w,h=im.size; px=im.load(); bg=px[w-3,h-3]; y=h-1
    while y>0 and all(px[x,y]==bg for x in range(330,w,7)): y-=1
    im.crop((0,0,w,min(h,y+40))).save(f'{n}.png'); print(n, im.size, y)
