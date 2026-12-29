"""Bakım ve Onarım Takibi: yerel sunucu, veri ve dosya saklama.

Yalnız 127.0.0.1 üzerinde çalışır. Bütün kayıtlar programın yanındaki Veri klasöründedir.
"""
import io
import json
import os
import re
import sqlite3
import sys
import threading
import time
import traceback
import zipfile
from contextlib import closing
from datetime import date, datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote, urlparse

import guncelle
import isyurdu
import kullanici

UYGULAMA = "bakim-onarim-takip"
KAYNAK = Path(getattr(sys, "_MEIPASS", Path(__file__).parent)) / "web"
KOK = Path(sys.executable).parent if getattr(sys, "frozen", False) else Path(__file__).parent
VERI = Path(os.environ.get("BAKIM_VERI") or KOK / "Veri")
DOSYALAR = VERI / "Dosyalar"
YEDEKLER = VERI / "Yedekler"
SILINEN = VERI / "Silinen Dosyalar"

ILK_KALEMLER = (("jenerator", "Jeneratör"), ("kompanzasyon", "Kompanzasyon"), ("asansor", "Asansör"))  # yenilerini kullanıcı ekler
AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"]
DURUM_ADI = {"yapildi": "Yapıldı", "gecikti": "Yapılmadı (gecikti)", "bu_ay": "Bu ay bekleniyor", "gelecek": "Zamanı gelmedi"}
UZANTILAR = {
    "sozlesme": {".pdf", ".doc", ".docx"},
    "bakim": {".pdf", ".jpg", ".jpeg", ".png"},
    "odeme": {".pdf"},
}
ICERIK = {
    ".pdf": "application/pdf", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}
IMZA = {".pdf": b"%PDF", ".jpg": b"\xff\xd8\xff", ".jpeg": b"\xff\xd8\xff", ".png": b"\x89PNG", ".docx": b"PK\x03\x04", ".doc": b"\xd0\xcf\x11\xe0"}
EN_BUYUK_DOSYA = 50 * 1024 * 1024

SEMA = """
CREATE TABLE IF NOT EXISTS sayac (anahtar TEXT PRIMARY KEY, son INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS kalem (id INTEGER PRIMARY KEY AUTOINCREMENT, anahtar TEXT NOT NULL UNIQUE, ad TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS firma (
  id INTEGER PRIMARY KEY AUTOINCREMENT, no TEXT NOT NULL UNIQUE, ad TEXT NOT NULL,
  kimlik_turu TEXT NOT NULL CHECK (kimlik_turu IN ('VKN','TCKN')), kimlik_no TEXT NOT NULL UNIQUE,
  vergi_dairesi TEXT NOT NULL DEFAULT '', telefon TEXT NOT NULL DEFAULT '', eposta TEXT NOT NULL DEFAULT '',
  adres TEXT NOT NULL DEFAULT '', yetkili_ad TEXT NOT NULL DEFAULT '', yetkili_gorev TEXT NOT NULL DEFAULT '',
  yetkili_tel TEXT NOT NULL DEFAULT '', notlar TEXT NOT NULL DEFAULT '', dogum_tarihi TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS sozlesme (
  id INTEGER PRIMARY KEY AUTOINCREMENT, no TEXT NOT NULL UNIQUE, is_turu TEXT NOT NULL,
  firma_id INTEGER NOT NULL REFERENCES firma(id) ON DELETE CASCADE,
  tarih TEXT NOT NULL, baslangic TEXT NOT NULL, bitis TEXT NOT NULL, bedel INTEGER NOT NULL DEFAULT 0,
  odeme_aylari TEXT NOT NULL DEFAULT '[]', notlar TEXT NOT NULL DEFAULT '',
  pul_yatti INTEGER NOT NULL DEFAULT 0, pul_tutar INTEGER NOT NULL DEFAULT 0, pul_tarih TEXT NOT NULL DEFAULT '',
  harc_yatti INTEGER NOT NULL DEFAULT 0, harc_tutar INTEGER NOT NULL DEFAULT 0, harc_tarih TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS bakim (
  id INTEGER PRIMARY KEY AUTOINCREMENT, no TEXT NOT NULL UNIQUE,
  sozlesme_id INTEGER NOT NULL REFERENCES sozlesme(id) ON DELETE CASCADE, ay TEXT NOT NULL, tarih TEXT NOT NULL,
  gelen TEXT NOT NULL, yapilan TEXT NOT NULL, ilgilenen TEXT NOT NULL, notlar TEXT NOT NULL DEFAULT '',
  UNIQUE (sozlesme_id, ay));
CREATE TABLE IF NOT EXISTS odeme (
  id INTEGER PRIMARY KEY AUTOINCREMENT, no TEXT NOT NULL UNIQUE,
  sozlesme_id INTEGER NOT NULL REFERENCES sozlesme(id) ON DELETE CASCADE, ay TEXT NOT NULL, tarih TEXT NOT NULL,
  tutar INTEGER NOT NULL, aciklama TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS dosya (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sozlesme_id INTEGER REFERENCES sozlesme(id) ON DELETE CASCADE,
  bakim_id INTEGER REFERENCES bakim(id) ON DELETE CASCADE,
  odeme_id INTEGER REFERENCES odeme(id) ON DELETE CASCADE,
  ad TEXT NOT NULL, saklanan TEXT NOT NULL UNIQUE, boyut INTEGER NOT NULL, eklendi TEXT NOT NULL,
  CHECK ((sozlesme_id IS NOT NULL) + (bakim_id IS NOT NULL) + (odeme_id IS NOT NULL) = 1));
"""

