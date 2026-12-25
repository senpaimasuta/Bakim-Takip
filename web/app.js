"use strict";
const $ = (s, k = document) => k.querySelector(s);
const $$ = (s, k = document) => [...k.querySelectorAll(s)];
let ISLER = {};                     // bakım kalemleri: anahtar -> ad (kullanıcı ekler, ekrana e() ile yazılır)
const AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const DURUM = { yapildi: "Yapıldı", gecikti: "Gecikti", bu_ay: "Bu ay bekliyor", gelecek: "Bekliyor" };
const TUR_ADI = { kalem: "bakım kalemi", firma: "firma", sozlesme: "sözleşme", bakim: "bakım kaydı", odeme: "ödeme", rehber: "rehber kaydı", atolye: "atölye", urun: "ürün", maliyet: "maliyet", ihale: "ihale", notlar: "not", gorevli: "personel", temin: "doğrudan temin dosyası", fiyatkarar: "fiyat kararı" };

let V = null;                       // sunucudaki bütün kayıtlar
let secim = { tur: "", idler: new Set() };
// Simgeler: Lucide (ISC lisansı), https://lucide.dev
const SIMGE = {
  evrak: "<rect width='8' height='4' x='8' y='2' rx='1' ry='1'/><path d='M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2'/><path d='M12 11h4'/><path d='M12 16h4'/><path d='M8 11h.01'/><path d='M8 16h.01'/>",
  kisi: "<path d='M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2'/><circle cx='12' cy='7' r='4'/>",
  ev: "<path d='M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8'/><path d='M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'/>",
  sol: "<path d='m12 19-7-7 7-7'/><path d='M19 12H5'/>",
  kasa: "<path d='M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z'/><path d='M12 22V12'/><path d='m3.3 7 8.7 5 8.7-5'/>",
  telefon: "<path d='M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z'/>",
  anahtar: "<path d='M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z'/>",
  pano: "<rect width='7' height='9' x='3' y='3' rx='1'/><rect width='7' height='5' x='14' y='3' rx='1'/><rect width='7' height='9' x='14' y='12' rx='1'/><rect width='7' height='5' x='3' y='16' rx='1'/>",
  jenerator: "<path d='M15.914 4a1.5 1.5 0 0 0-2.474-1.561l-9 9A1.5 1.5 0 0 0 5.5 14h4.002a.5.5 0 0 1 .471.666L8.086 20a1.5 1.5 0 0 0 2.475 1.56l9-9A1.5 1.5 0 0 0 18.5 10h-3.997a.5.5 0 0 1-.472-.667z'/>",
  kompanzasyon: "<path d='M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2'/>",
  asansor: "<path d='m21 16-4 4-4-4'/><path d='M17 20V4'/><path d='m3 8 4-4 4 4'/><path d='M7 4v16'/>",
  bina: "<path d='M10 12h4'/><path d='M10 8h4'/><path d='M14 21v-3a2 2 0 0 0-4 0v3'/><path d='M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2'/><path d='M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16'/>",
  sozlesme: "<path d='M14.364 13.634a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506l4.013-4.009a1 1 0 0 0-3.004-3.004z'/><path d='M14.487 7.858A1 1 0 0 1 14 7V2'/><path d='M20 19.645V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l2.516 2.516'/><path d='M8 18h1'/>",
  takvim: "<path d='M8 2v3'/><path d='M16 2v3'/><rect x='3' y='3' width='18' height='18' rx='2'/><path d='M3 9h18'/><path d='m9 15 2 2 4-4'/>",
  saat: "<path d='M16 2v3'/><path d='M17 15.5v1.7l1 .625'/><path d='M21 8.936V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.935'/><path d='M3 9h9.873'/><path d='M8 2v3'/><circle cx='17' cy='17' r='5'/>",
  cuzdan: "<path d='M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1'/><path d='M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4'/>",
  indir: "<path d='M12 15V3'/><path d='M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4'/><path d='m7 10 5 5 5-5'/>",
  geri: "<path d='M12 13v8'/><path d='M20 8v11a2 2 0 0 1-2 2h-2'/><path d='M4 8v11a2 2 0 0 0 2 2h2'/><path d='m9 16 3-3 3 3'/><rect x='2' y='3' width='20' height='5' rx='1'/>",
  zil: "<path d='M10.268 21a2 2 0 0 0 3.464 0'/><path d='M22 8c0-2.3-.8-4.3-2-6'/><path d='M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326'/><path d='M4 2C2.8 3.7 2 5.7 2 8'/>",
  ucgen: "<path d='m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3'/><path d='M12 9v4'/><path d='M12 17h.01'/>",
  sekizgen: "<path d='M12 16h.01'/><path d='M12 8v4'/><path d='M15.312 2a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586l-4.688-4.688A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2z'/>",
  para: "<rect width='20' height='12' x='2' y='6' rx='2'/><circle cx='12' cy='12' r='2'/><path d='M6 12h.01M18 12h.01'/>",
  ok: "<path d='m9 18 6-6-6-6'/>",
  arti: "<path d='M5 12h14'/><path d='M12 5v14'/>",
  cop: "<path d='M10 11v6'/><path d='M14 11v6'/><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/><path d='M3 6h18'/><path d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/>",
  excel: "<path d='M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z'/><path d='M14 2v5a1 1 0 0 0 1 1h5'/><path d='M8 13h2'/><path d='M14 13h2'/><path d='M8 17h2'/><path d='M14 17h2'/>",
  dosya: "<path d='M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z'/><path d='M14 2v5a1 1 0 0 0 1 1h5'/><path d='M10 9H8'/><path d='M16 13H8'/><path d='M16 17H8'/>",
  kalem: "<path d='M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z'/><path d='m15 5 4 4'/>",
  carpi: "<path d='M18 6 6 18'/><path d='m6 6 12 12'/>",
  arsiv: "<rect width='20' height='5' x='2' y='3' rx='1'/><path d='M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8'/><path d='M10 12h4'/>",
  yazici: "<path d='M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2'/><path d='M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6'/><rect x='6' y='14' width='12' height='8' rx='1'/>",
  yenile: "<path d='M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8'/><path d='M21 3v5h-5'/><path d='M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16'/><path d='M8 16H3v5'/>",
  gunes: "<circle cx='12' cy='12' r='4'/><path d='M12 2v2'/><path d='M12 20v2'/><path d='m4.93 4.93 1.41 1.41'/><path d='m17.66 17.66 1.41 1.41'/><path d='M2 12h2'/><path d='M20 12h2'/><path d='m6.34 17.66-1.41 1.41'/><path d='m19.07 4.93-1.41 1.41'/>",
  not: "<path d='M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8Z'/><path d='M15 3v4a2 2 0 0 0 2 2h4'/>",
  tamam: "<circle cx='12' cy='12' r='10'/><path d='m9 12 2 2 4-4'/>",
  bilgi: "<circle cx='12' cy='12' r='10'/><path d='M12 16v-4'/><path d='M12 8h.01'/>",
  ay: "<path d='M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401'/>",
};

// ---------- biçimler ----------
const e = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const tarih = t => t ? t.split("-").reverse().join(".") : "";
const ayAdi = a => `${AYLAR[+a.slice(5) - 1]} ${a.slice(0, 4)}`;
const donem = s => `${ayAdi(s.baslangic)} – ${ayAdi(s.bitis)}`;
const para = k => (k / 100).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const tl = k => para(k) + "\u00a0₺";
const ayEkle = (a, n) => { const t = +a.slice(0, 4) * 12 + +a.slice(5) - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, "0")}`; };
const firma = id => V.firma.find(f => f.id === id);
const sozlesme = id => V.sozlesme.find(s => s.id === id);
const bakim = id => V.bakim.find(b => b.id === id);
const arsivde = s => s.bitis < V.bugun.slice(0, 7);   // dönemi biten sözleşme kendiliğinden arşive geçer
const dosyalari = (tur, id) => V.dosya.filter(d => d[tur + "_id"] === id);

/** "50.000", "50.000,75", "50000.5" -> kuruş; anlaşılmazsa null */
function kurusOku(s) {
  s = s.replace(/\s|TL|₺/gi, "");
  if (!s) return 0;
  if (/^\d+\.\d{1,2}$/.test(s)) s = s.replace(".", ",");
  if (!/^(\d+|\d{1,3}(\.\d{3})+)(,\d{1,2})?$/.test(s)) return null;
  const [lira, kurus = ""] = s.replace(/\./g, "").split(",");
  return +lira * 100 + +kurus.padEnd(2, "0");
}
function tcknTutarli(n) {
  if (!/^[1-9]\d{10}$/.test(n)) return false;
  const d = [...n].map(Number), tek = d[0] + d[2] + d[4] + d[6] + d[8], cift = d[1] + d[3] + d[5] + d[7];
  return ((tek * 7 - cift) % 10 + 10) % 10 === d[9] && (tek + cift + d[9]) % 10 === d[10];
}

// ---------- sunucu ----------
async function istek(yol, govde) {
  let y;
  try { y = await fetch(yol, govde === undefined ? {} : { method: "POST", body: govde instanceof Blob ? govde : JSON.stringify(govde) }); }
  catch { throw new Error("Programla bağlantı kesildi. Pencereyi kapatıp programı yeniden açın."); }
  const v = await y.json();
  if (y.status === 401) girisEkrani();
  if (!y.ok) throw new Error(v.hata || "İşlem yapılamadı.");
  return v;
}
async function yenile(ek = "") { V = await istek("/api/durum" + ek); try { sessionStorage.acik = 1; } catch {} ISLER = Object.fromEntries(V.kalem.map(k => [k.anahtar, k.ad])); ciz(); }
function bildir(m, hatali = false) {
  const b = $("#bildirim"); b.textContent = m; b.classList.toggle("hatali", hatali); b.classList.add("acik");
  clearTimeout(bildir.t); bildir.t = setTimeout(() => b.classList.remove("acik"), 3500);
}

// ---------- uyarılar ----------
const guncel = s => s.bitis >= ayEkle(V.bugun.slice(0, 7), -3);   // eski sözleşmenin eksikleri bitişten 3 ay sonra uyarıdan düşer
function uyarilar() {
  const u = [], bu = V.bugun.slice(0, 7);
  for (const s of V.sozlesme) {
    const kim = `<a href="#/sozlesme/${s.id}">${e(ISLER[s.is_turu])}, ${e(firma(s.firma_id).ad)}</a>`, gir = a => `<button class="ufak" data-bakim="${s.id}|${a.ay}">Bakımı gir</button>`;
    if (guncel(s)) for (const a of s.aylar) {
      if (a.durum === "gecikti") u.push({ is: s.is_turu, sira: 0, ay: a.ay, tur: "gecikti", ad: "! Gecikti", m: `${kim}: ${ayAdi(a.ay)} bakımı yapılmadı.`, d: gir(a) });
      if (a.durum === "bu_ay") u.push({ is: s.is_turu, sira: 1, ay: a.ay, tur: "bu_ay", ad: "Bu ay", m: `${kim}: ${ayAdi(a.ay)} bakımı henüz girilmedi.`, d: gir(a) });
    }
    const sonraki = V.sozlesme.some(x => x.is_turu === s.is_turu && x.baslangic > s.baslangic && x.bitis > s.bitis);
    if (!sonraki && s.bitis <= ayEkle(bu, 1)) {
      const bitti = s.bitis < bu;
      u.push({ is: s.is_turu, sira: 2, ay: s.bitis, tur: bitti ? "gecikti" : "bu_ay", ad: bitti ? "Süresi doldu" : "Bitiyor", m: `${kim}: sözleşme ${ayAdi(s.bitis)} sonunda ${bitti ? "bitti" : "bitiyor"}, yenisi girilmedi.`, d: `<button class="ufak" data-yenile="${s.id}">Yenile</button>` });
    }
  }
  return u.sort((a, b) => a.sira - b.sira || a.ay.localeCompare(b.ay));
}

// ---------- ortak parçalar ----------
let yil = "";                       // üst çubuktaki yıl seçimi, boşsa tüm yıllar
const yilda = s => !yil || (s.baslangic.slice(0, 4) <= yil && s.bitis.slice(0, 4) >= yil);
const ik = (ad, sinif = "") => `<svg class="ik ${sinif}" viewBox="0 0 24 24" aria-hidden="true">${SIMGE[ad]}</svg>`;
const isSinif = is => SIMGE[is] ? is : `ek r${V.kalem.find(k => k.anahtar === is).id % 5}`;   // sonradan eklenen kalemlerin rengi sırayla verilir
const isRozet = is => `<span class="is-rozet ${isSinif(is)}">${e(ISLER[is])}</span>`;
const aktifKalemler = () => Object.keys(ISLER).filter(k => V.sozlesme.some(s => s.is_turu === k && !arsivde(s)));   // süren ya da başlayacak sözleşmesi olanlar
const durumRozet = d => `<span class="durum ${d}">${{ yapildi: "✓ ", gecikti: "! " }[d] || ""}${DURUM[d]}</span>`;
const simgeDugme = (veri, ad, baslik, renk = "") => `<button class="simge ${renk}" ${veri} title="${baslik}" aria-label="${baslik}">${ik(ad)}</button>`;
const cizelge = s => `<div class="cizelge">${s.aylar.map(a =>
  `<button type="button" class="${a.durum}" data-bakim="${s.id}|${a.ay}" aria-label="${ayAdi(a.ay)}: ${DURUM[a.durum]}" title="${ayAdi(a.ay)}: ${DURUM[a.durum]}">${AYLAR[+a.ay.slice(5) - 1].slice(0, 3)}<b>${{ yapildi: "✓", gecikti: "!", bu_ay: "…", gelecek: "–" }[a.durum]}</b></button>`).join("")}</div>`;
const dosyaBag = d => `<a class="dosya-cip" href="/dosya/${d.id}" target="_blank" title="${e(d.ad)}">${ik("dosya")}<span>${e(d.ad)}</span></a>`;
const dosyaHucre = l => l.length ? l.map(dosyaBag).join("<br>") : `<span class="soluk">Yok</span>`;
const kimlik = f => `${f.kimlik_turu === "VKN" ? "Vergi No" : "TCKN"} ${e(f.kimlik_no)}`;
const yapilan = s => s.aylar.filter(a => a.durum === "yapildi").length;
const kalanBorc = s => s.bedel ? tl(Math.max(s.bedel - s.odenen, 0)) : "Bedel girilmedi";

/** Sayfanın üstündeki düğmeler: solda ekleme ve toplu silme, sağda Excel */
const silDugme = `<button class="tehlike dolu" data-toplu-sil hidden>${ik("cop")}<span class="secim-yazi"></span></button>`;
const arac = (sol, is = "", f = "") => `<div class="arac"><div class="dugmeler">${sol}${silDugme}</div><a class="dugme excel" href="/api/excel?${new URLSearchParams({ yil, is, firma: f })}" download>${ik("excel")}Excel'e Aktar</a></div>`;

