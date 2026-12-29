"use strict";
// Giriş ekranı, kullanıcılar ve yetkiler. karar.js'ten sonra, app.js'ten önce yüklenir. Asıl denetim sunucudadır (kullanici.py); burada yalnız yetkisiz düğmeler gizlenir.

// ---------- yetki ----------
const GOR = 1, DUZENLE = 2, SIL = 3, DUZEY_ADI = ["Göremez", "Görür", "Ekler, düzenler", "Siler de"];
const TUR_BOLUM = { rehber: "rehber", atolye: "atolyeler", urun: "atolyeler", maliyet: "maliyetler", ihale: "ihaleler", notlar: "notlar", gorevli: "temin", temin: "temin", fiyatkarar: "fiyatkararlari" };   // kalanlar "genel"
const EK_BOLUM = { ...TUR_BOLUM, maliyetyeni: "maliyetler", teslim: "ihaleler", tamamla: "ihaleler", not: "notlar", notatasi: "notlar", satinalma: "temin", sorumlu: "temin", teminfiyat: "temin", kurul: "fiyatkararlari", firmayap: "genel" };
const yoneticiMi = () => !V.kullanici || V.kullanici.yonetici;
const duzey = bolum => yoneticiMi() ? SIL : V.kullanici.yetki[bolum] || 0;
const sayfaIzni = sayfa => { const m = BOLUM.find(b => b.h === sayfa || b.alt.includes(sayfa)); return m ? duzey(m.h) >= GOR : !["yedek", "kullanicilar"].includes(sayfa) || yoneticiMi(); };
const yetkisiz = () => ({ b: "Yetkiniz yok", a: "", h: `<section class="kart bos"><p>Bu bölümü görme yetkiniz yok. Yöneticinize başvurun.</p><a href="#/">Ana menüye dön</a></section>` });
const GENEL_DUGME = ["kalem", "firma", "sozlesme-yeni", "sozlesme", "yenile", "bakim-yeni", "bakim", "gider", "odeme-yeni", "odeme"].map(a => `button[data-${a}]`).join();
/** Yetkisi yetmeyen düğmeleri kaldırır; takvim ve çizelge gibi bilgi de gösterenler yerinde kalır ama basılmaz */
function yetkiUygula(kap = document) {
  if (yoneticiMi()) return;
  const kaldir = (sec, yeter) => $$(sec, kap).forEach(d => { if (yeter(d)) return; if (d.matches(".takvim button, .cizelge button, input")) { d.disabled = true; d.classList.add("salt"); } else d.remove(); });
  kaldir("[data-ek]", d => { const b = EK_BOLUM[d.dataset.ek.split("|")[0]]; return !b || duzey(b) >= DUZENLE; });
  kaldir("[data-sil]", d => duzey(TUR_BOLUM[d.dataset.sil.split("|")[0]] || "genel") >= SIL);
  kaldir("[data-toplu-sil]", () => duzey(TUR_BOLUM[secim.tur] || "genel") >= SIL);
  kaldir("[data-dosya-sil]", () => duzey("genel") >= SIL);
  kaldir(GENEL_DUGME, () => duzey("genel") >= DUZENLE);
  kaldir("[data-yap]", () => duzey("notlar") >= DUZENLE);
  kaldir("[data-evrak-tarih], #temin-al", () => duzey("temin") >= DUZENLE);
  kaldir('.sekmeler a[href$="/excel"]', d => duzey(d.getAttribute("href").split("/")[1]) >= DUZENLE);
  kaldir("#aktar-sec", d => duzey(d.dataset.sayfa) >= DUZENLE);
}
/** Sol alttaki düğmeler: yönetici, personel ya da henüz kullanıcı yokken */
function kimGoster() {
  const k = V.kullanici, y = yoneticiMi();
  for (const a of ["#yedek-indir", "#yedek-don", "#kullanicilar"]) $(a).hidden = !y;
  $("#sifrem").hidden = y; $("#cikis").hidden = !k;
  $("#cikis").textContent = k ? `Çıkış Yap (${k.ad})` : ""; $("#cikis").title = k ? `${k.ad}, ${y ? "yönetici" : "personel"}` : "";
}

