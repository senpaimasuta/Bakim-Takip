"use strict";
// İşyurdu bölümleri. app.js'ten önce yüklenir; ortak işlevler (e, tl, liste, formAc...) yalnız çağrılınca kullanılır.

/** İşyurdu bölümleri; ana menüdeki kartlar ve sol menü buradan çizilir. alt: aynı bölümün öbür sayfaları */
const BOLUM = [
  { h: "atolyeler", alt: ["atolye", "fiyatlar"], simge: "bina", ad: "Atölyeler & Fiyatlar", not: "Atölye şefleri, yedek görevliler ve satış fiyatları", sayi: () => `${V.atolye.length} atölye, ${V.urun.length} fiyat` },
  { h: "maliyetler", alt: ["maliyet"], simge: "para", ad: "Maliyetler", not: "Ürün maliyet hesapları ve imzalı çıktısı", sayi: () => `${V.maliyet.length} maliyet hesabı` },
  { h: "ihaleler", alt: ["ihale", "ihalecikti"], simge: "kasa", ad: "İhaleler & Alımlar", not: "İhaleler, sözleşme tutarları ve mal teslimi", sayi: () => { const n = V.ihale.filter(i => i.tamamlandi).length; return `${V.ihale.length - n} aktif${n ? `, ${n} tamamlanan` : ""} ihale`; },
    uyari: () => { const n = V.ihale.filter(i => !i.tamamlandi && i.teslimler.some(t => !t.alindi && t.tarih < V.bugun)).length; return n && `${n} ihalede teslim tarihi geçti`; } },
  { h: "temin", alt: ["temindosya"], simge: "evrak", ad: "Doğrudan Temin", not: "Lüzumdan muayene kabule kadar yedi evrak", sayi: () => `${V.temin.length} dosya` },
  { h: "rehber", alt: [], simge: "telefon", ad: "Telefon Rehberi", not: "Firma, personel ve kurum telefonları", sayi: () => `${V.rehber.length} kayıt` },
  { h: "notlar", alt: [], simge: "not", ad: "Notlar & Ajanda", not: "Yapılacak işler, takvim ve notlarınız", sayi: () => { const n = V.notlar.filter(k => !k.tarih).length; return `${V.notlar.filter(k => k.tarih && !k.yapildi).length} bekleyen iş, ${n} not`; },
    uyari: () => { const l = V.notlar.filter(sirada), g = l.filter(k => k.tarih < V.bugun).length; return [l.length - g && `Bugün ${l.length - g} iş`, g && `${g} geciken iş`].filter(Boolean).join(", "); },
    rozet: () => V.notlar.filter(sirada).length, rozetAdi: "Bugünün işleri ve gecikenler" },
  { h: "genel", alt: ["is", "firmalar", "firma", "sozlesmeler", "sozlesme", "bakimlar", "odemeler", "arsiv", "raporlar"], simge: "sozlesme", ad: "Sözleşmeler", not: "Bakım ve onarım sözleşmeleri, aylık bakımlar, firmalar ve ödemeler", sayi: () => `${V.sozlesme.filter(s => !arsivde(s)).length} aktif sözleşme`,
    uyari: () => { const n = uyarilar().filter(x => x.sira === 0).length; return n && `${n} geciken bakım`; } },
];
const anaMenu = () => ({ b: "Ana Menü", a: "Çalışmak istediğiniz bölümü seçin", h: `<div class="dortlu">${BOLUM.filter(m => duzey(m.h)).map(m => { const u = m.uyari?.(); return `<a class="kart ana-kart" href="#/${m.h}"><div><i>${ik(m.simge)}</i>${ik("ok")}</div><h2>${m.ad}</h2><p>${m.not}</p><small><b>${m.sayi()}</b>${u ? `<span class="sari-yazi">${u}</span>` : ""}</small></a>`; }).join("")}</div>` });
const sirada = k => k.tarih && !k.yapildi && k.tarih <= V.bugun;   // günü gelmiş ama yapılmamış iş
const EK_SIL = {                    // silme onayında görünen ad
  rehber: k => k.ad, atolye: k => k.ad, urun: k => k.ad, maliyet: k => `${k.yil} ${k.ad}`, ihale: k => k.kisim || k.ad, notlar: k => k.baslik || k.metin.slice(0, 60),
  gorevli: k => k.ad, temin: k => [k.no, k.yer].filter(Boolean).join(" "),
};
const KURUM_ADI = "Sinop E Tipi Kapalı ve Açık Ceza İnfaz Kurumu İşyurdu Müdürlüğü";
const bulK = (tur, id) => V[tur].find(k => k.id === +id);
const topla = (l, f) => l.reduce((n, x) => n + f(x), 0);
const ekArac = (sol, tur) => `<div class="arac ekran"><div class="dugmeler">${sol}${silDugme}</div><a class="dugme excel" href="/api/liste?tur=${tur}" download>${ik("excel")}Excel'e Aktar</a></div>`;
const ekDugme = (tur, id, ad, simge = "arti", sinif = "birincil") => `<button class="${sinif}" data-ek="${tur}|${id}">${ik(simge)}${ad}</button>`;
const islem = (tur, id, ek = "") => `<td class="sag">${ek}${simgeDugme(`data-ek="${tur}|${id}"`, "kalem", "Düzenle")}${simgeDugme(`data-sil="${tur}|${id}"`, "cop", "Sil", "k")}</td>`;
const ciktiBas = (baslik, alt) => `<header><img src="/logo.png" alt="İşyurtları Kurumu logosu" width="84" height="84"><div><p>${KURUM_ADI}</p><h2>${baslik}</h2><p class="soluk">${alt}</p></div><img src="/bayrak.svg" alt="Türk bayrağı" width="84" height="56"></header>`;
const bosAktar = (ad, h) => duzey(h) < DUZENLE ? `Henüz ${ad} yok.` : `Henüz ${ad} yok. Elle ekleyebilir ya da <a href="#/${h}/excel">Excel'den alabilirsiniz</a>.`;

