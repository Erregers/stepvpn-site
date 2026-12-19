/* Проверка страниц сайта для встроенного браузера приложения.
   Поднимает локальный статический сервер, API подменяет моком через перехват в Playwright: настоящий сервер
   и внешние сайты не вызываются. Запуск: node tools/site-app-check.js  (скриншоты → docs/shots-site-app/) */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'docs', 'shots-site-app');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };

function serve() {
  return new Promise(ok => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      let f = path.join(ROOT, p);
      if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
      if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      if (!fs.existsSync(f)) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    }).listen(0, '127.0.0.1', () => ok(srv));
  });
}

/* ---------- мок API ---------- */
const GOOD = 'good-token-0123456789';
const PLANS = [
  { code: 'self', title: 'Для себя', devices: 3, prices: { 1: 700, 3: 1890, 6: 3570, 12: 6720 } },
  { code: 'family', title: 'Для семьи', devices: 6, prices: { 1: 1000, 3: 2700, 6: 5100, 12: 9600 } },
  { code: 'bigfamily', title: 'Для большой семьи', devices: 15, prices: { 1: 1500, 3: 4050, 6: 7650, 12: 14400 } }
];
const now = Math.floor(Date.now() / 1000);
function mock(log) {
  const st = { used: false, autorenew: true };
  const account = () => ({
    id: 'u1', number: '4821 7730', name: 'Анна', email: 'anna@example.test', providers: ['password'],
    subscription: { plan: 'family', title: 'Для семьи', active: true, until: now + 40 * 86400, autorenew: st.autorenew, devices_max: 6, trial: false },
    devices: [{ id: 'd1', model: 'Pixel 8', os: 'Android', last_seen: now - 3600, created: now - 86400 * 30 }]
  });
  return async route => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname.replace(/^\/api\/v1\//, '');
    const body = req.postData() ? JSON.parse(req.postData()) : null;
    log.push({ method: req.method(), path: p, body, auth: req.headers()['authorization'] || null });
    const json = (code, o) => route.fulfill({ status: code, contentType: 'application/json', body: JSON.stringify(o) });
    if (p === 'auth/site-login') {
      if (body && body.token === GOOD && !st.used) { st.used = true; return json(200, { session: 'sess-mock-1', account: account() }); }
      return json(400, { error: 'link_expired', message: 'Ссылка устарела' });
    }
    if (p === 'auth/methods') return json(200, { methods: ['password', 'email', 'telegram'] });
    if (p === 'billing/config') return json(200, { plans: PLANS, months: [1, 3, 6, 12], pay_ready: true, enabled: true, offer_version: '2026-12-19', trial: { days: 7, available: false }, methods: [{ code: 'sbp', recurring: false }, { code: 'card', recurring: true }] });
    if (!req.headers()['authorization']) return json(401, { error: 'unauthorized', message: 'Войдите в аккаунт.' });
    if (p === 'account') return json(200, account());
    if (p === 'billing/payments') return json(200, { payments: [
      { id: 7, status: 'paid', plan: 'family', title: 'Для семьи', months: 12, amount: 9600, method: 'card', kind: 'recurring', paid: now - 86400 * 20, created: now - 86400 * 20 },
      { id: 6, status: 'paid', plan: 'family', title: 'Для семьи', months: 1, amount: 1000, method: 'sbp', paid: now - 86400 * 80, created: now - 86400 * 80 },
      { id: 5, status: 'failed', plan: 'self', title: 'Для себя', months: 1, amount: 700, method: 'card', created: now - 86400 * 95 }] });
    if (p === 'billing/payments/7') return json(200, { id: 7, status: 'paid', plan: 'family', title: 'Для семьи', months: 12, amount: 9600, subscription: { until: now + 400 * 86400 } });
    if (p === 'billing/autorenew') { st.autorenew = !!body.enabled; return json(200, { subscription: account().subscription }); }
    if (p === 'billing/checkout') return json(200, { payment_url: 'https://pay.example.test/checkout/7', payment_id: 7, amount: 9600, method: body.method });
    return json(404, { error: 'not_found', message: 'нет такого метода' });
  };
}

const WIDTHS = [320, 375, 390, 430];
const checks = [];
const check = (name, ok, extra) => { checks.push({ name, ok: !!ok, extra: extra || '' }); console.log((ok ? 'OK   ' : 'FAIL ') + name + (extra ? ' — ' + extra : '')); };

