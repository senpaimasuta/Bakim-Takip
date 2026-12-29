"""İşyurdu bölümleri: telefon rehberi, atölyeler ve fiyatlar, maliyetler, ihaleler, doğrudan temin, notlar ve ajanda.

Excel'den aktarma da buradadır. Kişi ve firma bilgisi koda yazılmaz; hepsi kullanıcının dosyasından okunur.
"""
import io
import json
import re
from contextlib import closing
from datetime import date, datetime

import tablolar
import sunucu as s  # karşılıklı içe aktarma: s.* yalnız fonksiyonların içinde kullanılır

SEMA = """
CREATE TABLE IF NOT EXISTS rehber (
  id INTEGER PRIMARY KEY AUTOINCREMENT, grup TEXT NOT NULL CHECK (grup IN ('firma','personel','kurum')),
  ad TEXT NOT NULL, kurum TEXT NOT NULL DEFAULT '', birim TEXT NOT NULL DEFAULT '', yetkili TEXT NOT NULL DEFAULT '',
  telefon TEXT NOT NULL DEFAULT '', telefon2 TEXT NOT NULL DEFAULT '', dahili TEXT NOT NULL DEFAULT '', eposta TEXT NOT NULL DEFAULT '',
  vkn TEXT NOT NULL DEFAULT '', tckn TEXT NOT NULL DEFAULT '', dogum_tarihi TEXT NOT NULL DEFAULT '', notlar TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS atolye (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ad TEXT NOT NULL, sef TEXT NOT NULL DEFAULT '',
  yedek1 TEXT NOT NULL DEFAULT '', yedek2 TEXT NOT NULL DEFAULT '', notlar TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS urun (
  id INTEGER PRIMARY KEY AUTOINCREMENT, atolye_id INTEGER NOT NULL REFERENCES atolye(id) ON DELETE CASCADE,
  ad TEXT NOT NULL, kdv INTEGER NOT NULL, haric INTEGER NOT NULL, dahil INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS maliyet (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ad TEXT NOT NULL, yil INTEGER NOT NULL, talep INTEGER NOT NULL DEFAULT 0, onceki INTEGER NOT NULL DEFAULT 0,
  kalemler TEXT NOT NULL DEFAULT '[]', imzalar TEXT NOT NULL DEFAULT '[]', notlar TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS ihale (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ad TEXT NOT NULL, ikn TEXT NOT NULL DEFAULT '', kisim TEXT NOT NULL DEFAULT '', tarih TEXT NOT NULL,
  yaklasik INTEGER NOT NULL DEFAULT 0, firma TEXT NOT NULL DEFAULT '', vkn TEXT NOT NULL DEFAULT '', tckn TEXT NOT NULL DEFAULT '',
  telefon TEXT NOT NULL DEFAULT '', sozlesme_tarihi TEXT NOT NULL DEFAULT '', pul_harc INTEGER NOT NULL DEFAULT 0,
  kalemler TEXT NOT NULL DEFAULT '[]', teslimler TEXT NOT NULL DEFAULT '[]', notlar TEXT NOT NULL DEFAULT '',
  tamamlandi INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS notlar (
  id INTEGER PRIMARY KEY AUTOINCREMENT, baslik TEXT NOT NULL, metin TEXT NOT NULL DEFAULT '', tarih TEXT NOT NULL DEFAULT '', saat TEXT NOT NULL DEFAULT '',
  yapildi INTEGER NOT NULL DEFAULT 0, degisti TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS gorevli (id INTEGER PRIMARY KEY AUTOINCREMENT, ad TEXT NOT NULL, unvan TEXT NOT NULL DEFAULT '',
  satinalma INTEGER NOT NULL DEFAULT 0);  -- 1 başkan, 2 ve 3 üye
CREATE TABLE IF NOT EXISTS temin (
  id INTEGER PRIMARY KEY AUTOINCREMENT, no TEXT NOT NULL DEFAULT '', yer TEXT NOT NULL, tertip TEXT NOT NULL DEFAULT '',
  t1 TEXT NOT NULL, son TEXT NOT NULL DEFAULT '', t2 TEXT NOT NULL DEFAULT '', t3 TEXT NOT NULL DEFAULT '',
  firmalar TEXT NOT NULL, kalemler TEXT NOT NULL, gorevliler TEXT NOT NULL,
  ty TEXT NOT NULL DEFAULT '', tp TEXT NOT NULL DEFAULT '');  -- t1 lüzum, ty yaklaşık maliyet, tp piyasa tutanağı, t2 onay, t3 muayene
CREATE TABLE IF NOT EXISTS fiyatkarar (
  id INTEGER PRIMARY KEY AUTOINCREMENT, atolye_id INTEGER REFERENCES atolye(id) ON DELETE SET NULL, atolye TEXT NOT NULL,
  karar_tarihi TEXT NOT NULL, karar_no TEXT NOT NULL DEFAULT '', gecerlilik TEXT NOT NULL, gundem TEXT NOT NULL, metin TEXT NOT NULL,
  kdv INTEGER NOT NULL, dahil_goster INTEGER NOT NULL DEFAULT 1, kalemler TEXT NOT NULL, imzacilar TEXT NOT NULL,
  islendi INTEGER NOT NULL DEFAULT 0);  -- fiyatları listeye: 0 geçerlilik tarihinde işlenecek, 1 işlendi, 2 işlenmesin
CREATE TABLE IF NOT EXISTS kurul (id INTEGER PRIMARY KEY AUTOINCREMENT, rol TEXT NOT NULL UNIQUE, ad TEXT NOT NULL, unvan TEXT NOT NULL DEFAULT '',
  yer TEXT NOT NULL DEFAULT '');  -- fiyat kararlarında kendiliğinden gelen imzacılar; yer: doğrudan temindeki görevi
"""
TABLOLAR = {"rehber": "id", "atolye": "id", "urun": "atolye_id, id", "maliyet": "yil DESC, id", "ihale": "tarih DESC, id", "notlar": "tarih, saat, id",
            "gorevli": "id", "temin": "t1 DESC, id DESC", "fiyatkarar": "karar_tarihi DESC, id DESC", "kurul": "id"}
JSON_ALAN = {"maliyet": ("kalemler", "imzalar"), "ihale": ("kalemler", "teslimler"), "temin": ("firmalar", "kalemler", "gorevliler"), "fiyatkarar": ("kalemler", "imzacilar")}
GRUP = {"firma": "Firma", "personel": "Personel", "kurum": "Kurum"}


def oku(b):
    if kararlari_isle(b):
        b.commit()
    v = {t: [dict(r) for r in b.execute(f"SELECT * FROM {t} ORDER BY {sira}")] for t, sira in TABLOLAR.items()}
    for t, alanlar in JSON_ALAN.items():
        for k in v[t]:
            for a in alanlar:
                k[a] = json.loads(k[a])
    kisim_no = lambda i: int(m[0]) if (m := re.match(r"\d+", i["kisim"])) else 0
    v["ihale"].sort(key=lambda i: (i["ikn"], kisim_no(i)))
    v["ihale"].sort(key=lambda i: i["tarih"], reverse=True)  # yeni ihale üstte, kısımlar kendi içinde sıralı
    return v


# ---------- kayıt ----------

def rakam(v, alan, etiket, hane):
    no = s.metin(v, alan, etiket)
    if no and not re.fullmatch(rf"[0-9]{{{hane}}}", no):
        raise s.Hata(f"{etiket} tam {hane} rakam olmalıdır.")
    return no


def yil_al(v):
    y = v.get("yil")
    if type(y) is not int or not 2000 <= y <= 2100:
        raise s.Hata("Yıl 2000 ile 2100 arasında olmalıdır.")
    return y


def satirlar(v, alan):
    l = v.get(alan) or []
    if not isinstance(l, list) or len(l) > 200 or any(not isinstance(x, dict) for x in l):
        raise s.Hata("Satırlar okunamadı. Sayfayı yenileyip tekrar deneyin.")
    return l


def paket(l):
    return json.dumps(l, ensure_ascii=False)


def rehber_kaydet(b, v):
    if v.get("grup") not in GRUP:
        raise s.Hata("Grup seçin.")
    a = {"grup": v["grup"], "ad": s.metin(v, "ad", "Ad", True), "vkn": rakam(v, "vkn", "Vergi numarası", 10), "tckn": rakam(v, "tckn", "T.C. kimlik numarası", 11),
         "dogum_tarihi": s.tarih_al(v, "dogum_tarihi", "Doğum tarihi", False, True, 1900), "notlar": s.metin(v, "notlar", "Notlar", en_cok=4000)}
    for alan, ad in (("kurum", "Kurum"), ("birim", "Birim"), ("yetkili", "Yetkili"), ("telefon", "Telefon"), ("telefon2", "İkinci telefon"),
                     ("dahili", "Dahili telefon"), ("eposta", "E-posta")):
        a[alan] = s.metin(v, alan, ad)
    return s.yaz(b, "rehber", v.get("id"), a)