// ---------- arama ----------
const ekAra = { rehber: "", ihale: "", notlar: "", temin: "" };
let rehberGrup = "", ihaleTamam = false, notSekme = "ajanda";   // son ikisi açık olan alt sekme
const aramaTemizle = () => { for (const k in ekAra) ekAra[k] = ""; rehberGrup = ""; };
const araKutu = (tur, ipucu, ek = "") => `<section class="kart"><div class="suzgec"><div class="alan" style="flex:1 1 320px"><label for="ara-${tur}">Ara</label><input id="ara-${tur}" type="search" data-ekara="${tur}" value="${e(ekAra[tur])}" placeholder="${ipucu}" autocomplete="off"></div>${ek}</div></section><div id="ek-sonuc">${EK_SONUC[tur]()}</div>`;
/** Yazılan her kelime kayıtta geçmeli; telefon ve numara boşluksuz da aranır */
function uyar(tur, alanlar) {
  const m = sade(alanlar.join(" ")), bitisik = m.replace(/\s/g, "");
  return sade(ekAra[tur]).split(/\s+/).filter(Boolean).every(k => m.includes(k) || bitisik.includes(k));
}
const EK_SONUC = {
  rehber() {
    const l = V.rehber.filter(k => (!rehberGrup || k.grup === rehberGrup) && uyar("rehber", [k.ad, k.kurum, k.birim, k.yetkili, k.telefon, k.telefon2, k.dahili, k.eposta, k.vkn, k.tckn, k.notlar])).sort((a, b) => a.ad.localeCompare(b.ad, "tr"));
    return `<p class="soluk kucuk" role="status" style="margin-bottom:10px">${l.length} kayıt</p><section class="kart tablo">${liste("rehber", ["Ad", "Telefon", "Yetkili / E-posta", "Vergi No / TCKN", ">İşlem"], l.map(k => ({ id: k.id, h: `<td><b>${e(k.ad)}</b><small>${e([{ firma: "Firma", personel: "Personel", kurum: k.kurum || "Kurum" }[k.grup], k.birim].filter(Boolean).join(", "))}</small>${k.notlar ? `<small class="metin-hucre">${e(k.notlar)}</small>` : ""}</td>
      <td class="dar-hucre">${[k.telefon, k.telefon2].filter(Boolean).map(e).join("<br>") || "-"}${k.dahili ? `<small>Dahili: ${e(k.dahili)}</small>` : ""}</td><td>${e(k.yetkili) || "-"}<small>${e(k.eposta)}</small></td>
      <td>${k.vkn ? `<span class="kimlik">VKN: ${e(k.vkn)}</span> ` : ""}${k.tckn ? `<span class="kimlik">TCKN: ${e(k.tckn)}</span>` : ""}${k.dogum_tarihi ? `<small>Doğum: ${tarih(k.dogum_tarihi)}</small>` : ""}${k.vkn || k.tckn || k.dogum_tarihi ? "" : "-"}</td>
      ${islem("rehber", k.id, k.grup === "firma" ? simgeDugme(`data-ek="firmayap|${k.id}"`, "bina", "Bakım firması olarak ekle", "y") : "")}` })), V.rehber.length ? "Aramanıza uyan kayıt yok." : bosAktar("kayıt", "rehber"))}</section>`;
  },
  ihale() {
    const l = V.ihale.filter(i => !!i.tamamlandi === ihaleTamam && i.tarih.startsWith(yil) && uyar("ihale", [i.ad, i.ikn, i.kisim, i.firma, i.vkn, i.tckn, i.telefon, i.notlar, ...i.kalemler.map(k => k.ad)]));
    return `<section class="kart tablo">${liste("ihale", ["İhale / Kısım", "Firma", "İhale Tarihi", ">Yaklaşık Maliyet", ">Sözleşme Tutarı", "Mal Teslimi", ">İşlem"], l.map(i => ({ id: i.id, h: `<td><a href="#/ihale/${i.id}"><b>${e(i.kisim || i.ad)}</b></a><small>${e([i.kisim && i.ad, i.ikn].filter(Boolean).join(", "))}</small></td>
      <td>${e(i.firma) || "-"}<small>${e(i.telefon)}</small></td><td>${tarih(i.tarih)}</td><td class="sag para-h">${i.yaklasik ? tl(i.yaklasik) : "-"}</td><td class="sag para-h"><b>${tl(ihaleToplam(i))}</b></td>
      <td class="dar-hucre">${i.teslimler.map(t => `<div>${teslimRozet(t, i.tamamlandi)} <span class="kucuk">${tarih(t.tarih)}</span></div>`).join("") || "-"}</td>${islem("ihale", i.id, simgeDugme(`data-ek="tamamla|${i.id}"`, i.tamamlandi ? "geri" : "tamam", i.tamamlandi ? "Aktif ihalelere geri al" : "Alımı tamamlandı, tamamlananlara taşı", "y"))}` })),
      !V.ihale.length ? bosAktar("ihale", "ihaleler") : V.ihale.some(i => !!i.tamamlandi === ihaleTamam) ? "Bu seçime uyan ihale yok." : ihaleTamam ? "Alımı tamamlanan ihale yok. Bütün teslimleri alınan ihale kendiliğinden buraya gelir." : "Aktif ihale yok.")}</section>
      <p class="soluk kucuk" style="margin-top:10px">${l.length} kayıt. Sözleşme tutarı toplamı: <b>${tl(topla(l, ihaleToplam))}</b>, KDV hariç birim fiyatlardan hesaplanır.</p>`;
  },
  notlar() {
    const uyan = V.notlar.filter(k => uyar("notlar", [k.baslik, k.metin, tarih(k.tarih)])), bos = m => `<p class="soluk">${ekAra.notlar.trim() ? "Aramanıza uyan kayıt yok." : m}</p>`;
    if (notSekme === "not") {
      const l = uyan.filter(k => !k.tarih).sort((a, b) => b.degisti.localeCompare(a.degisti));
      return l.length ? `<div class="not-kartlar">${l.map(k => `<article class="kart"><div class="ust">${k.baslik ? `<h2>${e(k.baslik)}</h2>` : `<p class="metin-hucre">${e(k.metin)}</p>`}<span>${notDugme(k)}</span></div>${k.baslik && k.metin ? `<p class="metin-hucre">${e(k.metin)}</p>` : ""}<small class="soluk">Son değişiklik: ${tarih(k.degisti.slice(0, 10))} ${k.degisti.slice(11, 16)}</small></article>`).join("")}</div>` : `<section class="kart">${bos("Henüz not yok.")}</section>`;
    }
    const l = uyan.filter(k => k.tarih), bekleyen = l.filter(k => !k.yapildi), biten = l.filter(k => k.yapildi).reverse();
    const grup = (ad, x, sinif = "") => x.length ? `<h3 class="${sinif}">${ad} (${x.length})</h3><ul class="ajanda">${x.map(ajandaSatir).join("")}</ul>` : "";
    return `<div class="ikili"><section class="kart"><h2>Yapılacaklar</h2>${bekleyen.length ? grup("Geciken", bekleyen.filter(k => k.tarih < V.bugun), "kirmizi") + grup("Bugün", bekleyen.filter(k => k.tarih === V.bugun), "sari-yazi") + grup("Yaklaşan", bekleyen.filter(k => k.tarih > V.bugun)) : bos("Bekleyen iş yok.")}
      ${biten.length ? `<button type="button" class="ufak" id="biten-ac" data-ek="bitenac" aria-expanded="${bitenAcik}" style="margin-top:16px">Yapılanları ${bitenAcik ? "gizle" : "göster"} (${biten.length})</button>${bitenAcik ? `<ul class="ajanda">${biten.map(ajandaSatir).join("")}</ul>` : ""}` : ""}</section>${takvim(l)}</div>`;
  },
};

// ---------- notlar ve ajanda ----------
let bitenAcik = false, takvimAy = "";
const GUNLER = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
const haftaGunu = t => (new Date(t + "T12:00").getDay() + 6) % 7;
const notDugme = k => simgeDugme(`data-ek="not|${k.id}"`, "kalem", "Düzenle") + simgeDugme(`data-sil="notlar|${k.id}"`, "cop", "Sil", "k");
function ajandaSatir(k) {
  const gun = Math.round((Date.parse(k.tarih) - Date.parse(V.bugun)) / 864e5), fark = k.yapildi ? "" : gun < 0 ? `${-gun} gün gecikti` : ["Bugün", "Yarın"][gun] || `${gun} gün sonra`;
  return `<li class="${k.yapildi ? "bitti" : ""}"><input type="checkbox" id="yap-${k.id}" data-yap="${k.id}" ${k.yapildi ? "checked" : ""} aria-label="${e(k.baslik)}: yapıldı" title="Yapıldı"><div><b>${e(k.baslik)}</b><small>${[`${tarih(k.tarih)} ${GUNLER[haftaGunu(k.tarih)]}`, k.saat, fark].filter(Boolean).join(", ")}</small>${k.metin ? `<p class="metin-hucre">${e(k.metin)}</p>` : ""}</div><span>${simgeDugme(`data-ek="notatasi|${k.id}"`, "not", "Notlar'a taşı")}${notDugme(k)}</span></li>`;
}
/** Aylık takvim. Güne tıklamak o tarihe iş ekler, işe tıklamak onu açar. */
function takvim(l) {
  const ay = takvimAy || V.bugun.slice(0, 7), gunSayisi = new Date(+ay.slice(0, 4), +ay.slice(5), 0).getDate(), git = (n, ad, simge) => `<button type="button" class="simge" id="ay-${n}" data-ek="takvimay|${n}" title="${ad}" aria-label="${ad}">${ik(simge)}</button>`;
  const hucre = n => {
    const t = `${ay}-${String(n).padStart(2, "0")}`, isler = l.filter(k => k.tarih === t);
    return `<div class="${t === V.bugun ? "bugun" : ""}"><button type="button" class="gun" data-ek="not|0|${t}" title="${tarih(t)} gününe iş ekle" aria-label="${tarih(t)} gününe iş ekle">${n}</button>${isler.slice(0, 3).map(k => `<button type="button" class="is ${k.yapildi ? "bitti" : k.tarih < V.bugun ? "gec" : ""}" data-ek="not|${k.id}" title="${e([k.saat, k.baslik].filter(Boolean).join(" "))}">${e(k.baslik)}</button>`).join("")}${isler.length > 3 ? `<small>+${isler.length - 3} iş</small>` : ""}</div>`;
  };
  return `<section class="kart"><div class="ust"><h2>${ayAdi(ay)}</h2><div class="dugmeler">${git(-1, "Önceki ay", "sol")}<button type="button" class="ufak" id="ay-0" data-ek="takvimay|0">Bugün</button>${git(1, "Sonraki ay", "ok")}</div></div>
    <div class="takvim">${["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"].map((g, i) => `<b title="${GUNLER[i]}">${g}</b>`).join("")}${"<i></i>".repeat(haftaGunu(ay + "-01"))}${Array.from({ length: gunSayisi }, (_, i) => hucre(i + 1)).join("")}</div><p class="soluk kucuk" style="margin-top:10px">İş eklemek için güne tıklayın.</p></section>`;
}

