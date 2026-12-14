# -*- coding: utf-8 -*-
"""Música y efectos de sonido de ST² Bejermancia con ElevenLabs (sound-generation y music).

La clave se lee de ELEVENLABS_API_KEY o de C:\\Users\\elini\\elevenlabs-api-key.txt (fuera del repo, nunca se imprime).
Uso:  python scripts/bejermancia_audio.py sfx hit crit ...   (solo esos)
      python scripts/bejermancia_audio.py sfx                (todos los que falten)
      python scripts/bejermancia_audio.py music title ...
Salida: wwwroot/TitleHero/assets/sfx/<id>.mp3 y assets/music/<id>.mp3, normalizados con ffmpeg (loudnorm).
"""
import json, os, subprocess, sys, urllib.request, urllib.error, shutil

ROOT = os.path.join(os.path.dirname(__file__), '..', 'src', 'PortalClienchi.Web', 'wwwroot', 'TitleHero', 'assets')
KEYFILE = r'C:\Users\elini\elevenlabs-api-key.txt'

# Estilo común: retro 16 bits, cortito, sin voces
S = ', retro 16-bit video game sound effect, clean, punchy, no voice, no music'
SFX = {
    # golpes básicos por clase
    'hit':        ('quick sword slash hitting a monster' + S, 0.5),
    'crit':       ('powerful critical sword strike with a sharp metallic ring and impact' + S, 0.7),
    'shoot':      ('bow shooting an arrow, quick twang and whoosh' + S, 0.5),
    'magic':      ('small magic bolt cast, sparkling zap' + S, 0.6),
    'holy':       ('soft holy light chime, angelic sparkle' + S, 0.7),
    'crossbow':   ('crossbow bolt fired, mechanical click and thunk' + S, 0.5),
    'pan':        ('cartoon frying pan bonk hitting a monster' + S, 0.5),
    'whip':       ('fishing rod line whip crack' + S, 0.5),
    'fire':       ('fireball whoosh launched' + S, 0.7),
    'ice':        ('ice shard spell, crystal crack and freeze' + S, 0.7),
    # habilidades y ultis
    'shield_bash': ('heavy shield charge bash with a metal clang' + S, 0.8),
    'aegis':      ('magical protective barrier forming, glowing hum' + S, 1.2),
    'arrow_rain': ('volley of many arrows raining down' + S, 1.4),
    'fireball':   ('big fireball explosion' + S, 1.2),
    'ice_orb':    ('huge ice orb shattering into shards' + S, 1.2),
    'blessing':   ('choir-like holy blessing power up chime' + S, 1.2),
    'wrath':      ('divine thunder smite from the sky' + S, 1.3),
    'frost_bolt': ('frost bolt cast, icy whoosh' + S, 0.8),
    'trap':       ('metal bear trap snapping shut' + S, 0.7),
    'frying_pan': ('mighty frying pan smash with a loud clang' + S, 0.8),
    'feast':      ('happy eating chomp and sizzling food heal' + S, 1.2),
    'hook':       ('fishing hook cast, reel spinning and splash' + S, 0.9),
    'net':        ('fishing net thrown and landing over enemies' + S, 1.0),
    'ulti':       ('epic anime ultimate attack charge up and release, powerful energy burst' + S, 1.6),
    # combate y mundo
    'hurt':       ('hero taking damage, short grunt-less thud' + S, 0.4),
    'die':        ('monster defeated poof' + S, 0.6),
    'boom':       ('explosion impact' + S, 0.8),
    'boss':       ('monstrous boss roar' + S, 1.6),
    'bosshit':    ('boss heavy ground slam shockwave' + S, 1.0),
    'heal':       ('healing sparkle chime' + S, 0.7),
    'dodge':      ('quick dodge whoosh' + S, 0.4),
    'shock':      ('electric zap crackle' + S, 0.5),
    'zap':        ('portal energy zap' + S, 0.6),
    'warp':       ('teleport portal whoosh' + S, 1.0),
    'pop':        ('small bubble pop' + S, 0.4),
    'coin':       ('single gold coin pickup ding' + S, 0.4),
    'loot':       ('treasure chest opening with sparkle' + S, 1.0),
    'legend':     ('rare legendary item found fanfare sparkle' + S, 1.5),
    'level':      ('level up jingle, ascending notes' + S.replace(', no music', ''), 1.2),
    'win':        ('short victory fanfare jingle' + S.replace(', no music', ''), 2.0),
    'wipe':       ('sad game over defeat jingle' + S.replace(', no music', ''), 1.6),
    'ach':        ('achievement unlocked chime' + S.replace(', no music', ''), 1.2),
    'click':      ('soft menu button click' + S, 0.3),
    'equip':      ('equipping armor, metal clink' + S, 0.5),
    'sell':       ('coins dropping into a pouch' + S, 0.6),
    'step':       ('light footstep on grass' + S, 0.3),
}

