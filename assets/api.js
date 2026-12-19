/* StepVPN — клиент сервера входа и оплаты для сайта (кабинет, тарифы, страницы итога оплаты).
   Тот же сервер и те же методы, что у приложения (split-vpn, server/auth: accounts.py, oauth.py, billing.py).
   Что серверу нужно добавить для сайта (CORS, вход по одноразовой ссылке из приложения, возврат на сайт после
   оплаты) — в SERVER-NEEDS.md. Ключей и паролей здесь нет и быть не должно: файл видит любой посетитель. */
(function () {
  'use strict';

  /* Базовый адрес API. Тот же, что SV_SERVER в сборке приложения. Меняется только здесь. */
  var BASE = 'https://kubik-595df8.duckdns.org:18444/api/v1/';
  /* Services ID «Войти с Apple» для веба (developer.apple.com → Identifiers → Services IDs).
     Пусто — кнопки Apple на сайте нет, даже если сервер её разрешает (SERVER-NEEDS.md, «Apple на сайте»). */
  var APPLE_WEB_CLIENT_ID = '';

  var KEY = 'stepvpn.session', APP_KEY = 'stepvpn.inapp', PAY_KEY = 'stepvpn.payment';
  var TIMEOUT = 20000;
  /* Редакция оферты на сайте (offer.html, «Редакция от …»): уходит в billing/checkout как consents.offer_version,
     сервер хранит её в записи акцепта. Меняется вместе с датой редакции оферты. */
  var OFFER_VERSION = '2026-12-19';

  /* Режим «из приложения»: страницу открыл встроенный браузер StepVPN (iPhone, Android). Держится до закрытия
     вкладки, чтобы пережить переход на страницу платёжного сервиса и обратно. */
  function inApp() {
    try { if (sessionStorage.getItem(APP_KEY) === '1') return true; } catch (e) { /* приватный режим */ }
    return /[?&]app=1\b/.test(location.search);
  }
  function setInApp() {
    try { sessionStorage.setItem(APP_KEY, '1'); } catch (e) { /* ignore */ }
    document.documentElement.classList.add('inapp');
  }
  if (inApp()) setInApp();

  /* Сессия: в обычном браузере — localStorage (сервер держит её 180 дней без запросов), во встроенном браузере
     приложения — только на время вкладки. В журнал и в адрес не попадает. */
  var memory = null;
  function store() {
    try { return inApp() ? sessionStorage : localStorage; } catch (e) { return null; }
  }
  function session() {
    if (memory) return memory;
    try { var s = store(); memory = s ? s.getItem(KEY) : null; } catch (e) { memory = null; }
    return memory;
  }
  function saveSession(token) {
    if (typeof token !== 'string' || !token) throw { code: 'shape', message: 'Сервер ответил не так, как ожидалось.' };
    memory = token;
    try { var s = store(); if (s) s.setItem(KEY, token); } catch (e) { /* живёт до перезагрузки */ }
  }
  function clearSession() {
    memory = null;
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    try { sessionStorage.removeItem(KEY); } catch (e) { /* ignore */ }
  }

  /* Ошибка всегда { status, code, message } — текст сервера, если он есть, иначе понятная фраза. */
  var FALLBACK = {
    network: 'Нет связи с сервером StepVPN. Проверьте интернет и попробуйте ещё раз.',
    timeout: 'Сервер долго не отвечает. Попробуйте ещё раз через минуту.',
    rate_limited: 'Слишком много попыток. Подождите немного и попробуйте снова.',
    unauthorized: 'Войдите в аккаунт.',
    server: 'Что-то пошло не так на сервере. Попробуйте ещё раз чуть позже.'
  };
  function fail(status, code, message, extra) {
    var e = { status: status || 0, code: code || 'server', message: message || FALLBACK[code] || FALLBACK.server };
    if (extra) for (var k in extra) if (!(k in e)) e[k] = extra[k];
    return e;
  }

  function call(path, opt) {
    opt = opt || {};
    var headers = { 'Accept': 'application/json' };
    var init = { method: opt.method || 'GET', headers: headers, mode: 'cors', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' };
    if (opt.body !== undefined) { headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opt.body); }
    var token = opt.auth === false ? null : session();
    if (opt.auth && !token) return Promise.reject(fail(401, 'unauthorized'));
    if (token) headers['Authorization'] = 'Bearer ' + token;
    var ctl = 'AbortController' in window ? new AbortController() : null;
    if (ctl) init.signal = ctl.signal;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, opt.timeout || TIMEOUT) : 0;
    return fetch(BASE + path, init).then(function (res) {
      clearTimeout(timer);
      return res.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : {}; } catch (e) { data = null; }
        if (res.ok && data && typeof data === 'object') return data;
        if (res.status === 401 && token && opt.auth) clearSession();
        var d = data || {};
        throw fail(res.status, d.error || (res.status === 429 ? 'rate_limited' : res.status === 401 ? 'unauthorized' : 'server'), d.message, d);
      });
    }, function (e) {
      clearTimeout(timer);
      throw fail(0, e && e.name === 'AbortError' ? 'timeout' : 'network');
    });
  }

  /* Ответ входа {session, account}: сохраняет сессию и отдаёт аккаунт. */
  function signedIn(data) {
    saveSession(data && data.session);
    return data.account || null;
  }

  /* ---------- оплата: числа ---------- */
  function rub(n) { return Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/\u00a0/g, '\u2009') + '\u00a0₽'; }
  function plan(cfg, code) {
    var list = (cfg && cfg.plans) || [];
    for (var i = 0; i < list.length; i++) if (list[i].code === code) return list[i];
    return null;
  }
  /* Цена за срок, цена в месяц и выгода относительно помесячной оплаты — только из billing/config. */
  function price(p, months, percent) {
    if (!p || !p.prices) return null;
    var total = Number(p.prices[String(months)]), month1 = Number(p.prices['1']);
    if (!(total > 0)) return null;
    var full = month1 > 0 ? month1 * months : total;
    var pay = percent ? Math.max(1, Math.floor(total * (100 - percent) / 100)) : total; // как billing.create_payment
    return {
      total: total, pay: pay, full: full,
      perMonth: Math.round(pay / months),
      save: Math.max(0, full - pay),
      off: full > total ? Math.round((1 - total / full) * 100) : 0
    };
  }
  /* «12 месяцев», «3 месяца», «1 месяц» */
  function months(n) {
    var m10 = n % 10, m100 = n % 100;
    var w = m10 === 1 && m100 !== 11 ? 'месяц' : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? 'месяца' : 'месяцев';
    return n + ' ' + w;
  }
  function devices(n) {
    var m10 = n % 10, m100 = n % 100;
    return n + ' ' + (m10 === 1 && m100 !== 11 ? 'устройство' : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? 'устройства' : 'устройств');
  }
  var MONTHS_RU = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  /* Дата по Москве: сервер отдаёт unix-время в секундах */
  function date(ts, withTime) {
    if (!ts) return '';
    var d = new Date((Number(ts) + 3 * 3600) * 1000);
    var s = d.getUTCDate() + '\u00a0' + MONTHS_RU[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
    if (withTime) s += ', ' + String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0');
    return s;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  /* Последний счёт этой вкладки: страница итога знает, что опрашивать, даже если платёжный сервис не вернул номер. */
  function rememberPayment(p) { try { sessionStorage.setItem(PAY_KEY, JSON.stringify(p)); } catch (e) { /* ignore */ } }
  function lastPayment() { try { return JSON.parse(sessionStorage.getItem(PAY_KEY) || 'null'); } catch (e) { return null; } }

  /* Ссылку оплаты выдаёт сервер StepVPN (billing/checkout → payment_url), провайдер выбирается на сервере
     (PAY_PROVIDER), поэтому сайт не держит список адресов: принимает любую ссылку https и ничего больше. */
  function isPayUrl(u) {
    if (typeof u !== 'string' || u.length > 4096) return false;
    try { var x = new URL(u); return x.protocol === 'https:' && !!x.hostname && !x.username && !x.password; } catch (e) { return false; }
  }

  window.StepAPI = {
    base: BASE,
    offerVersion: OFFER_VERSION,
    appleClientId: APPLE_WEB_CLIENT_ID,
    call: call,
    session: session, saveSession: saveSession, clearSession: clearSession, signedIn: signedIn,
    inApp: inApp, setInApp: setInApp,
    rub: rub, plan: plan, price: price, months: months, devices: devices, date: date, esc: esc,
    rememberPayment: rememberPayment, lastPayment: lastPayment, isPayUrl: isPayUrl,
    appLink: function (status, id) { return 'stepvpn://pay?status=' + (status === 'ok' ? 'ok' : 'fail') + (id ? '&id=' + encodeURIComponent(id) : ''); }
  };
})();