// ---------- sayfalar ----------
const ihaleToplam = i => topla(i.kalemler, k => Math.round(k.miktar * k.fiyat));
const maliyetToplam = m => topla(m.kalemler, k => k.tutar);
function teslimRozet(t, tamam) {   // tamam: alımı tamamlanan ihalede gecikme uyarısı çıkmaz
  const gun = Math.round((Date.parse(t.tarih) - Date.parse(V.bugun)) / 864e5);
  return t.alindi ? `<span class="durum yapildi">✓ Teslim alındı</span>` : tamam ? `<span class="durum">İşaretlenmedi</span>` : gun < 0 ? `<span class="durum bu_ay">Tarihi geçti</span>` : `<span class="durum gelecek">${gun ? `${gun} gün kaldı` : "Bugün"}</span>`;
}
/** Görevlinin adı rehberdeki personelle eşleşirse telefonu da görünür: "Ad SOYAD (İKM)" */
function gorevli(m) {
  if (!m) return `<span class="soluk">-</span>`;
  const ad = sade(m.replace(/\(.*?\)/g, "")).trim(), k = V.rehber.find(r => r.grup === "personel" && sade(r.ad).trim() === ad);
  return `${e(m)}${k?.telefon ? `<small>${e(k.telefon)}</small>` : ""}`;
}

