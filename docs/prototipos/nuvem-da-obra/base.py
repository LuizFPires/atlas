import subprocess
from PIL import Image
D='/home/claude/atlas/docs/prototipos/projeto-da-obra'
exec(open(f'{D}/gerar.py').read().split('# 1 — Aprovar hoje')[0])
H='file:///home/claude/painel-obra'
CSS+=f'''
.app{{display:grid;grid-template-columns:64px 1fr;min-height:820px}}
.lat{{background:#0E1012;border-right:1px solid #2C3036;padding:18px 0;display:flex;flex-direction:column;align-items:center;gap:14px}}
.li{{width:38px;height:38px;border-radius:10px;display:grid;place-items:center}}.li.on{{background:#23272C}}
.main{{padding:22px 28px;display:flex;flex-direction:column;gap:16px}}
.c3d{{border-radius:18px;border:1px solid #2C3036;background:#0B0D0F url({H}/canteiro3d.png) center/cover;position:relative;overflow:hidden}}
.c3dcel{{border-radius:18px;border:1px solid #2C3036;background:#0B0D0F url({H}/canteiro3d-cel.png) center 40%/cover;position:relative;overflow:hidden}}
.sobre{{position:absolute;background:rgba(20,22,25,.86);border:1px solid #2C3036;border-radius:14px;padding:12px 14px}}
.tabs{{display:flex;gap:4px;padding:4px;border-radius:14px;background:#1A1D21;border:1px solid #2C3036;width:max-content}}
.tb{{height:34px;padding:0 14px;border-radius:10px;display:flex;align-items:center;font-size:14px;color:#B4BBB2}}.tb.on{{background:#C6F135;color:#141619;font-weight:600}}
.urg{{background:#2A2312;border:1px solid #E0A93B;border-radius:16px;padding:14px 16px}}
.atl{{display:flex;align-items:center;gap:12px;padding:13px 14px;border-radius:14px;background:#1E2125;border:1px solid #2C3036;font-size:14.5px}}
.atl small{{display:block;color:#A9B0A7;font-size:12.5px}}
.atl .seta{{margin-left:auto;color:#5A6068;font-size:18px}}
.bento{{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}}
.dl{{font-size:13px;color:#C9CEC6;padding:7px 0;border-top:1px solid #2A2E33}}.dl:first-child{{border-top:0}}.dl .t{{font-family:GeistMono,monospace;color:#8E968C;margin-right:8px}}
.bar{{display:grid;grid-template-columns:repeat(4,1fr);background:#0E1012;border-top:1px solid #2C3036;padding:8px 6px 12px}}
.bi{{display:flex;flex-direction:column;align-items:center;gap:4px;font-size:11.5px;color:#8E968C}}.bi.on{{color:#C6F135}}
.mini{{display:flex;align-items:end;gap:4px;height:44px}}.mini i{{flex:1;background:#2C3036;border-radius:3px}}.mini i.ok{{background:#C6F135}}
.pill{{flex:none;white-space:nowrap;display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 10px;border-radius:13px;border:1px solid #3A3F46;font-size:12.5px}}
.pill.l{{border-color:#C6F135;color:#C6F135}}
'''
IC.update({'casa':'<path d="M4 11l8-6.500 8 6.500V20H4z"/><path d="M10 20v-5h4v5"/>','mais':'<path d="M12 5v14M5 12h14"/>','ok':'<path d="M5 12.500l4.500 4.500L19 7.500"/>','din':'<circle cx="12" cy="12" r="8.500"/><path d="M14.500 9.500c-.500-1-1.500-1.500-2.700-1.500-1.500 0-2.500.800-2.500 2s1 1.700 2.700 2.100c1.700.400 2.700 1 2.700 2.300 0 1.300-1.200 2.100-2.800 2.100-1.300 0-2.400-.600-2.900-1.600M12 6.500v11"/>','brilho':'<path d="M12 4l1.800 4.700L18.500 10.500 13.800 12.300 12 17l-1.800-4.700L5.500 10.500l4.700-1.800z"/>','fala':'<path d="M5 5h14v10H9l-4 4z"/>','olho':'<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>','lupa':'<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>','lapis':'<path d="M4 20l4-1 10.500-10.500-3-3L5 16z"/>','grade':'<rect x="4" y="4" width="7" height="7" rx="1.500"/><rect x="13" y="4" width="7" height="7" rx="1.500"/><rect x="4" y="13" width="7" height="7" rx="1.500"/><rect x="13" y="13" width="7" height="7" rx="1.500"/>','pausa':'<path d="M9 5v14M15 5v14"/>','cal':'<rect x="4" y="5.500" width="16" height="14" rx="2"/><path d="M4 10h16M9 3.500v4M15 3.500v4"/>','graf':'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>','link':'<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1"/><path d="M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>','proto':'<rect x="7" y="2.500" width="10" height="19" rx="2.500"/><path d="M11 18.500h2"/>','alerta':'<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>'}
)
def ico(n,cor='#EDEFEA',t=18): return svg(IC[n],cor,t)
def lat():
    return '<div class="lat"><img src="'+P+'/monograma-fundo-escuro.png" style="height:20px;margin-bottom:10px">'+''.join(f'<span class="li{" on" if i==1 else ""}">{ico(n,"#B4BBB2")}</span>' for i,n in enumerate(['mais','casa','ok','din','brilho']))+'</div>'
