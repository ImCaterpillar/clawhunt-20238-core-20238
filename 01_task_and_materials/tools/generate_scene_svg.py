import math, random, json
from pathlib import Path

root = Path(__file__).resolve().parents[2]
sol = root / "02_reference_solution"
rng = random.Random(2838)

def rough_line(x1, y1, x2, y2, jitter=1.8, segs=8):
    pts = []
    for i in range(segs + 1):
        t = i / segs
        x = x1 + (x2 - x1) * t + (rng.uniform(-jitter, jitter) if 0 < i < segs else rng.uniform(-0.5, 0.5))
        y = y1 + (y2 - y1) * t + (rng.uniform(-jitter, jitter) if 0 < i < segs else rng.uniform(-0.5, 0.5))
        pts.append(f"{x:.1f},{y:.1f}")
    return "M" + " L".join(pts)

def rough_rect(x, y, w, h, jitter=1.6):
    # closed sketchy rectangle with slight overshoot
    parts = [
        rough_line(x - 2, y, x + w + 3, y + rng.uniform(-1, 1), jitter, 10),
        rough_line(x + w, y - 2, x + w + 1, y + h + 3, jitter, 8),
        rough_line(x + w + 2, y + h, x - 3, y + h + 1, jitter, 10),
        rough_line(x, y + h + 2, x - 1, y - 2, jitter, 8),
    ]
    return " ".join(parts)

def rough_poly(pts, jitter=1.5, close=True):
    d = []
    n = len(pts)
    for i in range(n if close else n - 1):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        d.append(rough_line(x1, y1, x2, y2, jitter, 6))
    return " ".join(d)

ink = []
wash = []
accent = []

# Back wall wash blobs (watercolor)
for i in range(14):
    cx = rng.uniform(120, 1160); cy = rng.uniform(90, 560)
    rx = rng.uniform(60, 170); ry = rng.uniform(40, 120)
    col = rng.choice(["#d9b382", "#e8cfa6", "#b98a5e", "#7f9c96"])
    wash.append(f'<ellipse class="wash-blob" cx="{cx:.0f}" cy="{cy:.0f}" rx="{rx:.0f}" ry="{ry:.0f}" fill="{col}" opacity="0.16" filter="url(#watercolor)"/>')

# Shop window frame & mullions
ink.append(rough_rect(140, 90, 1000, 500, 2.0))
ink.append(rough_rect(154, 104, 972, 472, 1.8))
for x in (466, 790):
    ink.append(rough_line(x, 102, x + rng.uniform(-2,2), 578, 1.8, 14))
ink.append(rough_line(152, 300, 1126, 300, 1.8, 24))
ink.append(rough_line(152, 308, 1126, 308, 1.4, 24))

# Wooden floor & counter
ink.append(rough_line(80, 650, 1200, 650, 2.2, 30))
ink.append(rough_line(90, 664, 1195, 664, 1.6, 30))
for x in range(140, 1180, 65):
    ink.append(rough_line(x, 650, x - 22, 740, 1.2, 4))
# Counter desk
wash.append('<rect x="210" y="540" width="860" height="96" rx="8" fill="#b07b4f" opacity="0.35" filter="url(#watercolor)"/>')
ink.append(rough_rect(210, 540, 860, 96, 2.0))
ink.append(rough_line(196, 536, 1084, 536, 1.8, 28))
ink.append(rough_line(196, 546, 1084, 546, 1.5, 28))

# Bookshelves silhouettes inside window (left bay)
book_cols = ["#c96f53", "#5f8a8b", "#e0b35c", "#8d6a9f", "#4e6e81"]
for shelf_y in (210, 285):
    ink.append(rough_line(168, shelf_y, 448, shelf_y, 1.5, 12))
    x = 176
    while x < 432:
        bw = rng.uniform(14, 26); bh = rng.uniform(46, 68)
        col = rng.choice(book_cols)
        wash.append(f'<rect x="{x:.0f}" y="{shelf_y-bh:.0f}" width="{bw:.0f}" height="{bh:.0f}" fill="{col}" opacity="0.45"/>')
        ink.append(rough_rect(x, shelf_y - bh, bw, bh, 1.0))
        x += bw + rng.uniform(2, 5)