/** Fiyat listesi çizelgesinin kutuları: her atölye bir kutu; KDV oranı farklı ürünler ayrı kutuda. Excel'deki tabloyla (tablolar.py) aynıdır. */
function fiyatKutulari(atolyeler) {
  return atolyeler.flatMap(a => {
    const l = V.urun.filter(u => u.atolye_id === a.id), ad = a.ad.toLocaleUpperCase("tr") + (/atölye|depo/.test(a.ad.toLocaleLowerCase("tr")) ? "" : " ATÖLYESİ");
    return [...new Set(l.map(u => u.kdv))].map(kdv => ({ ad, kdv, l: l.filter(u => u.kdv === kdv) }));
  });
}
const fiyatPano = k => `<table><colgroup><col><col style="width:20.5%"><col style="width:18.5%"><col style="width:20.5%"></colgroup><tbody><tr class="sari baslik"><td colspan="4">${e(k.ad)} (KDV %${k.kdv})</td></tr><tr class="ust-ad"><td></td><td class="r">KDV HARİÇ</td><td class="r">KDV (%${k.kdv})</td><td class="r">KDV DAHİL</td></tr>${k.l.map(u => `<tr><td>${e(u.ad)}</td>${[u.haric, u.dahil - u.haric, u.dahil].map(x => `<td class="r">₺${para(x)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
/** Kutuları iki sütuna böler: en uzundan başlayıp hep kısa kalan sütuna konur, sütun içinde sıra korunur */
function ikiSutun(l, boyu) {
  const sutun = [[], []], boy = [0, 0];
  for (const x of [...l].sort((a, b) => boyu(b) - boyu(a))) { const n = boy[1] < boy[0] ? 1 : 0; sutun[n].push(x); boy[n] += boyu(x); }
  sutun.forEach(x => x.sort((a, b) => l.indexOf(a) - l.indexOf(b)));
  return sutun[1].includes(l[0]) ? sutun.reverse() : sutun;
}

/** Çizelgede bir ihalenin kutusu */
function ihalePano(i) {
  const buyuk = m => e(m.toLocaleUpperCase("tr")), satir = (ad, d, sinif = "") => `<tr class="${sinif}"><td>${ad}</td><td class="c" colspan="3">${d}</td></tr>`, boy = m => `<tr class="sari baslik"><td colspan="4">${m}</td></tr>`;
  const teslim = i.teslimler.length ? i.teslimler : [{ ad: "", tarih: "" }];
  return `<table><colgroup><col style="width:39%"><col style="width:22%"><col style="width:17%"><col style="width:22%"></colgroup><tbody>${boy([buyuk(i.ad), e(i.ikn)].filter(Boolean).join(" - "))}${i.kisim ? boy(buyuk(i.kisim)) : ""}
    ${satir("İhale Tarihi", tarih(i.tarih))}${satir("Yaklaşık Maliyet:", i.yaklasik ? para(i.yaklasik) : "")}<tr class="sari"><td class="c" colspan="4">${buyuk(i.firma)}</td></tr>
    ${satir(i.tckn ? i.vkn ? "Vergi Kimlik No / T.C.K.N." : "T.C.K.N.:" : "Vergi Kimlik No:", e([i.vkn, i.tckn].filter(Boolean).join(" / ")), "sari")}
    <tr><td>Cinsi</td><td>Miktar</td><td>Birim Fiyat</td><td>Toplam</td></tr>${i.kalemler.map(k => `<tr class="yesil"><td>${e(k.ad)}</td><td>${k.miktar.toLocaleString("tr-TR", { minimumFractionDigits: 2 })}</td><td>${para(k.fiyat)}</td><td>${para(Math.round(k.miktar * k.fiyat))}</td></tr>`).join("")}
    ${i.kalemler.length > 1 ? `<tr class="yesil"><td class="r" colspan="3">TOPLAM</td><td>${para(ihaleToplam(i))}</td></tr>` : ""}
    <tr><td>Tel: ${e(i.telefon)}</td><td class="c" colspan="2">Sözleşme Tarihi</td><td class="kirmizi-z">${i.sozlesme_tarihi ? tarih(i.sozlesme_tarihi) : ""}</td></tr>
    ${teslim.map((t, n) => `<tr>${n ? "" : `<td class="c" rowspan="${teslim.length}">Mal Teslim:</td>`}<td class="c" colspan="2">${e(t.ad)}</td><td class="turuncu">${t.tarih ? tarih(t.tarih) : ""}</td></tr>`).join("")}
    <tr><td class="c" colspan="4">Sözleşme Harcı ve Karar Pulu ${i.pul_harc ? "Tahsil Edildi." : "Tahsil Edilmedi."}</td></tr></tbody></table>`;
}

const EK_SAYFA = {
  rehber: () => ({ b: "Telefon Rehberi", a: "Firma, personel ve kurum telefonları", h: ekArac(ekDugme("rehber", 0, "Yeni Kayıt Ekle"), "rehber") + araKutu("rehber", "Ad, telefon, yetkili, vergi no",
    `<div class="alan"><label for="rehber-grup">Grup</label><select id="rehber-grup">${[["", "Tümü"], ["firma", "Firmalar"], ["personel", "Personel"], ["kurum", "Kurumlar"]].map(([d, m]) => secenek(d, m, d === rehberGrup)).join("")}</select></div>`) }),

  atolyeler: () => ({ b: "Atölyeler & Fiyatlar", a: "Atölye görevlileri ve satış fiyatları", h: ekArac(ekDugme("atolye", 0, "Yeni Atölye Ekle") + `<a class="dugme" href="#/fiyatlar">${ik("yazici")}Fiyat Listesi</a>`, "atolye") +
    `<section class="kart tablo">${liste("atolye", ["Atölye", "Atölye Şefi", "1. Yedek", "2. Yedek", "Fiyatlar", ">İşlem"], V.atolye.map(a => { const n = V.urun.filter(u => u.atolye_id === a.id).length; return { id: a.id, h: `<td><a href="#/atolye/${a.id}"><b>${e(a.ad)}</b></a></td><td>${gorevli(a.sef)}</td><td>${gorevli(a.yedek1)}</td><td>${gorevli(a.yedek2)}</td><td><a class="dar-hucre" href="#/atolye/${a.id}">${n ? `${n} ürün` : "Fiyat ekle"}</a></td>${islem("atolye", a.id)}` }; }), bosAktar("atölye", "atolyeler"))}</section>` }),

  atolye(id) {
    const a = bulK("atolye", id), fiyatVar = V.urun.some(u => u.atolye_id === +id);
    if (!a) return yok("Atölye");
    return { b: a.ad, a: "Görevliler ve satış fiyatları", h: ekArac(ekDugme("urun", `0|${a.id}`, "Ürün / Hizmet Ekle") + ekDugme("atolye", a.id, "Atölyeyi Düzenle", "kalem", "") + (fiyatVar ? `<a class="dugme" href="#/fiyatlar/${a.id}">${ik("yazici")}Fiyat Listesi</a>` : ""), "atolye") +
      `<section class="kart"><dl class="bilgi"><div><dt>Atölye şefi</dt><dd>${gorevli(a.sef)}</dd></div><div><dt>1. yedek görevli</dt><dd>${gorevli(a.yedek1)}</dd></div><div><dt>2. yedek görevli</dt><dd>${gorevli(a.yedek2)}</dd></div>${a.notlar ? `<div><dt>Notlar</dt><dd>${e(a.notlar)}</dd></div>` : ""}</dl></section>
      <section class="kart tablo">${liste("urun", ["Ürün / Hizmet", ">KDV Hariç", ">KDV", ">KDV Dahil", ">İşlem"], V.urun.filter(u => u.atolye_id === a.id).map(u => ({ id: u.id, h: `<td><b>${e(u.ad)}</b></td><td class="sag para-h">${tl(u.haric)}</td><td class="sag para-h">${tl(u.dahil - u.haric)}<small>%${u.kdv}</small></td><td class="sag para-h"><b>${tl(u.dahil)}</b></td>${islem("urun", u.id)}` })), "Bu atölyenin fiyatı girilmemiş.")}</section>` };
  },

  /** sec: boş (hepsi tek çizelgede), "ayri" (her atölye ayrı sayfada) ya da atölyenin no'su */
  fiyatlar(sec = "") {
    const dolu = V.atolye.filter(a => V.urun.some(u => u.atolye_id === a.id)), biri = sec && sec !== "ayri" ? bulK("atolye", sec) : null, l = biri ? dolu.filter(a => a === biri) : dolu;
    if (sec && sec !== "ayri" && !biri) return yok("Atölye");
    const sayfa = ic => `<h2>SİNOP E TİPİ KAPALI VE AÇIK C.İ.K. İŞYURDU MÜDÜRLÜĞÜ FİYAT LİSTESİDİR.</h2>${ic}`;
    return { b: "Fiyat Listesi", a: biri ? biri.ad : sec ? "Her atölye ayrı sayfada" : "Bütün atölyelerin satış fiyatları", h: `<div class="arac ekran"><div class="dugmeler"><button class="birincil" data-yazdir ${l.length ? "" : "disabled"}>${ik("yazici")}Çıktı Al</button>${l.length ? `<a class="dugme excel" href="/api/liste?tur=urun&atolye=${sec}" download>${ik("excel")}Tabloya Dök</a>` : ""}</div><a class="kucuk" href="#/atolyeler">Atölyelere dön</a></div>
      <section class="kart ekran"><div class="suzgec"><div class="alan" style="width:320px"><label for="fiyat-atolye">Hangi atölye?</label><select id="fiyat-atolye">${secenek("", "Bütün atölyeler, tek çizelge", !sec) + secenek("ayri", "Bütün atölyeler, her biri ayrı sayfada", sec === "ayri") + [...dolu, ...(biri && !l.length ? [biri] : [])].map(a => secenek(a.id, a.ad, a === biri)).join("")}</select></div></div></section>
      ${!l.length ? `<section class="kart bos">Henüz fiyat girilmedi.</section>` : `<style>@page{size:A4 portrait;margin:8mm}</style><div class="evrak-alan"><article class="evrak pano fiyat ${sec ? "tek" : ""}">${sec ? l.map(a => `<section>${sayfa(fiyatKutulari([a]).map(fiyatPano).join(""))}</section>`).join("") : sayfa(ikiSutun(fiyatKutulari(l), k => k.l.length + 2).map(x => `<div>${x.map(fiyatPano).join("")}</div>`).join(""))}</article></div>`}` };
  },

  maliyetler: () => ({ b: "Maliyetler", a: "Ürün maliyet hesapları (KDV hariç)", yil: true, h: ekArac(ekDugme("maliyet", 0, "Yeni Maliyet Ekle"), "maliyet") +
    `<section class="kart tablo">${liste("maliyet", ["Ürün", ">Toplam Maliyet", ">Talep Edilen", ">Önceki Yıl", ">Aradaki Fark", ">İşlem"], V.maliyet.filter(m => !yil || String(m.yil) === yil).map(m => ({ id: m.id, h: `<td><a href="#/maliyet/${m.id}"><b>${e(m.ad)}</b></a><small>${m.yil} yılı, ${m.kalemler.length} gider</small></td><td class="sag para-h"><b>${tl(maliyetToplam(m))}</b></td><td class="sag para-h">${tl(m.talep)}</td><td class="sag para-h">${m.onceki ? tl(m.onceki) : "-"}</td><td class="sag para-h">${m.onceki ? tl(m.talep - m.onceki) : "-"}</td>
      ${islem("maliyet", m.id, simgeDugme(`data-ek="maliyetyeni|${m.id}"`, "yenile", "Sonraki yıl için kopyala", "y"))}` })), V.maliyet.length ? "Bu yıla ait maliyet yok." : bosAktar("maliyet", "maliyetler"))}</section>` }),

  maliyet(id) {
    const m = bulK("maliyet", id);
    if (!m) return yok("Maliyet");
    const t = maliyetToplam(m), satir = (ad, k) => `<tr><td colspan="2">${ad}</td><td class="sag">${tl(k)}</td></tr>`;
    return { b: `${m.yil} Yılı ${m.ad} Maliyeti`, a: "KDV hariç", h: `<div class="arac ekran"><div class="dugmeler"><button class="birincil" data-yazdir>${ik("yazici")}Çıktı Al</button>${ekDugme("maliyetyeni", m.id, `${m.yil + 1} İçin Kopyala`, "yenile", "")}${ekDugme("maliyet", m.id, "Düzenle", "kalem", "")}</div><a class="kucuk" href="#/maliyetler">Tüm maliyetler</a></div>
      <section class="kart cikti maliyet-cikti">${ciktiBas(`${m.yil} Yılı ${e(m.ad)} Maliyeti`, "KDV hariç")}<div class="kaydir"><table><thead><tr><th>Gider</th><th>Not</th><th class="sag">Tutar</th></tr></thead><tbody>${m.kalemler.map(k => `<tr><td>${e(k.ad)}</td><td>${e(k.not)}</td><td class="sag">${tl(k.tutar)}</td></tr>`).join("")}</tbody>
      <tfoot>${satir("Toplam maliyet", t)}${satir("Talep edilen", m.talep)}${m.onceki ? satir(`${m.yil - 1} yılı fiyatı`, m.onceki) + satir("Aradaki fark", m.talep - m.onceki) : ""}</tfoot></table></div>
      <p class="ekran soluk kucuk" style="margin-top:10px">Talep edilen fiyat, toplam maliyetten ${tl(Math.abs(m.talep - t))} ${m.talep < t ? "düşük" : "yüksek"}.</p>${m.notlar ? `<p style="margin-top:10px">${e(m.notlar)}</p>` : ""}
      ${m.imzalar.length ? `<div class="imzalar">${m.imzalar.map(i => `<div><b>${e(i.ad)}</b>${e(i.gorev)}</div>`).join("")}</div>` : ""}</section>` };
  },

  ihaleler: a => (ihaleTamam = a === "tamam", { b: "İhaleler & Alımlar", a: "İhale, sözleşme ve mal teslim takibi", yil: true, h: ekArac(ekDugme("ihale", 0, "Yeni İhale Ekle") + (ihaleTamam ? "" : `<button data-ek="ihalecikti">${ik("yazici")}Seçilenlerin Çıktısını Al<span data-secim-say></span></button>`), "ihale") + araKutu("ihale", "Firma, ihale kayıt no, malzeme") }),

  ihale(id) {
    const i = bulK("ihale", id);
    if (!i) return yok("İhale");
    const t = ihaleToplam(i), alan = (a, d) => `<div><dt>${a}</dt><dd>${d || '<span class="soluk">Girilmedi</span>'}</dd></div>`;
    return { b: i.kisim || i.ad, a: [i.kisim && i.ad, i.ikn].filter(Boolean).join(", "), h: `<div class="arac"><a class="kucuk" href="#/ihaleler${i.tamamlandi ? "/tamam" : ""}">${i.tamamlandi ? "Alımı tamamlananlar" : "Aktif ihaleler"}</a><div class="dugmeler">${i.tamamlandi ? '<span class="durum yapildi">✓ Alımı tamamlandı</span>' : ""}${ekDugme("tamamla", i.id, i.tamamlandi ? "Aktif İhalelere Geri Al" : "Alımı Tamamlandı", i.tamamlandi ? "geri" : "tamam", "")}${ekDugme("ihale", i.id, "İhaleyi Düzenle", "kalem")}</div></div>
      <section class="kart"><dl class="bilgi">${alan("Firma", e(i.firma))}${alan("Vergi No / TCKN", e([i.vkn, i.tckn].filter(Boolean).join(" / ")))}${alan("Telefon", e(i.telefon))}${alan("İhale tarihi", tarih(i.tarih))}${alan("Sözleşme tarihi", tarih(i.sozlesme_tarihi))}${alan("Harç ve karar pulu", i.pul_harc ? '<span class="durum yapildi">✓ Tahsil edildi</span>' : '<span class="durum bu_ay">Tahsil edilmedi</span>')}${i.notlar ? alan("Notlar", e(i.notlar)) : ""}</dl></section>
      <section class="kart"><div class="rakamlar"><div><span>Yaklaşık maliyet</span><b>${tl(i.yaklasik)}</b></div><div><span>Sözleşme tutarı</span><b>${tl(t)}</b></div>${i.yaklasik ? `<div><span>Yaklaşık maliyete oranı</span><b>%${(t / i.yaklasik * 100).toLocaleString("tr-TR", { maximumFractionDigits: 1 })}</b></div>` : ""}</div></section>
      <section class="kart tablo"><h2 class="tablo-bas">Kalemler</h2><div class="kaydir"><table><thead><tr><th>Cinsi</th><th class="sag">Miktar</th><th class="sag">Birim Fiyat</th><th class="sag">Toplam</th></tr></thead><tbody>${i.kalemler.map(k => `<tr><td><b>${e(k.ad)}</b></td><td class="sag">${k.miktar.toLocaleString("tr-TR")}</td><td class="sag para-h">${tl(k.fiyat)}</td><td class="sag para-h">${tl(Math.round(k.miktar * k.fiyat))}</td></tr>`).join("") || `<tr><td class="bos" colspan="4">Kalem girilmedi.</td></tr>`}</tbody><tfoot><tr><td colspan="3">Toplam</td><td class="sag para-h">${tl(t)}</td></tr></tfoot></table></div></section>
      <section class="kart"><h2>Mal Teslimi</h2>${i.teslimler.length ? `<ul class="uyarilar">${i.teslimler.map((x, n) => `<li>${teslimRozet(x, i.tamamlandi)}<span>${e(x.ad)}, son tarih ${tarih(x.tarih)}</span><button class="ufak" data-ek="teslim|${i.id}|${n}">${x.alindi ? "Geri al" : "Teslim alındı"}</button></li>`).join("")}</ul>` : `<p class="soluk">Teslim tarihi girilmedi.</p>`}</section>` };
  },

  /** Listede seçilen ihaleler, panoya asılan ihale takip çizelgesi düzeninde. idler: "3-5-9" */
  ihalecikti(idler = "") {
    const sec = idler.split("-").map(Number), l = V.ihale.filter(i => sec.includes(i.id)).sort((a, b) => a.tarih.localeCompare(b.tarih));
    if (!l.length) return yok("İhale");
    const sutun = ikiSutun(l, i => 10 + !!i.kisim + i.kalemler.length + (i.kalemler.length > 1) + (i.teslimler.length || 1));
    return { b: "İhale Takip Çizelgesi", a: `${l.length} ihale`, h: `<div class="arac ekran"><button class="birincil" data-yazdir>${ik("yazici")}Çıktı Al</button><a class="kucuk" href="#/ihaleler">Aktif ihaleler</a></div>
      <style>@page{size:A4 portrait;margin:8mm}</style><div class="evrak-alan"><article class="evrak pano">${sutun.map(x => `<div>${x.map(ihalePano).join("")}</div>`).join("")}</article></div>` };
  },

  notlar(a) {
    notSekme = a === "not" ? "not" : "ajanda";
    const n = V.notlar.filter(k => !k.tarih).length, ajanda = notSekme === "ajanda";
    return { b: "Notlar & Ajanda", a: ajanda ? "Tarihli işler ve takvim" : "Kaydettiğiniz notlar", h: sekmeler("notlar", [["", "takvim", `Ajanda (${V.notlar.filter(k => k.tarih && !k.yapildi).length})`], ["/not", "not", `Notlar (${n})`]], ajanda ? "" : "/not") +
      `<div class="arac"><div class="dugmeler">${ajanda ? ekDugme("not", `0|${V.bugun}`, "Yeni İş Ekle") : ekDugme("not", 0, "Yeni Not Ekle")}</div></div>` + araKutu("notlar", ajanda ? "İş, açıklama, tarih" : "Başlık ya da not metni") };
  },

  yenilikler: () => ({ b: "Güncelleme Notları", a: "Programda son yapılan değişiklikler", h: V.surumler.map(([s, t, l], i) => `<section class="kart"><div class="ust"><h2>Sürüm ${e(s)}</h2><span>${i ? "" : '<span class="durum yapildi">Yüklü sürüm</span> '}<span class="soluk kucuk">${tarih(t)}</span></span></div><ul class="yenilikler">${l.map(m => `<li>${e(m)}</li>`).join("")}</ul></section>`).join("") }),
};

/** Sayfa içi sekmeler. l: [adresin sonu, simge, ad] */
const sekmeler = (h, l, acik) => `<nav class="sekmeler ekran" aria-label="Sayfa sekmeleri">${l.map(([yol, simge, ad]) => `<a href="#/${h}${yol}" ${yol === acik ? 'aria-current="page"' : ""}>${ik(simge)}${ad}</a>`).join("")}</nav>`;

/** Listelerin "Excel'den Al" sekmesi. tur: bu sayfaya ait kayıtlar */
const EXCEL_AL = {
  atolyeler: { liste: "Atölyeler", tur: ["atolye", "urun"], ne: "atölye ya da fiyat", dosya: "atölye bilgileri ve atölye fiyatları dosyalarını" },
  maliyetler: { liste: "Maliyetler", tur: ["maliyet"], ne: "maliyet", dosya: "maliyetler dosyasını" },
  ihaleler: { listeler: () => { const n = V.ihale.filter(i => i.tamamlandi).length; return [["", "kasa", `Aktif İhaleler (${V.ihale.length - n})`], ["/tamam", "tamam", `Alımı Tamamlananlar (${n})`]]; }, tur: ["ihale"], ne: "ihale", dosya: "ihale takip dosyasını" },
  rehber: { liste: "Rehber", tur: ["rehber"], ne: "telefon kaydı", dosya: "firma ve personel telefonları dosyasını" },
};
const aktarSonuc = {};
const excelKart = (h, x, ek = "") => `<section class="kart"><h2>Excel'den Al</h2><p style="margin-bottom:14px;max-width:75ch">${x.anlat || `Bilgisayarınızdaki ${x.dosya} seçin. Bu programın "Excel'e Aktar" düğmesiyle başka bilgisayarda çıkardığınız dosya da olur. Birden fazla dosya seçebilirsiniz.`}</p>
      <div class="dugmeler"><button type="button" class="birincil" id="aktar-sec" data-sayfa="${h}">${ik("excel")}Excel Dosyası Seç</button>${ek}</div><p class="soluk kucuk" style="margin-top:14px;max-width:75ch">Programdaki kayıtlar değişmez, kayıtlı olanlar ikinci kez eklenmez. Önce yedek alınır. Excel dosyanız değişmez.</p></section><div id="aktar-sonuc" role="status">${aktarSonuc[h] || ""}</div>`;
for (const [h, x] of Object.entries(EXCEL_AL)) {
  const asil = EK_SAYFA[h], sekme = acik => sekmeler(h, [...(x.listeler?.() || [["", BOLUM.find(m => m.h === h).simge, x.liste]]), ["/excel", "excel", "Excel'den Al"]], acik);
  EK_SAYFA[h] = a => {
    const p = asil(a), excel = a === "excel";
    return !excel ? { ...p, h: sekme(a ? "/" + a : "") + p.h } : { b: p.b, a: "Excel dosyasındaki bilgileri programa alır", h: sekme("/excel") + excelKart(h, x) };
  };
}

const AKTAR_ADI = { rehber: "rehber kaydı", atolye: "atölye", urun: "ürün fiyatı", maliyet: "maliyet", ihale: "ihale", temin: "doğrudan temin dosyası" };
async function dosyaAktar(dosyalar, sayfa) {
  const x = EXCEL_AL[sayfa], yaz = h => { aktarSonuc[sayfa] = h; const s = $("#aktar-sonuc"); if (s && $("#aktar-sec").dataset.sayfa === sayfa) s.innerHTML = h; }, say = o => Object.entries(o).map(([k, n]) => `${n} ${AKTAR_ADI[k]}`).join(", ");
  const dugme = $("#aktar-sec"); if (dugme) dugme.disabled = true;
  yaz(`<section class="kart">Alınıyor…</section>`);
  let h = "", ekli = false;
  for (const d of dosyalar) {
    try {
      let ic;
      try { ic = await d.arrayBuffer(); } catch { throw new Error("Dosya açılamadı. Excel'de açıksa kapatıp yeniden seçin."); }
      const v = await istek("/api/aktar", new Blob([ic])), var_ = x.tur.some(t => v.eklenen[t] || v.atlanan[t]);
      ekli ||= x.tur.some(t => v.eklenen[t]);
      h += `<section class="kart" style="margin-bottom:16px"><h2>${e(d.name)}</h2><p>${say(v.eklenen) ? `<span class="yesil-yazi">Eklendi: ${say(v.eklenen)}.</span>` : "Yeni kayıt eklenmedi."}</p>${say(v.atlanan) ? `<p class="soluk">Zaten kayıtlı: ${say(v.atlanan)}.</p>` : ""}${var_ ? "" : `<p class="sari-yazi">Bu dosyada ${x.ne} bulunamadı. Bu sayfa için ${x.dosya} seçin.</p>`}${v.taninmayan.length ? `<p class="sari-yazi">Tanınmayan sayfa: ${v.taninmayan.map(e).join(", ")}.</p>` : ""}
        ${v.uyarilar.length ? `<p style="margin-top:12px"><b>Kontrol edin (${v.uyarilar.length})</b></p><ul>${v.uyarilar.map(u => `<li>${e(u)}</li>`).join("")}</ul>` : ""}</section>`;
    } catch (hata) { h += `<section class="kart" style="margin-bottom:16px"><h2>${e(d.name)}</h2><p class="kirmizi">${e(hata.message)}</p></section>`; }
  }
  await yenile();
  yaz((ekli ? `<p style="margin-bottom:16px"><a class="dugme" href="#/${sayfa}">${ik("ok")}Listeyi Gör</a></p>` : "") + h);
}

document.addEventListener("click", ev => {
  const d = ev.target.closest("#aktar-sec");
  if (!d) return;
  // Kutu sayfanın dışında durur: dosya penceresi kapanınca sayfa tazelenir, içindeki kutu seçimle birlikte silinirdi.
  const kutu = document.createElement("input"), sayfa = d.dataset.sayfa;
  Object.assign(kutu, { type: "file", multiple: true, accept: ".xls,.xlsx,.xlsm" });
  kutu.onchange = () => kutu.files.length && dosyaAktar([...kutu.files], sayfa).catch(x => bildir(x.message, true));
  dosyaAktar.kutu = kutu;  // pencere açıkken bellekten atılmasın
  kutu.click();
});

// ---------- formlar ----------
/** Satır eklenip silinebilen alan. sutunlar: [alan, başlık, genişlik, tür ("para", "sayi", "date", "kutu", "gizli" ya da boş)] */
const SATIR = {};
function satirKutu(ad, etiket, sutunlar, satirlar) {
  SATIR[ad] = sutunlar;
  return `<div class="bolum"><span class="etiket">${etiket}</span><div class="satirlar" data-satirlar="${ad}" style="--sutun:${sutunlar.map(s => s[2]).join(" ")} 30px"><div class="satir-bas">${sutunlar.filter(s => s[3] !== "gizli").map(s => `<span>${s[1]}</span>`).join("")}</div>${(satirlar.length ? satirlar : [{}]).map(x => satirYaz(ad, x)).join("")}</div>
    <div class="arac"><button type="button" class="ufak" data-satir-ekle="${ad}">${ik("arti")}Satır ekle</button><b class="kucuk" data-toplam="${ad}"></b></div></div>`;
}
const satirYaz = (ad, x) => `<div class="satir">${SATIR[ad].map(([a, baslik, , tur]) => { const d = x[a]; return `<input data-s="${a}" aria-label="${baslik}" autocomplete="off" ${tur === "kutu" ? `type="checkbox" ${d ? "checked" : ""}` : `type="${tur === "date" ? "date" : tur === "gizli" ? "hidden" : "text"}" value="${e(d === undefined ? "" : tur === "para" ? para(d) : tur === "sayi" ? d.toLocaleString("tr-TR") : d)}" ${tur === "para" || tur === "sayi" ? 'inputmode="decimal" class="mono"' : ""}`}>`; }).join("")}<button type="button" class="simge k" data-satir-sil title="Satırı sil" aria-label="Satırı sil">${ik("cop")}</button></div>`;
function satirOku(f, ad, sessiz) {
  return $$(`[data-satirlar="${ad}"] .satir`, f).filter(r => $$("input:not([type=checkbox], [type=hidden])", r).some(i => i.value.trim())).map(r => Object.fromEntries(SATIR[ad].map(([a, baslik, , tur]) => {
    const i = $(`[data-s="${a}"]`, r), k = tur === "para" || tur === "sayi" ? kurusOku(i.value) : 0;
    if (k === null && !sessiz) { i.focus(); throw new Error(`${baslik} anlaşılamadı: ${i.value}`); }
    return [a, tur === "kutu" ? i.checked : tur === "para" ? k || 0 : tur === "sayi" ? (k || 0) / 100 : i.value];
  })));
}
const toplamKur = (ad, hesap) => f => { const g = () => $(`[data-toplam="${ad}"]`, f).textContent = `Toplam: ${tl(topla(satirOku(f, ad, true), hesap))}`; f.addEventListener("input", g); g(); };
const tamSayi = (f, ad, etiket) => { const n = f[ad].value.trim(); if (!/^\d+$/.test(n)) { f[ad].focus(); throw new Error(`${etiket} rakamla girilmelidir.`); } return +n; };
const kaydetEk = async (tur, v) => (await istek("/api/" + tur, v)).id;

const EK_FORM = {
  rehber(id) {
    const k = bulK("rehber", id) || { grup: rehberGrup || "firma" };
    formAc(id ? "Rehber Kaydını Düzenle" : "Rehbere Ekle",
      secKutu("grup", "Grup", secenek("firma", "Firma", k.grup === "firma") + secenek("personel", "Personel", k.grup === "personel") + secenek("kurum", "Kurum", k.grup === "kurum"), { zorunlu: 1 }) + kutu("ad", "Ad", k.ad, { zorunlu: 1 }) +
      kutu("kurum", "Kurum", k.kurum) + kutu("birim", "Birim", k.birim) + kutu("telefon", "Telefon", k.telefon, { tur: "tel" }) + kutu("telefon2", "Telefon 2", k.telefon2, { tur: "tel" }) + kutu("dahili", "Dahili Telefon", k.dahili) + kutu("eposta", "E-posta", k.eposta) +
      kutu("yetkili", "Yetkili Kişi", k.yetkili) + kutu("vkn", "Vergi No (10 Hane)", k.vkn, { mono: 1, ek: 'inputmode="numeric" maxlength="10"' }) + kutu("tckn", "TCKN (11 Hane)", k.tckn, { mono: 1, ek: 'inputmode="numeric" maxlength="11"' }) + kutu("dogum_tarihi", "Doğum Tarihi", k.dogum_tarihi, { tur: "date" }) + kutu("notlar", "Notlar", k.notlar, { genis: 1, cok: 1 }),
      (x, kid) => kaydetEk("rehber", { id: kid || +id || null, ...oku(x, "grup", "ad", "kurum", "birim", "telefon", "telefon2", "dahili", "eposta", "yetkili", "vkn", "tckn", "dogum_tarihi", "notlar") }),
      { kur: x => { const g = () => { const gr = x.grup.value, goster = (a, ok) => x[a].closest(".alan").hidden = !ok; ["kurum", "birim"].forEach(a => goster(a, gr === "kurum")); ["yetkili", "vkn", "tckn", "dogum_tarihi"].forEach(a => goster(a, gr === "firma")); }; x.grup.addEventListener("change", g); g(); } });
  },
  atolye(id) {
    const a = bulK("atolye", id) || {}, kisi = `<datalist id="l-kisi">${V.rehber.filter(r => r.grup === "personel").map(r => `<option value="${e(r.ad)}">`).join("")}</datalist>`;
    formAc(id && +id ? "Atölyeyi Düzenle" : "Yeni Atölye Ekle", kutu("ad", "Atölye Adı", a.ad, { genis: 1, zorunlu: 1 }) + kutu("sef", "Atölye Şefi", a.sef, { genis: 1, ek: 'list="l-kisi"' }) + kutu("yedek1", "1. Yedek Görevli", a.yedek1, { ek: 'list="l-kisi"' }) + kutu("yedek2", "2. Yedek Görevli", a.yedek2, { ek: 'list="l-kisi"' }) + kutu("notlar", "Notlar", a.notlar, { genis: 1, cok: 1 }) + kisi,
      (x, kid) => kaydetEk("atolye", { id: kid || +id || null, ...oku(x, "ad", "sef", "yedek1", "yedek2", "notlar") }));
  },
  urun(id, atolyeId) {
    const u = bulK("urun", id) || { atolye_id: +atolyeId, kdv: V.urun.findLast(x => x.atolye_id === +atolyeId)?.kdv ?? 20 };
    formAc(+id ? "Fiyatı Düzenle" : "Ürün / Hizmet Ekle", kutu("ad", "Ürün / Hizmet Adı", u.ad, { genis: 1, zorunlu: 1 }) + kutu("kdv", "KDV Oranı (%)", u.kdv, { zorunlu: 1, mono: 1, genis: 1, ek: 'inputmode="numeric"' }) + paraKutu("haric", "KDV Hariç Fiyat (TL)", u.haric, { zorunlu: 1 }) + paraKutu("dahil", "KDV Dahil Fiyat (TL)", u.dahil, { zorunlu: 1, not: "Birini yazınca öbürü hesaplanır, sonra elle yuvarlayabilirsiniz." }),
      (x, kid) => kaydetEk("urun", { id: kid || +id || null, atolye_id: u.atolye_id, ad: x.ad.value, kdv: tamSayi(x, "kdv", "KDV oranı"), haric: paraOku(x, "haric", "KDV hariç fiyat"), dahil: paraOku(x, "dahil", "KDV dahil fiyat") }),
      { kur: x => x.addEventListener("input", ev => {
        const k = +x.kdv.value, a = ev.target.name, d = kurusOku(x[a === "dahil" ? "dahil" : "haric"].value);
        if (!["kdv", "haric", "dahil"].includes(a) || !d || !Number.isFinite(k)) return;
        if (a === "dahil") { if (!+id) x.haric.value = para(Math.round(d * 100 / (100 + k))); } else x.dahil.value = para(Math.round(d * (100 + k) / 100));
      }) });
  },
  maliyet(id, _, kaynak) {
    const m = bulK("maliyet", id) || kaynak || { yil: +V.bugun.slice(0, 4), kalemler: [], imzalar: sorumluImza(V.maliyet[0]?.imzalar) };
    formAc(+id ? "Maliyeti Düzenle" : kaynak ? `${m.yil} Yılı İçin Kopyala` : "Yeni Maliyet Ekle", kutu("ad", "Ürün Adı", m.ad, { zorunlu: 1 }) + kutu("yil", "Yıl", m.yil, { zorunlu: 1, mono: 1, ek: 'inputmode="numeric" maxlength="4"' }) +
      satirKutu("kalemler", "Giderler (KDV hariç, TL)", [["ad", "Gider", "2fr"], ["tutar", "Tutar", "1fr", "para"], ["not", "Not", "1fr"]], m.kalemler) + paraKutu("talep", "Talep Edilen Fiyat (TL)", m.talep) + paraKutu("onceki", "Önceki Yılın Fiyatı (TL)", m.onceki) +
      satirKutu("imzalar", "Çıktıdaki imzalar", [["ad", "Ad Soyad", "1fr"], ["gorev", "Görevi", "1fr"]], m.imzalar) + kutu("notlar", "Notlar", m.notlar, { genis: 1, cok: 1 }),
      (x, kid) => kaydetEk("maliyet", { id: kid || +id || null, ad: x.ad.value, yil: tamSayi(x, "yil", "Yıl"), kalemler: satirOku(x, "kalemler"), imzalar: satirOku(x, "imzalar"), talep: paraOku(x, "talep", "Talep edilen fiyat"), onceki: paraOku(x, "onceki", "Önceki yılın fiyatı"), notlar: x.notlar.value }),
      { kur: toplamKur("kalemler", k => k.tutar) });
  },
  maliyetyeni(id) { const m = bulK("maliyet", id); EK_FORM.maliyet(0, 0, { ...m, imzalar: sorumluImza(m.imzalar), yil: m.yil + 1, onceki: m.talep, talep: 0 }); },
  ihale(id) {
    const i = bulK("ihale", id) || { kalemler: [], teslimler: [], tarih: V.bugun };
    formAc(+id ? "İhaleyi Düzenle" : "Yeni İhale Ekle", kutu("ad", "Alımın Adı", i.ad, { genis: 1, zorunlu: 1, ek: 'placeholder="Örn: Pantolon kumaşı alımı"' }) + kutu("ikn", "İhale Kayıt No", i.ikn, { mono: 1, ek: 'placeholder="2026/123456"' }) + kutu("kisim", "Kısım", i.kisim) +
      kutu("tarih", "İhale Tarihi", i.tarih, { tur: "date", zorunlu: 1 }) + paraKutu("yaklasik", "Yaklaşık Maliyet (TL)", i.yaklasik) + kutu("firma", "Firma", i.firma, { genis: 1 }) + kutu("vkn", "Vergi No (10 Hane)", i.vkn, { mono: 1, ek: 'inputmode="numeric" maxlength="10"' }) + kutu("tckn", "TCKN (11 Hane)", i.tckn, { mono: 1, ek: 'inputmode="numeric" maxlength="11"' }) +
      kutu("telefon", "Telefon", i.telefon, { tur: "tel" }) + kutu("sozlesme_tarihi", "Sözleşme Tarihi", i.sozlesme_tarihi, { tur: "date" }) + secKutu("pul_harc", "Sözleşme Harcı ve Karar Pulu", secenek("", "Tahsil edilmedi", !i.pul_harc) + secenek("1", "Tahsil edildi", i.pul_harc), { genis: 1 }) +
      satirKutu("kalemler", "Kalemler", [["ad", "Cinsi", "2fr"], ["miktar", "Miktar", "1fr", "sayi"], ["fiyat", "Birim Fiyat (TL)", "1fr", "para"]], i.kalemler) + satirKutu("teslimler", "Mal Teslimi", [["ad", "Miktar / Süre", "2fr"], ["tarih", "Son Tarih", "1.3fr", "date"], ["alindi", "Alındı", "50px", "kutu"]], i.teslimler) + kutu("notlar", "Notlar", i.notlar, { genis: 1, cok: 1 }),
      (x, kid) => kaydetEk("ihale", { id: kid || +id || null, ...oku(x, "ad", "ikn", "kisim", "tarih", "firma", "vkn", "tckn", "telefon", "sozlesme_tarihi", "notlar"), pul_harc: !!x.pul_harc.value, yaklasik: paraOku(x, "yaklasik", "Yaklaşık maliyet"), kalemler: satirOku(x, "kalemler"), teslimler: satirOku(x, "teslimler") }),
      { kur: toplamKur("kalemler", k => Math.round(k.miktar * k.fiyat)) });
  },
  ihalecikti() {
    if (!secim.idler.size) throw new Error("Önce listeden ihale seçin. Satırların başındaki kutuları işaretleyin.");
    location.hash = `#/ihalecikti/${[...secim.idler].join("-")}`;
  },
  async teslim(id, n) {
    const i = bulK("ihale", id);
    await istek("/api/ihale", { ...i, teslimler: i.teslimler.map((t, k) => k === +n ? { ...t, alindi: !t.alindi } : t) });
    await yenile();
    const y = bulK("ihale", id).tamamlandi;
    bildir(y === i.tamamlandi ? "Teslim durumu güncellendi." : y ? "Bütün teslimler alındı, ihale Alımı Tamamlananlar'a taşındı." : "İhale aktif ihalelere geri alındı.");
  },
  async tamamla(id) {
    const i = bulK("ihale", id);
    await istek("/api/ihale", { ...i, tamamlandi: !i.tamamlandi });
    await yenile(); bildir(i.tamamlandi ? "İhale aktif ihalelere geri alındı." : "İhale Alımı Tamamlananlar'a taşındı.");
  },
  /** Tarihi olan kayıt ajandadaki iştir, olmayan nottur; formlar ayrıdır, biri öbürüne dönüşmez */
  not(id, gun = "") {
    const k = bulK("notlar", id) || { tarih: gun }, is = !!k.tarih;
    formAc(is ? (+id ? "İşi Düzenle" : "Yeni İş Ekle") : +id ? "Notu Düzenle" : "Yeni Not Ekle",
      is ? kutu("baslik", "Yapılacak İş", k.baslik, { genis: 1, zorunlu: 1, ek: 'placeholder="Örn: Kumaş teslimini kontrol et"' }) + kutu("tarih", "Tarih", k.tarih, { tur: "date", zorunlu: 1 }) + kutu("saat", "Saat (isteğe bağlı)", k.saat, { tur: "time" }) + kutu("metin", "Açıklama", k.metin, { genis: 1, cok: 1, ek: 'rows="6"' })
        : kutu("baslik", "Başlık (isteğe bağlı)", k.baslik, { genis: 1 }) + kutu("metin", "Not", k.metin, { genis: 1, cok: 1, ek: 'rows="10"' }),
      (x, kid) => {
        if (is && !x.tarih.value) { x.tarih.focus(); throw new Error("Tarih seçin."); }
        return kaydetEk("notlar", { id: kid || +id || null, ...oku(x, "baslik", "metin", ...(is ? ["tarih", "saat"] : [])) });
      }, { kur: x => is || setTimeout(() => x.metin.focus()) });
  },
  async notatasi(id) {
    const k = bulK("notlar", id);
    if (!await onayla("Notlar'a taşınsın mı?", `<p>${e(k.baslik)}</p><p>Ajandadan çıkar, tarihi ve saati silinir.</p>`, "Notlar'a taşı", "birincil", "not")) return;
    await istek("/api/notlar", { ...k, tarih: "", saat: "" });
    await yenile(); bildir("Notlar'a taşındı.");
  },
  takvimay(n) { takvimAy = +n ? ayEkle(takvimAy || V.bugun.slice(0, 7), +n) : ""; ciz(); },
  bitenac() { bitenAcik = !bitenAcik; ciz(); },
  firmayap(id) {
    const k = bulK("rehber", id), tc = !k.vkn && !!k.tckn;
    firmaFormu(0, { ad: k.ad, kimlik_turu: tc ? "TCKN" : "VKN", kimlik_no: tc ? k.tckn : k.vkn, dogum_tarihi: k.dogum_tarihi, telefon: k.telefon, eposta: k.eposta, yetkili_ad: k.yetkili, yetkili_tel: k.telefon2, notlar: k.notlar });
  },
};