def comp(nome,rot,corpo,titulo='Agenda da Barbearia do Zé'):
    open(f'{nome}.html','w').write(f'<!doctype html><meta charset="utf-8"><style>{CSS}body{{width:1440px;padding:0}}</style><div class="app">{lat()}<div class="main"><div class="f" style="justify-content:space-between;align-items:center"><div><span class="mono">← Canteiro de obras</span><h1 style="margin-top:4px">{titulo}</h1></div><span class="mono lime">{rot}</span></div>{corpo}</div></div>')
def cel(nome,rot,corpo,barra=''):
    open(f'{nome}.html','w').write(f'<!doctype html><meta charset="utf-8"><style>{CSS}body{{width:430px;padding:0}}</style><div style="padding:18px 18px 16px" class="col"><div class="f" style="justify-content:space-between;align-items:center"><span class="mono">← Obras</span><span class="mono lime">{rot}</span></div><h2 style="font-size:22px">Agenda da Barbearia do Zé</h2>{corpo}</div>{barra}')
PCT='<span class="mono lime">● Trabalhando</span><div class="f" style="align-items:baseline;gap:10px"><span style="font-family:GeistMono;font-size:40px;color:#C6F135;font-weight:600;letter-spacing:-.02em">54%</span><span class="mute" style="font-size:13.5px">etapa 5 de 8</span></div>'
URG=lambda w='': f'<div class="urg col" style="gap:8px{w}"><div class="f" style="align-items:center;gap:10px">{ico("alerta","#E0A93B")}<b>Precisa de você</b></div><span style="font-size:14px">A obra espera o seu OK a cada etapa porque você ainda não escolheu o modo. Quer que ela siga sozinha?</span><div class="f" style="gap:8px"><span class="btn" style="height:38px;font-size:13.5px">Seguir sozinha</span><span class="btn sec" style="height:38px;font-size:13.5px">Eu aprovo cada etapa</span></div></div>'
DIARIO='<div class="dl"><span class="t">10:20</span>Escrevendo o código da confirmação</div><div class="dl"><span class="t">10:07</span>O Atlas religou a obra sozinho</div><div class="dl"><span class="t">09:58</span>Etapa 4 · Agenda do dia ficou pronta</div>'

def barra(itens,on=0,centro=None):
    h=''
    for i,(ic,t) in enumerate(itens):
        if centro is not None and i==centro: h+=f'<span class="bi"><span style="width:52px;height:52px;border-radius:26px;background:#C6F135;display:grid;place-items:center;margin-top:-22px;box-shadow:0 0 0 6px #0E1012">{ico(ic,"#141619",24)}</span>{t}</span>'
        else: h+=f'<span class="bi{" on" if i==on else ""}">{ico(ic,"#C6F135" if i==on else "#8E968C",21)}{t}</span>'
    return f'<div class="bar" style="grid-template-columns:repeat({len(itens)},1fr)">{h}</div>'
IC.update({'mic':'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21"/>','ajuda':'<circle cx="12" cy="12" r="8.500"/><path d="M9.700 9.500a2.400 2.400 0 0 1 4.600 1c0 1.600-2.300 2-2.300 3.500M12 17v.5"/>','pessoa':'<circle cx="12" cy="8" r="3.500"/><path d="M5 20a7 7 0 0 1 14 0"/>'})

IC.update({'mic':'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21"/>','ajuda':'<circle cx="12" cy="12" r="8.500"/><path d="M9.700 9.500a2.400 2.400 0 0 1 4.600 1c0 1.600-2.300 2-2.300 3.500M12 17v.5"/>','pessoa':'<circle cx="12" cy="8" r="3.500"/><path d="M5 20a7 7 0 0 1 14 0"/>'})
def foto(k,n,w,esc,h=2400):
    subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',f'--force-device-scale-factor={esc}',f'--window-size={w},{h}','--virtual-time-budget=3000',f'--screenshot=/home/claude/nuvem-obra/{k}.png',f'file:///home/claude/nuvem-obra/{k}.html'],capture_output=True,timeout=90)
    im=Image.open(f'{k}.png').convert('RGB'); W,Hh=im.size; px=im.load(); bg=(20,22,25); y=Hh-1
    while y>0 and all(abs(px[x,y][0]-bg[0])<3 for x in range(int(W*0.1),W,9)): y-=1
    im.crop((0,0,W,min(Hh,y+40))).save(f'{n}.png'); print(n,(W,Hh),y)
