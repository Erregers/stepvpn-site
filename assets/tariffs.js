/* StepVPN — блок тарифов: главная (кнопка ведёт в кабинет к оплате) и кабинет (выбор тарифа перед оплатой).
   Цены, сроки, число устройств и пробный период — только из GET billing/config, на странице ничего не зашито. */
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
  var PERIOD = { 1: 'Месяц', 3: '3 месяца', 6: 'Полгода', 12: 'Год' };
  var EVERY = [
    ['i-globe', 'Все сайты и сервисы', 'зарубежные и российские одновременно'],
    ['i-home', 'Банки и Госуслуги', 'работают, когда VPN включён'],
    ['i-sparkle', 'Нейросети без капчи', 'чистая линия не из дата-центра'],
    ['i-yt', 'YouTube без рекламы', 'и без замедления'],
    ['i-lock', 'Шифрование TLS 1.3', 'история не хранится'],
    ['i-bolt', 'До 100 Мбит/с', 'серверы без перегруза'],
    ['i-devices', 'Все платформы', 'iPhone, Android, Windows, Mac, ТВ']
  ];
  /* «до 3 устройств», «до 21 устройства»: после «до» — родительный падеж */
  function upTo(n) { return n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'устройства' : 'устройств'); }
  var ICON = function (id) { return '<svg class="ic" aria-hidden="true"><use href="#' + id + '"/></svg>'; };

  /* Состояние блока: срок и выбранный тариф. opts.mode — 'home' (ссылки в кабинет) или 'pick' (выбор на месте). */
  function mount(root, opts) {
    opts = opts || {};
    var st = { months: opts.months || 0, plan: opts.plan || '', cfg: null, percent: 0, promoPlan: null };
    root.classList.add('tf');
    root.setAttribute('aria-busy', 'true');
    root.innerHTML = skeleton();

    function draw() {
      var cfg = st.cfg, list = cfg.plans;
      var ms = (cfg.months || [1, 3, 6, 12]).filter(function (m) { return list.some(function (p) { return p.prices && p.prices[String(m)] > 0; }); });
      if (ms.indexOf(st.months) < 0) st.months = ms[0];
      if (!A.plan(cfg, st.plan) && opts.mode === 'pick') st.plan = A.plan(cfg, POPULAR) ? POPULAR : list[0].code;
      var maxOff = {};
      ms.forEach(function (m) {
        maxOff[m] = list.reduce(function (a, p) { var x = A.price(p, m); return Math.max(a, x ? x.off : 0); }, 0);
      });
      var h = '<div class="tf-period" role="radiogroup" aria-label="Срок подписки">';
      ms.forEach(function (m) {
        h += '<button type="button" role="radio" aria-checked="' + (m === st.months) + '" data-m="' + m + '">' +
          '<span>' + (PERIOD[m] || A.months(m)) + '</span>' + (maxOff[m] ? '<em>−' + maxOff[m] + '%</em>' : '') + '</button>';
      });
      h += '<i class="tf-thumb" aria-hidden="true"></i></div>';
      h += '<div class="tf-cards" ' + (opts.mode === 'pick' ? 'role="radiogroup" aria-label="Тариф"' : '') + '>';
      list.forEach(function (p) {
        var applies = st.percent && (!st.promoPlan || st.promoPlan === p.code);
        var x = A.price(p, st.months, applies ? st.percent : 0);
        if (!x) return;
        var pop = p.code === POPULAR, sel = opts.mode === 'pick' && p.code === st.plan;
        var tag = opts.mode === 'pick' ? 'button type="button" role="radio" aria-checked="' + sel + '"' : 'article';
        h += '<' + tag + ' class="tf-card' + (pop ? ' is-pop' : '') + (sel ? ' is-sel' : '') + '" data-plan="' + A.esc(p.code) + '">';
        h += '<span class="tf-head"><span class="tf-name">' + A.esc(p.title) + '</span>' + (pop ? '<span class="tf-badge">Популярный</span>' : '') +
          (opts.mode === 'pick' ? '<span class="tf-radio" aria-hidden="true"></span>' : '') + '</span>';
        h += '<span class="tf-dev">' + ICON('i-devices') + 'До ' + upTo(p.devices) + '</span>';
        h += '<span class="tf-price"><b>' + A.rub(x.perMonth).replace(/\u00a0₽$/, '') + '</b><span>₽<br>в месяц</span></span>';
        var total = st.months === 1 && !applies ? 'Оплата раз в месяц' : A.rub(x.pay) + ' за ' + A.months(st.months).replace(/^1 /, '');
        h += '<span class="tf-total">' + total + (x.save ? ' <s>' + A.rub(x.full) + '</s>' : '') + '</span>';
        h += '<span class="tf-save' + (x.save ? '' : ' is-empty') + '">' + (x.save ? 'Выгода ' + A.rub(x.save) + (applies ? ' с промокодом' : '') : (p.devices ? 'Около ' + A.rub(x.perMonth / p.devices) + ' за устройство' : '')) + '</span>';
        if (opts.mode !== 'pick') {
          var href = (opts.accountHref || 'account/') + '#to=pay&plan=' + encodeURIComponent(p.code) + '&months=' + st.months;
          h += '<a class="btn ' + (pop ? 'sig' : 'ghost') + '" href="' + href + '">Выбрать</a>';
        }
        h += '</' + (opts.mode === 'pick' ? 'button' : 'article') + '>';
      });
      h += '</div>';
      if (opts.every !== false) {
        h += '<div class="tf-every"><h3>В каждом тарифе</h3><ul>';
        EVERY.forEach(function (e) { h += '<li>' + ICON(e[0]) + '<span><b>' + e[1] + '</b><small>' + e[2] + '</small></span></li>'; });
        h += '</ul></div>';
      }
      /* Пробный период — как скажет сервер (billing/config → trial): без карты (free) — сразу после регистрации;
         с привязкой карты (card) — оформляется в приложении (billing/trial/card требует устройство); недоступен — не показываем. */
      var tr = cfg.trial || {};
      if (opts.trial !== false && tr.days && tr.available !== false) {
        var trText = tr.card && !tr.free
          ? ' — оформляется в приложении StepVPN, до ' + upTo(tr.devices) + '. Условия пробного периода приложение покажет до подтверждения.'
          : ' — сразу после регистрации, до ' + upTo(tr.devices) + '. Карта не нужна, ничего не спишется само.';
        h += '<div class="tf-trial">' + ICON('i-sparkle') + '<p><b>' + tr.days + ' дней бесплатно</b>' + trText + '</p>' +
          (opts.trialHref ? '<a class="btn sm ghost" href="' + opts.trialHref + '">Попробовать</a>' : '') + '</div>';
      }
      if (opts.mode !== 'pick' && (cfg.pay_ready === false || cfg.enabled === false)) {
        h += '<p class="tf-soon" role="note">Оплата на сайте скоро появится. Цены уже действуют — выбрать тариф и посмотреть итог можно в личном кабинете.</p>';
      }
      root.innerHTML = h;
      root.removeAttribute('aria-busy');
      thumb(false);
      if (opts.onChange) opts.onChange(st);
    }

    /* Плашка под выбранным сроком едет к нему */
    function thumb(anim) {
      var bar = root.querySelector('.tf-period'), on = bar && bar.querySelector('[aria-checked=true]'), t = bar && bar.querySelector('.tf-thumb');
      if (!on || !t) return;
      t.style.transition = anim ? '' : 'none';
      t.style.width = on.offsetWidth + 'px';
      t.style.height = on.offsetHeight + 'px';
      t.style.transform = 'translate(' + on.offsetLeft + 'px,' + on.offsetTop + 'px)';
      if (!anim) { t.offsetWidth; t.style.transition = ''; }
    }

    root.addEventListener('click', function (e) {
      var m = e.target.closest('[data-m]');
      if (m && root.contains(m)) { st.months = Number(m.dataset.m); draw(); thumbAfter(); return; }
      var c = e.target.closest('button.tf-card');
      if (c && opts.mode === 'pick') { st.plan = c.dataset.plan; draw(); var b = root.querySelector('[data-plan="' + st.plan + '"]'); if (b) b.focus(); }
    });
    /* Стрелки внутри групп — как у радиокнопок */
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
      var again = group.classList.contains('tf-period') ? root.querySelector('.tf-period [data-m="' + next.dataset.m + '"]') : root.querySelector('[data-plan="' + next.dataset.plan + '"]');
      if (again) again.focus();
    });
    function thumbAfter() {
      var btn = root.querySelector('.tf-period [aria-checked=true]');
      if (btn) btn.focus();
    }
    addEventListener('resize', function () { thumb(false); });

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
      set: function (o) { for (var k in o) st[k] = o[k]; if (st.cfg) draw(); },
      reload: function () { load(true); }
    };
  }

  function skeleton() {
    var card = '<div class="tf-card is-ghost"><span class="sk w40"></span><span class="sk w60"></span><span class="sk big"></span><span class="sk w80"></span></div>';
    return '<div class="tf-period is-ghost"><span class="sk pill"></span></div><div class="tf-cards">' + card + card + card + '</div>';
  }

  window.StepTariffs = { mount: mount, config: config };
})();
