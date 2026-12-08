/* Strona zaproszenia od znajomego: /z/?k=KOD (EN) i /pl/z/?k=KOD (PL),
   polecenia znajomych od 1.4.1 (projekt: ~/Oyey/docs/1.4.1/3-polecenia.md §3.9).

   • Kod z adresu sprawdzamy wzorem z kontraktu (~/Oyey/tests/contract/
     polecenia-1.4.1.json): 6 znaków z alfabetu bez 0, O, 1, I, L. Inny albo
     brak = ogólny blok ze sklepami. Strona niczego nie pyta serwera
     poleceń: kod sprawdzi dopiero aplikacja.
   • iPhone: App Store (kampania ct=zaproszenie) i „Mam już Oyey” = oyey://z/KOD
     (App Store nie przenosi linku przez instalację). Android: Google Play
     z referrer=ekipa_KOD (Install Referrer; NIE oyey_…, to przedrostek twórców).
     Komputer: kod QR tej strony do zeskanowania telefonem.
   • LICZNIK ODWIEDZIN (polityka 1.5, sekcja 8): jak na stronie głównej, ale
     oznaczenie linku to ZAWSZE stałe „zaproszenie”. Kodu osoby nigdy nie
     wysyłamy: z sum zrobiłyby się dane osobowe. Bez cookies i bez nowych
     kluczy w sessionStorage/localStorage.
   Teksty zależne od języka siedzą w HTML (atrybuty data-*), skrypt jest wspólny. */