// ---------- olaylar ----------
document.addEventListener("click", async ev => {
  const d = ev.target.closest("button")?.dataset;
  if (!d) return;
  try {
    if (d.ek) { const [tur, ...a] = d.ek.split("|"); await EK_FORM[tur](...a); }
    else if (d.satirEkle) { const k = $(`[data-satirlar="${d.satirEkle}"]`); k.insertAdjacentHTML("beforeend", satirYaz(d.satirEkle, {})); $("input", k.lastElementChild).focus(); }
    else if ("satirSil" in d) {
      const f = ev.target.closest("form"), r = ev.target.closest(".satir"), dolu = $$("input:not([type=checkbox], [type=hidden])", r).filter(i => i.value.trim()).map(i => i.type === "date" ? tarih(i.value) : i.value.trim());
      if (dolu.length && !await onayla("Satır silinsin mi?", `<p>${e(dolu.join(", "))}</p>`, "Satırı sil")) return;
      r.remove(); f.dispatchEvent(new Event("input"));
    }
  } catch (x) { bildir(x.message, true); }
});
document.addEventListener("input", ev => {
  const tur = ev.target.dataset.ekara;
  if (tur) { ekAra[tur] = ev.target.value; $("#ek-sonuc").innerHTML = EK_SONUC[tur](); secimGoster(); }
});
document.addEventListener("change", async ev => {
  const yap = ev.target.dataset.yap;
  if (yap) {
    try { await istek("/api/notlar", { ...bulK("notlar", yap), yapildi: ev.target.checked }); bildir(ev.target.checked ? "Yapıldı olarak işaretlendi." : "Yapılacaklara geri alındı."); }
    catch (x) { bildir(x.message, true); }
    await yenile().catch(() => {});
  }
  if (ev.target.id === "fiyat-atolye") location.hash = "#/fiyatlar" + (ev.target.value && "/" + ev.target.value);
  if (ev.target.id === "rehber-grup") { rehberGrup = ev.target.value; $("#ek-sonuc").innerHTML = EK_SONUC.rehber(); secimGoster(); }
});
