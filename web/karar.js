"use strict";
// Fiyat kararları (yönetim kurulu). temin.js'ten sonra, app.js'ten önce yüklenir. Kişi adları koda yazılmaz, kayıtlardan gelir.

// ---------- örnek metinler ----------
const KARAR_KURUM = "Sinop E Tipi Kapalı ve Açık Ceza İnfaz Kurumu İşyurdu Müdürlüğümüze ait ", KARAR_BUNYE = KARAR_KURUM + "Açık ve Kapalı Ceza İnfaz Kurumu bünyesinde bulunan ";
/** Atölyenin adına göre: [toplantının konusu ("... hakkında karar almak üzere toplandı"), karar metni]. Listede olmayan atölye genel metni kullanır. */
const KARAR_METIN = {
  "adliye çay ocağı": ["Adliye Çay Ocağı Atölyesinde satılan ürünlerin fiyatlarının güncellenmesi", KARAR_KURUM + "Adliye Çay Ocağı Atölyesinde satılan ürünlerin aşağıda belirtilen satış fiyatlarından satışının düzenlenmesine karar verilmiştir."],
  "açık çay ocağı": ["Açık Çay Ocağı Atölyesinde satılan ürünlerin fiyatlarının güncellenmesi", KARAR_BUNYE + "Açık Çay Ocağı Atölyesinde satılan ürünlerin aşağıda belirtilen satış fiyatlarından satışının düzenlenmesine karar verilmiştir."],
  "açık fırın": ["Açık Fırın Atölyelerinde satılan ürünlerin fiyatlarının düzenlenmesi", KARAR_BUNYE + "Açık Fırın Atölyelerinde satılan ve satılacak olan ürünlerin aşağıda düzenlenen fiyatlardan satışının yapılmasına karar verilmiştir."],
  "fırın": ["Kapalı Fırın Atölyesinde üretilen ekmek satış adet fiyatının güncellenmesi", KARAR_KURUM + "Kapalı Fırın Atölyemizde ekmek ve simit üretimi yapılmaktadır. Bu aşamada değişen piyasa koşulları nedeniyle Fırın Atölyesinde üretilen ürünlerin satış fiyatının aşağıdaki gibi güncellenmesine karar verilmiştir."],
  "el sanatları": ["El Sanatları Atölyelerinde satılacak ürünlerin adet fiyatının belirlenmesi", KARAR_BUNYE + "El Sanatları Atölyelerinde satılacak ürünlerin aşağıda belirlenen fiyattan satışının yapılmasına karar verilmiştir."],
  "fotoğraf": ["Fotoğraf Atölyesinde satılan ürünlerin adet fiyatının güncellenmesi", KARAR_BUNYE + "Fotoğraf Atölyesinde satılan ürünlerin aşağıda belirtilen fiyattan satışının yapılmasına karar verilmiştir."],
  "çamaşır": ["Çamaşır Atölyesinde satılan ürünlerin adet fiyatının güncellenmesi", KARAR_BUNYE + "Çamaşır Atölyesinde satılan ürünlerin aşağıda belirtilen fiyattan satışının yapılmasına karar verilmiştir."],
  "terzi": ["Terzi Atölyesinde satılan ürünlerin adet fiyatının güncellenmesi", KARAR_BUNYE + "Terzi Atölyesinde satılan ürünlerin aşağıda belirtilen fiyattan satışının yapılmasına karar verilmiştir."],
  "kantin": ["Kantin Atölyelerinde satılan ürünlerin fiyatlarının düzenlenmesi", KARAR_BUNYE + "Kantin Atölyelerinde satılan ürünlerin aşağıda belirtilen fiyattan satışının yapılmasına karar verilmiştir."],
  "sera": ["Sera Atölyelerinde satılan ürünlerin adet fiyatının güncellenmesi", KARAR_BUNYE + "Sera Atölyelerinde satılan ürünlerin aşağıda belirtilen fiyattan satışlarının yapılmasına karar verilmiştir."],
  "tabldot": ["Tabldot Atölyelerinde satılan ürünlerin fiyatlarının düzenlenmesi", KARAR_BUNYE + "Tabldot Atölyelerinde satılan ürünlerin piyasa koşullarına orantılı şekilde aşağıda belirtilen satış fiyatlarında düzenleme yapılmasına ayrıca yeni eklenen ürünlerin fiyatlarının aşağıdaki fiyatlardan satışının yapılmasına karar verilmiştir."],
  "tekstil": ["Tekstil Atölyelerinde satılan ürünlerin fiyatlarının düzenlenmesi", KARAR_BUNYE + "Tekstil Atölyelerinde satılan ürünlerin piyasa koşullarına orantılı şekilde aşağıda belirtilen satış fiyatlarında düzenleme yapılmasına karar verilmiştir."],
};
const kantinMi = ad => /kantin/.test(kisiKey(ad));   // kantin kararında KDV dâhil sütunu ve atölye şefinin imzası yok
function kararMetni(ad) {
  const k = kisiKey(ad).replace(/\s*atölyesi$/, "").replace(/^kapalı fırın$/, "fırın");
  if (kantinMi(ad)) return KARAR_METIN.kantin;
  if (Object.hasOwn(KARAR_METIN, k)) return KARAR_METIN[k];
  const yer = /Atölyesi$/.test(ad) ? ad + "nde" : /Deposu$/.test(ad) ? ad + "nda" : ad + " Atölyesinde";
  return [`${yer} satılan ürünlerin fiyatlarının düzenlenmesi`, `${KARAR_BUNYE}${yer} satılan ürünlerin aşağıda belirtilen fiyatlardan satışının yapılmasına karar verilmiştir.`];
}

