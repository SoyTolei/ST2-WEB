# Genera las voces de la historia de ST² Bejermancia con ElevenLabs (modelo v3, con etiquetas de actuación).
# Uso:  python scripts/bejermancia_voz.py            -> genera las que faltan
#       python scripts/bejermancia_voz.py l01 b_lich -> rehace solo esas
# La clave se lee de ~/elevenlabs-api-key.txt (fuera del repo) o de ELEVENLABS_API_KEY.
import json, os, sys, urllib.request

# Voces (biblioteca de ElevenLabs, agregadas a la cuenta; la API pide plan pago).
# Narrador: el que eligió el usuario entre los más usados en español latino. Japonés: casting medido entre las voces
# de anime más usadas (rango de tono = dramatismo del grito).
NARRADOR = 'Rl2JPHsuEWSfwCD4ZHIQ'   # El Faraón - Powerful and Mysterious (latino, grave, épico)
HEROE_JP = 'EbuvaInXUGWtpYRUnKLQ'   # Sawaro: actor de doblaje japonés, el grito más dramático (18 semitonos de rango)
JEFE_JP = 'ZcX76PwFSkrkyI78RBTK'    # Nayuta: héroe oscuro de anime, grave (para los jefes)
MODEL = 'eleven_v3'
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'PortalClienchi.Web', 'wwwroot', 'TitleHero', 'assets', 'voice')
LUFS = -16   # todas las frases al mismo volumen (necesita ffmpeg); la música se mezcla más abajo desde el juego

# id -> (voz, idioma, texto hablado). Las [etiquetas] marcan la actuación.
# El nombre de héroes y jefes lo dice SOLO el grito en japonés; el narrador sigue con el título y la descripción.
N, H, B = NARRADOR, HEROE_JP, JEFE_JP
LINES = {
    'l01': (N, 'es', '[mysterious] En el reino de Ese Te Dos, miles y miles de clientes trabajan cada día con una magia antigua.'),
    'l02': (N, 'es', '[dramatic] Con ella llevan sus cuentas, sus sueldos y sus stocks. Y cuando algo falla, llaman a la Mesa.'),
    'l03': (N, 'es', '[ominous] Hasta que un lunes, a las nueve en punto, alguien abrió la Grieta del Abismo…'),
    'l04': (N, 'es', '[intense] …y empezaron a salir los llamados que nadie nunca quiso atender.'),
    'l05': (N, 'es', '[dramatic] Los peores clientes, con el mismo problema. [intense] ¡Una y otra vez!'),
    'l06': (N, 'es', '[dramatic] En el Mar del Silver se despertó el Leviatán de la Cola Infinita.'),
    'l07': (N, 'es', '[ominous] Cada ola que levanta es un cliente más esperando en la línea.'),
    'l08': (N, 'es', '[whispers] Y más allá de todo, en el Vacío Final, [dramatic] espera el peor de todos.'),
    'l09': (N, 'es', '[dramatic] El reino necesitaba a alguien que atendiera.'),
    'l10': (N, 'es', '[epic] ¡Y atendió la Mesa!'),
    'bj_treant': (B, 'ja', '[shouting] エント長老、降臨！'),
    'bj_leviathan': (B, 'ja', '[shouting] リヴァイアサン、降臨！'),
    'bj_lich': (B, 'ja', '[shouting] リッチ、降臨！'),
    'bj_dragon': (B, 'ja', '[shouting] 赤竜、降臨！'),
    'bj_titan': (B, 'ja', '[shouting] 混沌の巨人、降臨！'),
    'b_treant': (N, 'es', '[ominous] Ese ticket abierto hace tanto tiempo que echó raíces.'),
    'b_lich': (N, 'es', '[ominous] El guardián de los backups que nadie restauró y de los scripts que nunca nadie probó.'),
    'b_dragon': (N, 'es', '[intense] Escribe todo en mayúsculas, con copia al gerente. Y cada respuesta tuya la vuelve a incendiar.'),
    'b_titan': (N, 'es', '[ominous] Nació de una actualización instalada un viernes a las seis de la tarde.'),
    'hj_knight': (H, 'ja', '[shouting] 騎士、見参！'),
    'hj_ranger': (H, 'ja', '[shouting] 弓兵、見参！'),
    'hj_sorcerer': (H, 'ja', '[shouting] 魔女、見参！'),
    'hj_priest': (H, 'ja', '[shouting] 巫女、見参！'),
    'hj_hunter': (H, 'ja', '[shouting] 狩人、見参！'),
    'hj_chef': (H, 'ja', '[shouting] 料理人、見参！'),
    'hj_fisher': (H, 'ja', '[shouting] 釣り師、見参！'),
    'h_knight': (N, 'es', '[epic] Primera línea de la Mesa. [confident] Atiende antes del segundo ring. Con él, ningún cliente queda en espera.'),
    'h_ranger': (N, 'es', '[epic] Especialista en acceso remoto. [confident] Entra a la pe ce del cliente y resuelve antes de que termine de explicar.'),
    'h_sorcerer': (N, 'es', '[epic] Maga de las bases de datos. [mysterious] Restaura bases que todos daban por perdidas. [whispers] No preguntes cómo.'),
    'h_priest': (N, 'es', '[epic] La voz que calma. [confident] Con una sola llamada, el cliente más furioso corta agradeciendo.'),
    'h_hunter': (N, 'es', '[epic] Rastreador de errores. [intense] Sigue un error por mil líneas de log hasta encontrar su guarida.'),
    'h_chef': (N, 'es', '[epic] El cocinero de la Mesa. [confident] Resuelve con lo que haya en la heladera. Y la solución siempre sale caliente.'),
    'h_fisher': (N, 'es', '[epic] Pescador de tickets. [confident] Del mar de pendientes saca justo el que importa. Y tiene un filet de merluza a mano.'),
    'l11': (N, 'es', '[epic] Siete héroes. Una Mesa.'),
    'l12': (N, 'es', '[determined] Ningún cliente se queda sin respuesta.'),
    'l13': (N, 'es', '[shouting] ¡Bejermancia!'),
}