KILIT = threading.RLock()


class Hata(Exception):
    """Kullanıcıya olduğu gibi gösterilecek hata."""
    kod = 400


class GirisGerekli(Hata):
    kod = 401


class Yetkisiz(Hata):
    kod = 403


def baglan():
    b = sqlite3.connect(VERI / "bakim.db", timeout=10)
    b.row_factory = sqlite3.Row
    b.execute("PRAGMA foreign_keys = ON")
    return b


def hazirla():
    for k in (VERI, DOSYALAR, YEDEKLER):
        k.mkdir(parents=True, exist_ok=True)
    with closing(baglan()) as b, b:
        b.executescript(SEMA + isyurdu.SEMA + kullanici.SEMA)
        if not b.execute("SELECT 1 FROM kalem").fetchone():
            b.executemany("INSERT INTO kalem (anahtar, ad) VALUES (?, ?)", ILK_KALEMLER)
        yok = lambda tablo, alan: alan not in [s["name"] for s in b.execute(f"PRAGMA table_info({tablo})")]
        dekont_yok, dogum_yok, tamam_yok, satinalma_yok, tarih_yok, yer_yok, islendi_var = yok("dosya", "odeme_id"), yok("firma", "dogum_tarihi"), yok("ihale", "tamamlandi"), yok("gorevli", "satinalma"), yok("temin", "ty"), yok("kurul", "yer"), not yok("fiyatkarar", "islendi")
    if dekont_yok or dogum_yok or tamam_yok or satinalma_yok or tarih_yok or yer_yok or islendi_var:
        yedekle(YEDEKLER / f"guncelleme-oncesi-{datetime.now():%Y-%m-%d-%H%M%S}.db")
    if dekont_yok:
        dekont_alani_ekle()
    if dogum_yok:
        with closing(baglan()) as b, b:
            b.execute("ALTER TABLE firma ADD COLUMN dogum_tarihi TEXT NOT NULL DEFAULT ''")
    if tamam_yok:
        with closing(baglan()) as b, b:
            b.execute("BEGIN")
            isyurdu.tamamlandi_alani_ekle(b)
    if satinalma_yok:
        with closing(baglan()) as b, b:
            b.execute("ALTER TABLE gorevli ADD COLUMN satinalma INTEGER NOT NULL DEFAULT 0")
    if tarih_yok:
        with closing(baglan()) as b, b:
            b.execute("BEGIN")
            isyurdu.temin_tarihleri_ekle(b)
    if yer_yok:
        with closing(baglan()) as b, b:
            b.execute("ALTER TABLE kurul ADD COLUMN yer TEXT NOT NULL DEFAULT ''")
    if islendi_var:  # 1.27 fiyat kararlarını listeye işliyordu; vazgeçildi
        onceki = isyurdu.kararsiz_yedek(YEDEKLER)
        with closing(baglan()) as b, b:
            b.execute("BEGIN")
            if onceki:
                isyurdu.karar_fiyatlarini_geri_al(b, *onceki)
            b.execute("ALTER TABLE fiyatkarar DROP COLUMN islendi")
    gunluk = YEDEKLER / f"gunluk-{date.today().isoformat()}.db"
    if not gunluk.exists():
        yedekle(gunluk)
        for eski in sorted(YEDEKLER.glob("gunluk-*.db"))[:-14]:
            eski.unlink()


def dekont_alani_ekle():
    """İlk sürümün dosya tablosunda ödeme dekontu yoktu. Tablo, kayıtlar korunarak yenilenir."""
    yeni = SEMA[SEMA.index("CREATE TABLE IF NOT EXISTS dosya"):].replace("IF NOT EXISTS dosya", "dosya_yeni").strip().rstrip(";")
    with closing(baglan()) as b, b:
        b.execute("BEGIN")
        b.execute(yeni)
        b.execute("INSERT INTO dosya_yeni (id, sozlesme_id, bakim_id, ad, saklanan, boyut, eklendi) SELECT id, sozlesme_id, bakim_id, ad, saklanan, boyut, eklendi FROM dosya")
        b.execute("DROP TABLE dosya")
        b.execute("ALTER TABLE dosya_yeni RENAME TO dosya")


def yedekle(hedef):
    with closing(baglan()) as b, closing(sqlite3.connect(hedef)) as h:
        b.backup(h)


# ---------- yardımcılar ----------

def ay_araligi(bas, bit):
    y, a = map(int, bas.split("-"))
    sonuc = []
    while f"{y:04d}-{a:02d}" <= bit:
        sonuc.append(f"{y:04d}-{a:02d}")
        a += 1
        if a > 12:
            y, a = y + 1, 1
    return sonuc


def ay_adi(ay):
    return f"{AYLAR[int(ay[5:]) - 1]} {ay[:4]}"


def ay_durumu(ay, var, bu_ay):
    if var:
        return "yapildi"
    return "gecikti" if ay < bu_ay else "bu_ay" if ay == bu_ay else "gelecek"