// ---------- imzacılar ----------
/** Kararda imza sırası. unvan: kararda yazan görev; ara: kayıtlardaki unvanı tanır */
const KARAR_ROL = [
  { rol: "mudur", ad: "Kurum Müdürü (Başkan)", unvan: "İşyurdu Müdürü", ara: /^(kurumu?|işyurdu) müdürü$/ },
  { rol: "mudur2", ad: "2. Müdür", unvan: "İşyurdu 2.Müdürü", ara: /^(kurum |işyurdu )?(2\.?|ikinci) ?müdürü?$/ },
  { rol: "muhasebe", ad: "Muhasebe Yetkilisi", unvan: "Muhasebe Yetkilisi", ara: /^muhasebe yetkilisi/ },
  { rol: "idare", ad: "İdare Memuru", unvan: "İdare Memuru", ara: /^idare memuru/ },
  { rol: "ek", ad: "Ek Üye (isteğe bağlı)", unvan: "" },
  { rol: "ambar", ad: "Ambar Memuru", unvan: "Ambar Memuru", ara: /^ambar (memuru|görevlisi)/ },
  { rol: "katip", ad: "İşyurdu Katibi", unvan: "İşyurdu Katibi", ara: /^(işyurdu )?k[aâ]tibi?p?$/ },
  { rol: "sef", ad: "Atölye Şefi", unvan: "" },
];
const KURUL_ROL = KARAR_ROL.filter(r => r.ara);
/** İşyurdundan sorumlu 2. Müdür ve İdare Memuru. Kurul kaydındaki aynı kişilerdir; ayrıca doğrudan temindeki yerleri (yer) tutulur. */
const SORUMLU = KARAR_ROL.filter(r => r.rol === "mudur2" || r.rol === "idare");
const SORUMLU_YER = { mudur: "İhale yetkilisi", alim0: "Alım yapacak görevliler, Başkan", alim1: "Alım yapacak görevliler, 1. üye", alim2: "Alım yapacak görevliler, 2. üye", asil0: "Muayene kabul, Başkan", yedek0: "Muayene kabul, 1. yedek", yedek1: "Muayene kabul, 2. yedek", yedek2: "Muayene kabul, 3. yedek" };
const sorumluDugme = () => ekDugme("sorumlu", 0, "2. Müdür ve İdare Memurunu Seç", "kisi", "");
/** Rehberdeki "ALİ VELİ ÖRNEK" kararda "Ali Veli ÖRNEK" yazılır */
const adYaz = ad => ad !== ad.toLocaleUpperCase("tr") ? ad : ad.trim().split(/\s+/).map((k, i, l) => i === l.length - 1 ? k : k[0] + k.slice(1).toLocaleLowerCase("tr")).join(" ");
/** Kayıtlardaki herkes, kişi başına bir satır: personel, maliyet imzaları, atölye görevlileri, rehberdeki personel, önceki kararlar */
function kararKisileri() {
  const m = new Map();
  const ekle = (ad, unvan = "") => { if (!ad?.trim()) return; const k = kisiKey(ad), x = m.get(k) || { ad: adYaz(ad.trim()), unvanlar: [] }; if (unvan && !x.unvanlar.includes(unvan)) x.unvanlar.push(unvan); m.set(k, x); };
  V.gorevli.forEach(k => ekle(k.ad, k.unvan));
  V.maliyet.forEach(k => k.imzalar.forEach(i => ekle(i.ad, i.gorev)));
  V.atolye.forEach(a => [a.sef, a.yedek1, a.yedek2].map(atolyeKisi).forEach(k => ekle(k.ad, m.get(kisiKey(k.ad))?.unvanlar.length ? "" : k.unvan)));
  V.rehber.filter(r => r.grup === "personel").forEach(r => ekle(r.ad));
  [...V.kurul, ...V.fiyatkarar.flatMap(k => k.imzacilar)].forEach(k => ekle(k.ad));
  return alfabe([...m.values()]);
}
const sonKarar = f => V.fiyatkarar.filter(f).reduce((a, b) => !a || b.id > a.id ? b : a, null);
/** Kendiliğinden gelen imzacı: önce Karar İmzacıları'nda seçilen, sonra unvanı tutan kayıt, o da yoksa son karardaki kişi */
function kurulUyesi(r) {
  const secili = V.kurul.find(k => k.rol === r.rol);
  if (secili) return secili;
  const k = [...V.gorevli, ...V.maliyet.flatMap(m => m.imzalar.map(i => ({ ad: i.ad, unvan: i.gorev })))].find(k => r.ara.test(kisiKey(k.unvan)));
  if (k) return { ad: adYaz(k.ad), unvan: r.unvan };
  return sonKarar(x => x.imzacilar.some(i => i.rol === r.rol))?.imzacilar.find(i => i.rol === r.rol) || { ad: "", unvan: r.unvan };
}
/** Yeni doğrudan temin dosyasının görevlilerine sorumluları yerleştirir. Aynı komisyonda ikinci kez geçiyorsa eski yeri boşalır. */
function sorumluYerlestir(g, kisiler) {
  for (const s of V.kurul.filter(k => k.yer)) {
    const ara = SORUMLU.find(r => r.rol === s.rol).ara, ayni = kisiler.filter(k => kisiKey(k.ad) === kisiKey(s.ad)), grup = s.yer.replace(/\d$/, "").replace("yedek", "asil");
    let kisi = ayni.find(k => ara.test(kisiKey(k.unvan))) || ayni[0];
    if (!kisi) kisiler.push(kisi = { ad: s.ad, unvan: s.unvan, d: JSON.stringify({ ad: s.ad, unvan: s.unvan }) });
    for (const y in g) if (y.replace(/\d$/, "").replace("yedek", "asil") === grup && g[y] && kisiKey(kisiler.find(k => k.d === String(g[y]))?.ad || "") === kisiKey(s.ad)) g[y] = 0;
    g[s.yer] = kisi.d;
  }
}
/** Yeni maliyetin imzaları: görevi 2. Müdür ya da İdare Memuru olan satıra seçilen sorumlu yazılır */
function sorumluImza(l) {
  const secilen = V.kurul.filter(k => SORUMLU.some(r => r.rol === k.rol));
  if (!l?.length) return secilen.map(k => ({ ad: k.ad, gorev: k.unvan }));
  return l.map(i => { const r = SORUMLU.find(r => r.ara.test(kisiKey(i.gorev))), k = r && secilen.find(x => x.rol === r.rol); return k ? { ...i, ad: k.ad } : i; });
}
function imzaSatir(r, k, kisiler, izin = true) {
  const var_ = kisiler.some(x => kisiKey(x.ad) === kisiKey(k.ad || ""));
  return `<div class="imza-satir" data-rol="${r.rol}"><b>${r.ad}</b><div><select data-i="ad" aria-label="${r.ad}">${secenek("", r.rol === "ek" || r.rol === "sef" ? "Yok" : "Seçin", !k.ad)}${kisiler.map(x => secenek(e(x.ad), x.unvanlar.length ? `${x.ad} (${x.unvanlar.join(", ")})` : x.ad, !!k.ad && kisiKey(x.ad) === kisiKey(k.ad))).join("")}${k.ad && !var_ ? secenek(e(k.ad), k.ad, true) : ""}${secenek("*", "Listede yok, elle yazılacak", false)}</select><input data-i="elle" aria-label="${r.ad}, ad soyad" placeholder="Ad SOYAD" autocomplete="off" hidden></div>
    <input data-i="unvan" aria-label="${r.ad}, kararda yazacak unvan" placeholder="Unvan" value="${e(k.unvan || "")}" autocomplete="off">${izin ? `<label><input type="checkbox" data-i="izinli" ${k.izinli ? "checked" : ""}> İzinli</label>` : ""}</div>`;
}
const imzaAlan = (f, rol, a) => $(`[data-rol="${rol}"] [data-i="${a}"]`, f);
const imzaAd = (f, rol) => { const s = imzaAlan(f, rol, "ad").value; return s === "*" ? imzaAlan(f, rol, "elle").value.trim() : s; };
const imzaOku = (f, roller) => roller.map(r => ({ rol: r.rol, ad: imzaAd(f, r.rol), unvan: imzaAlan(f, r.rol, "unvan").value, izinli: !!imzaAlan(f, r.rol, "izinli")?.checked })).filter(k => k.ad);
/** Elle yazma kutusunu açar; ek üye ve şefte seçilen kişinin unvanını getirir */
function imzaKur(f, kisiler) {
  f.addEventListener("change", ev => {
    if (ev.target.dataset.i !== "ad") return;
    const rol = ev.target.closest("[data-rol]").dataset.rol, elle = imzaAlan(f, rol, "elle");
    elle.hidden = ev.target.value !== "*";
    if (!elle.hidden) elle.focus();
    if (rol === "ek" || rol === "sef") imzaAlan(f, rol, "unvan").value = kisiler.find(k => k.ad === ev.target.value)?.unvanlar[0] || "";
  });
}