/** Başında seçim kutusu olan liste. satirlar: {id (boşsa seçilemez), h: hücreler, s: satır sınıfı} */
function liste(tur, basliklar, satirlar, bos) {
  if (secim.tur !== tur) secim = { tur, idler: new Set() };
  const idler = satirlar.filter(s => s.id).map(s => s.id);
  secim.idler = new Set([...secim.idler].filter(i => idler.includes(i)));
  return `<div class="kaydir"><table><thead><tr><th class="kutu"><input type="checkbox" data-hepsi aria-label="Tümünü seç" ${idler.length ? "" : "disabled"}></th>${basliklar.map(b => `<th${b[0] === ">" ? ' class="sag"' : ""}>${b.replace(/^>/, "")}</th>`).join("")}</tr></thead>
  <tbody>${satirlar.map(s => `<tr class="${s.s || ""}"><td class="kutu">${s.id ? `<input type="checkbox" data-sec="${s.id}" aria-label="Seç">` : ""}</td>${s.h}</tr>`).join("") || `<tr><td class="bos" colspan="${basliklar.length + 1}">${bos}</td></tr>`}</tbody></table></div>`;
}
function secimGoster() {
  yetkiUygula();
  const kutular = $$("[data-sec]"), n = secim.idler.size, h = $("[data-hepsi]");
  for (const k of kutular) { k.checked = secim.idler.has(+k.dataset.sec); k.closest("tr").classList.toggle("secili", k.checked); }
  if (h) { h.checked = n > 0 && n === kutular.length; h.indeterminate = n > 0 && n < kutular.length; }
  const d = $("[data-toplu-sil]"), say = $("[data-secim-say]");
  if (say) say.textContent = n ? ` (${n})` : "";
  if (d) { d.hidden = !h || !n; $(".secim-yazi", d).textContent = `Seçilenleri Toplu Sil (${n})`; }
}

const giderSatir = (ad, y, t) => `<div class="kucuk">${ad}: ${y ? `<b class="yesil-yazi">${tl(t)}</b>` : `<span class="soluk">Yatırılmadı</span>`}</div>`;
const sozlesmeListesi = (l, bos) => `<section class="kart tablo">${liste("sozlesme", ["Sözleşme No", "İş Türü / Firma", "Dönem", "Tutar / Ödenen / Kalan", "Karar Pulu / Harç", "Dosya", ">İşlem"], l.map(s => {
  const g = s.aylar.filter(a => a.durum === "gecikti").length;
  return { id: s.id, h: `<td><a class="no" href="#/sozlesme/${s.id}">${e(s.no)}</a></td><td>${isRozet(s.is_turu)}<br><b>${e(firma(s.firma_id).ad)}</b></td>
  <td class="dar-hucre">${ayAdi(s.baslangic)} → ${ayAdi(s.bitis)}<small>Tarih: ${tarih(s.tarih)}</small><small>Bakım: ${yapilan(s)} / ${s.aylar.length}${g ? ` <span class="kirmizi">! ${g} gecikti</span>` : ""}</small></td>
  <td class="para-h"><b>${s.bedel ? tl(s.bedel) : "Bedel girilmedi"}</b><small class="yesil-yazi">Ödenen: ${tl(s.odenen)}</small>${s.bedel ? `<small class="sari-yazi">Kalan: ${kalanBorc(s)}</small>` : ""}</td><td class="dar-hucre">${giderSatir("Pul", s.pul_yatti, s.pul_tutar)}${giderSatir("Harç", s.harc_yatti, s.harc_tutar)}</td><td>${dosyaHucre(dosyalari("sozlesme", s.id))}</td>
  <td class="sag">${simgeDugme(`data-odeme-yeni="${s.id}"`, "cuzdan", "Ödeme ekle", "y")}${simgeDugme(`data-yenile="${s.id}"`, "yenile", "Yeni dönem için yenile")}${simgeDugme(`data-sozlesme="${s.id}"`, "kalem", "Düzenle")}${simgeDugme(`data-sil="sozlesme|${s.id}"`, "cop", "Sil", "k")}</td>` };
}), bos)}</section>`;

/** Karar pulu ve harç: yalnız sözleşme sayfasında */
function giderBolum(s) {
  const gider = (ad, y, t, g) => `<div><span>${ad}</span><b>${y ? tl(t) : "Yatırılmadı"}</b>${y && g ? `<span>${tarih(g)}</span>` : ""}</div>`;
  return `<div class="ust"><h2>Karar pulu ve harç</h2><button class="ufak" data-gider="${s.id}">Düzenle</button></div>
  <div class="rakamlar">${gider("Sözleşme karar pulu", s.pul_yatti, s.pul_tutar, s.pul_tarih)}${gider("Sözleşme harcı", s.harc_yatti, s.harc_tutar, s.harc_tarih)}</div>`;
}
/** Ödeme durumu: firma ekranında ve sözleşme sayfasında aynı */
function odemeBolum(s) {
  const kalan = s.bedel - s.odenen;
  return `<div class="ust"><h2>Ödeme durumu</h2><div class="dugmeler"><a class="dugme ufak" href="#/odemeler" data-odeme-git="${s.firma_id}">Ödemeleri aç (${s.odeme_sayisi})</a><button class="ufak" data-odeme-yeni="${s.id}">Ödeme ekle</button></div></div>
  <div class="rakamlar"><div><span>Sözleşme bedeli</span><b>${tl(s.bedel)}</b></div><div><span>Ödenen</span><b>${tl(s.odenen)}</b></div><div><span>${kalan < 0 ? "Fazla ödenen" : "Kalan"}</span><b>${tl(Math.abs(kalan))}</b></div><div><span>Ödeme sayısı</span><b>${s.odeme_sayisi}</b></div></div>`;
}

// ---------- grafikler ----------
const gosterge = l => `<div class="gosterge">${l.map(([ad, renk]) => `<span style="--r:${renk}">${ad}</span>`).join("")}</div>`;
function halkaGrafik(l) {
  const top = l.reduce((n, x) => n + x[1], 0);
  if (!top) return `<div class="grafik"><p class="soluk" style="margin:auto">Bu seçimde bakım ayı yok.</p></div>`;
  let once = 0;
  const dilim = l.map(([ad, n, renk]) => { const p = n / top * 100, d = `<circle cx="100" cy="100" r="74" fill="none" stroke="${renk}" stroke-width="50" pathLength="100" stroke-dasharray="${p} ${100 - p}" stroke-dashoffset="${-once}"><title>${ad}: ${n}</title></circle>`; once += p; return n ? d : ""; }).join("");
  return `<div class="grafik"><svg viewBox="0 0 200 200" role="img" aria-label="${l.map(x => `${x[0]}: ${x[1]}`).join(", ")}"><g transform="rotate(-90 100 100)">${dilim}</g></svg>${gosterge(l.map(([ad, n, renk]) => [`${ad} (${n})`, renk]))}</div>`;
}
/** gruplar: [ad, sözleşme tutarı, ödenen] (kuruş) */
function sutunGrafik(gruplar) {
  const enCok = Math.max(0, ...gruplar.flatMap(g => [g[1], g[2]])) / 100, renkler = ["var(--g-bekliyor)", "var(--g-yapildi)"], adlar = ["Sözleşme Tutarı", "Ödenen Tutar"];
  if (!enCok) return `<div class="grafik"><p class="soluk" style="margin:auto">Bu seçimde tutar girilmiş sözleşme yok.</p></div>`;
  const ham = enCok / 5, us = 10 ** Math.floor(Math.log10(ham)), adim = [1, 2, 2.5, 5, 10].find(k => k * us >= ham) * us, tavan = Math.ceil(enCok / adim) * adim;
  const W = 480, x0 = 74, alt = 196, ust = 18, y = v => alt - v / tavan * (alt - ust), en = (W - x0) / gruplar.length, g = Math.min(46, en / 2 - 6), sayi = v => v.toLocaleString("tr-TR", { maximumFractionDigits: 0 });
  const cizgiler = [...Array(Math.round(tavan / adim) + 1)].map((_, i) => `<line x1="${x0}" x2="${W}" y1="${y(i * adim)}" y2="${y(i * adim)}"/><text x="${x0 - 8}" y="${y(i * adim) + 4}" text-anchor="end">${sayi(i * adim)}</text>`).join("");
  const sutunlar = gruplar.map(([ad, ...t], i) => { const m = x0 + en * (i + .5); return t.map((k, j) => { const v = k / 100, sx = m - g - 2 + j * (g + 4); return v ? `<rect x="${sx}" y="${y(v)}" width="${g}" height="${alt - y(v)}" rx="5" fill="${renkler[j]}"><title>${e(ad)}, ${adlar[j]}: ${tl(k)}</title></rect>${gruplar.length < 5 ? `<text class="deger" x="${sx + g / 2}" y="${y(v) - 5}" text-anchor="middle">${sayi(v)}</text>` : ""}` : ""; }).join("") + `<text x="${m}" y="${alt + 18}" text-anchor="middle">${e(ad.length > en / 6 ? ad.slice(0, Math.max(en / 6 - 1, 2)) + "…" : ad)}<title>${e(ad)}</title></text>`; }).join("");
  return `<div class="grafik"><svg viewBox="0 0 ${W} 218" role="img" aria-label="${gruplar.map(g => `${e(g[0])}: sözleşme ${tl(g[1])}, ödenen ${tl(g[2])}`).join("; ")}">${cizgiler}${sutunlar}</svg>${gosterge(adlar.map((a, i) => [a, renkler[i]]))}</div>`;
}

