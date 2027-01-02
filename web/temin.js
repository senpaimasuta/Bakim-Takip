"use strict";
// Doğrudan temin dosyaları ve evrakları. isyurdu.js'ten sonra, app.js'ten önce yüklenir. Personel adları koda yazılmaz, kayıtlardan gelir.

const bosTarih = t => tarih(t) || "..../..../....";
/** Yalnız sayı yazılan numara, dosyanın yılıyla gösterilir: 3 -> 2026-3. Başka biçimde yazılmışsa olduğu gibi kalır. */
const yilliNo = (no, t1) => /^\d+$/.test(no) ? `${t1.slice(0, 4)}-${+no}` : no;
const teminNo = t => yilliNo(t.no, t.t1), tarihNo = (t, alan) => `${bosTarih(t[alan])} / ${e(teminNo(t))}`;
const kisiKey = ad => ad.trim().toLocaleLowerCase("tr"), alfabe = l => [...l].sort((a, b) => a.ad.localeCompare(b.ad, "tr") || (a.unvan || "").localeCompare(b.unvan || "", "tr"));
/** Atölye kaydındaki "Ad SOYAD (İKM)" yazısı: ad ve unvan. Kısaltma evraktaki gibi noktalı yazılır: İ.K.M. */
function atolyeKisi(yazi) {
  const [, ad, unvan = ""] = yazi.trim().match(/^(.*?)\s*(?:\(([^)]*)\))?$/);
  return { ad, unvan: /^\p{Lu}{2,5}$/u.test(unvan.trim()) ? [...unvan.trim()].join(".") + "." : unvan.trim() };
}
/** Görevli seçiminde çıkan herkes: personel ve atölye görevlileri. d: personel kaydının no'su; personelde olmayanın adı ve unvanı (kaydedince personele eklenir) */
function secilecekler() {
  const l = V.gorevli.map(k => ({ ...k, d: String(k.id) })), var_ = new Set(l.map(k => kisiKey(k.ad)));
  for (const a of V.atolye) for (const k of [a.sef, a.yedek1, a.yedek2].map(atolyeKisi)) if (k.ad && !var_.has(kisiKey(k.ad))) { var_.add(kisiKey(k.ad)); l.push({ ...k, d: JSON.stringify(k) }); }
  return alfabe(l);
}
/** Kişi listesi. Aynı kişi iki unvanla kayıtlı olabilir, bu yüzden unvan da yazılır. secili: personel kaydının no'su ya da listedeki d değeri */
const kisiSec = (kisiler, ad, etiket, secili) => secKutu(ad, etiket, secenek("", "Seçin", false) + kisiler.map(k => secenek(e(k.d), k.unvan ? `${k.ad} (${k.unvan})` : k.ad, !!secili && k.d === String(secili))).join(""));
const kisiOku = alan => alan.value[0] === "{" ? JSON.parse(alan.value) : +alan.value || 0;
const SATINALMA = ["Başkan", "1. Üye", "2. Üye"], satinalma = () => [1, 2, 3].map(n => V.gorevli.find(k => k.satinalma === n));
const kurumMuduru = () => V.gorevli.find(k => /kurumu? müdürü(?! yard)/.test(kisiKey(k.unvan)));
const say = n => n.toLocaleString("tr-TR");
const piyasaFiyat = (k, j) => k.piyasa[j] ?? k.fiyat[j];   // tutanakta değiştirilmediyse yaklaşık maliyetteki fiyat
/** toplam: firmaların teklifi (her kaleme fiyat vermeyen 0), kazanan: en düşük teklifin sırası ya da -1. Tutarlar kuruş. */
function teminHesap(t) {
  const toplam = [0, 1, 2].map(j => t.kalemler.every(k => piyasaFiyat(k, j) > 0) ? topla(t.kalemler, k => k.miktar * piyasaFiyat(k, j)) : 0), gecerli = toplam.filter(x => x > 0);
  const ortalama = t.kalemler.map(k => { const f = k.fiyat.filter(x => x > 0); return f.length ? topla(f, x => x) / f.length : 0; });
  return { toplam, kazanan: gecerli.length ? toplam.indexOf(Math.min(...gecerli)) : -1, ortalama, yaklasik: topla(t.kalemler.map((k, i) => k.miktar * ortalama[i]), x => x) };
}

// ---------- evraklar ----------
const TEMIN_TC = "T.C.<br>SİNOP E TİPİ KAPALI VE AÇIK C.İ.K.<br>İŞYURDU MÜDÜRLÜĞÜ", TEMIN_IDARE = "SİNOP E TİPİ KAPALI CEZA İNFAZ KURUMU İŞYURDU MÜDÜRLÜĞÜ";
const ALIM = ["alim0", "alim1", "alim2"];
const evBas = m => `<h2>${m}</h2>`;
/** Hücre sayıysa tutardır (kuruş): sağa yaslı ve kuruşlu yazılır */
const evHucre = h => typeof h === "number" ? `<td class="r">${para(h)}</td>` : `<td>${h}</td>`;
const evTablo = (baslik, satirlar) => `<table>${baslik ? `<tr>${baslik.map(b => `<th>${b}</th>`).join("")}</tr>` : ""}${satirlar.map(r => `<tr>${r.map(evHucre).join("")}</tr>`).join("")}</table>`;
const evBos = (l, n = 5) => [...l, ...Array.from({ length: Math.max(0, n - l.length) }, () => l[0].map(() => "&nbsp;"))];   // kısa listede boş satırlar

