/* Mały koder kodu QR (ISO/IEC 18004) dla strony zaproszenia /z/ (wersja na
   komputer: „zeskanuj telefonem”). Przeniesiony 1:1 z koderu Androida
   (~/Oyey/android/.../engine/KodQR.kt, wzorowany na koderze Nayuki, MIT):
   tryb bajtowy UTF-8, poziom korekcji M, wersje 1–10, maska z kar N1–N4.
   Sprawdzony na plikach złotych ~/Oyey/tests/contract/kod-qr.json (kody
   zdekodowane przez CoreImage). Bez zależności i bez sieci.

   window.oyeyKodQR(tekst)            → { wersja, maska, moduly: [[bool]] } (bez strefy ciszy)
   window.oyeyKodQRSvg(tekst, ciemny, jasny) → tekst SVG ze strefą ciszy 4 moduły */
(function (glob) {
  'use strict';
  var KOREKCJA_NA_BLOK = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
  var BLOKI = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
  var MAKS_WERSJA = 10;
  var FORMAT_M = 0;

  function bityLicznika(w) { return w <= 9 ? 8 : 16; }

  function surowe(w) {
    var wynik = (16 * w + 128) * w + 64;
    if (w >= 2) {
      var wyr = Math.floor(w / 7) + 2;
      wynik -= (25 * wyr - 10) * wyr - 55;
      if (w >= 7) wynik -= 36;
    }
    return wynik;
  }

  function slowaDanych(w) { return Math.floor(surowe(w) / 8) - KOREKCJA_NA_BLOK[w] * BLOKI[w]; }

  function utf8(tekst) {
    if (typeof TextEncoder !== 'undefined') return Array.prototype.slice.call(new TextEncoder().encode(tekst));
    var bajty = [], zakodowany = unescape(encodeURIComponent(tekst));
    for (var i = 0; i < zakodowany.length; i++) bajty.push(zakodowany.charCodeAt(i));
    return bajty;
  }

  function mnoz(x, y) {
    var z = 0;
    for (var i = 7; i >= 0; i--) {
      z = ((z << 1) ^ ((z >>> 7) * 0x11D)) & 0xFF;
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  }

  function dzielnikRS(stopien) {
    var wynik = [];
    for (var i = 0; i < stopien; i++) wynik.push(0);
    wynik[stopien - 1] = 1;
    var pierwiastek = 1;
    for (var a = 0; a < stopien; a++) {
      for (var j = 0; j < stopien; j++) {
        wynik[j] = mnoz(wynik[j], pierwiastek);
        if (j + 1 < stopien) wynik[j] ^= wynik[j + 1];
      }
      pierwiastek = mnoz(pierwiastek, 0x02);
    }
    return wynik;
  }

  function resztaRS(dane, dzielnik) {
    var wynik = [];
    for (var i = 0; i < dzielnik.length; i++) wynik.push(0);
    for (var d = 0; d < dane.length; d++) {
      var czynnik = dane[d] ^ wynik[0];
      wynik.shift();
      wynik.push(0);
      for (var k = 0; k < wynik.length; k++) wynik[k] ^= mnoz(dzielnik[k], czynnik);
    }
    return wynik;
  }

  function bityFormatu(maska) {
    var dane = (FORMAT_M << 3) | maska;
    var r = dane;
    for (var i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    return ((dane << 10) | r) ^ 0x5412;
  }

  function slowaZDanych(dane, w) {
    var bity = [];
    function dopisz(wartosc, ile) { for (var i = ile - 1; i >= 0; i--) bity.push(((wartosc >>> i) & 1) === 1); }
    dopisz(4, 4);
    dopisz(dane.length, bityLicznika(w));
    for (var b = 0; b < dane.length; b++) dopisz(dane[b] & 0xFF, 8);
    var pojemnosc = slowaDanych(w) * 8;
    dopisz(0, Math.min(4, pojemnosc - bity.length));
    dopisz(0, (8 - bity.length % 8) % 8);
    var wypelnienie = 0xEC;
    while (bity.length < pojemnosc) { dopisz(wypelnienie, 8); wypelnienie ^= 0xEC ^ 0x11; }
    var slowa = [];
    for (var s = 0; s < bity.length / 8; s++) {
      var v = 0;
      for (var j = 0; j < 8; j++) v = (v << 1) | (bity[s * 8 + j] ? 1 : 0);
      slowa.push(v);
    }
    return slowa;
  }

  function dodajKorekcjeIPrzeplot(dane, w) {
    var ileBlokow = BLOKI[w];
    var korekcja = KOREKCJA_NA_BLOK[w];
    var wszystkie = Math.floor(surowe(w) / 8);
    var krotkich = ileBlokow - wszystkie % ileBlokow;
    var dlKrotkiego = Math.floor(wszystkie / ileBlokow);
    var dzielnik = dzielnikRS(korekcja);
    var bloki = [];
    var k = 0;
    for (var i = 0; i < ileBlokow; i++) {
      var dl = dlKrotkiego - korekcja + (i < krotkich ? 0 : 1);
      var dat = dane.slice(k, k + dl);
      k += dl;
      var ecc = resztaRS(dat, dzielnik);
      bloki.push(i < krotkich ? dat.concat([0], ecc) : dat.concat(ecc));
    }
    var wynik = [];
    for (var a = 0; a < bloki[0].length; a++) {
      for (var b = 0; b < bloki.length; b++) {
        if (a !== dlKrotkiego - korekcja || b >= krotkich) wynik.push(bloki[b][a]);
      }
    }
    return wynik;
  }

  function Budowa(w) {
    this.wersja = w;
    this.rozmiar = w * 4 + 17;
    this.moduly = [];
    this.wzorzec = [];
    for (var y = 0; y < this.rozmiar; y++) {
      var r1 = [], r2 = [];
      for (var x = 0; x < this.rozmiar; x++) { r1.push(false); r2.push(false); }
      this.moduly.push(r1);
      this.wzorzec.push(r2);
    }
  }

  Budowa.prototype.ustaw = function (x, y, ciemny) { this.moduly[y][x] = ciemny; this.wzorzec[y][x] = true; };

  Budowa.prototype.wyszukiwania = function (x, y) {
    for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
      var xx = x + dx, yy = y + dy;
      if (xx < 0 || xx >= this.rozmiar || yy < 0 || yy >= this.rozmiar) continue;
      var d = Math.max(Math.abs(dx), Math.abs(dy));
      this.ustaw(xx, yy, d !== 2 && d !== 4);
    }
  };

  Budowa.prototype.wyrownania = function (x, y) {
    for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
      this.ustaw(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  };

  Budowa.prototype.pozycjeWyrownania = function () {
    if (this.wersja === 1) return [];
    var ile = Math.floor(this.wersja / 7) + 2;
    var krok = Math.floor((this.wersja * 4 + ile * 2 + 1) / (ile * 2 - 2)) * 2;
    var wynik = [6];
    for (var i = 1; i < ile; i++) wynik.push(0);
    var poz = this.rozmiar - 7;
    for (var j = ile - 1; j >= 1; j--) { wynik[j] = poz; poz -= krok; }
    return wynik;
  };

  Budowa.prototype.rysujFormat = function (maska) {
    var bity = bityFormatu(maska), r = this.rozmiar, t = this;
    function bit(i) { return ((bity >>> i) & 1) === 1; }
    for (var i = 0; i <= 5; i++) t.ustaw(8, i, bit(i));
    t.ustaw(8, 7, bit(6));
    t.ustaw(8, 8, bit(7));
    t.ustaw(7, 8, bit(8));
    for (var a = 9; a < 15; a++) t.ustaw(14 - a, 8, bit(a));
    for (var b = 0; b < 8; b++) t.ustaw(r - 1 - b, 8, bit(b));
    for (var c = 8; c < 15; c++) t.ustaw(8, r - 15 + c, bit(c));
    t.ustaw(8, r - 8, true);
  };

  Budowa.prototype.rysujWzorce = function () {
    var r = this.rozmiar;
    for (var i = 0; i < r; i++) { this.ustaw(6, i, i % 2 === 0); this.ustaw(i, 6, i % 2 === 0); }
    this.wyszukiwania(3, 3);
    this.wyszukiwania(r - 4, 3);
    this.wyszukiwania(3, r - 4);
    var poz = this.pozycjeWyrownania(), n = poz.length;
    for (var a = 0; a < n; a++) for (var b = 0; b < n; b++) {
      if ((a === 0 && b === 0) || (a === 0 && b === n - 1) || (a === n - 1 && b === 0)) continue;
      this.wyrownania(poz[a], poz[b]);
    }
    this.rysujFormat(0);
    if (this.wersja >= 7) {
      var rr = this.wersja;
      for (var k = 0; k < 12; k++) rr = (rr << 1) ^ ((rr >>> 11) * 0x1F25);
      var bity = (this.wersja << 12) | rr;
      for (var m = 0; m < 18; m++) {
        var bit = ((bity >>> m) & 1) === 1;
        var x = r - 11 + m % 3, y = Math.floor(m / 3);
        this.ustaw(x, y, bit);
        this.ustaw(y, x, bit);
      }
    }
  };

  Budowa.prototype.rysujSlowa = function (slowa) {
    var i = 0, r = this.rozmiar;
    for (var prawa = r - 1; prawa >= 1; prawa -= 2) {
      if (prawa === 6) prawa = 5;
      for (var pion = 0; pion < r; pion++) {
        for (var j = 0; j <= 1; j++) {
          var x = prawa - j;
          var wGore = ((prawa + 1) & 2) === 0;
          var y = wGore ? r - 1 - pion : pion;
          if (!this.wzorzec[y][x] && i < slowa.length * 8) {
            this.moduly[y][x] = ((slowa[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
            i++;
          }
        }
      }
    }
  };

  Budowa.prototype.nalozMaske = function (maska) {
    for (var y = 0; y < this.rozmiar; y++) for (var x = 0; x < this.rozmiar; x++) {
      if (this.wzorzec[y][x]) continue;
      var odwroc;
      switch (maska) {
        case 0: odwroc = (x + y) % 2 === 0; break;
        case 1: odwroc = y % 2 === 0; break;
        case 2: odwroc = x % 3 === 0; break;
        case 3: odwroc = (x + y) % 3 === 0; break;
        case 4: odwroc = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
        case 5: odwroc = x * y % 2 + x * y % 3 === 0; break;
        case 6: odwroc = (x * y % 2 + x * y % 3) % 2 === 0; break;
        default: odwroc = ((x + y) % 2 + x * y % 3) % 2 === 0;
      }
      if (odwroc) this.moduly[y][x] = !this.moduly[y][x];
    }
  };

  Budowa.prototype.kara = function () {
    var wynik = 0, r = this.rozmiar, m = this.moduly;
    var wzor = [true, false, true, true, true, false, true];
    function linia(wez) {
      var seria = 1;
      for (var i = 1; i < r; i++) {
        if (wez(i) === wez(i - 1)) { seria++; } else { if (seria >= 5) wynik += 3 + (seria - 5); seria = 1; }
      }
      if (seria >= 5) wynik += 3 + (seria - 5);
      for (var s = 0; s <= r - 7; s++) {
        var zgodny = true;
        for (var t = 0; t < 7; t++) if (wez(s + t) !== wzor[t]) { zgodny = false; break; }
        if (!zgodny) continue;
        var przed = true, po = true;
        for (var p = s - 4; p < s; p++) if (p >= 0 && wez(p)) przed = false;
        for (var q = s + 7; q < s + 11; q++) if (q < r && wez(q)) po = false;
        if (przed || po) wynik += 40;
      }
    }
    for (var y = 0; y < r; y++) (function (yy) { linia(function (i) { return m[yy][i]; }); })(y);
    for (var x = 0; x < r; x++) (function (xx) { linia(function (i) { return m[i][xx]; }); })(x);
    for (var a = 0; a < r - 1; a++) for (var b = 0; b < r - 1; b++) {
      var c = m[a][b];
      if (c === m[a][b + 1] && c === m[a + 1][b] && c === m[a + 1][b + 1]) wynik += 3;
    }
    var ciemne = 0;
    for (var yy = 0; yy < r; yy++) for (var xx = 0; xx < r; xx++) if (m[yy][xx]) ciemne++;
    var wszystkie = r * r;
    var k = Math.floor((Math.abs(ciemne * 20 - wszystkie * 10) + wszystkie - 1) / wszystkie) - 1;
    return wynik + Math.max(0, k) * 10;
  };

  function zakoduj(tekst) {
    var dane = utf8(tekst);
    var wersja = 0;
    for (var v = 1; v <= MAKS_WERSJA; v++) {
      if (4 + bityLicznika(v) + dane.length * 8 <= slowaDanych(v) * 8) { wersja = v; break; }
    }
    if (!wersja) throw new Error('Tekst za długi na kod QR wersji ' + MAKS_WERSJA);
    var budowa = new Budowa(wersja);
    budowa.rysujWzorce();
    budowa.rysujSlowa(dodajKorekcjeIPrzeplot(slowaZDanych(dane, wersja), wersja));
    var najlepsza = 0, najmniej = Infinity;
    for (var m = 0; m < 8; m++) {
      budowa.nalozMaske(m);
      budowa.rysujFormat(m);
      var kara = budowa.kara();
      if (kara < najmniej) { najmniej = kara; najlepsza = m; }
      budowa.nalozMaske(m);
    }
    budowa.nalozMaske(najlepsza);
    budowa.rysujFormat(najlepsza);
    return { wersja: wersja, maska: najlepsza, moduly: budowa.moduly };
  }

  function svg(tekst, ciemny, jasny) {
    var kod = zakoduj(tekst), n = kod.moduly.length, cisza = 4, bok = n + 2 * cisza, sciezka = '';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      if (kod.moduly[y][x]) sciezka += 'M' + (x + cisza) + ' ' + (y + cisza) + 'h1v1h-1z';
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + bok + ' ' + bok + '" shape-rendering="crispEdges" role="img">' +
      '<rect width="' + bok + '" height="' + bok + '" fill="' + (jasny || '#FAF0D4') + '"/>' +
      '<path d="' + sciezka + '" fill="' + (ciemny || '#300D4D') + '"/></svg>';
  }

  glob.oyeyKodQR = zakoduj;
  glob.oyeyKodQRSvg = svg;
})(typeof window !== 'undefined' ? window : globalThis);