def metin(v, alan, etiket, zorunlu=False, en_cok=300):
    s = str(v.get(alan) or "").strip()
    if zorunlu and not s:
        raise Hata(f"{etiket} boş bırakılamaz.")
    if len(s) > en_cok:
        raise Hata(f"{etiket} en çok {en_cok} karakter olabilir.")
    return s


def sade(s):
    """Büyük küçük harf ve boşluk farkını Türkçeye göre yok sayar."""
    return " ".join(s.replace("İ", "i").replace("I", "ı").lower().split())


def tarih_al(v, alan, etiket, zorunlu=True, gelecek_olmaz=False, ilk_yil=2000):
    s = metin(v, alan, etiket, zorunlu)
    if not s:
        return ""
    try:
        t = datetime.strptime(s, "%Y-%m-%d").date()
    except ValueError:
        raise Hata(f"{etiket} geçerli bir tarih değil.")
    if not ilk_yil <= t.year <= 2100:
        raise Hata(f"{etiket} geçerli bir tarih değil.")
    if gelecek_olmaz and t > date.today():
        raise Hata(f"{etiket} bugünden ileri bir tarih olamaz.")
    return t.isoformat()


def ay_al(v, alan, etiket):
    s = str(v.get(alan) or "")
    if not re.fullmatch(r"20\d\d-(0[1-9]|1[0-2])", s):
        raise Hata(f"{etiket} için ay ve yıl seçin.")
    return s


def kurus(v, alan, etiket, sifir_olur=True):
    t = v.get(alan) or 0
    if type(t) is not int or t < 0 or t > 10**13:
        raise Hata(f"{etiket} geçerli bir tutar değil.")
    if not t and not sifir_olur:
        raise Hata(f"{etiket} girilmelidir.")
    return t


def tam(v, alan):
    t = v.get(alan)
    if type(t) is not int:
        raise Hata("Kayıt bulunamadı. Sayfayı yenileyip tekrar deneyin.")
    return t


def numara(b, anahtar, on_ek, hane):
    """Silinen kaydın numarası bir daha kullanılmaz."""
    b.execute("INSERT INTO sayac VALUES (?, 1) ON CONFLICT(anahtar) DO UPDATE SET son = son + 1", (anahtar,))
    son = b.execute("SELECT son FROM sayac WHERE anahtar = ?", (anahtar,)).fetchone()[0]
    return f"{on_ek}{son:0{hane}d}"


def tek(b, tablo, kid):
    s = b.execute(f"SELECT * FROM {tablo} WHERE id = ?", (kid,)).fetchone()
    if not s:
        raise Hata("Kayıt bulunamadı. Silinmiş olabilir, sayfayı yenileyin.")
    return s


def yaz(b, tablo, kid, alanlar):
    if kid:
        tek(b, tablo, kid)
        b.execute(f"UPDATE {tablo} SET {', '.join(a + ' = ?' for a in alanlar)} WHERE id = ?", (*alanlar.values(), kid))
        return kid
    return b.execute(f"INSERT INTO {tablo} ({', '.join(alanlar)}) VALUES ({', '.join('?' * len(alanlar))})",
                     tuple(alanlar.values())).lastrowid


# ---------- kayıt işlemleri ----------

def firma_kaydet(b, v):
    tur = v.get("kimlik_turu")
    if tur not in ("VKN", "TCKN"):
        raise Hata("Vergi No ya da TCKN seçin.")
    hane, etiket = (10, "Vergi numarası") if tur == "VKN" else (11, "T.C. kimlik numarası")
    no = metin(v, "kimlik_no", etiket, True)
    if not re.fullmatch(rf"[0-9]{{{hane}}}", no):
        raise Hata(f"{etiket} tam {hane} rakam olmalıdır.")
    kid = v.get("id")
    ayni = b.execute("SELECT ad FROM firma WHERE kimlik_no = ? AND id <> ?", (no, kid or 0)).fetchone()
    if ayni:
        raise Hata(f"Bu numara zaten kayıtlı: {ayni['ad']}.")
    a = {"ad": metin(v, "ad", "Firma adı", True), "kimlik_turu": tur, "kimlik_no": no}
    for alan, ad in (("vergi_dairesi", "Vergi dairesi"), ("telefon", "Telefon"), ("eposta", "E-posta"), ("yetkili_ad", "Görüşülecek kişi"),
                     ("yetkili_gorev", "Görevi"), ("yetkili_tel", "Görüşülecek kişinin telefonu")):
        a[alan] = metin(v, alan, ad)
    a["dogum_tarihi"] = tarih_al(v, "dogum_tarihi", "Doğum tarihi", True, True, 1900) if tur == "TCKN" else ""
    a["adres"] = metin(v, "adres", "Adres", en_cok=1000)
    a["notlar"] = metin(v, "notlar", "Notlar", en_cok=4000)
    if not kid:
        a["no"] = numara(b, "firma", "F-", 4)
    return yaz(b, "firma", kid, a)


def kalem_kaydet(b, v):
    kid, ad = v.get("id"), " ".join(metin(v, "ad", "Bakım kaleminin adı", True, 40).split())
    if any(sade(k["ad"]) == sade(ad) for k in b.execute("SELECT ad FROM kalem WHERE id <> ?", (kid or 0,))):
        raise Hata(f"{ad} zaten bakım kalemlerinde var.")
    if kid:
        return yaz(b, "kalem", kid, {"ad": ad})
    return yaz(b, "kalem", None, {"ad": ad, "anahtar": f"kalem-{time.time_ns()}"})