// ---------- sayfalar: her biri { b: başlık, a: alt başlık, h: içerik, yil: yıl süzgeci görünsün mü } döndürür ----------
/** Yıl seçiliyse o yılın, seçili değilse güncel sözleşmelerin bakım ayları */
const bakimAylari = is => V.sozlesme.filter(s => (!is || s.is_turu === is) && (yil ? yilda(s) : guncel(s))).flatMap(s => s.aylar.filter(a => a.ay.startsWith(yil)).map(a => ({ ...a, s }))).sort((a, b) => a.ay.localeCompare(b.ay) || a.s.id - b.s.id);
const adet = (l, ...d) => l.filter(a => d.includes(a.durum)).length;

let tumUyarilar = false;
function genelBakis() {
  const u = uyarilar(), bu = V.bugun.slice(0, 7), az = 5, l = V.sozlesme.filter(yilda), ay = bakimAylari();
  const aktif = l.filter(s => s.baslangic <= bu && s.bitis >= bu), gelecek = l.filter(s => s.baslangic > bu), biten = l.filter(arsivde).sort((a, b) => b.bitis.localeCompare(a.bitis));
  const kalanAy = s => { const n = s.aylar.filter(a => a.ay >= bu).length; return n === 1 ? "Bu ay bitiyor" : `${n} ay`; };
  const top = (x, f) => x.reduce((n, s) => n + f(s), 0), geciken = adet(ay, "gecikti");
  const ozet = (ad, simge, renk, deger, alt, sinif = "", kart = "") => `<div class="kart ozet ${kart}"><div>${ad}<i class="${renk}">${ik(simge)}</i></div><b class="${sinif}">${deger}</b><small>${alt}</small></div>`;
  const aktifKart = s => `<div class="sozlesme"><div class="ust"><div><h3><a href="#/sozlesme/${s.id}">${e(firma(s.firma_id).ad)}</a> ${isRozet(s.is_turu)}</h3><p>${e(s.no)}, ${donem(s)}</p></div>
    <div class="rakamlar"><div><span>Kalan süre</span><b>${kalanAy(s)}</b></div><div><span>Yapılan bakım</span><b>${yapilan(s)} / ${s.aylar.length}</b></div><div><span>Ödenen</span><b>${tl(s.odenen)}</b></div><div><span>Kalan borç</span><b>${kalanBorc(s)}</b></div></div></div>${cizelge(s)}</div>`;
  const tablo = (ad, x, ek = "") => `<section class="kart tablo"><div class="ust tablo-bas"><h2 class="tablo-bas" style="padding:0">${ad}</h2>${ek}</div><div class="kaydir"><table><thead><tr><th>Sözleşme No</th><th>İş Türü / Firma</th><th>Dönem</th><th>Yapılan bakım</th><th class="sag">Tutar</th><th class="sag">Kalan borç</th></tr></thead><tbody>${x.map(s => `<tr><td><a class="no" href="#/sozlesme/${s.id}">${e(s.no)}</a></td><td>${isRozet(s.is_turu)} <b>${e(firma(s.firma_id).ad)}</b></td><td>${ayAdi(s.baslangic)} → ${ayAdi(s.bitis)}</td><td>${yapilan(s)} / ${s.aylar.length}</td><td class="sag para-h">${tl(s.bedel)}</td><td class="sag para-h">${kalanBorc(s)}</td></tr>`).join("")}</tbody></table></div></section>`;
  return { b: "Genel Bakış & Raporlar", a: "Aktif sözleşmeler, bakım durumu ve ödeme özetleri", yil: true, h: `
  <div class="dortlu">${ozet("Aktif Sözleşme", "sozlesme", "", aktif.length, `Başlayacak: ${gelecek.length} | Biten: ${biten.length} | Firma: ${V.firma.length}`)}
    ${ozet("Bu Ay Beklenen Bakım", "saat", "s", adet(ay, "bu_ay"), `Dönem: ${ayAdi(bu)}`)}
    ${ozet("Geciken Bakım Uyarısı", "sekizgen", "k", geciken, `Tamamlanan: ${adet(ay, "yapildi")} bakım`, geciken ? "kirmizi" : "yesil-yazi", geciken ? "uyarili" : "")}
    ${ozet("Toplam Sözleşme Tutarı", "para", "y", tl(top(l, s => s.bedel)), `<span class="yesil-yazi">Ödenen: ${tl(top(l, s => s.odenen))} | Kalan: ${tl(top(l, s => Math.max(s.bedel - s.odenen, 0)))}</span>`, "para")}</div>
  <div class="ikili"><section class="kart"><h2>Bakım Durum Dağılımı</h2>${halkaGrafik([["Yapıldı", adet(ay, "yapildi"), "var(--g-yapildi)"], ["Bekliyor", adet(ay, "bu_ay", "gelecek"), "var(--g-bekliyor)"], ["Gecikti", geciken, "var(--g-gecikti)"]])}</section>
    <section class="kart"><h2>İş Türüne Göre Sözleşme / Ödeme (TL)</h2>${sutunGrafik(Object.entries(ISLER).filter(([k]) => l.some(s => s.is_turu === k)).map(([k, ad]) => { const x = l.filter(s => s.is_turu === k); return [ad, top(x, s => s.bedel), top(x, s => s.odenen)]; }))}</section></div>
  <div class="uclu">${(yil ? Object.keys(ISLER).filter(k => l.some(s => s.is_turu === k)) : aktifKalemler()).map(k => { const x = ay.filter(a => a.s.is_turu === k), g = adet(x, "gecikti"); return `<a class="kart is-kart" href="#/is/${k}"><div>${isRozet(k)}${ik("ok")}</div><b>${x.length} Aylık Kayıt</b><p><span class="yesil-yazi">✓ ${adet(x, "yapildi")} Yapıldı</span>${g ? `<strong class="kirmizi">! ${g} Gecikti</strong>` : "<span>0 Geciken</span>"}</p></a>`; }).join("")}</div>
  ${u.length ? `<section class="kart"><h2>Uyarılar (${u.length})</h2><ul class="uyarilar">${(tumUyarilar ? u : u.slice(0, az)).map(x => `<li><span class="durum ${x.tur}">${x.ad}</span><span>${x.m}</span>${x.d}</li>`).join("")}</ul>${u.length > az ? `<button class="ufak" style="margin-top:10px" data-tum-uyarilar>${tumUyarilar ? "Daha az göster" : `Tümünü göster (${u.length})`}</button>` : ""}</section>` : ""}
  <section class="kart"><h2>Aktif Sözleşmeler</h2>${aktif.length ? aktif.map(aktifKart).join("") : `<p class="soluk">Şu an dönemi süren sözleşme yok.</p>`}</section>
  ${gelecek.length ? tablo("Başlayacak Sözleşmeler", gelecek) : ""}
  ${biten.length ? tablo("Biten Sözleşmeler", biten.slice(0, az), `<a class="kucuk" href="#/arsiv" data-arsiv-is="">${biten.length > az ? `Tümü arşivde (${biten.length})` : "Arşivi aç"}</a>`) : ""}` };
}

function bakimlar(is) {
  const l = bakimAylari(is), eski = !yil && V.sozlesme.some(s => (!is || s.is_turu === is) && !guncel(s));
  const bos = !V.firma.length ? `<p>Önce firmayı, sonra sözleşmeyi ekleyin. Aylar kendiliğinden listelenir.</p><button class="birincil" data-firma="0">${ik("arti")}Yeni Firma Ekle</button>`
    : `<p>Bu görünümde bakım ayı yok. Sözleşme eklenince ayları kendiliğinden listelenir.</p><button class="birincil" data-sozlesme-yeni="${is || ""}">${ik("arti")}Yeni Sözleşme Ekle</button>`;
  return { b: is ? `${ISLER[is]} Bakım & Onarım` : "Tüm Aylık Bakımlar", a: is ? "Yıllık sözleşme kapsamındaki 12 aylık periyodik bakım ve evrak takibi" : "Bütün bakım kalemlerinin aylık bakım kayıtları", yil: true,
    h: arac(`<button class="birincil yesil" data-bakim-yeni="${is || ""}">${ik("arti")}Aylık Bakım Ekle</button>`, is || "") + `<section class="kart tablo">${liste("bakim", ["Bakım No", "Dönem / İş Türü", "Durum", "Tarih / Gelen Personel", "Kurum Personeli / Yapılan İş", "Evrak", ">İşlem"], l.map(a => {
      const b = bakim(a.bakim_id), veri = `data-bakim="${a.s.id}|${a.ay}"`;
      return { id: b?.id, s: a.durum === "gecikti" ? "geciken" : "", h: `<td><span class="no y">${b ? e(b.no) : "-"}</span></td><td><b>${ayAdi(a.ay)}</b> ${isRozet(a.s.is_turu)}<small>${e(firma(a.s.firma_id).ad)}</small></td><td>${durumRozet(a.durum)}</td>
      <td>${b ? tarih(b.tarih) : "-"}<small>${b ? e(b.gelen) : "-"}</small></td><td class="kisa" title="${e(b?.yapilan)}">${b ? e(b.ilgilenen) : "-"}<small class="kisa">${b ? e(b.yapilan) : "-"}</small></td><td>${b ? dosyaHucre(dosyalari("bakim", b.id)) : '<span class="soluk">Yok</span>'}</td>
      <td class="sag">${b ? simgeDugme(veri, "kalem", "Düzenle") + simgeDugme(`data-sil="bakim|${b.id}"`, "cop", "Sil", "k") : simgeDugme(veri, "arti", "Bakımı gir", "y")}</td>` };
    }), bos)}</section>${eski ? `<p class="soluk kucuk">Dönemi üç aydan uzun süre önce biten sözleşmelerin bakımları için yukarıdan yıl seçin.</p>` : ""}` };
}

function sozlesmeler() {
  const l = V.sozlesme.filter(s => yil ? yilda(s) : !arsivde(s)), eski = yil ? 0 : V.sozlesme.length - l.length;
  return { b: "Sözleşmeler & Evraklar", a: "Yıllık sözleşmeler, PDF/Word dosyaları ve bakiye özeti", yil: true,
    h: arac(`<button class="birincil" data-sozlesme-yeni="">${ik("arti")}Yeni Sözleşme Ekle</button>`) + sozlesmeListesi(l, "Kayıtlı sözleşme bulunamadı.") + (eski ? `<p class="soluk kucuk">Dönemi biten ${eski} sözleşme <a href="#/arsiv" data-arsiv-is="">arşivde</a>.</p>` : "") };
}

function sozlesmeSayfasi(id) {
  const s = sozlesme(id);
  if (!s) return yok("Sözleşme");
  const f = firma(s.firma_id);
  return { b: s.no, a: `${ISLER[s.is_turu]} Bakım & Onarım, ${f.ad}`, h: `<div class="arac"><div class="dugmeler">${isRozet(s.is_turu)}<a href="#/firma/${f.id}">${e(f.ad)}</a>${arsivde(s) ? '<span class="durum">Arşivde</span>' : ""}</div><div class="dugmeler"><button data-yenile="${s.id}">${ik("yenile")}Yeni dönem için yenile</button><button class="birincil" data-sozlesme="${s.id}">${ik("kalem")}Sözleşmeyi Düzenle</button></div></div>
  <section class="kart"><dl class="bilgi"><div><dt>Sözleşme tarihi</dt><dd>${tarih(s.tarih)}</dd></div><div><dt>Dönem</dt><dd>${donem(s)}</dd></div><div><dt>Görüşülecek kişi</dt><dd>${e([f.yetkili_ad, f.yetkili_tel || f.telefon].filter(Boolean).join(", ")) || "Girilmedi"}</dd></div><div><dt>Sözleşme dosyaları</dt><dd>${dosyaHucre(dosyalari("sozlesme", s.id))}</dd></div>${s.notlar ? `<div><dt>Notlar</dt><dd>${e(s.notlar)}</dd></div>` : ""}</dl></section>
  <section class="kart"><div class="ust"><h2>Aylık Bakımlar</h2><a class="kucuk" href="#/is/${s.is_turu}">Ayrıntılı liste</a></div>${cizelge(s)}</section>
  <section class="kart">${giderBolum(s)}</section>
  <section class="kart">${odemeBolum(s)}</section>` };
}