// ---------- belge ----------
const kararNo = k => /^\d*$/.test(k.karar_no) ? `${k.karar_tarihi.slice(0, 4)}/${k.karar_no}` : k.karar_no;
function kararBelgesi(k) {
  const b = k.imzacilar[0], bUnvan = b.unvan.replace(/müdürü? v\.?$/i, "Müdür Vekili"), tek = k.imzacilar.length % 3 === 1;
  return `<div class="tc">T.C.<br>ADALET BAKANLIĞI<br>S İ N O P<br>E TİPİ KAPALI VE AÇIK CEZA İNFAZ KURUMU İŞYURDU MÜDÜRLÜĞÜ<br>YÖNETİM KURULU BAŞKANLIĞI</div>
    <p><b>Karar Tarihi: ${tarih(k.karar_tarihi)}<br>Karar No: ${e(kararNo(k))}</b></p><h2>KARAR</h2>
    <p class="p">Sinop E Tipi Kapalı ve Açık Ceza İnfaz Kurumumuz İşyurdu Yönetim Kurulu Bugün ${e(bUnvan)} ${e(b.ad)} Başkanlığında aşağıda adı soyadı ve unvanları yazılı personelin katılması ile Ceza İnfaz Kurumu İşyurdu ${e(k.gundem)} hakkında karar almak üzere toplandı.</p>
    <h2>GEREĞİ GÖRÜŞÜLÜP KARARLAŞTIRILDI/</h2><p class="p metin-hucre">${e(k.metin)}</p>
    <table><tr><th>CİNSİ</th><th>KDV HARİÇ BİRİM SATIŞ FİYATI</th>${k.dahil_goster ? "<th>KDV DÂHİL BİRİM SATIŞ FİYATI</th>" : ""}</tr>${k.kalemler.map(x => `<tr><td><b>${e(x.ad)}</b></td><td class="r"><b>${para(x.haric)} TL</b></td>${k.dahil_goster ? `<td class="r">${para(x.dahil)} TL</td>` : ""}</tr>`).join("")}</table>
    <p class="p">Kararımızın ${tarih(k.gecerlilik)} tarihinden itibaren geçerli olmasına oy birliği ile karar verilerek birlikte imza altına alınmıştır.</p>
    <div class="kurul">${k.imzacilar.map((i, n) => `<div ${tek && n === k.imzacilar.length - 1 ? 'class="son"' : ""}>${n ? "ÜYE" : "BAŞKAN"}<span></span>${e(i.ad)}<br>${e(i.unvan)}${i.rol === "sef" ? `${i.unvan ? "<br>" : ""}Atölye Şefi` : ""}${i.izinli ? "<br>(izinli)" : ""}</div>`).join("")}</div>`;
}