const EVRAK = {   // tarih: evrakın kendi ekranında girilen tarihi (kayıttaki alan ve etiketi)
  luzum: { ad: "Lüzum Müzekkeresi", yaz: (t, y) => evBas(`T.C.<br>ADALET BAKANLIĞI<br>${KURUM_ADI}<br>MALZEME TALEP FORMU`) +
    `<table><tr><th colspan="3">Satın Alınması İstenilen Eşyanın</th><th rowspan="2">Ne için İstenildiği</th></tr><tr><th>Cins ve Nev’i</th><th colspan="2">MİKTARI</th></tr>${evBos(t.kalemler.map((k, i) => [e(k.ad), say(k.miktar), e(k.birim), e(t.yer)])).map(r => `<tr>${r.map(evHucre).join("")}</tr>`).join("")}</table>
    <p class="p">Yukarıda cinsi ve miktarı yazılı mal veya hizmetin satın alınması gerektiğini takdirlerinize arz ederim. ${bosTarih(t.t1)}</p><div class="talep">${y.kisi("talep")}</div>
    <p><b>İŞYURDU MÜDÜRLÜĞÜ İHALE YETKİLİSİNE</b></p><p class="p">Yukarıda cins ve miktarı yazılı mal ve hizmet alımının 4734 sayılı Kamu İhale Kanununun amir hükümleri gereğince aşağıda ismi yazılı kişilerin üye olarak katılacağı komisyonca gerçekleştirilmesi ve sözü edilen işlerin ilgili maddelerince usulüne göre ifası aşağıda belirtilen kişilerce kabulü uygun görülmüştür.</p>
    <div class="grup"><div><u><b>Mal ve Hizmet Alım Yapacak Görevliler</b></u>${y.uclu("alim")}</div></div><div class="grup"><div><u><b>Muayene Kabul Yapacak Görevliler</b></u>${y.uclu("asil")}</div><div><u><b>Muayene Kabul Yapacak Yedek Görevliler</b></u>${y.uclu("yedek")}</div></div>
    <div class="mudur">Uygundur. ${bosTarih(t.t1)}<br><br><br><br>${y.kisi("mudur")}<br>İhale Yetkilisi</div>` },

  arastirma: { ad: "Birim Fiyat Araştırması", yaz: (t, y) => `<div class="tc buyuk">${TEMIN_TC}</div>` + evBas("BİRİM FİYAT PİYASA ARAŞTIRMASIDIR") +
    `<p class="p">İşyurdu İhale Yetkilisince fiyat araştırması yapmak üzere görevlendirilmemiz nedeniyle, aşağıda cinsi ve nev’i belirtilen emtiaların KDV hariç beher fiyatının bildirilmesi rica olunur. ${bosTarih(t.t1)}</p>` + y.imza(ALIM) +
    evTablo(["Sıra No", "Malın cinsi ve nev’i", "Birimi", "Birim fiyatı (KDV hariç)"], evBos(y.liste.map(([sira, ad, , birim]) => [sira, ad, birim, ""]))) +
    `<table class="kase"><tr><td>Satın Alınacak Mal veya Hizmet Muayene ve Kabul Komisyonunun tespitinden sonra teslim alınacaktır. Mal veya Hizmet bedeli peşin ödenecektir. Fiyatlara KDV hariç yazılacaktır.<br>KDV Hariç Toplam bedel üzerinden ‰9,48 Damga Vergisi, İhale sahibinden kesilecektir.<br>Mallar Açık Cezaevimiz İşyurdunda Teslim alınacaktır.</td><td class="c"><b>Oda / Firmanın<br>Adı veya Ticaret Ünvanı - Kaşe İmza</b></td></tr></table>` },

  yaklasik: { ad: "Yaklaşık Maliyet", tarih: ["ty", "Yaklaşık Maliyet Tarihi"], yatay: true, fiyatli: true, yaz: (t, y) => `<div class="tc">${TEMIN_TC}</div>` + evBas("YAKLAŞIK MALİYET HESAP CETVELİ") +
    evTablo(["Sıra No", "Cinsi", "Mkt", "Birim", ...y.firmalar, "Ortalama birim fiyat", "Toplam"], [...evBos(y.liste.map((r, i) => [...r, ...t.kalemler[i].fiyat, y.h.ortalama[i], t.kalemler[i].miktar * y.h.ortalama[i]])), ["", "<b>GENEL TOPLAM TL</b>", "", "", "", "", "", "", y.h.yaklasik]]) +
    `<p class="p">Yukarıda cinsi ve nev’i belirtilen emtiaların satın alınmasını teminen görevlendirilmiş olmamız nedeniyle 4734 sayılı Kamu İhale Kanununun 9. maddesi gereğince yaklaşık maliyet çıkarılmış olup iş bu cetvel birlikte imza altına alınmıştır. ${bosTarih(t.ty)}</p>` + y.imza(ALIM) + y.uygun("Uygundur.", t.ty, true) },

  teklif: { ad: "Teklif Mektubu", yaz: (t, y) => evBas("BİRİM FİYAT TEKLİF MEKTUBU") + evTablo(null, [["İdarenin adı", KURUM_ADI], ["Tarih / doğrudan temin no", tarihNo(t, "t1")], ["Malın adı", e(t.yer)]]) +
    evTablo(["Sıra No", "Mal kalemi", "Miktarı", "Birimi", "Teklif edilen birim fiyat", "Tutarı"], [...evBos(y.liste.map(r => [...r, "", ""])), ["", "Toplam tutar (KDV hariç)", "", "", "", ""]]) +
    `<p>Tekliflerin toplanacağı son tarih: ${bosTarih(t.son)}</p><div class="teklif-imza">Adı Soyadı / Ticaret Unvanı<br>Kaşe ve İmza</div>` },

  piyasa: { ad: "Piyasa Araştırma Tutanağı", tarih: ["tp", "Tutanak Tarihi"], fiyatli: true, yaz: (t, y) => evBas("PİYASA FİYAT ARAŞTIRMA TUTANAĞI") + evTablo(null, [["İdarenin adı", KURUM_ADI], ["İşin adı, niteliği", e(t.yer)], ["Tarih / doğrudan temin no", tarihNo(t, "tp")]]) +
    evTablo(["Sıra No", "Mal / hizmet", "Miktar", "Birim", ...y.firmalar.flatMap(f => [f + "<br>Birim", "Tutar"])], [...evBos(y.liste.map((r, i) => [...r, ...[0, 1, 2].flatMap(j => { const f = piyasaFiyat(t.kalemler[i], j); return [f, t.kalemler[i].miktar * f]; })])), ["", "<b>TOPLAM</b>", "", "", ...y.h.toplam.flatMap(x => ["", x])]]) +
    evTablo(["UYGUN GÖRÜLEN KİŞİ / FİRMA<br>ADI", "TOPLAM"], [[y.h.kazanan < 0 ? "(fiyat girilmedi)" : y.firmalar[y.h.kazanan], y.h.toplam[y.h.kazanan] || 0]]) +
    `<p class="p">4734 sayılı Kamu İhale Kanununun 22/d maddesi uyarınca doğrudan temin usulüyle yapılacak alıma ilişkin piyasa araştırmasında teklif edilen fiyatlar değerlendirilerek yukarıda belirtilen firmadan alım yapılması uygun görülmüştür.</p>` + y.imza(ALIM, ["KOMİSYON BAŞKANI", "ÜYE", "ÜYE"]) + y.uygun("UYGUNDUR.", t.tp) },

  onay: { ad: "İhale Onay Belgesi", tarih: ["t2", "Onay Tarihi"], yatay: true, fiyatli: true, yaz(t, y) {
    const td = (ic, n = 1, ek = "") => `<td colspan="${n}" ${ek}>${ic}</td>`, tr = (...h) => `<tr>${h.join("")}</tr>`, satir = (sol, sag, d) => tr(td(sol), td(""), td(sag), td(d, 2)), ym = para(y.h.yaklasik), bos = tr(td("&nbsp;", 3));
    return `<table class="onay-belge"><colgroup>${[27, 5, 31, 7, 30].map(g => `<col style="width:${g}%">`).join("")}</colgroup>` + tr(td("İHALEYİ YAPAN İDARENİN ADI", 2), td(`<b>${TEMIN_IDARE}</b>`, 3)) + tr(td("BELGE TARİH VE SAYISI", 2), td(`<b>${tarihNo(t, "t2")}</b>`, 3)) + tr(td(`<b>${TEMIN_IDARE}</b>`, 5, 'class="c"')) +
      tr(td('<u class="mavi">İHALE İLE İLGİLİ BİLGİLER[1] [Ön İlan Aşaması]</u>', 2), td("İHALE İLE İLGİLİ BİLGİLER", 3, 'class="c"')) +
      satir("İşin Adı, Tanımı ve Niteliği", "İşin Adı, Tanımı ve Niteliği", e(t.yer)) + satir("İşin Tahmini Miktarı", "İşin Miktarı", `${t.kalemler.length} Kalem`) + satir("Yaklaşık Maliyet", "Yaklaşık Maliyet", ym) + satir("Kullanılabilir Ödenek Tutarı", "Kullanılabilir Ödenek Tutarı", ym) +
      satir("Yatırım Proje Numarası (varsa)", "Yatırım Proje Numarası (varsa)", "") + satir("Bütçe Tertibi (varsa)", "Bütçe Tertibi (varsa)", e(t.tertip)) +
      tr(td("İhale Usulü ve İlanın Yılın Hangi Çeyreğinde Yayımlanacağı", 1, 'rowspan="2"'), td("", 1, 'rowspan="2"'), td("Avans Verilecekse Şartları"), td("", 2)) + tr(td("İhale Usulü"), td("Kamu İhale Kanunun 22.Madde d bendi doğrudan temin", 2)) +
      tr(td("ONAY", 2, 'class="c"'), td("İlanın Şekli ve Adedi"), td("teklif mektubu", 2)) +
      tr(td("Yukarıda belirtilen malın alınması için ön ilana çıkılması hususunu onaylarınıza arz ederim.<br>..../..../....<br>Adı SOYADI<br>Unvanı<br>İmzası", 1, 'rowspan="6" class="c"'), td("", 1, 'rowspan="6"'), td("Doküman Satış Bedeli", 1, 'style="height:80px"'), td("", 2)) +
      tr(td("Fiyat Farkı Ödenecekse Dayanağı<br>Bakanlar Kurulu Kararı"), td("yok", 2)) + bos + bos + tr(td("ONAY", 3, 'class="c"')) +
      tr(td(`Yukarıda belirtilen malın satın alınması hususunu onaylarınıza arz ederim.<br><b>${bosTarih(t.t2)}</b><br><br><br><b>${y.kisi("alim0")}</b><br><br><br>`, 2, 'class="c"'), td(`Uygundur<br><b>${bosTarih(t.t2)}<br>İhale Yetkilisi</b><br><br><br><b>${y.kisi("mudur")}</b>`, 1, 'class="c"')) +
      "</table><b>EK: İdarece hazırlanan yaklaşık maliyet hesap cetveli ve ekli belgeleri</b>";
  } },

  muayene: { ad: "Muayene Kabul", tarih: ["t3", "Muayene Kabul Tarihi"], fiyatli: true, yaz(t, y) {
    const f = k => y.h.kazanan < 0 ? 0 : piyasaFiyat(k, y.h.kazanan);
    return evBas(`T.C.<br>${KURUM_ADI}<br><br>MUAYENE KABUL HEYETİ KARARI`) + `<p class="r">${bosTarih(t.t3)}</p>` +
      evTablo(["Malın cinsi ve nev’i", "Miktarı", "Br.", "Fiyatı", "Tutarı (KDV hariç)"], [...evBos(t.kalemler.map(k => [e(k.ad), say(k.miktar), e(k.birim), f(k), k.miktar * f(k)])), ["<b>TOPLAM (KDV HARİÇ)</b>", "", "", "", y.h.toplam[y.h.kazanan] || 0]]) +
      `<p class="p">İşyurdu İhale Yetkilisince görevlendirilmemiz nedeniyle yukarıda cinsi, miktarı ve tutarı belirtilen emtialar sözleşme esaslarına göre kontrol edilmiş, alınmasında sakınca bulunmadığı tespit edilerek birlikte imza altına alınmıştır. ${bosTarih(t.t3)}</p>` + y.imza(["asil0", "asil1", "asil2"], ["Heyet Başkanı", "Üye", "Üye"]);
  } },
};

