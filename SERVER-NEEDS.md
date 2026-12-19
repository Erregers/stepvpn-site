# Сайт stepvpn.ru и сервер StepVPN: оплата и личный кабинет

Ветка сайта: `claude/site-pay` (Erregers/stepvpn-site). Сервер: `server/auth/` в Erregers/split-vpn, ветка
`claude/pay-module` (`billing.py`, `payproviders/`, `site_link.py`, `accounts.py`, `oauth.py`; документация
`docs/PAYMENTS.md`). Сверено 19.12.2026: пути, поля и CORS сайта совпадают с сервером этой ветки.

Базовый адрес API на сайте — константа `BASE` в `assets/api.js`: `https://kubik-595df8.duckdns.org:18444/api/v1/`
(тот же, что `SV_SERVER` приложения и `DEFAULT_PUBLIC_BASE` в oauth.py). Если адрес поменяется — только там.

## Платёжный провайдер

Платёжного провайдера выбирает сервер (`PAY_PROVIDER` в `/etc/stepvpn/auth.env`, варианты — в `docs/PAYMENTS.md`
split-vpn), сайт от него не зависит:

- ссылку оплаты сайт берёт из ответа `POST billing/checkout` (`payment_url`) и проверяет только, что это `https://`;
- возврат на сайт делает сервер: `billing/<провайдер>/success|fail` → 302 на `/pay/success/?id=N` или `/pay/fail/?id=N`;
- на страницах сайта провайдер не называется: «платёжный сервис», «защищённая страница платёжного сервиса».

Пока у сервера нет ключей выбранного провайдера, `billing/config` отдаёт тарифы и `pay_ready=false`. Тогда на сайте:
кнопка оплаты неактивна с текстом «Оплата скоро появится» и пояснением под ней, на главной под тарифами — пометка
«Оплата на сайте скоро появится». Промокоды на дни подписки работают и без оплаты. Если `checkout` всё же ответит
503 `payments_disabled`, сайт показывает текст сервера и перечитывает `billing/config`. Если API недоступен вовсе,
блок тарифов пишет «Цены не загрузились», даёт «Обновить» и ссылку на цены в оферте; цен сайт не выдумывает.

---

## Что сервер уже сделал (split-vpn `claude/pay-module`)

| Было нужно сайту | Статус | Где |
|---|---|---|
| 1. CORS для путей сайта, Origin из `SITE_ALLOWED_ORIGINS`, заголовки и на ошибках, preflight `OPTIONS` | сделано | `site_link.py` (`SITE_PATHS`, `site_cors`), `stepvpn_auth.do_OPTIONS` |
| 2. `POST billing/site-link` (приложение) и `POST auth/site-login {token}` (сайт), токен во фрагменте, 5 минут, одноразовый | сделано | `site_link.py`, тесты `test_site_link.py` |
| 3. `return: site / site_app` в `billing/checkout`, хранится в `payments.source`, 302 на `/pay/success|fail/?id=N[&app=1]` | сделано для всех провайдеров | `billing.create_payment`, `billing.return_to` |
| 4. Запись акцепта: `offer_version`, `consent_at`, `recurring`, номер счёта; `billing/config` отдаёт `offer_version` | сделано | `billing.offer_record` |
| 4. Предупреждение о списании без почты: сообщение в Telegram, иначе автопродление выключается | сделано | `billing._tell`, `_has_contact` |

CORS открыт для: `auth/methods|login|register|verify|resend|password/forgot|password/reset|logout`,
`auth/oauth/start|poll`, `auth/telegram/start|poll`, `auth/apple`, `auth/site-login`, `account`, `account/devices/<id>`,
`billing/config|checkout|payments|payments/<id>|promo/redeem|autorenew`. Закрыт (и сайту не нужен):
`billing/<провайдер>/*`, `billing/site-link`, `admin/*`, `tv/*`, `devices/*`, `profile`, `login*`.

## Какие вызовы делает сайт

| Вызов | Тело / запрос | Ответ, который ждёт сайт |
|---|---|---|
| `GET auth/methods` | — | `{methods: [...]}`; при ошибке сайт показывает почту, пароль и Telegram |
| `POST auth/login` | `{email, password}` | `{session, account}`; 403 `email_unverified` → шаг кода |
| `POST auth/register` | `{email, password, name}` | `{status, email?}` |
| `POST auth/verify` | `{email, code}` | `{session, account}` |
| `POST auth/resend` | `{email, purpose: register|reset}` | 200 |
| `POST auth/password/forgot` / `reset` | `{email}` / `{email, code, password}` | 200 / `{session, account}` |
| `POST auth/oauth/start` → `GET auth/oauth/poll?state=` | `{provider}` | `{state, url}` → `{status: pending}` или `{session, account}` |
| `POST auth/telegram/start` → `GET auth/telegram/poll?state=` | `{}` | то же |
| `POST auth/apple` | `{identity_token, nonce, name}` | `{session, account}` |
| `POST auth/site-login` | `{token}` | `{session, account}`; 400 `link_expired` |
| `GET account` | сессия | `{id, name, email, providers, subscription, devices[{id, model, os, created, last_seen}]}` |
| `DELETE account/devices/<id>` | сессия | 200 |
| `POST auth/logout` | сессия | 200 |
| `GET billing/config` | — | `enabled, pay_ready, test, provider, offer_version, trial{days, devices, card, free, available}, months, methods[{code, recurring}], plans[{code, title, devices, prices}]` |
| `POST billing/checkout` | `{plan, months, method: card|sbp, promo?, consents: {offer: true, recurring, offer_version}, return: site|site_app}` | `{payment_url, payment_id, amount, method, recurring}` |
| `GET billing/payments`, `GET billing/payments/<id>` | сессия | `{payments: [...]}`, `{id, status, plan, title, months, amount, method, kind, test, created, paid, subscription}` |
| `POST billing/promo/redeem` | `{code}` | `{message, subscription, discount?{code, percent, plan}}` |
| `POST billing/autorenew` | `{enabled}` | подписка (сайт понимает и `{subscription: {...}}`) |

