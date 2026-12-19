/* StepVPN — страницы «Оплата прошла» (/pay/success/) и «Оплата не прошла» (/pay/fail/).
   Сюда сервер уводит после страницы платёжного сервиса (billing/<провайдер>/success|fail → 302, SERVER-NEEDS.md):
   /pay/success/?id=<номер счёта>[&app=1]. Возврат говорит только, куда вернули человека; деньги подтверждает
   уведомление провайдера на сервере. Поэтому страница
   успеха спрашивает GET billing/payments/<id> раз в 3 секунды (до 3 минут), пока счёт не станет paid или failed.
   Из приложения (app=1 или встроенный браузер) — короткий экран и кнопка «Готово»: window.close() и переход по схеме
   приложения stepvpn://pay?status=ok|fail&id=N (схема из AndroidManifest.xml и Info.plist приложения). */
(function () {
  'use strict';
  var A = window.StepAPI;
  var $ = function (s) { return document.querySelector(s); };
  var kind = document.body.dataset.kind === 'fail' ? 'fail' : 'success';
  var q = new URLSearchParams(location.search);
  if (q.get('app') === '1') A.setInApp();
  var last = A.lastPayment() || {};
  var id = /^\d{1,10}$/.test(q.get('id') || q.get('InvId') || '') ? (q.get('id') || q.get('InvId')) : (last.id ? String(last.id) : '');
  var app = A.inApp();
  var box = $('[data-result]');
  var ICON = function (i) { return '<svg class="ic" aria-hidden="true"><use href="#' + i + '"/></svg>'; };

  function retryHref() {
    var h = (app ? '/account/?app=1' : '/account/') + '#to=pay';
    if (last.plan) h += '&plan=' + encodeURIComponent(last.plan);
    if (last.months) h += '&months=' + encodeURIComponent(last.months);
    return h;
  }
  function card(p) {
    if (!p || !p.plan) return '';
    var rows = [['Тариф', A.esc(p.title || p.plan)], ['Срок', A.months(p.months)]];
    if (p.amount) rows.push(['Сумма', A.rub(p.amount)]);
    if (p.subscription && p.subscription.until && p.status === 'paid') rows.push(['Подписка до', A.date(p.subscription.until)]);
    if (id) rows.push(['Номер платежа', A.esc(id)]);
    return '<div class="res-card">' + rows.map(function (r) { return '<div><span>' + r[0] + '</span><b>' + r[1] + '</b></div>'; }).join('') + '</div>';
  }

  /* «Готово»: закрыть окно и вернуть в приложение по его схеме. Страница в SFSafariViewController / Custom Tabs
     закрывается самим приложением, когда оно перехватывает схему; window.close() — на случай обычной вкладки. */
  function done(status) {
    try { location.href = A.appLink(status, id); } catch (e) { /* ignore */ }
    setTimeout(function () { try { window.close(); } catch (e) { /* ignore */ } }, 250);
  }
  function renderApp(state, p, note) {
    var ok = state !== 'failed';
    box.classList.remove('is-fail', 'is-wait');
    if (!ok) box.classList.add('is-fail');
    document.title = (ok ? 'Оплата прошла' : 'Оплата не прошла') + ' — StepVPN';
    box.innerHTML = '<span class="badge">' + ICON(ok ? 'i-check' : 'i-x') + '</span>' +
      '<h1>' + (ok ? 'Оплата прошла' : 'Оплата не прошла') + '</h1>' +
      '<p>' + (ok ? 'Вернитесь в приложение — подписка обновится сама' : (note || 'Деньги не списаны. Вернитесь в приложение и попробуйте ещё раз.')) + '</p>' +
      '<div class="acts"><button type="button" class="btn sig big" data-done>Готово</button>' +
      (ok ? '' : '<a class="btn ghost big" href="' + retryHref() + '">Попробовать ещё раз</a>') + '</div>';
    box.removeAttribute('aria-busy');
    var b = box.querySelector('[data-done]');
    if (b) b.addEventListener('click', function () { done(ok ? 'ok' : 'fail'); });
  }

  function render(state, p, note) {
    if (app) return renderApp(state, p, note);
    var back = '<a class="btn sig big" href="' + A.appLink(state === 'paid' ? 'ok' : 'fail', id) + '" data-back-app>Вернуться в StepVPN</a>';
    var cab = '<a class="btn ' + (app ? 'ghost' : 'sig') + ' big" href="/account/">Открыть личный кабинет</a>';
    var h = '';
    box.classList.remove('is-fail', 'is-wait');
    if (state === 'paid') {
      document.title = 'Оплата прошла — StepVPN';
      h = '<span class="badge">' + ICON('i-check') + '</span><h1>Оплата прошла</h1>' +
        '<p>Спасибо! Подписка уже активна на всех устройствах этого аккаунта. Кассовый чек придёт на почту.</p>' + card(p) +
        '<div class="acts">' + (app ? back : '') + cab + '</div>' +
        '';
    } else if (state === 'failed') {
      box.classList.add('is-fail');
      document.title = 'Оплата не прошла — StepVPN';
      h = '<span class="badge">' + ICON('i-x') + '</span><h1>Оплата не прошла</h1>' +
        '<p>' + (note || 'Деньги не списаны. Попробуйте ещё раз или выберите другой способ: картой или через СБП.') + '</p>' + card(p) +
        '<div class="acts"><a class="btn sig big" href="' + retryHref() + '">Попробовать ещё раз</a>' + (app ? back.replace('btn sig big', 'btn ghost big') : '') + '</div>' +
        '<p class="note">Если деньги всё-таки списались, напишите в поддержку из приложения и укажите номер платежа — разберёмся и вернём.</p>';
    } else {
      box.classList.add('is-wait');
      document.title = 'Проверяем оплату — StepVPN';
      h = '<span class="badge">' + ICON('i-refresh') + '</span><h1>Проверяем оплату</h1>' +
        '<p>' + (note || 'Ждём подтверждение от банка. Обычно это несколько секунд, страница обновится сама.') + '</p>' + card(p) +
        '<div class="acts">' + (app ? back : '') + cab + '</div>';
    }
    box.innerHTML = h;
    box.removeAttribute('aria-busy');
  }

  /* Неудача: сервер уже снял счёт (FailURL), подробности не нужны. */
  if (kind === 'fail') {
    render('failed', last);
    if (id && A.session()) A.call('billing/payments/' + id, { auth: true }).then(function (p) { if (p.status === 'paid') render('paid', p); else render('failed', p); }, function () {});
    return;
  }

  /* Успех: без сессии в этом браузере статус спросить нельзя — честно говорим, где его увидеть. */
  if (app) {
    renderApp('paid');
    if (id && A.session()) A.call('billing/payments/' + id, { auth: true, timeout: 12000 }).then(function (p) { if (p.status === 'failed') renderApp('failed', p); }, function () {});
    return;
  }
  if (!id || !A.session()) {
    render('pending', last, app
      ? 'Платёжный сервис вернул вас после оплаты. Вернитесь в StepVPN — приложение само проверит платёж и обновит подписку.'
      : 'Платёжный сервис вернул вас после оплаты. Подписка обновится через несколько секунд — посмотреть её можно в личном кабинете.');
    return;
  }
  render('pending', last);
  var until = Date.now() + 3 * 60000;
  (function tick() {
    A.call('billing/payments/' + id, { auth: true, timeout: 12000 }).then(function (p) {
      if (p.status === 'paid' || p.status === 'failed') return render(p.status, p);
      if (Date.now() > until) return render('pending', p, 'Банк ещё не прислал подтверждение. Так бывает со СБП — подписка включится сама, как только оно придёт. Статус виден в кабинете.');
      setTimeout(tick, 3000);
    }, function (err) {
      if (err.status === 404) return render('pending', last, 'Этот платёж не найден в вашем аккаунте. Проверьте подписку в личном кабинете.');
      if (Date.now() > until) return render('pending', last, err.message);
      setTimeout(tick, 5000);
    });
  })();
})();