def atolye_kaydet(b, v):
    ad = s.metin(v, "ad", "Atölye adı", True, 80)
    if any(s.sade(x["ad"]) == s.sade(ad) for x in b.execute("SELECT ad FROM atolye WHERE id <> ?", (v.get("id") or 0,))):
        raise s.Hata(f"{ad} zaten kayıtlı.")
    return s.yaz(b, "atolye", v.get("id"), {"ad": ad, "sef": s.metin(v, "sef", "Atölye şefi"), "yedek1": s.metin(v, "yedek1", "1. yedek görevli"),
                                            "yedek2": s.metin(v, "yedek2", "2. yedek görevli"), "notlar": s.metin(v, "notlar", "Notlar", en_cok=4000)})


def urun_kaydet(b, v):
    atolye = s.tek(b, "atolye", s.tam(v, "atolye_id"))["id"]
    ad = s.metin(v, "ad", "Ürün ya da hizmet adı", True)
    if any(s.sade(x["ad"]) == s.sade(ad) for x in b.execute("SELECT ad FROM urun WHERE atolye_id = ? AND id <> ?", (atolye, v.get("id") or 0))):
        raise s.Hata(f"{ad} bu atölyede zaten var.")
    if type(v.get("kdv")) is not int or not 0 <= v["kdv"] <= 100:
        raise s.Hata("KDV oranı 0 ile 100 arasında olmalıdır.")
    haric, dahil = s.kurus(v, "haric", "KDV hariç fiyat", False), s.kurus(v, "dahil", "KDV dahil fiyat", False)
    if dahil < haric:
        raise s.Hata("KDV dahil fiyat, KDV hariç fiyattan düşük olamaz.")
    return s.yaz(b, "urun", v.get("id"), {"atolye_id": atolye, "ad": ad, "kdv": v["kdv"], "haric": haric, "dahil": dahil})


def maliyet_kaydet(b, v):
    ad, yil = s.metin(v, "ad", "Ürün adı", True), yil_al(v)
    if any(s.sade(x["ad"]) == s.sade(ad) for x in b.execute("SELECT ad FROM maliyet WHERE yil = ? AND id <> ?", (yil, v.get("id") or 0))):
        raise s.Hata(f"{yil} yılı {ad} maliyeti zaten kayıtlı.")
    kalemler = [{"ad": s.metin(k, "ad", "Gider adı", True), "tutar": s.kurus(k, "tutar", "Gider tutarı"), "not": s.metin(k, "not", "Gider notu")} for k in satirlar(v, "kalemler")]
    if not kalemler:
        raise s.Hata("En az bir gider satırı girin.")
    imzalar = [{"ad": s.metin(k, "ad", "İmzalayan", True, 100), "gorev": s.metin(k, "gorev", "Görevi", en_cok=100)} for k in satirlar(v, "imzalar")]
    return s.yaz(b, "maliyet", v.get("id"), {"ad": ad, "yil": yil, "talep": s.kurus(v, "talep", "Talep edilen fiyat"), "onceki": s.kurus(v, "onceki", "Önceki yılın fiyatı"),
                                             "kalemler": paket(kalemler), "imzalar": paket(imzalar), "notlar": s.metin(v, "notlar", "Notlar", en_cok=4000)})


def hepsi_alindi(teslimler):
    return bool(teslimler) and all(t["alindi"] for t in teslimler)


def tamamlandi_alani_ekle(b):
    """1.15'ten önceki ihale tablosu: bütün teslimleri alınmış ihaleler tamamlanmış sayılır."""
    b.execute("ALTER TABLE ihale ADD COLUMN tamamlandi INTEGER NOT NULL DEFAULT 0")
    for i in b.execute("SELECT id, teslimler FROM ihale").fetchall():
        if hepsi_alindi(json.loads(i["teslimler"])):
            b.execute("UPDATE ihale SET tamamlandi = 1 WHERE id = ?", (i["id"],))


def ihale_kaydet(b, v):
    a = {"ad": s.metin(v, "ad", "Alımın adı", True), "ikn": s.metin(v, "ikn", "İhale kayıt no", en_cok=60), "kisim": s.metin(v, "kisim", "Kısım"),
         "tarih": s.tarih_al(v, "tarih", "İhale tarihi"), "yaklasik": s.kurus(v, "yaklasik", "Yaklaşık maliyet"), "firma": s.metin(v, "firma", "Firma"),
         "vkn": rakam(v, "vkn", "Vergi numarası", 10), "tckn": rakam(v, "tckn", "T.C. kimlik numarası", 11), "telefon": s.metin(v, "telefon", "Telefon"),
         "sozlesme_tarihi": s.tarih_al(v, "sozlesme_tarihi", "Sözleşme tarihi", False), "pul_harc": 1 if v.get("pul_harc") else 0,
         "notlar": s.metin(v, "notlar", "Notlar", en_cok=4000)}
    if a["ikn"] and any(s.sade(x["kisim"]) == s.sade(a["kisim"]) for x in b.execute("SELECT kisim FROM ihale WHERE ikn = ? AND id <> ?", (a["ikn"], v.get("id") or 0))):
        raise s.Hata(f"{a['ikn']} {a['kisim']} zaten kayıtlı.")
    kalemler = []
    for k in satirlar(v, "kalemler"):
        m = k.get("miktar")
        if type(m) not in (int, float) or not 0 < m < 10**10:
            raise s.Hata("Kalemlerin miktarı sıfırdan büyük olmalıdır.")
        kalemler.append({"ad": s.metin(k, "ad", "Kalem adı", True), "miktar": m, "fiyat": s.kurus(k, "fiyat", "Birim fiyat")})
    teslimler = [{"ad": s.metin(k, "ad", "Teslim açıklaması", True), "tarih": s.tarih_al(k, "tarih", "Teslim tarihi"), "alindi": bool(k.get("alindi"))} for k in satirlar(v, "teslimler")]
    # Son teslim alınınca ihale tamamlananlara geçer, teslim geri alınırsa aktife döner. Teslimler değişmediyse kullanıcının seçimi geçerlidir.
    eski = s.tek(b, "ihale", v["id"]) if v.get("id") else None
    bitti = hepsi_alindi(teslimler)
    if eski and hepsi_alindi(json.loads(eski["teslimler"])) != bitti:
        a["tamamlandi"] = int(bitti)
    elif "tamamlandi" in v:
        a["tamamlandi"] = 1 if v["tamamlandi"] else 0
    elif not eski:
        a["tamamlandi"] = int(bitti)
    return s.yaz(b, "ihale", v.get("id"), {**a, "kalemler": paket(kalemler), "teslimler": paket(teslimler)})


def not_kaydet(b, v):
    """Tarihi olan kayıt ajandaya, olmayan notlara girer."""
    a = {"baslik": s.metin(v, "baslik", "Başlık", bool(v.get("tarih"))), "metin": s.metin(v, "metin", "Açıklama", en_cok=20000), "tarih": s.tarih_al(v, "tarih", "Tarih", False),
         "saat": s.metin(v, "saat", "Saat"), "degisti": datetime.now().isoformat(timespec="seconds")}
    if not a["baslik"] and not a["metin"]:
        raise s.Hata("Not boş olamaz.")
    if a["saat"] and not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", a["saat"]):
        raise s.Hata("Saat geçerli değil.")
    if not a["tarih"]:
        a["saat"], a["yapildi"] = "", 0
    elif "yapildi" in v:
        a["yapildi"] = 1 if v["yapildi"] else 0
    return s.yaz(b, "notlar", v.get("id"), a)


def gorevli_kaydet(b, v):
    ad = s.metin(v, "ad", "Ad soyad", True, 100)
    unvan = s.metin(v, "unvan", "Unvan", en_cok=100)
    if gorevli_bul(b, ad, unvan, v.get("id")):
        raise s.Hata(f"{ad} {'bu unvanla ' if unvan else ''}zaten kayıtlı.{'' if unvan else ' Aynı kişiyi ikinci kez eklemek için farklı bir unvan yazın.'}")
    return s.yaz(b, "gorevli", v.get("id"), {"ad": ad, "unvan": unvan})


