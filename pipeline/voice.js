// Voz: Cartesia (calidad profesional) o Piper (gratis, local) como alternativa.
const fs = require('fs'), path = require('path');
const { spawn } = require('child_process');

const CARTESIA_VERSION = '2026-03-01';

async function cartesiaTTS(text, out, cfg) {
  const r = await fetch('https://api.cartesia.ai/tts/bytes', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${cfg.cartesiaKey}`, 'X-API-Key': cfg.cartesiaKey, 'Cartesia-Version': CARTESIA_VERSION, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model_id: cfg.cartesiaModel || 'sonic-3.5', transcript: text,
      voice: { mode: 'id', id: cfg.cartesiaVoiceId },
      output_format: { container: 'wav', encoding: 'pcm_s16le', sample_rate: 44100 },
      language: cfg.idioma || 'es',
      generation_config: { speed: Number(cfg.velocidadVoz || 1.05) }
    })
  });
  if (!r.ok) throw new Error(`Cartesia ${r.status}: ${(await r.text()).slice(0, 300)}`);
  fs.writeFileSync(out, Buffer.from(await r.arrayBuffer()));
  return text.length;
}

function piperTTS(text, out, cfg) {
  return new Promise((res, rej) => {
    const model = cfg.piperVoice || process.env.PIPER_VOICE || path.join(__dirname, '..', 'voces', 'es-carlfm-x-low.onnx');
    if (!fs.existsSync(model)) return rej(new Error('No hay voz de Piper instalada ni clave de Cartesia. Configura Cartesia en Ajustes.'));
    const p = spawn(process.env.PIPER_PYTHON || 'python3', ['-m', 'piper', '-m', model, '-f', out, '--length-scale', '0.92', '--sentence-silence', '0.25']);
    let err = ''; p.stderr.on('data', d => err += d);
    p.on('close', c => c === 0 ? res(0) : rej(new Error('Piper falló: ' + err.slice(-300))));
    p.stdin.end(text);
  });
}

/** Genera voz/<id>.wav para cada escena. Devuelve caracteres facturados por Cartesia. */
async function generateVoices(jobDir, guion, cfg, log) {
  const dir = path.join(jobDir, 'voz'); fs.mkdirSync(dir, { recursive: true });
  const useCartesia = !!(cfg.cartesiaKey && cfg.cartesiaVoiceId);
  log(useCartesia ? 'Voz con Cartesia' : 'Voz con Piper (local). Configura Cartesia para una voz más natural.');
  let chars = 0;
  for (const s of guion.escenas) {
    const out = path.join(dir, `${s.id}.wav`);
    if (useCartesia) {
      for (let k = 0; ; k++) { try { chars += await cartesiaTTS(s.texto, out, cfg); break; } catch (e) { if (k >= 2) throw e; log('Reintentando Cartesia: ' + e.message); await new Promise(r => setTimeout(r, 2000 * (k + 1))); } }
    } else await piperTTS(s.texto, out, cfg);
  }
  return { chars, proveedor: useCartesia ? 'cartesia' : 'piper' };
}

/** Lista voces de Cartesia (para el selector de Ajustes). */
async function listCartesiaVoices(key, idioma = 'es') {
  const r = await fetch('https://api.cartesia.ai/voices?limit=100&language=' + encodeURIComponent(idioma), { headers: { 'Authorization': `Bearer ${key}`, 'X-API-Key': key, 'Cartesia-Version': CARTESIA_VERSION } });
  if (!r.ok) throw new Error(`Cartesia ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json(); const arr = Array.isArray(j) ? j : (j.data || []);
  return arr.filter(v => !v.language || v.language === idioma).map(v => ({ id: v.id, nombre: v.name, descripcion: v.description || '', idioma: v.language }));
}

module.exports = { generateVoices, listCartesiaVoices };
