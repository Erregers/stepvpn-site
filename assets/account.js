/* StepVPN — личный кабинет на сайте: вход, подписка, устройства, история оплат, тарифы и оформление оплаты.
   Сервер и методы — как у приложения (assets/api.js):
     GET  auth/methods                       → {methods:[password,email,google,yandex,apple,telegram]}
     POST auth/login {email,password}        → {session,account} | 401 bad_credentials | 403 email_unverified
     POST auth/register {email,password,name} → {status:code_sent};  POST auth/verify {email,code} → {session,account}
     POST auth/resend {email,purpose}         ;  POST auth/password/forgot {email};  POST auth/password/reset {email,code,password}
     POST auth/oauth/start {provider} → {state,url};  GET auth/oauth/poll?state= → pending | {session,account}
     POST auth/telegram/start → {state,url};          GET auth/telegram/poll?state= → pending | {session,account}
     POST auth/apple {identity_token,nonce,name}       → {session,account}
     POST auth/site-login {token}  — вход по одноразовой ссылке из приложения (site_link.py)
     GET  account → {id,name,email,providers,subscription,devices};  DELETE account/devices/<id>;  POST auth/logout
     GET  billing/config;  GET billing/payments;  POST billing/promo/redeem {code};  POST billing/autorenew {enabled}
     POST billing/checkout {plan,months,method,promo?,consents:{offer,recurring,offer_version},return}  → {payment_url,payment_id,amount}
   Адрес страницы из приложения: /account/?app=1#t=<одноразовый токен>&to=pay|tariffs|manage|trial&plan=<код>&months=<N>.
   Фрагмент (#…) уходит из адресной строки до первого запроса: токен не попадает ни в журналы, ни в Referer. */