def gorevli_bul(b, ad, unvan, haric=None):
    """Aynı kişi farklı unvanla ayrıca kayıtlı olabilir (İKM ile İ.K.M. aynı unvandır). Unvan verilmezse ad yeter."""
    duz = lambda u: re.sub(r"\W", "", s.sade(u))
    ayni = [x for x in b.execute("SELECT id, ad, unvan FROM gorevli WHERE id <> ? ORDER BY id", (haric or 0,)) if s.sade(x["ad"]) == s.sade(ad)]
    return next((x["id"] for x in ayni if not duz(unvan) or duz(x["unvan"]) == duz(unvan)), None)


def gorevli_al(b, kisi):
    """Formda seçilen kişinin kayıt no'su. Atölye kaydından seçilen, personelde olmayan kişi {ad, unvan} gelir ve personele eklenir."""
    if isinstance(kisi, dict):
        return gorevli_bul(b, s.metin(kisi, "ad", "Ad soyad", True, 100), s.metin(kisi, "unvan", "Unvan", en_cok=100)) or gorevli_kaydet(b, {"ad": kisi["ad"], "unvan": kisi.get("unvan")})
    if kisi and not b.execute("SELECT 1 FROM gorevli WHERE id = ?", (kisi,)).fetchone():
        raise s.Hata("Seçilen personel bulunamadı. Sayfayı yenileyip tekrar deneyin.")
    return kisi or 0


def satinalma_kaydet(b, v):
    """Satın alma personeli: başkan ve iki üye. Yeni dosyada alım yapacak görevliler olarak gelir."""
    idler = [gorevli_al(b, k) for k in (list(v.get("uyeler") or []) + [0] * 3)[:3]]
    adlar = [s.sade(s.tek(b, "gorevli", i)["ad"]) for i in idler if i]
    if len(set(adlar)) < len(adlar):
        raise s.Hata("Aynı kişi iki yere seçilemez.")
    b.execute("UPDATE gorevli SET satinalma = 0")
    b.executemany("UPDATE gorevli SET satinalma = ? WHERE id = ?", [(n, i) for n, i in enumerate(idler, 1) if i])
    return idler[0]


GOREVLER = ("talep", "mudur", *(g + n for g in ("alim", "asil", "yedek") for n in "012"))


def temin_no(no, t1):
    """2026-3 ve 03 -> 3: yalnız sıra saklanır, yılı lüzum tarihinden gelir. Başka biçimdeki numara olduğu gibi kalır."""
    m = re.fullmatch(r"(?:(\d{4})\s*-\s*)?0*([1-9]\d*)", no, re.A)
    return m[2] if m and m[1] in (None, t1[:4]) else no


def temin_kaydet(b, v):
    """Doğrudan temin dosyası. fiyat: yaklaşık maliyet için üç firmanın fiyatı; piyasa: tutanakta değiştirilen fiyat ya da None."""
    a = {"no": s.metin(v, "no", "Doğrudan temin no", en_cok=60), "yer": s.metin(v, "yer", "Ne için istenildiği", True), "tertip": s.metin(v, "tertip", "Bütçe tertibi", en_cok=60),
         "t1": s.tarih_al(v, "t1", "Lüzum tarihi"), "son": s.tarih_al(v, "son", "Son teklif tarihi", False), "t2": s.tarih_al(v, "t2", "Onay tarihi", False),
         "t3": s.tarih_al(v, "t3", "Muayene tarihi", False),
         "ty": s.tarih_al(v, "ty", "Yaklaşık maliyet tarihi", False), "tp": s.tarih_al(v, "tp", "Tutanak tarihi", False)}
    a["no"] = temin_no(a["no"], a["t1"])
    uclu = lambda k, alan: (list(k.get(alan) or []) + [None] * 3)[:3]
    fiyat = lambda x, ad: s.kurus({"f": x}, "f", f"{ad} fiyatı")
    kalemler = []
    for k in satirlar(v, "kalemler"):
        ad, m = s.metin(k, "ad", "Malzeme adı", True), k.get("miktar")
        if type(m) not in (int, float) or not 0 <= m < 10**10:
            raise s.Hata(f"{ad} için miktar geçerli değil.")
        kalemler.append({"ad": ad, "miktar": m, "birim": s.metin(k, "birim", "Birim", en_cok=20) or "ADET",
                         "fiyat": [fiyat(x, ad) for x in uclu(k, "fiyat")], "piyasa": [None if x is None else fiyat(x, ad) for x in uclu(k, "piyasa")]})
    if not kalemler:
        raise s.Hata("En az bir malzeme girin.")
    g = v.get("gorevliler") or {}
    firmalar = [s.metin({"f": x}, "f", "Firma adı") for x in uclu(v, "firmalar")]
    gorevliler = {k: gorevli_al(b, g.get(k)) for k in GOREVLER}
    return s.yaz(b, "temin", v.get("id"), {**a, "firmalar": paket(firmalar), "kalemler": paket(kalemler), "gorevliler": paket(gorevliler)})


def atolye_kisi(yazi):
    """Atölye kaydındaki "Ad SOYAD (İKM)" -> ad ve unvan (İ.K.M.); web'deki atolyeKisi ile aynı."""
    m = re.fullmatch(r"(.*?)\s*(?:\(([^)]*)\))?", yazi.strip())
    u = (m[2] or "").strip()
    return {"ad": m[1], "unvan": ".".join(u) + "." if 2 <= len(u) <= 5 and u.isalpha() and u.isupper() else u}


def varsayilan_gorevliler(b, atolye=None):
    """Excel'den alınan dosyanın görevlileri; web'deki yeni dosya formuyla (EK_FORM.temin) aynı kurallar."""
    kisiler = [dict(x) for x in b.execute("SELECT * FROM gorevli ORDER BY id")]
    son = b.execute("SELECT gorevliler FROM temin ORDER BY id DESC LIMIT 1").fetchone()
    g = {k: d if any(x["id"] == d for x in kisiler) else 0 for k, d in (json.loads(son["gorevliler"]) if son else {}).items() if k in GOREVLER}
    g.update(talep=0, asil1=0, asil2=0)
    if mudur := next((k["id"] for k in kisiler if re.search(r"kurumu? müdürü(?! yard)", s.sade(k["unvan"]))), 0):
        g["mudur"] = mudur
    if any(k["satinalma"] for k in kisiler):
        g.update({f"alim{n}": next((k["id"] for k in kisiler if k["satinalma"] == n + 1), 0) for n in range(3)})
    adi = lambda d: s.sade(d["ad"] if isinstance(d, dict) else next((k["ad"] for k in kisiler if k["id"] == d), ""))
    for k in b.execute("SELECT * FROM kurul WHERE yer <> '' ORDER BY id").fetchall():
        ayni = [x for x in kisiler if s.sade(x["ad"]) == s.sade(k["ad"])]
        kim = next((x["id"] for x in ayni if SORUMLU[k["rol"]].match(s.sade(x["unvan"]))), None) or (ayni[0]["id"] if ayni else {"ad": k["ad"], "unvan": k["unvan"]})
        for x in grubu(k["yer"]):
            if g.get(x) and adi(g[x]) == s.sade(k["ad"]):
                g[x] = 0
        g[k["yer"]] = kim
    if atolye:
        def bul(yazi):
            k = atolye_kisi(yazi)
            return k["ad"] and (gorevli_bul(b, k["ad"], k["unvan"]) or gorevli_bul(b, k["ad"], "") or k)
        g["talep"] = g["asil1"] = bul(atolye["sef"])
        g["asil2"] = bul(atolye["yedek1"])
        for x in ("asil0", "yedek0", "yedek1", "yedek2"):  # aynı kişi hem üye hem başkan ya da yedek olmasın
            if g.get(x) and adi(g[x]) in {adi(g[y]) for y in ("asil1", "asil2") if g[y]}:
                g[x] = 0
    return g


def temin_tarihleri_ekle(b):
    """1.19'a kadar yaklaşık maliyet lüzum tarihini, piyasa tutanağı onay tarihini kullanıyordu; eski dosyaların evrakı değişmez."""
    for alan, kaynak in (("ty", "t1"), ("tp", "t2")):
        b.execute(f"ALTER TABLE temin ADD COLUMN {alan} TEXT NOT NULL DEFAULT ''")
        b.execute(f"UPDATE temin SET {alan} = {kaynak}")