def sozlesme_kaydet(b, v):
    kid = v.get("id")
    bas, bit = ay_al(v, "baslangic", "Başlangıç"), ay_al(v, "bitis", "Bitiş")
    aylar = ay_araligi(bas, bit)
    if not aylar:
        raise Hata("Bitiş ayı başlangıç ayından önce olamaz.")
    if len(aylar) > 36:
        raise Hata("Sözleşme süresi en çok 36 ay olabilir.")
    firma = tam(v, "firma_id")
    tek(b, "firma", firma)
    no = metin(v, "no", "Sözleşme no", True, 60)
    if any(sade(s["no"]) == sade(no) for s in b.execute("SELECT no FROM sozlesme WHERE id <> ?", (kid or 0,))):
        raise Hata(f"{no} numaralı sözleşme zaten kayıtlı.")
    a = {"no": no, "firma_id": firma, "tarih": tarih_al(v, "tarih", "Sözleşme tarihi"), "baslangic": bas, "bitis": bit,
         "bedel": kurus(v, "bedel", "Sözleşme bedeli"),
         "notlar": metin(v, "notlar", "Notlar", en_cok=4000)}
    if "pul_yatti" in v:  # gönderilmezse kayıtlı pul ve harç olduğu gibi kalır
        a.update(gider_alanlari(v))
    if kid:
        disi = b.execute("SELECT ay FROM bakim WHERE sozlesme_id = ? AND (ay < ? OR ay > ?)", (kid, bas, bit)).fetchone()
        if disi:
            raise Hata(f"{ay_adi(disi['ay'])} için bakım kaydı var. Dönemi daraltmadan önce o kaydı silin.")
    else:
        if not b.execute("SELECT 1 FROM kalem WHERE anahtar = ?", (str(v.get("is_turu")),)).fetchone():
            raise Hata("Bakım kalemi seçin.")
        a["is_turu"] = v["is_turu"]
    return yaz(b, "sozlesme", kid, a)


def gider_alanlari(v):
    a = {}
    for k, ad in (("pul", "Karar pulu"), ("harc", "Sözleşme harcı")):
        yatti = 1 if v.get(k + "_yatti") else 0
        a[k + "_yatti"] = yatti
        a[k + "_tutar"] = kurus(v, k + "_tutar", ad + " tutarı", False) if yatti else 0
        a[k + "_tarih"] = tarih_al(v, k + "_tarih", ad + " tarihi", False, True) if yatti else ""
    return a


def gider_kaydet(b, v):
    return yaz(b, "sozlesme", tam(v, "id"), gider_alanlari(v))


def donem_kontrol(b, v, kid):
    """Bakımın sözleşmesi sonradan değiştirilemez; ay sözleşme döneminde olmalıdır."""
    soz = tek(b, "sozlesme", tek(b, "bakim", kid)["sozlesme_id"] if kid else tam(v, "sozlesme_id"))
    ay = ay_al(v, "ay", "Dönem")
    if not soz["baslangic"] <= ay <= soz["bitis"]:
        raise Hata("Seçilen ay sözleşme döneminin dışında.")
    return soz, ay


def bakim_kaydet(b, v):
    kid = v.get("id")
    soz, ay = donem_kontrol(b, v, kid)
    if b.execute("SELECT 1 FROM bakim WHERE sozlesme_id = ? AND ay = ? AND id <> ?", (soz["id"], ay, kid or 0)).fetchone():
        raise Hata(f"{ay_adi(ay)} bakımı zaten girilmiş.")
    a = {"sozlesme_id": soz["id"], "ay": ay, "tarih": tarih_al(v, "tarih", "Bakım tarihi", True, True),
         "gelen": metin(v, "gelen", "Firmadan gelen personel", True), "yapilan": metin(v, "yapilan", "Yapılan işler", True, 4000),
         "ilgilenen": metin(v, "ilgilenen", "Kurumdan ilgilenen personel", True), "notlar": metin(v, "notlar", "Notlar", en_cok=4000)}
    if not kid:
        a["no"] = numara(b, f"bakim-{ay[:4]}", f"B-{ay[:4]}-", 4)
    return yaz(b, "bakim", kid, a)


def odeme_kaydet(b, v):
    kid = v.get("id")
    if not v.get("sozlesme_id"):
        raise Hata("Firma ve sözleşme seçin.")
    a = {"sozlesme_id": tek(b, "sozlesme", tam(v, "sozlesme_id"))["id"], "tarih": tarih_al(v, "tarih", "Ödeme tarihi", True, True),
         "tutar": kurus(v, "tutar", "Ödenen tutar", False), "aciklama": metin(v, "aciklama", "Açıklama", en_cok=1000)}
    if not kid:
        a["ay"] = a["tarih"][:7]  # ilk sürümden kalan zorunlu sütun, artık kullanılmıyor
        a["no"] = numara(b, f"odeme-{a['tarih'][:4]}", f"Ö-{a['tarih'][:4]}-", 4)
    return yaz(b, "odeme", kid, a)


KAYDET = {"kalem": kalem_kaydet, "firma": firma_kaydet, "sozlesme": sozlesme_kaydet, "gider": gider_kaydet, "bakim": bakim_kaydet, "odeme": odeme_kaydet}