def normalize(path):
    """Lleva la frase a LUFS (mismo volumen para todas). Sin ffmpeg queda como vino."""
    import shutil, subprocess
    if not shutil.which('ffmpeg'):
        return
    tmp = path + '.tmp.mp3'
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', path, '-af', f'loudnorm=I={LUFS}:TP=-1.5:LRA=11', '-ar', '44100', '-b:a', '96k', tmp], check=True)
    os.replace(tmp, path)


def key():
    k = os.environ.get('ELEVENLABS_API_KEY')
    if k:
        return k.strip()
    with open(os.path.join(os.path.expanduser('~'), 'elevenlabs-api-key.txt'), encoding='utf-8') as f:
        return f.read().strip()


def tts(voice, lang, text, k):
    body = json.dumps({'text': text, 'model_id': MODEL, 'language_code': lang,
                       'voice_settings': {'stability': 0.5, 'similarity_boost': 0.85}}).encode()
    req = urllib.request.Request(f'https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format=mp3_44100_96',
                                 data=body, headers={'xi-api-key': k, 'Content-Type': 'application/json', 'Accept': 'audio/mpeg'})
    return urllib.request.urlopen(req, timeout=120).read()


def main():
    os.makedirs(OUT, exist_ok=True)
    only = sys.argv[1:]
    k = key()
    for i, (voice, lang, text) in LINES.items():
        path = os.path.join(OUT, f'{i}.mp3')
        if only and i not in only:
            continue
        if not only and os.path.exists(path):
            continue
        try:
            data = tts(voice, lang, text, k)
        except urllib.error.HTTPError as e:
            print(i, 'ERROR', e.code, e.read().decode()[:300])
            return
        with open(path, 'wb') as f:
            f.write(data)
        normalize(path)
        print(i, len(data) // 1024, 'KB')


if __name__ == '__main__':
    main()