function firmalar() {
  return { b: "Firmalar", a: "Yüklenici firma bilgileri, VKN/TCKN ve iletişim",
    h: arac(`<button class="birincil" data-firma="0">${ik("arti")}Yeni Firma Ekle</button>`) + `<section class="kart tablo">${liste("firma", ["Firma Adı", "VKN / TCKN", "Yetkili / İletişim", ">İşlem"], V.firma.map(f => ({ id: f.id, h: `<td><a href="#/firma/${f.id}"><b>${e(f.ad)}</b></a><small>${e([f.no, f.telefon, f.eposta].filter(Boolean).join(" • "))}</small></td><td><span class="kimlik">${f.kimlik_turu}: ${e(f.kimlik_no)}</span></td><td>${e(f.yetkili_ad) || "-"}<small>${e(f.yetkili_tel)}</small></td><td class="sag">${simgeDugme(`data-firma="${f.id}"`, "kalem", "Düzenle")}${simgeDugme(`data-sil="firma|${f.id}"`, "cop", "Sil", "k")}</td>` })), 'Henüz firma kaydı bulunmuyor. "Yeni Firma Ekle" ile başlayabilirsiniz.')}</section>` };
}

function firmaSayfasi(id) {
  const f = firma(id);
  if (!f) return yok("Firma");
  const s = V.sozlesme.filter(x => x.firma_id === id), alan = (a, d) => `<div><dt>${a}</dt><dd>${e(d) || '<span class="soluk">Girilmedi</span>'}</dd></div>`;
  return { b: f.ad, a: `${f.no}, ${f.kimlik_turu} ${f.kimlik_no}`, h: `<div class="arac"><a class="kucuk" href="#/firmalar">Tüm firmalar</a><button class="birincil" data-firma="${f.id}">${ik("kalem")}Firma Bilgilerini Düzenle</button></div>
  <section class="kart"><dl class="bilgi">${f.kimlik_turu === "TCKN" ? alan("Doğum tarihi", tarih(f.dogum_tarihi)) : ""}${alan("Vergi dairesi", f.vergi_dairesi)}${alan("Telefon", f.telefon)}${alan("E-posta", f.eposta)}${alan("Görüşülecek kişi", [f.yetkili_ad, f.yetkili_gorev].filter(Boolean).join(", "))}${alan("Kişinin telefonu", f.yetkili_tel)}${alan("Adres", f.adres)}${f.notlar ? alan("Notlar", f.notlar) : ""}</dl></section>
  ${s.length ? s.map(x => `<section class="kart"><div class="ust" style="border-bottom:1px solid var(--cizgi);padding-bottom:12px"><div class="dugmeler"><a class="no" href="#/sozlesme/${x.id}">${e(x.no)}</a>${isRozet(x.is_turu)}</div><span class="soluk kucuk">${donem(x)}</span></div>${odemeBolum(x)}</section>`).join("") : `<section class="kart bos">Bu firmayla henüz sözleşme yok. Sözleşme girildiğinde ödeme durumu burada görünür.</section>`}` };
}

// ---------- arşiv ----------
let ara = { metin: "", is: "" }, aramaYeri = location.hash;   // aramanın yapıldığı sayfa; başka sayfaya geçince arama temizlenir
/** Büyük/küçük harf ve Türkçe karakter farkını yok sayar: "SINOP" = "sinop", "agustos" = "ağustos" */
const sade = s => String(s ?? "").toLocaleLowerCase("tr").replace(/[ışğüöçâîû]/g, c => ({ ı: "i", ş: "s", ğ: "g", ü: "u", ö: "o", ç: "c", â: "a", î: "i", û: "u" })[c]);
function aramaMetni(s) {
  const f = firma(s.firma_id), b = V.bakim.filter(x => x.sozlesme_id === s.id), o = V.odeme.filter(x => x.sozlesme_id === s.id);
  return sade([s.no, ISLER[s.is_turu], f.ad, f.no, f.kimlik_no, f.yetkili_ad, s.notlar, ...s.aylar.map(a => ayAdi(a.ay)), ...o.flatMap(x => [x.no, x.aciklama]),
    ...b.flatMap(x => [x.no, x.gelen, x.ilgilenen, x.yapilan, x.notlar, ...dosyalari("bakim", x.id).map(d => d.ad)]), ...dosyalari("sozlesme", s.id).map(d => d.ad)].join(" "));
}
function arsivSonuc() {
  const kelimeler = sade(ara.metin).split(/\s+/).filter(Boolean);
  const l = V.sozlesme.filter(s => arsivde(s) && (!ara.is || s.is_turu === ara.is) && (!kelimeler.length || (m => kelimeler.every(k => m.includes(k) || tarih(s.tarih).startsWith(k)))(aramaMetni(s))));
  return `<div class="arac" style="margin-bottom:12px"><p class="soluk kucuk" role="status">${l.length} sözleşme</p>${silDugme}</div>${sozlesmeListesi(l, "Aramanıza uyan eski sözleşme yok.")}`;
}
const arsiv = () => ({ b: "Arşiv", a: "Dönemi biten sözleşmeler kendiliğinden buraya geçer", h: V.sozlesme.some(arsivde) ? `<section class="kart"><div class="suzgec"><div class="alan" style="flex:1 1 320px"><label for="ara">Ara</label><input id="ara" type="search" value="${e(ara.metin)}" placeholder="Firma, sözleşme no, yıl, vergi no, personel" autocomplete="off"></div>
  <div class="alan"><label for="ara-is">İş Türü</label><select id="ara-is"><option value="">Tümü</option>${Object.entries(ISLER).map(([k, ad]) => `<option value="${k}" ${ara.is === k ? "selected" : ""}>${e(ad)}</option>`).join("")}</select></div></div></section><div id="arsiv-sonuc">${arsivSonuc()}</div>`
  : `<section class="kart bos">Arşivde sözleşme yok.</section>` });

let suz = { yil: "", is: "", firma: "", icerik: "ayrintili" };
function raporlar() {
  const yillar = tumYillar();
  const l = V.sozlesme.filter(s => (!suz.yil || (s.baslangic.slice(0, 4) <= suz.yil && s.bitis.slice(0, 4) >= suz.yil)) && (!suz.is || s.is_turu === suz.is) && (!suz.firma || s.firma_id === +suz.firma));
  const sec = (ad, et, sc, tumu = true) => `<div class="alan"><label for="suz-${ad}">${et}</label><select id="suz-${ad}" data-suz="${ad}">${tumu ? '<option value="">Tümü</option>' : ""}${sc.map(([d, m]) => `<option value="${d}" ${suz[ad] === String(d) ? "selected" : ""}>${e(m)}</option>`).join("")}</select></div>`;
  const secilen = [suz.yil && suz.yil + " yılı", suz.is && ISLER[suz.is]].filter(Boolean).join(", ") || "Tüm sözleşmeler";
  const firmalari = V.firma.filter(f => l.some(s => s.firma_id === f.id));
  return { b: "Raporlar", a: "Firma hesap özeti: ödemeler, yapılan bakımlar, alacak ve borç", h: `<div class="arac ekran"><button class="birincil" data-yazdir ${l.length ? "" : "disabled"}>${ik("yazici")}Çıktı Al</button><a class="dugme excel" href="/api/excel?${new URLSearchParams({ yil: suz.yil, is: suz.is, firma: suz.firma })}" download>${ik("excel")}Excel'e Aktar</a></div>
  <section class="kart ekran"><div class="suzgec">${sec("firma", "Firma", V.firma.map(f => [f.id, f.ad]))}${sec("yil", "Yıl", yillar.map(y => [y, y]))}${sec("is", "İş Türü", Object.entries(ISLER))}${sec("icerik", "Çıktının içeriği", [["ayrintili", "Ödemeler ve bakımlarla"], ["ozet", "Yalnız hesap özeti"]], false)}</div></section>
  <section class="kart cikti">${l.length ? `<header><img src="/logo.png" alt="İşyurtları Kurumu logosu" width="84" height="84"><div><p>Sinop E Tipi Kapalı ve Açık Ceza İnfaz Kurumu İşyurdu Müdürlüğü</p><h2>Firma Hesap Özeti</h2><p class="soluk">${e(secilen)}. Düzenlenme tarihi: ${tarih(V.bugun)}</p></div><img src="/bayrak.svg" alt="Türk bayrağı" width="84" height="56"></header>
  ${hesapTablosu(l)}${suz.icerik === "ayrintili" ? firmalari.map(f => firmaOzeti(f, l.filter(s => s.firma_id === f.id))).join("") : ""}` : `<div class="bos">Bu seçime uyan sözleşme yok.</div>`}</section>` };
}
const alacak = s => Math.max(s.bedel - s.odenen, 0), borc = s => s.bedel ? Math.max(s.odenen - s.bedel, 0) : 0;
function hesapTablosu(l) {
  const t = f => para(l.reduce((n, s) => n + f(s), 0)), yatan = (y, k) => y ? para(k) : "Yatırılmadı";
  return `<div class="kaydir"><table><thead><tr><th>Firma</th><th>Sözleşme</th><th class="sag">Bedel</th><th class="sag">Ödenen</th><th class="sag">Firmanın alacağı</th><th class="sag">Firmanın borcu</th><th class="sag">Karar pulu</th><th class="sag">Harç</th></tr></thead>
  <tbody>${l.map(s => `<tr><td>${e(firma(s.firma_id).ad)}</td><td class="dar-hucre"><a href="#/sozlesme/${s.id}">${e(s.no)}</a><small>${e(ISLER[s.is_turu])}</small></td><td class="sag">${s.bedel ? para(s.bedel) : "Girilmedi"}</td><td class="sag">${para(s.odenen)}</td><td class="sag">${para(alacak(s))}</td><td class="sag">${para(borc(s))}</td><td class="sag">${yatan(s.pul_yatti, s.pul_tutar)}</td><td class="sag">${yatan(s.harc_yatti, s.harc_tutar)}</td></tr>`).join("")}</tbody>
  <tfoot><tr><td colspan="2">Toplam (TL)</td><td class="sag">${t(s => s.bedel)}</td><td class="sag">${t(s => s.odenen)}</td><td class="sag">${t(alacak)}</td><td class="sag">${t(borc)}</td><td class="sag">${t(s => s.pul_tutar)}</td><td class="sag">${t(s => s.harc_tutar)}</td></tr></tfoot></table></div>
  <p class="soluk kucuk" style="margin-top:10px">Tutarlar TL'dir. Alacak, sözleşme bedelinin tamamından yapılan ödemeler düşülerek bulunur. Borç, bedelin üzerinde yapılan ödemedir.</p>`;
}
function firmaOzeti(f, l) {
  const sozlesmeOzeti = s => {
    const o = V.odeme.filter(x => x.sozlesme_id === s.id), b = s.aylar.filter(a => a.bakim_id).map(a => bakim(a.bakim_id)), eksik = s.aylar.filter(a => a.durum === "gecikti");
    return `<section><h4>${e(s.no)}, ${e(ISLER[s.is_turu])} bakım ve onarımı</h4><p class="soluk">Sözleşme tarihi ${tarih(s.tarih)}, dönem ${donem(s)}</p>
    <h5>Ödemeler</h5>${o.length ? `<div class="kaydir"><table><thead><tr><th>Ödeme No</th><th>Tarih</th><th>Açıklama</th><th class="sag">Tutar (TL)</th></tr></thead><tbody>${o.map(x => `<tr><td>${e(x.no)}</td><td>${tarih(x.tarih)}</td><td class="metin-hucre">${e(x.aciklama)}</td><td class="sag">${para(x.tutar)}</td></tr>`).join("")}</tbody><tfoot><tr><td colspan="3">Toplam</td><td class="sag">${para(s.odenen)}</td></tr></tfoot></table></div>` : `<p>Ödeme yapılmadı.</p>`}
    <h5>Yapılan bakımlar (${b.length} / ${s.aylar.length})</h5>${b.length ? `<div class="kaydir"><table><thead><tr><th>Ay</th><th>Tarih</th><th>Yapılan işler</th><th>Firmadan gelen</th><th>Kurumdan ilgilenen</th></tr></thead><tbody>${b.map(x => `<tr><td class="dar-hucre">${ayAdi(x.ay)}</td><td>${tarih(x.tarih)}</td><td class="metin-hucre">${e(x.yapilan)}</td><td>${e(x.gelen)}</td><td>${e(x.ilgilenen)}</td></tr>`).join("")}</tbody></table></div>` : `<p>Bakım kaydı yok.</p>`}
    ${eksik.length ? `<p><strong>Yapılmayan bakımlar:</strong> ${eksik.map(a => ayAdi(a.ay)).join(", ")}</p>` : ""}</section>`;
  };
  return `<article><h3>${e(f.ad)}</h3><p>${kimlik(f)}${f.vergi_dairesi ? `, ${e(f.vergi_dairesi)}` : ""}${f.yetkili_ad ? `. Görüşülen kişi: ${e([f.yetkili_ad, f.yetkili_tel].filter(Boolean).join(", "))}` : ""}</p>${l.map(sozlesmeOzeti).join("")}</article>`;
}