def sil(v):
    tur, idler = v.get("tur"), v.get("idler")
    if tur not in ("kalem", "firma", "sozlesme", "bakim", "odeme", "dosya", *isyurdu.TABLOLAR) or not isinstance(idler, list) or not idler \
            or any(type(i) is not int for i in idler):
        raise Hata("Silinecek kayıt seçilmedi.")
    if tur == "kalem":
        with closing(baglan()) as b:
            for i in idler:
                k = tek(b, "kalem", i)
                if b.execute("SELECT 1 FROM sozlesme WHERE is_turu = ?", (k["anahtar"],)).fetchone():
                    raise Hata(f"{k['ad']} kalemine bağlı sözleşme var, silinemez.")
            if b.execute("SELECT COUNT(*) FROM kalem").fetchone()[0] <= len(set(idler)):
                raise Hata("En az bir bakım kalemi kalmalıdır.")
    if tur == "gorevli":
        with closing(baglan()) as b:
            isyurdu.gorevli_silinebilir(b, idler)
    if tur != "dosya":
        yedekle(YEDEKLER / f"silme-oncesi-{datetime.now():%Y-%m-%d-%H%M%S-%f}.db")
        for eski in sorted(YEDEKLER.glob("silme-oncesi-*.db"))[:-20]:
            eski.unlink()
    with closing(baglan()) as b:
        with b:
            once = {r["saklanan"] for r in b.execute("SELECT saklanan FROM dosya")}
            silinen = sum(b.execute(f"DELETE FROM {tur} WHERE id = ?", (i,)).rowcount for i in idler)
            sonra = {r["saklanan"] for r in b.execute("SELECT saklanan FROM dosya")}
    SILINEN.mkdir(exist_ok=True)
    for ad in once - sonra:  # belge yok edilmez, ayrı klasöre taşınır
        try:
            os.replace(DOSYALAR / ad, SILINEN / ad)
        except OSError:
            kayit_tut()
    return silinen


def dosya_ekle(tur, kid, ad, icerik):
    if tur not in UZANTILAR:
        raise Hata("Dosya türü tanınmadı.")
    ad = re.sub(r'[\x00-\x1f<>:"/\\|?*]', "_", ad).strip(" .")[-150:]
    uz = Path(ad).suffix.lower()
    if uz not in UZANTILAR[tur]:
        raise Hata({"sozlesme": "Sözleşmeye PDF ya da Word (doc, docx) eklenebilir.", "bakim": "Bakım evrakı JPEG, PNG ya da PDF olmalıdır.",
                    "odeme": "Ödeme dekontu PDF olmalıdır."}[tur])
    if not icerik:
        raise Hata(f"{ad} boş bir dosya.")
    if not icerik[:1024].lstrip().startswith(IMZA[uz]):
        raise Hata(f"{ad} açılamıyor: içeriği {uz[1:].upper()} dosyası değil.")
    saklanan = f"{tur}-{kid}-{time.time_ns()}{uz}"
    with closing(baglan()) as b:
        with b:
            tek(b, tur, kid)
            (DOSYALAR / saklanan).write_bytes(icerik)
            try:
                return b.execute(f"INSERT INTO dosya ({tur}_id, ad, saklanan, boyut, eklendi) VALUES (?,?,?,?,?)",
                                 (kid, ad, saklanan, len(icerik), datetime.now().isoformat(timespec="seconds"))).lastrowid
            except sqlite3.Error:
                (DOSYALAR / saklanan).unlink(missing_ok=True)
                raise


# ---------- okuma ----------

def durum():
    with closing(baglan()) as b:
        v = {t: [dict(r) for r in b.execute(f"SELECT * FROM {t} ORDER BY {s}")] for t, s in
             (("kalem", "id"), ("firma", "id"), ("sozlesme", "baslangic DESC, id DESC"), ("bakim", "ay, id"), ("odeme", "tarih, id"), ("dosya", "id"))}
        v.update(isyurdu.oku(b))
    bugun = date.today().isoformat()
    kayitli = {(k["sozlesme_id"], k["ay"]): k["id"] for k in v["bakim"]}
    for d in v["dosya"]:
        del d["saklanan"]
    for s in v["sozlesme"]:
        del s["odeme_aylari"]  # ilk sürümlerden kalan, artık kullanılmayan sütun
        odemeler = [o for o in v["odeme"] if o["sozlesme_id"] == s["id"]]
        s["odenen"], s["odeme_sayisi"] = sum(o["tutar"] for o in odemeler), len(odemeler)
        s["aylar"] = []
        for i, ay in enumerate(ay_araligi(s["baslangic"], s["bitis"]), 1):
            bid = kayitli.get((s["id"], ay))
            s["aylar"].append({"sira": i, "ay": ay, "durum": ay_durumu(ay, bid, bugun[:7]), "bakim_id": bid})
    v["bugun"], v["konum"] = bugun, str(VERI)
    v["surumler"] = guncelle.NOTLAR
    return v