(function () {
  'use strict';
  var ALFABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  var WZOR_KODU = new RegExp('^[' + ALFABET + ']{6}$');
  var SKLEP_PLAY = 'https://play.google.com/store/apps/details?id=eu.oyey';
  var ADRES_ZAPROSZENIA = 'https://oyey.eu/z/?k=';
  var LICZNIK = 'https://oyey-licznik.oyey-notifications.workers.dev/licznik';
  var CT = 'zaproszenie';
  var STRONA = /^pl/i.test(document.documentElement.getAttribute('lang') || '') ? 'pl' : 'en';
  var UA = navigator.userAgent || '';
  // Android najpierw: iPadOS udaje Maca (MacIntel z ekranem dotykowym), ale
  // telefon z Androidem nigdy nie powinien trafić na ścieżkę App Store.
  var ANDROID = /Android/i.test(UA);
  var IPHONE = !ANDROID && (/iPhone|iPad|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  var WEBVIEW = /musical_ly|BytedanceWebview|TikTok|Instagram|FBAN|FBAV|Line\/|KAKAOTALK/i.test(UA);

  function el(id) { return document.getElementById(id); }
  function pokaz(id, tak) { var e = el(id); if (e) e.hidden = !tak; }

  // ——— kod z adresu ———
  var kod = null, zlyKod = false;
  try {
    var mKod = /[?&]k=([^&#]*)/.exec(location.search);
    if (mKod) {
      var surowy = decodeURIComponent(mKod[1]).replace(/\s+/g, '').toUpperCase();
      if (WZOR_KODU.test(surowy)) { kod = surowy; } else { zlyKod = true; }
    }
  } catch (bladKodu) { zlyKod = true; }

  // ——— kopiowanie (kod albo adres strony) ———
  function kopiuj(tekst, przycisk) {
    if (!przycisk.getAttribute('data-tekst')) przycisk.setAttribute('data-tekst', przycisk.textContent);
    var zwykly = przycisk.getAttribute('data-tekst');
    function udalo() {
      przycisk.textContent = przycisk.getAttribute('data-gotowe') || zwykly;
      setTimeout(function () { przycisk.textContent = zwykly; }, 1800);
    }
    // Schowek bywa niedostępny w przeglądarce w aplikacji: zaznaczenie pola.
    function zapas() {
      var pole = document.createElement('input');
      pole.value = tekst; pole.setAttribute('readonly', '');
      pole.style.position = 'fixed'; pole.style.opacity = '0';
      document.body.appendChild(pole); pole.select();
      try { document.execCommand('copy'); udalo(); } catch (bladKopii) {}
      document.body.removeChild(pole);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(tekst).then(udalo, zapas);
    } else { zapas(); }
  }

  // ——— treść strony ———
  if (kod) {
    pokaz('zap-ogolne', false);
    pokaz('zap-z-kodem', true);
    el('zap-kod').textContent = kod;
    if (IPHONE) {
      pokaz('zap-iphone', true);
      pokaz('zap-iphone-runda', true);
      var mam = el('zap-mam');
      mam.href = 'oyey://z/' + kod;
      // Bez aplikacji Safari zostaje na stronie (albo pokazuje błąd adresu):
      // po chwili podpowiadamy krok 1. Przejście do apki chowa stronę.
      mam.addEventListener('click', function () {
        var zegar = setTimeout(function () { if (!document.hidden) pokaz('zap-nie-ma', true); }, 1600);
        var stop = function () { clearTimeout(zegar); };
        document.addEventListener('visibilitychange', stop, { once: true });
        window.addEventListener('pagehide', stop, { once: true });
      });
    } else if (ANDROID) {
      pokaz('zap-android', true);
      // Cała wartość referrer zakodowana; aplikacja czyta ją z Install Referrer.
      el('zap-play').href = SKLEP_PLAY + '&referrer=' + encodeURIComponent('ekipa_' + kod);
    } else {
      pokaz('zap-komputer', true);
      if (window.oyeyKodQRSvg) {
        try { el('zap-qr').innerHTML = window.oyeyKodQRSvg(ADRES_ZAPROSZENIA + kod, '#300D4D', '#FAF0D4'); } catch (bladQr) {}
      }
    }
    var jezyk = el('zap-jezyk');
    if (jezyk) jezyk.href = STRONA === 'pl' ? '/z/?lang=en&k=' + kod : '/pl/z/?k=' + kod;
    el('zap-kopiuj').addEventListener('click', function () { kopiuj(kod, this); });
  } else if (zlyKod) {
    ['zap-ogolne-tytul', 'zap-ogolne-tekst'].forEach(function (id) {
      var e = el(id);
      if (e && e.getAttribute('data-zly')) e.textContent = e.getAttribute('data-zly');
    });
  }

  // ——— licznik odwiedzin (ct zawsze „zaproszenie”) ———
  function licz(zdarzenie) {
    try {
      var tresc = JSON.stringify({ z: zdarzenie, ct: CT, s: STRONA });
      var poszlo = false;
      try {
        poszlo = !!(navigator.sendBeacon && navigator.sendBeacon(LICZNIK, new Blob([tresc], { type: 'text/plain' })));
      } catch (bladBeacon) {}
      if (!poszlo && window.fetch) {
        fetch(LICZNIK, { method: 'POST', body: tresc, mode: 'no-cors', credentials: 'omit', keepalive: true })
          .catch(function () {});
      }
    } catch (bladLicznika) {}
  }
  // Wejście raz na prawdziwe otwarcie: nie na /z/, gdy skrypt w <head>
  // przenosi na /pl/z/ (policzy je /pl/z/), nie przy odświeżeniu ani
  // „Wstecz”/„Dalej”, nie przy przejściu z innej strony oyey.eu (np. „EN”
  // z /pl/z/). Wyjątek: wejście na /pl/z/ z /z/ to automatyczne przeniesienie.
  function liczycWejscie() {
    if (window.oyeyNaPl) return false;
    try {
      var nawigacja = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
      var typ = nawigacja ? nawigacja.type
        : (performance.navigation ? ({ 1: 'reload', 2: 'back_forward' })[performance.navigation.type] : '');
      if (typ === 'reload' || typ === 'back_forward') return false;
    } catch (bladTypu) {}
    try {
      if (document.referrer) {
        var skad = new URL(document.referrer);
        var tam = skad.pathname.replace(/index\.html$/, '');
        var tu = location.pathname.replace(/index\.html$/, '');
        if (skad.origin === location.origin && (tam === tu || tam !== '/z/')) return false;
      }
    } catch (bladSkad) {}
    return true;
  }
  if (liczycWejscie()) {
    if (document.prerendering) {
      document.addEventListener('prerenderingchange', function () { licz('wejscie'); }, { once: true });
    } else { licz('wejscie'); }
  }
  function klikSklepu(e) {
    try {
      var a = (e.target && e.target.closest) ? e.target.closest('a[href]') : null;
      if (!a) return;
      if (a.hostname === 'apps.apple.com') { licz('appstore'); } else if (a.hostname === 'play.google.com') { licz('play'); }
    } catch (bladKliku) {}
  }
  document.addEventListener('click', function (e) { if (!e.button) klikSklepu(e); }, true);
  document.addEventListener('auxclick', function (e) { if (e.button === 1) klikSklepu(e); }, true);

  // ——— przeglądarka w aplikacji vs App Store (jak na stronie głównej) ———
  var panel = el('tt-panel');
  if (panel) {
    el('tt-zamknij').addEventListener('click', function () { panel.classList.remove('show'); });
    panel.addEventListener('click', function (e) { if (e.target === panel) panel.classList.remove('show'); });
    el('tt-kopiuj').addEventListener('click', function () {
      licz('kopiuj');
      kopiuj(location.origin + location.pathname + (kod ? '?k=' + kod : ''), this);
    });
  }
  if (WEBVIEW && panel) {
    document.addEventListener('click', function (e) {
      var a = (e.target && e.target.closest) ? e.target.closest('a[href*="apps.apple.com"]') : null;
      if (!a) return;
      e.preventDefault();
      panel.classList.add('show');
    }, true);
  }
})();
