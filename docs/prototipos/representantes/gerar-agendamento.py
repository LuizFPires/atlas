import subprocess, os
exec(open('/home/claude/reps/gerar.py').read().split('# ---------- ADMIN 1')[0])
CSS+='''
.bal{max-width:86%;padding:11px 14px;border-radius:16px;font-size:14.5px}
.bal.ia{background:#1E2125;border:1px solid #2C3036;border-top-left-radius:4px;align-self:flex-start}
.bal.eu{background:#2A3A12;border:1px solid #C6F135;border-top-right-radius:4px;align-self:flex-end}
.quem{font-family:GeistMono,monospace;font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;color:#8E968C;margin-bottom:-6px}
.op{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-radius:12px;border:1px solid #3A3F46;font-size:14.5px}
.op.on{background:#2A3A12;border-color:#C6F135}
.campo{height:46px;border-radius:12px;border:1px solid #3A3F46;background:#141619;display:flex;align-items:center;justify-content:space-between;padding:0 14px;font-size:14.5px}
.campo .mute{font-size:13px}
.pt{width:9px;height:9px;border-radius:5px;background:#C6F135;display:inline-block;margin-right:7px}
.pt.off{background:#5A6068}
.chave{width:52px;height:30px;border-radius:15px;background:#C6F135;position:relative;flex:none}.chave i{position:absolute;right:3px;top:3px;width:24px;height:24px;border-radius:12px;background:#141619}
.dia{display:grid;grid-template-columns:54px 1fr;gap:10px;padding:10px 0;border-bottom:1px solid #2A2E33;align-items:start}
.slot{display:inline-flex;height:28px;align-items:center;padding:0 10px;border-radius:8px;border:1px solid #3A3F46;font-family:GeistMono,monospace;font-size:12px;margin:0 6px 6px 0}
.slot.m{background:#2A3A12;border-color:#C6F135;color:#C6F135}.slot.t{border-style:dashed;color:#8E968C}
'''
IC.update({'chat':'<path d="M4 5h16v11H9l-5 4z"/>','cal':'<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>','cad':'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>','tel':'<path d="M6 3h4l1.500 5-2.500 1.500a12 12 0 0 0 5.500 5.500L16 12.500l5 1.500v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z"/>','ok':'<path d="M5 12.500 10 17.500 19.500 7"/>','rel':'<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>'})
mic=svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21"/>','#B4BBB2',18)
def ia(t): return f'<span class="quem">Assistente do Atlas · inteligência artificial</span><div class="bal ia">{t}</div>'
def eu(t): return f'<div class="bal eu">{t}</div>'
def site(nome,titulo,corpo,rodape=True):
    cx=f'<div class="campo"><span class="mute">Escreva ou fale a sua pergunta</span>{mic}</div>' if rodape else ''
    pagina(nome,430,f'<div class="col" style="gap:14px"><div class="topo">{logo()}<span class="mono">Site do Atlas · conversa</span></div><div><span class="mono lime">Protótipo</span><h2>{titulo}</h2></div><div class="card col" style="gap:14px;padding:16px"><div class="f" style="align-items:center">{bola("chat")}<div><b>Tire as suas dúvidas</b><br><span class="mute" style="font-size:12.5px">Quem responde aqui é uma inteligência artificial.</span></div></div>{corpo}{cx}</div></div>')
def rep(nome,titulo,sub,corpo):
    nav=''.join(f'<span class="chip{" on" if a=="Agenda" else ""}">{a}</span>' for a in ['Início','Clientes','Propostas','Agenda','Recebimentos'])
    pagina(nome,430,f'<div class="col" style="gap:14px"><div class="topo">{logo()}<span class="mono">Painel do representante</span></div><div class="abas">{nav}</div><div><span class="mono lime">{sub}</span><h1>{titulo}</h1></div>{corpo}</div>')

# 1 — chat: dúvida e os dois caminhos
site('s1','O visitante pergunta e o assistente responde',
 eu('Tenho uma loja de roupas. O Atlas faz um sistema de estoque para mim?')
 +ia('Faz, sim. Você conta com as suas palavras o que precisa, e o Atlas constrói o sistema de estoque da sua loja, no seu computador. Você não precisa saber programar.')
 +eu('Queria conversar com alguém antes de assinar.')
 +ia('Claro. Posso marcar uma conversa sua com um representante do Atlas. É uma pessoa de verdade, e a conversa não custa nada.')
 +f'<div class="col" style="gap:8px"><div class="op on"><span class="f" style="align-items:center;gap:10px">{bola("cal")}<span><b>Agendar uma conversa</b><br><span class="mute" style="font-size:12.5px">com um representante, pessoa de verdade</span></span></span>{svg(IC["seta"],"#C6F135")}</div><div class="op"><span class="f" style="align-items:center;gap:10px">{bola("tel")}<span><b>Falar agora no WhatsApp</b><br><span style="font-size:12.5px"><i class="pt"></i>Tem representante disponível agora</span></span></span>{svg(IC["seta"],"#EDEFEA")}</div></div>')

