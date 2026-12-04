// Fábrica de Shorts — servidor web, cola de trabajos y API.
const express = require('express');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { runJob } = require('./pipeline');
const { runClaude, testClaude } = require('./pipeline/claude');
const P = require('./pipeline/prompts');
const { listCartesiaVoices } = require('./pipeline/voice');

const DATA = process.env.FABRICA_DATA || path.join(__dirname, 'data');
const JOBS = path.join(DATA, 'jobs'); fs.mkdirSync(JOBS, { recursive: true });
const CFG_FILE = path.join(DATA, 'config.json');
const PORT = +process.env.PORT || 3000;

// ---------------- Configuración ----------------
const DEFAULTS = { canal: 'Misterios Reales', nicho: 'historia y misterios reales poco conocidos', cta: 'misterios reales', locale: 'es-ES', idioma: 'es',
  modelo: '', paralelo: 2, fps: 30, rondasRevision: 1, reintentosEscena: 3, colorAcento: '#f5c542', velocidadVoz: 1.05,
  claudeToken: '', anthropicKey: '', cartesiaKey: '', cartesiaVoiceId: '', cartesiaModel: 'sonic-3.5', passwordHash: '', videosSemana: 0 };
const SECRETS = ['claudeToken', 'anthropicKey', 'cartesiaKey', 'passwordHash'];
let cfg = { ...DEFAULTS, ...(fs.existsSync(CFG_FILE) ? JSON.parse(fs.readFileSync(CFG_FILE, 'utf8')) : {}) };
const saveCfg = () => { fs.writeFileSync(CFG_FILE, JSON.stringify(cfg, null, 2)); fs.chmodSync(CFG_FILE, 0o600); };
const publicCfg = () => Object.fromEntries(Object.entries(cfg).map(([k, v]) => [k, SECRETS.includes(k) ? (v ? '••••' + String(v).slice(-4) : '') : v]));

