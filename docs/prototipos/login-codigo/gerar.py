import subprocess, os
os.chdir('/home/claude/login-codigo')
CSS='''
*{box-sizing:border-box}body{margin:0;font-family:Geist,Inter,system-ui,sans-serif;background:#e9ecf1;color:#10131a}
.rot{font:600 11px/1 ui-monospace,monospace;letter-spacing:.1em;color:#5b6472;text-transform:uppercase}
.cel{width:390px;height:844px;background:#fff;border-radius:44px;border:10px solid #15181d;overflow:hidden;display:flex;flex-direction:column;padding:56px 26px 30px;gap:18px;position:relative}
.logo{width:52px;height:52px;border-radius:14px;background:#1f3a5f;display:grid;place-items:center;color:#fff;font-weight:700;font-size:22px}
h1{font-size:26px;line-height:1.2;margin:0}h2{font-size:22px;margin:0}
.sub{color:#5b6472;font-size:15px;line-height:1.45;margin:0}
label{font-size:14px;font-weight:600}
.campo{height:54px;border-radius:14px;border:1.5px solid #c9d0da;padding:0 16px;display:flex;align-items:center;font-size:17px;color:#10131a;gap:10px}
.campo.foco{border-color:#1f3a5f;box-shadow:0 0 0 4px rgba(31,58,95,.12)}
.btn{height:56px;border-radius:16px;background:#1f3a5f;color:#fff;font-weight:700;font-size:17px;display:grid;place-items:center}
.btn.sec{background:#fff;color:#1f3a5f;border:1.5px solid #c9d0da}
.btn.off{background:#c9d0da;color:#fff}
.link{color:#1f3a5f;font-weight:600;font-size:15px;text-align:center}
.cods{display:flex;gap:9px;justify-content:space-between}
.cod{width:48px;height:62px;border-radius:14px;border:1.5px solid #c9d0da;display:grid;place-items:center;font-size:28px;font-weight:700}
.cod.f{border-color:#1f3a5f;box-shadow:0 0 0 4px rgba(31,58,95,.12)}
.cod.e{border-color:#d0453a;color:#d0453a}
.aviso{border-radius:14px;padding:12px 14px;font-size:14px;line-height:1.45}
.ok{background:#eef6ea;color:#24561b}.err{background:#fcecea;color:#8b2a22}.info{background:#eef2f8;color:#1f3a5f}
.teclado{position:absolute;left:0;right:0;bottom:0;height:250px;background:#d3d7de;display:grid;grid-template-columns:repeat(3,1fr);gap:7px;padding:10px 7px 30px}
.teclado span{background:#fff;border-radius:8px;display:grid;place-items:center;font-size:24px}
.pc{width:1280px;height:800px;background:#f6f7f9;display:grid;grid-template-columns:1fr 1fr;border-radius:12px;overflow:hidden;border:1px solid #c9d0da}
.pc .esq{background:#1f3a5f;color:#fff;padding:56px;display:flex;flex-direction:column;justify-content:space-between}
.pc .dir{display:flex;align-items:center;justify-content:center}
.pc .caixa{width:420px;display:flex;flex-direction:column;gap:18px}
.mail{width:600px;background:#fff;border-radius:14px;border:1px solid #c9d0da;overflow:hidden}
.mail .top{padding:16px 22px;border-bottom:1px solid #e3e6eb;font-size:14px;color:#5b6472;line-height:1.7}
.mail .corpo{padding:30px 36px;display:flex;flex-direction:column;gap:16px}
.big{font-size:44px;font-weight:800;letter-spacing:.18em;color:#1f3a5f;background:#eef2f8;border-radius:14px;padding:18px;text-align:center}
.card{background:#fff;border-radius:18px;border:1px solid #c9d0da;padding:24px;display:flex;flex-direction:column;gap:12px}
table{border-collapse:collapse;width:100%;font-size:15px}td,th{padding:11px 10px;border-bottom:1px solid #e3e6eb;text-align:left;vertical-align:top}th{font:600 11px ui-monospace,monospace;letter-spacing:.08em;color:#5b6472;text-transform:uppercase}
'''
def page(nome, corpo, w):
    open(f'{nome}.html','w').write(f'<!doctype html><meta charset="utf-8"><style>{CSS}body{{width:{w}px;padding:28px}}</style><div style="display:flex;flex-direction:column;gap:14px">{corpo}</div>')
def foto(nome,w,h):
    subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',f'--window-size={w},{h}','--force-device-scale-factor=1.5',f'--screenshot=/home/claude/login-codigo/{nome}.png',f'file:///home/claude/login-codigo/{nome}.html'],capture_output=True)

