"use strict";
// Doğrudan temin dosyaları ve evrakları. isyurdu.js'ten sonra, app.js'ten önce yüklenir. Personel adları koda yazılmaz, kayıtlardan gelir.

const bosTarih = t => tarih(t) || "..../..../....";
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

const EVRAK = {
  luzum: { ad: "Lüzum Müzekkeresi", yaz: (t, y) => evBas(`T.C.<br>ADALET BAKANLIĞI<br>${KURUM_ADI}<br>MALZEME TALEP FORMU`) +
    `<table><tr><th colspan="3">Satın Alınması İstenilen Eşyanın</th><th rowspan="2">Ne için İstenildiği</th></tr><tr><th>Cins ve Nev’i</th><th colspan="2">MİKTARI</th></tr>${evBos(t.kalemler.map((k, i) => [e(k.ad), say(k.miktar), e(k.birim), i ? "" : e(t.yer)])).map(r => `<tr>${r.map(evHucre).join("")}</tr>`).join("")}</table>
    <p class="p">Yukarıda cinsi ve miktarı yazılı mal veya hizmetin satın alınması gerektiğini takdirlerinize arz ederim. ${bosTarih(t.t1)}</p><div class="talep">${y.kisi("talep")}</div>
    <p><b>İŞYURDU MÜDÜRLÜĞÜ İHALE YETKİLİSİNE</b></p><p class="p">Yukarıda cins ve miktarı yazılı mal ve hizmet alımının 4734 sayılı Kamu İhale Kanununun amir hükümleri gereğince aşağıda ismi yazılı kişilerin üye olarak katılacağı komisyonca gerçekleştirilmesi ve sözü edilen işlerin ilgili maddelerince usulüne göre ifası aşağıda belirtilen kişilerce kabulü uygun görülmüştür.</p>
    <div class="grup"><div><u><b>Mal ve Hizmet Alım Yapacak Görevliler</b></u>${y.uclu("alim")}</div></div><div class="grup"><div><u><b>Muayene Kabul Yapacak Görevliler</b></u>${y.uclu("asil")}</div><div><u><b>Muayene Kabul Yapacak Yedek Görevliler</b></u>${y.uclu("yedek")}</div></div>
    <div class="mudur">Uygundur. ${bosTarih(t.t1)}<br><br><br><br>${y.kisi("mudur")}<br>İhale Yetkilisi</div>` },

  arastirma: { ad: "Birim Fiyat Araştırması", yaz: (t, y) => `<div class="tc">${TEMIN_TC}</div>` + evBas("BİRİM FİYAT PİYASA ARAŞTIRMASIDIR") +
    `<p class="p">İşyurdu İhale Yetkilisince fiyat araştırması yapmak üzere görevlendirilmemiz nedeniyle, aşağıda cinsi ve nev’i belirtilen emtiaların KDV hariç beher fiyatının bildirilmesi rica olunur. ${bosTarih(t.t1)}</p>` + y.imza(ALIM) +
    evTablo(["Sıra No", "Malın cinsi ve nev’i", "Miktarı", "Birimi", "Birim fiyatı (KDV hariç)"], evBos(y.liste.map(r => [...r, ""]))) +
    `<table class="kase"><tr><td>Satın Alınacak Mal veya Hizmet Muayene ve Kabul Komisyonunun tespitinden sonra teslim alınacaktır. Mal veya Hizmet bedeli peşin ödenecektir. Fiyatlara KDV hariç yazılacaktır.<br>KDV Hariç Toplam bedel üzerinden ‰9,48 Damga Vergisi, İhale sahibinden kesilecektir.<br>Mallar Açık Cezaevimiz İşyurdunda Teslim alınacaktır.</td><td class="c"><b>Oda / Firmanın<br>Adı veya Ticaret Ünvanı - Kaşe İmza</b></td></tr></table>` },

  yaklasik: { ad: "Yaklaşık Maliyet", yatay: true, fiyatli: true, yaz: (t, y) => `<div class="tc tam">${TEMIN_TC}</div>` + evBas("YAKLAŞIK MALİYET HESAP CETVELİ") +
    evTablo(["Sıra No", "Cinsi", "Mkt", "Birim", ...y.firmalar, "Ortalama birim fiyat", "Toplam"], [...evBos(y.liste.map((r, i) => [...r, ...t.kalemler[i].fiyat, y.h.ortalama[i], t.kalemler[i].miktar * y.h.ortalama[i]])), ["", "<b>GENEL TOPLAM TL</b>", "", "", "", "", "", "", y.h.yaklasik]]) +
    `<p class="p">Yukarıda cinsi ve nev’i belirtilen emtiaların satın alınmasını teminen görevlendirilmiş olmamız nedeniyle 4734 sayılı Kamu İhale Kanununun 9. maddesi gereğince yaklaşık maliyet çıkarılmış olup iş bu cetvel birlikte imza altına alınmıştır. ${bosTarih(t.t1)}</p>` + y.imza(ALIM) + y.uygun("Uygundur.", t.t1, true) },

  teklif: { ad: "Teklif Mektubu", yaz: (t, y) => evBas("BİRİM FİYAT TEKLİF MEKTUBU") + evTablo(null, [["İdarenin adı", KURUM_ADI], ["Doğrudan temin no", e(t.no)], ["Malın adı", e(t.yer)]]) +
    evTablo(["Sıra No", "Mal kalemi", "Miktarı", "Birimi", "Teklif edilen birim fiyat", "Tutarı"], [...evBos(y.liste.map(r => [...r, "", ""])), ["", "Toplam tutar (KDV hariç)", "", "", "", ""]]) +
    `<p>Tekliflerin toplanacağı son tarih: ${bosTarih(t.son)}</p><div class="teklif-imza">Adı Soyadı / Ticaret Unvanı<br>Kaşe ve İmza</div>` },

  piyasa: { ad: "Piyasa Araştırma Tutanağı", fiyatli: true, yaz: (t, y) => evBas("PİYASA FİYAT ARAŞTIRMA TUTANAĞI") + evTablo(null, [["İdarenin adı", KURUM_ADI], ["İşin adı, niteliği", e(t.yer)], ["Tarih ve nosu", `${bosTarih(t.t2)} ${e(t.no)}`]]) +
    evTablo(["Sıra No", "Mal / hizmet", "Miktar", "Birim", ...y.firmalar.flatMap(f => [f + "<br>Birim", "Tutar"])], [...evBos(y.liste.map((r, i) => [...r, ...[0, 1, 2].flatMap(j => { const f = piyasaFiyat(t.kalemler[i], j); return [f, t.kalemler[i].miktar * f]; })])), ["", "<b>TOPLAM</b>", "", "", ...y.h.toplam.flatMap(x => ["", x])]]) +
    evTablo(["UYGUN GÖRÜLEN KİŞİ / FİRMA<br>ADI", "TOPLAM"], [[y.h.kazanan < 0 ? "(fiyat girilmedi)" : y.firmalar[y.h.kazanan], y.h.toplam[y.h.kazanan] || 0]]) +
    `<p class="p">4734 sayılı Kamu İhale Kanununun 22/d maddesi uyarınca doğrudan temin usulüyle yapılacak alıma ilişkin piyasa araştırmasında teklif edilen fiyatlar değerlendirilerek yukarıda belirtilen firmadan alım yapılması uygun görülmüştür.</p>` + y.imza(ALIM, ["KOMİSYON BAŞKANI", "ÜYE", "ÜYE"]) + y.uygun("UYGUNDUR.", t.t2) },

  onay: { ad: "İhale Onay Belgesi", yatay: true, fiyatli: true, yaz(t, y) {
    const td = (ic, n = 1, ek = "") => `<td colspan="${n}" ${ek}>${ic}</td>`, tr = (...h) => `<tr>${h.join("")}</tr>`, satir = (sol, sag, d) => tr(td(sol), td(""), td(sag), td(d, 2)), ym = para(y.h.yaklasik), bos = tr(td("&nbsp;", 3));
    return `<table class="onay-belge"><colgroup>${[27, 5, 31, 7, 30].map(g => `<col style="width:${g}%">`).join("")}</colgroup>` + tr(td("İHALEYİ YAPAN İDARENİN ADI", 2), td(`<b>${TEMIN_IDARE}</b>`, 3)) + tr(td("BELGE TARİH VE SAYISI", 2), td(`<b>${bosTarih(t.t2)} ${e(t.no)}</b>`, 3)) + tr(td(`<b>${TEMIN_IDARE}</b>`, 5, 'class="c"')) +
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

  muayene: { ad: "Muayene Kabul", fiyatli: true, yaz(t, y) {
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
const teminSekme = acik => sekmeler("temin", [["", "evrak", `Dosyalar (${V.temin.length})`], ["/personel", "kisi", `Personel (${V.gorevli.length})`]], acik);
const eskidenAl = () => `<button type="button" id="temin-al">${ik("geri")}Eski Sayfadan Al</button>`;

EK_SONUC.temin = () => {
  const l = V.temin.filter(t => t.t1.startsWith(yil) && uyar("temin", [t.no, t.yer, tarih(t.t1), ...t.firmalar, ...t.kalemler.map(k => k.ad)]));
  return `<section class="kart tablo">${liste("temin", ["Doğrudan Temin No / Ne İçin", "Malzeme", "Tarih", ">Yaklaşık Maliyet", "Uygun Görülen Firma", ">İşlem"], l.map(t => {
    const h = teminHesap(t);
    return { id: t.id, h: `<td><a href="#/temindosya/${t.id}"><b>${e(t.no) || "Numarasız"}</b></a><small>${e(t.yer)}</small></td><td>${e(t.kalemler.slice(0, 3).map(k => k.ad).join(", "))}${t.kalemler.length > 3 ? ` ve ${t.kalemler.length - 3} kalem daha` : ""}</td><td>${tarih(t.t1)}</td><td class="sag para-h">${h.yaklasik ? tl(h.yaklasik) : "-"}</td>
      <td>${h.kazanan < 0 ? '<span class="soluk">Fiyat girilmedi</span>' : `${e(t.firmalar[h.kazanan]) || `${h.kazanan + 1}. firma`}<small>${tl(h.toplam[h.kazanan])}</small>`}</td>${islem("temin", t.id)}` };
  }), V.temin.length ? "Bu seçime uyan dosya yok." : "Henüz doğrudan temin dosyası yok.")}</section>`;
};

EK_SAYFA.temin = a => a === "personel"
  ? { b: "Doğrudan Temin", a: "Evraklarda imzası olan personel", h: teminSekme("/personel") + `<div class="arac"><div class="dugmeler">${ekDugme("gorevli", 0, "Personel Ekle")}${eskidenAl()}${silDugme}</div></div>
      <section class="kart tablo">${liste("gorevli", ["Ad Soyad", "Unvan", ">İşlem"], V.gorevli.map(k => ({ id: k.id, h: `<td><b>${e(k.ad)}</b></td><td>${e(k.unvan) || "-"}</td>${islem("gorevli", k.id)}` })), "Henüz personel yok. Ekledikleriniz dosyalarda görevli olarak seçilir.")}</section>` }
  : { b: "Doğrudan Temin", a: "Lüzum müzekkeresinden muayene kabule kadar evraklar", yil: true, h: teminSekme("") + `<div class="arac"><div class="dugmeler">${ekDugme("temin", 0, "Yeni Doğrudan Temin")}${eskidenAl()}${silDugme}</div></div>` + araKutu("temin", "Doğrudan temin no, atölye, malzeme, firma") };

EK_SAYFA.temindosya = id => {
  const t = bulK("temin", id), ad = location.hash.split("/")[3], acik = EVRAK[ad] ? ad : "luzum", ev = EVRAK[acik];
  if (!t) return yok("Doğrudan temin dosyası");
  const y = evrakYardim(t);
  return { b: `Doğrudan Temin ${t.no || "(numarasız)"}`, a: t.yer, h: `<div class="arac ekran"><div class="dugmeler"><button class="birincil" data-yazdir>${ik("yazici")}Çıktı Al</button>${ekDugme("temin", t.id, "Dosya Bilgileri", "kalem", "")}${ekDugme("teminfiyat", t.id, "Fiyatları Gir", "para", "")}${acik === "piyasa" ? ekDugme("teminfiyat", `${t.id}|piyasa`, "Yalnız Tutanaktaki Fiyatlar", "kalem", "") : ""}</div><a class="kucuk" href="#/temin">Tüm dosyalar</a></div>` +
    sekmeler("temindosya/" + t.id, Object.entries(EVRAK).map(([k, x]) => ["/" + k, "evrak", x.ad]), "/" + acik) + (ev.fiyatli && y.h.kazanan < 0 ? `<p class="bilgi-kutu ekran">Firmaların bütün kalemlere verdiği fiyatlar girilmedi. Fiyatları Gir düğmesiyle ekleyin.</p>` : "") +
    `<style>@page{size:A4 ${ev.yatay ? "landscape" : "portrait"};margin:0}</style><div class="evrak-alan"><article class="evrak ${ev.yatay ? "yatay" : ""}">${ev.yaz(t, y)}</article></div>` };
};

// ---------- formlar ----------
const GOREV = [["Alım yapacak görevliler", "alim", ["1. görevli", "2. görevli", "3. görevli"]], ["Muayene kabul, asil", "asil", ["Başkan", "Üye", "Üye"]], ["Muayene kabul, yedek", "yedek", ["1. yedek", "2. yedek", "3. yedek"]]];
EK_FORM.gorevli = id => {
  const k = bulK("gorevli", id) || {};
  formAc(+id ? "Personeli Düzenle" : "Personel Ekle", kutu("ad", "Ad Soyad", k.ad, { genis: 1, zorunlu: 1, ek: 'list="l-kisi"' }) + kutu("unvan", "Unvan", k.unvan, { genis: 1, ek: 'placeholder="Örn: İdare Memuru"' }) + `<datalist id="l-kisi">${V.rehber.filter(r => r.grup === "personel").map(r => `<option value="${e(r.ad)}">`).join("")}</datalist>`,
    (x, kid) => kaydetEk("gorevli", { id: kid || +id || null, ...oku(x, "ad", "unvan") }));
};
EK_FORM.temin = id => {
  const son = V.temin.reduce((a, b) => !a || b.id > a.id ? b : a, null), g = V.bugun;   // görevliler ve bütçe tertibi son dosyadan gelir
  const t = bulK("temin", id) || { t1: g, son: g, t2: g, t3: g, tertip: son?.tertip, gorevliler: son?.gorevliler || {}, firmalar: ["", "", ""], kalemler: [] };
  const sec = (ad, etiket) => secKutu(ad, etiket, secenek("", "Seçin", false) + V.gorevli.map(k => secenek(k.id, k.ad, k.id === t.gorevliler[ad])).join("")), gun = (ad, etiket) => kutu(ad, etiket, t[ad], { tur: "date" });
  formAc(+id ? "Dosya Bilgilerini Düzenle" : "Yeni Doğrudan Temin", kutu("no", "Doğrudan Temin No", t.no) + kutu("tertip", "Bütçe Tertibi", t.tertip) + kutu("yer", "Ne İçin İstenildiği", t.yer, { genis: 1, zorunlu: 1, ek: 'placeholder="Örn: Tabldot Atölyesi"' }) +
    satirKutu("teminkalem", "Talep Edilen Malzemeler", [["ad", "Cinsi ve Nev’i", "2fr"], ["miktar", "Miktar", "1fr", "sayi"], ["birim", "Birim", "1fr"], ["sira", "", "", "gizli"]], t.kalemler.map((k, sira) => ({ ...k, sira }))) +
    kutu("t1", "Lüzum Tarihi", t.t1, { tur: "date", zorunlu: 1 }) + gun("son", "Son Teklif Tarihi") + gun("t2", "Onay Tarihi") + gun("t3", "Muayene Tarihi") +
    (V.gorevli.length ? "" : `<p class="bilgi-kutu">Görevlileri seçebilmek için önce Personel sekmesinden personel ekleyin.</p>`) + sec("talep", "Talep Eden") + sec("mudur", "İhale Yetkilisi") +
    GOREV.map(([ad, k, l]) => `<div class="bolum"><span class="etiket">${ad}</span><div class="uc-alan">${l.map((m, i) => sec(k + i, m)).join("")}</div></div>`).join(""),
    async (x, kid) => {
      // Kalemin fiyatları satırla birlikte taşınır; araya satır eklemek ya da silmek fiyatları kaydırmaz
      const kalemler = satirOku(x, "teminkalem").map(({ sira, ...k }) => ({ fiyat: [0, 0, 0], piyasa: [null, null, null], ...(sira === "" ? {} : { fiyat: t.kalemler[sira].fiyat, piyasa: t.kalemler[sira].piyasa }), ...k }));
      const yeni = await kaydetEk("temin", { id: kid || +id || null, ...oku(x, "no", "tertip", "yer", "t1", "son", "t2", "t3"), firmalar: t.firmalar, kalemler, gorevliler: Object.fromEntries(["talep", "mudur", ...GOREV.flatMap(q => [0, 1, 2].map(i => q[1] + i))].map(a => [a, +x[a].value || 0])) });
      if (!+id) location.hash = "#/temindosya/" + yeni;
      return yeni;
    });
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
/** Bu bölümden önce kullanılan dogrudan_temin.html sayfasının "Yedek al" dosyası */
async function teminAl(dosya) {
  const v = await istek("/api/teminaktar", dosya);
  await yenile();
  const p = $("#onay");
  p.innerHTML = `<form method="dialog"><div class="onay-ic"><i>${ik("evrak")}</i><div><h2>Eski sayfadan alındı</h2><p>${v.temin} dosya ve ${v.gorevli} personel eklendi.${v.atlanan ? ` ${v.atlanan} kayıt zaten vardı.` : ""}</p>${v.uyarilar.length ? `<ul>${v.uyarilar.map(u => `<li>${e(u)}</li>`).join("")}</ul>` : ""}</div></div><footer><button class="birincil">Tamam</button></footer></form>`;
  p.showModal();
}
// Evrak tek sayfaya sığacak kadar küçültülür
addEventListener("beforeprint", () => {
  const d = $(".evrak"), mm = 96 / 25.4;
  if (!d) return;
  const yatay = d.classList.contains("yatay");
  Object.assign(d.style, { zoom: 1, padding: "12mm", maxWidth: "none", width: (yatay ? 297 : 210) * mm + "px" });
  const oran = Math.min(1, (yatay ? 207 : 294) * mm / d.scrollHeight);
  d.style.width = ""; d.style.zoom = oran;
});
addEventListener("afterprint", () => $(".evrak")?.removeAttribute("style"));