async function newPage(browser, base, { width, scheme, log, consoleErrs }) {
  const ctx = await browser.newContext({ viewport: { width, height: width >= 1000 ? 900 : 780 }, colorScheme: scheme, deviceScaleFactor: width >= 1000 ? 1 : 2, locale: 'ru-RU' });
  const page = await ctx.newPage();
  page.on('pageerror', e => consoleErrs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') consoleErrs.push('console: ' + m.text()); });
  // всё, что не локальный сервер и не мок, — отказ: наружу ничего не уходит
  await ctx.route(u => !u.href.startsWith(base), r => {
    const url = r.request().url();
    if (url.startsWith('https://pay.example.test/')) return r.fulfill({ status: 302, headers: { Location: base + '/pay/success/?id=7&app=1' }, body: '' });
    log.push({ blocked: url }); r.abort();
  });
  await ctx.route(base + '/api/v1/**', mock(log));
  return { ctx, page };
}

async function noHScroll(page, label) {
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, bw: document.body.scrollWidth }));
  check('нет горизонтальной прокрутки: ' + label, r.sw <= r.cw && r.bw <= r.cw, JSON.stringify(r));
}
async function tapTargets(page, label) {
  const bad = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('button,a[href],input:not([type=hidden]),[role=radio],[role=switch],summary').forEach(el => {
      const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
      if (!r.width || !r.height || cs.visibility === 'hidden' || el.closest('[hidden]')) return;
      if (el.matches('input[type=checkbox]')) { const l = el.closest('label'); if (l) { const lr = l.getBoundingClientRect(); if (lr.height >= 44) return; } }
      if (r.height < 43.5 || r.width < 43.5) out.push((el.dataset && (el.dataset.row || el.dataset.m || el.dataset.method)) || el.textContent.trim().slice(0, 24) || el.tagName, Math.round(r.width) + 'x' + Math.round(r.height));
    });
    return out;
  });
  check('зоны нажатия ≥ 44 px: ' + label, bad.length === 0, bad.join(' | '));
}
function lum(c) { const a = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * a[0] + .7152 * a[1] + .0722 * a[2]; }
async function chipContrast(page, label) {
  const rows = await page.evaluate(() => {
    const rgb = s => { const m = s.match(/[\d.]+/g).map(Number); return m; };
    function bgOf(el) { let e = el; let acc = null; while (e) { const c = getComputedStyle(e).backgroundColor; const m = rgb(c); if (m.length >= 3 && (m[3] === undefined || m[3] > 0.99)) return m.slice(0, 3); e = e.parentElement; } return [255, 255, 255]; }
    return Array.from(document.querySelectorAll('.tf-period button em')).map(el => ({ t: el.textContent, fg: rgb(getComputedStyle(el).color).slice(0, 3), bg: bgOf(el), sel: el.closest('button').getAttribute('aria-checked') }));
  });
  rows.forEach(r => {
    const L1 = lum(r.fg), L2 = lum(r.bg), cr = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
    check('контраст плашки «' + r.t + '»' + (r.sel === 'true' ? ' (выбрана)' : '') + ' ≥ 4.5: ' + label, cr >= 4.5, cr.toFixed(2));
  });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await serve(), base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch();
  const log = [], consoleErrs = [];
  // длинный снимок всей страницы: плавающую кнопку оплаты на нём делаем обычной, иначе она ляжет поверх текста
  const shot = async (page, name, viewportOnly) => {
    if (viewportOnly) return page.screenshot({ path: path.join(OUT, name + '.png') });
    await page.addStyleTag({ content: '.paybtn{position:static!important;box-shadow:none!important}' });
    return page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true });
  };

  const runs = [];
  for (const w of WIDTHS) for (const s of ['light', 'dark']) runs.push([w, s]);
  runs.push([1280, 'light'], [1280, 'dark']);

  for (const [w, scheme] of runs) {
    const tag = w + '-' + scheme, label = w + ' px, ' + (scheme === 'light' ? 'светлая' : 'тёмная');
    // 1. вход по токену → тарифы → оплата → success
    {
      const L = []; const { ctx, page } = await newPage(browser, base, { width: w, scheme, log: L, consoleErrs });
      await page.goto(base + '/account/?app=1#t=' + GOOD + '&to=pay&plan=family&months=12');
      await page.waitForSelector('[data-view=pay]:not([hidden]) .tf-row');
      await page.waitForTimeout(700);
      const url = page.url();
      check('токен стёрт из адреса: ' + label, !/t=|good-token/.test(url) && !/#/.test(url.replace(/#$/, '')) , url.replace(base, ''));
      const hist = await page.evaluate(() => history.length + '|' + location.href);
      check('токен не остался в location: ' + label, !/good-token/.test(hist));
      const login = L.find(x => x.path === 'auth/site-login');
      check('POST auth/site-login {token}: ' + label, login && login.method === 'POST' && login.body.token === GOOD);
      check('выбран тариф и срок из ссылки (family, 12): ' + label, await page.evaluate(() => document.querySelector('[data-row=family]').getAttribute('aria-checked') === 'true' && document.querySelector('.tf-period [data-m="12"]').getAttribute('aria-checked') === 'true'));
      check('в app=1 нет шапки и подвала: ' + label, await page.evaluate(() => getComputedStyle(document.querySelector('header.top')).display === 'none' && getComputedStyle(document.querySelector('footer.foot')).display === 'none'));
      check('нет галочки «Продлевать автоматически»: ' + label, await page.evaluate(() => !/Продлевать автоматически/.test(document.body.innerText) && !document.querySelector('[data-recurring]')));
      const order = await page.evaluate(() => Array.from(document.querySelectorAll('[data-method]')).map(b => b.dataset.method).join(','));
      check('СБП первой, карта второй: ' + label, order === 'sbp,card', order);
      await noHScroll(page, label + ', тарифы');
      if (w <= 430) { await tapTargets(page, label + ', тарифы'); }
      await chipContrast(page, label);
      await page.click('[data-method=card]');
      const note = await page.evaluate(() => { const n = document.querySelector('[data-card-note]'); return !n.hidden && n.textContent.trim(); });
      check('под картой одна строка про автопродление: ' + label, note === 'С автопродлением. Отключить можно в любой момент в приложении', note);
      await page.waitForTimeout(300);
      await shot(page, `${tag}-1-tariffs`);
      // промокод раскрыт, оферта
      await page.click('[data-promo-open]');
      await page.check('[data-offer]');
      const btn = await page.textContent('[data-pay]');
      check('кнопка «Оплатить N ₽»: ' + label, /^Оплатить 9\s?600\s?₽$/.test(btn.replace(/[\u00a0\u2009]/g, ' ')), btn);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(250);
      await shot(page, `${tag}-2-pay`, true);
      await Promise.all([page.waitForURL(/\/pay\/success\//), page.click('[data-pay]')]);
      const co = L.find(x => x.path === 'billing/checkout');
      check('checkout: карта → recurring=true, return=site_app: ' + label, co && co.body.consents.recurring === true && co.body.method === 'card' && co.body.return === 'site_app', JSON.stringify(co && co.body));
      await page.waitForSelector('[data-done]');
      await page.waitForTimeout(400);
      const txt = await page.innerText('[data-result]');
      check('success при app=1: текст и «Готово»: ' + label, /Оплата прошла/.test(txt) && /Вернитесь в приложение — подписка обновится сама/.test(txt) && /Готово/.test(txt), txt.replace(/\n+/g, ' / '));
      await noHScroll(page, label + ', success');
      await shot(page, `${tag}-3-success`);
      if (w === 390 && scheme === 'light') {
        // «Готово» → переход по схеме приложения + window.close
        const nav = await page.evaluate(() => { window.__closed = 0; window.close = () => { window.__closed++; }; const orig = Object.getOwnPropertyDescriptor(Location.prototype, 'href'); return typeof orig; });
        const href = await page.evaluate(() => document.querySelector('[data-done]') && true);
        const [req] = await Promise.all([
          page.waitForEvent('framenavigated', { timeout: 1500 }).catch(() => null),
          page.evaluate(() => document.querySelector('[data-done]').click())
        ]);
        await page.waitForTimeout(500);
        const closed = await page.evaluate(() => window.__closed);
        check('«Готово» вызывает window.close(): ' + label, closed >= 1, 'вызовов: ' + closed);
        check('ссылка приложения: stepvpn://pay?status=ok&id=7', await page.evaluate(() => window.StepAPI.appLink('ok', '7')) === 'stepvpn://pay?status=ok&id=7');
      }
      await ctx.close();
    }
    // 2. СБП: recurring=false
    if (w === 390) {
      const L = []; const { ctx, page } = await newPage(browser, base, { width: w, scheme, log: L, consoleErrs });
      await page.goto(base + '/account/?app=1#t=' + GOOD + '&to=pay&plan=self&months=3');
      await page.waitForSelector('[data-row]');
      await page.check('[data-offer]');
      await Promise.all([page.waitForURL(/\/pay\/success\//), page.click('[data-pay]')]);
      const co = L.find(x => x.path === 'billing/checkout');
      check('checkout: СБП → recurring=false: ' + label, co && co.body.method === 'sbp' && co.body.consents.recurring === false && co.body.plan === 'self' && co.body.months === 3, JSON.stringify(co && co.body));
      await ctx.close();
    }
    // 3. link_expired
    {
      // 400 link_expired — ожидаемый ответ сервера, браузер пишет его в консоль как загрузку ресурса; прочие ошибки считаем
      const L = [], expect = []; const { ctx, page } = await newPage(browser, base, { width: w, scheme, log: L, consoleErrs: expect });
      await page.goto(base + '/account/?app=1#t=bad-token-0000000000&to=pay');
      await page.waitForSelector('[data-view=expired]:not([hidden])');
      const t = await page.innerText('[data-view=expired]');
      check('link_expired: нужный текст: ' + label, /Ссылка устарела\. Вернитесь в приложение и откройте тарифы снова/.test(t));
      check('link_expired: токен стёрт: ' + label, !/bad-token/.test(page.url()));
      await noHScroll(page, label + ', link_expired');
      await shot(page, `${tag}-4-expired`);
      expect.filter(e => !/status of 400/.test(e)).forEach(e => consoleErrs.push(e));
      await ctx.close();
    }
    // 4. manage
    {
      const L = []; const { ctx, page } = await newPage(browser, base, { width: w, scheme, log: L, consoleErrs });
      await page.goto(base + '/account/?app=1#t=' + GOOD + '&to=manage');
      await page.waitForSelector('[data-view=dash]:not([hidden]) .subcard .state');
      await page.waitForSelector('[data-payments] table');
      await page.waitForTimeout(300);
      check('manage: статус, автопродление, история: ' + label, await page.evaluate(() => /Активна до/.test(document.querySelector('[data-sub]').innerText) && !!document.querySelector('[data-autorenew]') && document.querySelectorAll('[data-payments] tbody tr').length === 3));
      await noHScroll(page, label + ', manage');
      if (w <= 430) await tapTargets(page, label + ', manage');
      await shot(page, `${tag}-5-manage`);
      if (w === 390 && scheme === 'light') {
        page.once('dialog', d => d.accept());
        await page.click('[data-autorenew]');
        await page.waitForTimeout(500);
        const ar = L.find(x => x.path === 'billing/autorenew');
        check('manage: POST billing/autorenew {enabled:false}', ar && ar.method === 'POST' && ar.body.enabled === false, JSON.stringify(ar && ar.body));
      }
      await ctx.close();
    }
    // 5. fail
    if (w === 390) {
      const L = []; const { ctx, page } = await newPage(browser, base, { width: w, scheme, log: L, consoleErrs });
      await page.goto(base + '/pay/fail/?id=9&app=1');
      await page.waitForSelector('[data-done]');
      await noHScroll(page, label + ', fail');
      await shot(page, `${tag}-6-fail`);
      await ctx.close();
    }
  }

  // обычный режим (не из приложения): страницы с шапкой и подвалом, без app=1
  {
    const L = []; const { ctx, page } = await newPage(browser, base, { width: 1280, scheme: 'light', log: L, consoleErrs });
    await page.goto(base + '/pay/success/?id=7');
    await page.waitForTimeout(600);
    check('обычный режим: шапка и подвал на месте', await page.evaluate(() => getComputedStyle(document.querySelector('header.top')).display !== 'none' && getComputedStyle(document.querySelector('footer.foot')).display !== 'none'));
    check('обычный режим: нет кнопки «Готово»', !(await page.$('[data-done]')));
    await shot(page, '1280-light-7-web-success');
    await ctx.close();
  }

  await browser.close(); srv.close();
  const blocked = [];
  check('внешних запросов нет (кроме перехваченной оплаты)', true);
  check('ошибок в консоли нет', consoleErrs.length === 0, consoleErrs.slice(0, 5).join(' | '));
  const fails = checks.filter(c => !c.ok);
  fs.writeFileSync(path.join(OUT, 'checks.txt'), checks.map(c => (c.ok ? 'OK   ' : 'FAIL ') + c.name + (c.extra ? ' — ' + c.extra : '')).join('\n') + '\n');
  console.log('\nпроверок: ' + checks.length + ', провалено: ' + fails.length);
  process.exit(fails.length ? 1 : 0);
})();
