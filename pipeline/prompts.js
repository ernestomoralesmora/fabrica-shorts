// Instrucciones que la fábrica le da a Claude en cada etapa.

const GUION_SCHEMA = {
  type: 'object', required: ['titulo', 'descripcion', 'hashtags', 'escenas', 'fuentes'],
  properties: {
    titulo: { type: 'string' }, descripcion: { type: 'string' }, hashtags: { type: 'array', items: { type: 'string' } },
    escenas: { type: 'array', minItems: 5, maxItems: 12, items: { type: 'object', required: ['id', 'texto', 'sub', 'badge', 'stamp', 'visual'],
      properties: { id: { type: 'string' }, texto: { type: 'string' }, sub: { type: 'string' }, badge: { type: 'string' }, stamp: { type: 'string' }, visual: { type: 'string' } } } },
    fuentes: { type: 'array', minItems: 2, items: { type: 'object', required: ['titulo', 'url'], properties: { titulo: { type: 'string' }, url: { type: 'string' } } } }
  }
};
const IDEA_SCHEMA = { type: 'object', required: ['idea'], properties: { idea: { type: 'string' } } };
const REVIEW_SCHEMA = { type: 'object', required: ['aprobado', 'problemas'], properties: { aprobado: { type: 'boolean' }, problemas: { type: 'array', items: { type: 'string' } } } };

const acento = cfg => ({ 'es-ES': 'español de España', 'es-MX': 'español de México', 'es-419': 'español latinoamericano neutro', 'en': 'inglés' }[cfg.locale] || 'español de España');

const idea = (cfg, previos) => `Eres el productor del canal de YouTube Shorts "${cfg.canal}" (temática: ${cfg.nicho}).
Busca en internet y propón UNA idea para un Short de unos 55 segundos: una historia REAL, sorprendente y verificable, con un giro final.
Debe ser distinta de estos vídeos ya hechos: ${previos.length ? previos.map(t => `"${t}"`).join(', ') : '(ninguno)'}.
Devuelve la idea en una frase concreta (qué pasó, dónde y cuándo).`;

const guion = (cfg, tema, notas = '') => `Eres guionista del canal de YouTube Shorts "${cfg.canal}" (temática: ${cfg.nicho}). Idioma: ${acento(cfg)}.
TEMA o REFERENCIA: ${tema}
${notas ? `\nINDICACIONES EXTRA DEL USUARIO: ${notas}\n` : ''}
1. INVESTIGA con WebSearch y WebFetch. Comprueba cada dato (fechas, cifras, nombres) en al menos dos fuentes fiables. Si un dato no se puede confirmar, no lo uses. No inventes nada.
2. ESCRIBE un guion de 45 a 58 segundos (130-160 palabras en total), en 7 a 10 escenas:
   - Escena 1: gancho brutal en la primera frase (la parte más sorprendente de la historia).
   - Desarrollo con tensión creciente y frases cortas; un giro o revelación hacia el final.
   - Última escena: cierre que resuelva la historia y termine con "Sígueme para más ${cfg.cta || 'historias reales'}."
   - Tono: narrador cercano, como si se lo contaras a un amigo. Nada de relleno ni opiniones.
   - Si el tema implica a personas reales, cuenta solo hechos documentados y sin difamar.
3. CAMPOS de cada escena:
   - id: identificador corto en minúsculas sin espacios (único).
   - texto: lo que lee la voz. Escribe los números y años EN LETRAS ("dos mil once") y evita siglas raras.
   - sub: subtítulo equivalente, más corto, con números en cifras ("2011").
   - badge: rótulo grande de 1-3 palabras en MAYÚSCULAS (máx. 14 caracteres) con el dato clave, o "" si no hace falta. Úsalo en la mitad de las escenas como mucho.
   - stamp: sello rojo dramático (p. ej. "ROBADO", "FALSO") o "". Como mucho 2 en todo el vídeo.
   - visual: describe en una frase la escena 3D (objetos, personajes, acción y movimiento de cámara). Usa elementos simbólicos sencillos de construir en 3D low-poly (personas, edificios, objetos, dinero, vehículos, mapas, documentos, rejas…). No pidas caras reales ni logos.
4. titulo: gancho de menos de 70 caracteres, sin clickbait falso. descripcion: 2 frases. hashtags: 4-6.
5. fuentes: las URLs que hayas usado de verdad.`;

