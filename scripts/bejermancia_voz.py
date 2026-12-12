# Genera las voces de la historia de ST² Bejermancia con ElevenLabs (modelo v3, con etiquetas de actuación).
# Uso:  python scripts/bejermancia_voz.py            -> genera las que faltan
#       python scripts/bejermancia_voz.py l01 b_lich -> rehace solo esas
# La clave se lee de ~/elevenlabs-api-key.txt (fuera del repo) o de ELEVENLABS_API_KEY.
import json, os, sys, urllib.request

# Voces (biblioteca de ElevenLabs, agregadas a la cuenta; la API pide plan pago):
NARRADOR = 'N6aRe3hk1YqaHDtQpTAH'   # Juanma: argentino, grave y cinematográfico, pausado (la historia y los héroes)
TRAILER = 'k8cFOyAg7B9qwBlDDNTC'    # Miguel: la voz de tráiler más usada en español (los jefes)
SAMURAI = 'D3L9PtKnIVJXdgK444Ey'    # Ryu: samurái japonés, grave y dramático (el grito en japonés de cada héroe)
MODEL = 'eleven_v3'
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'PortalClienchi.Web', 'wwwroot', 'TitleHero', 'assets', 'voice')

# id -> (voz, idioma, texto hablado). Las [etiquetas] marcan la actuación; los "…" son pausas.
# Tono: épico y solemne de punta a punta. Lo gracioso está en el texto; la voz lo cuenta muy en serio.
# Lo hablado coincide con lo que se lee en pantalla (salvo Ese Te Dos / nueve en punto / pe ce).
N, T, J = NARRADOR, TRAILER, SAMURAI
LINES = {
    'l01': (N, 'es', '[mysterious] [slowly] En el reino de Ese Te Dos… miles y miles de clientes trabajan cada día… con una magia antigua.'),
    'l02': (N, 'es', '[solemn] Con ella llevan sus cuentas, sus sueldos y sus stocks… Y cuando algo falla… llaman a la Mesa.'),
    'l03': (N, 'es', '[ominous] Hasta que un lunes… a las nueve en punto… alguien abrió la Grieta del Abismo.'),
    'l04': (N, 'es', '[dark] …y empezaron a salir los llamados… que nadie nunca quiso atender.'),
    'l05': (N, 'es', '[grave] Los peores clientes… con el mismo problema. [intense] Una y otra vez.'),
    'l06': (N, 'es', '[awe] En el Mar del Silver… se despertó el Leviatán de la Cola Infinita.'),
    'l07': (N, 'es', '[ominous] Cada ola que levanta… es un cliente más esperando en la línea.'),
    'b_treant': (T, 'es', '[epic] Ent Anciano. [deep] Ese ticket abierto hace tanto tiempo… que echó raíces.'),
    'b_lich': (T, 'es', '[epic] El Lich. [deep] El guardián de los backups que nadie restauró… y de los scripts que nunca nadie probó.'),
    'b_dragon': (T, 'es', '[epic] El Dragón Rojo. [deep] Escribe todo en mayúsculas, con copia al gerente… y cada respuesta tuya… la vuelve a incendiar.'),
    'l08': (N, 'es', '[whispers] Y más allá de todo… en el Vacío Final… espera el peor de todos.'),
    'b_titan': (T, 'es', '[epic] El Titán del Caos. [deep] Nació de una actualización instalada un viernes… a las seis de la tarde.'),
    'l09': (N, 'es', '[solemn] El reino necesitaba a alguien que atendiera.'),
    'l10': (N, 'es', '[epic] Y atendió… la Mesa.'),
    # héroes: primero el grito en japonés (se presenta, a lo anime) y después el narrador lo cuenta en castellano
    'hj_knight': (J, 'ja', '[shouting] 騎士、見参！'),
    'hj_ranger': (J, 'ja', '[shouting] 弓兵、見参！'),
    'hj_sorcerer': (J, 'ja', '[shouting] 魔女、見参！'),
    'hj_priest': (J, 'ja', '[shouting] 巫女、見参！'),
    'hj_hunter': (J, 'ja', '[shouting] 狩人、見参！'),
    'hj_chef': (J, 'ja', '[shouting] 料理人、見参！'),
    'hj_fisher': (J, 'ja', '[shouting] 釣り師、見参！'),
    'h_knight': (N, 'es', '[epic] El Caballero. Primera línea de la Mesa. [solemn] Atiende antes del segundo ring. Con él, ningún cliente queda en espera.'),
    'h_ranger': (N, 'es', '[epic] El Arquero. Especialista en acceso remoto. [solemn] Entra a la pe ce del cliente… y resuelve antes de que termine de explicar.'),
    'h_sorcerer': (N, 'es', '[epic] La Hechicera. Maga de las bases de datos. [solemn] Restaura bases que todos daban por perdidas. [whispers] No preguntes cómo.'),
    'h_priest': (N, 'es', '[epic] La Sacerdotisa. La voz que calma. [solemn] Con una sola llamada, el cliente más furioso… corta agradeciendo.'),
    'h_hunter': (N, 'es', '[epic] El Cazador. Rastreador de errores. [solemn] Sigue un error por mil líneas de log… hasta encontrar su guarida.'),
    'h_chef': (N, 'es', '[epic] El Cocinero. El cocinero de la Mesa. [solemn] Resuelve con lo que haya en la heladera. Y la solución siempre sale caliente.'),
    'h_fisher': (N, 'es', '[epic] El Pescador. Pescador de tickets. [solemn] Del mar de pendientes saca justo el que importa. Y tiene un filet de merluza a mano.'),
    'l11': (N, 'es', '[epic] Siete héroes. Una Mesa.'),
    'l12': (N, 'es', '[determined] Ningún cliente se queda sin respuesta.'),
    'l13': (T, 'es', '[epic] [shouting] Bejermancia.'),
}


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
        print(i, len(data) // 1024, 'KB')


if __name__ == '__main__':
    main()