`consents.offer_version` сайт берёт из `OFFER_VERSION` в `assets/api.js` (сейчас `2026-12-19`, как дата редакции
`offer.html` и `OFFER_VERSION` сервера по умолчанию).

Пробный период: сервер выдаёт его только с привязкой карты (`trial.card=true`, `free=false`), и оформить его можно
только из приложения (`billing/trial/card` требует `X-StepVPN-Device`). Поэтому на главной сайт в этом случае пишет,
что пробный период оформляется в приложении; при `trial.free=true` — «сразу после регистрации, карта не нужна»; при
`available=false` блок не показывается.

---

## Что осталось (решения владельца и интегратора)

1. **Выложить сервер из `claude/pay-module`** и задать ключи нового провайдера: до этого `pay_ready=false` и кнопка
   оплаты на сайте неактивна. Сайт менять не нужно.
2. **Оферта, раздел 5 «Пробный период»** обещает 7 дней без карты, а сервер требует привязку карты
   (`trial_card.py`, если не включён `trial_free`). Нужно решение владельца: либо оставить пробный без карты на
   сервере, либо переписать раздел 5 оферты (тогда поменять дату редакции и `OFFER_VERSION` в `assets/api.js`).
3. **Apple на сайте** (по желанию). Кнопка появится, когда `GET auth/methods` содержит `apple` и в `assets/api.js`
   задан `APPLE_WEB_CLIENT_ID`: на developer.apple.com создать Services ID (например `ru.stepvpn.web`) с доменом
   `stepvpn.ru` и Return URL `https://stepvpn.ru/account/`, добавить его в `APPLE_AUDIENCES` в
   `/etc/stepvpn/auth.env`, вписать в `APPLE_WEB_CLIENT_ID`.
4. **Короткий номер аккаунта** (по желанию): если `GET account` отдаст поле `number`, сайт покажет его вместо `id`.
5. **Адреса возврата с портом 18444.** Если выбранный провайдер не примет адрес с портом — решение владельца
   (см. `docs/PAYMENTS.md`).

Данные продавца (ФИО, ИНН, ОГРНИП, адрес) на сайте не публикуются по решению владельца (18.12.2026). Сторона
договора в оферте — сервис StepVPN, связь — support@stepvpn.ru и Telegram-бот. Если провайдер при подключении
потребует сведения о продавце на сайте, это отдельное решение владельца.

---

## Для приложения (iPhone App Store RU, Android)

Кнопка «Оплатить» на iOS (и где решит владелец) может открывать сайт во встроенном браузере
(`LaunchMode.inAppBrowserView`: SFSafariViewController / Custom Tabs).

1. Приложение: `POST billing/site-link {"target": "pay", "plan": <выбранный>, "months": <выбранный>}`.
2. Открыть `url` из ответа во встроенном браузере:

   ```
   https://stepvpn.ru/account/?app=1#t=<одноразовый токен>&to=<pay|tariffs|manage|trial>&plan=<self|family|bigfamily>&months=<1|3|6|12>
   ```

   | Параметр | Где | Что |
   |---|---|---|
   | `app=1` | строка запроса | режим «из приложения»: без шапки и подвала сайта, сессия только на время вкладки, после оплаты главная кнопка — «Вернуться в StepVPN» |
   | `t` | фрагмент | одноразовый токен → `POST auth/site-login`; без него — обычный вход на сайте |
   | `to` | фрагмент | `pay`/`tariffs` — сразу оформление; `manage`/`trial` — кабинет |
   | `plan`, `months` | фрагмент | предвыбор тарифа и срока; неизвестные значения игнорируются |

3. Дальше на сайте: промокод → карта или СБП → галочка оферты → «Оплатить N ₽» → `billing/checkout` с
   `"return": "site_app"` → страница платёжного сервиса → сервер уводит на
   `https://stepvpn.ru/pay/success/?id=N&app=1` (или `/pay/fail/…`).
4. Страница итога опрашивает `billing/payments/<id>` и показывает кнопку «Вернуться в StepVPN» —
   `stepvpn://pay?status=ok|fail&id=N` (та же схема, что у серверной `return_page`).
5. Номера счёта у приложения нет (счёт создаёт сайт), поэтому после возврата приложению стоит опрашивать
   `GET account` раз в 2–3 с и закрывать браузер, когда подписка изменилась; `stepvpn://pay?…` — сигнал «проверь сейчас».
6. Если ссылка устарела (5 минут), сайт сам предлагает войти обычным способом — тем же аккаунтом.

Правила App Store для цифровых подписок (оплата не через Apple) — решение владельца; сайт к этому готов.