def sayfa_ekle(kitap, ad, basliklar, satirlar, para=(), toplam=False):
    """Başlıklı, süzgeçli, yazdırmaya hazır sayfa. para: tutar sütunları."""
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    ws = kitap.create_sheet(ad)
    ws.append(basliklar)
    for s in satirlar:
        ws.append(s)
    son = ws.max_row
    for satir in ws.iter_rows(min_row=2):
        for h in satir:
            if isinstance(h.value, str):
                h.data_type = "s"  # "=" ile başlayan metin formül sayılmasın
                h.alignment = Alignment(wrap_text=True, vertical="top")
            else:
                h.alignment = Alignment(vertical="top")
                if isinstance(h.value, datetime):
                    h.number_format = "DD.MM.YYYY"
    for s in para:
        for r in range(2, son + 1):
            ws.cell(r, s).number_format = "#,##0.00"
    if toplam and satirlar:
        ws.cell(son + 1, 1, "TOPLAM").font = Font(bold=True)
        for s in para:
            harf = get_column_letter(s)
            h = ws.cell(son + 1, s, f"=SUM({harf}2:{harf}{son})")
            h.font, h.number_format = Font(bold=True), "#,##0.00"
    for i, baslik in enumerate(basliklar, 1):
        h = ws.cell(1, i)
        h.font, h.fill = Font(bold=True, color="FFFFFF"), PatternFill("solid", fgColor="1F4E5F")
        h.alignment = Alignment(wrap_text=True, vertical="center")
        uzun = max([len(baslik)] + [10 if isinstance(s[i - 1], datetime) else len(str(s[i - 1] or "")) for s in satirlar])
        ws.column_dimensions[get_column_letter(i)].width = min(max(uzun + 3, 11), 48)
    ws.freeze_panes = "A2"
    if satirlar:
        ws.auto_filter.ref = f"A1:{get_column_letter(len(basliklar))}{son}"
    ws.page_setup.orientation, ws.page_setup.paperSize = "landscape", 9
    ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_title_rows = "1:1"


def excel(yil="", is_turu="", firma_id=""):
    from openpyxl import Workbook

    v = durum()
    firmalar = {f["id"]: f for f in v["firma"]}
    isler = {k["anahtar"]: k["ad"] for k in v["kalem"]}
    sira = list(isler)
    sozler = [s for s in v["sozlesme"] if (not yil or s["baslangic"][:4] <= yil <= s["bitis"][:4])
              and (not is_turu or s["is_turu"] == is_turu) and (not firma_id or str(s["firma_id"]) == firma_id)]
    sozler.sort(key=lambda s: (sira.index(s["is_turu"]), s["baslangic"], s["id"]))
    bakimlar = {k["id"]: k for k in v["bakim"]}
    evrak = {}
    for d in v["dosya"]:
        evrak.setdefault(("s", d["sozlesme_id"]) if d["sozlesme_id"] else ("b", d["bakim_id"]) if d["bakim_id"] else ("o", d["odeme_id"]), []).append(d["ad"])
    gun = lambda t: datetime.strptime(t, "%Y-%m-%d") if t else None
    tl = lambda k: k / 100
    kitap = Workbook()
    kitap.remove(kitap.active)

    sayfa = lambda *a: sayfa_ekle(kitap, *a)
    evet = lambda x: "Evet" if x else "Hayır"
    donem = lambda s: f"{ay_adi(s['baslangic'])} - {ay_adi(s['bitis'])}"
    sayfa("Sözleşmeler",
          ["Sözleşme No", "İş", "Firma", "Sözleşme Tarihi", "Dönem", "Yapılan Bakım", "Yapılmayan (geciken)", "Bedel (TL)", "Ödenen (TL)", "Kalan (TL)",
           "Karar Pulu Yatırıldı", "Karar Pulu (TL)", "Harç Yatırıldı", "Harç (TL)", "Sözleşme Dosyaları", "Notlar"],
          [[s["no"], isler[s["is_turu"]], firmalar[s["firma_id"]]["ad"], gun(s["tarih"]), donem(s),
            f"{sum(a['durum'] == 'yapildi' for a in s['aylar'])} / {len(s['aylar'])}", sum(a["durum"] == "gecikti" for a in s["aylar"]),
            tl(s["bedel"]), tl(s["odenen"]), tl(s["bedel"] - s["odenen"]), evet(s["pul_yatti"]), tl(s["pul_tutar"]),
            evet(s["harc_yatti"]), tl(s["harc_tutar"]), ", ".join(evrak.get(("s", s["id"]), [])), s["notlar"]] for s in sozler],
          (8, 9, 10, 12, 14), True)
    satirlar = []
    for s in sozler:
        for a in s["aylar"]:
            k = bakimlar.get(a["bakim_id"]) or {}
            satirlar.append([s["no"], isler[s["is_turu"]], firmalar[s["firma_id"]]["ad"], ay_adi(a["ay"]), DURUM_ADI[a["durum"]], k.get("no", ""),
                             gun(k.get("tarih")), k.get("gelen", ""), k.get("yapilan", ""), k.get("ilgilenen", ""), k.get("notlar", ""),
                             ", ".join(evrak.get(("b", k.get("id")), []))])
    sayfa("Aylık Bakımlar", ["Sözleşme No", "İş", "Firma", "Ay", "Durum", "Bakım No", "Bakım Tarihi", "Firmadan Gelen", "Yapılan İşler",
                             "Kurumdan İlgilenen", "Notlar", "Evraklar"], satirlar)
    smap = {s["id"]: s for s in sozler}
    sayfa("Ödemeler", ["Ödeme No", "Sözleşme No", "İş", "Firma", "Ödeme Tarihi", "Tutar (TL)", "Açıklama", "Dekont"],
          [[o["no"], smap[o["sozlesme_id"]]["no"], isler[smap[o["sozlesme_id"]]["is_turu"]], firmalar[smap[o["sozlesme_id"]]["firma_id"]]["ad"],
            gun(o["tarih"]), tl(o["tutar"]), o["aciklama"], ", ".join(evrak.get(("o", o["id"]), []))] for o in v["odeme"] if o["sozlesme_id"] in smap], (6,), True)
    suzgec = yil or is_turu or firma_id
    kullanilan = {s["firma_id"] for s in sozler}
    sayfa("Firmalar", ["Firma No", "Firma", "Kimlik Türü", "Vergi No / TCKN", "Doğum Tarihi", "Vergi Dairesi", "Telefon", "E-posta", "Adres", "Görüşülecek Kişi", "Görevi",
                       "Kişinin Telefonu", "Notlar"],
          [[f["no"], f["ad"], "Vergi No" if f["kimlik_turu"] == "VKN" else "TCKN", f["kimlik_no"], gun(f["dogum_tarihi"] or None), f["vergi_dairesi"], f["telefon"], f["eposta"], f["adres"],
            f["yetkili_ad"], f["yetkili_gorev"], f["yetkili_tel"], f["notlar"]] for f in v["firma"] if not suzgec or f["id"] in kullanilan])
    c = io.BytesIO()
    kitap.save(c)
    return c.getvalue()