# 2 — chat: horários e dados
site('s2','O assistente lê a agenda e propõe horários',
 ia('Achei estes horários livres. Qual fica melhor para você?')
 +'<div class="col" style="gap:8px"><div class="op"><span><b>Segunda, 07/12</b> · 10h00</span></div><div class="op on"><span><b>Segunda, 07/12</b> · 15h00</span><span class="chip on">escolhido</span></div><div class="op"><span><b>Terça, 08/12</b> · 10h30</span></div><span class="mute" style="font-size:12.5px">Nenhum serve? Diga um dia e um horário, e eu procuro para você.</span></div>'
 +ia('Combinado: segunda, 07/12, às 15h00. Para o representante falar com você, preciso de três coisas.')
 +'<div class="col" style="gap:8px"><div class="campo"><span>Juliana Reis</span><span class="mute">o seu nome</span></div><div class="campo"><span>juliana@exemplo.com.br</span><span class="mute">o seu e-mail</span></div><div class="campo"><span>(31) 90000-0000</span><span class="mute">o seu WhatsApp</span></div><span class="btn">Continuar</span><span class="mute" style="font-size:12.5px">Usamos esses dados só para esta conversa com o representante.</span></div>',False)

# 2b — chat: briefing
site('s2b','Antes de marcar, o assistente monta um resumo',
 ia('Para a conversa render mais, posso contar ao representante o que você precisa? São três perguntas rápidas. Você pode responder falando.')
 +ia('Como você controla o estoque da loja hoje?')
 +eu('Num caderno e numa planilha. Vivo perdendo a conta do que tem.')
 +ia('Quantas pessoas vão usar o sistema?')
 +eu('Eu e duas vendedoras.')
 +ia('O que não pode faltar nele?')
 +eu('Avisar quando uma peça estiver acabando e mostrar o que mais vende.')
 +'<div class="card sel col" style="gap:6px;padding:16px"><span class="mono lime">Resumo que vai para o representante</span><span style="font-size:14px"><b>Negócio:</b> loja de roupas<br><b>Quer:</b> sistema de estoque<br><b>Hoje:</b> caderno e planilha<br><b>Quem usa:</b> 3 pessoas<br><b>Não pode faltar:</b> aviso de peça acabando e lista do que mais vende</span></div>'
 +'<div class="f"><span class="btn" style="flex:1">Está certo</span><span class="btn sec" style="flex:1">Corrigir</span></div><span class="btn sec">Pular as perguntas</span><span class="mute" style="font-size:12.5px">Não quer responder agora? Toque em “Pular as perguntas” e a conversa é marcada do mesmo jeito.</span>',False)

# 3 — chat: confirmação
site('s3','A conversa fica marcada na hora',
 f'<div class="card sel col" style="gap:8px;padding:16px"><div class="f" style="align-items:center">{bola("ok")}<b style="font-size:16px">Conversa marcada</b></div><span><b>Segunda, 07/12, às 15h00</b> (horário de Brasília)</span><span style="font-size:14px">Quem vai falar com você: <b>Marina Duarte</b>, representante do Atlas.</span><span style="font-size:14px">Ela chama você no WhatsApp <b>(31) 90000-0000</b> nesse horário.</span></div>'
 +ia('Pronto, Juliana. Mandei o convite para o seu e-mail, para você guardar na sua agenda. Você recebe um lembrete um dia antes e outro uma hora antes.')
 +'<div class="f"><span class="btn sec" style="flex:1">Trocar o horário</span><span class="btn sec" style="flex:1">Desmarcar</span></div>'
 +ia('Enquanto isso, quer que eu mostre um exemplo de sistema de estoque feito no Atlas?'))