M = ('original 16-bit SNES style adventure RPG video game music, chiptune mixed with orchestral instruments, '
     'heroic fantasy, seamless loop, instrumental, no vocals')
MUSIC = {
    # tema principal (portada/demo): distinto del resto, más sinfónico que chiptune
    'title':  ('original legendary fantasy RPG main theme overture, full symphonic orchestra with bold brass fanfare, soaring strings, '
               'timpani and warm choir pads, a few retro 16-bit chime accents, majestic 3/4 waltz-like march, one unforgettable '
               'heroic leitmotif that builds and returns, sense of a grand journey beginning, seamless loop, instrumental, no vocals', 60000),
    'camp':   (M + ', calm cozy campfire night theme, soft harp and flute, crickets mood, gentle', 45000),
    'act0':   (M + ', bright cheerful overworld field theme, adventurous, green meadows and forests', 60000),
    'act4':   (M + ', breezy seaside town theme with accordion feel, sunset ocean promenade, warm and lively', 60000),
    'act1':   (M + ', dark mysterious dungeon theme, echoing, tense, slow bass and bells', 60000),
    'act2':   (M + ', intense volcanic fire land theme, driving drums, dangerous and fiery', 60000),
    'act5':   (M + ', synthwave cyber city data world theme, retro futuristic arpeggios, neon night', 60000),
    'act3':   (M + ', otherworldly cosmic void theme, eerie choir pads, epic final dungeon', 60000),
    'boss':   (M + ', fast intense boss battle theme, heavy drums, urgent and epic', 60000),
    # finales (14/12): fondo de las escenas narradas y tema del final del juego
    'end':    ('cinematic emotional orchestral underscore for a narrated story scene, soft piano and warm strings, slow and bittersweet but hopeful, '
               'gentle harp arpeggios, spacious, not too busy so a narrator can speak over it, seamless loop, instrumental, no vocals', 60000),
    'final':  ('epic emotional orchestral finale for a fantasy video game ending, begins quiet with solo piano and soft strings, slowly builds with warm French horns, '
               'a hopeful choir and triumphant brass, rising to a glorious heroic climax, then resolves peacefully and warmly, bittersweet farewell feeling, instrumental, no vocals', 75000),
}


def key():
    k = os.environ.get('ELEVENLABS_API_KEY')
    if not k:
        with open(KEYFILE, encoding='utf-8') as f:
            k = f.read().strip()
    return k


def post(url, body):
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method='POST',
                                 headers={'xi-api-key': key(), 'Content-Type': 'application/json', 'Accept': 'audio/mpeg'})
    with urllib.request.urlopen(req, timeout=300) as r:
        return r.read()


def normalize(path, lufs):
    if not shutil.which('ffmpeg'):
        return
    tmp = path + '.tmp.mp3'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', path, '-af', f'loudnorm=I={lufs}:TP=-1.5:LRA=11', '-b:a', '128k', tmp], check=True)
    os.replace(tmp, path)


def gen_sfx(ids):
    out = os.path.join(ROOT, 'sfx'); os.makedirs(out, exist_ok=True)
    for i in ids or [k for k in SFX if not os.path.exists(os.path.join(out, k + '.mp3'))]:
        text, dur = SFX[i]
        try:
            data = post('https://api.elevenlabs.io/v1/sound-generation', {'text': text, 'duration_seconds': max(0.5, dur), 'prompt_influence': 0.6})
        except urllib.error.HTTPError as e:
            print(i, 'ERROR', e.code, e.read()[:200]); continue
        p = os.path.join(out, i + '.mp3')
        open(p, 'wb').write(data); normalize(p, -18)
        print(i, len(data) // 1024, 'KB')


def gen_music(ids):
    out = os.path.join(ROOT, 'music'); os.makedirs(out, exist_ok=True)
    for i in ids or [k for k in MUSIC if not os.path.exists(os.path.join(out, k + '.mp3'))]:
        prompt, ms = MUSIC[i]
        try:
            data = post('https://api.elevenlabs.io/v1/music', {'prompt': prompt, 'music_length_ms': ms, 'force_instrumental': True})
        except urllib.error.HTTPError as e:
            print(i, 'ERROR', e.code, e.read()[:300]); continue
        p = os.path.join(out, i + '.mp3')
        open(p, 'wb').write(data); normalize(p, -20)
        print(i, len(data) // 1024, 'KB')


if __name__ == '__main__':
    kind, ids = sys.argv[1], sys.argv[2:]
    (gen_sfx if kind == 'sfx' else gen_music)(ids)