def gorevli_silinebilir(b, idler):
    """Bir dosyada imzası olan personel silinirse evraklar imzasız kalır."""
    for t in b.execute("SELECT yer, gorevliler FROM temin"):
        for i in set(json.loads(t["gorevliler"]).values()) & set(idler):
            raise s.Hata(f"{s.tek(b, 'gorevli', i)['ad']}, {t['yer']} dosyasında görevli, silinemez. Önce o dosyada başkasını seçin.")


def temin_aktar(icerik):
    """Bu bölümden önce kullanılan dogrudan_temin.html sayfasının yedek dosyası (json). Kayıtlı olanlar ikinci kez eklenmez."""
    try:
        v = json.loads(icerik.decode("utf-8-sig"))
        kisiler = [(str(p["id"]), {"ad": p["ad"], "unvan": p.get("unvan", "")}) for p in v["per"] if str(p["ad"]).strip()]
        krs = lambda x: None if x is None else round(float(x or 0) * 100)
        dosyalar = [{**{a: k["m"].get(a) or "" for a in ("no", "yer", "tertip", "t1", "son", "t2", "t3")}, "ty": k["m"].get("t1") or "", "tp": k["m"].get("t2") or "", "firmalar": k["firms"], "s": k["s"],
                     "kalemler": [{"ad": x["ad"], "miktar": x["mik"] or 0, "birim": x["br"], "fiyat": [krs(f) or 0 for f in x["f"]], "piyasa": [krs(f) for f in x.get("g") or []]}
                                  for x in k["items"] if str(x["ad"]).strip()]} for k in v["kayit"]]
    except (ValueError, KeyError, TypeError, AttributeError):
        raise s.Hata("Dosya tanınmadı. Eski doğrudan temin sayfasında Kayıtlar, Yedek al ile inen dosyayı seçin.")
    s.yedekle(s.YEDEKLER / f"aktarma-oncesi-{datetime.now():%Y-%m-%d-%H%M%S-%f}.db")
    sonuc = {"temin": 0, "gorevli": 0, "atlanan": 0, "uyarilar": []}
    with closing(s.baglan()) as b, b:
        no = {}
        for eski, k in kisiler:
            no[eski] = gorevli_bul(b, k["ad"], k["unvan"])
            if not no[eski]:
                no[eski] = gorevli_kaydet(b, k)
                sonuc["gorevli"] += 1
        ozet = lambda: {(x["no"], x["yer"], x["t1"], x["kalemler"]) for x in b.execute("SELECT no, yer, t1, kalemler FROM temin")}
        for k in reversed(dosyalar):
            etiket = " ".join(filter(None, [k["no"], k["yer"]])) or "Adsız dosya"
            onceki = ozet()
            try:
                kid = temin_kaydet(b, {**k, "gorevliler": {g: no.get(str(k["s"].get(g)), 0) for g in GOREVLER}})
            except s.Hata as h:
                sonuc["uyarilar"].append(f"{etiket}: {h} Bu dosya alınmadı.")
                continue
            x = s.tek(b, "temin", kid)
            if (x["no"], x["yer"], x["t1"], x["kalemler"]) in onceki:
                b.execute("DELETE FROM temin WHERE id = ?", (kid,))
                sonuc["atlanan"] += 1
            else:
                sonuc["temin"] += 1
    return sonuc


KARAR_ROLLERI = ("mudur", "mudur2", "muhasebe", "idare", "ek", "ambar", "katip", "sef")  # kararda imza sırası


def imzaci_al(v, alan):
    """Fiyat kararı imzacıları, imza sırasıyla. Ad ve unvan karara yazılır; personel sonradan değişse de eski karar değişmez."""
    l = [{"rol": k.get("rol"), "ad": s.metin(k, "ad", "İmzacı", True, 100), "unvan": s.metin(k, "unvan", "İmzacının unvanı", en_cok=100), "izinli": bool(k.get("izinli"))} for k in satirlar(v, alan)]
    roller, adlar = [k["rol"] for k in l], [s.sade(k["ad"]) for k in l]
    if any(r not in KARAR_ROLLERI for r in roller) or len(set(roller)) < len(roller):
        raise s.Hata("İmzacılar okunamadı. Sayfayı yenileyip tekrar deneyin.")
    for k in l:
        if adlar.count(s.sade(k["ad"])) > 1:
            raise s.Hata(f"{k['ad']} iki yerde imzacı seçilmiş.")
    return sorted(l, key=lambda k: KARAR_ROLLERI.index(k["rol"]))


def kurul_kaydet(b, v):
    l, yer = imzaci_al(v, "uyeler"), {k["rol"]: k["yer"] for k in b.execute("SELECT rol, yer FROM kurul")}
    b.execute("DELETE FROM kurul")
    b.executemany("INSERT INTO kurul (rol, ad, unvan, yer) VALUES (?, ?, ?, ?)", [(k["rol"], k["ad"], k["unvan"], yer.get(k["rol"], "")) for k in l])
    return 0


SORUMLU = {"mudur2": re.compile(r"(kurum |işyurdu )?(2\.?|ikinci) ?müdürü?$"), "idare": re.compile(r"idare memuru")}
SORUMLU_YER = ("", "mudur", "alim0", "alim1", "alim2", "asil0", "yedek0", "yedek1", "yedek2")  # asil1 ve asil2 atölyenin kendi görevlileridir


def grubu(yer):
    """Aynı komisyonun yerleri; bir kişi ikisinde birden olamaz."""
    return [g for g in GOREVLER if g.rstrip("012") in (("alim",) if yer.startswith("alim") else ("mudur",) if yer == "mudur" else ("asil", "yedek"))]


def sorumlu_kaydet(b, v):
    """İşyurdundan sorumlu 2. Müdür ve İdare Memuru: yeni karar, doğrudan temin ve maliyette kendiliğinden gelir. Öbür karar imzacıları değişmez."""
    l, yer = imzaci_al(v, "uyeler"), {k["rol"]: k.get("yer") or "" for k in satirlar(v, "uyeler")}
    if any(k["rol"] not in SORUMLU or yer[k["rol"]] not in SORUMLU_YER for k in l):
        raise s.Hata("Seçim okunamadı. Sayfayı yenileyip tekrar deneyin.")
    secilen = [yer[k["rol"]] for k in l if yer[k["rol"]]]
    if len(set(secilen)) < len(secilen):
        raise s.Hata("Doğrudan teminde ikisi aynı yere seçilemez.")
    for x in b.execute("SELECT ad FROM kurul WHERE rol NOT IN ('mudur2', 'idare')"):
        if any(s.sade(x["ad"]) == s.sade(k["ad"]) for k in l):
            raise s.Hata(f"{x['ad']}, Fiyat Kararları'ndaki Karar İmzacıları'nda başka bir görevde seçili. Önce orada değiştirin.")
    b.execute("DELETE FROM kurul WHERE rol IN ('mudur2', 'idare')")
    b.executemany("INSERT INTO kurul (rol, ad, unvan, yer) VALUES (?, ?, ?, ?)", [(k["rol"], k["ad"], k["unvan"], yer[k["rol"]]) for k in l])
    return 0


def fiyatkarar_kaydet(b, v):
    eski = s.tek(b, "fiyatkarar", v["id"]) if v.get("id") else None
    atolye = {"atolye_id": eski["atolye_id"], "atolye": eski["atolye"]} if eski else {"atolye_id": (a := s.tek(b, "atolye", s.tam(v, "atolye_id")))["id"], "atolye": a["ad"]}
    a = {**atolye, "karar_tarihi": s.tarih_al(v, "karar_tarihi", "Karar tarihi"), "karar_no": s.metin(v, "karar_no", "Karar no", en_cok=40), "gecerlilik": s.tarih_al(v, "gecerlilik", "Geçerlilik tarihi"),
         "gundem": s.metin(v, "gundem", "Toplantının konusu", True, 1000), "metin": s.metin(v, "metin", "Karar metni", True, 4000), "kdv": v.get("kdv"), "dahil_goster": 1 if v.get("dahil_goster") else 0}
    if (m := re.fullmatch(r"(?:(\d{4})\s*/\s*)?0*([1-9]\d*)", a["karar_no"], re.A)) and m[1] in (None, a["karar_tarihi"][:4]):
        a["karar_no"] = m[2]  # yalnız sıra saklanır, yılı karar tarihinden gelir
    if type(a["kdv"]) is not int or not 0 <= a["kdv"] <= 100:
        raise s.Hata("KDV oranı 0 ile 100 arasında olmalıdır.")
    kalemler = []
    for k in satirlar(v, "kalemler"):
        ad = s.metin(k, "ad", "Ürün adı", True)
        haric, dahil = s.kurus(k, "haric", f"{ad} KDV hariç fiyatı", False), s.kurus(k, "dahil", f"{ad} KDV dâhil fiyatı", not a["dahil_goster"])
        if a["dahil_goster"] and dahil < haric:
            raise s.Hata(f"{ad}: KDV dâhil fiyat, KDV hariç fiyattan düşük olamaz.")
        kalemler.append({"ad": ad, "haric": haric, "dahil": dahil})
    if not kalemler:
        raise s.Hata("En az bir ürün girin.")
    imzacilar = imzaci_al(v, "imzacilar")
    if not imzacilar or imzacilar[0]["rol"] != "mudur":
        raise s.Hata("Kurula başkanlık eden müdürü seçin.")
    islendi, gecen = 2 if not v.get("listeye", not eski or eski["islendi"] != 2) else 0, {}
    if eski and eski["islendi"] == 1 and not islendi:
        onceki = json.loads(eski["kalemler"])
        if (onceki, eski["kdv"], eski["gecerlilik"]) == (kalemler, a["kdv"], a["gecerlilik"]):
            islendi = 1  # fiyat değişmedi: listede sonradan elle yapılan düzeltmeye dokunulmaz
        elif eski["kdv"] == a["kdv"]:
            gecen = {v["id"]: onceki}
    kid = s.yaz(b, "fiyatkarar", v.get("id"), {**a, "kalemler": paket(kalemler), "imzacilar": paket(imzacilar), "islendi": islendi})
    kararlari_isle(b, gecen)
    return kid