# 4 — WhatsApp agora: dois estados
site('s4','“Falar agora” só aparece se tiver alguém',
 f'<span class="mono">Quando um representante está disponível</span><div class="card sel col" style="gap:8px;padding:16px"><span style="font-size:14px"><i class="pt"></i><b>Marina Duarte</b> está disponível agora.</span><span class="btn">Abrir a conversa no WhatsApp</span><span class="mute" style="font-size:12.5px">Você fala com uma pessoa de verdade. Se ela não responder em 10 minutos, outro representante assume.</span></div>'
 +f'<span class="mono">Quando ninguém está disponível</span><div class="card col" style="gap:8px;padding:16px"><span style="font-size:14px"><i class="pt off"></i>Nenhum representante está disponível neste momento.</span><span style="font-size:14px">Para você não ficar esperando, o melhor é marcar um horário. O primeiro livre é <b>segunda, 07/12, às 9h00</b>.</span><span class="btn">Agendar uma conversa</span></div>',False)

# 5 — representante: agenda
def d(dia,num,slots): return f'<div class="dia"><span><span class="mono">{dia}</span><br><b class="num">{num}</b></span><span>{slots}</span></div>'
def s(h,k=''): return f'<span class="slot {k}">{h}</span>'
rep('r1','A sua agenda de conversas','Agenda',
 f'<div class="card sel f" style="align-items:center;justify-content:space-between"><div><b>Estou disponível agora</b><br><span style="font-size:13px">O site mostra “Falar agora no WhatsApp” com o seu nome. Desliga sozinho em 2 horas.</span></div><span class="chave"><i></i></span></div>'
 +f'<div class="card col" style="gap:10px"><div class="f" style="align-items:center">{bola("cal")}<b>Próximas conversas</b></div>'
 +'<div class="op on"><span><b>Segunda, 07/12 · 15h00</b><br><span style="font-size:13px">Juliana Reis · loja de roupas · marcou pelo site</span></span></div><div class="op"><span><b>Terça, 08/12 · 9h30</b><br><span class="mute" style="font-size:13px">Paulo Mendes · oficina · marcou pelo site</span></span></div></div>'
 +'<div class="card"><div class="f" style="justify-content:space-between;align-items:center;margin-bottom:4px"><b>Esta semana</b><span class="mono">07 a 11/12</span></div>'
 +d('Seg','07',s('9h00')+s('10h00')+s('11h00')+s('14h00')+s('15h00 · Juliana','m')+s('16h00'))
 +d('Ter','08',s('9h30 · Paulo','m')+s('10h30')+s('14h00')+s('15h00')+s('16h00'))
 +d('Qua','09',s('9h00')+s('10h00')+s('14h00 às 16h00 · travado','t'))
 +d('Qui','10',s('9h00')+s('10h00')+s('11h00')+s('14h00')+s('15h00'))
 +d('Sex','11',s('dia inteiro travado','t'))
 +'<p class="mute" style="font-size:12.5px;margin-top:10px">Verde: conversa marcada. Tracejado: travado por você. O resto está livre, e o assistente do site pode oferecer.</p></div>'
 +f'<div class="f"><span class="btn" style="flex:1">Travar horário ou dia</span><span class="btn sec" style="flex:1">Meus horários</span></div>'
 +'<span class="mute" style="font-size:12.5px">Em “Meus horários” você diz os dias e as horas em que atende. Hoje: segunda a sexta, das 9h00 às 17h00.</span>')

# 6 — representante: travar
rep('r2','Travar a agenda','Agenda · travar',
 '<span class="mute">← Voltar à agenda</span>'
 +'<div class="col" style="gap:8px"><span class="mono">O que você quer travar?</span><div class="op"><span><b>Um horário</b><br><span class="mute" style="font-size:13px">exemplo: quinta, das 14h00 às 16h00</span></span></div><div class="op"><span><b>Um dia inteiro</b><br><span class="mute" style="font-size:13px">exemplo: a sexta toda</span></span></div><div class="op on"><span><b>Vários dias seguidos</b><br><span style="font-size:13px">exemplo: férias ou viagem</span></span><span class="chip on">escolhido</span></div></div>'
 +'<div class="g" style="grid-template-columns:1fr 1fr"><div class="campo"><span>21/12/2026</span><span class="mute">do dia</span></div><div class="campo"><span>05/01/2027</span><span class="mute">até o dia</span></div></div>'
 +f'<div class="card" style="border-color:#E0A93B"><div class="f" style="align-items:flex-start">{bola("alerta")}<div class="col" style="gap:8px"><b>Você tem 2 conversas marcadas nesses dias</b><span style="font-size:13.5px">22/12 · 10h00 · Renata Lopes<br>23/12 · 15h00 · Diego Faria</span><div class="col" style="gap:8px"><div class="op on"><span><b>Manter essas duas</b><br><span style="font-size:13px">Você atende as duas, e o resto fica travado.</span></span></div><div class="op"><span><b>Passar para outro representante</b><br><span class="mute" style="font-size:13px">O cliente é avisado por e-mail, no mesmo horário.</span></span></div></div></div></div></div>'
 +'<div class="card sel col" style="gap:6px"><b>O que acontece ao travar</b><span style="font-size:13.5px">Nesses dias, o assistente do site não oferece nenhum horário seu. Quem pedir uma conversa vai para o próximo representante da fila. Você pode destravar quando quiser.</span></div>'
 +'<span class="btn">Travar de 21/12 a 05/01</span>')

