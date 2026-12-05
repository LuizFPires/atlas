import subprocess
from PIL import Image
exec(open('gerar-web.py').read().split('# W1 — aprovar no computador')[0])
CSS+='''
.trab{background:#1E2125;border:1px solid #2C3036;border-radius:18px;padding:22px}
.trab .cab{display:flex;justify-content:space-between;align-items:baseline;font-size:17px}
.trab .tp{font-family:GeistMono,monospace;color:#B4BBB2;font-size:14px}
.pg{height:10px;border-radius:5px;background:#2C3036;overflow:hidden;margin:14px 0 6px}.pg i{display:block;height:100%;background:#C6F135;border-radius:5px}
.ps{display:flex;align-items:center;gap:12px;padding:9px 0;font-size:14.5px}
.mk{flex:none;width:26px;height:26px;border-radius:13px;display:grid;place-items:center;font-family:GeistMono,monospace;font-size:12px;border:1.5px solid #5A6068;color:#8E968C}
.mk.ok{background:#C6F135;border-color:#C6F135}.mk.ag{border-color:#C6F135;color:#C6F135;border-width:2.5px}
.ps.dp{color:#8E968C}.ps.ag b{color:#C6F135}
'''
def trab(titulo,tempo,pct,passos,atual,nota):
    ls=''
    for i,p in enumerate(passos):
        if i<atual: ls+=f'<div class="ps"><span class="mk ok">{svg(IC["ok"],"#141619",14)}</span><span>{p}</span></div>'
        elif i==atual: ls+=f'<div class="ps ag"><span class="mk ag">{i+1}</span><b>{p}</b><span class="mono lime" style="margin-left:auto">agora</span></div>'
        else: ls+=f'<div class="ps dp"><span class="mk">{i+1}</span><span>{p}</span></div>'
    return f'<div class="trab"><div class="cab"><b>{titulo}</b><span class="tp">{tempo}</span></div><div class="pg"><i style="width:{pct}%"></i></div>{ls}<div class="mute" style="font-size:13.5px;margin-top:10px">{nota}</div></div>'
P1=['Lendo as telas aprovadas do protótipo','Dividindo a obra em etapas','Escrevendo o que cada etapa entrega','Calculando o prazo no seu plano do Claude','Conferindo o plano antes de mostrar']
P2=['Entendendo o que você pediu','Mudando as etapas do plano','Vendo se precisa de alguma tela nova','Conferindo e mostrando o que mudou']
P3=['Lendo o que você contou e as telas aprovadas','Listando o que o sistema guarda','Definindo quem pode ver e mudar cada coisa','Numerando as regras, com um exemplo de cada','Conferindo com o plano']
N1='Isso costuma levar uns 2 minutos. Pode deixar esta tela aberta.'
N2='Costuma levar de 1 a 2 minutos. O resto do plano não muda.'
N3='A obra já começou. Você não precisa esperar aqui: pode fechar o Atlas ou acompanhar pelo celular.'
app('e1','Aprovar o plano · esperando','O cliente vê o que o Atlas está fazendo','A espera que já existe hoje, com um passo novo: "Escrevendo o que cada etapa entrega".',
 trab('O Atlas está montando o plano da obra','1:05',58,P1,2,N1)
 +'<div class="q">Barra que anda, passos em palavras simples, relógio e o recado de quanto costuma levar. É o mesmo desenho que o Atlas já usa hoje nesta tela.</div>')
app('e2','Aprovar o plano · depois do "Quero mudar algo"','Refazendo o plano: mesma barra, passos próprios','Aparece no lugar da caixa de pedido. O plano antigo continua visível até o novo chegar.',
 '<div class="duas"><div class="col" style="gap:10px"><span class="mono">O plano de antes (continua na tela)</span>'+ETAPAS(M3+M4)+'</div><div class="col" style="gap:16px">'
 +'<div class="card col" style="gap:6px"><span class="mono">Você pediu</span><span style="font-size:14px">Tira o relatório e acrescenta controle de fiado. O desconto pode ser sem senha.</span></div>'
 +trab('O Atlas está mudando o plano','0:40',45,P2,1,N2)+'</div></div>')
app('e3','Durante a obra · primeiros minutos','O projeto sendo escrito, dentro do painel da obra','O cliente não fica preso: a obra já está andando e ele pode sair.',
 trab('O Atlas está escrevendo o projeto da obra','2:10',52,P3,2,N3)
 +'<div class="card" style="padding:14px 20px"><div class="f" style="justify-content:space-between;align-items:baseline"><span class="mono">Avanço da obra</span><span class="big">2%</span></div><div class="barra" style="margin:10px 0 4px"><i style="width:2%"></i></div>'
 +et('M1','Entrada e cadastro','Começa assim que o projeto ficar pronto',['O dono entra com e-mail e senha','O dono cadastra uma vendedora','A vendedora só vê o que é dela','Esqueci a senha funciona'])+'</div>')
def cel(nome,rot,titulo,corpo): pagina(nome,430,f'<div class="col" style="gap:14px"><div class="topo">{logo()}<span class="mono">Protótipo · celular</span></div><div><span class="mono lime">{rot}</span><h2 style="margin-top:4px">{titulo}</h2></div>{corpo}</div>')
cel('e4','Aprovar o plano · esperando','A mesma espera, no celular',trab('O Atlas está montando o plano da obra','1:05',58,P1,2,N1))
J=[('e1','espera-1-montando-o-plano',1280,1.5,330),('e2','espera-2-mudando-o-plano',1280,1.5,330),('e3','espera-3-escrevendo-o-projeto',1280,1.5,330),('e4','espera-4-no-celular',430,2,0)]
for k,n,w0,sc,x0 in J:
    subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',f'--force-device-scale-factor={sc}',f'--window-size={w0},1800',f'--screenshot=/home/claude/projeto-obra/{k}.png',f'file:///home/claude/projeto-obra/{k}.html'],capture_output=True,timeout=90)
    im=Image.open(f'{k}.png').convert('RGB'); w,h=im.size; px=im.load(); bg=px[w-3,h-3]; y=h-1
    while y>0 and all(px[x,y]==bg for x in range(x0,w,7)): y-=1
    im.crop((0,0,w,min(h,max(y+40, 640 if w0>500 else 0)))).save(f'{n}.png'); print(n,y)