/** Evrakların ortak parçaları: imzalar, kalem listesi, firma adları, hesaplar */
function evrakYardim(t) {
  const kim = g => bulK("gorevli", t.gorevliler[g]) || { ad: "", unvan: "" }, kisi = g => `${e(kim(g).ad)}<br>${e(kim(g).unvan)}`;
  return {
    h: teminHesap(t), kisi, liste: t.kalemler.map((k, i) => [String(i + 1), e(k.ad), say(k.miktar), e(k.birim)]), firmalar: t.firmalar.map((f, i) => e(f) || `${i + 1}. firma`),
    uclu: g => [0, 1, 2].map(i => `<div class="iki"><span>${e(kim(g + i).ad)}</span><span>${e(kim(g + i).unvan)}</span></div>`).join(""),
    imza: (l, ust = []) => `<div class="imza">${l.map((g, i) => `<div>${ust[i] || ""}<br><br>${kisi(g)}</div>`).join("")}</div>`,
    uygun: (m, gun, genis) => `<div class="c" style="margin-top:${genis ? 55 : 30}px">${m}<br>${bosTarih(gun)}<br><br>${genis ? "<br><br><br>" : ""}${kisi("mudur")}<br>İhale Yetkilisi</div>`,
  };
}

// ---------- sayfalar ----------
const teminSekme = acik => sekmeler("temin", [["", "evrak", `Dosyalar (${V.temin.length})`], ["/dokum", "para", "Alım Dökümü"], ["/personel", "kisi", `Personel (${V.gorevli.length})`], ["/excel", "excel", "Excel'den Al"]], acik);
const eskidenAl = () => `<button type="button" id="temin-al">${ik("geri")}Eski Sayfadan Al</button>`;

