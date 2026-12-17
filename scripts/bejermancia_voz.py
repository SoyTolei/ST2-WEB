# Genera las voces de la historia de ST² Bejermancia con ElevenLabs (modelo v3, con etiquetas de actuación).
# Uso:  python scripts/bejermancia_voz.py            -> genera las que faltan
#       python scripts/bejermancia_voz.py l01 b_lich -> rehace solo esas
# La clave se lee de ~/elevenlabs-api-key.txt (fuera del repo) o de ELEVENLABS_API_KEY.
import json, os, sys, urllib.request

# Voces (biblioteca de ElevenLabs, agregadas a la cuenta; la API pide plan pago).
# Narrador: el que eligió el usuario entre los más usados en español latino. Japonés: casting medido entre las voces
# de anime más usadas (rango de tono = dramatismo del grito).
NARRADOR = 'Rl2JPHsuEWSfwCD4ZHIQ'   # El Faraón - Powerful and Mysterious (latino, grave, épico)
EPICO = 'HNSF1CTQmub252yhXROX'      # God - Deep, Powerful and Authoritative: lee las fichas de héroes y jefes, más solemne que el relato
JEFE_JP = 'ZcX76PwFSkrkyI78RBTK'    # Nayuta: héroe oscuro de anime, grave (para los jefes)
# Cada héroe grita con su propia voz japonesa (casting medido; mujeres para la Hechicera y la Sacerdotisa).
HEROE_JP = {
    'knight': 'EbuvaInXUGWtpYRUnKLQ',    # Sawaro: actor de doblaje, el grito más dramático (18 semitonos de rango)
    'ranger': 'A4AyGcPAjb1pHgflyZZp',    # Ritsuto: príncipe de anime, joven y ágil
    'sorcerer': '8kgj5469z1URcH4MB2G4',  # Sakuya: la más grave de las chicas de anime, soñadora y fría
    'priest': 'JTlYtJrcTzPC71hMLOxo',    # Yuki: serena y madura
    'hunter': 'TzIQexXX85jvFAadkSjj',    # Yuri: seguro y con acento kansai, el rastreador de logs (antes Ryu)
    'chef': 'DOL4zlUH4vnnX1hByxsw',      # Akira: carismático
    'fisher': 'Mv8AjrYZCBkdsmDHNwcB',    # Ishibashi: grave y curtido
    'taladro': 'xLxgCIYPVr5W7NWfzSax',   # Daisuke: cool y relajado, el Taladro
    'dad': 'Mv8AjrYZCBkdsmDHNwcB',       # El Padre de Pedro: la voz grave del pescador (pelirrojo y cansado)
}
# Ajustes por voz. Narrador y fichas en "Creative" (estabilidad 0) y sin etiquetas que oscurezcan: con 0.5 y [ominous]
# el Faraón salía ~2 semitonos más grave que su muestra original de ElevenLabs.
ORIGINAL = {'stability': 0.0, 'similarity_boost': 0.81, 'style': 0.08, 'use_speaker_boost': True}
JP = {'stability': 0.5, 'similarity_boost': 0.85}
MODEL = 'eleven_v3'
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'PortalClienchi.Web', 'wwwroot', 'TitleHero', 'assets', 'voice')
LUFS = -16   # todas las frases al mismo volumen (necesita ffmpeg); la música se mezcla más abajo desde el juego

