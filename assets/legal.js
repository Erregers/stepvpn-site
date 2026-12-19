/* StepVPN — юридические страницы: логотип, тема, шапка и оглавление. Без сборщика и зависимостей. */
(function () {
  'use strict';
  var doc = document.documentElement;
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  var MARK = '<svg class="mark" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#111216"/><rect x=".5" y=".5" width="31" height="31" rx="8.5" fill="none" stroke="rgba(255,255,255,.12)"/><path d="M7.5 23.5h5.2v-5.2h5.2v-5.2h5.6" fill="none" stroke="#F4F5F1" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="24.6" cy="8.6" r="2.5" fill="#5BE3A0"/></svg>';
  $$('[data-wordmark]').forEach(function (el) { el.outerHTML = '<span class="wordmark">' + MARK + '<span><b>Step</b><i>VPN</i></span></span>'; });

  /* Тема: как на главной, выбор лежит в localStorage (stepvpn-theme) */
  function mode() { return doc.dataset.theme === 'light' ? 'light' : 'dark'; }
  var tcol = $('meta[name=theme-color]'), btn = $('[data-theme-toggle]');
  function paint() {
    doc.dataset.theme = doc.dataset.mode = mode();
    if (tcol) tcol.content = mode() === 'dark' ? '#0A0B0D' : '#F3F4F1';
    if (btn) btn.setAttribute('aria-label', mode() === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
  }
  paint();
  if (btn) btn.addEventListener('click', function () {
    doc.dataset.theme = mode() === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('stepvpn-theme', doc.dataset.theme); } catch (e) {}
    paint();
  });

  var head = $('.top');
  function onScroll() { head.classList.toggle('scrolled', window.scrollY > 8); }
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* Оглавление: подсвечивает раздел, который сейчас читают */
  var links = $$('.lg-toc a');
  if ('IntersectionObserver' in window && links.length) {
    var map = {};
    links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        links.forEach(function (a) { a.removeAttribute('aria-current'); });
        var a = map[e.target.id]; if (a) a.setAttribute('aria-current', 'true');
      });
    }, { rootMargin: '-20% 0px -70% 0px' });
    $$('.lg-doc section[id]').forEach(function (s) { io.observe(s); });
  }
  $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
})();
