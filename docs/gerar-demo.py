#!/usr/bin/env python3
# Gera quadros SVG de um mockup animado (sem conteúdo real do YouTube) demonstrando
# "sem anúncios" e "Picture-in-Picture" para o Vido.
import os, math

OUT = "/private/tmp/claude-501/s/464158787469/scratchpad/frames"
os.makedirs(OUT, exist_ok=True)
W, H = 1200, 675

def lerp(a, b, t):
    t = max(0.0, min(1.0, t))
    return a + (b - a) * t

def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)

def esc(s):
    return s.replace("&", "&amp;")

# ícone do app (play arredondado) em caixinha clara, escalado
ICON = '''<g transform="translate({x},{y}) scale({s})">
<rect x="0" y="0" width="120" height="120" rx="27" fill="#f4f7f9"/>
<path transform="translate(-4 0)" fill="#16191d" d="M44 37c0-3 3-5 6-3l38 22c3 2 3 6 0 8L50 86c-3 1-6 0-6-4 7-7 10-15 10-22s-3-15-10-22z"/>
</g>'''

PLAY = '<path transform="translate({dx} {dy})" fill="#ffffff" fill-opacity="{op}" d="M-20 -26 L30 0 L-20 26 Z"/>'

def frame(i):
    # ---- linha do tempo ----
    # Cena 1 (0..19): bloqueio de anúncio.  Cena 2 (20..37): PiP.  Volta (38..43).
    # player cheio e PiP
    full = (210, 150, 780, 330, 16)
    pip  = (856, 440, 300, 172, 12)

    ad_op = 0.0; check_op = 0.0; check_s = 0.0
    grid_op = 0.0; cmd_op = 0.0
    cap = "Sem anúncios"; cap_op = 1.0
    px, py, pw, ph, pr = full
    pip_mode = False

    if i <= 19:
        # anúncio aparece, é bloqueado
        if 3 <= i <= 6:   ad_op = smooth((i-2)/4)
        elif 7 <= i <= 8: ad_op = 1.0
        elif 9 <= i <= 11: ad_op = 1.0 - smooth((i-8)/3)
        if 8 <= i <= 12:
            check_op = smooth((i-7)/3) if i <= 10 else 1.0
            check_s = min(1.0, (i-7)/3)
        if i >= 11: check_op = max(0.0, 1.0 - (i-12)/6) if i >= 12 else 1.0
        cap_op = smooth(i/2) if i < 2 else 1.0
    elif 20 <= i <= 37:
        cap = "Picture-in-Picture  ·  ⌘P"
        cap_op = smooth((i-20)/3)
        t = smooth((i-20)/9)  # morph full->pip em 20..29
        px = lerp(full[0], pip[0], t); py = lerp(full[1], pip[1], t)
        pw = lerp(full[2], pip[2], t); ph = lerp(full[3], pip[3], t)
        pr = lerp(full[4], pip[4], t)
        grid_op = smooth((i-22)/8)
        pip_mode = t > 0.15
        if i >= 26: cmd_op = smooth((i-26)/4)
    else:  # 38..43 volta ao player cheio
        cap = "Sem anúncios"; cap_op = 1.0
        t = smooth((i-38)/5)
        px = lerp(pip[0], full[0], t); py = lerp(pip[1], full[1], t)
        pw = lerp(pip[2], full[2], t); ph = lerp(pip[3], full[3], t)
        pr = lerp(pip[4], full[4], t)
        grid_op = max(0.0, 1.0 - smooth((i-38)/4))
        cmd_op = max(0.0, 1.0 - smooth((i-38)/3))
        pip_mode = t < 0.85

    parts = []
    parts.append(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">')
    parts.append('<rect width="1200" height="675" fill="#eef3f0"/>')

    # grade de cards (feed) — some atrás do PiP
    if grid_op > 0.01:
        cols, rows = 3, 2
        gx0, gy0 = 60, 120
        cw, ch, gap = 338, 214, 24
        k = 0
        for r in range(rows):
            for c in range(cols):
                cx = gx0 + c*(cw+gap); cy = gy0 + r*(ch+gap)
                parts.append(f'<g opacity="{grid_op:.3f}">')
                parts.append(f'<rect x="{cx}" y="{cy}" width="{cw}" height="{ch}" rx="14" fill="#ffffff"/>')
                parts.append(f'<rect x="{cx+14}" y="{cy+14}" width="{cw-28}" height="{ch-78}" rx="9" fill="#d9e2dc"/>')
                parts.append(f'<rect x="{cx+14}" y="{cy+ch-50}" width="{cw-120}" height="12" rx="6" fill="#c4d0c9"/>')
                parts.append(f'<rect x="{cx+14}" y="{cy+ch-30}" width="{cw-180}" height="10" rx="5" fill="#d7e0da"/>')
                parts.append('</g>')
                k += 1

    # sombra do PiP
    if pip_mode:
        parts.append(f'<rect x="{px-6:.0f}" y="{py+10:.0f}" width="{pw+12:.0f}" height="{ph+6:.0f}" rx="{pr+4:.0f}" fill="#20302a" opacity="0.18"/>')

    # player
    parts.append(f'<rect x="{px:.0f}" y="{py:.0f}" width="{pw:.0f}" height="{ph:.0f}" rx="{pr:.0f}" fill="#1b2730"/>')
    # botão play no centro do player
    cx = px + pw/2; cy = py + ph/2
    pscale = min(pw/780, 1.0)
    parts.append(f'<g transform="translate({cx:.0f} {cy:.0f}) scale({pscale:.3f})">')
    parts.append(PLAY.format(dx=0, dy=0, op=f"{(1.0-ad_op)*0.92:.3f}"))
    parts.append('</g>')

    # overlay de anúncio
    if ad_op > 0.01:
        bh = ph*0.26
        parts.append(f'<g opacity="{ad_op:.3f}">')
        parts.append(f'<rect x="{px:.0f}" y="{py+ph-bh:.0f}" width="{pw:.0f}" height="{bh:.0f}" rx="0" fill="#e03a3a"/>')
        parts.append(f'<rect x="{px:.0f}" y="{py:.0f}" width="{pw:.0f}" height="{ph:.0f}" rx="{pr:.0f}" fill="#e03a3a" opacity="0.12"/>')
        parts.append(f'<text x="{px+26:.0f}" y="{py+ph-bh/2+10:.0f}" font-family="Helvetica Neue, Helvetica, Arial" font-size="30" font-weight="700" fill="#ffffff">Anúncio · 0:05</text>')
        parts.append(f'<text x="{px+pw-170:.0f}" y="{py+ph-bh/2+9:.0f}" font-family="Helvetica Neue, Helvetica, Arial" font-size="26" fill="#ffe9e9">Pular ›</text>')
        parts.append('</g>')

    # selo "bloqueado"
    if check_op > 0.01:
        s = lerp(0.6, 1.0, check_s)
        parts.append(f'<g transform="translate({cx:.0f} {cy:.0f}) scale({s:.3f})" opacity="{check_op:.3f}">')
        parts.append('<rect x="-205" y="-46" width="410" height="92" rx="46" fill="#1f8f5f"/>')
        parts.append('<path d="M-150 2 l26 28 l54 -58" fill="none" stroke="#ffffff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>')
        parts.append('<text x="-58" y="14" font-family="Helvetica Neue, Helvetica, Arial" font-size="34" font-weight="700" fill="#ffffff">bloqueado</text>')
        parts.append('</g>')

    # chip ⌘P perto do PiP
    if cmd_op > 0.01:
        kx, ky = px + pw/2 - 70, py - 54
        parts.append(f'<g opacity="{cmd_op:.3f}">')
        parts.append(f'<rect x="{kx:.0f}" y="{ky:.0f}" width="140" height="44" rx="12" fill="#16212b"/>')
        parts.append(f'<text x="{kx+70:.0f}" y="{ky+30:.0f}" text-anchor="middle" font-family="Helvetica Neue, Helvetica, Arial" font-size="24" font-weight="700" fill="#ffffff">⌘ P</text>')
        parts.append('</g>')

    # barra de cima (por último, cobre o topo)
    parts.append('<rect x="0" y="0" width="1200" height="84" fill="#16212b"/>')
    parts.append(ICON.format(x=28, y=18, s=0.40))
    parts.append('<text x="82" y="54" font-family="Helvetica Neue, Helvetica, Arial" font-size="34" font-weight="700" fill="#ffffff">Vido</text>')
    parts.append('<rect x="250" y="26" width="120" height="34" rx="17" fill="#26323c"/>')
    parts.append('<text x="310" y="49" text-anchor="middle" font-family="Helvetica Neue, Helvetica, Arial" font-size="20" fill="#cfd9e0">Menu</text>')
    parts.append('<circle cx="1160" cy="42" r="18" fill="#3a8fb7"/>')

    # legenda inferior
    if cap_op > 0.01:
        tw = 22 + len(cap)*15
        parts.append(f'<g opacity="{cap_op:.3f}">')
        parts.append(f'<rect x="{600-tw/2:.0f}" y="616" width="{tw:.0f}" height="46" rx="23" fill="#16212b"/>')
        parts.append(f'<text x="600" y="646" text-anchor="middle" font-family="Helvetica Neue, Helvetica, Arial" font-size="24" font-weight="600" fill="#ffffff">{esc(cap)}</text>')
        parts.append('</g>')

    parts.append('</svg>')
    return "\n".join(parts)

N = 44
for i in range(N):
    with open(f"{OUT}/f{i:03d}.svg", "w") as fh:
        fh.write(frame(i))
print(f"{N} quadros SVG em {OUT}")