// ---------- ödemeler ----------
let odemeFirma = "";
function odemeler() {
  const uyan = s => !odemeFirma || s.firma_id === +odemeFirma;
  const l = V.odeme.filter(o => uyan(sozlesme(o.sozlesme_id)) && o.tarih.startsWith(yil)).reverse().sort((a, b) => b.tarih.localeCompare(a.tarih));
  const firmalari = V.firma.filter(f => V.sozlesme.some(s => s.firma_id === f.id));
  const hesap = V.sozlesme.filter(s => uyan(s) && yilda(s)), top = f => tl(hesap.reduce((n, s) => n + f(s), 0));
  const borcHucre = s => !s.bedel ? "Bedel girilmedi" : s.odenen > s.bedel ? `0,00 ₺<small class="sari-yazi">${tl(s.odenen - s.bedel)} fazla ödendi</small>` : s.odenen === s.bedel ? `<span class="durum yapildi">Borç yok</span>` : `<b class="sari-yazi">${tl(s.bedel - s.odenen)}</b>`;
  const hesapKart = `<section class="kart tablo"><h2 class="tablo-bas">Sözleşmelere Göre Durum</h2><div class="kaydir"><table><thead><tr><th>Sözleşme / Firma</th><th>Dönem</th><th class="sag">Tutar</th><th class="sag">Ödeme sayısı</th><th class="sag">Ödenen toplam</th><th class="sag">Kalan borç</th><th class="sag">İşlem</th></tr></thead>
  <tbody>${hesap.map(s => `<tr><td><a class="no" href="#/sozlesme/${s.id}">${e(s.no)}</a> ${isRozet(s.is_turu)}<small>${e(firma(s.firma_id).ad)}</small></td><td class="dar-hucre">${ayAdi(s.baslangic)} →<br>${ayAdi(s.bitis)}</td><td class="sag para-h">${s.bedel ? tl(s.bedel) : "Girilmedi"}</td><td class="sag">${s.odeme_sayisi}</td><td class="sag para-h yesil-yazi">${tl(s.odenen)}</td><td class="sag para-h">${borcHucre(s)}</td><td class="sag">${simgeDugme(`data-odeme-yeni="${s.id}"`, "cuzdan", "Ödeme ekle", "y")}</td></tr>`).join("") || `<tr><td class="bos" colspan="7">Bu seçime uyan sözleşme yok.</td></tr>`}</tbody>
  <tfoot><tr><td colspan="2">Toplam</td><td class="sag para-h">${top(s => s.bedel)}</td><td class="sag">${hesap.reduce((n, s) => n + s.odeme_sayisi, 0)}</td><td class="sag para-h">${top(s => s.odenen)}</td><td class="sag para-h">${top(s => Math.max(s.bedel - s.odenen, 0))}</td><td></td></tr></tfoot></table></div></section>`;
  return { b: "Ödemeler (Parçalı Takip)", a: "Sözleşmelere yapılan ödemeler, dekontlar ve kalan bakiyeler", yil: true, h: firmalari.length ? arac(`<button class="birincil" data-odeme-yeni="">${ik("arti")}Yeni Ödeme Ekle</button>`, "", odemeFirma) +
    `<section class="kart"><div class="suzgec"><div class="alan" style="width:340px"><label for="ode-firma">Firma</label><select id="ode-firma"><option value="">Tüm firmalar</option>${firmalari.map(f => `<option value="${f.id}" ${odemeFirma === String(f.id) ? "selected" : ""}>${e(f.ad)}</option>`).join("")}</select></div></div></section>${hesapKart}
    <section class="kart tablo"><h2 class="tablo-bas">Yapılan Ödemeler (${l.length})</h2>${liste("odeme", ["Tarih", "Sözleşme / Firma", "Ödenen Tutar", "Açıklama / Not", "Dekont", ">İşlem"], l.map(o => { const s = sozlesme(o.sozlesme_id); return { id: o.id, h: `<td>${tarih(o.tarih)}<small>${e(o.no)}</small></td><td><a class="no" href="#/sozlesme/${s.id}">${e(s.no)}</a><small>${e(firma(s.firma_id).ad)}</small></td><td class="para-h"><b class="yesil-yazi">${tl(o.tutar)}</b></td><td>${e(o.aciklama) || "-"}</td><td>${dosyaHucre(dosyalari("odeme", o.id))}</td><td class="sag">${simgeDugme(`data-odeme="${o.id}"`, "kalem", "Düzenle")}${simgeDugme(`data-sil="odeme|${o.id}"`, "cop", "Sil", "k")}</td>` }; }), "Henüz ödeme kaydı girilmemiş.")}</section>`
    : `<section class="kart bos">Ödeme girmek için önce firma ve sözleşme ekleyin.</section>` };
}

const yedek = () => ({ b: "Yedekleme", a: "Kayıtların ve belgelerin yedeği", h: `<section class="kart"><h2>Yedek al</h2><p style="margin-bottom:14px;max-width:70ch">Bütün kayıtlar ve yüklenen belgeler tek bir zip dosyasında iner. Dosyayı USB belleğe ya da başka bir bilgisayara kopyalayın.</p><a class="dugme birincil" href="/api/yedek" download>${ik("indir")}Yedeği İndir</a></section>
  <section class="kart"><h2>Yedekten dönmek</h2><p style="max-width:70ch">Programı kapatın, bir iki dakika bekleyin ve zip dosyasının içindekileri programın yanındaki <strong>Veri</strong> klasörüne çıkarın. Yedekten sonra girilen kayıtlar kaybolur.</p></section>
  <section class="kart"><h2>Kayıtların yeri</h2><p style="overflow-wrap:anywhere">${e(V.konum)}</p></section>` });
const yok = ad => ({ b: `${ad} bulunamadı`, a: "", h: `<section class="kart bos"><p>${ad} bulunamadı. Silinmiş olabilir.</p><a href="#/">Ana menüye dön</a></section>` });
const tumYillar = () => [...new Set([V.bugun.slice(0, 4), ...V.sozlesme.flatMap(s => s.aylar.map(a => a.ay.slice(0, 4))), ...V.odeme.map(o => o.tarih.slice(0, 4)), ...V.ihale.map(i => i.tarih.slice(0, 4)), ...V.maliyet.map(m => String(m.yil)), ...V.temin.map(t => t.t1.slice(0, 4)), ...V.fiyatkarar.map(k => k.karar_tarihi.slice(0, 4))])].sort().reverse();

let menuAcik = {};                  // elle açılıp kapatılan menü başlıkları; sayfa değişince menü o sayfaya göre açılır
function ciz() {
  if (!V) return;   // giriş ekranı açık
  const odak = document.activeElement?.closest("#sayfa") && document.activeElement.id, imlec = odak === "ara" ? $("#ara").selectionStart : null;
  const [, sayfa = "", a] = location.hash.split("/"), gecikme = uyarilar().filter(x => x.sira === 0), acik = sayfa === "sozlesme" ? sozlesme(+a) : null;
  const bag = (h, simge, ad, aktif, n = 0, renk = "", ipucu = "Geciken bakım") => `<a href="#/${h}" ${aktif ? 'aria-current="page"' : ""}>${ik(simge, renk)}${ad}${n ? `<span class="sayi" title="${ipucu}">${n}</span>` : ""}</a>`, grup = ad => `<p class="grup">${ad}</p>`;
  // Bakım & onarımın bütün sayfaları "Sözleşmeler"in altındadır; o bölümdeyken açılır
  // Eklenen her sözleşme (dönemi bitene kadar) Sözleşmeler & Evraklar'ın altında, yalnız o sayfadayken açılır
  const sozlesmeMenu = V.sozlesme.filter(s => !arsivde(s)).sort((x, y) => ISLER[x.is_turu].localeCompare(ISLER[y.is_turu], "tr") || x.baslangic.localeCompare(y.baslangic)).map(s =>
    bag("sozlesme/" + s.id, SIMGE[s.is_turu] ? s.is_turu : "anahtar", `<span class="menu-soz" title="${e(`${ISLER[s.is_turu]}, ${firma(s.firma_id).ad}, ${s.no}`)}">${e(ISLER[s.is_turu])}<small>${e(firma(s.firma_id).ad)}, ${e(s.no)}</small></span>`, acik === s, s.aylar.filter(x => x.durum === "gecikti").length, isSinif(s.is_turu))).join("");
  // yerinde: başlığın sayfası zaten açık, tıklamak yalnız menüyü açıp kapatır
  const acilir = (b, ad, acikMi, yerinde) => b.replace("<a ", `<a data-acilir="${ad}" ${yerinde ? "data-yerinde" : ""} aria-expanded="${!!acikMi}" `).replace("</a>", `<span class="ac" title="Aç / kapat">${ik("ok")}</span></a>`);
  const evrakMenu = () => {
    const altta = acik && !arsivde(acik), acikMi = sozlesmeMenu && (menuAcik.sozlesmeler ?? (sayfa === "sozlesmeler" || altta)), b = bag("sozlesmeler", "sozlesme", "Sözleşmeler & Evraklar", sayfa === "sozlesmeler" || (altta && !acikMi));
    return `<div class="${acikMi ? "acik" : ""}">${sozlesmeMenu ? acilir(b, "sozlesmeler", acikMi, sayfa === "sozlesmeler") : b}${acikMi ? `<div class="alt-menu">${sozlesmeMenu}</div>` : ""}</div>`;
  };
  const altMenu = () => bag("genel", "pano", "Genel Bakış & Raporlar", sayfa === "genel")
    + bag("firmalar", "bina", "Firmalar", sayfa.startsWith("firma")) + evrakMenu() + bag("bakimlar", "takvim", "Tüm Aylık Bakımlar", sayfa === "bakimlar")
    + bag("odemeler", "cuzdan", "Ödemeler (Parçalı Takip)", sayfa === "odemeler") + bag("arsiv", "arsiv", "Arşiv", sayfa === "arsiv" || (acik && arsivde(acik))) + bag("raporlar", "yazici", "Raporlar & Çıktı", sayfa === "raporlar")
    + `<button type="button" class="menu-ekle" data-kalem="0">${ik("arti")}Yeni Bakım Kalemi</button>`;
  $("#menu").innerHTML = bag("", "ev", "Ana Menü", !sayfa) + BOLUM.filter(m => duzey(m.h)).map(m => {
    const icinde = sayfa === m.h || m.alt.includes(sayfa), acikMi = menuAcik[m.h] ?? icinde;
    if (m.menu && V.atolye.length) {   // alt başlıkları kayıtlardan gelen bölüm; başlığa tıklamak bütün kayıtları açar
      const l = m.menu(sayfa, a), kendisi = sayfa === m.h && !a;
      return `<div class="${acikMi ? "acik" : ""}">${acilir(bag(m.h, m.simge, m.ad, kendisi || (icinde && !acikMi)), m.h, acikMi, kendisi)}${acikMi ? `<div class="alt-menu">${l.map(([h, ad, secili]) => bag(h, "bina", e(ad), secili)).join("")}</div>` : ""}</div>`;
    }
    return m.h !== "genel" ? bag(m.h, m.simge, m.ad, icinde, m.rozet?.(), "", m.rozetAdi) : `<div class="${acikMi ? "acik" : ""}">${acilir(bag(m.h, m.simge, m.ad, icinde && !acikMi, acikMi ? 0 : gecikme.length), "genel", acikMi, icinde)}${acikMi ? `<div class="alt-menu">${altMenu()}</div>` : ""}</div>`;
  }).join("");
  $("#menu [aria-current]")?.scrollIntoView({ block: "nearest" });
  const yillar = tumYillar();
  if (!yillar.includes(yil)) yil = "";
  $("#yil").innerHTML = `<option value="">Tüm Yıllar</option>` + yillar.map(y => `<option ${y === yil ? "selected" : ""}>${y}</option>`).join("");
  const p = !sayfaIzni(sayfa) ? yetkisiz() : sayfa === "is" && ISLER[a] ? bakimlar(a) : ({ bakimlar: () => bakimlar(), sozlesmeler, sozlesme: () => sozlesmeSayfasi(+a), odemeler, arsiv, firmalar, firma: () => firmaSayfasi(+a), raporlar, yedek, genel: genelBakis, ...EK_SAYFA }[sayfa] || anaMenu)(a);
  $("#baslik").textContent = p.b; $("#altbaslik").textContent = p.a; $("#yil").hidden = !p.yil; $("#geri").hidden = !sayfa;
  $("#uyari-hap").hidden = !gecikme.length; $("#uyari-hap span").textContent = `${gecikme.length} geciken bakım uyarısı var!`;
  $("#sayfa").innerHTML = p.h;
  kimGoster(); guncelleGoster();
  secimGoster();
  if (odak) { const o = document.getElementById(odak); o?.focus(); if (imlec !== null) o?.setSelectionRange(imlec, imlec); }
}

