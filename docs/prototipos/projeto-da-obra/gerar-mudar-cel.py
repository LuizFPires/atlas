import subprocess
from PIL import Image
exec(open('gerar-espera.py').read().split("app('e1'")[0])
def cel(nome,rot,titulo,corpo,sub=''): pagina(nome,430,f'<div class="col" style="gap:14px"><div class="topo">{logo()}<span class="mono">Protótipo · celular</span></div><div><span class="mono lime">{rot}</span><h2 style="margin-top:4px">{titulo}</h2>{f"<span class=mute style=font-size:13.5px>{sub}</span>" if sub else ""}</div>{corpo}</div>')
CURTO='<div class="card" style="padding:6px 18px 10px">'+et('M3','Vendas','Registrar venda e baixar do estoque',['Registrar venda de várias peças','A venda baixa o estoque na hora','Desconto só com a senha do dono'])+et('M4','Avisos e relatório','Aviso de peça acabando e o que mais vende',['Aviso com 3 peças ou menos','Lista do que mais vendeu no mês'])+'</div>'
cel('m1','1 · o botão','"Quero mudar algo" fica acima de "Começar a obra"',
 '<span class="mute" style="font-size:13px">(etapas 1 e 2 acima, como na tela de aprovar)</span>'+CURTO+PREV('2 dias')
 +'<span class="btn sec" style="width:100%">Quero mudar algo <span class="novo">NOVO</span></span>'+BTN
 +'<div class="q">Quem não quer mudar nada não toca nele. O caminho de hoje continua igual: um toque em "Começar a obra".</div>')
cel('m2','2 · o pedido falado','O cliente fala o que quer mudar',
 '<div class="card sel col" style="gap:12px"><span class="mono lime">O que você quer mudar?</span><div class="fala"><span>Tira o relatório e acrescenta controle de fiado. O desconto pode ser sem senha.</span>'+micb+'</div><span class="mute" style="font-size:13px">Pode tirar, acrescentar ou mudar. Fale do seu jeito, ou escreva. O que você falou aparece aqui e dá para corrigir antes de mandar.</span><span class="btn" style="width:100%">Mudar o plano</span><span class="btn sec" style="width:100%">Deixar como está</span></div>'
 +trab('O Atlas está mudando o plano','0:40',45,P2,1,N2)
 +'<div class="q">Depois de "Mudar o plano", a caixa dá lugar à barra de andamento. O plano de antes continua na tela até o novo chegar.</div>')
M3b=et('M3','Vendas e fiado <span class="novo">MUDOU</span>','Registrar venda, baixar do estoque e anotar o fiado',['Registrar venda de várias peças','A venda baixa o estoque na hora','Desconto livre, sem senha','Anotar venda fiado e marcar quando pagar'])
M4b=et('M4','Avisos <span class="novo">MUDOU</span>','Aviso de peça acabando',['Aviso com 3 peças ou menos'])
cel('m3','3 · o que mudou','O Atlas diz o que mudou, em linhas curtas',
 '<div class="col" style="gap:8px"><span class="mono lime">O que mudou no plano</span><span class="mud">+ Controle de fiado entrou na etapa 3</span><span class="mud">O desconto ficou sem senha</span><span class="mud sai">− O relatório do que mais vende saiu da obra</span><span class="mud" style="border-color:#E0A93B;background:#1E2125">O fiado precisa de uma tela nova. <b style="color:#E0A93B">Desenhar no protótipo →</b></span></div>'
 +'<div class="card" style="padding:6px 18px 10px">'+M3b+M4b+'</div>'+PREV('2 dias')
 +'<span class="btn sec" style="width:100%">Quero mudar algo</span>'+BTN
 +'<div class="q">A linha amarela só aparece quando o pedido precisa de uma tela que ainda não existe. Nos outros casos, é só tocar em "Começar a obra".</div>')
for k,n in [('m1','mudar-1-o-botao'),('m2','mudar-2-o-pedido-falado'),('m3','mudar-3-o-que-mudou')]:
    subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=2','--window-size=430,2600',f'--screenshot=/home/claude/projeto-obra/{k}.png',f'file:///home/claude/projeto-obra/{k}.html'],capture_output=True,timeout=90)
    im=Image.open(f'{k}.png').convert('RGB'); w,h=im.size; px=im.load(); bg=px[2,2]; y=h-1
    while y>0 and all(px[x,y]==bg for x in range(0,w,7)): y-=1
    im.crop((0,0,w,min(h,y+44))).save(f'{n}.png'); print(n,y)
