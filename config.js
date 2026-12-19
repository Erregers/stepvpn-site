/* StepVPN: все ссылки сайта в одном месте.
   Пустая строка — на сайте «Скоро», кнопка неактивна. Вставили адрес — кнопка сама стала ссылкой.
   Ключей, адресов серверов и ссылок профиля сюда не класть: файл публичный. */
window.STEPVPN = {
  links: {
    play: '',      // Google Play, например https://play.google.com/store/apps/details?id=...
    appstore: '',  // App Store или приглашение TestFlight
    windows: 'https://stepvpn.ru/StepVPN-Setup.exe',   // установщик для Windows (.exe)
    mac: 'https://stepvpn.ru/StepVPN.dmg', // установщик для Mac (.dmg, нотаризован Apple)
    tv: '',        // Android TV: страница в Google Play или файл .apk
    apk: 'https://stepvpn.ru/StepVPN.apk', // запасной файл .apk для телефонов на Android
    bot: '',       // бот поддержки в Telegram (будет отдельный, как в Астралайне); пока пусто — «Скоро»: кнопки «Поддержка в Telegram» на странице
    email: 'support@stepvpn.ru', // почта поддержки для футера, например support@stepvpn.ru; пустая — строки нет
    storeCountry: 'Россия',  // страна App Store и Google Play, где опубликовано приложение: её называют шаги «недоступно»
    tvShort: 'stepvpn.ru/tv' // короткий адрес файла для приложения Downloader на телевизоре (сделать переадресацию на .apk)
  }
};