// ---------- giriş ekranı ----------
const sifreKutu = (ad, etiket, o = {}) => kutu(ad, etiket, "", { tur: "password", zorunlu: 1, ...o });
function girisEkrani() {
  V = null;
  $$("dialog[open]").forEach(p => p.close());
  $("#menu").innerHTML = $("#sayfa").innerHTML = "";
  if ($("#giris")) return;
  document.body.classList.add("girissiz");
  document.body.insertAdjacentHTML("beforeend", `<section id="giris"><form class="kart" novalidate></form></section>`);
  const f = $("#giris form");
  let kurtarma = false;
  const ciz = () => {
    f.innerHTML = `<img src="/logo.png" alt="İşyurtları Kurumu logosu" width="84" height="84"><h1>İşyurdu Satın Alma</h1><p class="soluk kucuk">${kurtarma ? "Yönetici, hesap açılırken verilen kurtarma koduyla yeni şifre koyar. Personel şifresini yöneticiden yeniler." : "Devam etmek için giriş yapın"}</p><div class="hata" role="alert" hidden></div>
      ${kurtarma ? kutu("kod", "Kurtarma Kodu", "", { mono: 1, ek: 'placeholder="XXXX-XXXX-XXXX-XXXX"' }) + sifreKutu("sifre", "Yeni Yönetici Şifresi") + sifreKutu("tekrar", "Yeni Şifre, Tekrar") : kutu("kullanici", "Kullanıcı Adı") + sifreKutu("sifre", "Şifre", { zorunlu: 0 })}
      <button class="birincil">${kurtarma ? "Şifreyi Yenile" : "Giriş Yap"}</button><button type="button" class="duz kucuk" data-kurtarma>${kurtarma ? "Girişe dön" : "Şifremi unuttum"}</button>`;
    $("input", f).focus();
  };
  f.addEventListener("click", ev => { if (ev.target.closest("[data-kurtarma]")) { kurtarma = !kurtarma; ciz(); } });
  f.onsubmit = async ev => {
    ev.preventDefault();
    const d = $(".birincil", f), h = $(".hata", f);
    if (d.disabled) return;
    d.disabled = true; h.hidden = true;
    try {
      if (kurtarma) sifreAyni(f);
      const v = kurtarma ? await istek("/api/kurtar", oku(f, "kod", "sifre")) : await istek("/api/giris", oku(f, "kullanici", "sifre"));
      history.replaceState({ d: derinlik = 0 }, "", "#/");   // öncekinin açık bıraktığı sayfa gelmesin
      $("#giris").remove(); document.body.classList.remove("girissiz");
      await yenile();
      if (kurtarma) kodGoster(v.kod);
    } catch (x) { h.textContent = x.message; h.hidden = false; f.sifre?.select(); }
    finally { d.disabled = false; }
  };
  ciz();
}
function sifreAyni(f) {
  if (f.sifre.value.length < 6) { f.sifre.focus(); throw new Error("Şifre en az 6 karakter olmalıdır."); }
  if (f.sifre.value !== f.tekrar.value) { f.tekrar.focus(); throw new Error("İki şifre aynı değil."); }
}
function kodGoster(kod) {
  const p = $("#onay");
  p.innerHTML = `<form method="dialog"><div class="onay-ic"><i>${ik("bilgi")}</i><div><h2>Kurtarma kodunuz</h2><p>Yönetici şifresini unutursanız yalnız bu kodla yenileyebilirsiniz. <b>Şimdi kâğıda yazıp saklayın</b>, bir daha gösterilmez.</p><p class="kurtarma-kodu">${e(kod)}</p></div></div><footer><button class="birincil">Yazdım</button></footer></form>`;
  p.showModal();
}

// ---------- kullanıcılar sayfası ----------
const yetkiOzeti = k => k.yonetici ? "Her şey" : BOLUM.filter(m => k.yetki[m.h]).map(m => `<span class="yetki-cip d${k.yetki[m.h]}">${m.ad}: ${DUZEY_ADI[k.yetki[m.h]].toLocaleLowerCase("tr")}</span>`).join(" ");
EK_SAYFA.kullanicilar = () => V.kullanici ? { b: "Kullanıcılar", a: "Yönetici, personel ve yetkileri", h: `<div class="arac"><div class="dugmeler">${ekDugme("kullanici", 0, "Personel Ekle")}${ekDugme("sifrem", 0, "Şifremi Değiştir", "kisi", "")}${ekDugme("yenikod", 0, "Yeni Kurtarma Kodu", "yenile", "")}</div>${ekDugme("giriskaldir", 0, "Girişi Kaldır", "carpi", "duz")}</div>
  <section class="kart tablo"><div class="kaydir"><table><thead><tr><th>Ad Soyad</th><th>Kullanıcı Adı</th><th>Erişebildiği Bölümler</th><th class="sag">İşlem</th></tr></thead><tbody>${V.kullanicilar.map(k => `<tr><td><b>${e(k.ad)}</b><small>${k.yonetici ? "Yönetici" : "Personel"}</small></td><td>${e(k.kullanici)}</td><td>${yetkiOzeti(k)}</td><td class="sag">${simgeDugme(`data-ek="kullanici|${k.id}"`, "kalem", "Düzenle")}${k.yonetici ? "" : simgeDugme(`data-ek="kullanicisil|${k.id}"`, "cop", "Sil", "k")}</td></tr>`).join("")}</tbody></table></div></section>
  <p class="soluk kucuk">Kullanıcılar yalnız bu bilgisayardaki programda geçerlidir. Yedek alma, yedekten dönme, güncelleme ve bu sayfa yalnız yöneticide görünür.</p>` }
  : { b: "Kullanıcılar", a: "Program şu an şifresiz açılıyor", h: `<section class="kart"><h2>Yönetici ve personel girişi</h2><p style="margin-bottom:14px;max-width:75ch">Önce yönetici hesabını oluşturun. Ondan sonra program açılırken kullanıcı adı ve şifre sorar. Yönetici istediği zaman personel ekler ve her birinin hangi bölümleri görebileceğini, düzenleyebileceğini ya da silebileceğini seçer. Kayıtlarınız değişmez.</p>${ekDugme("yoneticikur", 0, "Yönetici Hesabı Oluştur", "kisi")}</section>` };