EK_SONUC.temin = () => {
  const l = V.temin.filter(t => t.t1.startsWith(yil) && uyar("temin", [teminNo(t), t.yer, tarih(t.t1), ...t.firmalar, ...t.kalemler.map(k => k.ad)]));
  return `<section class="kart tablo">${liste("temin", ["Doğrudan Temin No / Ne İçin", "Malzeme", "Tarih", ">Yaklaşık Maliyet", "Uygun Görülen Firma", ">İşlem"], l.map(t => {
    const h = teminHesap(t);
    return { id: t.id, h: `<td><a href="#/temindosya/${t.id}"><b>${e(teminNo(t)) || "Numarasız"}</b></a><small>${e(t.yer)}</small></td><td>${e(t.kalemler.slice(0, 3).map(k => k.ad).join(", "))}${t.kalemler.length > 3 ? ` ve ${t.kalemler.length - 3} kalem daha` : ""}</td><td>${tarih(t.t1)}</td><td class="sag para-h">${h.yaklasik ? tl(h.yaklasik) : "-"}</td>
      <td>${h.kazanan < 0 ? '<span class="soluk">Fiyat girilmedi</span>' : `${e(t.firmalar[h.kazanan]) || `${h.kazanan + 1}. firma`}<small>${tl(h.toplam[h.kazanan])}</small>`}</td>${islem("temin", t.id)}` };
  }), V.temin.length ? "Bu seçime uyan dosya yok." : "Henüz doğrudan temin dosyası yok.")}</section>`;
};

EXCEL_AL.temin = { tur: ["temin"], ne: "doğrudan temin", dosya: "malzeme listesinin olduğu dosyayı",
  anlat: "Doğrudan temin dosyalarınızı Excel'den topluca ekler. Önce örnek dosyayı indirip doldurun, sonra seçin. Her malzeme bir satırdır; numarası, tarihi ve atölyesi aynı olan satırlar tek dosya olur. Kendi Excel listeniz de olur: içinde Malzeme ve Miktar başlıklı sütunlar bulunması yeter, okunamayan yerler aşağıda yazılır. Görevliler, yeni dosyadaki gibi kendiliğinden gelir." };
EK_SAYFA.temin = a => a === "dokum" ? dokumSayfasi() : a === "excel" ? { b: "Doğrudan Temin", a: "Excel dosyasındaki malzemeleri programa alır", h: teminSekme("/excel") + excelKart("temin", EXCEL_AL.temin, `<a class="dugme" href="/api/liste?tur=temin" download>${ik("excel")}Örnek Dosyayı İndir</a>`) } : a === "personel"
  ? { b: "Doğrudan Temin", a: "Evraklarda imzası olan personel", h: teminSekme("/personel") + `<div class="arac"><div class="dugmeler">${ekDugme("gorevli", 0, "Personel Ekle")}${ekDugme("satinalma", 0, "Satın Alma Personelini Seç", "kisi", "")}${sorumluDugme()}${eskidenAl()}${silDugme}</div></div>
      <section class="kart"><h2>Satın Alma Personeli</h2><dl class="bilgi">${satinalma().map((k, i) => `<div><dt>${SATINALMA[i]}</dt><dd>${k ? `<b>${e(k.ad)}</b><br><span class="kucuk">${e(k.unvan)}</span>` : '<span class="soluk">Seçilmedi</span>'}</dd></div>`).join("")}</dl><p class="soluk kucuk">Yeni doğrudan temin dosyasında alım yapacak görevliler olarak bu sırayla gelir.</p></section>
      <section class="kart"><h2>İşyurdundan Sorumlu 2. Müdür ve İdare Memuru</h2><dl class="bilgi">${SORUMLU.map(r => { const k = V.kurul.find(x => x.rol === r.rol); return `<div><dt>${r.ad}</dt><dd>${k ? `<b>${e(k.ad)}</b><br><span class="kucuk">Doğrudan teminde: ${SORUMLU_YER[k.yer] || "gelmez"}</span>` : '<span class="soluk">Seçilmedi</span>'}</dd></div>`; }).join("")}</dl><p class="soluk kucuk">Yeni fiyat kararı, doğrudan temin ve maliyette kendiliğinden seçili gelir; her birinde değiştirebilirsiniz. Kayıtlı olanlar değişmez.</p></section>
      <section class="kart tablo">${liste("gorevli", ["Sıra", "Ad Soyad", "Unvan", ">İşlem"], alfabe(V.gorevli).map((k, i) => ({ id: k.id, h: `<td>${i + 1}</td><td><b>${e(k.ad)}</b></td><td>${e(k.unvan) || "-"}</td>${islem("gorevli", k.id)}` })), "Henüz personel yok. Ekledikleriniz dosyalarda görevli olarak seçilir.")}</section>` }
  : { b: "Doğrudan Temin", a: "Lüzum müzekkeresinden muayene kabule kadar evraklar", yil: true, h: teminSekme("") + `<div class="arac"><div class="dugmeler">${ekDugme("temin", 0, "Yeni Doğrudan Temin")}${eskidenAl()}${silDugme}</div></div>` + araKutu("temin", "Doğrudan temin no, atölye, malzeme, firma") };

EK_SAYFA.temindosya = id => {
  const t = bulK("temin", id), ad = location.hash.split("/")[3], acik = EVRAK[ad] ? ad : "luzum", ev = EVRAK[acik];
  if (!t) return yok("Doğrudan temin dosyası");
  const y = evrakYardim(t);
  return { b: `Doğrudan Temin ${teminNo(t) || "(numarasız)"}`, a: t.yer, h: `<div class="arac ekran"><div class="dugmeler"><button class="birincil" data-yazdir>${ik("yazici")}Çıktı Al</button>${ekDugme("temin", t.id, "Dosya Bilgileri", "kalem", "")}${ekDugme("teminfiyat", t.id, "Fiyatları Gir", "para", "")}${acik === "piyasa" ? ekDugme("teminfiyat", `${t.id}|piyasa`, "Yalnız Tutanaktaki Fiyatlar", "kalem", "") : ""}</div><a class="kucuk" href="#/temin">Tüm dosyalar</a></div>` +
    sekmeler("temindosya/" + t.id, Object.entries(EVRAK).map(([k, x]) => ["/" + k, "evrak", x.ad]), "/" + acik) + (ev.fiyatli && y.h.kazanan < 0 ? `<p class="bilgi-kutu ekran">Firmaların bütün kalemlere verdiği fiyatlar girilmedi. Fiyatları Gir düğmesiyle ekleyin.</p>` : "") +
    (ev.tarih ? `<div class="evrak-tarih ekran"><label for="evrak-tarih">${ev.tarih[1]}</label><input type="date" id="evrak-tarih" data-evrak-tarih="${t.id}|${acik}" value="${e(t[ev.tarih[0]])}"><small class="soluk">Seçince kaydedilir. Boş bırakılırsa evrakta elle doldurmak için noktalı yer kalır.</small></div>` : "") +
    `<style>@page{size:A4 ${ev.yatay ? "landscape" : "portrait"};margin:0}</style><div class="evrak-alan"><article class="evrak ${ev.yatay ? "yatay" : ""}">${ev.yaz(t, y)}</article></div>` };
};