// ---------- sayfalar ----------
BOLUM.splice(1, 0, { h: "fiyatkararlari", alt: ["fiyatkarar"], simge: "sozlesme", ad: "Fiyat Kararları", not: "Atölyelerin satış fiyatı için yönetim kurulu kararları", sayi: () => `${V.fiyatkarar.length} karar`,
  /** Menüdeki alt başlıklar: [adres, ad, açık mı] */
  menu: (sayfa, a) => { const acik = sayfa === "fiyatkarar" ? bulK("fiyatkarar", a)?.atolye_id : sayfa === "fiyatkararlari" ? +a : 0; return alfabe(V.atolye).map(x => ["fiyatkararlari/" + x.id, x.ad, x.id === acik]); } });
EK_SIL.fiyatkarar = k => `${k.atolye} ${kararNo(k)}`;

EK_SAYFA.fiyatkararlari = id => {
  const a = id && bulK("atolye", id);
  if (id && !a) return yok("Atölye");
  const hepsi = V.fiyatkarar.filter(k => !a || k.atolye_id === a.id), l = hepsi.filter(k => k.karar_tarihi.startsWith(yil));
  return { b: a ? `${a.ad} Fiyat Kararları` : "Fiyat Kararları", a: "Satış fiyatları için yönetim kurulu kararları", yil: true, h: `<div class="arac"><div class="dugmeler">${ekDugme("fiyatkarar", `0|${a?.id || ""}`, "Yeni Fiyat Kararı")}${ekDugme("kurul", 0, "Karar İmzacıları", "kisi", "")}${sorumluDugme()}${silDugme}</div>${a ? '<a class="kucuk" href="#/fiyatkararlari">Bütün atölyeler</a>' : ""}</div>
    <section class="kart tablo">${liste("fiyatkarar", ["Atölye", "Karar No", "Karar Tarihi", "Geçerlilik Tarihi", "Ürünler", ">İşlem"], l.map(k => ({ id: k.id, h: `<td><a href="#/fiyatkarar/${k.id}"><b>${e(k.atolye)}</b></a></td><td>${k.karar_no ? e(kararNo(k)) : '<span class="soluk">Girilmedi</span>'}</td><td>${tarih(k.karar_tarihi)}</td><td>${tarih(k.gecerlilik)}</td><td>${e(k.kalemler.slice(0, 3).map(x => x.ad).join(", "))}${k.kalemler.length > 3 ? ` ve ${k.kalemler.length - 3} ürün daha` : ""}</td>${islem("fiyatkarar", k.id)}` })), hepsi.length ? "Bu yıla ait karar yok." : a ? "Bu atölye için henüz fiyat kararı yok." : "Henüz fiyat kararı yok.")}</section>` };
};
/** Kararın fiyatları atölyenin fiyat listesine geçti mi */
const kararDurum = k => !k.atolye_id ? "" : `<p class="bilgi-kutu ekran">${k.islendi === 1 ? "Bu karardaki fiyatlar atölyenin fiyat listesine işlendi." : k.islendi ? "Bu karardaki fiyatlar fiyat listesine işlenmedi. İşlensin isterseniz Kararı Düzenle'den seçin." : `Bu karardaki fiyatlar ${tarih(k.gecerlilik)} tarihinde fiyat listesine kendiliğinden işlenecek.`} <a href="#/atolye/${k.atolye_id}">Atölyenin fiyatları</a></p>`;
EK_SAYFA.fiyatkarar = id => {
  const k = bulK("fiyatkarar", id);
  if (!k) return yok("Fiyat kararı");
  return { b: `${k.atolye} Fiyat Kararı`, a: `Karar no ${kararNo(k)}, ${tarih(k.gecerlilik)} tarihinden itibaren geçerli`, h: `<div class="arac ekran"><div class="dugmeler"><button class="birincil" data-yazdir>${ik("yazici")}Çıktı Al</button>${ekDugme("fiyatkarar", k.id, "Kararı Düzenle", "kalem", "")}</div><a class="kucuk" href="#/fiyatkararlari${k.atolye_id ? "/" + k.atolye_id : ""}">${k.atolye_id ? "Bu atölyenin kararları" : "Tüm kararlar"}</a></div>
    ${kararDurum(k)}<style>@page{size:A4 portrait;margin:0}</style><div class="evrak-alan"><article class="evrak karar">${kararBelgesi(k)}</article></div>` };
};