(function () {
  'use strict';
  var A = window.StepAPI, T = window.StepTariffs;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var ICON = function (id) { return '<svg class="ic" aria-hidden="true"><use href="#' + id + '"/></svg>'; };

  /* Экран приложения: тарифы, способ оплаты, промокод и кнопка — на одной странице, как в приложении */
  var SINGLE = A.inApp() || /^#t=/.test(location.hash);
  var st = {
    account: null, target: null, methods: null,
    email: '', purpose: 'register', resendAt: 0,
    poll: null, popup: null,
    picker: null, cfg: null, method: 'sbp', percent: 0, promo: '', promoPlan: null, paying: false
  };

  /* ---------- виды ---------- */
  function show(name) {
    $$('[data-view]').forEach(function (v) { v.hidden = v.dataset.view !== name; });
    window.scrollTo(0, 0);
  }
  function msg(el, text, kind) {
    if (typeof el === 'string') el = $(el);
    if (!el) return;
    el.hidden = !text;
    el.textContent = text || '';
    el.className = 'msg' + (kind ? ' is-' + kind : '');
  }
  function busy(btn, on) {
    if (!btn) return;
    btn.classList.toggle('busy', !!on);
    btn.disabled = !!on;
    btn.setAttribute('aria-busy', on ? 'true' : 'false');
  }

  /* ---------- адрес: что открыть ---------- */
  function readHash() {
    var raw = location.hash.replace(/^#/, '');
    if (!raw || raw.indexOf('=') < 0) return null;
    var p = new URLSearchParams(raw), out = {};
    ['t', 'to', 'plan', 'months'].forEach(function (k) { if (p.get(k)) out[k] = p.get(k); });
    if (out.months) out.months = Number(out.months) || 0;
    if (out.to && !/^(pay|tariffs|manage|trial)$/.test(out.to)) delete out.to;
    if (out.t && !/^[A-Za-z0-9_-]{8,200}$/.test(out.t)) delete out.t;
    if (out.plan && !/^[a-z0-9_-]{1,32}$/.test(out.plan)) delete out.plan;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
    return out;
  }

  /* ---------- вход ---------- */
  var SOCIAL = ['google', 'yandex', 'apple', 'telegram'];
  function loadMethods() {
    if (st.methods) return Promise.resolve(st.methods);
    return A.call('auth/methods', { auth: false, timeout: 8000 }).then(function (r) {
      st.methods = Array.isArray(r.methods) ? r.methods : [];
      return st.methods;
    }, function () {
      st.methods = ['password', 'email', 'telegram']; // старый сервер без auth/methods: то, что работало всегда
      return st.methods;
    });
  }
  function showAuth(note, kind) {
    stopPoll();
    show('auth');
    var forPay = st.target && (st.target.to === 'pay' || st.target.to === 'tariffs');
    $('[data-auth-title]').textContent = forPay ? 'Войдите, чтобы оплатить' : 'Вход в StepVPN';
    $('[data-auth-lead]').textContent = forPay
      ? 'Подписка привязывается к аккаунту StepVPN. Войдите тем же способом, что в приложении, или зарегистрируйтесь.'
      : 'Тот же аккаунт, что в приложении: подписка и устройства общие.';
    step('start');
    msg('[data-auth-msg]', note || '', kind || '');
    loadMethods().then(function (m) {
      var any = false;
      SOCIAL.forEach(function (p) {
        var b = $('[data-provider="' + p + '"]');
        var on = m.indexOf(p) >= 0 && (p !== 'apple' || !!A.appleClientId);
        b.hidden = !on; any = any || on;
      });
      var vis = SOCIAL.filter(function (p) { return !$('[data-provider="' + p + '"]').hidden; });
      $$('[data-provider]').forEach(function (b) { b.classList.remove('wide'); });
      if (vis.length % 2) $('[data-provider="' + vis[vis.length - 1] + '"]').classList.add('wide');
      var mail = m.indexOf('email') >= 0, pass = m.indexOf('password') >= 0 || mail;
      $('[data-or]').hidden = !(any && pass);
      $('.tabs').hidden = !mail;
      $('[data-tab="register"]').hidden = !mail;
      $('[data-go-step="forgot"]').hidden = !mail;
      if (!pass) { $('[data-form="login"]').hidden = true; $('[data-form="register"]').hidden = true; }
      if (!pass && !any) msg('[data-auth-msg]', 'Вход сейчас недоступен. Попробуйте чуть позже.', 'bad');
    });
  }
  function step(name) {
    $$('[data-step]').forEach(function (s) { s.hidden = s.dataset.step !== name; });
    if (name !== 'waiting') stopPoll();
    var first = $('[data-step="' + name + '"] input:not([type=hidden])');
    if (first && name !== 'start') setTimeout(function () { first.focus(); }, 30);
  }
  function tab(name) {
    $$('[data-tab]').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.tab === name); });
    $('[data-form="login"]').hidden = name !== 'login';
    $('[data-form="register"]').hidden = name !== 'register';
    msg('[data-auth-msg]', '');
  }
  $$('[data-tab]').forEach(function (b) { b.addEventListener('click', function () { tab(b.dataset.tab); }); });
  $$('[data-go-step]').forEach(function (b) { b.addEventListener('click', function () { msg('[data-auth-msg]', ''); step(b.dataset.goStep); }); });

  var EMAIL_RE = /^[^\s@<>()[\],;:"\\]+@[^\s@<>()[\],;:"\\]+\.[^\s@.<>()[\],;:"\\]{2,}$/;
  function val(form, name) { return (form.elements[name] && form.elements[name].value || '').trim(); }
  function bad(input, text) {
    input.setAttribute('aria-invalid', 'true');
    input.focus();
    msg('[data-auth-msg]', text, 'bad');
    input.addEventListener('input', function f() { input.removeAttribute('aria-invalid'); input.removeEventListener('input', f); });
    return false;
  }

  function codeStep(email, purpose, text) {
    st.email = email; st.purpose = purpose; st.resendAt = Date.now() + 60000;
    $('[data-code-lead]').textContent = text || ('Мы отправили код на ' + email + '. Он действует 15 минут.');
    $('[data-newpass]').hidden = purpose !== 'reset';
    $('#cPass').required = purpose === 'reset';
    $('#cCode').value = ''; $('#cPass').value = '';
    step('code');
    resendTick();
  }
  function resendTick() {
    var b = $('[data-resend]'), left = Math.ceil((st.resendAt - Date.now()) / 1000);
    if (left > 0) { b.disabled = true; b.textContent = 'Отправить ещё раз через ' + left + ' с'; setTimeout(resendTick, 1000); }
    else { b.disabled = false; b.textContent = 'Отправить код ещё раз'; }
  }

  $('[data-form="login"]').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.currentTarget, email = val(f, 'email').toLowerCase(), pass = f.elements.password.value, btn = $('button[type=submit]', f);
    if (!EMAIL_RE.test(email)) return bad(f.elements.email, 'Проверьте адрес почты.');
    if (!pass) return bad(f.elements.password, 'Введите пароль.');
    busy(btn, true); msg('[data-auth-msg]', '');
    A.call('auth/login', { method: 'POST', auth: false, body: { email: email, password: pass } })
      .then(done, function (err) {
        if (err.code === 'email_unverified') return codeStep(err.email || email, 'register', 'Почта ещё не подтверждена. Мы отправили код на ' + (err.email || email) + '.');
        msg('[data-auth-msg]', err.message, 'bad');
      }).then(function () { busy(btn, false); });
  });

  $('[data-form="register"]').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.currentTarget, email = val(f, 'email').toLowerCase(), pass = f.elements.password.value, btn = $('button[type=submit]', f);
    if (!EMAIL_RE.test(email)) return bad(f.elements.email, 'Проверьте адрес почты.');
    if (pass.length < 8) return bad(f.elements.password, 'Пароль — не короче 8 знаков.');
    busy(btn, true); msg('[data-auth-msg]', '');
    A.call('auth/register', { method: 'POST', auth: false, body: { email: email, password: pass, name: val(f, 'name') } })
      .then(function (r) { codeStep(r.email || email, 'register'); }, function (err) { msg('[data-auth-msg]', err.message, 'bad'); })
      .then(function () { busy(btn, false); });
  });

  $('[data-step="forgot"]').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.currentTarget, email = val(f, 'email').toLowerCase(), btn = $('button[type=submit]', f);
    if (!EMAIL_RE.test(email)) return bad(f.elements.email, 'Проверьте адрес почты.');
    busy(btn, true); msg('[data-auth-msg]', '');
    A.call('auth/password/forgot', { method: 'POST', auth: false, body: { email: email } })
      .then(function () { codeStep(email, 'reset', 'Если такой аккаунт есть, код уже на ' + email + '. Введите его и новый пароль.'); },
        function (err) { msg('[data-auth-msg]', err.message, 'bad'); })
      .then(function () { busy(btn, false); });
  });

  $('[data-step="code"]').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.currentTarget, code = val(f, 'code').replace(/\s+/g, ''), btn = $('button[type=submit]', f);
    if (!/^\d{4,8}$/.test(code)) return bad(f.elements.code, 'Введите код из письма.');
    var req;
    if (st.purpose === 'reset') {
      if (f.elements.password.value.length < 8) return bad(f.elements.password, 'Новый пароль — не короче 8 знаков.');
      req = A.call('auth/password/reset', { method: 'POST', auth: false, body: { email: st.email, code: code, password: f.elements.password.value } });
    } else {
      req = A.call('auth/verify', { method: 'POST', auth: false, body: { email: st.email, code: code } });
    }
    busy(btn, true); msg('[data-auth-msg]', '');
    req.then(done, function (err) { msg('[data-auth-msg]', err.message, 'bad'); }).then(function () { busy(btn, false); });
  });

  $('[data-resend]').addEventListener('click', function () {
    var b = this;
    b.disabled = true;
    A.call('auth/resend', { method: 'POST', auth: false, body: { email: st.email, purpose: st.purpose === 'reset' ? 'reset' : 'register' } })
      .then(function () { msg('[data-auth-msg]', 'Отправили новый код.', 'ok'); st.resendAt = Date.now() + 60000; resendTick(); },
        function (err) { msg('[data-auth-msg]', err.message, 'bad'); b.disabled = false; });
  });

  /* Google, Яндекс, Telegram: окно входа открывается сразу по нажатию (иначе браузер его заблокирует),
     адрес подставляется, когда сервер его выдаст; сайт тем временем спрашивает сервер, чем кончилось. */
  function stopPoll() { if (st.poll) { clearTimeout(st.poll); st.poll = null; } }
  function waitFor(path, state, url, text) {
    step('waiting');
    $('[data-wait-text]').textContent = text;
    var link = $('[data-wait-link]');
    link.href = url; link.hidden = false;
    var until = Date.now() + 10 * 60000;
    var tick = function () {
      A.call(path + '?state=' + encodeURIComponent(state), { auth: false, timeout: 12000 }).then(function (r) {
        if (r && r.session) { closePopup(); return done(r); }
        if (Date.now() > until) { step('start'); return msg('[data-auth-msg]', 'Вход не подтвердили за 10 минут. Начните заново.', 'bad'); }
        st.poll = setTimeout(tick, 2000);
      }, function (err) {
        if (err.code === 'network' || err.code === 'timeout' || err.status >= 500) { st.poll = setTimeout(tick, 4000); return; }
        closePopup(); step('start'); msg('[data-auth-msg]', err.message, 'bad');
      });
    };
    st.poll = setTimeout(tick, 2000);
  }
  function closePopup() { try { if (st.popup && !st.popup.closed) st.popup.close(); } catch (e) { /* ignore */ } st.popup = null; }
  function openPopup() {
    // Во встроенном браузере приложения окно не открываем: переход в Telegram/Google произойдёт по ссылке.
    try { st.popup = window.open('', 'stepvpn-login', 'width=520,height=680'); } catch (e) { st.popup = null; }
    if (st.popup) { try { st.popup.document.title = 'StepVPN — вход'; st.popup.document.body.style.cssText = 'background:#0A0B0D;color:#9DA0A8;font:15px system-ui;display:grid;place-items:center;height:100vh;margin:0'; st.popup.document.body.textContent = 'Открываем вход…'; } catch (e) { /* ignore */ } }
  }
  function social(provider, btn) {
    msg('[data-auth-msg]', '');
    if (provider === 'apple') return apple(btn);
    openPopup();
    busy(btn, true);
    var tg = provider === 'telegram';
    A.call(tg ? 'auth/telegram/start' : 'auth/oauth/start', { method: 'POST', auth: false, body: tg ? {} : { provider: provider } })
      .then(function (r) {
        if (!r || !r.state || !/^https:\/\//.test(r.url || '')) throw { message: 'Не получилось начать вход. Попробуйте ещё раз.' };
        if (st.popup && !st.popup.closed) st.popup.location.href = r.url; else { st.popup = null; window.open(r.url, '_blank', 'noopener'); }
        waitFor(tg ? 'auth/telegram/poll' : 'auth/oauth/poll', r.state, r.url,
          tg ? 'Откройте Telegram, нажмите «Старт» у бота StepVPN и подтвердите вход. Эта страница откроет кабинет сама.'
            : 'Войдите в открывшемся окне ' + (provider === 'google' ? 'Google' : 'Яндекса') + '. Эта страница откроет кабинет сама.');
      }, function (err) { closePopup(); msg('[data-auth-msg]', err.message, 'bad'); })
      .then(function () { busy(btn, false); });
  }
  $$('[data-provider]').forEach(function (b) { b.addEventListener('click', function () { social(b.dataset.provider, b); }); });

  /* Apple: официальный скрипт Apple во всплывающем окне; сервер проверяет identity token и nonce (oauth.py). */
  function sha256hex(s) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    });
  }
  function appleSdk() {
    if (window.AppleID) return Promise.resolve(window.AppleID);
    return new Promise(function (ok, no) {
      var s = document.createElement('script');
      s.src = 'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/ru_RU/appleid.auth.js';
      s.onload = function () { window.AppleID ? ok(window.AppleID) : no(); };
      s.onerror = no;
      document.head.appendChild(s);
    });
  }
  function apple(btn) {
    var raw = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(24)), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    busy(btn, true);
    Promise.all([appleSdk(), sha256hex(raw)]).then(function (x) {
      x[0].auth.init({ clientId: A.appleClientId, scope: 'name email', redirectURI: location.origin + '/account/', usePopup: true, nonce: x[1] });
      return x[0].auth.signIn();
    }).then(function (r) {
      var token = r && r.authorization && r.authorization.id_token;
      if (!token) throw { message: 'Apple не подтвердил вход.' };
      var n = r.user && r.user.name ? [r.user.name.firstName, r.user.name.lastName].filter(Boolean).join(' ') : '';
      return A.call('auth/apple', { method: 'POST', auth: false, body: { identity_token: token, nonce: raw, name: n } });
    }).then(done, function (err) {
      if (err && err.error === 'popup_closed_by_user') return;
      msg('[data-auth-msg]', (err && err.message) || 'Не получилось войти через Apple. Попробуйте другой способ.', 'bad');
    }).then(function () { busy(btn, false); });
  }

  function done(r) {
    try { st.account = A.signedIn(r); } catch (e) { msg('[data-auth-msg]', e.message, 'bad'); return; }
    return enter();
  }

  /* ---------- кабинет ---------- */
  function enter() {
    show('loading');
    return A.call('account', { auth: true }).then(function (acc) {
      st.account = acc;
      var t = st.target || {}; st.target = null;
      renderDash();
      if (t.to === 'pay' || t.to === 'tariffs' || t.to === 'trial') openPay(t.plan, t.months, t.to === 'pay' && t.plan ? 'checkout' : 'pick');
      else show('dash'); // manage и вход без цели: статус подписки, автопродление, история
      loadPayments();
    }, function (err) {
      if (err.status === 401) { A.clearSession(); return showAuth('Сессия закончилась. Войдите ещё раз.'); }
      show('dash');
      msg('[data-dash-msg]', err.message, 'bad');
    });
  }

  var PAID = { self: 1, family: 1, bigfamily: 1 };
  function renderDash() {
    var acc = st.account, sub = acc.subscription || {};
    var name = (acc.name || '').trim();
    $('[data-hello]').textContent = name ? 'Здравствуйте, ' + name : 'Личный кабинет';
    $('[data-who]').textContent = acc.email || 'Аккаунт StepVPN';
    $('[data-accid]').textContent = acc.number || acc.id || '';
    var PN = { password: 'почта и пароль', google: 'Google', yandex: 'Яндекс', apple: 'Apple', telegram: 'Telegram' };
    var prov = (acc.providers || []).map(function (p) { return PN[p] || p; });
    $('[data-providers]').textContent = prov.length ? 'Способы входа: ' + prov.join(', ') + '.' : '';

    var now = Date.now() / 1000, left = Math.max(0, Math.ceil(((sub.until || 0) - now) / 86400));
    var devs = (acc.devices || []).length, h = '';
    if (!sub.plan) {
      h = '<span class="k">Подписка</span><h2>Подписки пока нет</h2><span class="state off">Не активна</span>' +
        '<p style="color:var(--heroMuted)">Выберите тариф — StepVPN заработает на всех ваших устройствах сразу после оплаты.</p>' +
        '<div class="acts"><button class="btn sig" type="button" data-to-pay>Выбрать тариф</button></div>';
    } else {
      var active = sub.active !== false && left > 0;
      var stateText = active ? (sub.trial ? 'Пробный период до ' : 'Активна до ') + A.date(sub.until) : 'Закончилась ' + A.date(sub.until);
      var frac = active ? Math.min(1, left / (sub.trial ? 7 : 31)) : 0;
      h = '<span class="k">Ваш тариф</span><h2>' + A.esc(sub.title || 'Подписка') + '</h2>' +
        '<span class="state' + (active ? '' : ' off') + '">' + stateText + '</span>' +
        '<div class="sc-meter" aria-hidden="true"><i style="transform:scaleX(' + frac.toFixed(3) + ')"></i></div>' +
        '<div class="facts"><div><span>Осталось</span><b>' + (active ? left + ' ' + dayWord(left) : '—') + '</b></div>' +
        '<div><span>Устройства</span><b>' + devs + ' из ' + (sub.devices_max || 0) + '</b></div>' +
        '<div><span>Автопродление</span><b>' + (sub.autorenew ? 'включено' : 'выключено') + '</b></div></div>';
      if (PAID[sub.plan]) {
        h += '<div class="switch"><p>Автопродление<small>' + (sub.autorenew
          ? 'Спишем оплату за следующий срок за сутки до ' + A.date(sub.until) + '. Письмо придёт за 3 дня.'
          : 'Выключено: подписка закончится ' + A.date(sub.until) + ', ничего не спишется.') + '</small></p>' +
          '<button class="toggle" type="button" role="switch" aria-checked="' + !!sub.autorenew + '" aria-label="Автопродление" data-autorenew></button></div>';
      }
      h += '<div class="acts"><button class="btn sig" type="button" data-to-pay data-plan="' + (PAID[sub.plan] ? sub.plan : '') + '">' + (active ? 'Продлить' : 'Возобновить') + '</button>' +
        '<button class="btn ghost" type="button" data-to-pay>' + (sub.trial || !PAID[sub.plan] ? 'Выбрать тариф' : 'Сменить тариф') + '</button></div>';
    }
    var box = $('[data-sub]');
    box.innerHTML = h;
    $$('[data-to-pay]', box).forEach(function (b) { b.addEventListener('click', function () { openPay(b.dataset.plan || ''); }); });
    var tg = $('[data-autorenew]', box);
    if (tg) tg.addEventListener('click', function () { autorenew(tg); });
    renderDevices();
  }
  function dayWord(n) { var a = n % 10, b = n % 100; return a === 1 && b !== 11 ? 'день' : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 'дня' : 'дней'; }

  function autorenew(tg) {
    var on = tg.getAttribute('aria-checked') !== 'true';
    if (!on && !confirm('Выключить автопродление? Подписка продолжит работать до конца оплаченного срока.')) return;
    tg.setAttribute('aria-busy', 'true');
    A.call('billing/autorenew', { method: 'POST', auth: true, body: { enabled: on } }).then(function (sub) {
      st.account.subscription = sub.subscription || sub;
      renderDash();
      msg('[data-dash-msg]', on ? 'Автопродление включено.' : 'Автопродление выключено. Больше ничего не спишется.', 'ok');
    }, function (err) {
      tg.removeAttribute('aria-busy');
      msg('[data-dash-msg]', err.message || 'Не получилось изменить автопродление.', 'bad');
    });
  }

  function devIcon(os) {
    os = String(os || '').toLowerCase();
    if (/tv/.test(os)) return 'b-tv';
    if (/win|mac|linux/.test(os)) return 'i-laptop';
    return 'i-phone';
  }
  function renderDevices() {
    var acc = st.account, list = acc.devices || [], max = (acc.subscription || {}).devices_max || 0;
    $('[data-dev-sub]').textContent = list.length ? 'Подключено ' + list.length + (max ? ' из ' + max : '') + '.' : 'Пока ни одного устройства.';
    var ul = $('[data-devices]');
    if (!list.length) { ul.innerHTML = '<li class="empty">Установите StepVPN и войдите в этот аккаунт — устройство появится здесь.</li>'; return; }
    ul.innerHTML = list.map(function (d) {
      var seen = d.last_seen ? 'был в сети ' + A.date(d.last_seen, true) : 'добавлено ' + A.date(d.created);
      return '<li><span class="ico">' + ICON(devIcon(d.os)) + '</span><span class="t"><b>' + A.esc(d.model || 'Устройство') + '</b><span>' + A.esc(d.os || '') + (d.os ? ' · ' : '') + seen + '</span></span>' +
        '<button class="btn ghost" type="button" data-unlink="' + A.esc(d.id) + '">Отключить</button></li>';
    }).join('');
    $$('[data-unlink]', ul).forEach(function (b) {
      b.addEventListener('click', function () {
        if (!confirm('Отключить это устройство? StepVPN на нём перестанет работать, пока вы снова не войдёте.')) return;
        busy(b, true);
        A.call('account/devices/' + encodeURIComponent(b.dataset.unlink), { method: 'DELETE', auth: true }).then(function () {
          return A.call('account', { auth: true }).then(function (acc) { st.account = acc; renderDash(); msg('[data-dash-msg]', 'Устройство отключено.', 'ok'); });
        }, function (err) { busy(b, false); msg('[data-dash-msg]', err.message, 'bad'); });
      });
    });
  }

  var METHOD = { card: 'Карта', sbp: 'СБП' };
  var STATUS = { paid: ['paid', 'Оплачен'], pending: ['pending', 'Ждём банк'], failed: ['failed', 'Не прошёл'] };
  function loadPayments() {
    var box = $('[data-payments]');
    A.call('billing/payments', { auth: true }).then(function (r) {
      var list = (r && r.payments) || [];
      if (!list.length) { box.innerHTML = '<p class="empty">Оплат ещё не было.</p>'; return; }
      box.innerHTML = '<table class="pays"><thead><tr><th>Дата</th><th>Тариф</th><th class="hide-s">Способ</th><th>Сумма</th></tr></thead><tbody>' +
        list.map(function (p) {
          var s = STATUS[p.status] || ['pending', p.status];
          return '<tr><td>' + A.date(p.paid || p.created) + '</td><td>' + A.esc(p.title || p.plan) + ', ' + A.months(p.months) +
            (p.kind === 'recurring' ? '<br><small class="muted">автопродление</small>' : '') + '</td><td class="hide-s">' + (METHOD[p.method] || '') +
            (p.test ? ' · тест' : '') + '</td><td>' + A.rub(p.amount) + '<br><span class="st ' + s[0] + '">' + s[1] + '</span></td></tr>';
        }).join('') + '</tbody></table>';
    }, function (err) { box.innerHTML = '<p class="empty">' + A.esc(err.message) + '</p>'; });
  }

  $$('[data-logout]').forEach(function (b) {
    b.addEventListener('click', function () {
      var bye = function () { A.clearSession(); st.account = null; showAuth('Вы вышли из аккаунта.', 'ok'); };
      A.call('auth/logout', { method: 'POST', auth: true, body: {} }).then(bye, bye);
    });
  });
  $('[data-copy]').addEventListener('click', function () {
    var b = this, id = $('[data-accid]').textContent;
    var ok = function () { b.lastChild.textContent = 'Скопировано'; setTimeout(function () { b.lastChild.textContent = 'Скопировать'; }, 1800); };
    if (navigator.clipboard) navigator.clipboard.writeText(id).then(ok, function () {}); else ok();
  });

  /* ---------- тарифы и оплата ---------- */
  /* Два шага: «pick» — страница тарифов, «checkout» — оплата выбранного тарифа и срока */
  function stage(name) {
    st.stage = name;
    $$('[data-stage]').forEach(function (v) { v.hidden = !SINGLE && v.dataset.stage !== name; });
    msg('[data-pay-msg]', '');
    try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }
    if (name === 'checkout' || SINGLE) { methods(); summary(); }
  }
  function openPay(plan, months, to) {
    show('pay');
    msg('[data-pay-msg]', '');
    var sub = (st.account && st.account.subscription) || {};
    var active = !!(PAID[sub.plan] && sub.active);
    $('[data-pay-lead]').textContent = active
      ? 'Новый срок добавится к текущему: оплаченные дни не пропадут.'
      : 'Набор возможностей у всех тарифов одинаковый. Вы выбираете только число устройств и срок: чем дольше, тем дешевле.';
    $('[data-back-dash]').hidden = false;
    stage('pick');
    if (!st.picker) {
      st.picker = T.mount($('[data-pick]'), {
        mode: 'pick', page: !SINGLE, compact: SINGLE, plan: plan || sub.plan || '', months: months || 0, active: active, offerHref: '/offer.html',
        onPay: function () { stage('checkout'); }, onChange: function () { if (st.stage === 'checkout') summary(); },
        onError: function () { payButton(); }
      });
    } else {
      var o = { active: active };
      if (plan) o.plan = plan;
      if (months) o.months = months;
      st.picker.set(o);
    }
    T.config().then(function (cfg) {
      st.cfg = cfg;
      var tr = cfg.trial || {}, kick = $('[data-pay-kick]');
      kick.hidden = !(tr.days && tr.available !== false && !(tr.card && !tr.free) && !active);
      if (!kick.hidden) kick.lastElementChild.textContent = tr.days + ' дней бесплатно на любом тарифе';
      if (to === 'checkout') {
        // тариф из ссылки приложения: сразу к оплате, если такой тариф и срок есть в конфигурации
        var p = A.plan(cfg, plan), ok = p && A.price(p, Number(months) || st.picker.state.months, 0);
        if (ok) { st.picker.set({ plan: p.code }); stage('checkout'); }
      }
      methods(); summary();
    }, function () { payButton(); });
  }
  $$('[data-edit],[data-edit2]').forEach(function (b) { b.addEventListener('click', function () { stage('pick'); }); });
  $('[data-back-dash]').addEventListener('click', function () { renderDash(); show('dash'); });

  /* Карта всегда с автопродлением (recurring=true), СБП — никогда: отдельной галочки нет */
  function methods() {
    var list = (st.cfg && st.cfg.methods) || [{ code: 'sbp', recurring: false }, { code: 'card', recurring: true }];
    var codes = list.map(function (m) { return m.code; });
    $$('[data-method]').forEach(function (b) { b.hidden = codes.indexOf(b.dataset.method) < 0; });
    if (codes.indexOf(st.method) < 0) st.method = codes[0] || 'card';
    $$('[data-method]').forEach(function (b) { b.setAttribute('aria-checked', b.dataset.method === st.method); });
    $('[data-card-note]').hidden = st.method !== 'card';
  }
  $$('[data-method]').forEach(function (b) {
    b.addEventListener('click', function () { st.method = b.dataset.method; methods(); summary(); });
    b.addEventListener('keydown', function (e) {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(e.key) < 0) return;
      e.preventDefault();
      var all = $$('[data-method]').filter(function (x) { return !x.hidden; }), i = all.indexOf(b);
      var n = all[(i + 1) % all.length]; n.click(); n.focus();
    });
  });
  $('[data-offer]').addEventListener('change', function () { msg('[data-pay-msg]', ''); payButton(); });

  function current() {
    if (!st.cfg || !st.picker) return null;
    var ps = st.picker.state, p = A.plan(st.cfg, ps.plan);
    if (!p) return null;
    var applies = st.percent && (!st.promoPlan || st.promoPlan === p.code);
    var x = A.price(p, ps.months, applies ? st.percent : 0);
    return x ? { plan: p, months: ps.months, price: x, applies: applies } : null;
  }
  function summary() {
    var c = current(), rows = $('[data-sum]');
    if (!c) { rows.innerHTML = ''; $('[data-total]').textContent = '—'; return payButton(); }
    var x = c.price, h = '';
    $('[data-order-title]').textContent = c.plan.title;
    $('[data-order-sub]').textContent = 'до ' + c.plan.devices + ' ' + (c.plan.devices % 10 === 1 && c.plan.devices % 100 !== 11 ? 'устройства' : 'устройств') + ' · ' + A.months(c.months);
    if (x.full > x.total) h += '<div class="disc"><span>Скидка за ' + A.months(c.months) + '</span><b>−' + A.rub(x.full - x.total) + '</b></div>';
    if (c.applies) h += '<div class="disc"><span>Промокод ' + A.esc(st.promo) + '</span><b>−' + A.rub(x.total - x.pay) + '</b></div>';
    else if (st.percent && st.promoPlan) h += '<div><span>Промокод ' + A.esc(st.promo) + '</span><b class="muted">не для этого тарифа</b></div>';
    h += '<div><span>Способ</span><b>' + (st.method === 'sbp' ? 'СБП, разово' : 'Банковская карта') + '</b></div>';
    var fl = $('[data-order-full]');
    fl.hidden = !(x.full > x.pay);
    fl.textContent = x.full > x.pay ? A.rub(x.full) : '';
    rows.innerHTML = h;
    $('[data-total]').textContent = A.rub(x.pay);
    consent(x.total, c.months);
    payButton();
  }
  /* Текст согласия у кнопки оплаты: оферта и политика; для карты ещё и автосписание */
  var CONSENT_BASE = null;
  function consent(total, months) {
    var el = $('[data-consent]');
    if (!el) return;
    if (CONSENT_BASE === null) CONSENT_BASE = el.innerHTML;
    if (st.method !== 'card' || !total) { el.innerHTML = CONSENT_BASE; return; }
    var per = months === 1 ? 'каждый месяц' : 'каждые ' + A.months(months);
    el.innerHTML = CONSENT_BASE + '. Согласен на автоматические списания: ' + A.rub(total) + ' ' + per + ' по цене тарифа на момент списания, за сутки до конца оплаченного срока. Напоминание придёт за 3 дня. Отключить можно в любой момент в приложении';
  }
  function payButton() {
    var b = $('[data-pay]'), c = current(), cfg = st.cfg;
    $('[data-test]').hidden = !(cfg && cfg.test);
    if (!cfg) { b.disabled = true; b.textContent = 'Оплатить'; return; }
    var soon = cfg.pay_ready === false || cfg.enabled === false;
    $('[data-soon]').hidden = !soon;
    if (soon) { b.disabled = true; b.textContent = 'Оплата скоро появится'; return; }
    b.disabled = !c || st.paying;
    b.textContent = c ? 'Оплатить ' + A.rub(c.price.pay) : 'Выберите тариф';
  }

  $('[data-promo-open]').addEventListener('click', function () {
    var f = $('[data-promo]'); f.hidden = !f.hidden;
    this.setAttribute('aria-expanded', String(!f.hidden));
    if (!f.hidden) $('#promo').focus();
  });
  $('[data-promo]').addEventListener('submit', function (e) {
    e.preventDefault();
    var code = $('#promo').value.trim().toUpperCase(), btn = $('button', this);
    if (!code) return msg('[data-promo-msg]', 'Введите промокод.', 'bad');
    busy(btn, true); msg('[data-promo-msg]', '');
    A.call('billing/promo/redeem', { method: 'POST', auth: true, body: { code: code } }).then(function (r) {
      if (r.discount && r.discount.percent) {
        st.percent = Number(r.discount.percent) || 0; st.promo = r.discount.code || code; st.promoPlan = r.discount.plan || null;
        if (st.promoPlan) st.picker.set({ plan: st.promoPlan });
        msg('[data-promo-msg]', r.message || ('Скидка ' + st.percent + ' % применена.'), 'ok');
      } else {
        if (r.subscription) st.account.subscription = r.subscription;
        renderDash();
        msg('[data-promo-msg]', (r.message || 'Промокод принят.') + ' Оплачивать сейчас не обязательно.', 'ok');
      }
      summary();
    }, function (err) {
      if (err.status === 401) return showAuth('Войдите ещё раз, чтобы применить промокод.');
      msg('[data-promo-msg]', err.message, 'bad');
    }).then(function () { busy(btn, false); });
  });

  $('[data-pay]').addEventListener('click', function () {
    var b = this, c = current();
    if (!c || st.paying) return;
    if (!$('[data-offer]').checked) {
      msg('[data-pay-msg]', 'Отметьте согласие с условиями оферты — без него оплата невозможна.', 'bad');
      $('[data-offer]').focus();
      return;
    }
    st.paying = true; busy(b, true); msg('[data-pay-msg]', '');
    var recurring = st.method === 'card';
    var body = { plan: c.plan.code, months: c.months, method: st.method, consents: { offer: true, recurring: recurring, offer_version: A.offerVersion }, return: A.inApp() ? 'site_app' : 'site' };
    if (c.applies && st.promo) body.promo = st.promo;
    A.call('billing/checkout', { method: 'POST', auth: true, body: body }).then(function (r) {
      if (!A.isPayUrl(r.payment_url)) throw { message: 'Сервер вернул неверную ссылку оплаты. Попробуйте ещё раз чуть позже.' };
      A.rememberPayment({ id: r.payment_id, amount: r.amount, plan: c.plan.code, title: c.plan.title, months: c.months, method: r.method || st.method, at: Date.now() });
      location.href = r.payment_url;
    }).catch(function (err) {
      st.paying = false; busy(b, false); payButton();
      if (err.code === 'payments_disabled') { st.cfg.pay_ready = false; payButton(); T.config(true).then(function (cfg) { st.cfg = cfg; methods(); summary(); }, function () {}); }
      if (err.status === 401) return showAuth('Сессия закончилась. Войдите ещё раз — выбранный тариф сохранится.');
      msg('[data-pay-msg]', err.message, 'bad');
    });
  });

  /* ---------- старт ---------- */
  st.target = readHash();
  var token = st.target && st.target.t;
  if (st.target) delete st.target.t;
  if (token) {
    A.setInApp();
    A.clearSession(); // ссылка из приложения важнее прежнего входа на этом устройстве
    $('[data-loading-text]').textContent = 'Входим в аккаунт из приложения…';
    show('loading');
    A.call('auth/site-login', { method: 'POST', auth: false, body: { token: token } }).then(done, function (err) {
      if (err.code === 'link_expired') {
        $('[data-expired-text]').textContent = 'Ссылка устарела. Вернитесь в приложение и откройте тарифы снова';
        return show('expired');
      }
      if (err.code === 'network' || err.code === 'timeout' || err.status >= 500 || err.status === 429) {
        $('[data-expired-text]').textContent = err.message + ' Вернитесь в приложение и откройте тарифы снова.';
        return show('expired');
      }
      showAuth(err.message, 'bad');
    });
  } else if (A.session()) {
    enter();
  } else {
    showAuth();
  }
  /* Возврат кнопкой «Назад» со страницы платёжного сервиса: страница из кэша, кнопку оплаты снова можно нажать */
  addEventListener('pageshow', function (e) { if (e.persisted) { st.paying = false; busy($('[data-pay]'), false); payButton(); } });
})();
