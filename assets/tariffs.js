/* StepVPN — блок тарифов: главная и контакты (кнопка ведёт в кабинет к оплате) и страница тарифов в кабинете.
   Вёрстка — концепт v3 (tariffs-site). Цены, сроки, число устройств и пробный период — только из GET billing/config,
   на странице ничего не зашито: итог, скидка, выгода и цена за устройство считаются из ответа сервера.
   Подписи ролей («Для себя» и т.д.) — только оформление: по коду тарифа; неизвестный код рисуется без иллюстрации. */
(function () {
  'use strict';
  var A = window.StepAPI;
  var cfgPromise = null;

  function config(force) {
    if (!cfgPromise || force) {
      cfgPromise = A.call('billing/config', { auth: false }).then(function (c) {
        if (!c || !Array.isArray(c.plans) || !c.plans.length) throw { code: 'shape', message: 'Тарифы сейчас не загрузились.' };
        return c;
      });
      cfgPromise.catch(function () { cfgPromise = null; });
    }
    return cfgPromise;
  }

  var POPULAR = 'family';
  var UNIT = { 1: 'месяц', 3: 'месяца', 6: 'месяцев', 12: 'месяцев' };
  var ICON = function (id) { return '<svg class="ic" aria-hidden="true"><use href="#' + id + '"/></svg>'; };
  var PLUS = '<svg class="ic" viewBox="0 0 256 256" aria-hidden="true"><path d="M224 128a8 8 0 0 1-8 8h-80v80a8 8 0 0 1-16 0v-80H40a8 8 0 0 1 0-16h80V40a8 8 0 0 1 16 0v80h80a8 8 0 0 1 8 8Z"/></svg>';
  var ART_HEAD = '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">';

  /* Иллюстрации ролей: линия currentColor + мятный акцент */
  var ART = {
    self: ART_HEAD + '<circle cx="32" cy="22" r="9"/><path d="M14 54c1.5-11.5 8.5-17 18-17s16.5 5.5 18 17"/><rect class="ac" x="40" y="4" width="12" height="9" rx="2.5" fill="#5BE3A0" stroke="none"/></svg>',
    family: ART_HEAD + '<circle cx="20" cy="20" r="7"/><circle cx="44" cy="20" r="7"/><path d="M6 46c.8-8.5 6-13 14-13 4 0 7 1.2 9 3.5"/><path d="M58 46c-.8-8.5-6-13-14-13-4 0-7 1.2-9 3.5"/><circle class="ac" cx="32" cy="38" r="5" fill="#5BE3A0" stroke="none"/><path d="M22 58c.5-7 4.5-11 10-11s9.500 4 10 11"/></svg>',
    bigfamily: ART_HEAD + '<path d="M8 30 32 9l24 21"/><path d="M13 26v30h38V26"/><rect class="ac" x="26" y="40" width="12" height="16" rx="2.5" fill="#5BE3A0" stroke="none"/></svg>'
  };
  /* Подписи и «что входит» — оформление тарифов по коду; цифры внутри считаются из конфигурации */
  var INFO = {
    self: { role: 'Один человек', who: 'Вам одному: телефон, ноутбук и телевизор.' },
    family: { role: 'Семья', who: 'Двое взрослых и дети: у каждого свой телефон, плюс общий ноутбук и ТВ.' },
    bigfamily: { role: 'Дом или компания', who: 'Родители, дети, бабушки, дача и гости. Или маленький коллектив.' }
  };

  function isFree(tr) { return !(tr.card && !tr.free); }
  function nf(n) { return Math.round(n).toLocaleString('ru-RU').replace(/\u00a0/g, '\u2009'); }
  function rub(n) { return nf(n) + '\u00a0₽'; }
  function devWord(n) { return n + '\u00a0' + (n % 10 === 1 && n % 100 !== 11 ? 'устройство' : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) ? 'устройства' : 'устройств'); }
  /* после «до» — родительный падеж: «до 3 устройств», «до 21 устройства» */
  function upTo(n) { return n + '\u00a0' + (n % 10 === 1 && n % 100 !== 11 ? 'устройства' : 'устройств'); }
  function addMonths(d, n) { var x = new Date(d.getTime()), day = x.getDate(); x.setDate(1); x.setMonth(x.getMonth() + n); x.setDate(Math.min(day, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); return x; }
  function longDate(d) { return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }); }
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;

  function tween(el, to) {
    var from = Number(el.dataset.v) || 0; el.dataset.v = to;
    if (reduce || !el.isConnected || from === to) { el.textContent = nf(to); return; }
    var t0 = performance.now(), D = 520; cancelAnimationFrame(el._r);
    (function step(t) {
      var k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 3);
      el.textContent = nf(from + (to - from) * e);
      if (k < 1) el._r = requestAnimationFrame(step);
    })(t0);
  }

  /* opts.mode: 'home' — кнопка-ссылка в кабинет; 'pick' — страница тарифов в кабинете, кнопка вызывает opts.onPay(plan, months).
     opts.page — таблица сравнения, «Платить спокойно» и вопросы (страница в кабинете). */
  function mount(root, opts) {
    opts = opts || {};
    var pick = opts.mode === 'pick';
    var st = { months: opts.months || 0, plan: opts.plan || '', cfg: null, active: !!opts.active };
    root.classList.add('tf');
    root.setAttribute('aria-busy', 'true');
    root.innerHTML = skeleton();

    function trial() { var tr = st.cfg && st.cfg.trial || {}; return (tr.days && tr.available !== false) ? tr : null; }
    function planList() { return st.cfg.plans; }
    function monthsList() {
      var cfg = st.cfg;
      return (cfg.months || [1, 3, 6, 12]).filter(function (m) { return planList().some(function (p) { return p.prices && p.prices[String(m)] > 0; }); });
    }
    function priceOf(p, m) {
      var x = A.price(p, m, 0);
      if (!x) return null;
      x.perDev = p.devices ? x.pay / m / p.devices : 0;
      return x;
    }
    function maxOff(m) { return planList().reduce(function (a, p) { var x = A.price(p, m, 0); return Math.max(a, x ? x.off : 0); }, 0); }

    function periodHTML(ms) {
      var h = '<div class="tf-period" role="radiogroup" aria-label="Срок подписки" data-period data-i="' + ms.indexOf(st.months) + '" style="--n:' + ms.length + '"><i class="tf-thumb" aria-hidden="true"></i>';
      ms.forEach(function (m) {
        var o = maxOff(m);
        h += '<button type="button" role="radio" aria-checked="' + (m === st.months) + '" data-m="' + m + '">' +
          (m === 12 ? '<span class="tf-best">Выгоднее всего</span>' : '') +
          '<b>' + m + '</b><span class="u">' + (UNIT[m] || 'мес.') + '</span><em class="off' + (o ? '' : ' none') + '">' + (o ? '−' + o + '%' : 'без скидки') + '</em></button>';
      });
      return h + '</div>';
    }

    function cardHTML(p, i, ms) {
      var info = INFO[p.code] || {}, pop = p.code === POPULAR, base = i > 0 ? planList()[i - 1] : null;
      var feats = [];
      if (base) {
        feats.push('До ' + upTo(p.devices) + ' — ' + (p.devices >= base.devices * 2 ? 'вдвое больше' : 'больше, чем у «' + A.esc(base.title) + '»'));
        feats.push('Один аккаунт на всех, без отдельных подписок');
        feats.push('Общий кабинет: видно все устройства, лишнее можно убрать');
        feats.push('<span data-cheaper="' + A.esc(p.code) + '"></span>');
      } else {
        feats = ['До ' + upTo(p.devices) + ' одновременно', 'США, YouTube и Россия — каждый сайт идёт своим путём', 'Банки и Госуслуги работают без отключения VPN',
          'Нейросети (Claude, Antigravity, ChatGPT) без капчи', 'Приложения для iPhone, Android, Windows, Mac и ТВ', 'Поддержка в Telegram'];
      }
      var cta = pick
        ? '<button type="button" class="tf-cta" data-buy="' + A.esc(p.code) + '">Оплатить <span class="amt"><span data-num="pay" data-p="' + A.esc(p.code) + '">0</span>\u00a0₽</span></button>'
        : '<a class="tf-cta" href="' + (opts.accountHref || 'account/') + '#to=pay&amp;plan=' + encodeURIComponent(p.code) + '&amp;months=' + st.months + '" data-buy="' + A.esc(p.code) + '">Оплатить <span class="amt"><span data-num="pay" data-p="' + A.esc(p.code) + '">0</span>\u00a0₽</span></a>';
      var tr = trial();
      return '<article class="tf-card' + (pop ? ' pop' : '') + '" data-card="' + A.esc(p.code) + '">' +
        (pop ? '<span class="tf-ribbon">' + ICON('i-sparkle') + 'Популярный</span>' : '') +
        '<header><span class="tf-art" aria-hidden="true">' + (ART[p.code] || ART.self) + '</span><div><h3>' + A.esc(p.title) + '</h3><p class="role">' + (info.role ? info.role + ' · ' : '') + 'до ' + upTo(p.devices) + '</p></div></header>' +
        (info.who ? '<p class="tf-who"><span>Кому подходит</span>' + info.who + '</p>' : '') +
        '<div class="tf-price"><b data-num="perMonth" data-p="' + A.esc(p.code) + '">0</b><span>₽ в месяц</span></div>' +
        '<p class="tf-tot"><span data-tot="' + A.esc(p.code) + '"></span> <s data-full="' + A.esc(p.code) + '"></s></p>' +
        '<p class="tf-save" data-savewrap="' + A.esc(p.code) + '">' + ICON('i-tag') + '<span data-save="' + A.esc(p.code) + '"></span></p>' +
        '<p class="tf-dev">' + ICON('i-devices') + '<span>≈ <b data-num="perDev" data-p="' + A.esc(p.code) + '">0</b> ₽ за устройство в месяц</span></p>' +
        '<div class="tf-sep"></div>' +
        (base ? '<p class="tf-base">' + PLUS + 'Всё из «' + A.esc(base.title) + '» и ещё:</p>' : '<p class="tf-base first">Что входит:</p>') +
        '<ul class="tf-list' + (base ? ' add' : '') + '">' + feats.map(function (t) { return '<li>' + (base ? PLUS : ICON('i-check')) + '<span>' + t + '</span></li>'; }).join('') + '</ul>' +
        cta +
        '<p class="tf-fine">' + (tr && isFree(tr) ? tr.days + ' дней бесплатно · ' : '') + 'автопродление отключается в один клик</p></article>';
    }

    function tableHTML() {
      var ck = '<span class="y">' + ICON('i-check') + '</span>', list = planList();
      function row(label, cells, cls) { return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><th scope="row">' + label + '</th>' + cells.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }
      var all = function () { return list.map(function () { return ck; }); };
      var h = '<div class="tf-tablewrap"><table class="tf-table"><thead><tr><th></th>' + list.map(function (p) { return '<th scope="col"' + (p.code === POPULAR ? ' class="pop"' : '') + '>' + A.esc(p.title) + '</th>'; }).join('') + '</tr></thead><tbody>';
      h += row('Устройств', list.map(function (p) { return '<b>' + p.devices + '</b>'; }));
      h += row('Цена в месяц', list.map(function (p) { return '<b data-t="perMonth" data-p="' + A.esc(p.code) + '"></b>'; }));
      h += row('За одно устройство', list.map(function (p) { return '<b class="g" data-t="perDev" data-p="' + A.esc(p.code) + '"></b>'; }), 'hl');
      h += row('Три пути: США, YouTube, Россия', all());
      h += row('Банки и Госуслуги', all());
      h += row('Нейросети (Claude, Antigravity, ChatGPT)', all());
      h += row('Все платформы и ТВ', all());
      h += row('Поддержка в Telegram', all());
      return h + '</tbody></table></div>';
    }

    function extrasHTML() {
      var tr = trial(), free = tr && isFree(tr);
      var trust = [
        ['i-card', 'Карта и СБП', 'Картой любого банка или через Систему быстрых платежей. Данные карты мы не видим — платёж проводит платёжный сервис.'],
        ['i-refresh', 'Отмена в один клик', 'Автопродление отключается в кабинете одной кнопкой. Мы не спишем деньги, о которых вы не знаете.']
      ];
      if (tr) trust.push(['i-sparkle', tr.days + ' дней бесплатно', free ? 'Сначала попробуйте на своих устройствах. Не понравится — просто не оплачивайте.' : 'Пробный период оформляется в приложении StepVPN. Условия приложение покажет до подтверждения.']);
      trust.push(['i-chat', 'Поддержка в Telegram', 'Пишите в чат: поможем настроить и разобраться, если что-то не открывается.']);
      var faq = [
        ['Чем отличаются тарифы?', 'Набор возможностей одинаковый — американский, российский и прямой путь, банки, YouTube и нейросети работают на всех. Различается только число устройств: ' + planList().map(function (p) { return p.devices; }).join(', ') + '. Чем больше устройств, тем ниже цена за каждое.'],
        ['Что считается устройством?', 'Каждый телефон, планшет, компьютер или телевизор, на котором вы вошли в приложение. Лишнее устройство можно убрать в кабинете.']
      ];
      if (tr) faq.push(['Как работают ' + tr.days + ' дней бесплатно?', free ? 'После регистрации подписка включена без оплаты на ' + tr.days + ' дней. Карту привязывать для этого не нужно. Потом доступ закроется, если вы не оплатили тариф.' : 'Пробный период оформляется в приложении StepVPN. Условия приложение покажет до подтверждения.']);
      faq.push(['Можно ли поменять тариф или срок?', 'Да. Выберите нужные тариф и срок и оплатите. Если не уверены, как пересчитается текущая подписка, напишите в поддержку.']);
      faq.push(['Как отключить автопродление?', 'В кабинете, в разделе «Подписка», одним нажатием. Подписка доработает до конца оплаченного срока, дальше деньги не списываются. Автопродление доступно только при оплате картой.']);
      faq.push(['Работает ли VPN с банками и Госуслугами?', 'Да. Российские сайты открываются напрямую, без VPN, поэтому банки и Госуслуги не видят иностранный адрес и не блокируют вход.']);
      return '<section class="tf-sec"><h2>Сравнение тарифов</h2><p class="sub">Цены пересчитаны под выбранный срок.</p>' + tableHTML() + '</section>' +
        '<section class="tf-sec"><h2>Платить спокойно</h2><div class="tf-trust">' + trust.map(function (t) { return '<div class="tf-t"><span class="ic-wrap">' + ICON(t[0]) + '</span><h3>' + t[1] + '</h3><p>' + t[2] + '</p></div>'; }).join('') + '</div></section>' +
        '<section class="tf-sec tf-faq"><h2>Частые вопросы</h2>' + faq.map(function (q, i) { return '<details' + (i === 0 ? ' open' : '') + '><summary><span>' + q[0] + '</span><i></i></summary><div class="a"><p>' + q[1] + '</p></div></details>'; }).join('') + '</section>' +
        '<footer class="tf-foot"><p>Платёж проводит платёжный сервис · Данные карты на сайте не вводятся</p><p>Условия — в <a href="' + (opts.offerHref || 'offer.html') + '#prices">публичной оферте</a></p></footer>';
    }

    /* Компактная строка тарифа для экрана приложения: выбор радиокнопкой, цена в месяц и итог за срок */
    function rowHTML(p) {
      var c = A.esc(p.code), pop = p.code === POPULAR, info = INFO[p.code] || {};
      return '<button type="button" class="tf-row' + (pop ? ' pop' : '') + '" role="radio" aria-checked="false" data-row="' + c + '">' +
        (pop ? '<span class="tf-pill">' + ICON('i-sparkle') + 'Популярный</span>' : '') +
        '<i class="o-radio" aria-hidden="true"></i>' +
        '<span class="tf-rl"><b>' + A.esc(p.title) + '</b></span>' +
        '<span class="tf-pm"><b data-num="perMonth" data-p="' + c + '">0</b><small>₽/мес</small></span>' +
        '<span class="tf-rb"><span class="d">' + ICON('i-devices') + 'до\u00a0' + upTo(p.devices) + '</span>' +
        '<span class="tt"><span data-tot="' + c + '"></span> <s data-full="' + c + '"></s></span></span>' +
        '<span data-savewrap="' + c + '" hidden><span data-save="' + c + '"></span></span></button>';
    }

    function draw() {
      var ms = monthsList();
      if (ms.indexOf(st.months) < 0) st.months = ms[0];
      if (!A.plan(st.cfg, st.plan)) st.plan = A.plan(st.cfg, POPULAR) ? POPULAR : planList()[0].code;
      var h;
      if (opts.compact) h = '<section class="tf-pick"><h2 class="tf-lab">Срок</h2>' + periodHTML(ms) + '<p class="tf-hint" data-hint></p></section>' +
        '<section class="tf-rows" role="radiogroup" aria-label="Тариф"><h2 class="tf-lab">Тариф</h2>' + planList().map(rowHTML).join('') + '</section>';
      else h = '<section class="tf-pick">' + periodHTML(ms) + '<p class="tf-hint" data-hint></p></section>' +
        '<section class="tf-cards" aria-label="Тарифы">' + planList().map(function (p, i) { return cardHTML(p, i, ms); }).join('') + '</section>';
      var tr = trial();
      if (!pick && !opts.compact && tr && opts.trial !== false) {
        h += '<div class="tf-trial">' + ICON('i-sparkle') + '<p><b>' + tr.days + ' дней бесплатно</b>' + (!isFree(tr)
          ? ' — оформляется в приложении StepVPN, до ' + upTo(tr.devices) + '. Условия пробного периода приложение покажет до подтверждения.'
          : ' — сразу после регистрации, до ' + upTo(tr.devices) + '. Карта не нужна, ничего не спишется само.') + '</p>' +
          (opts.trialHref ? '<a class="btn sm ghost" href="' + opts.trialHref + '">Попробовать</a>' : '') + '</div>';
      }
      if (!pick && (st.cfg.pay_ready === false || st.cfg.enabled === false)) {
        h += '<p class="tf-soon" role="note">Оплата на сайте скоро появится. Цены уже действуют — выбрать тариф и посмотреть итог можно в личном кабинете.</p>';
      }
      if (opts.page) h += extrasHTML();
      root.innerHTML = h;
      root.removeAttribute('aria-busy');
      paint(true);
      thumb();
      if (opts.onChange) opts.onChange(st);
    }

    function paint(first) {
      var m = st.months, ms = monthsList(), el = root, hl = 0;
      planList().forEach(function (p, i) {
        var x = priceOf(p, m); if (!x) return;
        var vals = { perMonth: x.perMonth, perDev: x.perDev, pay: x.pay }, q = function (s) { return el.querySelector(s); };
        Array.prototype.forEach.call(el.querySelectorAll('[data-num][data-p="' + p.code + '"]'), function (n) { if (first) { n.dataset.v = vals[n.dataset.num]; n.textContent = nf(vals[n.dataset.num]); } else tween(n, vals[n.dataset.num]); });
        var tot = q('[data-tot="' + p.code + '"]'); if (!tot) return;
        var row = q('[data-row="' + p.code + '"]'); if (row) row.setAttribute('aria-checked', p.code === st.plan);
        tot.textContent = m === 1 ? 'Оплата раз в месяц' : 'за ' + A.months(m).replace(/^(\d+) /, '$1\u00a0') + ' — ' + rub(x.pay);
        var f = q('[data-full="' + p.code + '"]'); f.textContent = x.save ? rub(x.full) : ''; f.hidden = !x.save;
        var w = q('[data-savewrap="' + p.code + '"]'); w.hidden = !x.save;
        q('[data-save="' + p.code + '"]').textContent = 'Экономия ' + rub(x.save) + ' · −' + x.off + '%';
        Array.prototype.forEach.call(el.querySelectorAll('[data-t][data-p="' + p.code + '"]'), function (n) { n.textContent = (n.dataset.t === 'perDev' ? '≈\u00a0' : '') + rub(n.dataset.t === 'perDev' ? x.perDev : x.perMonth); });
        var ch = q('[data-cheaper="' + p.code + '"]');
        if (ch) {
          var b = priceOf(planList()[i - 1], m), cut = b && b.perDev ? Math.round((1 - x.perDev / b.perDev) * 100) : 0;
          ch.textContent = cut > 0 ? 'Дешевле за устройство: на ' + cut + '\u00a0% меньше, чем «' + planList()[i - 1].title + '»' : 'Цена за устройство — ' + rub(x.perDev) + ' в месяц';
        }
        var a = q('a[data-buy="' + p.code + '"]'); if (a) a.href = (opts.accountHref || 'account/') + '#to=pay&plan=' + encodeURIComponent(p.code) + '&months=' + m;
        hl = Math.max(hl, x.save);
      });
      var per = el.querySelector('[data-period]');
      per.dataset.i = ms.indexOf(m);
      Array.prototype.forEach.call(per.querySelectorAll('[data-m]'), function (b) { b.setAttribute('aria-checked', Number(b.dataset.m) === m); });
      var hint = el.querySelector('[data-hint]');
      hint.innerHTML = m === 1 ? 'Платите раз в месяц, без скидки. На длинный срок можно перейти в любой момент.'
        : (st.active ? 'Новый срок добавится к текущему: оплаченные дни не пропадут.' : 'Оплата сегодня — доступ до <b>' + longDate(addMonths(new Date(), m)) + '</b>.') + (hl ? ' Выгода до <b>' + rub(hl) + '</b>.' : '');
    }

    /* Ползунок под выбранным сроком */
    function thumb() { /* позиция задана CSS по data-i и --n: пересчёт не нужен */ }

    root.addEventListener('click', function (e) {
      var m = e.target.closest('[data-m]');
      if (m && root.contains(m)) {
        st.months = Number(m.dataset.m); paint(false);
        root.classList.remove('tf-bump'); void root.offsetWidth; root.classList.add('tf-bump');
        if (opts.onChange) opts.onChange(st);
        return;
      }
      var r = e.target.closest('[data-row]');
      if (r && root.contains(r)) { st.plan = r.dataset.row; paint(false); if (opts.onChange) opts.onChange(st); return; }
      var c = e.target.closest('button[data-buy]');
      if (c && pick && root.contains(c)) { st.plan = c.dataset.buy; if (opts.onChange) opts.onChange(st); if (opts.onPay) opts.onPay(st.plan, st.months); }
    });
    /* Стрелки в группе срока — как у радиокнопок */
    root.addEventListener('keydown', function (e) {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(e.key) < 0) return;
      var group = e.target.closest('[role=radiogroup]');
      if (!group) return;
      var items = Array.prototype.slice.call(group.querySelectorAll('[role=radio]'));
      var i = items.indexOf(e.target.closest('[role=radio]'));
      if (i < 0) return;
      e.preventDefault();
      var next = items[(i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? items.length - 1 : 1)) % items.length];
      next.click();
      var again = root.querySelector('.tf-period [data-m="' + next.dataset.m + '"]');
      if (again) again.focus();
    });

    function load(force) {
      config(force).then(function (cfg) { st.cfg = cfg; draw(); }, function (e) {
        root.removeAttribute('aria-busy');
        root.innerHTML = '<div class="tf-error" role="status"><p><b>Цены не загрузились.</b> ' + A.esc(e.message) +
          '</p><p class="muted">Все тарифы и цены есть в <a href="' + (opts.offerHref || 'offer.html') + '#prices">публичной оферте</a>.</p>' +
          '<button type="button" class="btn sm ghost" data-retry>Обновить</button></div>';
        root.querySelector('[data-retry]').addEventListener('click', function () { root.innerHTML = skeleton(); load(true); });
        if (opts.onError) opts.onError(e);
      });
    }
    load(false);

    return {
      state: st,
      set: function (o) { for (var k in o) st[k] = o[k]; if (st.cfg) { var ms = monthsList(); if (ms.indexOf(st.months) < 0) st.months = ms[0]; paint(false); } },
      reload: function () { load(true); }
    };
  }

  function skeleton() {
    var card = '<div class="tf-card is-ghost"><span class="sk w40"></span><span class="sk w60"></span><span class="sk big"></span><span class="sk w80"></span></div>';
    return '<div class="tf-period is-ghost"><span class="sk pill"></span></div><div class="tf-cards">' + card + card + card + '</div>';
  }

  window.StepTariffs = { mount: mount, config: config };
})();