// ---------- alım dökümü ----------
// Atölyelere yapılan alımlar. Fiyat ve firma, Muayene Kabul belgesindekiyle aynıdır (uygun görülen firmanın tutanaktaki fiyatı).
const dokum = { donem: "son1", bas: "", bit: "", yer: "", icerik: "alim" };   // sayfadan çıkıp dönünce seçim durur
const alimTarihi = t => t.t3 || t.t1;   // muayene kabul tarihi, girilmediyse lüzum tarihi
const aySonu = a => `${a}-${String(new Date(+a.slice(0, 4), +a.slice(5), 0).getDate()).padStart(2, "0")}`;
/** "son3": bu ay dahil 3 ay, "2026-12": o ay, "2026": o yıl, "": hepsi -> [ilk gün, son gün] */
function donemAralik(d) {
  const bu = V.bugun.slice(0, 7);
  if (d.startsWith("son")) return [ayEkle(bu, 1 - d.slice(3)) + "-01", aySonu(bu)];
  return !d ? ["", ""] : d.length === 4 ? [d + "-01-01", d + "-12-31"] : [d + "-01", aySonu(d)];
}
function donemSecenek() {
  const aylar = [...new Set(V.temin.map(t => alimTarihi(t).slice(0, 7)))].sort().reverse(), s = (d, m) => secenek(d, m, dokum.donem === d);
  return s("son1", "1 aylık (bu ay)") + [2, 3, 6].map(n => s("son" + n, `${n} aylık`)).join("") + s("son12", "Yıllık (son 12 ay)") + s("", "Bütün alımlar") + s("ozel", "Tarihler arası") +
    (aylar.length ? `<optgroup label="Yıl">${[...new Set(aylar.map(a => a.slice(0, 4)))].map(y => s(y, y + " yılı")).join("")}</optgroup><optgroup label="Ay">${aylar.map(a => s(a, ayAdi(a))).join("")}</optgroup>` : "");
}
function dokumSonuc() {
  const { bas, bit, yer, icerik } = dokum, bos = m => `<section class="kart bos">${m}</section>`;
  if (bas && bit && bas > bit) return bos("Başlangıç tarihi bitiş tarihinden sonra. Tarihleri düzeltin.");
  const secilen = V.temin.filter(t => { const g = alimTarihi(t); return (!bas || g >= bas) && (!bit || g <= bit) && (!yer || kisiKey(t.yer) === yer); });
  const dosyalar = [], fiyatsiz = [];
  for (const t of secilen) {
    const h = teminHesap(t);
    if (h.kazanan < 0) { fiyatsiz.push(t); continue; }
    dosyalar.push({ t, gun: alimTarihi(t), firma: t.firmalar[h.kazanan] || `${h.kazanan + 1}. firma`, tutar: h.toplam[h.kazanan], kalemler: t.kalemler.map(k => ({ ...k, f: piyasaFiyat(k, h.kazanan) })) });
  }
  const uyari = fiyatsiz.length ? `<p class="bilgi-kutu ekran" style="margin-bottom:16px">Firma fiyatları girilmediği için ${fiyatsiz.length} dosya toplama katılmadı: ${fiyatsiz.map(t => `<a href="#/temindosya/${t.id}">${e(teminNo(t)) || "Numarasız"} (${e(t.yer)})</a>`).join(", ")}</p>` : "";
  if (!dosyalar.length) return uyari + bos("Bu seçimde fiyatı girilmiş alım yok.");
  dosyalar.sort((a, b) => a.gun.localeCompare(b.gun) || a.t.id - b.t.id);
  const grupla = (l, anahtar) => [...l.reduce((m, x) => m.set(anahtar(x), [...m.get(anahtar(x)) || [], x]), new Map())];
  const atolyeler = grupla(dosyalar, d => kisiKey(d.t.yer)).map(([, l]) => ({ ad: l[0].t.yer, l, tutar: topla(l, d => d.tutar) })).sort((a, b) => a.ad.localeCompare(b.ad, "tr"));
  const aylar = grupla(dosyalar, d => d.gun.slice(0, 7)), genel = topla(dosyalar, d => d.tutar), sag = m => `<td class="sag">${m}</td>`;
  const tablo = (baslik, satirlar, son) => `<div class="kaydir"><table><thead><tr>${baslik.map(b => b[0] === ">" ? `<th class="sag">${b.slice(1)}</th>` : `<th>${b}</th>`).join("")}</tr></thead><tbody>${satirlar.map(r => `<tr>${r}</tr>`).join("")}</tbody>${son ? `<tfoot><tr>${son}</tr></tfoot>` : ""}</table></div>`;
  const alimlar = l => l.flatMap(d => d.kalemler.map((k, i) => `<td class="dar-hucre">${i ? "" : `${tarih(d.gun)}${d.t.t3 ? "" : "<small>lüzum tarihi</small>"}`}</td><td class="dar-hucre">${i ? "" : `<a href="#/temindosya/${d.t.id}">${e(teminNo(d.t)) || "Numarasız"}</a>`}</td><td>${e(k.ad)}</td>${sag(`${say(k.miktar)} ${e(k.birim)}`)}${sag(para(k.f))}${sag(para(k.miktar * k.f))}<td>${i ? "" : e(d.firma)}</td>`));
  const malzemeler = l => grupla(l.flatMap(d => d.kalemler), k => kisiKey(k.ad) + "|" + kisiKey(k.birim)).sort((a, b) => a[1][0].ad.localeCompare(b[1][0].ad, "tr")).map(([, x]) => {
    const f = x.map(k => k.f), az = Math.min(...f), cok = Math.max(...f);
    return `<td>${e(x[0].ad)}</td>${sag(x.length)}${sag(`${say(topla(x, k => k.miktar))} ${e(x[0].birim)}`)}${sag(az === cok ? para(az) : `${para(az)} – ${para(cok)}`)}${sag(para(topla(x, k => k.miktar * k.f)))}`;
  });
  const donem = bas && bit ? `${tarih(bas)} – ${tarih(bit)} arası` : bas ? `${tarih(bas)} tarihinden sonra` : bit ? `${tarih(bit)} tarihine kadar` : "Bütün alımlar";
  return uyari + `<section class="kart cikti dokum">${ciktiBas("Doğrudan Temin Alım Dökümü", `${donem}${yer ? `, ${e(atolyeler[0].ad)}` : ""}. Düzenlenme tarihi: ${tarih(V.bugun)}`)}
    ${tablo(["Atölye", ">Dosya", ">Malzeme kalemi", ">Toplam tutar (TL)"], atolyeler.map(a => `<td><b>${e(a.ad)}</b></td>${sag(a.l.length)}${sag(topla(a.l, d => d.kalemler.length))}${sag(`<b>${para(a.tutar)}</b>`)}`), `<td>Genel toplam</td>${sag(dosyalar.length)}${sag(topla(dosyalar, d => d.kalemler.length))}${sag(para(genel))}`)}
    ${aylar.length > 1 ? `<h4>Aylara göre</h4>${tablo(["Ay", ">Dosya", ">Toplam tutar (TL)"], aylar.map(([ay, l]) => `<td>${ayAdi(ay)}</td>${sag(l.length)}${sag(para(topla(l, d => d.tutar)))}`))}` : ""}
    ${icerik === "ozet" ? "" : atolyeler.map(a => `<article><h3>${e(a.ad)}</h3><p class="soluk">${a.l.length} dosya, toplam ${tl(a.tutar)}</p>${icerik === "alim" ? tablo(["Tarih", "No", "Malzeme", ">Miktar", ">Birim fiyat", ">Tutar (TL)", "Firma"], alimlar(a.l), `<td colspan="5">Toplam</td>${sag(para(a.tutar))}<td></td>`)
      : tablo(["Malzeme", ">Kaç kez alındı", ">Toplam miktar", ">Birim fiyat", ">Tutar (TL)"], malzemeler(a.l), `<td colspan="4">Toplam</td>${sag(para(a.tutar))}`)}</article>`).join("")}
    <p class="soluk kucuk" style="margin-top:12px">Tutarlar KDV hariçtir ve uygun görülen firmanın fiyatıyla hesaplanır. Tarih olarak muayene kabul tarihi, girilmemişse lüzum tarihi alınır.</p></section>`;
}
function dokumSayfasi() {
  if (dokum.donem !== "ozel") [dokum.bas, dokum.bit] = donemAralik(dokum.donem);
  const yerler = alfabe([...new Map(V.temin.map(t => [kisiKey(t.yer), { ad: t.yer }])).values()]);
  if (dokum.yer && !yerler.some(y => kisiKey(y.ad) === dokum.yer)) dokum.yer = "";
  const alan = (ad, etiket, ic) => `<div class="alan"><label for="dokum-${ad}">${etiket}</label>${ic}</div>`, sec = (ad, etiket, ic) => alan(ad, etiket, `<select id="dokum-${ad}" data-dokum="${ad}">${ic}</select>`), gun = (ad, etiket) => alan(ad, etiket, `<input type="date" id="dokum-${ad}" data-dokum="${ad}" value="${dokum[ad]}">`);
  return { b: "Doğrudan Temin", a: "Hangi atölyeye ne alındı, hangi fiyattan, toplam ne kadar", h: teminSekme("/dokum") + `<div class="arac ekran"><button class="birincil" data-yazdir>${ik("yazici")}Çıktı Al</button></div>
    <section class="kart ekran"><div class="suzgec">${sec("donem", "Dönem", donemSecenek())}${gun("bas", "Başlangıç")}${gun("bit", "Bitiş")}${sec("yer", "Atölye", secenek("", "Bütün atölyeler", !dokum.yer) + yerler.map(y => secenek(e(kisiKey(y.ad)), y.ad, kisiKey(y.ad) === dokum.yer)).join(""))}${sec("icerik", "Dökümün içeriği", [["alim", "Alım alım, tarihiyle"], ["malzeme", "Malzemeye göre toplu"], ["ozet", "Yalnız toplamlar"]].map(([d, m]) => secenek(d, m, d === dokum.icerik)).join(""))}</div></section><div id="dokum-sonuc">${dokumSonuc()}</div>` };
}