def tam_yedek():
    gecici = YEDEKLER / f"gecici-{time.time_ns()}.db"
    yedekle(gecici)
    try:
        c = io.BytesIO()
        with zipfile.ZipFile(c, "w", zipfile.ZIP_DEFLATED) as z:
            z.write(gecici, "bakim.db")
            for d in DOSYALAR.iterdir():
                z.write(d, f"Dosyalar/{d.name}")
        return c.getvalue()
    finally:
        gecici.unlink(missing_ok=True)


def kayit_tut():
    with open(VERI / "hata.log", "a", encoding="utf-8") as f:
        f.write(f"--- {datetime.now():%Y-%m-%d %H:%M:%S}\n{traceback.format_exc()}\n")


# ---------- HTTP ----------

class Istek(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    son_ses = time.time()
    kapanis = None
    cik = False  # güncelleme için program hemen kapansın

    @classmethod
    def kapat(cls):
        with KILIT:  # yarım kalan kayıt olmasın
            cls.cik = True

    def log_message(self, *a):
        pass

    def yanit(self, govde, tur="application/json; charset=utf-8", kod=200, ek=None):
        if not isinstance(govde, bytes):
            govde = json.dumps(govde, ensure_ascii=False).encode()
        self.send_response(kod)
        self.send_header("Content-Type", tur)
        self.send_header("Content-Length", str(len(govde)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Cache-Control", "no-store")
        for k, d in (ek or {}).items():
            self.send_header(k, d)
        self.end_headers()
        self.wfile.write(govde)

    def indir(self, govde, ad, tur, satirici=False):
        self.yanit(govde, tur, ek={"Content-Disposition": f"{'inline' if satirici else 'attachment'}; filename*=UTF-8''{quote(ad)}"})

    def calistir(self, isle):
        # Başka bir web sitesinin bu adrese istek göndermesini engeller.
        yerel = f"127.0.0.1:{self.server.server_port}"
        kaynak = self.headers.get("Origin")
        if self.headers.get("Host") != yerel or (kaynak and kaynak != f"http://{yerel}"):
            self.close_connection = True
            return self.yanit({"hata": "İzin yok"}, kod=403)
        try:
            with KILIT:
                isle()
        except Hata as e:
            self.yanit({"hata": str(e)}, kod=e.kod)
        except (ConnectionError, TimeoutError):
            pass
        except Exception:
            kayit_tut()
            self.yanit({"hata": "Beklenmeyen bir hata oldu. Ayrıntı Veri\\hata.log dosyasına yazıldı."}, kod=500)

    def do_GET(self):
        self.calistir(self.oku)

    def do_POST(self):
        # Gövde her durumda okunur; reddedilen yüklemede bağlantı bozulmasın.
        self.govde = None
        boy = int(self.headers.get("Content-Length") or 0)
        if boy <= EN_BUYUK_DOSYA:
            self.govde = self.rfile.read(boy)
        else:
            self.close_connection = True
        self.calistir(self.isle)

    def oku(self):
        u = urlparse(self.path)
        s = {k: d[0] for k, d in parse_qs(u.query).items()}
        sabit = {"/": ("index.html", "text/html"), "/app.js": ("app.js", "text/javascript"), "/isyurdu.js": ("isyurdu.js", "text/javascript"), "/temin.js": ("temin.js", "text/javascript"), "/karar.js": ("karar.js", "text/javascript"), "/kullanici.js": ("kullanici.js", "text/javascript"), "/stil.css": ("stil.css", "text/css"),
                 "/logo.png": ("logo.png", "image/png"), "/bayrak.svg": ("bayrak.svg", "image/svg+xml")}
        if u.path in sabit:
            ad, tur = sabit[u.path]
            return self.yanit((KAYNAK / ad).read_bytes(), tur if tur == "image/png" else tur + "; charset=utf-8")
        if u.path == "/api/kimlik":
            return self.yanit({"uygulama": UYGULAMA, "konum": str(VERI)})
        if u.path == "/api/surum":
            return self.yanit(guncelle.durum())
        kisi = kullanici.kim(self, u.path == "/api/durum" and "yeni" in s)
        if u.path == "/api/durum":
            return self.yanit(kullanici.suz(durum(), kisi))
        if u.path == "/api/excel":
            kisi.gerek("genel", kullanici.GOR)
            return self.indir(excel(s.get("yil", ""), s.get("is", ""), s.get("firma", "")), f"Bakım Onarım Raporu {date.today():%d.%m.%Y}.xlsx",
                              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        if u.path == "/api/liste":
            if s.get("tur") in isyurdu.EXCEL_ADI:
                kisi.gerek(kullanici.TUR_BOLUM[s["tur"]], kullanici.GOR)
            ad, govde = isyurdu.excel(s.get("tur", ""), s.get("atolye", ""))
            return self.indir(govde, f"{ad} {date.today():%d.%m.%Y}.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        if u.path == "/api/yedek":
            kisi.yonetici_gerek()
            return self.indir(tam_yedek(), f"İşyurdu Satın Alma Yedek {datetime.now():%Y-%m-%d %H%M}.zip", "application/zip")
        m = re.fullmatch(r"/dosya/(\d+)", u.path)
        if m:
            kisi.gerek("genel", kullanici.GOR)
            with closing(baglan()) as b:
                d = tek(b, "dosya", int(m[1]))
            yol = DOSYALAR / d["saklanan"]
            if not yol.exists():
                raise Hata("Dosya Veri\\Dosyalar klasöründe bulunamadı.")
            return self.indir(yol.read_bytes(), d["ad"], ICERIK[yol.suffix], yol.suffix in (".pdf", ".jpg", ".jpeg", ".png"))
        self.yanit({"hata": "Sayfa bulunamadı"}, kod=404)

    def isle(self):
        u = urlparse(self.path)
        if self.govde is None:
            raise Hata("Dosya 50 MB'den büyük olamaz.")
        if u.path == "/api/ses":
            Istek.son_ses, Istek.kapanis = time.time(), None
            if self.govde:  # giriş yapılmış sayfadan gelen ses; yeni açılan pencere henüz boş gönderir
                kullanici.pencere(self, False)
            return self.yanit({})
        if u.path == "/api/kapandi":
            Istek.kapanis = time.time()
            kullanici.pencere(self, True)
            return self.yanit({})
        if u.path in kullanici.ISLEM:
            yanit, baslik = kullanici.ISLEM[u.path](self, json.loads(self.govde or b"{}"))
            return self.yanit(yanit, ek=baslik)
        kisi = kullanici.kim(self)
        if u.path == "/api/guncelle":
            kisi.yonetici_gerek()
            if not getattr(sys, "frozen", False):
                raise Hata("Güncelleme yalnız kurulu programda çalışır.")
            if not guncelle.baslat(lambda: yedekle(YEDEKLER / f"guncelleme-oncesi-{datetime.now():%Y-%m-%d-%H%M%S}.db"), Istek.kapat):
                raise Hata("Yeni sürüm bulunamadı.")
            return self.yanit({})
        if u.path == "/api/dosya":
            kisi.gerek("genel", kullanici.DUZENLE)
            s = {k: d[0] for k, d in parse_qs(u.query).items()}
            return self.yanit({"id": dosya_ekle(s.get("tur"), int(s.get("id", "0")), s.get("ad", ""), self.govde)})
        if u.path == "/api/aktar":
            return self.yanit(isyurdu.aktar(self.govde, {t for t, b in kullanici.TUR_BOLUM.items() if kisi.duzey(b) >= kullanici.DUZENLE}))
        if u.path == "/api/teminaktar":
            kisi.gerek("temin", kullanici.DUZENLE)
            return self.yanit(isyurdu.temin_aktar(self.govde))
        v = json.loads(self.govde or b"{}")
        if u.path == "/api/sil":
            if v.get("tur") in kullanici.TUR_BOLUM:
                kisi.gerek(kullanici.TUR_BOLUM[v["tur"]], kullanici.SIL)
            return self.yanit({"silinen": sil(v)})
        ad = u.path.removeprefix("/api/")
        kaydet = KAYDET.get(ad) or isyurdu.KAYDET.get(ad)
        if not kaydet:
            return self.yanit({"hata": "Sayfa bulunamadı"}, kod=404)
        kisi.gerek(kullanici.TUR_BOLUM[ad], kullanici.DUZENLE)
        with closing(baglan()) as b:
            with b:
                kid = kaydet(b, v)
        self.yanit({"id": kid})


class Sunucu(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 64  # varsayılan 5; tarayıcı dosyaları aynı anda isteyince bağlantı reddedilebiliyordu
    allow_reuse_address = False  # Windows'ta ikinci kopyanın aynı kapıyı almasını önler


def sunucu_ac(ilk=47613):
    for kapi in range(ilk, ilk + 10):
        try:
            return Sunucu(("127.0.0.1", kapi), Istek)
        except OSError:
            continue
    raise RuntimeError("Boş bağlantı noktası bulunamadı.")