// ---------- formlar ----------
const kutu = (ad, etiket, deger = "", o = {}) => `<div class="alan ${o.genis ? "genis" : ""}"><label for="a-${ad}" class="${o.zorunlu ? "zorunlu" : ""}">${etiket}</label>${o.cok ? `<textarea id="a-${ad}" name="${ad}" ${o.ek || ""}>${e(deger)}</textarea>` : `<input id="a-${ad}" name="${ad}" type="${o.tur || "text"}" class="${o.mono ? "mono" : ""}" value="${e(deger)}" ${o.ek || ""} autocomplete="off">`}${o.not ? `<small id="n-${ad}">${o.not}</small>` : ""}</div>`;
const paraKutu = (ad, etiket, k, o = {}) => kutu(ad, etiket, k ? para(k) : "", { mono: 1, ...o, ek: 'inputmode="decimal" placeholder="0,00"' });
const secKutu = (ad, etiket, secenekler, o = {}) => `<div class="alan ${o.genis ? "genis" : ""}"><label for="a-${ad}" class="${o.zorunlu ? "zorunlu" : ""}">${etiket}</label><select id="a-${ad}" name="${ad}" ${o.kilit ? "disabled" : ""}>${secenekler}</select></div>`;
const secenek = (d, m, secili) => `<option value="${d}" ${secili ? "selected" : ""}>${e(m)}</option>`;
const isSecenek = secili => Object.entries(ISLER).map(([k, ad]) => secenek(k, `${ad} Bakım & Onarım`, k === secili)).join("");
const sozlesmeAdi = s => `${s.no} - ${ISLER[s.is_turu]} (${firma(s.firma_id).ad})`;
const OTOMATIK = "Kaydedince otomatik verilir";
const dosyaKutu = (tur, id) => {
  const l = id ? dosyalari(tur, id) : [];
  return `<div class="bolum"><span class="etiket">${{ sozlesme: "Sözleşme Dosyası (PDF veya Word: .pdf, .doc, .docx)", bakim: "Bakım Servis Formu / Evrakı (JPEG, JPG, PNG veya PDF)", odeme: "Ödeme Dekontu (PDF)" }[tur]}</span><input type="file" name="dosyalar" aria-label="Dosya seç" multiple accept="${{ sozlesme: ".pdf,.doc,.docx", bakim: ".jpg,.jpeg,.png,.pdf", odeme: ".pdf" }[tur]}">${l.length ? `<ul class="dosyalar">${l.map(d => `<li><a href="/dosya/${d.id}" target="_blank">${e(d.ad)}</a>${simgeDugme(`type="button" data-dosya-sil="${d.id}"`, "cop", "Dosyayı sil", "k")}</li>`).join("")}</ul>` : ""}</div>`;
};
const oku = (f, ...adlar) => Object.fromEntries(adlar.map(a => [a, f[a].value]));
function paraOku(f, ad, etiket) {
  const k = kurusOku(f[ad].value);
  if (k === null) { f[ad].focus(); throw new Error(`${etiket} anlaşılamadı. Örnek: 50.000,00`); }
  return k;
}

/** Form penceresi. kaydet(form) kaydın id'sini döndürür; dosyaTur verilirse seçilen dosyalar o kayda yüklenir. */
function formAc(baslik, govde, kaydet, { kur, dosyaTur, tamam = "Kaydedildi.", yesil } = {}) {
  const p = $("#pencere");
  p.innerHTML = `<form novalidate><header><h2>${baslik}</h2><button type="button" class="simge" data-vazgec aria-label="Kapat">${ik("carpi")}</button></header><div class="govde"><div class="hata" role="alert" hidden></div><div class="alanlar">${govde}</div></div><footer><button type="button" class="duz" data-vazgec>İptal</button><button class="birincil ${yesil ? "yesil" : ""}">Kaydet</button></footer></form>`;
  const f = $("form", p), dugme = $("footer .birincil", f);
  let kayitId = null;               // dosya yüklemesi yarıda kalırsa ikinci basışta yeni kayıt açılmasın
  f.onsubmit = async ev => {
    ev.preventDefault();
    if (dugme.disabled) return;
    dugme.disabled = true; dugme.textContent = "Kaydediliyor…";
    try {
      kayitId = await kaydet(f, kayitId);
      if (dosyaTur) for (const d of [...f.dosyalar.files]) {
        const kalan = [...f.dosyalar.files].slice(1);
        await istek(`/api/dosya?${new URLSearchParams({ tur: dosyaTur, id: kayitId, ad: d.name })}`, d);
        const dt = new DataTransfer(); kalan.forEach(x => dt.items.add(x)); f.dosyalar.files = dt.files;
      }
      p.close(); await yenile(); bildir(tamam);
    } catch (h) {
      const k = $(".hata", f); k.textContent = h.message; k.hidden = false; k.scrollIntoView({ block: "center" });
      if (kayitId) yenile().catch(() => {});
    } finally { dugme.disabled = false; dugme.textContent = "Kaydet"; }
  };
  kur?.(f); yetkiUygula(p);
  if (!p.open) p.showModal();
}

/** Bakım kalemi ekleme; aynı pencerede kayıtlı kalemlerin adı değiştirilir, sözleşmesi olmayan silinir */
function kalemFormu(id) {
  const n = k => V.sozlesme.filter(s => s.is_turu === k.anahtar).length;
  formAc(id ? "Bakım Kaleminin Adını Değiştir" : "Yeni Bakım Kalemi Ekle",
    kutu("ad", "Bakım Kaleminin Adı", V.kalem.find(k => k.id === id)?.ad, { genis: 1, zorunlu: 1, ek: 'maxlength="40" placeholder="Örn: Klima"' }) +
    (id ? "" : `<p class="bilgi-kutu">Kalem, sol menüde <strong>sözleşmesi eklenince</strong>, Sözleşmeler & Evraklar başlığının altında görünür. Kaydettikten sonra Sözleşmeler sayfasından sözleşmesini ekleyin.</p>
    <div class="bolum"><span class="etiket">Kayıtlı Bakım Kalemleri</span><ul class="dosyalar">${V.kalem.map(k => `<li><span>${isRozet(k.anahtar)} <span class="soluk">${n(k) ? `${n(k)} sözleşme` : "Sözleşme yok"}</span></span><span>${simgeDugme(`type="button" data-kalem="${k.id}"`, "kalem", "Adını değiştir")}${n(k) ? "" : simgeDugme(`type="button" data-sil="kalem|${k.id}"`, "cop", "Sil", "k")}</span></li>`).join("")}</ul></div>`),
    async (x, kid) => (await istek("/api/kalem", { id: kid || id || null, ad: x.ad.value })).id, { tamam: id ? "Bakım kaleminin adı değişti." : "Bakım kalemi eklendi." });
}

/** Karar pulu ve harç alanları */
const giderKutu = s => [["pul", "Sözleşme Karar Pulu Yatırıldı mı?", "Karar Pulu Tutarı (TL)"], ["harc", "Sözleşme Harcı Yatırıldı mı?", "Sözleşme Harcı Tutarı (TL)"]].map(([k, soru, tutar]) => { const y = s[k + "_yatti"]; return `<div class="panel" data-gider-alan="${k}_yatti">${secKutu(`${k}_yatti`, soru, secenek("", "Hayır", !y) + secenek("1", "Evet", y))}<div class="tutarlar" style="display:grid;gap:10px">${paraKutu(`${k}_tutar`, tutar, s[k + "_tutar"], { zorunlu: 1 })}${kutu(`${k}_tarih`, "Yatırıldığı Tarih", s[k + "_tarih"], { tur: "date" })}</div></div>`; }).join("");
function giderKur(x) { const g = () => $$("[data-gider-alan]", x).forEach(a => $(".tutarlar", a).hidden = !x[a.dataset.giderAlan].value); x.addEventListener("change", g); g(); }
function giderOku(x) {
  const v = {};
  for (const [k, ad] of [["pul", "Karar pulu tutarı"], ["harc", "Harç tutarı"]]) {
    v[k + "_yatti"] = !!x[k + "_yatti"].value;
    if (!v[k + "_yatti"]) continue;
    v[k + "_tutar"] = paraOku(x, k + "_tutar", ad); v[k + "_tarih"] = x[k + "_tarih"].value;
    if (!v[k + "_tutar"]) { x[k + "_tutar"].focus(); throw new Error(`${ad} girilmelidir.`); }
  }
  return v;
}