topo='<div class="logo">Z</div>'
def cel(r, c): return f'<span class="rot">{r}</span><div class="cel">{c}</div>'
c1=cel('1 · Celular · entrar', topo+'<h1>Entrar na Barbearia do Zé</h1><p class="sub">Digite o seu e-mail. A gente manda um código de 6 números para você entrar.</p><label>Seu e-mail</label><div class="campo foco">ana@gmail.com</div><div class="btn">Mandar o código</div><div class="link">Entrar com senha</div>')
c2=cel('2 · Celular · digitar o código', '<div class="link" style="text-align:left">← Trocar e-mail</div><h1>Digite o código</h1><p class="sub">Mandamos um código de 6 números para <b>ana@gmail.com</b>. Chega em até 1 minuto. Olhe também a caixa de spam.</p><div class="cods"><div class="cod">4</div><div class="cod">8</div><div class="cod">2</div><div class="cod f"></div><div class="cod"></div><div class="cod"></div></div><div class="aviso info">Dá para abrir o e-mail no computador e digitar aqui no celular, ou o contrário.</div><div class="link" style="color:#5b6472">Mandar outro código em 0:45</div><div class="teclado">'+''.join(f'<span>{n}</span>' for n in '123456789')+'<span></span><span>0</span><span>⌫</span></div>')
c3=cel('3 · Celular · código errado ou vencido', '<div class="link" style="text-align:left">← Trocar e-mail</div><h1>Digite o código</h1><div class="cods">'+''.join(f'<div class="cod e">{n}</div>' for n in '482931')+'</div><div class="aviso err"><b>Esse código não confere ou já venceu.</b><br>Cada código vale 10 minutos e só o mais novo funciona. Peça outro: chega em até 1 minuto.</div><div class="btn">Mandar outro código</div><div class="link">Trocar e-mail</div>')
c4=cel('4 · Celular · esqueci a senha (mesmo código)', '<div class="link" style="text-align:left">← Voltar</div><h1>Crie uma senha nova</h1><div class="aviso ok">Código conferido. Agora é só escolher a senha nova.</div><label>Senha nova</label><div class="campo foco">••••••••••  <span style="margin-left:auto;font-size:14px;color:#1f3a5f;font-weight:600">mostrar</span></div><label>Repita a senha</label><div class="campo">••••••••••</div><p class="sub" style="font-size:13.5px">8 letras ou mais.</p><div class="btn">Salvar e entrar</div>')
page('celular', '<div style="display:flex;gap:26px">'+''.join(f'<div style="display:flex;flex-direction:column;gap:10px">{x}</div>' for x in [c1,c2,c3,c4])+'</div>', 1780)

pc='<span class="rot">5 · Computador · digitar o código</span><div class="pc"><div class="esq"><div style="display:flex;gap:14px;align-items:center"><div class="logo" style="background:#fff;color:#1f3a5f">Z</div><b style="font-size:20px">Barbearia do Zé</b></div><div><h1 style="font-size:36px">Sua agenda, em qualquer lugar.</h1><p style="opacity:.8;font-size:16px">Entre com o código que chega no seu e-mail. Sem link para clicar.</p></div><span style="opacity:.6;font-size:13px">Sistema feito com o Atlas</span></div><div class="dir"><div class="caixa"><div class="link" style="text-align:left">← Trocar e-mail</div><h2 style="font-size:28px">Digite o código</h2><p class="sub">Mandamos um código de 6 números para <b>ana@gmail.com</b>. Chega em até 1 minuto. Olhe também o spam.</p><div class="cods"><div class="cod" style="width:58px;height:68px">4</div><div class="cod" style="width:58px;height:68px">8</div><div class="cod" style="width:58px;height:68px">2</div><div class="cod" style="width:58px;height:68px">9</div><div class="cod" style="width:58px;height:68px">1</div><div class="cod f" style="width:58px;height:68px"></div></div><div class="btn">Entrar</div><div class="link" style="color:#5b6472">Mandar outro código em 0:45</div><div class="aviso info">Também dá para colar o código inteiro de uma vez.</div></div></div></div>'
page('computador', pc, 1340)

mail='<span class="rot">6 · O e-mail que chega (sem link)</span><div class="mail"><div class="top"><b>De:</b> Barbearia do Zé &lt;nao-responda@barbeariadoze.com.br&gt;<br><b>Assunto:</b> Seu código para entrar: 482 913</div><div class="corpo"><h2>Seu código para entrar</h2><div class="big">482 913</div><p class="sub">Digite esse código na tela de entrada da Barbearia do Zé. Ele vale por <b>10 minutos</b> e só funciona uma vez.</p><p class="sub">Não pediu? Pode ignorar este e-mail: ninguém entra sem o código.</p></div></div>'
imp='''<span class="rot">7 · Por que muda e o impacto no tempo</span><div class="card" style="width:600px"><table>
<tr><th></th><th>Hoje (link)</th><th>Com o código</th></tr>
<tr><td>Antivírus do e-mail da empresa</td><td>“clica” antes e o link morre</td><td>não gasta o código</td></tr>
<tr><td>Pedir no computador, abrir no celular</td><td>dá “link expirado”</td><td>funciona</td></tr>
<tr><td>Pediu duas vezes</td><td>o link antigo dá expirado, sem explicar</td><td>diz que só o mais novo vale e pede outro</td></tr>
<tr><td>Tempo do usuário</td><td>1 clique</td><td>+ uns 10 segundos (digitar 6 números)</td></tr>
<tr><td>Obras novas</td><td>—</td><td>já nascem assim, sem tempo a mais</td></tr>
<tr><td>Sistemas já feitos (ex.: Guilherme)</td><td>—</td><td>um pedido de mudança, ~15 a 25 min de obra</td></tr>
</table></div>'''
page('email', '<div style="display:flex;gap:26px;align-items:flex-start"><div style="display:flex;flex-direction:column;gap:10px">'+mail+'</div><div style="display:flex;flex-direction:column;gap:10px">'+imp+'</div></div>', 1320)
foto('celular',1780,980); foto('computador',1340,900); foto('email',1320,640)
