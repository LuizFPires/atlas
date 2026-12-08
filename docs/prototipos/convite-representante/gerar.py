import subprocess, os
os.chdir('/home/claude/convite-rep')
P='file:///home/claude/atlas/public'
CSS='''*{box-sizing:border-box}body{margin:0;font-family:Geist,Inter,"Segoe UI",system-ui,sans-serif;background:#141619;color:#EDEFEA}
.mono{font:600 11.5px/1 "Geist Mono",ui-monospace,monospace;letter-spacing:.14em;text-transform:uppercase;color:#8E968C}
.lime{color:#C6F135}.mute{color:#A9B0A7}.m2{color:#8E968C;font-size:13px}
h1{margin:0;font-size:30px;letter-spacing:-.01em}h2{margin:0;font-size:22px}
.card{background:#1E2125;border:1px solid #2C3036;border-radius:16px;padding:18px 20px}
.btn{height:48px;border-radius:12px;background:#C6F135;color:#141619;font-weight:700;font-size:15.5px;display:flex;align-items:center;justify-content:center;padding:0 22px;gap:8px}
.btn.sec{background:transparent;color:#EDEFEA;border:1px solid #3A3F46}.btn.off{background:#2C3036;color:#6E756C}
.campo{height:48px;border-radius:12px;border:1px solid #3A3F46;padding:0 14px;display:flex;align-items:center;font-size:15.5px;background:#17191C}
.campo.trav{color:#A9B0A7;background:#1A1D21}
label{font-size:13.5px;color:#C9CEC6;display:block;margin-bottom:6px}
.col{display:flex;flex-direction:column}.f{display:flex}
.st{display:inline-flex;align-items:center;height:24px;padding:0 10px;border-radius:12px;font-size:12.5px;font-weight:600}
.ok{background:#2A3A12;color:#C6F135}.av{background:#3A2E12;color:#E0A93B}
.contr{height:300px;overflow:hidden;background:#17191C;border:1px solid #2C3036;border-radius:12px;padding:16px 18px;font-size:14px;line-height:1.6;color:#C9CEC6;position:relative}
.contr:after{content:"";position:absolute;left:0;right:0;bottom:0;height:60px;background:linear-gradient(transparent,#17191C)}
.chk{display:flex;gap:10px;align-items:flex-start;font-size:14.5px;line-height:1.45}
.box{flex:none;width:22px;height:22px;border-radius:6px;border:2px solid #C6F135;background:#C6F135;color:#141619;display:grid;place-items:center;font-weight:900;font-size:14px}
.res li{margin:6px 0}
.cel{width:390px;min-height:844px;padding:22px 20px 26px;display:flex;flex-direction:column;gap:16px}
.pc{width:1280px;min-height:800px;display:grid;grid-template-columns:420px 1fr}
.pc .esq{background:#0E1012;border-right:1px solid #2C3036;padding:48px;display:flex;flex-direction:column;justify-content:space-between}
.pc .dir{padding:48px 64px;display:flex;flex-direction:column;gap:18px}
.passos{display:flex;gap:8px;align-items:center;font-size:13px;color:#8E968C}.passos b{color:#C6F135}
.adm{width:1280px;display:grid;grid-template-columns:240px 1fr;min-height:720px}
.adm .lat{background:#0E1012;border-right:1px solid #2C3036;padding:26px 18px;display:flex;flex-direction:column;gap:6px;font-size:15px}
.adm .lat span{padding:9px 12px;border-radius:10px;color:#C9CEC6}.adm .lat span.on{background:#23272C;color:#fff;font-weight:600}
.adm .main{padding:34px 36px;display:flex;flex-direction:column;gap:18px}
.tab{display:grid;grid-template-columns:2fr 1.4fr .8fr 1fr 1fr;gap:10px;padding:12px 0;border-top:1px solid #2A2E33;font-size:14px;align-items:center}
.mail{width:640px;background:#fff;color:#1b1f24;border-radius:14px;overflow:hidden}
.mail .top{padding:14px 22px;border-bottom:1px solid #e3e6eb;font-size:13.5px;color:#5b6472;line-height:1.7}
.mail .corpo{padding:28px 30px;font-size:15.5px;line-height:1.6}
.mail .b{display:inline-block;background:#141619;color:#C6F135;font-weight:700;padding:14px 22px;border-radius:12px;margin:8px 0 14px}
'''
MARCA=f'<div class="f" style="align-items:center;gap:10px"><img src="{P}/monograma-fundo-escuro.png" style="height:22px"><img src="{P}/nome-atlas.png" style="height:14px"></div>'
CONTRATO='''<b style="color:#EDEFEA">CONTRATO DE REPRESENTAÇÃO COMERCIAL AUTÔNOMA</b><br><br>
<b>1. O que você faz.</b> Você indica o Atlas a empresas e pessoas, pelo seu link de venda. Você trabalha por conta própria, sem horário, sem exclusividade e sem vínculo de emprego.<br><br>
<b>2. Quanto você recebe.</b> Um percentual sobre o que os seus clientes pagam, já descontada a taxa do meio de pagamento e as devoluções. O percentual é a faixa do mês (20% a 45%), definida pelo faturamento da sua carteira no mês anterior.<br><br>
<b>3. Como recebe.</b> Todo mês, contra a sua nota fiscal…'''
def pagina(nome,html,w,h):
    open(f'{nome}.html','w').write(f'<!doctype html><meta charset="utf-8"><style>{CSS}body{{width:{w}px}}</style>{html}')
    subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=2',f'--window-size={w},{h}','--virtual-time-budget=2000',f'--screenshot=/home/claude/convite-rep/{nome}.png',f'file:///home/claude/convite-rep/{nome}.html'],capture_output=True,timeout=90)
    print(nome)