/** taslak: rehberden gelen bilgilerle doldurulmuş yeni firma */
function firmaFormu(id, taslak) {
  const f = id ? firma(id) : taslak || { kimlik_turu: "VKN" };
  formAc(id ? "Firma Bilgilerini Düzenle" : "Yeni Firma Ekle",
    kutu("ad", "Firma Adı / Ünvanı", f.ad, { genis: 1, zorunlu: 1 }) +
    secKutu("kimlik_turu", "Vergi / Kimlik Tipi", secenek("VKN", "Vergi No (10 Hane)", f.kimlik_turu === "VKN") + secenek("TCKN", "TCKN (11 Hane - Şahıs Firması)", f.kimlik_turu === "TCKN"), { zorunlu: 1 }) +
    kutu("kimlik_no", "Vergi Numarası", f.kimlik_no, { zorunlu: 1, mono: 1, ek: 'inputmode="numeric"', not: " " }) +
    kutu("dogum_tarihi", "Kişinin Doğum Tarihi", f.dogum_tarihi, { tur: "date", zorunlu: 1, ek: `min="1900-01-01" max="${V.bugun}"` }) +
    kutu("vergi_dairesi", "Vergi Dairesi", f.vergi_dairesi) + kutu("telefon", "Firma İletişim Telefonu", f.telefon, { tur: "tel", ek: 'placeholder="0368 000 00 00"' }) +
    kutu("eposta", "E-posta Adresi", f.eposta) + kutu("yetkili_gorev", "Yetkili Kişinin Görevi", f.yetkili_gorev) +
    kutu("adres", "Adres", f.adres, { genis: 1, cok: 1 }) +
    kutu("yetkili_ad", "Görüşülecek Yetkili Kişi Adı", f.yetkili_ad) + kutu("yetkili_tel", "Yetkili Kişi Telefonu", f.yetkili_tel, { tur: "tel", ek: 'placeholder="05XX XXX XX XX"' }) +
    kutu("notlar", "Notlar", f.notlar, { genis: 1, cok: 1 }),
    async (x, kid) => {
      const v = await istek("/api/firma", { id: kid || id || null, ...oku(x, "ad", "kimlik_turu", "kimlik_no", "dogum_tarihi", "vergi_dairesi", "telefon", "eposta", "adres", "yetkili_ad", "yetkili_gorev", "yetkili_tel", "notlar") });
      return v.id;
    }, {
      tamam: id ? "Firma güncellendi." : "Yeni firma eklendi.",
      kur: x => {
        const g = () => {
          const tc = x.kimlik_turu.value === "TCKN", h = tc ? 11 : 10, no = x.kimlik_no, n = $("#n-kimlik_no", x);
          no.value = no.value.replace(/\D/g, "").slice(0, h);
          $("label[for=a-kimlik_no]", x).textContent = tc ? "TC Kimlik No (11 Hane)" : "Vergi Numarası (10 Hane)";
          x.dogum_tarihi.closest(".alan").hidden = !tc;
          const supheli = tc && no.value.length === 11 && !tcknTutarli(no.value);
          n.className = supheli ? "uyar" : ""; n.textContent = supheli ? "Bu numara geçerli bir TCKN gibi görünmüyor, kontrol edin." : `Tam olarak ${h} rakam girilmelidir (${no.value.length} / ${h}).`;
        };
        x.addEventListener("input", g); g();
      }
    });
}

function sozlesmeFormu(is, id, kaynak) {
  if (!V.firma.length) return bildir("Önce en az bir firma eklemelisiniz.", true);
  const bu = V.bugun.slice(0, 7), y = +bu.slice(0, 4) + (+bu.slice(5) >= 11 ? 1 : 0);
  const s = id ? sozlesme(id) : kaynak ? { firma_id: kaynak.firma_id, tarih: V.bugun, baslangic: ayEkle(kaynak.bitis, 1), bitis: ayEkle(kaynak.bitis, 12), bedel: 0 }
    : { tarih: V.bugun, baslangic: `${y}-01`, bitis: `${y}-12`, bedel: 0 };
  formAc(id ? "Sözleşmeyi Düzenle" : kaynak ? "Sözleşmeyi Yeni Dönem İçin Yenile" : "Yeni Sözleşme Ekle",
    kutu("no", "Sözleşme No", s.no, { mono: 1, zorunlu: 1, ek: 'maxlength="60" placeholder="Sözleşmedeki numarayı yazın"' }) + secKutu("is_turu", "Bakım Kalemi", isSecenek(is || Object.keys(ISLER)[0]), { zorunlu: 1, kilit: id || kaynak }) +
    secKutu("firma_id", "Bağlı Firma", secenek("", "Firma seçin") + V.firma.map(f => secenek(f.id, `${f.ad} (${f.kimlik_turu}: ${f.kimlik_no})`, f.id === s.firma_id)).join(""), { genis: 1, zorunlu: 1 }) +
    kutu("tarih", "Sözleşme Tarihi", s.tarih, { tur: "date", zorunlu: 1 }) + paraKutu("bedel", "Toplam Sözleşme Tutarı (TL)", s.bedel) +
    kutu("baslangic", "Başlangıç (Ay/Yıl)", s.baslangic, { tur: "month", zorunlu: 1 }) + kutu("bitis", "Bitiş (Ay/Yıl)", s.bitis, { tur: "month", zorunlu: 1 }) +
    (id ? "" : `<p class="bilgi-kutu">Başlangıçtan bitişe kadar <strong>her ay için bakım satırı otomatik oluşur</strong>.</p>`) +
    `<div class="bolum"><h4>Karar Pulu ve Sözleşme Harcı</h4><div class="alanlar">${giderKutu(s)}</div></div>` +
    dosyaKutu("sozlesme", id) + kutu("notlar", "Notlar", s.notlar, { genis: 1, cok: 1 }),
    async (x, kid) => {
      if (!x.firma_id.value) { x.firma_id.focus(); throw new Error("Firma seçin."); }
      if (!x.no.value.trim()) { x.no.focus(); throw new Error("Sözleşme no girin."); }
      return (await istek("/api/sozlesme", { id: kid || id || null, no: x.no.value, is_turu: x.is_turu.value, firma_id: +x.firma_id.value, tarih: x.tarih.value, baslangic: x.baslangic.value, bitis: x.bitis.value, bedel: paraOku(x, "bedel", "Sözleşme tutarı"), notlar: x.notlar.value, ...giderOku(x) })).id;
    },
    {
      dosyaTur: "sozlesme", tamam: id ? "Sözleşme güncellendi." : "Sözleşme kaydedildi, sol menüde Sözleşmeler & Evraklar'ın altına eklendi.",
      kur: x => {
        giderKur(x);
        x.baslangic.addEventListener("change", () => { if (x.baslangic.value) x.bitis.value = ayEkle(x.baslangic.value, 11); });   // yıllık sözleşme: bitiş kendiliğinden 12. ay
      }
    });
}

function giderFormu(id) {
  const s = sozlesme(id);
  formAc(`${e(s.no)} Karar Pulu ve Harç`, giderKutu(s), async x => (await istek("/api/gider", { id, ...giderOku(x) })).id, { kur: giderKur });
}

/** sid ve ay verilirse o ayın kaydı; verilmezse sözleşmesi ve ayı seçilen yeni kayıt */
function bakimFormu(sid, ay, is) {
  const b = V.bakim.find(x => x.sozlesme_id === sid && x.ay === ay) || {}, eksik = s => s.aylar.filter(a => !a.bakim_id);
  const adaylar = sid ? [sozlesme(sid)] : V.sozlesme.filter(s => (!is || s.is_turu === is) && eksik(s).length).sort((a, c) => arsivde(a) - arsivde(c) || a.baslangic.localeCompare(c.baslangic));
  if (!adaylar.length) return bildir("Bakım girilecek ay yok. Önce sözleşme ekleyin.", true);
  const oneri = (ad, l) => `<datalist id="l-${ad}">${[...new Set(l)].map(x => `<option value="${e(x)}">`).join("")}</datalist>`;
  formAc(b.id ? "Aylık Bakımı Düzenle" : "Yeni Aylık Bakım Kaydı",
    kutu("no", "Otomatik Bakım No", b.no || OTOMATIK, { mono: 1, ek: "readonly" }) + secKutu("ay", "Dönem (Ay / Yıl)", "", { zorunlu: 1, kilit: sid }) +
    secKutu("sozlesme_id", "Bağlı Sözleşme", adaylar.map(s => secenek(s.id, sozlesmeAdi(s))).join(""), { genis: 1, zorunlu: 1, kilit: sid }) +
    kutu("tarih", "Bakımın Yapıldığı Tarih", b.tarih, { tur: "date", zorunlu: 1, ek: `max="${V.bugun}"` }) + kutu("gelen", "Firmadan Gelen Personel", b.gelen, { zorunlu: 1, ek: 'list="l-gelen" placeholder="Örn: Mehmet Demir"' }) +
    kutu("ilgilenen", "Kurumdan İlgilenen Personel", b.ilgilenen, { genis: 1, zorunlu: 1, ek: 'list="l-ilgilenen" placeholder="Örn: Ali Kaya (Teknisyen)"' }) +
    kutu("yapilan", "Yapılan İşlemler / Açıklama", b.yapilan, { genis: 1, cok: 1, zorunlu: 1, ek: 'placeholder="Bakım kapsamında yapılan kontroller, değişen parçalar vb."' }) + dosyaKutu("bakim", b.id) + kutu("notlar", "Notlar", b.notlar, { genis: 1, cok: 1 }) +
    oneri("gelen", V.bakim.map(x => x.gelen)) + oneri("ilgilenen", V.bakim.map(x => x.ilgilenen)),
    async (x, kid) => (await istek("/api/bakim", { id: kid || b.id || null, sozlesme_id: +x.sozlesme_id.value, ay: x.ay.value, ...oku(x, "tarih", "gelen", "yapilan", "ilgilenen", "notlar") })).id,
    {
      dosyaTur: "bakim", tamam: b.id ? "Aylık bakım güncellendi." : "Aylık bakım kaydı eklendi.", yesil: true, kur: x => {
        const bu = V.bugun.slice(0, 7), gun = () => { if (!b.id && !x.tarih.value && x.ay.value === bu) x.tarih.value = V.bugun; };
        const aylar = () => {
          const s = sozlesme(+x.sozlesme_id.value), l = sid ? [{ ay }] : eksik(s), ilk = l.find(a => a.ay === bu) || l[0];
          x.ay.innerHTML = l.map(a => secenek(a.ay, ayAdi(a.ay) + (a.durum === "gecikti" ? " (gecikti)" : ""), a === ilk)).join(""); gun();
        };
        x.sozlesme_id.addEventListener("change", aylar); x.ay.addEventListener("change", gun); aylar();
      }
    });
}

function odemeFormu(sid, id) {
  const o = V.odeme.find(x => x.id === id) || {}, bu = V.bugun.slice(0, 7), ilk = sozlesme(o.sozlesme_id || sid);
  const firmalari = V.firma.filter(f => V.sozlesme.some(s => s.firma_id === f.id));
  const f0 = ilk?.firma_id || +odemeFirma || (firmalari.length === 1 ? firmalari[0].id : 0);
  formAc(id ? "Ödeme Kaydını Düzenle" : "Ödeme Kaydı Ekle",
    `<div class="alan genis"><label for="a-firma_id" class="zorunlu">Firma</label><select id="a-firma_id" name="firma_id"><option value="">Firma seçin</option>${firmalari.map(f => `<option value="${f.id}" ${f.id === f0 ? "selected" : ""}>${e(f.ad)}</option>`).join("")}</select></div>
    <div class="alan genis"><label for="a-sozlesme_id" class="zorunlu">Sözleşme</label><select id="a-sozlesme_id" name="sozlesme_id"></select></div>` +
    kutu("tarih", "Ödeme Tarihi", o.tarih || V.bugun, { tur: "date", zorunlu: 1, ek: `max="${V.bugun}"` }) + paraKutu("tutar", "Ödenen Tutar (TL)", o.tutar, { zorunlu: 1, not: " " }) +
    dosyaKutu("odeme", id) + kutu("aciklama", "Açıklama / Not", o.aciklama, { genis: 1, ek: 'placeholder="Örn: Fatura no"' }),
    async (x, kid) => (await istek("/api/odeme", { id: kid || id || null, sozlesme_id: +x.sozlesme_id.value || null, tarih: x.tarih.value, tutar: paraOku(x, "tutar", "Ödenen tutar"), aciklama: x.aciklama.value })).id,
    {
      dosyaTur: "odeme", tamam: "Ödeme kaydedildi.", kur: x => {
        const kalanYaz = () => {
          const s = sozlesme(+x.sozlesme_id.value), n = $("#n-tutar", x);
          if (!s) { n.textContent = ""; return; }
          const kalan = s.bedel - s.odenen + (o.sozlesme_id === s.id ? o.tutar : 0), fazla = s.bedel > 0 && kurusOku(x.tutar.value) > kalan;
          n.className = fazla ? "uyar" : ""; n.textContent = !s.bedel ? "Sözleşme bedeli girilmemiş." : fazla ? `Kalan tutarı aşıyor (${tl(kalan)}).` : `Kalan: ${tl(kalan)}`;
        };
        const sozlesmeler = () => {
          const l = V.sozlesme.filter(s => s.firma_id === +x.firma_id.value);
          const sec = l.find(s => s === ilk) || l.find(s => s.baslangic <= bu && s.bitis >= bu) || l[0];
          x.sozlesme_id.innerHTML = l.map(s => `<option value="${s.id}" ${s === sec ? "selected" : ""}>${e(s.no)}, ${e(ISLER[s.is_turu])}, ${donem(s)}</option>`).join("") || `<option value="">Önce firma seçin</option>`;
          kalanYaz();
        };
        x.firma_id.addEventListener("change", sozlesmeler); x.addEventListener("input", kalanYaz); sozlesmeler();
      }
    });
}

