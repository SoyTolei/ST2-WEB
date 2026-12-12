# Genera las voces de la historia de ST² Bejermancia con ElevenLabs (modelo v3, con etiquetas de actuación).
# Uso:  python scripts/bejermancia_voz.py            -> genera las que faltan
#       python scripts/bejermancia_voz.py l01 b_lich -> rehace solo esas
# La clave se lee de ~/elevenlabs-api-key.txt (fuera del repo) o de ELEVENLABS_API_KEY.
import json, os, sys, urllib.request

VOICE = 'nPczCjzI2devNBz1zQrb'   # Brian: narrador grave, de tráiler
MODEL = 'eleven_v3'
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'PortalClienchi.Web', 'wwwroot', 'TitleHero', 'assets', 'voice')

# id -> texto hablado. Las [etiquetas] marcan la actuación; los "…" son pausas.
# Va escrito como se dice (Ese Te Dos, nueve en punto, mayúsculas en minúscula para que no las deletree).
LINES = {
    'l01': '[dramatic] En el reino de Ese Te Dos… miles y miles de clientes trabajan cada día… con una magia antigua.',
    'l02': 'Con ella llevan sus cuentas, sus sueldos y sus stocks… [pause] Y cuando algo falla… llaman a la Mesa.',
    'l03': '[ominous] Hasta que un lunes… a las nueve en punto… alguien abrió la Grieta del Abismo.',
    'l04': '[intense] …y empezaron a salir los llamados que nadie… nunca… quiso atender.',
    'l05': '[serious] Los peores clientes. Con el mismo problema. [shouting] ¡Una y otra vez!',
    'l06': '[awe] En el Mar del Silver se despertó… el Leviatán de la Cola Infinita.',
    'l07': '[grave] Cada ola que levanta… es un cliente más esperando en la línea.',
    'b_treant': '[booming] ¡Ent Anciano! [serious] Ese ticket abierto hace tanto tiempo… que echó raíces.',
    'b_lich': '[booming] ¡Lich! [ominous] El guardián de los backups que nadie restauró… y de los scripts que nunca nadie probó.',
    'b_dragon': '[booming] ¡Dragón Rojo! [angry] Escribe todo en mayúsculas, con copia al gerente. [sighs] Y cada respuesta tuya… la vuelve a incendiar.',
    'l08': '[whispers] Y más allá de todo, en el Vacío Final… espera el peor de todos.',
    'b_titan': '[booming] ¡Titán del Caos! [dramatic] Nació de una actualización… instalada un viernes… a las seis de la tarde.',
    'l09': '[serious] El reino necesitaba a alguien que atendiera.',
    'l10': '[proud] Y atendió… la Mesa.',
    'h_knight': '[excited] ¡El Caballero! Primera línea de la Mesa. Atiende antes del segundo ring. Con él, ningún cliente queda en espera.',
    'h_ranger': '[excited] ¡El Arquero! Especialista en acceso remoto. Entra a la pe ce del cliente… y resuelve antes de que termine de explicar.',
    'h_sorcerer': '[excited] ¡La Hechicera! Maga de las bases de datos. Restaura bases que todos daban por perdidas. [whispers] No preguntes cómo.',
    'h_priest': '[excited] ¡La Sacerdotisa! [calm] La voz que calma. Con una sola llamada, el cliente más furioso… corta agradeciendo.',
    'h_hunter': '[excited] ¡El Cazador! Rastreador de errores. Sigue un error por mil líneas de log… hasta encontrar su guarida.',
    'h_chef': '[excited] ¡El Cocinero! El cocinero de la Mesa. Resuelve con lo que haya en la heladera. [laughs] Y la solución siempre sale caliente.',
    'h_fisher': '[excited] ¡El Pescador! Pescador de tickets. Del mar de pendientes saca justo el que importa. [chuckles] Y tiene un filet de merluza a mano.',
    'l11': '[epic] Siete héroes. [pause] Una Mesa.',
    'l12': '[determined] Ningún cliente se queda sin respuesta.',
    'l13': '[shouting] ¡Bejermancia!',
}


def key():
    k = os.environ.get('ELEVENLABS_API_KEY')
    if k:
        return k.strip()
    with open(os.path.join(os.path.expanduser('~'), 'elevenlabs-api-key.txt'), encoding='utf-8') as f:
        return f.read().strip()


def tts(text, k):
    body = json.dumps({'text': text, 'model_id': MODEL, 'language_code': 'es',
                       'voice_settings': {'stability': 0.5, 'similarity_boost': 0.8}}).encode()
    req = urllib.request.Request(f'https://api.elevenlabs.io/v1/text-to-speech/{VOICE}?output_format=mp3_44100_96',
                                 data=body, headers={'xi-api-key': k, 'Content-Type': 'application/json', 'Accept': 'audio/mpeg'})
    return urllib.request.urlopen(req, timeout=120).read()


def main():
    os.makedirs(OUT, exist_ok=True)
    only = sys.argv[1:]
    k = key()
    for i, text in LINES.items():
        path = os.path.join(OUT, f'{i}.mp3')
        if only and i not in only:
            continue
        if not only and os.path.exists(path):
            continue
        try:
            data = tts(text, k)
        except urllib.error.HTTPError as e:
            print(i, 'ERROR', e.code, e.read().decode()[:300])
            return
        with open(path, 'wb') as f:
            f.write(data)
        print(i, len(data) // 1024, 'KB')


if __name__ == '__main__':
    main()
