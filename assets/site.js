/* StepVPN — сайт. Без сборщика и зависимостей.
   Ссылки на магазины и файлы — в config.js. Движение — словарь концептов («Астралайн»). */
(function () {
  'use strict';
  var doc = document.documentElement;
  doc.classList.add('js');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  var reduce = mq.matches;
  mq.addEventListener && mq.addEventListener('change', function (e) { reduce = e.matches; });
  var EASE = 'cubic-bezier(.32,.72,0,1)';
  var CFG = (window.STEPVPN && window.STEPVPN.links) || {};

  /* Логотип: тёмный квадрат, ступеньки вверх к мятной точке */
  var MARK = '<svg class="mark" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#111216"/><rect x=".5" y=".5" width="31" height="31" rx="8.5" fill="none" stroke="rgba(255,255,255,.12)"/><path d="M7.5 23.5h5.2v-5.2h5.2v-5.2h5.6" fill="none" stroke="#F4F5F1" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="24.6" cy="8.6" r="2.5" fill="#5BE3A0"/></svg>';
  var WORD = '<span class="wordmark">' + MARK + '<span><b>Step</b><i>VPN</i></span></span>';
  $$('[data-wordmark]').forEach(function (el) { el.outerHTML = WORD; });
  $$('[data-mark]').forEach(function (el) { el.outerHTML = MARK; });
  var ic = function (id, cls) { return '<svg class="ic' + (cls ? ' ' + cls : '') + '"><use href="#' + id + '"/></svg>'; };

  /* ---------- Тема: по умолчанию тёмная, светлую человек выбирает сам, выбор запоминается ---------- */
  function mode() { return doc.dataset.theme === 'light' ? 'light' : 'dark'; }
  var tcol = $('meta[name=theme-color]');
  function paintMode() {
    doc.dataset.theme = doc.dataset.mode = mode();
    if (tcol) tcol.content = mode() === 'dark' ? '#0A0B0D' : '#F3F4F1';
    var b = $('[data-theme-toggle]');
    if (b) b.setAttribute('aria-label', mode() === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
  }
  paintMode();
  $('[data-theme-toggle]').addEventListener('click', function () {
    var next = mode() === 'dark' ? 'light' : 'dark';
    doc.dataset.theme = next;
    try { localStorage.setItem('stepvpn-theme', next); } catch (e) {}
    paintMode();
  });

  /* ---------- Меню на узких экранах ---------- */
  var topBar = $('#top'), menuBtn = $('[data-menu]');
  function menu(open) {
    topBar.classList.toggle('open', open);
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    menuBtn.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
  }
  menuBtn.addEventListener('click', function () { menu(!topBar.classList.contains('open')); });
  $$('#topNav a').forEach(function (a) { a.addEventListener('click', function () { menu(false); }); });
  document.addEventListener('click', function (e) { if (topBar.classList.contains('open') && !topBar.contains(e.target)) menu(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && topBar.classList.contains('open')) { menu(false); menuBtn.focus(); } });
  var wide = window.matchMedia('(min-width: 821px)');
  wide.addEventListener && wide.addEventListener('change', function (m) { if (m.matches) menu(false); });

  /* ---------- Плавный переход к разделу (кривая «Астралайн»: ease-out cubic) ---------- */
  var head = $('#top');
  var gliding = false;
  function glide(target, after) {
    var y0 = window.scrollY;
    var y1 = target === 'top' ? 0 : target.getBoundingClientRect().top + y0 - head.offsetHeight - 8;
    y1 = Math.max(0, Math.min(y1, doc.scrollHeight - innerHeight));
    var dy = y1 - y0;
    if (reduce || Math.abs(dy) < 4) { window.scrollTo(0, y1); after && after(); return; }
    var dur = Math.min(900, 380 + Math.abs(dy) / 10), t0 = performance.now(), fired = false;
    gliding = true;
    doc.style.scrollBehavior = 'auto';
    (function f(now) {
      var k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      window.scrollTo(0, y0 + dy * e);
      if (!fired && k > .55) { fired = true; after && after(); }
      if (k < 1) requestAnimationFrame(f); else { gliding = false; doc.style.scrollBehavior = ''; }
    })(t0);
  }
  var ARRIVE = {
    download: function () {
      if (reduce) return;
      $$('.plat').forEach(function (b, i) {
        b.animate([{ opacity: 0, transform: 'translateY(16px) scale(.96)' }, { opacity: 1, transform: 'none' }],
          { duration: 520, delay: i * 50, easing: EASE, fill: 'backwards' });
      });
      var d = $('#dlDirect > *');
      if (d) d.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.04)' }, { transform: 'scale(1)' }], { duration: 620, delay: 320, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    }
  };
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-go]');
    if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var id = a.getAttribute('data-go'), t = document.getElementById(id);
    if (!t) return;
    e.preventDefault();
    history.replaceState(null, '', id === 'main' ? location.pathname : '#' + id);
    glide(id === 'main' ? 'top' : t, ARRIVE[id]);
  });
  $('#toTop').addEventListener('click', function () { glide('top'); });

  /* Шапка с линией после прокрутки, кнопка «наверх», текущий раздел в меню */
  function onScroll() {
    var y = window.scrollY;
    head.classList.toggle('scrolled', y > 8);
    $('#toTop').classList.toggle('show', y > innerHeight * 1.2);
  }
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  if ('IntersectionObserver' in window) {
    var navs = $$('.top nav a');
    var spy = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        navs.forEach(function (a) {
          if (en.isIntersecting) a.setAttribute('aria-current', a.dataset.go === en.target.id ? 'true' : 'false');
          else if (a.dataset.go === en.target.id) a.setAttribute('aria-current', 'false');
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    ['why', 'speed', 'security', 'pricing', 'download', 'help'].forEach(function (id) { spy.observe(document.getElementById(id)); });
  }

  /* ---------- Появление при прокрутке, лесенкой ---------- */
  var onShow = new Map();
  // на один блок можно повесить несколько обработчиков: они выполнятся по очереди
  function whenShown(el, fn) { var prev = onShow.get(el); onShow.set(el, prev ? function () { prev(); fn(); } : fn); }
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (es) {
      var batch = es.filter(function (en) { return en.isIntersecting; });
      batch.forEach(function (en, i) {
        var el = en.target;
        el.style.setProperty('--d', i * 70);
        el.classList.add('in');
        io.unobserve(el);
        var fn = onShow.get(el); if (fn) setTimeout(fn, 250 + i * 70);
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: .12 });
    // запускаем после того, как отрисованы обработчики ниже
    setTimeout(function () { $$('[data-reveal]').forEach(function (el) { io.observe(el); }); });
  } else {
    setTimeout(function () { $$('[data-reveal]').forEach(function (el) { el.classList.add('in'); var fn = onShow.get(el); fn && fn(); }); });
  }

  /* Анимации сцен, ушедших с экрана, на паузе: на телефоне это бережёт плавность и батарею */
  if ('IntersectionObserver' in window) {
    var away = new IntersectionObserver(function (es) {
      es.forEach(function (en) { en.target.classList.toggle('away', !en.isIntersecting); });
    }, { rootMargin: '200px 0px' });
    setTimeout(function () { $$('[data-reveal]').forEach(function (el) { away.observe(el); }); });
  }

  /* ---------- Живая кнопка на первом экране ---------- */
  var ST = {
    off: { k: 'Выключено', v: 'VPN выключен', sub: 'Нажмите, и всё заработает', btn: 'Включить' },
    connecting: { k: 'Подождите', v: 'Подключаемся…', sub: 'Обычно это пара секунд', btn: 'Отменить' },
    on: { k: 'Защищено', v: 'Всё работает', sub: 'Все сайты и приложения работают', btn: 'Выключить' }
  };
  var demo = $('#demo'), timer = 0, touched = false;
  function setState(s) {
    demo.dataset.state = s;
    $('[data-k]', demo).textContent = ST[s].k;
    $('[data-v]', demo).textContent = ST[s].v;
    $('[data-sub]', demo).textContent = ST[s].sub;
    $('[data-power]', demo).setAttribute('aria-label', ST[s].btn);
    $('[data-hint]', demo).textContent = s === 'on' ? 'Нажмите ещё раз, чтобы выключить' : s === 'off' ? 'Попробуйте нажать' : ' ';
  }
  function toggle() {
    clearTimeout(timer);
    var s = demo.dataset.state;
    if (s === 'off') { setState('connecting'); timer = setTimeout(function () { setState('on'); }, reduce ? 300 : 1700); }
    else setState('off');
  }
  $('[data-power]', demo).addEventListener('click', function () { touched = true; toggle(); });
  if (!reduce) setTimeout(function () { if (!touched && demo.dataset.state === 'off') toggle(); }, 1600);

  /* ---------- «Как это работает»: галочки загораются по очереди ---------- */
  var how = $('[data-checks]');
  $$('.how-row', how).forEach(function (r, i) { r.style.setProperty('--n', i); });
  whenShown(how, function () { how.classList.add('lit'); });

  /* Спидометр: стрелка и число бегут до 100 */
  var meter = $('[data-meter]');
  whenShown(meter, function () {
    meter.classList.add('go');
    var num = $('[data-mnum]', meter);
    if (reduce) { num.textContent = '100'; return; }
    var t0 = performance.now();
    (function f(now) { var k = Math.min(1, (now - t0) / 2200), e = 1 - Math.pow(1 - k, 3); num.textContent = Math.round(100 * e); if (k < 1) requestAnimationFrame(f); else live(); })(t0);
    // после разгона число живёт: 95–100, как на настоящем замере
    function live() {
      // плавно: число и дуга вместе переходят к новому значению 96–99 раз в 2 секунды
      var fill = $('.g-fill', meter), cur = 100;
      setInterval(function () {
        if (document.hidden) return;
        var to = 96 + Math.floor(Math.random() * 4), from = cur, t0 = performance.now();
        fill.style.strokeDashoffset = (100 - to * .96).toFixed(1);
        (function f(now) { var k = Math.min(1, (now - t0) / 700); cur = Math.round(from + (to - from) * k); num.textContent = cur; if (k < 1) requestAnimationFrame(f); })(t0);
      }, 2000);
    }
  });

  /* Чистая линия: шкалы доверия заполняются при показе */
  var trust = $('[data-trust]');
  if (trust) whenShown(trust.closest('[data-reveal]'), function () { trust.classList.add('go'); });

  /* Шифрование: строка превращается в шум и снова пытается прочитаться */
  var scr = $('[data-scramble]');
  if (scr) {
    var plain = scr.textContent, abc = 'abcdefXYZ0123456789#$%&@!*+=?';
    var noise = function () { return plain.replace(/\S/g, function () { return abc[Math.floor(Math.random() * abc.length)]; }); };
    scr.textContent = noise();
    var scrBox = scr.closest('[data-reveal]');
    if (!reduce) whenShown(scrBox, function () { setInterval(function () { if (!document.hidden && !scrBox.classList.contains('away')) scr.textContent = noise(); }, 140); });
  }

  /* Сравнение: счёт 1 из 10 и 10 из 10 */
  var score = $('[data-score]');
  if (score) whenShown(score, function () {
    score.classList.add('go');
    $$('[data-n]', score).forEach(function (el) {
      var n = Number(el.dataset.n);
      if (reduce) { el.textContent = n; return; }
      var t0 = performance.now();
      (function f(now) { var k = Math.min(1, (now - t0) / 1400); el.textContent = Math.round(n * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); })(t0);
    });
  });

  /* Скорость: проценты загрузки фильма в такт полосе (3,6 с, кривая как в CSS) */
  var dlEl = $('[data-dl]'), dlBar = dlEl && $('s', dlEl.parentNode), dlBox = dlEl && dlEl.closest('[data-reveal]');
  if (dlEl) {
    if (reduce) dlEl.textContent = '100%';
    else whenShown(meter, function () {
      var t0 = performance.now();
      (function f(now) {
        if (dlBox && dlBox.classList.contains('away')) { requestAnimationFrame(f); return; }
        var k = ((now - t0) % 3600) / 3600, x = Math.min(1, k / .8);
        var v = 1 - Math.pow(1 - x, 2.2);
        dlEl.textContent = Math.round(100 * v) + '%';
        dlBar.style.transform = 'scaleX(' + v + ')';
        requestAnimationFrame(f);
      })(t0);
    });
  }

  /* Тарифы: скидка за срок — 3 месяца −10 %, полгода −15 %, год −20 % */
  var OFF = { 1: 0, 3: .10, 6: .15, 12: .20 };
  var rub = function (n) { return Math.round(n).toLocaleString('ru-RU') + ' ₽'; };
  var LONG = { 3: '3 месяца', 6: 'Полгода', 12: 'Год' };
  function setPeriod(k) {
    $$('.period button').forEach(function (b) { b.setAttribute('aria-checked', b.dataset.k == k); });
    $$('.price[data-m]').forEach(function (el) {
      var m = Number(el.dataset.m), dev = Number(el.dataset.d), per = m * (1 - OFF[k]), b = $('b', el), pe = $('[data-pe]', el.parentNode);
      b.textContent = rub(per);
      el.querySelector('span').textContent = 'в месяц';
      pe.textContent = k == 1
        ? 'Около ' + Math.round(per / 30) + ' ₽ в день, ' + Math.round(per / dev) + ' ₽ за устройство'
        : LONG[k] + ' за ' + rub(per * k) + ', экономия ' + rub((m - per) * k);
      if (!reduce) b.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: EASE });
    });
  }
  $$('.period button').forEach(function (b) { b.addEventListener('click', function () { setPeriod(Number(b.dataset.k)); }); });
  setPeriod(1);

  /* Все приложения сразу: плитки загораются по очереди */
  var apps = $('[data-apps]');
  $$('.tile', apps).forEach(function (r, i) { r.style.setProperty('--n', i); });
  whenShown(apps, function () { apps.classList.add('lit'); });

  /* ---------- Скачать: шаги как на странице «Астралайн» ----------
     Только скачивание и установка. Если магазин пишет «недоступно в вашей стране», шаги ведут через смену страны
     или запасной путь файлом. Страну магазина и короткий адрес для ТВ задаёт config.js. */
  var C = CFG.storeCountry || 'Россия';
  var OTHER = 'Казахстан'; // пример чужой страны аккаунта на экранах шагов
  var TVURL = CFG.tvShort || 'stepvpn.ru/tv';
  var APPIC = '<span class="appic">' + MARK + '</span>';
  var back = function (t) { return '<div class="tb">' + ic('i-arrow', 'flip') + t + '</div>'; };
  var chk = ic('i-check');
  function cells(rows) {
    return '<div class="grp">' + rows.map(function (r) {
      return '<div class="cell' + (r[2] ? ' ' + r[2] : '') + '"><span>' + r[0] + (r[3] ? '<small>' + r[3] + '</small>' : '') + '</span>' + (r[1] ? '<span class="r">' + r[1] + '</span>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function alertBox(t, x, btns) { return '<div class="scrim"><div class="alert"><b>' + t + '</b><span>' + x + '</span><div class="ab">' + btns + '</div></div></div>'; }
  function store(o, btn, extra) {
    var ios = o.ios, tv = o.dev === 'tv';
    return back(ios ? 'Поиск' : tv ? 'Google Play' : 'StepVPN') +
      '<div class="row">' + APPIC + '<div style="flex:1"><div class="ttl">StepVPN</div><div class="sub">VPN, который не нужно выключать</div>' +
      (ios && btn ? '<span class="get tap">' + btn + '</span>' : '') + '</div>' + (tv && btn ? '<span class="pill focus tap">' + btn + '</span>' : '') + '</div>' +
      '<div class="meta"><div><b>Утилиты</b>категория</div><div><b>RU</b>язык</div></div>' +
      (!ios && !tv && btn ? '<span class="pill tap">' + btn + '</span>' : '') + (extra || '') +
      '<div class="shots"><span class="shot"></span><span class="shot"></span><span class="shot"></span></div>';
  }
  function site(o, label, file) {
    return '<div class="url">' + ic('i-lock') + 'stepvpn.ru</div><div class="center">' + APPIC + '<div class="ttl">StepVPN для ' + label + '</div><span class="pill dark tap">' + ic('i-down') + 'Скачать</span>' +
      (file ? '<div class="file"><span class="fi">' + ic('i-down') + '</span><div style="flex:1;text-align:left"><div class="ttl" style="font-size:12px">' + file + '</div><div class="bar"><i></i></div></div></div>' : '') + '</div>';
  }

  var SCR = {
    /* App Store */
    as: function (o) { return store(o, 'Загрузить'); },
    asOpen: function (o) { return store(o, 'Открыть'); },
    asNa: function (o) { return store(o, 'Загрузить') + alertBox('Приложение недоступно', 'Это приложение сейчас недоступно в вашей стране или регионе.', '<u>ОК</u>'); },
    iosAcc: function () { return back('Назад') + '<h6>Учётная запись</h6>' + cells([['Аккаунт Apple', 'anna@mail.ru'], ['Страна или регион', OTHER + ' ' + ic('i-arrow'), 'hl tap'], ['Платёжная информация', ic('i-arrow')]]) + cells([['Подписки', ic('i-arrow')], ['История покупок', ic('i-arrow')]]); },
    iosCheck: function () { return back('Назад') + '<h6>Перед сменой</h6>' + cells([['Баланс аккаунта', '0 ₽ ' + chk, 'good'], ['Подписки', 'нет активных ' + chk, 'good'], ['Семейный доступ', 'не участвую ' + chk, 'good']]) + '<p class="note">Если что-то из этого есть, Apple не даст сменить страну, пока это не закончится.</p>'; },
    iosCountry: function () { return back('Отменить') + '<h6>Страна или регион</h6><div class="search">' + ic('i-globe') + C + '</div>' + cells([[C, chk, 'hl tap good']]) + '<p class="note">Потом Apple попросит адрес и телефон в этой стране.</p>'; },
    iosPay: function () { return back('Назад') + '<h6>Способ оплаты</h6>' + cells([['Карта', '', 'dim'], ['Счёт мобильного телефона', '', 'dim'], ['Нет', chk, 'hl tap good']]) + '<p class="note">Для скачивания карта не нужна.</p>'; },
    /* Google Play */
    gp: function (o) { return store(o, 'Установить'); },
    gpNa: function (o) { return store(o, '', '<div class="warn">Это приложение недоступно в вашей стране.</div>'); },
    gpSet: function () { return back('Настройки') + '<h6>Настройки аккаунта и устройства</h6>' + cells([['Язык', '', '', 'Русский'], ['Страна и профили', ic('i-arrow'), 'hl tap', OTHER], ['Тема', '', '', 'Как в системе']]); },
    gpCountry: function () { return back('Страна и профили') + '<h6>Страна и профили</h6>' + cells([[OTHER, '', '', 'Текущая страна'], [C, ic('i-arrow'), 'hl tap', 'Перейти в Google Play для этой страны']]) + '<p class="note">Сменить страну можно раз в год.</p>'; },
    /* Файл APK */
    apkSite: function (o) { return site(o, 'Android', 'StepVPN.apk'); },
    apkOpen: function () { return '<div class="notif tap"><span class="fi">' + ic('i-down') + '</span><div><b>StepVPN.apk</b><small>Скачивание завершено. Нажмите, чтобы открыть</small></div></div><div class="lines" style="opacity:.5;margin-top:auto"><i></i><i></i><i></i></div>'; },
    apkPerm: function () { return back('Неизвестные приложения') + '<h6>Браузер</h6>' + cells([['Разрешить из этого источника', '<span class="sw"></span>', 'hl tap', 'Можно выключить после установки']]) + '<p class="note">Android спрашивает об этом один раз для каждого браузера.</p>'; },
    apkInstall: function () { return '<div class="lines" style="opacity:.4"><i></i><i></i></div>' + alertBox(APPIC.replace('appic', 'appic sm') + 'StepVPN', 'Установить это приложение?', '<u>Отмена</u><u class="tap">Установить</u>'); },
    apkProtect: function () { return alertBox('Заблокировано Play Защитой', 'Разработчик приложения неизвестен Google. Проверьте, что файл скачан с stepvpn.ru.', '<u class="tap">Всё равно установить</u><u>ОК</u>'); },
    apkDone: function () { return '<div class="center">' + APPIC + '<div class="ttl">Приложение установлено</div></div><div class="ab2"><span class="pill ghost">Готово</span><span class="pill tap">Открыть</span></div>'; },
    /* Windows */
    winSite: function (o) { return site(o, 'Windows'); },
    winFile: function () { return '<div class="dlpop"><b>Загрузки</b><div class="file"><span class="fi">' + ic('i-down') + '</span><div style="flex:1"><div class="ttl" style="font-size:12px">StepVPN-Setup.exe</div><div class="sub tap" style="display:inline-block">Открыть файл</div></div></div></div><div class="lines" style="opacity:.4;margin-top:auto"><i></i><i></i></div>'; },
    smartscreen: function () { return '<div class="ss"><h4>Система Windows защитила ваш компьютер</h4><div>Фильтр SmartScreen предотвратил запуск неопознанного приложения.</div><div class="lnk">Подробнее</div><div style="opacity:.85">Приложение: StepVPN-Setup.exe</div><div class="bb"><span class="on tap">Выполнить в любом случае</span><span>Не выполнять</span></div></div>'; },
    uac: function () { return '<div class="uac"><div class="uh">Контроль учётных записей</div><div class="ub"><b>Разрешить этому приложению вносить изменения на вашем устройстве?</b><div class="row">' + APPIC.replace('appic', 'appic sm') + '<span>StepVPN Setup</span></div><div class="bb"><span class="on tap">Да</span><span>Нет</span></div></div></div>'; },
    installer: function () { return '<div class="center">' + APPIC + '<div class="ttl">Установка StepVPN</div><div class="sub">Программа появится в меню «Пуск» и у часов</div><div class="bar" style="width:70%"><i></i></div><span class="pill tap">Установить</span></div>'; },
    /* Mac */
    macSite: function (o) { return site(o, 'Mac', 'StepVPN.dmg'); },
    drag: function () { return '<div class="drag"><span class="mv">' + APPIC + '</span><span class="arr">' + ic('i-arrow') + '</span><span class="fold">Программы</span></div><div class="sub" style="text-align:center">Перетащите значок в папку «Программы»</div>'; },
    macOpen: function () { return '<div class="lines" style="opacity:.4"><i></i><i></i></div>' + alertBox('«StepVPN» — программа из интернета', 'Вы действительно хотите открыть её? Apple проверила её на вредоносное ПО.', '<u>Отменить</u><u class="tap">Открыть</u>'); },
    gkWarn: function () { return '<div class="lines" style="opacity:.4"><i></i><i></i></div>' + alertBox('Не удаётся открыть «StepVPN»', 'Apple не может проверить, что в программе нет вредоносного ПО.', '<u class="tap">Готово</u><u>Переместить в Корзину</u>'); },
    gatekeeper: function () { return '<div class="ttl">Конфиденциальность и безопасность</div><div class="lines"><i></i><i></i></div><div class="dlg" style="margin:6px 0 auto"><div>Программа «StepVPN» заблокирована, так как её разработчик не проверен.</div><div class="btns"><span class="pill tap">Всё равно открыть</span></div></div>'; },
    /* Android TV */
    tvGp: function (o) { return store(o, 'Установить'); },
    tvNa: function (o) { return store(o, '', '<div class="warn">Это приложение недоступно в вашей стране.</div>'); },
    tvDl: function () { return back('Google Play') + '<div class="row"><span class="appic dl">' + ic('i-down') + '</span><div style="flex:1"><div class="ttl">Downloader</div><div class="sub">Скачивание файлов на телевизор</div></div><span class="pill focus tap">Установить</span></div><div class="shots"><span class="shot"></span><span class="shot"></span><span class="shot"></span></div>'; },
    tvPerm: function () { return back('Неизвестные источники') + cells([['Downloader', '<span class="sw"></span>', 'hl tap focus'], ['Браузер', '<span class="sw off"></span>']]) + '<p class="note">Разрешение можно выключить после установки.</p>'; },
    tvCode: function () { return '<div class="tvcode"><div class="sub">Введите адрес или код</div><div class="field">' + TVURL + '<i class="caret"></i></div><span class="pill focus tap">Go</span></div>'; },
    tvInstall: function () { return '<div class="lines" style="opacity:.3"><i></i><i></i></div>' + alertBox('StepVPN', 'Установить это приложение?', '<u>Отмена</u><u class="tap focus">Установить</u>'); }
  };
  var NOBAR = { smartscreen: 1, uac: 1 };

  var na = ' <a class="inl" href="#download" data-pick="apk">Шаги для файла APK</a>';
  var PL = {
    appstore: {
      dev: 'phone', ios: true, link: 'appstore', name: 'App Store', mark: 'b-apple', act: 'Открыть в', na: 1,
      steps: [
        { s: 'as', t: 'Откройте App Store', d: 'Нажмите «Открыть в App Store» выше, откроется страница StepVPN. Нажмите «Загрузить».' },
        { s: 'asNa', t: 'Пишет, что недоступно?', d: 'Значит, у Аккаунта Apple выбрана другая страна. StepVPN есть в App Store страны «' + C + '», поэтому в аккаунте должна стоять она.' },
        { s: 'iosAcc', t: 'Посмотрите страну аккаунта', d: 'Страна указана в строке «Страна или регион». Если там уже «' + C + '», смена не нужна.', c: ['Настройки', 'ваше имя', 'Медиаматериалы и покупки', 'Просмотреть'] },
        { s: 'iosCheck', t: 'Что проверить перед сменой', d: 'Apple просит потратить остаток на балансе и дождаться конца подписок, которые мешают смене. Участникам «Семейного доступа» сменить страну бывает нельзя.' },
        { s: 'iosCountry', t: 'Выберите «' + C + '»', d: 'Нажмите «Изменить страну или регион», выберите «' + C + '» и примите условия Apple. Покупки, которые уже есть на iPhone, останутся.' },
        { s: 'iosPay', t: 'Карту можно не привязывать', d: 'Если Apple спросит способ оплаты, выберите «Нет». Скачать StepVPN можно без карты.' },
        { s: 'asOpen', t: 'Готово', d: 'Снова нажмите «Открыть в App Store». Теперь там будет кнопка «Загрузить».' }
      ]
    },
    play: {
      dev: 'phone', link: 'play', name: 'Google Play', mark: 'b-play', act: 'Открыть в', na: 1,
      steps: [
        { s: 'gp', t: 'Откройте Google Play', d: 'Нажмите «Открыть в Google Play» выше, затем «Установить».' },
        { s: 'gpNa', t: 'Пишет, что недоступно?', d: 'Значит, в профиле Google Play стоит другая страна. StepVPN опубликован в Google Play страны «' + C + '», поэтому в профиле должна стоять она.' },
        { s: 'gpSet', t: 'Найдите страну профиля', d: 'Здесь видно, какая страна выбрана сейчас.', c: ['Google Play', 'значок профиля', 'Настройки', 'Общие', 'Настройки аккаунта и устройства', 'Страна и профили'] },
        { s: 'gpCountry', t: 'Выберите «' + C + '»', d: 'Google разрешает менять страну раз в год и только когда вы в этой стране. Магазин обновится не сразу.' },
        { s: 'apkSite', t: 'Не меняется? Есть файл APK', d: 'Поставьте StepVPN файлом: страна для этого не нужна.' + na }
      ]
    },
    apk: {
      dev: 'phone', link: 'apk', name: 'APK', mark: 'i-down', act: 'Скачать', file: 'StepVPN.apk',
      steps: [
        { s: 'apkSite', t: 'Скачайте файл', d: 'Нажмите «Скачать APK» выше. Файл StepVPN.apk попадёт в «Загрузки». Подходит для любого телефона на Android, страна не важна.' },
        { s: 'apkOpen', t: 'Откройте файл', d: 'Нажмите на уведомление о загрузке или найдите файл в приложении «Файлы», папка «Загрузки».' },
        { s: 'apkPerm', t: 'Разрешите установку', d: 'Android один раз спросит, можно ли ставить приложения из браузера. Включите «Разрешить из этого источника» и вернитесь назад.' },
        { s: 'apkInstall', t: 'Нажмите «Установить»', d: 'Установка займёт несколько секунд.' },
        { s: 'apkProtect', t: 'Предупредила Play Защита?', d: 'Так бывает с приложениями не из Google Play. Нажмите «Подробнее», затем «Всё равно установить».', c: ['Подробнее', 'Всё равно установить'] },
        { s: 'apkDone', t: 'Готово', d: 'Нажмите «Открыть». Значок StepVPN появится на главном экране.' }
      ]
    },
    windows: {
      dev: 'win', link: 'windows', name: 'Windows', mark: 'b-win', act: 'Скачать для', file: 'StepVPN-Setup.exe',
      steps: [
        { s: 'winSite', t: 'Скачайте установщик', d: 'Нажмите «Скачать для Windows» выше. Подходит для Windows 10 и 11.' },
        { s: 'winFile', t: 'Откройте файл', d: 'В браузере откройте «Загрузки» и нажмите на StepVPN-Setup.exe.' },
        { s: 'smartscreen', t: 'Появилось синее окно?', d: 'Это фильтр SmartScreen, он так встречает новые программы. Нажмите «Подробнее», затем «Выполнить в любом случае».', c: ['Подробнее', 'Выполнить в любом случае'] },
        { s: 'uac', t: 'Разрешите изменения', d: 'Windows спросит, разрешить ли программе вносить изменения. Нажмите «Да»: без этого VPN не сможет создать сетевое подключение.' },
        { s: 'installer', t: 'Нажмите «Установить»', d: 'Через минуту StepVPN появится в меню «Пуск» и у часов.' }
      ]
    },
    mac: {
      dev: 'mac', link: 'mac', name: 'Mac', mark: 'b-apple', act: 'Скачать для', file: 'StepVPN.dmg',
      steps: [
        { s: 'macSite', t: 'Скачайте StepVPN.dmg', d: 'Нажмите «Скачать для Mac» выше. Файл попадёт в «Загрузки».' },
        { s: 'drag', t: 'Перетащите в «Программы»', d: 'Откройте StepVPN.dmg и перетащите значок StepVPN на папку «Программы» в том же окне.' },
        { s: 'macOpen', t: 'Откройте StepVPN', d: 'При первом запуске Mac спросит, открыть ли программу из интернета. Нажмите «Открыть»: StepVPN проверен Apple.' }
      ]
    },
    tv: {
      dev: 'tv', link: 'tv', name: 'Android TV', mark: 'b-play', act: 'Открыть в Google Play для', label: 'Google Play на ТВ', na: 1,
      steps: [
        { s: 'tvGp', t: 'Найдите StepVPN в Google Play', d: 'Откройте Google Play на телевизоре или приставке и найдите StepVPN голосом или поиском. Нажмите «Установить».' },
        { s: 'tvNa', t: 'Пишет, что недоступно?', d: 'Google Play на телевизоре берёт страну из аккаунта Google. Проще поставить StepVPN файлом, это пара минут.' },
        { s: 'tvDl', t: 'Установите Downloader', d: 'Это бесплатное приложение для скачивания файлов. Найдите его в Google Play на телевизоре.' },
        { s: 'tvPerm', t: 'Разрешите установку', d: 'Включите Downloader в списке неизвестных источников.', c: ['Настройки', 'Приложения', 'Безопасность и ограничения', 'Неизвестные источники'] },
        { s: 'tvCode', t: 'Введите адрес ' + TVURL, d: 'Откройте Downloader, наберите пультом ' + TVURL + ' и нажмите «Go». Файл скачается сам.' },
        { s: 'tvInstall', t: 'Нажмите «Установить»', d: 'Готово: StepVPN появится в списке приложений телевизора.' }
      ]
    }
  };

  function frame(p, key) {
    var o = { dev: p.dev, ios: !!p.ios };
    if (p.dev === 'phone') return '<div class="dev phone' + (p.ios ? '' : ' and') + '"><span class="cut"></span><div class="scr"><div class="sc">' + SCR[key](o) + '</div></div></div>';
    if (p.dev === 'tv') return '<div class="dev tv"><div class="scr"><div class="sc">' + SCR[key](o) + '</div></div></div>';
    var bar = NOBAR[key] ? '' : (p.dev === 'mac' ? '<div class="wbar mbar"><i></i><i></i><i></i><span style="margin:auto">StepVPN</span></div>' : '<div class="wbar"><span>StepVPN</span><span style="margin-left:auto">—&nbsp;&nbsp;▢&nbsp;&nbsp;✕</span></div>');
    return '<div class="dev win"><div class="scr"><div class="sc">' + bar + SCR[key](o) + '</div></div></div>';
  }

  function guessPlat() {
    var ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/.test(ua)) return 'appstore';
    if (/Android/.test(ua)) return /TV|AFT|BRAVIA|SMART-TV/i.test(ua) ? 'tv' : 'play';
    if (/Macintosh/.test(ua)) return 'mac';
    if (/Windows/.test(ua)) return 'windows';
    return 'play';
  }
  var plat = PL[location.hash.slice(1)] ? location.hash.slice(1) : guessPlat();
  var step = 0, shownPlat = '';
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var crumbs = function (c) { return c ? '<div class="crumbs">' + c.map(function (x) { return '<span>' + x + '</span>'; }).join(ic('i-arrow')) + '</div>' : ''; };

  function renderDl(dir) {
    var P = PL[plat], list = P.steps, cur = list[step];
    $$('.plat').forEach(function (b) {
      var on = b.dataset.plat === plat;
      b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1;
    });
    // Кнопка: ссылка из config.js или «Скоро»; у магазинов — переход к шагам «Пишет, что недоступно?»
    var D = $('#dlDirect');
    if (shownPlat !== plat) {
      var url = CFG[P.link], label = P.label || P.act + ' ' + P.name;
      D.innerHTML = (url
        ? '<a class="direct-btn" href="' + esc(url) + '" rel="noopener"><span class="mk">' + ic(P.mark) + '</span><span><small>' + (P.file ? 'Файл ' + P.file : 'Сразу в магазин') + '</small><b>' + label + '</b></span>' + ic('i-arrow', 'go') + '</a>'
        : '<span class="direct-btn soon" aria-disabled="true"><span class="mk">' + ic(P.mark) + '</span><span><small>Готовим публикацию</small><b>' + label + '</b></span><span class="badge">Скоро</span></span>') +
        (P.na ? '<a class="direct-help" href="#dlSteps" data-na><span class="hi">' + ic('i-arrow') + '</span><span><b>Пишет «недоступно в вашей стране»?</b><small>Покажем по шагам, что сделать</small></span></a>' : '');
      if (shownPlat && !reduce) $$('#dlDirect > *').forEach(function (n, i) { n.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 440, delay: i * 60, easing: EASE, fill: 'backwards' }); });
    }
    // Список шагов: текущий раскрыт, пройденные с галочкой
    $('#dlList').innerHTML = list.map(function (s, i) {
      return '<li class="' + (i === step ? 'on' : i < step ? 'done' : '') + '" data-i="' + i + '" tabindex="0" role="button" aria-expanded="' + (i === step) + '"><span class="n">' + (i < step ? ic('i-check') : i + 1) + '</span><h3>' + s.t + '</h3><div class="more"><div><p>' + s.d + '</p>' + crumbs(s.c) + '</div></div></li>';
    }).join('');
    $('#dlCap').innerHTML = '<small>Шаг ' + (step + 1) + ' из ' + list.length + '</small><h3>' + cur.t + '</h3><p>' + cur.d + '</p>';
    // Экран устройства: новое устройство «вырастает», новый шаг въезжает сбоку
    var stage = $('#dlStage'), changed = shownPlat !== plat;
    stage.innerHTML = frame(P, cur.s);
    if (dir !== undefined && !reduce) {
      if (changed) stage.firstChild.animate([{ opacity: 0, transform: 'translateY(18px) scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 520, easing: EASE });
      else $('.sc', stage).animate([{ opacity: 0, transform: 'translateX(' + (dir < 0 ? -24 : 24) + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 440, easing: EASE });
    }
    shownPlat = plat;
    $('#dlCount').textContent = 'Шаг ' + (step + 1) + ' из ' + list.length;
    $('#dlPrev').disabled = step === 0;
    var last = step === list.length - 1;
    $('#dlNext').innerHTML = (last ? 'Сначала' : 'Дальше') + ' ' + ic(last ? 'i-refresh' : 'i-arrow');
  }
  function pickPlat(p) { if (p === plat) return; plat = p; step = 0; renderDl(1); history.replaceState(null, '', '#' + p); }
  $$('.plat').forEach(function (b) { b.addEventListener('click', function () { pickPlat(b.dataset.plat); }); });
  $('.plats').addEventListener('keydown', function (e) {
    var keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!keys[e.key]) return;
    e.preventDefault();
    var bs = $$('.plat'), i = bs.findIndex(function (b) { return b.dataset.plat === plat; });
    var n = bs[(i + keys[e.key] + bs.length) % bs.length];
    pickPlat(n.dataset.plat); n.focus();
  });
  function goStep(i) { var d = i - step; if (!d) return; step = i; renderDl(d); }
  $('#dlList').addEventListener('click', function (e) { if (e.target.closest('[data-pick]')) return; var li = e.target.closest('li'); if (li) goStep(Number(li.dataset.i)); });
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-pick]');
    if (a) { e.preventDefault(); pickPlat(a.dataset.pick); var st = $('.plats'); if (st.getBoundingClientRect().top < 0) glide(st); return; }
    if (e.target.closest('[data-na]')) { e.preventDefault(); goStep(1); glide($('#dlSteps')); }
  });
  $('#dlList').addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var li = e.target.closest('li'); if (!li) return;
    e.preventDefault(); goStep(Number(li.dataset.i));
    var again = $('#dlList li[data-i="' + li.dataset.i + '"]'); again && again.focus();
  });
  $('#dlPrev').addEventListener('click', function () { if (step > 0) goStep(step - 1); });
  $('#dlNext').addEventListener('click', function () { var n = PL[plat].steps.length; if (step === n - 1) { step = 0; renderDl(-1); } else goStep(step + 1); });
  // свайп по экрану устройства на телефоне
  (function () {
    var x0 = null, st = $('#dlStage');
    st.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    st.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) < 40) return;
      var n = PL[plat].steps.length;
      if (dx < 0 && step < n - 1) goStep(step + 1); else if (dx > 0 && step > 0) goStep(step - 1);
    });
  })();
  renderDl();
  addEventListener('hashchange', function () {
    var h = location.hash.slice(1);
    if (PL[h]) { pickPlat(h); glide($('#download'), ARRIVE.download); }
  });
  if (PL[location.hash.slice(1)]) setTimeout(function () { glide($('#download')); }, 60);

  /* ---------- Помощь: плавное раскрытие ответов ---------- */
  $$('.faq details').forEach(function (d) {
    var s = $('summary', d);
    s.addEventListener('click', function (e) {
      e.preventDefault();
      if (reduce) { d.open = !d.open; return; }
      if (d.open) {
        d.classList.add('closing');
        setTimeout(function () { d.open = false; d.classList.remove('closing'); }, 380);
      } else {
        d.classList.add('opening'); d.open = true;
        requestAnimationFrame(function () { requestAnimationFrame(function () { d.classList.remove('opening'); }); });
      }
    });
  });

  var bot = $('#botLink');
  if (CFG.bot) { bot.href = CFG.bot; bot.rel = 'noopener'; }
  else { bot.textContent = 'Скоро'; bot.setAttribute('aria-disabled', 'true'); bot.removeAttribute('href'); }
  // Футер: поддержка и почта из config.js; пустые строки прячутся
  $$('[data-bot]').forEach(function (a) { if (CFG.bot) { a.href = CFG.bot; a.rel = 'noopener'; } else { a.removeAttribute('href'); a.setAttribute('aria-disabled', 'true'); var s = document.createElement('span'); s.className = 'soon'; s.textContent = 'скоро'; a.appendChild(s); } });
  $$('[data-mail]').forEach(function (a) { if (CFG.email) { a.href = 'mailto:' + CFG.email; a.lastChild.textContent = CFG.email; } else a.closest('li').remove(); });
  $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
})();