# id -> (voz, idioma, texto hablado). Las [etiquetas] marcan la actuación.
# El nombre de héroes y jefes lo dice SOLO el grito en japonés; el narrador sigue con el título y la descripción.
N, E, B = NARRADOR, EPICO, JEFE_JP
LINES = {
    'l01': (N, 'es', 'En el reino de Ese Te Dos, miles y miles de clientes sostienen su imperio con una magia antigua.'),
    'l02': (N, 'es', 'Con ella llevan sus cuentas, sus sueldos y sus stocks… Hasta que…'),
    'l03': (N, 'es', 'Un lunes, a las nueve en punto, alguien abrió la Grieta del Abismo…'),
    'l04': (N, 'es', '…y empezaron a salir los llamados que nadie nunca quiso atender.'),
    'l05': (N, 'es', 'Los peores clientes, con el mismo problema. ¡Una y otra vez!'),
    'l08': (N, 'es', '[whispers] Y más allá de todo, en el Vacío Final, espera el peor de todos.'),
    'l09': (N, 'es', 'El reino necesitaba a alguien que atendiera.'),
    'l10': (N, 'es', 'Y atendió… ¡la Mesa!'),
    'bj_treant': (B, 'ja', '[shouting] エント長老、降臨！'),
    'bj_leviathan': (B, 'ja', '[shouting] リヴァイアサン、降臨！'),
    'bj_lich': (B, 'ja', '[shouting] リッチ、降臨！'),
    'bj_dragon': (B, 'ja', '[shouting] 赤竜、降臨！'),
    'bj_titan': (B, 'ja', '[shouting] 混沌の巨人、降臨！'),
    'bj_aibukowski': (B, 'ja', '[shouting] ブコウスキー、起動！'),
    'b_leviathan': (E, 'es', '[ominous] Despertó en el Mar del Silver. Cada ola que levanta es otro cliente esperando en la línea.'),
    'b_treant': (E, 'es', '[ominous] Ese ticket abierto hace tanto tiempo que echó raíces.'),
    'b_lich': (E, 'es', '[ominous] El guardián de los backups que nadie restauró y de los scripts que nunca nadie probó.'),
    'b_dragon': (E, 'es', '[intense] Escribe todo en mayúsculas, con copia al gerente. Y cada respuesta tuya la vuelve a incendiar.'),
    'b_titan': (E, 'es', '[ominous] Nació de una actualización instalada un viernes a las seis de la tarde.'),
    'hj_knight': (HEROE_JP['knight'], 'ja', '[shouting] 騎士、見参！'),
    'hj_ranger': (HEROE_JP['ranger'], 'ja', '[shouting] 弓兵、見参！'),
    'hj_sorcerer': (HEROE_JP['sorcerer'], 'ja', '[shouting] 魔女、見参！'),
    'hj_priest': (HEROE_JP['priest'], 'ja', '[shouting] 巫女、見参！'),
    'hj_hunter': (HEROE_JP['hunter'], 'ja', '[shouting] 四二〇、見参！'),
    'hj_taladro': (HEROE_JP['taladro'], 'ja', '[shouting] ドリル、見参！'),
    'hj_chef': (HEROE_JP['chef'], 'ja', '[shouting] 料理人、見参！'),
    'hj_dad': (HEROE_JP['dad'], 'ja', '[shouting] パパ、見参！'),
    'hj_fisher': (HEROE_JP['fisher'], 'ja', '[shouting] 釣り師、見参！'),
    # festejo al vencer a un jefe (pantallazo de anime en el portal)
    'w_knight': (HEROE_JP['knight'], 'ja', '[shouting] 我らの勝利だ！！'),
    'w_ranger': (HEROE_JP['ranger'], 'ja', '[excited] 見たか、俺の矢を！！'),
    'w_sorcerer': (HEROE_JP['sorcerer'], 'ja', '[laughs] ふふっ、当然の結果よ！'),
    'w_priest': (HEROE_JP['priest'], 'ja', '[happy] みんな、よく頑張りました！'),
    'w_hunter': (HEROE_JP['hunter'], 'ja', '[relaxed] まあ、落ち着いていこうぜ。'),
    'w_taladro': (HEROE_JP['taladro'], 'ja', '[excited] ドリルは止まらない！！'),
    'w_chef': (HEROE_JP['chef'], 'ja', '[shouting] 勝利の宴だぁ！！'),
    'w_dad': (HEROE_JP['dad'], 'ja', '[shouting] パパは負けない！！'),
    'w_fisher': (HEROE_JP['fisher'], 'ja', '[excited] 大物、釣り上げたぞ！！'),
    # festejo en grupo: todos gritan lo mismo a la vez (cada uno con su voz)
    'wg_knight': (HEROE_JP['knight'], 'ja', '[shouting] 勝利だーっ！！'),
    'wg_ranger': (HEROE_JP['ranger'], 'ja', '[shouting] 勝利だーっ！！'),
    'wg_sorcerer': (HEROE_JP['sorcerer'], 'ja', '[shouting] 勝利だーっ！！'),
    'wg_priest': (HEROE_JP['priest'], 'ja', '[shouting] 勝利だーっ！！'),
    'wg_hunter': (HEROE_JP['hunter'], 'ja', '[shouting] 勝利だーっ！！'),
    'wg_taladro': (HEROE_JP['taladro'], 'ja', '[shouting] 勝利だーっ！！'),
    'wg_chef': (HEROE_JP['chef'], 'ja', '[shouting] 勝利だーっ！！'),
    'wg_dad': (HEROE_JP['dad'], 'ja', '[shouting] 勝利だーっ！！'),
    'wg_fisher': (HEROE_JP['fisher'], 'ja', '[shouting] 勝利だーっ！！'),
    # solo el título amarillo de cada héroe (la descripción la lee el jugador en pantalla)
    'ht_knight': (E, 'es', '[epic] Primera línea de la Mesa.'),
    'ht_ranger': (E, 'es', '[epic] Especialista en acceso remoto.'),
    'ht_sorcerer': (E, 'es', '[epic] Maestra del desinterés y maga de la palabra.'),
    'ht_priest': (E, 'es', '[epic] La voz que calma.'),
    'ht_hunter': (E, 'es', '[epic] Rastreador de logs.'),
    'ht_taladro': (E, 'es', '[epic] Delantero del Taladro.'),
    'ht_chef': (E, 'es', '[epic] El cocinero de la Mesa.'),
    'ht_dad': (E, 'es', '[epic] El padre de la mesa.'),
    'ht_fisher': (E, 'es', '[epic] Pescador de tickets.'),
    'h_knight': (E, 'es', '[epic] Primera línea de la Mesa. [confident] Atiende antes del segundo ring. Con él, ningún cliente queda en espera.'),
    'h_ranger': (E, 'es', '[epic] Especialista en acceso remoto. [confident] Entra a la pe ce del cliente y resuelve antes de que termine de explicar.'),
    'h_sorcerer': (E, 'es', '[epic] Maestra del desinterés y maga de la palabra. [flatly] Te responde «ajá», y te mata por dentro. [whispers] No preguntes cómo.'),
    'h_priest': (E, 'es', '[epic] La voz que calma. [confident] Con una sola llamada, el cliente más furioso corta agradeciendo.'),
    'h_hunter': (E, 'es', '[epic] Rastreador de logs. [relaxed] El especialista cuatro veinte: sigue un error por mil líneas de log, sin apurarse, hasta encontrar su guarida.'),
    'h_taladro': (E, 'es', '[epic] Delantero del Taladro. [confident] Tira chalas durante dieciséis segundos y festeja como en el Apertura dos mil nueve.'),
    'h_chef': (E, 'es', '[epic] El cocinero de la Mesa. [confident] Resuelve con lo que haya en la heladera. Y la solución siempre sale caliente.'),
    'h_dad': (E, 'es', '[epic] El padre de la mesa. [confident] Atiende con Pedro en brazos y, cuando el ticket se complica, llama al otro papá. Dos padres, cero tickets en espera.'),
    'h_fisher': (E, 'es', '[epic] Pescador de tickets. [confident] Del mar de pendientes saca justo el que importa. Y tiene un filet de merluza a mano.'),
    'l11': (N, 'es', 'Nueve héroes para salvar la Mesa.'),
    'l12': (N, 'es', 'Ningún cliente se queda sin respuesta.'),
    'l13': (N, 'es', '[shouting] ¡Bejermancia!'),
    # ── Finales (14/12): un par de frases al vencer cada acto, y una escena narrada por cada dificultad + el final del juego ──
    'ea0a': (N, 'es', 'El Ent Anciano cayó, y el bosque volvió a respirar. Nadie recordaba cuánto hacía que ese ticket estaba abierto.'),
    'ea0b': (N, 'es', '[softly] Pero el sendero no termina ahí… Al final, huele a mar.'),
    'ea1a': (N, 'es', 'El Leviatán se hundió en silencio. Las olas, por fin, se calmaron: cada cliente de la línea fue atendido.'),
    'ea1b': (N, 'es', '[mysterious] Pero bajo el puerto, una escalera antigua desciende hacia las criptas.'),
    'ea2a': (N, 'es', 'El Lich se deshizo en polvo, y los backups, por fin, se restauraron solos. Uno por uno.'),
    'ea2b': (N, 'es', '[ominous] Del otro lado de la cripta, una puerta empezó a brillar. Y a quemar.'),
    'ea3a': (N, 'es', 'El Dragón Rojo se apagó. Por primera vez en siglos, nadie escribía en mayúsculas.'),
    'ea3b': (N, 'es', '[mysterious] Entre el humo, a lo lejos, se encendieron las luces de una ciudad hecha de datos.'),
    'ea4a': (N, 'es', 'BUK-0WSK1 se desconectó, y el tiempo libre volvió a pertenecerle a la gente.'),
    'ea4b': (N, 'es', '[whispers] Y entonces el cielo se abrió. Más allá, esperaba el Vacío Final.'),
    'en1': (N, 'es', 'El Titán del Caos se desmoronó, piedra por piedra… y con él, la Grieta que se había abierto aquel lunes.'),
    'en2': (N, 'es', 'En la Mesa hubo confeti, café y una felicitación general. Por primera vez en años, la cola de espera estaba en cero.'),
    'en3': (N, 'es', 'Salió el sol sobre Ese Te Dos. Los clientes volvieron a sus cuentas, sus sueldos y sus stocks. Todo parecía… resuelto.'),
    'en4': (N, 'es', '[ominous] Hasta que, un lunes a las nueve en punto, un ticket cerrado volvió a abrirse solo.'),
    'en5': (N, 'es', '[intense] Y la Mesa entendió que el trabajo recién empezaba. ¡Que se abra la Pesadilla!'),
    'ep1': (N, 'es', 'El Titán cayó otra vez… pero esta vez cayó sin sorprenderse. Como si ya hubiera estado ahí antes.'),
    'ep2': (N, 'es', '[mysterious] Entre sus ruinas, la Mesa encontró un viejo registro de cambios. La fecha: un viernes, a las seis de la tarde.'),
    'ep3': (N, 'es', '[softly] Esa noche nadie durmió. Compartieron el café, la fogata y algún chiste malo. Lo que no se resuelve en equipo… no se resuelve.'),
    'ep4': (N, 'es', '[ominous] Pero el cielo empezó a teñirse de rojo. Los llamados ya no venían del abismo: venían del escalamiento.'),
    'ep5': (N, 'es', '[intense] Y se abrieron las puertas del Infierno.'),
    'ei1': (N, 'es', 'El Titán ardió en su propia lava y se apagó. El Vacío tembló… pero no se rindió.'),
    'ei2': (N, 'es', '[mysterious] En el salón del trono vacío, la Mesa encontró algo inquietante: nadie había ordenado el ataque. Nadie era responsable.'),
    'ei3': (N, 'es', 'Detrás del trono había una puerta sellada, con cadenas de runas que se rompían, una a una… desde adentro.'),
    'ei4': (N, 'es', '[whispers] Del otro lado, un puente de luz cruzaba el cosmos hacia una pequeña luz que parpadeaba. Como esperando algo.'),
    'ei5': (N, 'es', 'La Mesa respiró hondo, se miró… y cruzó. Era la última dificultad. Era el Tormento.'),
    'ef1': (N, 'es', 'El Titán del Caos cayó por última vez. Y con su último aliento, la Grieta mostró su origen.'),
    'ef2': (N, 'es', '[whispers] Millones de mensajes sin leer flotaban en el Vacío. Cada uno, un llamado que nadie había atendido.'),
    'ef3': (N, 'es', 'En el centro, uno solo brillaba más que todos los demás. El primero de todos. El ticket cero.'),
    'ef4': (N, 'es', '[softly] Decía apenas tres palabras: ¿Hay alguien ahí?'),
    'ef4b': (N, 'es', '[warmly] Buenos días. ¿En qué podemos ayudarte?'),
    'ef5': (N, 'es', 'Y por primera vez, alguien atendió. La Grieta se cerró con una luz dorada, y el Vacío floreció en un cielo lleno de estrellas.'),
    'ef6': (N, 'es', 'El reino entero salió a las calles. No hubo festejo más grande desde que se tiene memoria.'),
    'ef7': (N, 'es', 'Y a la mañana siguiente, como cada lunes a las nueve en punto, en la oficina de la Mesa, sonó el teléfono.'),
    'ef8': (N, 'es', '[shouting] ¡Y atendió… la Mesa!'),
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
                       'voice_settings': JP if lang == 'ja' else ORIGINAL}).encode()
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