// ---------- formlar ----------
EK_FORM.kurul = () => {
  const kisiler = kararKisileri();
  formAc("Karar İmzacıları", `<p class="bilgi-kutu">Yeni fiyat kararlarında bu kişiler kendiliğinden seçili gelir. Kararın içinde yine değiştirebilirsiniz; kayıtlı kararlar değişmez.</p><div class="bolum">${KURUL_ROL.map(r => imzaSatir(r, kurulUyesi(r), kisiler, false)).join("")}</div>`,
    x => kaydetEk("kurul", { uyeler: imzaOku(x, KURUL_ROL) }), { kur: x => imzaKur(x, kisiler) });
};
EK_FORM.sorumlu = () => {
  const kisiler = kararKisileri(), alim = satinalma(), uye = SORUMLU.map(kurulUyesi), dolu = [];
  /** İlk açılışta önerilen yer: satın alma personelindeyse oradaki yeri, değilse boş olan ilk yer */
  const yer = SORUMLU.map((r, i) => {
    const kayit = V.kurul.find(k => k.rol === r.rol), n = alim.findIndex(k => k && kisiKey(k.ad) === kisiKey(uye[i].ad));
    const y = kayit?.yer || (V.kurul.some(k => k.yer) ? "" : n >= 0 ? "alim" + n : (r.rol === "mudur2" ? ["alim0", "asil0"] : ["asil0", "alim1", "yedek0"]).find(y => !dolu.includes(y) && !(y.startsWith("alim") && alim[y.slice(4)])) || "");
    dolu.push(y);
    return y;
  });
  formAc("İşyurdundan Sorumlu 2. Müdür ve İdare Memuru", `<p class="bilgi-kutu">Seçtiğiniz kişiler yeni fiyat kararı, doğrudan temin ve maliyette kendiliğinden seçili gelir. Her birinin içinde yine değiştirebilirsiniz; kayıtlı olanlar değişmez.</p>` + SORUMLU.map((r, i) => `<div class="bolum">${imzaSatir(r, uye[i], kisiler, false)}</div>` +
    secKutu("yer_" + r.rol, `${r.ad}, doğrudan teminde nereye gelsin?`, secenek("", "Kendiliğinden gelmesin", !yer[i]) + Object.entries(SORUMLU_YER).map(([d, m]) => secenek(d, m, d === yer[i])).join(""), { genis: 1 })).join("") + `<p class="bilgi-kutu">Seçtiğiniz yerde Satın Alma Personeli'nden biri varsa yeni dosyada onun yerine buradaki kişi gelir.</p>`,
    x => kaydetEk("sorumlu", { uyeler: imzaOku(x, SORUMLU).map(k => ({ ...k, yer: x["yer_" + k.rol].value })) }), { kur: x => imzaKur(x, kisiler) });
};
EK_FORM.fiyatkarar = (id, atolyeId) => {
  const eski = bulK("fiyatkarar", id), kisiler = kararKisileri();
  if (!eski && !V.atolye.length) throw new Error("Önce Atölyeler & Fiyatlar sayfasından atölye ekleyin.");
  /** Atölye seçilince gelenler. Fiyat listesi boşsa ürünler, varsa karar metni o atölyenin son kararından gelir. */
  const taslak = a => {
    if (!a) return { gundem: "", metin: "", kdv: 20, dahil_goster: 1, kalemler: [], sef: { ad: "", unvan: "" } };
    const son = sonKarar(k => k.atolye_id === a.id), u = V.urun.filter(x => x.atolye_id === a.id), [gundem, metin] = son ? [son.gundem, son.metin] : kararMetni(a.ad);
    return { gundem, metin, kdv: u[0]?.kdv ?? son?.kdv ?? 20, dahil_goster: son ? son.dahil_goster : +!kantinMi(a.ad), kalemler: u.length ? u : son?.kalemler || [], sef: kantinMi(a.ad) ? { ad: "", unvan: "" } : atolyeKisi(a.sef) };
  };
  const k = eski || { karar_tarihi: "", karar_no: "", gecerlilik: "", atolye_id: +atolyeId || 0, ...taslak(bulK("atolye", atolyeId)) };
  const kisi = r => eski ? eski.imzacilar.find(i => i.rol === r.rol) || { ad: "", unvan: r.unvan } : r.ara ? { ...kurulUyesi(r), izinli: false } : { ad: "", unvan: "" };
  formAc(eski ? "Fiyat Kararını Düzenle" : "Yeni Fiyat Kararı",
    (eski ? `<p class="bilgi-kutu">${e(eski.atolye)}</p>` : secKutu("atolye", "Atölye", secenek("", "Seçin", false) + alfabe(V.atolye).map(a => secenek(a.id, a.ad, a.id === k.atolye_id)).join(""), { genis: 1, zorunlu: 1 })) +
    kutu("karar_tarihi", "Karar Tarihi", k.karar_tarihi, { tur: "date", zorunlu: 1 }) + kutu("karar_no", "Karar No", k.karar_no, { not: " ", ek: 'placeholder="Yalnız sıra: 15"' }) +
    kutu("gecerlilik", "Fiyatların Geçerlilik Tarihi", k.gecerlilik, { tur: "date", zorunlu: 1 }) + kutu("kdv", "KDV Oranı (%)", k.kdv, { mono: 1, zorunlu: 1, ek: 'inputmode="numeric"' }) +
    satirKutu("kararkalem", "Ürünler ve Yeni Fiyatlar", [["ad", "Cinsi", "2fr"], ["haric", "KDV Hariç (TL)", "1fr", "para"], ["dahil", "KDV Dâhil (TL)", "1fr", "para"]], k.kalemler) +
    `<p class="bilgi-kutu">Ürünler atölyenin fiyat listesinden gelir. KDV dâhil fiyatı yazınca KDV hariç fiyat hesaplanır; kuruş farkı varsa sonra KDV hariç fiyatı elle düzeltebilirsiniz.</p>` +
    secKutu("listeye", "Fiyatlar Atölyenin Fiyat Listesine İşlensin mi?", secenek("1", "Evet, geçerlilik tarihinde işlensin", k.islendi !== 2) + secenek("", "Hayır, yalnız karar olarak kalsın", k.islendi === 2), { genis: 1 }) +
    secKutu("dahil_goster", "Kararda KDV Dâhil Fiyat Sütunu", secenek("1", "Görünsün", !!k.dahil_goster) + secenek("", "Görünmesin", !k.dahil_goster), { genis: 1 }) +
    kutu("gundem", "Toplantının Konusu (“… hakkında karar almak üzere toplandı” diye devam eder)", k.gundem, { genis: 1, cok: 1, zorunlu: 1 }) + kutu("metin", "Karar Metni", k.metin, { genis: 1, cok: 1, zorunlu: 1, ek: 'rows="5"' }) +
    `<div class="bolum"><span class="etiket">İmzacılar</span>${KARAR_ROL.map(r => imzaSatir(r, kisi(r), kisiler)).join("")}<p class="bilgi-kutu" id="sef-not" hidden></p></div>`,
    async (x, kid) => {
      const atolye = eski ? eski.atolye_id : +x.atolye.value;
      if (!eski && !atolye) { x.atolye.focus(); throw new Error("Atölye seçin."); }
      const yeni = await kaydetEk("fiyatkarar", { id: kid || +id || null, atolye_id: atolye, ...oku(x, "karar_tarihi", "karar_no", "gecerlilik", "gundem", "metin"), kdv: tamSayi(x, "kdv", "KDV oranı"), dahil_goster: !!x.dahil_goster.value, listeye: !!x.listeye.value, kalemler: satirOku(x, "kararkalem"), imzacilar: imzaOku(x, KARAR_ROL) });
      if (!eski) location.hash = "#/fiyatkarar/" + yeni;
      return yeni;
    }, { kur: x => {
      imzaKur(x, kisiler);
      const noNot = () => { const n = x.karar_no.value.trim(), y = x.karar_tarihi.value.slice(0, 4); $("#n-karar_no", x).textContent = /^\d+$/.test(n) && y ? `Kararda ${y}/${+n} olarak yazılır.` : n ? "" : "Boş bırakılırsa elle yazılacak yer kalır."; };
      x.addEventListener("input", ev => {
        noNot();
        const alan = ev.target.dataset.s, r = ev.target.closest(".satir"), kdv = +x.kdv.value, d = r && kurusOku(ev.target.value);
        if (!["haric", "dahil"].includes(alan) || !d || !(kdv >= 0)) return;
        const haric = $('[data-s="haric"]', r), dahil = $('[data-s="dahil"]', r);
        if (alan === "dahil") { haric.value = para(Math.round(d * 100 / (100 + kdv))); delete dahil.dataset.oto; }
        else if (!dahil.value.trim() || dahil.dataset.oto) { dahil.value = para(Math.round(d * (100 + kdv) / 100)); dahil.dataset.oto = 1; }
      });
      noNot();
      if (eski) return;
      const sefYaz = sef => {
        const s = imzaAlan(x, "sef", "ad"), not = $("#sef-not", x), ayni = sef.ad && KARAR_ROL.some(r => r.rol !== "sef" && kisiKey(imzaAd(x, r.rol)) === kisiKey(sef.ad));
        s.value = sef.ad && !ayni ? kisiler.find(k => kisiKey(k.ad) === kisiKey(sef.ad))?.ad || "" : "";
        imzaAlan(x, "sef", "unvan").value = s.value ? sef.unvan : ""; imzaAlan(x, "sef", "elle").hidden = true;
        not.hidden = !ayni; not.textContent = ayni ? `Atölye şefi ${sef.ad} zaten imzacılar arasında, bu yüzden ikinci kez eklenmedi.` : "";
      };
      sefYaz(taslak(bulK("atolye", k.atolye_id)).sef);
      x.atolye.addEventListener("change", () => {
        const t = taslak(bulK("atolye", x.atolye.value)), kap = $('[data-satirlar="kararkalem"]', x);
        x.gundem.value = t.gundem; x.metin.value = t.metin; x.kdv.value = t.kdv; x.dahil_goster.value = t.dahil_goster ? "1" : "";
        $$(".satir", kap).forEach(r => r.remove());
        kap.insertAdjacentHTML("beforeend", (t.kalemler.length ? t.kalemler : [{}]).map(r => satirYaz("kararkalem", r)).join(""));
        sefYaz(t.sef);
      });
    } });
};