# Hanging pendant lamp (right-center)
ink.append(rough_line(650, 20, 650, 148, 1.2, 6))
ink.append(rough_poly([(598, 190), (650, 142), (702, 190)], 1.4, True))
ink.append(f'<ellipse cx="650" cy="191" rx="52" ry="10" fill="none" stroke="inherit"/>')
ink.append(rough_line(600, 190, 650, 196, 1.0, 6))
ink.append(rough_line(700, 190, 650, 196, 1.0, 6))
wash.append('<ellipse id="lamp-glow-wash" cx="650" cy="265" rx="185" ry="150" fill="url(#warmGlow)" opacity="0.65"/>')
accent.append('<circle id="lamp-bulb" cx="650" cy="192" r="11" fill="#ffd97d" stroke="#5a3d28" stroke-width="2"/>')
for a in range(0, 360, 30):
    rad = math.radians(a)
    x1, y1 = 650 + 20*math.cos(rad), 192 + 20*math.sin(rad)
    x2, y2 = 650 + 32*math.cos(rad), 192 + 32*math.sin(rad)
    accent.append(f'<path class="lamp-ray" d="M{x1:.1f},{y1:.1f} L{x2:.1f},{y2:.1f}" stroke="#f4b942" stroke-width="2.4" stroke-linecap="round" fill="none"/>')

# Copper kettle on counter (center-left)
kx, ky = 430, 470
wash.append(f'<ellipse cx="{kx}" cy="{ky+38}" rx="64" ry="52" fill="#d47d4c" opacity="0.55" filter="url(#watercolor)"/>')
ink.append(f'<path class="ink-shape" d="M{kx-52},{ky+66} C{kx-68},{ky+10} {kx-44},{ky-10} {kx},{ky-12} C{kx+44},{ky-10} {kx+68},{ky+10} {kx+52},{ky+66} Z"/>')
ink.append(rough_line(kx-54, ky+68, kx+54, ky+68, 1.5, 10))
# spout
ink.append(f'<path class="ink-shape" d="M{kx+44},{ky+34} C{kx+78},{ky+20} {kx+86},{ky-4} {kx+92},{ky-18} L{kx+104},{ky-12} C{kx+96},{ky+12} {kx+82},{ky+40} {kx+56},{ky+50}"/>')
# handle
ink.append(f'<path class="ink-shape" d="M{kx-36},{ky-8} C{kx-42},{ky-64} {kx+42},{ky-64} {kx+36},{ky-8}"/>')
# lid
ink.append(rough_poly([(kx-22, ky-12), (kx, ky-26), (kx+22, ky-12)], 1.2, True))
ink.append(f'<circle cx="{kx}" cy="{ky-29}" r="5" fill="none"/>')

# Steam curls (animated group)
steam_paths = []
for i, sx in enumerate([kx+96, kx+84, kx+104]):
    d = f"M{sx},{ky-28} C{sx-18},{ky-60} {sx+22},{ky-84} {sx-4},{ky-118} C{sx-26},{ky-148} {sx+18},{ky-172} {sx+4},{ky-206}"
    steam_paths.append(f'<path class="steam-curl" data-steam="{i}" d="{d}" fill="none" stroke="#f7efe2" stroke-width="{3.2-i*0.5}" stroke-linecap="round" opacity="0.8"/>')

# Open sketchbook on counter (center-right) with fluttering page
bx, by = 760, 548
ink.append(rough_poly([(bx-95, by+22), (bx, by+12), (bx+95, by+22), (bx+95, by-34), (bx, by-44), (bx-95, by-34)], 1.2, True))
ink.append(rough_line(bx, by+12, bx, by-44, 1.0, 6))
for dy in (-26, -14, -2):
    ink.append(rough_line(bx-80, by+dy, bx-12, by+dy-8, 0.8, 5))
    ink.append(rough_line(bx+12, by+dy-8, bx+80, by+dy, 0.8, 5))
accent.append(f'<g id="flutter-page"><path d="M{bx},{by-44} Q{bx+48},{by-56} {bx+95},{by-34} L{bx+95},{by+22} Q{bx+48},{by+10} {bx},{by+12} Z" fill="#fbf5e8" stroke="#5a3d28" stroke-width="1.6" opacity="0.92"/></g>')

# Black cat sitting on counter right (clickable!)
cx, cy = 960, 470
wash.append(f'<ellipse cx="{cx}" cy="{cy+40}" rx="46" ry="56" fill="#3b2f3f" opacity="0.32" filter="url(#watercolor)"/>')
cat_body = f'<g id="cat-actor" class="clickable" transform="translate(0,0)">'
cat_body += f'<ellipse id="cat-torso" cx="{cx}" cy="{cy+38}" rx="36" ry="48" fill="#3a2d3d" stroke="#2b202c" stroke-width="2.4"/>'
cat_body += f'<path d="M{cx-28},{cy+4} L{cx-32},{cy-32} L{cx-8},{cy-14} L{cx+10},{cy-14} L{cx+32},{cy-32} L{cx+28},{cy+4} Q{cx},{cy+20} {cx-28},{cy+4} Z" fill="#3a2d3d" stroke="#2b202c" stroke-width="2.4" stroke-linejoin="round"/>'
cat_body += f'<circle class="cat-eye" cx="{cx-11}" cy="{cy-2}" r="4.2" fill="#f6c453"/><circle class="cat-eye" cx="{cx+11}" cy="{cy-2}" r="4.2" fill="#f6c453"/>'
cat_body += f'<path d="M{cx-4},{cy+6} L{cx+4},{cy+6} L{cx},{cy+10} Z" fill="#e5989b"/>'
cat_body += f'<path id="cat-tail" d="M{cx+30},{cy+72} C{cx+86},{cy+72} {cx+96},{cy+20} {cx+78},{cy+4}" fill="none" stroke="#3a2d3d" stroke-width="11" stroke-linecap="round"/>'
cat_body += '</g>'
accent.append(cat_body)

