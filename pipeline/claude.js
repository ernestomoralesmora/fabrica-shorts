// Llama a Claude Code en modo no interactivo (claude -p). Funciona con tu suscripción
// (token de `claude setup-token`) o con una API key de Anthropic.
const { spawn } = require('child_process');

function runClaude({ prompt, cwd, tools = [], schema = null, cfg = {}, model, resume, timeoutMs = 20 * 60 * 1000, log = () => {}, signal }) {
  if (process.env.FABRICA_MOCK) return require('./mock').runClaude({ prompt, cwd, schema, log });
  return new Promise((resolve, reject) => {
    const args = ['-p', prompt, '--output-format', 'json', '--permission-mode', 'dontAsk'];
    if (tools.length) args.push('--allowedTools', tools.join(','));
    if (schema) args.push('--json-schema', JSON.stringify(schema));
    if (model || cfg.modelo) args.push('--model', model || cfg.modelo);
    if (resume) args.push('--resume', resume);
    const env = { ...process.env };
    if (cfg.claudeToken) env.CLAUDE_CODE_OAUTH_TOKEN = cfg.claudeToken;
    if (cfg.anthropicKey) env.ANTHROPIC_API_KEY = cfg.anthropicKey;
    const p = spawn(process.env.CLAUDE_BIN || 'claude', args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d);
    const timer = setTimeout(() => { p.kill('SIGINT'); setTimeout(() => p.kill('SIGTERM'), 5000); }, timeoutMs);
    if (signal) signal.addEventListener('abort', () => p.kill('SIGINT'), { once: true });
    p.on('close', code => {
      clearTimeout(timer);
      let j = null; try { j = JSON.parse(out.trim().split('\n').filter(Boolean).pop()); } catch { }
      if (!j) return reject(new Error(`Claude no respondió JSON (código ${code}): ${(err || out).slice(-500)}`));
      if (j.is_error || code !== 0) return reject(new Error('Claude: ' + String(j.result || j.error || err).slice(0, 500)));
      if (schema && !j.structured_output) return reject(new Error('Claude no devolvió el JSON pedido: ' + String(j.result).slice(0, 300)));
      resolve({ result: j.result, structured: j.structured_output, cost: j.total_cost_usd || 0, sessionId: j.session_id });
    });
  });
}

/** Prueba de conexión: devuelve { ok, detalle } */
async function testClaude(cfg) {
  try { const r = await runClaude({ prompt: 'Responde solo con la palabra OK.', cwd: require('os').tmpdir(), cfg, timeoutMs: 120000 });
    return { ok: /ok/i.test(r.result), detalle: String(r.result).slice(0, 100) }; }
  catch (e) { return { ok: false, detalle: e.message }; }
}

module.exports = { runClaude, testClaude };
