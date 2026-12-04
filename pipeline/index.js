// Pipeline completo de un vídeo: guion → voz → mezcla → escena 3D → revisión → render.
const fs = require('fs'), path = require('path');
const { spawn } = require('child_process');
const { runClaude } = require('./claude');
const P = require('./prompts');
const { generateVoices } = require('./voice');
const R = require('../render/renderer');

const ROOT = path.join(__dirname, '..');
const sh = (cmd, args, opts = {}) => new Promise((res, rej) => { const p = spawn(cmd, args, opts); let o = '', e = ''; p.stdout && p.stdout.on('data', d => o += d); p.stderr && p.stderr.on('data', d => e += d); p.on('close', c => c === 0 ? res(o) : rej(new Error(`${cmd} falló: ${e.slice(-400)}`))); });

// Peso de cada etapa en la barra de progreso
const ETAPAS = [['guion', 0, 22], ['voz', 22, 32], ['mezcla', 32, 35], ['escena', 35, 52], ['revision', 52, 60], ['render', 60, 99], ['final', 99, 100]];

/**
 * job: objeto de estado (se guarda en job.json). ctl: { cfg, save(), log(msg), stopped(), waitApproval() }
 */
async function runJob(job, ctl) {
  const dir = job.dir, cfg = ctl.cfg, log = ctl.log;
  const stage = async (name, fn) => {
    if (ctl.stopped()) throw new Error('Cancelado');
    const [, a, b] = ETAPAS.find(e => e[0] === name);
    job.etapa = name; job.progreso = a; ctl.save(); const t0 = Date.now();
    const r = await fn(k => { job.progreso = Math.round(a + (b - a) * k); ctl.save(); });
    job.tiempos[name] = Math.round((Date.now() - t0) / 1000); job.progreso = b; ctl.save(); return r;
  };
  const claude = async (o) => { const r = await runClaude({ cwd: dir, cfg, log, ...o }); job.coste.claude_usd = +(job.coste.claude_usd + (r.cost || 0)).toFixed(4); ctl.save(); return r; };
  fs.writeFileSync(path.join(dir, 'brand.json'), JSON.stringify({ canal: cfg.canal, accent: cfg.colorAcento || '#f5c542' }));

  // ---------- 1. Investigación + guion ----------
  const guionPath = path.join(dir, 'guion.json');
  let guion;
  if (job.desde && fs.existsSync(guionPath)) { guion = JSON.parse(fs.readFileSync(guionPath, 'utf8')); }
  else guion = await stage('guion', async () => {
    log('Investigando y escribiendo el guion…');
    const r = await claude({ prompt: P.guion(cfg, job.tema, job.notas), tools: ['WebSearch', 'WebFetch'], schema: P.GUION_SCHEMA });
    const g = r.structured; const seen = new Set();
    g.escenas.forEach((s, i) => { s.id = (s.id || `e${i}`).toLowerCase().replace(/[^a-z0-9_]/g, '_') || `e${i}`; if (seen.has(s.id)) s.id += '_' + i; seen.add(s.id); s.badge = (s.badge || '').slice(0, 16); });
    fs.writeFileSync(guionPath, JSON.stringify(g, null, 2));
    log(`Guion listo: "${g.titulo}" (${g.escenas.length} escenas, ${g.fuentes.length} fuentes)`);
    return g;
  });
  job.titulo = guion.titulo; ctl.save();

  // ---------- (feedback del usuario sobre un vídeo anterior) ----------
  let rehacerEscena = !job.desde;
  if (job.desde && job.feedback) {
    log('Aplicando tus cambios: ' + job.feedback);
    const r = await stage('guion', () => claude({ prompt: P.cambios(job.feedback), tools: ['Read', 'Edit', 'Write', 'WebSearch', 'WebFetch'] }));
    guion = JSON.parse(fs.readFileSync(guionPath, 'utf8')); job.titulo = guion.titulo;
    if (!/guion/i.test(r.result || '')) job.saltarVoz = true;
  }

  // ---------- 2. Voz ----------
  if (!job.saltarVoz) await stage('voz', async () => { const v = await generateVoices(dir, guion, cfg, log); job.coste.cartesia_chars += v.chars; job.vozProveedor = v.proveedor; });
  // ---------- 3. Mezcla ----------
  await stage('mezcla', async () => { const o = await sh('python3', [path.join(__dirname, 'mix.py'), dir, String(parseInt(job.id.slice(-6), 36) % 100000)]); log('Audio: ' + o.trim()); });
  const timings = JSON.parse(fs.readFileSync(path.join(dir, 'timings.json'), 'utf8')); job.duracion = timings.total;

  // ---------- Pausa opcional para revisar guion y voz ----------
  if (job.opciones.revisarGuion && !job.aprobado) {
    job.estado = 'esperando_aprobacion'; job.etapa = 'aprobacion'; ctl.save(); log('Esperando a que apruebes el guion y la voz…');
    await ctl.waitApproval(); job.estado = 'trabajando'; ctl.save();
  }

  // ---------- 4. Escena 3D ----------
  const refDir = path.join(dir, '_ref'); fs.mkdirSync(refDir, { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'render', 'kit.js'), path.join(refDir, 'kit.js'));
  fs.copyFileSync(path.join(ROOT, 'ejemplos', 'codice', 'scene.js'), path.join(refDir, 'ejemplo_scene.js'));
  const mids = timings.scenes.map(s => +((s.t0 + s.t1) / 2).toFixed(2));
  const probe = async (times) => R.preview(dir, times, 'check');
  await stage('escena', async (prog) => {
    let session;
    if (rehacerEscena || !fs.existsSync(path.join(dir, 'scene.js'))) {
      log('Claude está construyendo las escenas 3D…');
      const r = await claude({ prompt: P.escena(cfg), tools: ['Read', 'Write', 'Edit'] }); session = r.sessionId;
    }
    prog(.6);
    const times = timings.scenes.flatMap(s => [s.t0 + .05, (s.t0 + s.t1) / 2, s.t1 - .05]);
    for (let k = 0; ; k++) {
      const ok = fs.existsSync(path.join(dir, 'scene.js')) && await probe(times);
      if (ok && ok.ok) { log('Escena 3D validada'); break; }
      const errs = ok ? ok.errors : ['scene.js no existe'];
      if (k >= (cfg.reintentosEscena ?? 3)) {
        log('La escena sigue fallando; uso la escena de reserva. Errores: ' + errs.join(' | '));
        fs.copyFileSync(path.join(ROOT, 'render', 'generic_scene.js'), path.join(dir, 'scene.js')); job.escenaReserva = true; break;
      }
      log(`Corrigiendo la escena (intento ${k + 1}): ${errs[0]}`);
      const r = await claude({ prompt: P.corregir(errs), tools: ['Read', 'Write', 'Edit'], resume: session }); session = r.sessionId || session;
    }
    fs.readdirSync(dir).filter(f => f.startsWith('check_')).forEach(f => fs.unlinkSync(path.join(dir, f)));
  });

  // ---------- 5. Revisión visual ----------
  if ((cfg.rondasRevision ?? 1) > 0 && !job.escenaReserva) await stage('revision', async () => {
    for (let k = 0; k < (cfg.rondasRevision ?? 1); k++) {
      const pv = await R.preview(dir, mids, 'rev'); if (!pv.ok) break;
      await R.contactSheet(pv.files, path.join(dir, 'revision.jpg'));
      log('Claude revisa los fotogramas…');
      const r = await claude({ prompt: P.revision(job.desde ? job.feedback : ''), tools: ['Read', 'Edit'], schema: P.REVIEW_SCHEMA });
      pv.files.forEach(f => fs.unlinkSync(f));
      if (r.structured.aprobado) { log('Revisión: aprobado'); break; }
      log('Revisión: corregido → ' + r.structured.problemas.join('; '));
      const chk = await probe(mids);
      if (!chk.ok) { log('La corrección rompió la escena; vuelvo a pedir arreglo'); await claude({ prompt: P.corregir(chk.errors), tools: ['Read', 'Write', 'Edit'] }); }
    }
  });

  // ---------- 6. Render ----------
  await stage('render', async (prog) => {
    log('Renderizando el vídeo…');
    await R.renderVideo(dir, { fps: cfg.fps || 30, onProgress: prog, shouldStop: ctl.stopped });
  });
  await stage('final', async () => {
    const pv = await R.preview(dir, [mids[0]], 'portada'); if (pv.files[0]) fs.renameSync(pv.files[0], path.join(dir, 'portada.jpg'));
    const meta = `${guion.titulo}\n\n${guion.descripcion}\n\n${(guion.hashtags || []).join(' ')}\n\nFuentes:\n${guion.fuentes.map(f => `- ${f.titulo}: ${f.url}`).join('\n')}\n`;
    fs.writeFileSync(path.join(dir, 'descripcion.txt'), meta);
  });
}

module.exports = { runJob, ETAPAS };
