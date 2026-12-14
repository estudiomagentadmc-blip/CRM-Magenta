// Smoke tests del CRM Magenta con Playwright (headless).
// Uso: node .claude/skills/crm-test/smoke.js [url]   (sin url levanta un server local en :8731)
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');
const argUrl = process.argv[2];
let server = null;
const results = [];
const ok = (name, pass, info = '') => { results.push({ name, pass }); console.log(`${pass ? 'OK  ' : 'FAIL'} ${name}${info ? ' — ' + info : ''}`); };

(async () => {
  let url = argUrl;
  if (!url) {
    server = spawn('python3', ['-m', 'http.server', '8731'], { cwd: ROOT, stdio: 'ignore' });
    await new Promise(r => setTimeout(r, 1200));
    url = 'http://localhost:8731/index.html';
  }
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  // Si la red del entorno bloquea el CDN, servir las mismas versiones desde npm (cache en ~/.cache/crm-test-libs)
  const LIBS = path.join(require('os').homedir(), '.cache/crm-test-libs');
  const fs = require('fs');
  if (!fs.existsSync(path.join(LIBS, 'node_modules/jspdf'))) {
    fs.mkdirSync(LIBS, { recursive: true });
    require('child_process').execSync('npm init -y >/dev/null && npm i --silent xlsx@0.18.5 chart.js@4.4.1 jspdf@2.5.1', { cwd: LIBS, stdio: 'ignore' });
  }
  const local = { 'xlsx.full.min.js': 'xlsx/dist/xlsx.full.min.js', 'chart.umd.min.js': 'chart.js/dist/chart.umd.js', 'jspdf.umd.min.js': 'jspdf/dist/jspdf.umd.min.js' };
  await page.route('https://cdnjs.cloudflare.com/**', route => {
    const f = local[route.request().url().split('/').pop()];
    if (!f) return route.continue();
    route.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(LIBS, 'node_modules', f)) });
  });
  await page.route('https://gc.zgo.at/**', route => route.fulfill({ contentType: 'application/javascript', body: '' }));
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|gsi|accounts\.google|goatcounter/i.test(m.text())) errors.push(m.text()); });
  page.on('dialog', d => d.accept());

  try {
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(800);

    // 1. Carga sin errores y con INIT al final (DB, FORMS, renderAll definidos)
    const base = await page.evaluate(() => typeof DB === 'object' && typeof FORMS === 'object' && typeof renderAll === 'function');
    ok('1. Carga sin errores de consola', base && errors.length === 0, errors.slice(0, 3).join(' | '));

    // 2. Datos de ejemplo
    await page.evaluate(() => { localStorage.clear(); cargarDatosEjemplo(); });
    const n = await page.evaluate(() => ({ c: DB.clientes.length, v: DB.ventas.length, l: DB.leads.length, cob: DB.cobranzas.length }));
    ok('2. cargarDatosEjemplo()', n.c > 0 && n.v > 0 && n.l > 0 && n.cob > 0, JSON.stringify(n));

    // 3. Los 7 modales abren y se cierran
    const tipos = ['cli', 'ven', 'lead', 'cob', 'pre', 'gas', 'prod'];
    const modales = await page.evaluate(ts => ts.map(t => { try { openModal(t); const o = document.querySelector('.overlay.open, #overlay.open') || overlay.classList.contains('open'); closeModal(); return !!o; } catch (e) { return t + ':' + e.message; } }), tipos);
    ok('3. Abren los 7 modales', modales.every(x => x === true), JSON.stringify(modales));

    // 4. Flujo estrella: venta con cliente nuevo + producto nuevo + descuento -> cobranza con fecha pactada
    const flujo = await page.evaluate(() => {
      const nCob = DB.cobranzas.length;
      openModal('ven');
      const sel = document.getElementById('f-cliente'); sel.value = '__nuevo__'; sel.dispatchEvent(new Event('change'));
      document.getElementById('f-cli-nuevo').value = 'Cliente Test Smoke';
      const ps = document.getElementById('f-producto'); ps.value = '__nuevo__'; ps.dispatchEvent(new Event('change'));
      document.getElementById('f-prod-nuevo').value = 'Producto Test Smoke';
      document.getElementById('f-cant').value = '2';
      document.getElementById('f-monto').value = '1000';
      document.getElementById('f-desc').value = '10';
      document.getElementById('f-estado').value = 'Realizada';
      document.getElementById('f-fcobro').value = '2099-01-15';
      const pag = document.getElementById('f-pagada'); if (pag) pag.checked = false;
      saveForm();
      const v = DB.ventas.find(x => x.cliente === 'Cliente Test Smoke');
      const c = DB.cobranzas.find(x => x.cliente === 'Cliente Test Smoke');
      return {
        venta: !!v && v.monto === 1800,
        cliente: DB.clientes.some(x => x.nombre === 'Cliente Test Smoke'),
        producto: DB.productos.some(x => x.nombre === 'Producto Test Smoke'),
        cobranza: !!c && c.vencimiento === '2099-01-15' && Number(c.total) === 1800 && DB.cobranzas.length === nCob + 1,
      };
    });
    ok('4. Venta completa → cobranza pactada', Object.values(flujo).every(Boolean), JSON.stringify(flujo));

    // 5. Numeración fija de comprobantes
    const nro = await page.evaluate(() => { const v = DB.ventas.find(x => x.cliente === 'Cliente Test Smoke'); const a = v.nro; renderAll(); return a && v.nro === a; });
    ok('5. Numeración fija', nro);

    // 6. Vencimientos automáticos
    const venc = await page.evaluate(() => { const c = { id: generarId(), cliente: 'Venc Test', concepto: 'x', total: 100, cobrado: 0, vencimiento: '2000-01-01', estado: 'Pendiente' }; DB.cobranzas.push(c); renderAll(); return c.estado; });
    ok('6. Cobranza vieja pasa a Vencida', /venc/i.test(venc), venc);

    // 7. Índices con búsqueda activa (editModal debe recibir indexOf sobre DB, no sobre la lista filtrada)
    const idx = await page.evaluate(() => { const html = document.body.innerHTML; return !/editModal\('\w+',\s*i\)/.test(html); });
    ok('7. Botones usan índice real (no del filtro)', idx);

    // 8. Sin errores durante todo el recorrido
    ok('8. Sin errores en el recorrido', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    ok('Excepción del test', false, e.message);
  }
  await browser.close();
  if (server) server.kill();
  const fails = results.filter(r => !r.pass).length;
  console.log(`\n${results.length - fails}/${results.length} OK`);
  process.exit(fails ? 1 : 0);
})();
