// Modo de prueba (FABRICA_MOCK=1): simula a Claude con el ejemplo del Códice Calixtino.
const fs = require('fs'), path = require('path');
const EJ = path.join(__dirname, '..', 'ejemplos', 'codice');
async function runClaude({ prompt, cwd, schema, log }) {
  await new Promise(r => setTimeout(r, 800));
  if (/UNA idea/.test(prompt)) return { structured: { idea: 'El robo del Códice Calixtino de la catedral de Santiago (2011)' }, cost: 0.02 };
  if (/guionista/.test(prompt)) return { structured: JSON.parse(fs.readFileSync(path.join(EJ, 'guion.json'), 'utf8')), cost: 0.35, sessionId: 'mock' };
  if (/artista técnico/.test(prompt)) { fs.copyFileSync(path.join(EJ, 'scene.js'), path.join(cwd, 'scene.js')); return { result: 'listo', cost: 0.6, sessionId: 'mock' }; }
  if (/falla al renderizar/.test(prompt)) { fs.copyFileSync(path.join(EJ, 'scene.js'), path.join(cwd, 'scene.js')); return { result: 'listo', cost: 0.1 }; }
  if (/Revisa visualmente/.test(prompt)) return { structured: { aprobado: true, problemas: [] }, cost: 0.08 };
  if (/pide estos cambios/.test(prompt)) return { result: 'escena', cost: 0.1 };
  return { result: 'OK', cost: 0 };
}
module.exports = { runClaude };