// ---------- formlar ----------
const GOREV = [["Alım yapacak görevliler", "alim", ["Başkan", "Üye", "Üye"]], ["Muayene kabul, asil", "asil", ["Başkan", "Üye", "Üye"]], ["Muayene kabul, yedek", "yedek", ["1. yedek", "2. yedek", "3. yedek"]]];
EK_FORM.gorevli = id => {
  const k = bulK("gorevli", id) || {};
  formAc(+id ? "Personeli Düzenle" : "Personel Ekle", kutu("ad", "Ad Soyad", k.ad, { genis: 1, zorunlu: 1, ek: 'list="l-kisi"' }) + kutu("unvan", "Unvan", k.unvan, { genis: 1, ek: 'placeholder="Örn: İdare Memuru"' }) + `<datalist id="l-kisi">${V.rehber.filter(r => r.grup === "personel").map(r => `<option value="${e(r.ad)}">`).join("")}</datalist>`,
    (x, kid) => kaydetEk("gorevli", { id: kid || +id || null, ...oku(x, "ad", "unvan") }));
};
EK_FORM.satinalma = () => {
  const kisiler = secilecekler(), l = satinalma();
  formAc("Satın Alma Personeli", SATINALMA.map((m, i) => kisiSec(kisiler, "uye" + i, m, l[i]?.id)).join("") + `<p class="bilgi-kutu">Yeni dosyalarda alım yapacak görevliler olarak kendiliğinden seçilir. Kayıtlı dosyalar değişmez.</p>`,
    x => kaydetEk("satinalma", { uyeler: [0, 1, 2].map(i => kisiOku(x["uye" + i])) }));
};
EK_FORM.temin = id => {
  const son = V.temin.reduce((a, b) => !a || b.id > a.id ? b : a, null), g = V.bugun;   // ihale yetkilisi ve alım görevlileri personelden, talep eden ile muayene üyeleri atölyeden, kalanlar ve bütçe tertibi son dosyadan gelir
  const alim = satinalma(), mudur = kurumMuduru();
  const t = bulK("temin", id) || { t1: g, son: g, ty: "", tp: "", t2: "", t3: "", tertip: son?.tertip, yer: "", no: "", gorevliler: { ...son?.gorevliler, ...(mudur && { mudur: mudur.id }), ...(alim.some(Boolean) && Object.fromEntries(alim.map((k, i) => ["alim" + i, k?.id || 0]))), talep: 0, asil1: 0, asil2: 0 }, firmalar: ["", "", ""], kalemler: [] };
  const kisiler = secilecekler();
  if (!+id) sorumluYerlestir(t.gorevliler, kisiler);
  const buAtolye = V.atolye.find(a => kisiKey(a.ad) === kisiKey(t.yer)), diger = !buAtolye && (t.yer || !V.atolye.length);
  const sec = (ad, etiket) => kisiSec(kisiler, ad, etiket, t.gorevliler[ad]), gun = (ad, etiket) => kutu(ad, etiket, t[ad], { tur: "date" });
  formAc(+id ? "Dosya Bilgilerini Düzenle" : "Yeni Doğrudan Temin", kutu("no", "Doğrudan Temin No", t.no, { not: " ", ek: 'placeholder="Yalnız sıra: 1, 2, 3"' }) + kutu("tertip", "Bütçe Tertibi", t.tertip) + secKutu("atolye", "Hangi Atölye İçin", secenek("", "Seçin", false) + V.atolye.map(a => secenek(a.id, a.ad, a === buAtolye)).join("") + secenek("diger", "Diğer (elle yazılacak)", diger), { genis: 1, zorunlu: 1 }) + kutu("yer", "Ne İçin İstenildiği", t.yer, { genis: 1, zorunlu: 1 }) +
    satirKutu("teminkalem", "Talep Edilen Malzemeler", [["ad", "Cinsi ve Nev’i", "2fr"], ["miktar", "Miktar", "1fr", "sayi"], ["birim", "Birim", "1fr"], ["sira", "", "", "gizli"]], t.kalemler.map((k, sira) => ({ ...k, sira }))) +
    kutu("t1", "Lüzum Tarihi", t.t1, { tur: "date", zorunlu: 1 }) + gun("son", "Son Teklif Tarihi") +
    (kisiler.length ? "" : `<p class="bilgi-kutu">Görevlileri seçebilmek için önce Personel sekmesinden personel ekleyin.</p>`) + `<p class="bilgi-kutu" id="atolye-not" hidden></p>` + sec("talep", "Talep Eden") + sec("mudur", "İhale Yetkilisi") + (mudur ? "" : `<p class="bilgi-kutu">İhale yetkilisinin kendiliğinden gelmesi için Personel sekmesinde unvanı Kurum Müdürü olan bir kişi bulunmalıdır.</p>`) +
    GOREV.map(([ad, k, l]) => `<div class="bolum"><span class="etiket">${ad}</span><div class="uc-alan">${l.map((m, i) => sec(k + i, m)).join("")}</div></div>`).join(""),
    async (x, kid) => {
      // Kalemin fiyatları satırla birlikte taşınır; araya satır eklemek ya da silmek fiyatları kaydırmaz
      const kalemler = satirOku(x, "teminkalem").map(({ sira, ...k }) => ({ fiyat: [0, 0, 0], piyasa: [null, null, null], ...(sira === "" ? {} : { fiyat: t.kalemler[sira].fiyat, piyasa: t.kalemler[sira].piyasa }), ...k }));
      const yeni = await kaydetEk("temin", { id: kid || +id || null, ...oku(x, "no", "tertip", "yer", "t1", "son"), ty: t.ty, tp: t.tp, t2: t.t2, t3: t.t3, firmalar: t.firmalar, kalemler, gorevliler: Object.fromEntries(["talep", "mudur", ...GOREV.flatMap(q => [0, 1, 2].map(i => q[1] + i))].map(a => [a, kisiOku(x[a])])) });
      if (!+id) location.hash = "#/temindosya/" + yeni;
      return yeni;
    }, { kur: x => {
      const goster = () => {
        x.yer.closest(".alan").hidden = x.atolye.value !== "diger";
        const y = x.t1.value.slice(0, 4), no = x.no.value.trim(), sira = Math.max(0, ...V.temin.filter(k => k.t1.startsWith(y) && /^\d+$/.test(k.no)).map(k => +k.no)) + 1;
        $("#n-no", x).textContent = !y ? "" : /^\d+$/.test(no) ? `Evrakta ${yilliNo(no, y)} olarak yazılır.` : no ? "" : `Sıradaki numara: ${sira}`;
      };
      x.addEventListener("input", goster); goster();
      x.atolye.addEventListener("change", () => {
        goster();
        const a = bulK("atolye", x.atolye.value), not = $("#atolye-not", x);
        if (!a) { if (!x.atolye.value) x.yer.value = ""; else x.yer.focus(); not.hidden = true; return; }
        x.yer.value = a.ad;
        const harf = u => kisiKey(u || "").replace(/[^\p{L}\d]/gu, "");
        const bul = yazi => { const a = atolyeKisi(yazi), l = kisiler.filter(k => kisiKey(k.ad) === kisiKey(a.ad)); return (l.find(k => harf(k.unvan) === harf(a.unvan)) || l[0])?.d || ""; };
        const adi = g => kisiler.find(k => k.d === x[g].value)?.ad, key = g => kisiKey(adi(g) || "");
        x.talep.value = x.asil1.value = bul(a.sef); x.asil2.value = bul(a.yedek1);
        // Aynı kişi muayenede hem üye hem başkan ya da yedek olmasın: önceki dosyadan gelen yer boşaltılır
        const cikan = ["asil0", "yedek0", "yedek1", "yedek2"].filter(g => key(g) && [key("asil1"), key("asil2")].includes(key(g))).map(g => { const ad = adi(g); x[g].value = ""; return ad; });
        not.textContent = [a.sef && a.yedek1 ? `Talep eden ve muayene üyeleri ${a.ad} kaydından geldi. İzinli olan varsa listeden başkasını seçin.` : `${a.ad} kaydında atölye şefi ya da 1. yedek yazılı değil. Boş kalanı listeden seçin.`,
          cikan.length ? `${cikan.join(", ")} artık üye olduğu için eski yerinden çıkarıldı, oraya başkasını seçin.` : ""].join(" ");
        not.hidden = false;
      });
    } });
};
/** alan "fiyat": yaklaşık maliyet fiyatları; "piyasa": yalnız tutanakta geçecek fiyatlar, boş bırakılan yaklaşık maliyetten gelir */
EK_FORM.teminfiyat = (id, alan = "fiyat") => {
  const t = bulK("temin", id), piyasa = alan === "piyasa";
  formAc(piyasa ? "Tutanaktaki Fiyatlar" : "Firma Fiyatları", `<p class="bilgi-kutu">${piyasa ? "Yalnız Piyasa Araştırma Tutanağı, uygun görülen firma ve Muayene Kabul bu fiyatlara bakar. Boş bıraktığınız yerde yaklaşık maliyetteki fiyat geçerlidir." : "KDV hariç birim fiyatları girin. En düşük toplamı veren firma kendiliğinden seçilir."}</p>
    <div class="bolum fiyat-giris"><table><tr><td></td>${[0, 1, 2].map(j => `<td><input name="firma${j}" value="${e(t.firmalar[j])}" aria-label="${j + 1}. firma" placeholder="${j + 1}. firma" list="l-firma" autocomplete="off"></td>`).join("")}</tr>${t.kalemler.map((k, i) => `<tr><td><b>${e(k.ad)}</b><small>${say(k.miktar)} ${e(k.birim)}</small></td>${[0, 1, 2].map(j => `<td><input name="f${i}_${j}" class="mono" inputmode="decimal" autocomplete="off" aria-label="${e(k.ad)}, ${j + 1}. firma fiyatı" value="${k[alan][j] ? para(k[alan][j]) : ""}" placeholder="${piyasa && k.fiyat[j] ? para(k.fiyat[j]) : "0,00"}"></td>`).join("")}</tr>`).join("")}</table></div><datalist id="l-firma">${V.rehber.filter(r => r.grup === "firma").map(r => `<option value="${e(r.ad)}">`).join("")}</datalist>`,
    x => kaydetEk("temin", { ...t, firmalar: [0, 1, 2].map(j => x["firma" + j].value), kalemler: t.kalemler.map((k, i) => ({ ...k, [alan]: [0, 1, 2].map(j => paraOku(x, `f${i}_${j}`, `${k.ad} fiyatı`) || (piyasa ? null : 0)) })) }));
};