def kararlari_isle(b, gecen=None):
    """Geçerlilik tarihi gelen kararların fiyatlarını atölyenin fiyat listesine yazar; listede olmayan ürün eklenir. -> değişiklik oldu mu

    Aynı ürün için daha yeni bir karar işlenmişse onun fiyatı kalır. gecen: {karar no'su: önceden işlenmiş kalemler}; bunlar yeniden yazılmaz."""
    sorgu, bugun = "FROM fiyatkarar WHERE islendi = 0 AND gecerlilik <= ?", (s.date.today().isoformat(),)
    if not b.execute("SELECT 1 " + sorgu, bugun).fetchone():
        return False
    if not b.in_transaction:
        b.execute("BEGIN IMMEDIATE")  # iki pencere aynı anda işlemesin
    sira = lambda k: (k["gecerlilik"], k["karar_tarihi"], k["id"])
    for k in sorted(b.execute("SELECT * " + sorgu, bugun).fetchall(), key=sira):
        yeni = {s.sade(x["ad"]) for d in b.execute("SELECT * FROM fiyatkarar WHERE atolye_id = ? AND islendi = 1 AND id <> ?", (k["atolye_id"], k["id"])) if sira(d) > sira(k) for x in json.loads(d["kalemler"])}
        urunler = {}
        for u in b.execute("SELECT * FROM urun WHERE atolye_id = ? ORDER BY id", (k["atolye_id"],)):
            urunler.setdefault(s.sade(u["ad"]), []).append(u)
        for x in json.loads(k["kalemler"]) if k["atolye_id"] else ():
            u = l.pop(0) if (l := urunler.get(s.sade(x["ad"]))) else None
            if s.sade(x["ad"]) in yeni or x in (gecen or {}).get(k["id"], ()):
                continue
            # Atölyede oranı farklı ürün olabilir: karardaki tutarlara hangi oran uyuyorsa o kalır
            sapma = lambda kdv: abs(x["haric"] * (100 + kdv) - x["dahil"] * 100)
            kdv = u["kdv"] if u and (not x["dahil"] or sapma(u["kdv"]) <= sapma(k["kdv"])) else k["kdv"]
            s.yaz(b, "urun", u and u["id"], {"atolye_id": k["atolye_id"], "ad": u["ad"] if u else x["ad"], "kdv": kdv, "haric": x["haric"], "dahil": x["dahil"] or round(x["haric"] * (100 + kdv) / 100)})
        b.execute("UPDATE fiyatkarar SET islendi = 1 WHERE id = ?", (k["id"],))
    return True


KAYDET = {"fiyatkarar": fiyatkarar_kaydet, "kurul": kurul_kaydet, "sorumlu": sorumlu_kaydet, "gorevli": gorevli_kaydet, "satinalma": satinalma_kaydet, "temin": temin_kaydet, "notlar": not_kaydet, "rehber": rehber_kaydet, "atolye": atolye_kaydet, "urun": urun_kaydet, "maliyet": maliyet_kaydet, "ihale": ihale_kaydet}


# ---------- Excel'e aktarma ----------

def kalem_toplami(l):
    return sum(round(k["miktar"] * k["fiyat"]) for k in l)


def excel(tur, atolye=""):
    """-> (dosyanın adı, içeriği). atolye yalnız fiyat listesinde (urun) kullanılır."""
    from openpyxl import Workbook
    if tur == "temin":
        return EXCEL_ADI[tur], tablolar.temin_ornegi()
    with closing(s.baglan()) as b:
        v = oku(b)
    if tur == "urun":
        return tablolar.fiyat_tablosu(v, atolye)
    kitap = Workbook()
    kitap.remove(kitap.active)
    gun = lambda t: datetime.strptime(t, "%Y-%m-%d") if t else None
    tl = lambda k: k / 100
    if tur == "rehber":
        for g, ad in (("firma", "Firmalar"), ("personel", "Personel"), ("kurum", "Kurumlar")):
            s.sayfa_ekle(kitap, ad, ["Ad", "Kurum", "Birim", "Yetkili", "Telefon", "Telefon 2", "Dahili", "E-posta", "Vergi No", "TCKN", "Doğum Tarihi", "Notlar"],
                         [[k["ad"], k["kurum"], k["birim"], k["yetkili"], k["telefon"], k["telefon2"], k["dahili"], k["eposta"], k["vkn"], k["tckn"], gun(k["dogum_tarihi"]), k["notlar"]]
                          for k in v["rehber"] if k["grup"] == g])
    elif tur == "atolye":
        adlar = {a["id"]: a["ad"] for a in v["atolye"]}
        s.sayfa_ekle(kitap, "Atölyeler", ["Atölye", "Atölye Şefi", "1. Yedek Görevli", "2. Yedek Görevli", "Notlar"], [[a["ad"], a["sef"], a["yedek1"], a["yedek2"], a["notlar"]] for a in v["atolye"]])
        s.sayfa_ekle(kitap, "Fiyat Listesi", ["Atölye", "Ürün / Hizmet", "KDV (%)", "KDV Hariç (TL)", "KDV (TL)", "KDV Dahil (TL)"],
                     [[adlar[u["atolye_id"]], u["ad"], u["kdv"], tl(u["haric"]), tl(u["dahil"] - u["haric"]), tl(u["dahil"])] for u in v["urun"]], (4, 5, 6))
    elif tur == "maliyet":
        top = lambda m: sum(k["tutar"] for k in m["kalemler"])
        s.sayfa_ekle(kitap, "Maliyetler", ["Yıl", "Ürün", "Toplam Maliyet (TL)", "Talep Edilen (TL)", "Önceki Yıl Fiyatı (TL)", "Aradaki Fark (TL)", "Notlar"],
                     [[m["yil"], m["ad"], tl(top(m)), tl(m["talep"]), tl(m["onceki"]), tl(m["talep"] - m["onceki"]), m["notlar"]] for m in v["maliyet"]], (3, 4, 5, 6))
        s.sayfa_ekle(kitap, "Gider Satırları", ["Yıl", "Ürün", "Gider", "Tutar (TL)", "Not"], [[m["yil"], m["ad"], k["ad"], tl(k["tutar"]), k["not"]] for m in v["maliyet"] for k in m["kalemler"]], (4,))
        s.sayfa_ekle(kitap, "İmzalar", ["Yıl", "Ürün", "Ad Soyad", "Görevi"], [[m["yil"], m["ad"], k["ad"], k["gorev"]] for m in v["maliyet"] for k in m["imzalar"]])
    elif tur == "ihale":
        s.sayfa_ekle(kitap, "İhaleler", ["İhale", "Kayıt No", "Kısım", "İhale Tarihi", "Yaklaşık Maliyet (TL)", "Sözleşme Tutarı (TL)", "Firma", "Vergi No", "TCKN", "Telefon", "Sözleşme Tarihi",
                                         "Harç ve Karar Pulu", "Notlar", "Durum"],
                     [[i["ad"], i["ikn"], i["kisim"], gun(i["tarih"]), tl(i["yaklasik"]), tl(kalem_toplami(i["kalemler"])), i["firma"], i["vkn"], i["tckn"], i["telefon"], gun(i["sozlesme_tarihi"]),
                       "Tahsil edildi" if i["pul_harc"] else "Tahsil edilmedi", i["notlar"], "Alımı tamamlandı" if i["tamamlandi"] else "Aktif"] for i in v["ihale"]], (5, 6), True)
        s.sayfa_ekle(kitap, "Kalemler", ["Kayıt No", "Kısım", "Firma", "Cinsi", "Miktar", "Birim Fiyat (TL)", "Toplam (TL)"],
                     [[i["ikn"], i["kisim"] or i["ad"], i["firma"], k["ad"], k["miktar"], tl(k["fiyat"]), tl(round(k["miktar"] * k["fiyat"]))] for i in v["ihale"] for k in i["kalemler"]], (6, 7))
        s.sayfa_ekle(kitap, "Mal Teslimleri", ["Kayıt No", "Kısım", "Firma", "Teslim", "Son Tarih", "Teslim Alındı"],
                     [[i["ikn"], i["kisim"] or i["ad"], i["firma"], t["ad"], gun(t["tarih"]), "Evet" if t["alindi"] else "Hayır"] for i in v["ihale"] for t in i["teslimler"]])
    else:
        raise s.Hata("Liste tanınmadı.")
    c = io.BytesIO()
    kitap.save(c)
    return EXCEL_ADI[tur], c.getvalue()