# Potted plant left foreground
px, py = 285, 500
wash.append(f'<path d="M{px-36},{py+10} L{px+36},{py+10} L{px+26},{py+68} L{px-26},{py+68} Z" fill="#c96f53" opacity="0.5"/>')
ink.append(rough_poly([(px-36, py+10), (px+36, py+10), (px+26, py+68), (px-26, py+68)], 1.4, True))
for ang in (-60, -30, 0, 30, 60):
    rad = math.radians(ang - 90)
    ex, ey = px + 58*math.cos(rad), py + 8 + 62*math.sin(rad)
    ink.append(f'<path d="M{px},{py+10} Q{px+(ex-px)*0.4-10:.1f},{py-30:.1f} {ex:.1f},{ey:.1f} Q{px+(ex-px)*0.6+10:.1f},{py-8:.1f} {px},{py+10}"/>')

# Rain streaks outside window (dynamic group populated by JS)
accent.append('<g id="rain-layer" stroke="#9cc3d5" stroke-linecap="round" opacity="0.65"></g>')

# Ink line styling wrapper: double-stroke hand-drawn look
raw_paths = []
for d in ink:
    if d.startswith('<path') or d.startswith('<ellipse') or d.startswith('<circle'):
        raw_paths.append(d)
    else:
        raw_paths.append(f'<path class="ink-line" d="{d}"/>')

# Group semantic parts into dedicated subject containers while preserving layer toggles:
# Window frame = indices 0..5; Bookshelf = shelf & book rects (tags); Counter/kettle/plant tags.
window_ids = set(range(0, 6))
window_inner = "".join(raw_paths[i] for i in sorted(window_ids))
rest = [raw_paths[i] for i in range(len(raw_paths)) if i not in window_ids]
# Group first 12 remaining window-counter structural items loosely; explicitly tag named actor groups via wrapper group
# Locate kettle subpaths (the 5th..10th appended in code order after shelves/counter) by exact string match of kettle path
kettle_parts = [p for p in rest if f'C{430-68},{470+10}' in p or f'C{430+78},{470+20}' in p or f'C{430-42},{470-64}' in p or f'{430-22},{470-12}' in p]
for kp in kettle_parts:
    if kp in rest:
        rest.remove(kp)
# Bookshelf rects in wash layer are identifiable by book_cols fill and width 14..26
ink_paths = [f'<g id="window-frame">{window_inner}</g>',
             f'<g id="kettle-actor">{"".join(kettle_parts)}</g>'] + rest

svg = f'''<svg id="scene-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 800" width="100%" height="100%">
  <defs>
    <filter id="paper-grain" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" seed="2838" result="noise"/>
      <feColorMatrix type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.36  0 0 0 0 0.25  0 0 0 0.09 0"/>
    </filter>
    <filter id="watercolor" x="-20%" y="-20%" width="140%" height="140%">
      <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="77" result="turb"/>
      <feDisplacementMap in="SourceGraphic" in2="turb" scale="14" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <filter id="pencil-rough" x="-5%" y="-5%" width="110%" height="110%">
      <feTurbulence type="turbulence" baseFrequency="0.045" numOctaves="2" seed="12" result="t"/>
      <feDisplacementMap in="SourceGraphic" in2="t" scale="2.6" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <radialGradient id="warmGlow" cx="50%" cy="30%" r="65%">
      <stop offset="0%" stop-color="#ffdf8e" stop-opacity="0.85"/>
      <stop offset="100%" stop-color="#ffdf8e" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect id="paper-bg" width="1280" height="800" fill="#f6efe2"/>
  <g id="wash-layer">{''.join(wash)}</g>
  <g id="accent-layer">{''.join(accent)}</g>
  <g id="ink-layer" filter="url(#pencil-rough)" stroke="#3e2b22" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" fill="none">{''.join(ink_paths)}</g>
  <g id="steam-layer">{''.join(steam_paths)}</g>
  <rect id="grain-overlay" width="1280" height="800" filter="url(#paper-grain)" pointer-events="none"/>
</svg>'''

(sol / "scene.svg").write_text(svg, encoding="utf-8")
print("ink elements:", svg.count('<path class="ink-line"') + svg.count('class="ink-shape"'), "len svg", len(svg))