// ---------- olaylar ----------
document.addEventListener("click", ev => {
  // Evrak sekmeleri geçmişe yazılmaz: Geri düğmesi doğrudan dosya listesine döner
  const s = ev.target.closest('.sekmeler a[href^="#/temindosya/"]');
  if (s) { ev.preventDefault(); history.replaceState(history.state, "", s.getAttribute("href")); return ciz(); }
  if (!ev.target.closest("#temin-al")) return;
  const k = teminAl.kutu = Object.assign(document.createElement("input"), { type: "file", accept: ".json" });
  k.onchange = () => k.files.length && teminAl(k.files[0]).catch(x => bildir(x.message, true));
  k.click();
});
// Evrakın tarihi: kutu yerinde kalır (yazarken imleç kaçmasın), yalnız evrak yenilenir; kayıtlar sırayla gider
let tarihSirasi = Promise.resolve();
document.addEventListener("change", ev => {
  const x = ev.target.closest("[data-evrak-tarih]");
  if (!x || (x.value && x.value < "2000")) return;   // yıl yazılırken 0002, 0020 gibi ara değerler gelir
  const [id, ad] = x.dataset.evrakTarih.split("|"), t = bulK("temin", id);
  t[EVRAK[ad].tarih[0]] = x.value;
  $(".evrak").innerHTML = EVRAK[ad].yaz(t, evrakYardim(t));
  const kayit = structuredClone(t);
  tarihSirasi = tarihSirasi.then(() => kaydetEk("temin", kayit)).then(() => bildir("Tarih kaydedildi."), h => { bildir(h.message, true); return yenile(); }).catch(() => {});
});
// Alım dökümü: seçim değişince yalnız sonuç yenilenir, tarih yazarken imleç kaçmaz
document.addEventListener("change", ev => {
  const x = ev.target.closest("[data-dokum]"), ad = x?.dataset.dokum;
  if (!x || (x.type === "date" && x.value && x.value < "2000")) return;
  dokum[ad] = x.value;
  if (ad === "bas" || ad === "bit") $("#dokum-donem").value = dokum.donem = "ozel";
  if (ad === "donem" && x.value !== "ozel") { [dokum.bas, dokum.bit] = donemAralik(x.value); $("#dokum-bas").value = dokum.bas; $("#dokum-bit").value = dokum.bit; }
  $("#dokum-sonuc").innerHTML = dokumSonuc();
});
/** Bu bölümden önce kullanılan dogrudan_temin.html sayfasının "Yedek al" dosyası */
async function teminAl(dosya) {
  const v = await istek("/api/teminaktar", dosya);
  await yenile();
  const p = $("#onay");
  p.innerHTML = `<form method="dialog"><div class="onay-ic"><i>${ik("evrak")}</i><div><h2>Eski sayfadan alındı</h2><p>${v.temin} dosya ve ${v.gorevli} personel eklendi.${v.atlanan ? ` ${v.atlanan} kayıt zaten vardı.` : ""}</p>${v.uyarilar.length ? `<ul>${v.uyarilar.map(u => `<li>${e(u)}</li>`).join("")}</ul>` : ""}</div></div><footer><button class="birincil">Tamam</button></footer></form>`;
  p.showModal();
}
// Evrak tek sayfaya sığacak kadar küçültülür. İhale çizelgesi okunmayacak kadar küçülecekse küçültülmez, sonraki sayfaya geçer.
addEventListener("beforeprint", () => {
  const d = $(".evrak"), mm = 96 / 25.4;
  if (!d) return;
  const yatay = d.classList.contains("yatay"), pano = d.classList.contains("pano");
  Object.assign(d.style, { zoom: 1, padding: pano ? 0 : "12mm", maxWidth: "none", width: (yatay ? 297 : pano ? 194 : 210) * mm + "px" });
  let oran = Math.min(1, (yatay ? 207 : pano ? 278 : 294) * mm / d.scrollHeight);
  if (pano && oran < .7) oran = 1;
  d.style.width = ""; d.style.zoom = oran;
});
addEventListener("afterprint", () => $(".evrak")?.removeAttribute("style"));