EXCEL_ADI = {"rehber": "Telefon Rehberi", "atolye": "Atölyeler ve Fiyatlar", "maliyet": "Maliyetler", "ihale": "İhaleler", "urun": "Fiyat Listesi", "temin": "Doğrudan Temin Örneği"}


# ---------- Excel'den aktarma ----------

def sayfalari_oku(icerik):
    """xls ya da xlsx -> [(sayfa adı, satırlar)]. Boş hücre None, tarih datetime olur."""
    try:
        if icerik.startswith(b"PK"):
            from openpyxl import load_workbook
            return [(w.title, [list(r) for r in w.iter_rows(min_row=1, min_col=1, values_only=True)]) for w in load_workbook(io.BytesIO(icerik), data_only=True).worksheets]
        if icerik.startswith(b"\xd0\xcf\x11\xe0"):
            import xlrd
            k = xlrd.open_workbook(file_contents=icerik)

            def hucre(h):
                if h.ctype == 3:
                    return xlrd.xldate_as_datetime(h.value, k.datemode)
                return h.value if h.ctype in (1, 2) and h.value != "" else None
            return [(w.name, [[hucre(h) for h in w.row(r)] for r in range(w.nrows)]) for w in k.sheets()]
    except Exception:
        s.kayit_tut()
    raise s.Hata("Dosya okunamadı. Excel dosyası (xls ya da xlsx) seçin; şifreliyse şifresini kaldırın.")


class Sayfa:
    """Sınır dışı hücrede hata vermeyen okuyucu."""

    def __init__(self, satirlar):
        self.l = satirlar

    def __len__(self):
        return len(self.l)

    def ham(self, r, c):
        return self.l[r][c] if 0 <= r < len(self.l) and 0 <= c < len(self.l[r]) else None

    def yazi(self, r, c):
        h = self.ham(r, c)
        if isinstance(h, float) and h.is_integer():
            h = int(h)
        return "" if h is None or isinstance(h, datetime) else " ".join(str(h).split())

    def metin(self, r, c):
        """Satır sonları korunan uzun metin"""
        h = self.ham(r, c)
        return h.strip() if isinstance(h, str) else self.yazi(r, c)

    def sayi(self, r, c):
        h = self.ham(r, c)
        return h if type(h) in (int, float) else None

    def kurus(self, r, c):
        h = self.sayi(r, c)
        return None if h is None else round(h * 100)

    def gun(self, r, c):
        h = self.ham(r, c)
        return h.date().isoformat() if isinstance(h, datetime) else h.isoformat() if isinstance(h, date) else ""


def telefon_yaz(m):
    """5000000001 -> 0500 000 00 01; telefon değilse boş."""
    n = re.sub(r"\D", "", m)
    if re.search(r"[^\W\d_]", m) or len(n) not in (10, 11) or (len(n) == 11 and n[0] != "0"):
        return ""
    n = n[-10:]
    return f"0{n[:3]} {n[3:6]} {n[6:8]} {n[8:]}"


def baslik_adi(m):
    """AÇIK FIRIN -> Açık Fırın"""
    return " ".join(k[0].replace("i", "İ").upper() + k[1:] for k in s.sade(m).split())


def atolye_anahtari(ad):
    """'Fırın Atölyesi' ile 'KAPALI FIRIN ATÖLYESİ' aynı atölyedir."""
    k = " ".join(s.sade(ad).replace("atölyesi", "").split())
    return "fırın" if k == "kapalı fırın" else k