# 7 — representante: a conversa marcada
rep('r3','Juliana Reis','Conversa marcada · segunda, 07/12, às 15h00',
 '<span class="mute">← Voltar à agenda</span>'
  +'<div class="card col" style="gap:8px"><span class="mono">Resumo que a Juliana passou ao assistente</span><span style="font-size:14px"><b>Negócio:</b> loja de roupas<br><b>Quer:</b> sistema de estoque<br><b>Hoje:</b> caderno e planilha<br><b>Quem usa:</b> 3 pessoas<br><b>Não pode faltar:</b> aviso de peça acabando e lista do que mais vende</span><span class="mute" style="font-size:13px">juliana@exemplo.com.br · (31) 90000-0000 · Belo Horizonte, MG</span></div>'
 +f'<div class="card sel col" style="gap:8px"><div class="f" style="align-items:center">{bola("graf")}<b>Para você se preparar</b></div><span style="font-size:13.5px">Sugestões do assistente, a partir do resumo:</span><span style="font-size:13.5px">1. Mostre um exemplo de sistema de estoque de loja feito no Atlas.<br>2. Mostre o aviso de “peça acabando” funcionando.<br>3. Plano que combina com 3 pessoas: Team.</span><span class="btn sec">Ver o exemplo de estoque</span></div>'
 +f'<div class="card col" style="gap:10px"><div class="f" style="align-items:center">{bola("tel")}<b>Na hora da conversa</b></div><span class="btn">Chamar no WhatsApp</span><span class="btn sec">Mandar o meu link de venda</span><span class="mute" style="font-size:12.5px">A mensagem já vai escrita, com o seu link atlas-ia.app.br/r/marina. Você pode mudar o texto antes de enviar.</span></div>'
 +f'<div class="card sel"><div class="f" style="align-items:flex-start">{bola("link")}<div><b>A venda só é sua pelo seu link</b><p style="font-size:13.5px">Se a Juliana assinar pelo seu link, ela entra na sua carteira sozinha. Se ela assinar direto no site, sem o link, a venda não fica com você.</p></div></div></div>'
 +'<div class="card col" style="gap:8px"><span class="mono">Em Propostas</span><span style="font-size:14px">Esta conversa já está no seu quadro, na coluna <b>Conversa marcada</b>. Depois de falar com ela, arraste o cartão para a coluna certa.</span></div>'
 +'<div class="f"><span class="btn sec" style="flex:1">Trocar o horário</span><span class="btn per" style="flex:1">Não consigo atender</span></div><span class="mute" style="font-size:12.5px">“Não consigo atender” passa a conversa para o próximo representante da fila, no mesmo horário.</span>')

from PIL import Image
N={'s1':'1 - Site - assistente responde','s2':'2 - Site - horarios e dados','s2b':'3 - Site - resumo para o representante','s3':'4 - Site - conversa marcada','s4':'5 - Site - falar agora no WhatsApp','r1':'6 - Representante - agenda','r2':'7 - Representante - travar a agenda','r3':'8 - Representante - conversa marcada'}
for k,n in N.items():
    subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=2','--window-size=430,2600',f'--screenshot=/home/claude/agenda/{k}.png',f'file:///home/claude/agenda/{k}.html'],capture_output=True,timeout=90)
    im=Image.open(f'{k}.png').convert('RGB'); w,h=im.size; px=im.load(); bg=px[2,2]; y=h-1
    while y>0 and all(px[x,y]==bg for x in range(0,w,7)): y-=1
    im.crop((0,0,w,min(h,y+44))).save(f'{n}.png'); print(n, im.size, y)