# 1 — Admin: criou e o convite foi
pagina('1-admin-convite-enviado',f'''<div class="adm"><div class="lat">{MARCA}<span class="mono lime" style="padding:4px 0 14px">Administrador</span><span>Visão geral</span><span>Mapa</span><span class="on">Representantes</span></div>
<div class="main"><div class="f" style="align-items:baseline;gap:14px"><h1>Representantes</h1><span class="mute">quem vende o Atlas e quanto cada um carrega</span></div>
<div class="card col" style="gap:8px;border-color:#C6F135;background:#1D2614"><b>Convite enviado para appbomdia@gmail.com</b><span class="mute" style="font-size:14px">Ele recebe um e-mail, lê o contrato, aceita e cria a senha. Só depois disso o link de venda dele começa a valer. O convite vale 7 dias.</span></div>
<div class="card col"><span class="mono">Representantes</span><div class="f" style="margin:14px 0 4px"><div class="campo" style="width:420px;color:#6E756C">⌕&nbsp; Nome, código, cidade ou e-mail</div></div>
<div class="tab m2" style="border:0"><span>Representante</span><span>Cidade</span><span>Clientes</span><span>Recebe no mês</span><span>Situação</span></div>
<div class="tab"><span><b>Luiz Pires</b><br><span class="m2">código luiz10</span></span><span>Belo Horizonte, MG</span><span>0</span><span>R$ 0,00</span><span><span class="st ok">Ativo</span></span></div>
<div class="tab"><span><b>App Bom Dia</b><br><span class="m2">appbomdia@gmail.com</span></span><span>Belo Horizonte, MG</span><span>0</span><span>R$ 0,00</span><span class="col" style="gap:6px"><span class="st av" style="width:max-content">Convite enviado</span><span class="m2" style="color:#C6F135">Mandar de novo</span></span></div></div></div></div>''',1280,720)

# 2 — E-mail
pagina('2-email-convite',f'''<div style="padding:30px;background:#e9ecf1"><div class="mail"><div class="top"><b>De:</b> Atlas &lt;contato@atlas-ia.app.br&gt;<br><b>Para:</b> appbomdia@gmail.com<br><b>Assunto:</b> Você foi convidado para vender o Atlas</div>
<div class="corpo">Olá!<br><br>O Luiz Pires convidou você para ser representante do Atlas.<br><br>Para começar: abra o convite, leia o contrato com calma e, se estiver de acordo, aceite e crie a sua senha. Leva uns 5 minutos.<br><br><span class="b">Abrir o meu convite →</span><br><span style="color:#5b6472;font-size:14px">O convite vale 7 dias. Pode abrir no celular ou no computador, quantas vezes quiser: ele só é usado quando você aceitar. Se não esperava este e-mail, é só ignorar.</span></div></div></div>''',700,640)