EK_FORM.yoneticikur = () => formAc("Yönetici Hesabı Oluştur", kutu("ad", "Ad Soyad", "", { zorunlu: 1 }) + kutu("kullanici", "Kullanıcı Adı", "", { zorunlu: 1, ek: 'maxlength="40"' }) + sifreKutu("sifre", "Şifre", { not: "En az 6 karakter" }) + sifreKutu("tekrar", "Şifre, Tekrar"),
  async x => { sifreAyni(x); const v = await istek("/api/yoneticikur", oku(x, "ad", "kullanici", "sifre")); setTimeout(kodGoster, 0, v.kod); }, { tamam: "Yönetici hesabı oluşturuldu." });
EK_FORM.kullanici = id => {
  const k = V.kullanicilar.find(x => x.id === +id) || { yetki: {} };
  const tablo = `<div class="bolum"><span class="etiket">Neleri yapabilsin?</span><div class="kaydir"><table class="yetki"><thead><tr><th>Bölüm</th>${DUZEY_ADI.map((m, n) => `<th><button type="button" class="ufak" data-yetki-hepsi="${n}" title="Bütün bölümler için seç">${m}</button></th>`).join("")}</tr></thead><tbody>${BOLUM.map(m => `<tr><td><b>${m.ad}</b></td>${DUZEY_ADI.map((ad, n) => `<td><input type="radio" name="y_${m.h}" value="${n}" aria-label="${m.ad}: ${ad}" ${(k.yetki[m.h] || 0) === n ? "checked" : ""}></td>`).join("")}</tr>`).join("")}</tbody></table></div><p class="bilgi-kutu">Sütun başlığına basınca o seçenek bütün bölümlere uygulanır. Sözleşmeler; firmaları, bakımları ve ödemeleri de kapsar.</p></div>`;
  formAc(+id ? k.yonetici ? "Yönetici Bilgilerini Düzenle" : "Personeli Düzenle" : "Personel Ekle", kutu("ad", "Ad Soyad", k.ad, { zorunlu: 1 }) + kutu("kullanici", "Kullanıcı Adı", k.kullanici, { zorunlu: 1, ek: 'maxlength="40"' }) +
    (k.yonetici ? "" : sifreKutu("sifre", +id ? "Yeni Şifre" : "Şifre", { zorunlu: !+id, not: +id ? "Boş bırakırsanız şifresi değişmez" : "En az 6 karakter" }) + sifreKutu("tekrar", "Şifre, Tekrar", { zorunlu: !+id }) + tablo),
    async (x, kid) => {
      if (!k.yonetici && (!+id || x.sifre.value || x.tekrar.value)) sifreAyni(x);
      return (await istek("/api/kullanici", { id: kid || +id || null, ...oku(x, "ad", "kullanici"), ...(k.yonetici ? {} : { sifre: x.sifre.value, yetki: Object.fromEntries(BOLUM.map(m => [m.h, +x["y_" + m.h].value])) }) })).id;
    }, { kur: x => x.addEventListener("click", ev => { const d = ev.target.closest("[data-yetki-hepsi]"); if (d) BOLUM.forEach(m => x["y_" + m.h].value = d.dataset.yetkiHepsi); }) });
};
EK_FORM.kullanicisil = async id => {
  const k = V.kullanicilar.find(x => x.id === +id);
  if (!await onayla("Personel silinsin mi?", `<p>${e(k.ad)} artık giriş yapamaz. Girdiği kayıtlar durur.</p>`, "Personeli sil")) return;
  await istek("/api/kullanicisil", { id: k.id }); await yenile(); bildir("Personel silindi.");
};
EK_FORM.sifrem = () => formAc("Şifremi Değiştir", sifreKutu("eski", "Şimdiki Şifre", { genis: 1 }) + sifreKutu("sifre", "Yeni Şifre", { not: "En az 6 karakter" }) + sifreKutu("tekrar", "Yeni Şifre, Tekrar"),
  async x => { sifreAyni(x); await istek("/api/sifrem", oku(x, "eski", "sifre")); }, { tamam: "Şifreniz değişti." });
EK_FORM.yenikod = async () => {
  if (await onayla("Yeni kurtarma kodu verilsin mi?", "<p>Eski kod geçersiz olur.</p>", "Yeni kod ver", "birincil", "yenile")) kodGoster((await istek("/api/kurtarmakodu", {})).kod);
};
EK_FORM.giriskaldir = () => formAc("Girişi Kaldır", `<p class="bilgi-kutu">Bütün kullanıcılar silinir, program eskisi gibi şifresiz açılır ve herkes her şeyi görür. Öbür kayıtlarınız değişmez.</p>` + sifreKutu("sifre", "Yönetici Şifresi", { genis: 1 }),
  async x => { await istek("/api/giriskaldir", oku(x, "sifre")); }, { tamam: "Giriş kaldırıldı." });
