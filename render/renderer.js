// Renderiza las escenas 3D (Three.js) en Chrome sin interfaz y monta el vídeo con ffmpeg.
const { chromium } = require('playwright-core');
const { spawn } = require('child_process');
const http = require('http'), fs = require('fs'), path = require('path');

const THREE_DIR = path.join(path.dirname(require.resolve('three')), '..');
const CHROME = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => fs.existsSync(p));
const TYPES = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.wav': 'audio/wav' };

function serve(jobDir) {
  return new Promise(res => {
    const srv = http.createServer((q, r) => {
      const u = decodeURIComponent(q.url.split('?')[0]);
      let f, base;
      if (u === '/' || u === '/shell.html') { base = __dirname; f = path.join(base, 'shell.html'); }
      else if (u === '/kit.js') { base = __dirname; f = path.join(base, 'kit.js'); }
      else if (u.startsWith('/three/')) { base = THREE_DIR; f = path.join(base, u.slice(7)); }
      else if (u.startsWith('/job/')) { base = jobDir; f = path.join(base, u.slice(5)); }
      if (!f || !path.resolve(f).startsWith(path.resolve(base) + path.sep)) { r.writeHead(404); return r.end(); }
      fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(b); });
    }).listen(0, '127.0.0.1', () => res(srv));
  });
}

async function openPage(jobDir) {
  const srv = await serve(jobDir);
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/shell.html`);
  await page.waitForFunction('window.READY', null, { timeout: 90000 });
  await page.evaluate(() => document.fonts.ready);
  const se = await page.evaluate('window.SCENE_ERROR || null'); if (se) errors.push(se);
  const close = async () => { await browser.close().catch(() => {}); srv.close(); };
  return { page, errors, close };
}

/** Renderiza fotogramas sueltos para comprobar que la escena funciona. Devuelve {ok, errors, files}. */
async function preview(jobDir, times, outPrefix = 'preview') {
  const { page, errors, close } = await openPage(jobDir);
  const files = [];
  try {
    if (!errors.length) for (const t of times) {
      try { await page.evaluate(t => renderAt(t), t); } catch (e) { errors.push(`renderAt(${t.toFixed(2)}): ${e.message}`); break; }
      const f = path.join(jobDir, `${outPrefix}_${String(Math.round(t * 100)).padStart(5, '0')}.jpg`);
      await page.screenshot({ path: f, type: 'jpeg', quality: 70 }); files.push(f);
    }
  } finally { await close(); }
  return { ok: errors.length === 0, errors: [...new Set(errors)].slice(0, 8), files };
}

/** Render completo a MP4 1080x1920 con el audio mezclado. */
async function renderVideo(jobDir, { fps = 30, out = 'video.mp4', onProgress = () => {}, shouldStop = () => false } = {}) {
  const { page, errors, close } = await openPage(jobDir);
  if (errors.length) { await close(); throw new Error('La escena falla al cargar: ' + errors.join(' | ')); }
  const total = await page.evaluate('TOTAL'); const n = Math.ceil(total * fps);
  const ff = spawn('ffmpeg', ['-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-i', path.join(jobDir, 'audio_final.wav'),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', path.join(jobDir, out)],
    { stdio: ['pipe', 'ignore', 'pipe'] });
  let fferr = ''; ff.stderr.on('data', d => { fferr = (fferr + d).slice(-2000); });
  try {
    for (let i = 0; i < n; i++) {
      if (shouldStop()) throw new Error('Cancelado');
      await page.evaluate(t => renderAt(t), i / fps);
      const buf = await page.screenshot({ type: 'jpeg', quality: 90 });
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if (i % 15 === 0) onProgress(i / n);
    }
  } finally { ff.stdin.end(); await close(); }
  const code = await new Promise(r => ff.on('close', r));
  if (code !== 0) throw new Error('ffmpeg falló: ' + fferr);
  onProgress(1);
  return path.join(jobDir, out);
}

/** Une varias imágenes en una hoja de contactos (para la revisión visual de Claude). */
function contactSheet(files, out) {
  return new Promise((res, rej) => {
    const cols = Math.min(files.length, 5);
    const args = ['-y'];
    files.forEach(f => args.push('-i', f));
    const filt = files.map((_, i) => `[${i}:v]scale=270:480[v${i}]`).join(';') + ';' + files.map((_, i) => `[v${i}]`).join('') + `xstack=inputs=${files.length}:layout=` +
      files.map((_, i) => `${(i % cols) * 270}_${Math.floor(i / cols) * 480}`).join('|') + ':fill=black[out]';
    args.push('-filter_complex', files.length > 1 ? filt : '[0:v]scale=270:480[out]', '-map', '[out]', '-frames:v', '1', out);
    const p = spawn('ffmpeg', args, { stdio: 'ignore' }); p.on('close', c => c === 0 ? res(out) : rej(new Error('contact sheet failed')));
  });
}

module.exports = { preview, renderVideo, contactSheet };