# 3 — Convite: contrato (computador e celular)
ESQ=lambda passo: f'<div class="esq">{MARCA}<div class="col" style="gap:14px"><span class="mono lime">Convite de representante</span><h1 style="font-size:34px">Bem-vindo,<br>App Bom Dia.</h1><span class="mute" style="font-size:15.5px;line-height:1.5">Você vai vender o Atlas com o seu próprio link e acompanhar a sua carteira num painel só seu.</span></div><div class="passos"><span style="{"color:#C6F135;font-weight:700" if passo==1 else ""}">1 Contrato</span>→<span style="{"color:#C6F135;font-weight:700" if passo==2 else ""}">2 Senha</span>→<span>3 Painel</span></div></div>'
RESUMO='<ul class="res" style="margin:0;padding-left:18px;font-size:14.5px;line-height:1.5"><li>Você trabalha por conta própria, sem vínculo de emprego.</li><li>Recebe de 20% a 45% do que os seus clientes pagam (já sem a taxa).</li><li>Recebe todo mês, contra a sua nota fiscal.</li><li>Qualquer um dos dois pode encerrar avisando com 30 dias.</li></ul>'
pagina('3-computador-contrato',f'''<div class="pc">{ESQ(1)}<div class="dir"><span class="mono">Passo 1 de 2</span><h2 style="font-size:26px">Leia o contrato</h2>
<div class="card col" style="gap:8px"><b>Em resumo</b>{RESUMO}</div>
<div class="contr">{CONTRATO}</div><span class="m2">Versão de 07/12/2026 · <span class="lime">Baixar em PDF</span></span>
<div class="chk"><span class="box">✓</span>Li o contrato inteiro e aceito as condições.</div>
<div class="f" style="gap:12px"><span class="btn">Aceitar e continuar →</span></div></div></div>''',1280,800)
pagina('3-celular-contrato',f'''<div class="cel">{MARCA}<span class="mono lime">Convite · passo 1 de 2</span><h2>Bem-vindo, App Bom Dia. Leia o contrato.</h2>
<div class="card col" style="gap:6px;padding:14px 16px"><b>Em resumo</b>{RESUMO}</div>
<div class="contr" style="height:240px">{CONTRATO}</div><span class="m2">Versão de 07/12/2026 · <span class="lime">Baixar em PDF</span></span>
<div class="chk"><span class="box">✓</span>Li o contrato inteiro e aceito as condições.</div><span class="btn">Aceitar e continuar →</span></div>''',390,1100)

# 4 — Criar a senha
pagina('4-computador-senha',f'''<div class="pc">{ESQ(2)}<div class="dir" style="max-width:600px"><span class="mono">Passo 2 de 2</span><h2 style="font-size:26px">Crie a sua senha</h2><span class="mute">Contrato aceito em 07/12/2026 às 22:14.</span>
<div><label>E-mail</label><div class="campo trav">appbomdia@gmail.com</div></div>
<div><label>Senha</label><div class="campo">••••••••••&nbsp;&nbsp;<span style="margin-left:auto" class="m2">mostrar</span></div></div>
<div><label>Repita a senha</label><div class="campo">••••••••••</div></div><span class="m2">Pelo menos 8 caracteres. Só você deve saber.</span>
<span class="btn">Criar a minha conta →</span></div></div>''',1280,800)
pagina('4-celular-senha',f'''<div class="cel">{MARCA}<span class="mono lime">Convite · passo 2 de 2</span><h2>Crie a sua senha</h2><span class="mute" style="font-size:14px">Contrato aceito em 07/12/2026 às 22:14.</span>
<div><label>E-mail</label><div class="campo trav">appbomdia@gmail.com</div></div><div><label>Senha</label><div class="campo">••••••••••</div></div><div><label>Repita a senha</label><div class="campo">••••••••••</div></div><span class="m2">Pelo menos 8 caracteres. Só você deve saber.</span><span class="btn">Criar a minha conta →</span></div>''',390,844)

# 5 — Login único
LOGIN='''<div><label>E-mail</label><div class="campo">appbomdia@gmail.com</div></div><div><label>Senha</label><div class="campo">••••••••••</div></div><span class="btn">Entrar →</span><span class="lime" style="text-align:center;font-size:14.5px;font-weight:600">Esqueci minha senha</span>
<span class="m2" style="text-align:center;line-height:1.5">Para representantes e para a equipe do Atlas. Quem é cliente entra pelo aplicativo do Atlas no computador.</span>'''
pagina('5-computador-login',f'''<div class="pc"><div class="esq">{MARCA}<div class="col" style="gap:12px"><span class="mono lime">Login</span><h1 style="font-size:34px">Entre no seu painel.</h1><span class="mute" style="font-size:15.5px;line-height:1.5">O Atlas reconhece quem você é e abre o painel certo.</span></div><span></span></div><div class="dir" style="max-width:520px;justify-content:center">{LOGIN}</div></div>''',1280,800)
pagina('5-celular-login',f'''<div class="cel" style="justify-content:center">{MARCA}<span class="mono lime">Login</span><h2>Entre no seu painel</h2>{LOGIN}</div>''',390,844)
