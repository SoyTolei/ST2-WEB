# Junta todas las hojas de efectos de Bejermancia (assets/fx/*.png + *.json) en pocas imágenes grandes
# (atlas_0.png, atlas_1.png...) con un solo índice atlas.json. Así el juego hace 3 pedidos en vez de ~90:
# Cloudflare banea (error 1015) cuando una misma IP pide demasiado en pocos segundos.
#
# Correrlo cada vez que se agrega o cambia un efecto en assets/fx:  python scripts/bejermancia_fx_atlas.py
# (y subir ASSET_V en data.js). Los archivos sueltos quedan como respaldo.
import json
import os
from PIL import Image

FX = os.path.join(os.path.dirname(__file__), '..', 'src', 'PortalClienchi.Web', 'wwwroot', 'TitleHero', 'assets', 'fx')
MAX_W, MAX_H, PAD = 4096, 2304, 2

sheets = []
for f in sorted(os.listdir(FX)):
    if not f.endswith('.json') or f.startswith('atlas'):
        continue
    name = f[:-5]
    png = os.path.join(FX, name + '.png')
    if not os.path.exists(png):
        continue
    meta = json.load(open(os.path.join(FX, f), encoding='utf-8'))
    frames = meta['frames'] if isinstance(meta['frames'], list) else list(meta['frames'].values())
    sheets.append({'name': name, 'img': Image.open(png).convert('RGBA'), 'frames': frames})

# estantes: de la más alta a la más baja, filas de hasta MAX_W; cuando no entra más alto, atlas nuevo
sheets.sort(key=lambda s: (-s['img'].height, -s['img'].width))
atlases, cur = [], None
for s in sheets:
    w, h = s['img'].size
    if cur is None:
        cur = {'items': [], 'x': 0, 'y': 0, 'row': 0}
        atlases.append(cur)
    if cur['x'] + w > MAX_W:
        cur['x'], cur['y'] = 0, cur['y'] + cur['row'] + PAD
        cur['row'] = 0
    if cur['y'] + h > MAX_H:
        cur = {'items': [], 'x': 0, 'y': 0, 'row': 0}
        atlases.append(cur)
    cur['items'].append((s, cur['x'], cur['y']))
    cur['x'] += w + PAD
    cur['row'] = max(cur['row'], h)

index = {'v': 1, 'images': [], 'sheets': {}}
for n, a in enumerate(atlases):
    W = max(x + s['img'].width for s, x, y in a['items'])
    H = max(y + s['img'].height for s, x, y in a['items'])
    out = Image.new('RGBA', (W, H))
    for s, x, y in a['items']:
        out.paste(s['img'], (x, y))
        index['sheets'][s['name']] = {
            'a': n,
            'f': [[fr['frame']['x'] + x, fr['frame']['y'] + y, fr['frame']['w'], fr['frame']['h'], fr.get('duration', 60),
                   (fr.get('pivot') or {}).get('x', 0.5), (fr.get('pivot') or {}).get('y', 0.5)] for fr in s['frames']],
        }
    file = f'atlas_{n}.png'
    out.save(os.path.join(FX, file), optimize=True)
    index['images'].append(file)
    print(file, out.size, len(a['items']), 'hojas')

json.dump(index, open(os.path.join(FX, 'atlas.json'), 'w', encoding='utf-8'), separators=(',', ':'))
print('atlas.json:', len(index['sheets']), 'hojas')
