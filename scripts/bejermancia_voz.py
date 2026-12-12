# Genera las voces de la historia de ST² Bejermancia con ElevenLabs (modelo v3, con etiquetas de actuación).
# Uso:  python scripts/bejermancia_voz.py            -> genera las que faltan
#       python scripts/bejermancia_voz.py l01 b_lich -> rehace solo esas
# La clave se lee de ~/elevenlabs-api-key.txt (fuera del repo) o de ELEVENLABS_API_KEY.
import json, os, sys, urllib.request

# Dos voces con acento argentino (biblioteca de ElevenLabs, agregadas a la cuenta):
NARRADOR = 'gBTPbHzRd0ZmV75Z5Zk4'   # Carlos Pro: narrador de documental, cálido y natural
ANUNCIA = 'KqSsYz0buWgkvSbaGn1n'    # Agustín: porteño potente y enérgico, para presentar héroes y jefes a lo anime
MODEL = 'eleven_v3'
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'PortalClienchi.Web', 'wwwroot', 'TitleHero', 'assets', 'voice')

# id -> (voz, texto hablado). Las [etiquetas] marcan la actuación; los "…" son pausas.
# Escrito como se dice (Ese Te Dos, nueve en punto) y en rioplatense.
N, A = NARRADOR, ANUNCIA
LINES = {
    'l01': (N, 'En el reino de Ese Te Dos, miles y miles de clientes trabajan todos los días con una magia antigua.'),
    'l02': (N, 'Con ella llevan sus cuentas, sus sueldos, sus stocks… y cuando algo falla, llaman a la Mesa.'),
    'l03': (N, '[mysterious] Hasta que un lunes, a las nueve en punto… alguien abrió la Grieta del Abismo.'),
    'l04': (N, '[tense] …y empezaron a salir los llamados que nadie, nunca, quiso atender.'),
    'l05': (N, '[serious] Los peores clientes. Con el mismo problema. [emphatic] Una y otra vez.'),
    'l06': (N, '[awe] En el Mar del Silver se despertó el Leviatán de la Cola Infinita.'),
    'l07': (N, '[grave] Cada ola que levanta es un cliente más esperando en la línea.'),
    'b_treant': (A, '[shouting] ¡Ent Anciano! [intense] Ese ticket abierto hace tanto tiempo… ¡que echó raíces!'),
    'b_lich': (A, '[shouting] ¡El Lich! [intense] Guardián de los backups que nadie restauró… ¡y de los scripts que nunca nadie probó!'),
    'b_dragon': (A, '[shouting] ¡El Dragón Rojo! [intense] Escribe todo en mayúsculas, con copia al gerente… ¡y cada respuesta tuya lo vuelve a incendiar!'),
    'l08': (N, '[whispers] Y más allá de todo, en el Vacío Final… espera el peor de todos.'),
    'b_titan': (A, '[shouting] ¡El Titán del Caos! [intense] Nació de una actualización instalada un viernes… ¡a las seis de la tarde!'),
    'l09': (N, 'El reino necesitaba a alguien que atendiera.'),
    'l10': (N, '[proud] Y atendió… la Mesa.'),
    'h_knight': (A, '[shouting] ¡El Caballero! [excited] ¡Primera línea de la Mesa! Atiende antes del segundo ring: con él, ningún cliente queda en espera.'),
    'h_ranger': (A, '[shouting] ¡El Arquero! [excited] ¡Especialista en acceso remoto! Se mete en la pe ce del cliente y lo resuelve antes de que termine de explicar.'),
    'h_sorcerer': (A, '[shouting] ¡La Hechicera! [excited] ¡Maga de las bases de datos! Restaura bases que todos daban por perdidas… [whispers] no preguntes cómo.'),
    'h_priest': (A, '[shouting] ¡La Sacerdotisa! [excited] ¡La voz que calma! Con una sola llamada, el cliente más furioso… corta agradeciendo.'),
    'h_hunter': (A, '[shouting] ¡El Cazador! [excited] ¡Rastreador de errores! Sigue un error por mil líneas de log hasta encontrar su guarida.'),
    'h_chef': (A, '[shouting] ¡El Cocinero! [excited] ¡El chef de la Mesa! Resuelve con lo que haya en la heladera… [laughs] y la solución siempre sale calentita.'),
    'h_fisher': (A, '[shouting] ¡El Pescador! [excited] ¡Pescador de tickets! Del mar de pendientes saca justo el que importa… [laughs] y siempre tiene un filet de merluza a mano.'),
    'l11': (N, 'Siete héroes. Una Mesa.'),
    'l12': (N, '[determined] Ningún cliente se queda sin respuesta.'),
    'l13': (A, '[shouting] ¡Bejermancia!'),
}


def key():
    k = os.environ.get('ELEVENLABS_API_KEY')
    if k:
        return k.strip()
    with open(os.path.join(os.path.expanduser('~'), 'elevenlabs-api-key.txt'), encoding='utf-8') as f:
        return f.read().strip()


def tts(voice, text, k):
    body = json.dumps({'text': text, 'model_id': MODEL, 'language_code': 'es',
                       'voice_settings': {'stability': 0.5, 'similarity_boost': 0.85}}).encode()
    req = urllib.request.Request(f'https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format=mp3_44100_96',
                                 data=body, headers={'xi-api-key': k, 'Content-Type': 'application/json', 'Accept': 'audio/mpeg'})
    return urllib.request.urlopen(req, timeout=120).read()


def main():
    os.makedirs(OUT, exist_ok=True)
    only = sys.argv[1:]
    k = key()
    for i, (voice, text) in LINES.items():
        path = os.path.join(OUT, f'{i}.mp3')
        if only and i not in only:
            continue
        if not only and os.path.exists(path):
            continue
        try:
            data = tts(voice, text, k)
        except urllib.error.HTTPError as e:
            print(i, 'ERROR', e.code, e.read().decode()[:300])
            return
        with open(path, 'wb') as f:
            f.write(data)
        print(i, len(data) // 1024, 'KB')


if __name__ == '__main__':
    main()