class Aktarma:
    def __init__(self, b, izin=None):
        self.izin = izin  # eklenebilecek türler; None: hepsi
        self.b, self.eklenen, self.atlanan, self.uyarilar, self.taninmayan = b, {}, {}, [], []
        self.parca = {}  # programın kendi çıktısında birkaç sayfaya bölünmüş kayıtlar

    def ekle(self, tur, v, ayni=False, ad=""):
        """Kayıt formla aynı denetimden geçer; geçemeyen satır atlanır ve nedeni gösterilir."""
        if self.izin is not None and tur not in self.izin:
            m = f"{'Doğrudan Temin' if tur == 'temin' else EXCEL_ADI['atolye' if tur == 'urun' else tur]}: bu bölüme kayıt ekleme yetkiniz yok, satırları aktarılmadı."
            if m not in self.uyarilar:
                self.uyarilar.append(m)
            return None
        if ayni:
            self.atlanan[tur] = self.atlanan.get(tur, 0) + 1
            return None
        try:
            kid = KAYDET[tur](self.b, v)
        except s.Hata as h:
            self.uyarilar.append(f"{ad or v.get('ad', '')}: {h} Bu satır aktarılmadı.")
            return None
        self.eklenen[tur] = self.eklenen.get(tur, 0) + 1
        return kid

    def rehber(self, sf, grup, kurum):
        sutun = {s.sade(sf.yazi(0, c)): c for c in range(12) if sf.yazi(0, c)}
        c = lambda *adlar: next((sutun[a] for a in adlar if a in sutun), -1)
        ad_c, birim_c, yetkili_c = c("firma adı", "ad soyad"), c("birim"), c("firma yetkili", "yetkili")
        tel_c, tel2_c, dahili_c, posta_c = c("telefon numarası", "telefon"), c("telefon numarası 2"), c("dahili telefon"), c("mail adresi", "e-posta")
        kayitli = {tuple(k[a] for a in ("grup", "kurum", "ad", "yetkili", "telefon", "eposta")) for k in self.b.execute("SELECT * FROM rehber")}
        for r in range(1, len(sf)):
            ad = sf.yazi(r, ad_c)
            if not ad:
                continue
            v = {"grup": grup, "ad": ad, "kurum": kurum, "birim": sf.yazi(r, birim_c), "yetkili": sf.yazi(r, yetkili_c), "dahili": sf.yazi(r, dahili_c)}
            notlar, uyari = [], lambda m: self.uyarilar.append(f"{ad}: {m}")
            for alan, sc in (("telefon", tel_c), ("telefon2", tel2_c)):
                h = sf.yazi(r, sc)
                v[alan] = telefon_yaz(h)
                if h and not v[alan]:
                    if re.search(r"\d", h):
                        v[alan] = h
                        uyari(f"telefon numarası eksik ya da fazla rakamlı görünüyor ({h}).")
                    elif not v["yetkili"]:
                        v["yetkili"] = h
                        uyari(f"telefon sütununda isim vardı ({h}), yetkili olarak kaydedildi.")
                    else:
                        notlar.append(h)
            posta = sf.yazi(r, posta_c)
            if posta and "@" not in posta:
                notlar.append(f"Diğer telefon: {telefon_yaz(posta)}" if telefon_yaz(posta) else posta)
                uyari(f"e-posta sütununda e-posta yoktu ({posta}), notlara yazıldı.")
            v["eposta"] = posta if "@" in posta else ""
            for sc, hane, adi in ((c("vergi no"), 10, "vergi no"), (c("t.c. kimlik no"), 11, "T.C. kimlik no")):
                n = sf.yazi(r, sc)
                if not n:
                    continue
                alan = {10: "vkn", 11: "tckn"}.get(len(n)) if n.isdigit() else None
                if not alan:
                    notlar.append(f"Excel'deki {adi}: {n}")
                    uyari(f"{adi} {hane} haneli olmalı, Excel'de {n} yazıyor. Notlara yazıldı.")
                else:
                    v[alan] = n
                    if len(n) != hane:
                        uyari(f"{adi} sütunundaki numara {len(n)} haneli, {'vergi no' if alan == 'vkn' else 'T.C. kimlik no'} olarak kaydedildi.")
            v["dogum_tarihi"], v["notlar"] = sf.gun(r, c("doğum tarihi")), "\n".join(notlar)
            anahtar = tuple(v[a] for a in ("grup", "kurum", "ad", "yetkili", "telefon", "eposta"))
            self.ekle("rehber", v, anahtar in kayitli)
            kayitli.add(anahtar)

    def atolye_bul(self, ad):
        return next((a for a in self.b.execute("SELECT * FROM atolye") if atolye_anahtari(a["ad"]) == atolye_anahtari(ad)), None)

    def atolye(self, sf):
        bas = [s.sade(sf.yazi(0, c)) for c in range(12)]
        sutun = lambda ad: bas.index(ad) if ad in bas else -1
        sef, y1, y2, notlar = sutun("atölye şefi"), sutun("1. yedek görevli"), sutun("2. yedek görevli"), sutun("notlar")
        for r in range(1, len(sf)):
            ad = sf.yazi(r, 0)
            if not ad:
                continue
            v = {"ad": ad, "sef": sf.yazi(r, sef), "yedek1": sf.yazi(r, y1), "yedek2": sf.yazi(r, y2), "notlar": sf.metin(r, notlar)}
            var = self.atolye_bul(ad)
            if var and not (var["sef"] or var["yedek1"] or var["yedek2"]) and (self.izin is None or "atolye" in self.izin):  # önce fiyat listesi aktarılmış: görevliler tamamlanır
                s.yaz(self.b, "atolye", var["id"], {k: v[k] for k in ("sef", "yedek1", "yedek2")})
            else:
                self.ekle("atolye", v, bool(var))

    def fiyat(self, sf):
        for c in (0, 5):
            atolye = kdv = None
            for r in range(len(sf)):
                h = sf.yazi(r, c)
                m = re.match(r"(.+ATÖLYESİ)\s*\(?\s*KDV\s*%\s*(\d+)", h)
                if m:
                    kdv, var = int(m[2]), self.atolye_bul(m[1])
                    atolye = var["id"] if var else self.ekle("atolye", {"ad": baslik_adi(m[1])})
                    continue
                haric, dahil = sf.kurus(r, c + 1), sf.kurus(r, c + 3)
                if not h or not atolye or (haric is None and dahil is None):
                    continue
                if haric is None:
                    haric = round(dahil * 100 / (100 + kdv))
                if dahil is None:
                    dahil = round(haric * (100 + kdv) / 100)
                var = any(s.sade(u["ad"]) == s.sade(h) for u in self.b.execute("SELECT ad FROM urun WHERE atolye_id = ?", (atolye,)))
                self.ekle("urun", {"atolye_id": atolye, "ad": h, "kdv": kdv, "haric": haric, "dahil": dahil}, var)

    def maliyet(self, sf, bas, sutun, yil, ad):
        c, v = sutun, {"ad": ad, "yil": yil, "kalemler": [], "imzalar": [], "talep": 0, "onceki": 0}
        excel_toplam, r = None, bas + 1
        while r < len(sf):
            h, k = sf.yazi(r, c), sf.kurus(r, c + 3)
            if h.startswith("TOPLAM"):
                excel_toplam = k
            elif h.startswith("TALEP"):
                v["talep"] = k or 0
            elif re.match(r"\d{4} YILI", h):
                v["onceki"] = k or 0
            elif h.startswith("ARADAKİ"):
                r += 1
                break
            elif h and k is not None and excel_toplam is None:
                v["kalemler"].append({"ad": h, "tutar": k, "not": sf.yazi(r, c + 5)})
            r += 1
        while r < len(sf):  # imzalar: ad satırı, altında görev, onun altında varsa parantezli açıklama
            adlar = [(x, sf.yazi(r, x)) for x in range(12) if sf.yazi(r, x)]
            if adlar:
                for x, kisi in adlar:
                    ek = sf.yazi(r + 2, x)
                    v["imzalar"].append({"ad": kisi, "gorev": " ".join(filter(None, [sf.yazi(r + 1, x), ek if ek.startswith("(") else ""]))})
                r += 2
            r += 1
        toplam = sum(k["tutar"] for k in v["kalemler"])
        if excel_toplam is not None and excel_toplam != toplam:
            self.uyarilar.append(f"{yil} {ad}: Excel'deki toplam {excel_toplam / 100:.2f}, satırların toplamı {toplam / 100:.2f}.")
        self.ekle("maliyet", v, any(s.sade(m["ad"]) == s.sade(ad) for m in self.b.execute("SELECT ad FROM maliyet WHERE yil = ?", (yil,))))

    def ihale(self, sf):
        for c in (0, 5):
            baslar = [r for r in range(len(sf)) if sf.yazi(r, c) == "İhale Tarihi"]
            for sira, bas in enumerate(baslar):
                son = baslar[sira + 1] - 1 if sira + 1 < len(baslar) else len(sf)
                ust, kisim = sf.yazi(bas - 1, c), ""
                if re.match(r"\d+\. ?KISIM", ust):
                    ust, kisim = sf.yazi(bas - 2, c), ust
                m = re.match(r"(.+?)\s*-\s*(\d{4}/\d+)$", ust)
                v = {"ad": m[1] if m else ust, "ikn": m[2] if m else "", "kisim": kisim, "tarih": sf.gun(bas, c + 1), "kalemler": [], "teslimler": []}
                kalemde, teslimde, excel_toplam = False, False, None
                for r in range(bas + 1, son):
                    h = sf.yazi(r, c)
                    if h.startswith("Yaklaşık Maliyet"):
                        v["yaklasik"] = sf.kurus(r, c + 1) or 0
                        v["firma"] = sf.yazi(r + 1, c)
                    elif h.startswith("Vergi Kimlik No"):
                        for n in re.findall(r"\d+", sf.yazi(r, c + 1)):
                            v["vkn" if len(n) == 10 else "tckn"] = n
                    elif h == "Cinsi":
                        kalemde = True
                    elif h == "TOPLAM":
                        excel_toplam, kalemde = sf.kurus(r, c + 3), False
                    elif h.startswith("Tel:"):
                        v["telefon"], kalemde = telefon_yaz(h[4:]) or h[4:].strip(), False
                    elif h.startswith("Sözleşme Harcı"):
                        v["pul_harc"], teslimde = "Tahsil Edildi" in h, False
                    elif kalemde and h and sf.sayi(r, c + 1):
                        v["kalemler"].append({"ad": h, "miktar": sf.sayi(r, c + 1), "fiyat": sf.kurus(r, c + 2) or 0})
                    if sf.yazi(r, c + 1) == "Sözleşme Tarihi":
                        v["sozlesme_tarihi"] = sf.gun(r, c + 3)
                    if h.startswith("Mal Teslim"):
                        teslimde = True
                    if teslimde and (not h or h.startswith("Mal Teslim")) and sf.yazi(r, c + 1) and sf.gun(r, c + 3):
                        v["teslimler"].append({"ad": sf.yazi(r, c + 1), "tarih": sf.gun(r, c + 3), "alindi": False})
                etiket = " ".join(filter(None, [v["ikn"], kisim or v["ad"]]))
                if excel_toplam is not None and excel_toplam != kalem_toplami(v["kalemler"]):
                    self.uyarilar.append(f"{etiket}: Excel'deki toplam {excel_toplam / 100:.2f}, kalemlerin toplamı {kalem_toplami(v['kalemler']) / 100:.2f}.")
                var = any((i["ikn"], s.sade(i["kisim"])) == (v["ikn"], s.sade(kisim)) and (v["ikn"] or (i["ad"], i["tarih"], i["firma"]) == (v["ad"], v["tarih"], v.get("firma", "")))
                          for i in self.b.execute("SELECT * FROM ihale"))
                self.ekle("ihale", v, var, etiket)

    def kendi_ciktimiz(self, ad, sf):
        """Programın "Excel'e Aktar" ile yazdığı sayfaları geri okur. Tanımazsa False."""
        bas = [s.sade(sf.yazi(0, c)) for c in range(14)]
        c = lambda a: bas.index(a) if a in bas else -1
        y = lambda r, a: sf.yazi(r, c(a))
        satir = range(1, len(sf))
        if {"ad", "kurum", "telefon 2", "e-posta"} <= set(bas):
            grup = {"firmalar": "firma", "personel": "personel", "kurumlar": "kurum"}.get(s.sade(ad))
            if not grup:
                return False
            anahtar = lambda k: tuple(k[a] for a in ("grup", "kurum", "ad", "yetkili", "telefon", "eposta"))
            kayitli = {anahtar(k) for k in self.b.execute("SELECT * FROM rehber")}
            for r in satir:
                if y(r, "ad"):
                    v = {"grup": grup, "dogum_tarihi": sf.gun(r, c("doğum tarihi")), "notlar": sf.metin(r, c("notlar")), **{a: y(r, b) for a, b in (
                        ("ad", "ad"), ("kurum", "kurum"), ("birim", "birim"), ("yetkili", "yetkili"), ("telefon", "telefon"), ("telefon2", "telefon 2"),
                        ("dahili", "dahili"), ("eposta", "e-posta"), ("vkn", "vergi no"), ("tckn", "tckn"))}}
                    self.ekle("rehber", v, anahtar(v) in kayitli)
                    kayitli.add(anahtar(v))
        elif {"atölye", "ürün / hizmet", "kdv (%)"} <= set(bas):
            for r in satir:
                if not y(r, "atölye") or not y(r, "ürün / hizmet"):
                    continue
                var = self.atolye_bul(y(r, "atölye"))
                atolye = var["id"] if var else self.ekle("atolye", {"ad": y(r, "atölye")})
                if atolye:
                    kdv = sf.sayi(r, c("kdv (%)"))
                    self.ekle("urun", {"atolye_id": atolye, "ad": y(r, "ürün / hizmet"), "kdv": None if kdv is None else round(kdv), "haric": sf.kurus(r, c("kdv hariç (tl)")), "dahil": sf.kurus(r, c("kdv dahil (tl)"))},
                              any(s.sade(u["ad"]) == s.sade(y(r, "ürün / hizmet")) for u in self.b.execute("SELECT ad FROM urun WHERE atolye_id = ?", (atolye,))))
        elif bas[:2] == ["yıl", "ürün"] and (tur := next((t for t, a in (("maliyet", "talep edilen (tl)"), ("gider", "gider"), ("imza", "görevi")) if a in bas), None)):
            for r in satir:
                yil = sf.sayi(r, 0)
                if yil is None or not y(r, "ürün"):
                    continue
                k = {"maliyet": lambda: {"ad": y(r, "ürün"), "yil": int(yil), "talep": sf.kurus(r, c("talep edilen (tl)")) or 0, "onceki": sf.kurus(r, c("önceki yıl fiyatı (tl)")) or 0, "notlar": sf.metin(r, c("notlar"))},
                     "gider": lambda: {"ad": y(r, "gider"), "tutar": sf.kurus(r, c("tutar (tl)")) or 0, "not": y(r, "not")},
                     "imza": lambda: {"ad": y(r, "ad soyad"), "gorev": y(r, "görevi")}}[tur]()
                self.parca.setdefault(tur, {}).setdefault((int(yil), s.sade(y(r, "ürün"))), []).append(k)
        elif "kayıt no" in bas and (tur := next((t for t, a in (("ihale", "ihale tarihi"), ("kalem", "cinsi"), ("teslim", "teslim alındı")) if a in bas), None)):
            for r in satir:
                if not any(sf.yazi(r, x) for x in range(len(bas))):
                    continue
                k = {"ihale": lambda: {"ad": y(r, "ihale"), "ikn": y(r, "kayıt no"), "kisim": y(r, "kısım"), "tarih": sf.gun(r, c("ihale tarihi")), "yaklasik": sf.kurus(r, c("yaklaşık maliyet (tl)")) or 0, "firma": y(r, "firma"),
                                       "vkn": y(r, "vergi no"), "tckn": y(r, "tckn"), "telefon": y(r, "telefon"), "sozlesme_tarihi": sf.gun(r, c("sözleşme tarihi")), "pul_harc": y(r, "harç ve karar pulu") == "Tahsil edildi", "notlar": sf.metin(r, c("notlar")),
                                       **({"tamamlandi": y(r, "durum") == "Alımı tamamlandı"} if "durum" in bas else {})},  # eski çıktıda sütun yok
                     "kalem": lambda: {"ad": y(r, "cinsi"), "miktar": sf.sayi(r, c("miktar")), "fiyat": sf.kurus(r, c("birim fiyat (tl)")) or 0},
                     "teslim": lambda: {"ad": y(r, "teslim"), "tarih": sf.gun(r, c("son tarih")), "alindi": y(r, "teslim alındı") == "Evet"}}[tur]()
                if tur == "ihale" and not k["tarih"]:  # en alttaki toplam satırı
                    continue
                self.parca.setdefault(tur, {}).setdefault((y(r, "kayıt no"), y(r, "kısım") or y(r, "ihale"), y(r, "firma")), []).append(k)
        else:
            return False
        return True

    def birlestir(self):
        """Ayrı sayfalardan toplanan maliyet ve ihale parçalarını tek kayıt yapar."""
        al = lambda tur, k: self.parca.get(tur, {}).get(k, [])
        for k, l in self.parca.get("maliyet", {}).items():
            var = any(s.sade(m["ad"]) == k[1] for m in self.b.execute("SELECT ad FROM maliyet WHERE yil = ?", (k[0],)))
            self.ekle("maliyet", {**l[0], "kalemler": al("gider", k), "imzalar": al("imza", k)}, var, f"{k[0]} {l[0]['ad']}")
        for k, l in self.parca.get("ihale", {}).items():
            for v in l:
                var = any((i["ikn"], s.sade(i["kisim"])) == (v["ikn"], s.sade(v["kisim"])) and (v["ikn"] or (i["ad"], i["tarih"], i["firma"]) == (v["ad"], v["tarih"], v["firma"]))
                          for i in self.b.execute("SELECT * FROM ihale"))
                self.ekle("ihale", {**v, "kalemler": al("kalem", k), "teslimler": al("teslim", k)}, var, " ".join(filter(None, [v["ikn"], v["kisim"] or v["ad"]])))

    def sayfa(self, ad, satirlar):
        """Sayfanın türünü adından değil içindeki başlıklardan tanır."""
        sf = Sayfa(satirlar)
        ust = [(r, c, sf.yazi(r, c)) for r in range(min(len(sf), 12)) for c in range(12) if sf.yazi(r, c)]
        if not ust:
            return
        if self.kendi_ciktimiz(ad, sf):
            return None
        ilk = [s.sade(sf.yazi(0, c)) for c in range(12)]
        if "atölye şefi" in ilk:
            return self.atolye(sf)
        if ilk[0] == "firma adı":
            return self.rehber(sf, "firma", "")
        if "ad soyad" in ilk and any(x.startswith("telefon") for x in ilk):
            personel = s.sade(ad) == "personel"
            return self.rehber(sf, "personel" if personel else "kurum", "" if personel else " ".join(ad.split()))
        for r, c, h in ust:
            m = re.match(r"(\d{4}) YILI (.+?) MALİYETİ", h)
            if m:
                return self.maliyet(sf, r, c, int(m[1]), m[2])
            if re.match(r"\d{4} YILI YÖNETİM KURULU KARARLARI", h):
                return None  # programda tutulmuyor (kullanıcı isteği)
            if h == "İhale Tarihi":
                return self.ihale(sf)
            if re.search(r"ATÖLYESİ\s*\(?\s*KDV\s*%", h):
                return self.fiyat(sf)
        if not tablolar.temin_sayfasi(self, ad, sf):
            self.taninmayan.append(ad)


def aktar(icerik, izin=None):
    """Dosyadaki tanınan bütün sayfaları ekler. Kayıtlı olanlara dokunmaz, önce yedek alır."""
    sayfalar = sayfalari_oku(icerik)
    s.yedekle(s.YEDEKLER / f"aktarma-oncesi-{datetime.now():%Y-%m-%d-%H%M%S-%f}.db")
    for eski in sorted(s.YEDEKLER.glob("aktarma-oncesi-*.db"))[:-20]:
        eski.unlink()
    with closing(s.baglan()) as b, b:
        a = Aktarma(b, izin)
        for ad, satirlar in sayfalar:
            a.sayfa(ad, satirlar)
        a.birlestir()
    return {"eklenen": a.eklenen, "atlanan": a.atlanan, "uyarilar": a.uyarilar, "taninmayan": a.taninmayan}