const escena = (cfg) => `Eres un artista técnico de Three.js. Tienes que animar un YouTube Short vertical (1080x1920).
Lee estos archivos de la carpeta actual:
- guion.json: el guion (campo "visual" de cada escena = lo que hay que mostrar).
- timings.json: duración real de cada escena en segundos (t0, t1) y rótulos.
- _ref/kit.js: piezas 3D ya hechas (personas, edificios, libros, dinero, rejas, coches, habitaciones, etc.). ÚSALAS.
- _ref/ejemplo_scene.js: un ejemplo completo y bueno de escena para otro guion. Imita su estructura y calidad.

Escribe el archivo scene.js en la carpeta actual con este contrato EXACTO:
  export function setup(ctx)  // se llama una vez. ctx = { THREE, kit, scene, camera, renderer, lights:{hemi,key,rim,red,moon}, floor, T }
  export function update(ctx, t, s) // se llama en cada fotograma. s = { id, index, lt, d, p, scene }
     // id = id de la escena actual; lt = segundos dentro de la escena; d = duración; p = lt/d (0..1)
     // Puede devolver { badge, badgeOpacity, badgeColor, stamp, stampOpacity, stampAt } para controlar los rótulos (opcional).
Reglas:
- Módulo ES sin imports: usa ctx.THREE y ctx.kit. Nada de fetch, texturas externas, Math.random (usa kit.rand(semilla)) ni Date.
- Debe ser determinista: el fotograma depende solo de t. Las luces se reinician en cada fotograma antes de update().
- Cada escena tiene su propio "set": coloca los sets separados en el eje Z (z=0, -30, -60, -90…) y en update() pon visible solo lo que toca.
- La cámara SIEMPRE se mueve (travelling, órbita o acercamiento suave con kit.ease). El sujeto debe verse grande y centrado en la mitad superior (los subtítulos ocupan la franja de y≈1330-1550 px).
- Ilumina bien: que nada quede negro. Para exteriores grandes usa lights.moon y baja scene.fog.density.
- Haz cada escena visualmente distinta y fiel a su "visual".
Cuando termines, responde solo "listo".`;

const corregir = (errores) => `El archivo scene.js falla al renderizar en Chrome con estos errores:
${errores.map(e => '- ' + e).join('\n')}
Corrige scene.js (usa Read y Edit) respetando el contrato. Responde solo "listo".`;

const revision = (feedback = '') => `Revisa visualmente el Short. En revision.jpg tienes un fotograma de cada escena, en orden (las escenas están en guion.json).
Comprueba: ¿se entiende lo que muestra cada escena y encaja con su "visual"? ¿Hay escenas negras, vacías, con el sujeto cortado o tapado por los subtítulos, o fotogramas repetidos?
${feedback ? `Además, el usuario pidió estos cambios: ${feedback}\n` : ''}Si hay problemas, CORRIGE scene.js con Edit y luego responde con aprobado=false y la lista de problemas que corregiste. Si todo está bien, aprobado=true y problemas vacío.`;

const cambios = (feedback) => `El usuario ha visto el vídeo y pide estos cambios: "${feedback}".
Archivos: guion.json (guion) y scene.js (animación 3D). Decide qué cambiar:
- Si el cambio afecta al texto, datos, título o rótulos, edita guion.json (manteniendo su formato) y verifica en internet cualquier dato nuevo.
- Si afecta a lo visual, edita scene.js.
- Si cambias los ids o el número de escenas de guion.json, actualiza también scene.js para que use los ids nuevos.
Responde solo con "guion" si cambiaste guion.json (aunque también cambiaras scene.js) o con "escena" si solo cambiaste scene.js.`;

module.exports = { GUION_SCHEMA, IDEA_SCHEMA, REVIEW_SCHEMA, idea, guion, escena, corregir, revision, cambios };