// ---------- silme ----------
function onayla(baslik, metin, dugme, sinif = "tehlike dolu", simge = "ucgen") {
  const p = $("#onay");
  p.innerHTML = `<form method="dialog"><div class="onay-ic"><i>${ik(simge)}</i><div><h2>${baslik}</h2>${metin}</div></div><footer><button class="duz" value="">İptal</button><button class="${sinif}" value="evet">${dugme}</button></footer></form>`;
  p.returnValue = ""; p.showModal();
  return new Promise(r => p.onclose = () => r(p.returnValue === "evet"));
}
async function kayitSil(tur, idler) {
  const n = idler.length, kapsam = [];
  if (tur === "atolye") { const u = V.urun.filter(x => idler.includes(x.atolye_id)).length; if (u) kapsam.push(`${u} ürün fiyatı`); }
  if (tur === "firma" || tur === "sozlesme") {
    const s = V.sozlesme.filter(x => idler.includes(tur === "firma" ? x.firma_id : x.id)).map(x => x.id);
    if (tur === "firma" && s.length) kapsam.push(`${s.length} sözleşme`);
    const b = V.bakim.filter(x => s.includes(x.sozlesme_id)).length, o = V.odeme.filter(x => s.includes(x.sozlesme_id)).length;
    if (b) kapsam.push(`${b} bakım kaydı`);
    if (o) kapsam.push(`${o} ödeme`);
  }
  const ad = EK_SIL[tur] ? idler.map(i => EK_SIL[tur](V[tur].find(k => k.id === i))) : tur === "kalem" ? idler.map(i => V.kalem.find(k => k.id === i).ad) : tur === "firma" ? idler.map(i => firma(i).ad) : tur === "sozlesme" ? idler.map(i => sozlesme(i).no) : tur === "bakim" ? idler.map(i => ayAdi(bakim(i).ay)) : idler.map(i => tl(V.odeme.find(o => o.id === i).tutar));
  if (!await onayla(`${n} ${TUR_ADI[tur]} silinsin mi?`, `<p>${ad.slice(0, 8).map(e).join(", ")}${n > 8 ? ` ve ${n - 8} kayıt daha` : ""}</p>${kapsam.length ? `<p style="margin-top:10px"><strong>Bunlara bağlı ${kapsam.join(", ")} da silinecek.</strong></p>` : ""}`, `${n} kaydı sil`)) return false;
  const v = await istek("/api/sil", { tur, idler });
  secim.idler.clear(); await yenile(); bildir(`${v.silinen} ${TUR_ADI[tur]} silindi.`);
  return true;
}

// ---------- olaylar ----------
document.addEventListener("click", async ev => {
  const h = ev.target.closest("button, a"), d = h?.dataset;
  if (!d) return;
  try {
    if ("kalem" in d) kalemFormu(+d.kalem);
    else if ("firma" in d) firmaFormu(+d.firma);
    else if ("sozlesmeYeni" in d) sozlesmeFormu(d.sozlesmeYeni);
    else if (d.sozlesme) sozlesmeFormu(sozlesme(+d.sozlesme).is_turu, +d.sozlesme);
    else if (d.yenile) sozlesmeFormu(sozlesme(+d.yenile).is_turu, 0, sozlesme(+d.yenile));
    else if ("bakimYeni" in d) bakimFormu(0, "", d.bakimYeni);
    else if (d.gider) giderFormu(+d.gider);
    else if (d.bakim) { const [s, a] = d.bakim.split("|"); bakimFormu(+s, a); }
    else if ("odemeYeni" in d) odemeFormu(+d.odemeYeni);
    else if ("tumUyarilar" in d) { tumUyarilar = !tumUyarilar; ciz(); }
    else if (d.odemeGit) odemeFirma = d.odemeGit;
    else if (d.odeme) odemeFormu(0, +d.odeme);
    else if (d.sil) { const [t, i] = d.sil.split("|"); if (await kayitSil(t, [+i])) h.closest("dialog li")?.remove(); }
    else if ("topluSil" in d) await kayitSil(secim.tur, [...secim.idler]);
    else if ("arsivIs" in d) { ara = { metin: "", is: d.arsivIs }; aramaYeri = "#/arsiv"; }
    else if (d.dosyaSil) {
      const x = V.dosya.find(y => y.id === +d.dosyaSil);
      if (await onayla("Dosya silinsin mi?", `<p>${e(x.ad)}</p>`, "Dosyayı sil")) { await istek("/api/sil", { tur: "dosya", idler: [x.id] }); h.closest("li").remove(); await yenile(); }
    }
    else if ("vazgec" in d) $("#pencere").close();
    else if ("yazdir" in d) print();
  } catch (x) { bildir(x.message, true); }
});
document.addEventListener("change", ev => {
  const t = ev.target, d = t.dataset;
  if (d.sec) { secim.idler[t.checked ? "add" : "delete"](+d.sec); secimGoster(); }
  else if ("hepsi" in d) { $$("[data-sec]").forEach(k => secim.idler[t.checked ? "add" : "delete"](+k.dataset.sec)); secimGoster(); }
  else if (d.suz) { suz[d.suz] = t.value; ciz(); }
  else if (t.id === "ode-firma") { odemeFirma = t.value; ciz(); }
  else if (t.id === "ara-is") { ara.is = t.value; $("#arsiv-sonuc").innerHTML = arsivSonuc(); secimGoster(); }
});
document.addEventListener("input", ev => {
  if (ev.target.id === "ara") { ara.metin = ev.target.value; $("#arsiv-sonuc").innerHTML = arsivSonuc(); secimGoster(); }
});
function temaYaz() {
  const acik = document.documentElement.dataset.tema === "acik", ad = acik ? "Koyu temaya geç" : "Açık temaya geç";
  $("#tema").innerHTML = ik(acik ? "ay" : "gunes"); $("#tema").title = ad; $("#tema").setAttribute("aria-label", ad);
  $("meta[name=theme-color]").content = acik ? "#f1f5f9" : "#0b1120";
}
$("#tema").onclick = () => {
  const acik = document.documentElement.dataset.tema !== "acik";
  if (acik) document.documentElement.dataset.tema = "acik"; else delete document.documentElement.dataset.tema;
  try { localStorage.gorunum = acik ? "acik" : "koyu"; } catch {}
  temaYaz();
};
temaYaz();
$("#yedek-indir").insertAdjacentHTML("afterbegin", ik("indir")); $("#yedek-don").insertAdjacentHTML("afterbegin", ik("geri")); $("#uyari-hap").insertAdjacentHTML("afterbegin", ik("zil")); $("#yenilikler").insertAdjacentHTML("afterbegin", ik("bilgi")); $("#kullanicilar").insertAdjacentHTML("afterbegin", ik("kisi")); $("#sifrem").insertAdjacentHTML("afterbegin", ik("kisi"));
$("#sifrem").onclick = () => EK_FORM.sifrem();
$("#cikis").onclick = async () => { try { await istek("/api/cikis", {}); } catch (x) { return bildir(x.message, true); } location.hash = "#/"; location.reload(); };
$("#yil").onchange = ev => { yil = ev.target.value; ciz(); };
// Geri düğmesi: programda gezilen sayfa sayısı tutulur; önceki sayfa yoksa ana menüye döner
let derinlik = history.state?.d ?? 0;
history.replaceState({ d: derinlik }, "");
$("#geri").insertAdjacentHTML("afterbegin", ik("sol"));
$("#geri").onclick = () => { if (derinlik > 0) history.back(); else location.hash = "#/"; };
$("#menu").addEventListener("click", ev => {
  const h = ev.target.closest("[data-acilir]");
  if (!h || !(ev.target.closest(".ac") || "yerinde" in h.dataset)) return;
  ev.preventDefault();
  const ad = h.dataset.acilir;
  menuAcik[ad] = h.getAttribute("aria-expanded") !== "true"; ciz(); $(`[data-acilir="${ad}"]`)?.focus();
});
addEventListener("hashchange", () => {
  // Listeden bir kaydı açıp Geri ile dönünce arama durur, başka sekmeye geçince silinir
  if (location.hash !== aramaYeri && !["ihale", "ihalecikti", "sozlesme", "temindosya"].includes(location.hash.split("/")[1])) { ara = { metin: "", is: "" }; aramaTemizle(); aramaYeri = location.hash; }
  menuAcik = {}; derinlik = history.state?.d ?? derinlik + 1; history.replaceState({ d: derinlik }, ""); secim.idler.clear(); ciz(); scrollTo(0, 0); });

// ---------- güncelleme ----------
let SR = null;
async function surumBak() {
  try { SR = await istek("/api/surum"); } catch { return; }
  $("#surum").textContent = `Sürüm ${SR.surum}`;
  guncelleGoster();
}
function guncelleGoster() {
  const d = $("#guncelle"); d.hidden = !SR?.yeni || !V || !yoneticiMi();
  if (!d.hidden) { d.innerHTML = `${ik("indir")}Güncelle`; d.title = `Yeni sürüm var: ${SR.yeni.surum}`; }
}
surumBak(); setTimeout(surumBak, 4000); setTimeout(surumBak, 12000); setInterval(surumBak, 600000);
$("#guncelle").onclick = async () => {
  const y = SR.yeni, ilk = SR.acilis, p = $("#onay");
  if (!await onayla(`Sürüm ${e(y.surum)} kurulsun mu?`, `${y.yenilikler.length ? `<ul>${y.yenilikler.map(m => `<li>${e(m)}</li>`).join("")}</ul>` : ""}<p>Kayıtlarınız silinmez, önce yedekleri alınır. Program kısa süre kapanıp bu pencerede yeniden açılır.</p>`, "Güncelle", "birincil", "indir")) return;
  try { await istek("/api/guncelle", {}); } catch (x) { return bildir(x.message, true); }
  p.innerHTML = `<div class="onay-ic"><i>${ik("indir")}</i><div><h2>Güncelleniyor</h2><p role="status"></p><progress max="100"></progress></div></div>`;
  p.oncancel = ev => ev.preventDefault(); p.showModal();
  const yaz = m => { const s = $("p", p); if (s.textContent !== m) s.textContent = m; };
  for (let i = 0; ; i++) {
    let v = null;
    try { v = await (await fetch("/api/surum")).json(); } catch {}
    if (v && v.acilis !== ilk) return location.reload();
    if (v?.hata && !v.asama) { p.oncancel = null; p.close(); return bildir(v.hata, true); }
    if (v?.asama === "iniyor") { yaz("Yeni sürüm indiriliyor…"); $("progress", p).value = v.yuzde; }
    else { yaz(i > 180 ? "Beklenenden uzun sürdü. Bu pencereyi kapatıp programı yeniden açın." : "Kuruluyor. Pencereyi kapatmayın, program birazdan kendiliğinden açılır."); $("progress", p).removeAttribute("value"); }
    await new Promise(r => setTimeout(r, 700));
  }
};

// Program, pencere kapanınca kendini kapatır.
const ses = () => fetch("/api/ses", { method: "POST", body: V ? "1" : "" }).catch(() => {});
ses(); setInterval(ses, 20000);
addEventListener("pagehide", () => navigator.sendBeacon("/api/kapandi"));
addEventListener("pageshow", ev => ev.persisted && ses());
// Gece açık kalan pencerede gün değişince uyarılar tazelensin.
addEventListener("focus", () => { if (V && !$("dialog[open]")) yenile().catch(x => bildir(x.message, true)); });
// Pencere yeni açıldıysa (yenileme değil) sunucu, kapanan pencereden kalan girişi geçersiz sayar
let yeniPencere = true;
try { yeniPencere = !sessionStorage.acik; } catch {}
yenile(yeniPencere ? "?yeni=1" : "").catch(x => $("#sayfa").innerHTML = `<section class="kart bos">${e(x.message)}</section>`);