// ---------------- Autenticación ----------------
const hash = (pw, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
const check = (pw, h) => { const [salt] = h.split(':'); return crypto.timingSafeEqual(Buffer.from(hash(pw, salt)), Buffer.from(h)); };
const sessions = new Set();
const cookie = req => (req.headers.cookie || '').split(';').map(c => c.trim().split('=')).find(([k]) => k === 'fab')?.[1];
const authed = req => sessions.has(cookie(req));

// ---------------- Trabajos ----------------
const jobs = new Map(); const running = new Map();
const jobFile = j => path.join(j.dir, 'job.json');
const save = j => fs.writeFileSync(jobFile(j), JSON.stringify(j, null, 1));
for (const id of fs.readdirSync(JOBS)) {
  try { const j = JSON.parse(fs.readFileSync(path.join(JOBS, id, 'job.json'), 'utf8')); j.dir = path.join(JOBS, id);
    if (j.estado === 'trabajando' || j.estado === 'esperando_aprobacion') { j.estado = 'error'; j.error = 'Interrumpido por un reinicio del servidor. Pulsa Reintentar.'; save(j); }
    jobs.set(j.id, j); } catch { }
}
function newJob({ tema, notas = '', revisarGuion = false, desde = null, feedback = '' }) {
  const id = Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
  const dir = path.join(JOBS, id); fs.mkdirSync(dir);
  const j = { id, dir, tema, notas, desde, feedback, estado: 'en_cola', etapa: 'cola', progreso: 0, creado: Date.now(), inicio: null, fin: null, log: [],
    tiempos: {}, coste: { claude_usd: 0, cartesia_chars: 0 }, opciones: { revisarGuion }, titulo: '' };
  if (desde) { const src = jobs.get(desde); for (const f of ['guion.json', 'scene.js', 'timings.json', 'audio_final.wav']) if (fs.existsSync(path.join(src.dir, f))) fs.copyFileSync(path.join(src.dir, f), path.join(dir, f));
    if (fs.existsSync(path.join(src.dir, 'voz'))) fs.cpSync(path.join(src.dir, 'voz'), path.join(dir, 'voz'), { recursive: true }); j.titulo = src.titulo; }
  jobs.set(id, j); save(j); schedule(); return j;
}
function schedule() {
  const active = [...jobs.values()].filter(j => j.estado === 'trabajando' || j.estado === 'esperando_aprobacion').length;
  const free = Math.max(0, (cfg.paralelo || 1) - active);
  [...jobs.values()].filter(j => j.estado === 'en_cola').sort((a, b) => a.creado - b.creado).slice(0, free).forEach(start);
}
function start(j) {
  j.estado = 'trabajando'; j.inicio = Date.now(); j.error = null; save(j);
  const ctl = { stop: false, approve: null };
  running.set(j.id, ctl);
  const log = m => { j.log.push({ t: Date.now(), m }); if (j.log.length > 300) j.log.shift(); save(j); console.log(`[${j.id}] ${m}`); };
  runJob(j, { cfg, save: () => save(j), log, stopped: () => ctl.stop, waitApproval: () => new Promise(r => { ctl.approve = r; }) })
    .then(() => { j.estado = 'terminado'; j.progreso = 100; j.etapa = 'terminado'; log('¡Vídeo terminado!'); })
    .catch(e => { j.estado = ctl.stop ? 'cancelado' : 'error'; j.error = e.message; log('Error: ' + e.message); })
    .finally(() => { j.fin = Date.now(); save(j); running.delete(j.id); schedule(); });
}
const summary = j => ({ id: j.id, tema: j.tema, titulo: j.titulo, estado: j.estado, etapa: j.etapa, progreso: j.progreso, creado: j.creado, inicio: j.inicio, fin: j.fin,
  coste: j.coste, error: j.error, duracion: j.duracion, desde: j.desde, ultimo: j.log[j.log.length - 1]?.m || '' });

// ---------------- Servidor ----------------
const app = express(); app.use(express.json({ limit: '1mb' }));
app.get('/api/sesion', (req, res) => res.json({ necesitaPassword: !cfg.passwordHash, autenticado: authed(req) }));
app.post('/api/setup', (req, res) => {
  if (cfg.passwordHash) return res.status(403).json({ error: 'Ya hay contraseña' });
  if (!req.body.password || req.body.password.length < 8) return res.status(400).json({ error: 'Mínimo 8 caracteres' });
  cfg.passwordHash = hash(req.body.password); saveCfg(); login(res); res.json({ ok: true });
});
const fails = new Map();
app.post('/api/login', (req, res) => {
  const ip = req.ip; const f = fails.get(ip) || { n: 0, t: 0 };
  if (f.n >= 5 && Date.now() - f.t < 10 * 60 * 1000) return res.status(429).json({ error: 'Demasiados intentos. Espera 10 minutos.' });
  if (!cfg.passwordHash || !check(String(req.body.password || ''), cfg.passwordHash)) { fails.set(ip, { n: f.n + 1, t: Date.now() }); return res.status(401).json({ error: 'Contraseña incorrecta' }); }
  fails.delete(ip); login(res); res.json({ ok: true });
});
function login(res) { const t = crypto.randomBytes(24).toString('hex'); sessions.add(t); res.setHeader('Set-Cookie', `fab=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000`); }
app.post('/api/logout', (req, res) => { sessions.delete(cookie(req)); res.json({ ok: true }); });
app.use(['/api', '/files'], (req, res, next) => authed(req) ? next() : res.status(401).json({ error: 'No autenticado' }));

app.get('/api/estado', (req, res) => {
  const all = [...jobs.values()].sort((a, b) => b.creado - a.creado);
  const semana = all.filter(j => j.estado === 'terminado' && j.fin > Date.now() - 7 * 864e5).length;
  const mes = all.filter(j => j.creado > Date.now() - 30 * 864e5);
  res.json({ jobs: all.map(summary), uso: { semana, capacidadSemana: cfg.videosSemana || null, gasto30: { claude_usd: +mes.reduce((a, j) => a + j.coste.claude_usd, 0).toFixed(2), cartesia_chars: mes.reduce((a, j) => a + j.coste.cartesia_chars, 0) } },
    configurado: { claude: !!(cfg.claudeToken || cfg.anthropicKey || process.env.CLAUDE_CODE_OAUTH_TOKEN), cartesia: !!(cfg.cartesiaKey && cfg.cartesiaVoiceId) } });
});
app.post('/api/jobs', (req, res) => {
  const temas = (Array.isArray(req.body.temas) ? req.body.temas : [req.body.tema]).map(t => String(t || '').trim()).filter(Boolean).slice(0, 30);
  if (!temas.length) return res.status(400).json({ error: 'Escribe un tema' });
  res.json(temas.map(tema => summary(newJob({ tema, notas: String(req.body.notas || ''), revisarGuion: !!req.body.revisarGuion }))));
});
app.post('/api/idea', async (req, res) => {
  try { const prev = [...jobs.values()].map(j => j.titulo || j.tema).slice(0, 40);
    const r = await runClaude({ prompt: P.idea(cfg, prev), cwd: require('os').tmpdir(), cfg, tools: ['WebSearch', 'WebFetch'], schema: P.IDEA_SCHEMA, timeoutMs: 5 * 60 * 1000 });
    res.json({ idea: r.structured.idea }); } catch (e) { res.status(500).json({ error: e.message }); }
});
const getJob = (req, res) => { const j = jobs.get(req.params.id); if (!j) res.status(404).json({ error: 'No existe' }); return j; };
app.get('/api/jobs/:id', (req, res) => { const j = getJob(req, res); if (!j) return;
  const rd = f => fs.existsSync(path.join(j.dir, f)) ? JSON.parse(fs.readFileSync(path.join(j.dir, f), 'utf8')) : null;
  res.json({ ...summary(j), log: j.log, tiempos: j.tiempos, opciones: j.opciones, notas: j.notas, feedback: j.feedback, guion: rd('guion.json'), escenaReserva: !!j.escenaReserva, vozProveedor: j.vozProveedor,
    archivos: ['video.mp4', 'portada.jpg', 'descripcion.txt', 'audio_final.wav'].filter(f => fs.existsSync(path.join(j.dir, f))) }); });
app.post('/api/jobs/:id/aprobar', (req, res) => { const j = getJob(req, res); if (!j) return; const c = running.get(j.id);
  if (!c || !c.approve) return res.status(400).json({ error: 'No está esperando aprobación' }); j.aprobado = true; c.approve(); res.json({ ok: true }); });
app.post('/api/jobs/:id/cancelar', (req, res) => { const j = getJob(req, res); if (!j) return; const c = running.get(j.id);
  if (c) { c.stop = true; if (c.approve) c.approve(); } else if (j.estado === 'en_cola') { j.estado = 'cancelado'; save(j); } res.json({ ok: true }); });
app.post('/api/jobs/:id/reintentar', (req, res) => { const j = getJob(req, res); if (!j) return; if (running.has(j.id)) return res.status(400).json({ error: 'Está en marcha' });
  Object.assign(j, { estado: 'en_cola', etapa: 'cola', progreso: 0, error: null, escenaReserva: false }); save(j); schedule(); res.json({ ok: true }); });
app.post('/api/jobs/:id/feedback', (req, res) => { const j = getJob(req, res); if (!j) return; const texto = String(req.body.texto || '').trim();
  if (!texto) return res.status(400).json({ error: 'Escribe los cambios' }); if (!fs.existsSync(path.join(j.dir, 'guion.json'))) return res.status(400).json({ error: 'Este vídeo aún no tiene guion' });
  res.json(summary(newJob({ tema: j.tema, desde: j.id, feedback: texto }))); });
app.delete('/api/jobs/:id', (req, res) => { const j = getJob(req, res); if (!j) return; if (running.has(j.id)) return res.status(400).json({ error: 'Cancélalo primero' });
  fs.rmSync(j.dir, { recursive: true, force: true }); jobs.delete(j.id); res.json({ ok: true }); });
app.get('/files/:id/:file', (req, res) => { const j = jobs.get(req.params.id); const f = path.basename(req.params.file);
  if (!j || !['video.mp4', 'portada.jpg', 'descripcion.txt', 'audio_final.wav', 'revision.jpg'].includes(f)) return res.sendStatus(404);
  const name = f === 'video.mp4' ? `${(j.titulo || 'video').replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 60).trim() || 'video'}.mp4` : f;
  if (req.query.dl) res.attachment(name); res.sendFile(path.join(j.dir, f)); });

app.get('/api/ajustes', (req, res) => res.json(publicCfg()));
app.post('/api/ajustes', (req, res) => {
  for (const [k, v] of Object.entries(req.body || {})) { if (!(k in DEFAULTS) || k === 'passwordHash') continue; if (SECRETS.includes(k) && (v === '' || String(v).startsWith('••••'))) continue;
    cfg[k] = typeof DEFAULTS[k] === 'number' ? Number(v) : String(v).trim(); }
  if (req.body.borrar) for (const k of [].concat(req.body.borrar)) if (SECRETS.includes(k) && k !== 'passwordHash') cfg[k] = '';
  if (req.body.nuevaPassword) { if (String(req.body.nuevaPassword).length < 8) return res.status(400).json({ error: 'Mínimo 8 caracteres' }); cfg.passwordHash = hash(String(req.body.nuevaPassword)); }
  saveCfg(); schedule(); res.json(publicCfg());
});
app.post('/api/ajustes/probar-claude', async (req, res) => res.json(await testClaude(cfg)));
app.get('/api/cartesia/voces', async (req, res) => { try { res.json(await listCartesiaVoices(cfg.cartesiaKey, cfg.idioma)); } catch (e) { res.status(500).json({ error: e.message }); } });

app.use(express.static(path.join(__dirname, 'public')));
app.listen(PORT, process.env.HOST || '127.0.0.1', () => console.log(`Fábrica de Shorts en http://${process.env.HOST || '127.0.0.1'}:${PORT}`));
