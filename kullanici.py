"""Kullanıcılar: giriş, bir yönetici ve yetkisi bölüm bölüm seçilen personel.

Hiç kullanıcı yokken program şifresiz açılır, herkes her şeyi yapabilir. Yönetici hesabı oluşturulunca giriş zorunlu olur.
Yetki burada, sunucuda denetlenir; sayfadaki düğmelerin gizlenmesi yalnız görünüştür. Veri klasörü şifrelenmez:
bilgisayarda o klasörü açabilen biri dosyalara yine ulaşabilir.
"""
import hashlib
import hmac
import json
import secrets
import time
from contextlib import closing
from http.cookies import CookieError, SimpleCookie

import sunucu as s  # karşılıklı içe aktarma: s.* yalnız fonksiyonların içinde kullanılır

SEMA = """
CREATE TABLE IF NOT EXISTS kullanici (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kullanici TEXT NOT NULL UNIQUE, ad TEXT NOT NULL, sifre TEXT NOT NULL,
  yonetici INTEGER NOT NULL DEFAULT 0, yetki TEXT NOT NULL DEFAULT '{}', kurtarma TEXT NOT NULL DEFAULT '');
"""
GOR, DUZENLE, SIL = 1, 2, 3  # 0: göremez. Her düzey bir öncekini kapsar
BOLUM_ADI = {"atolyeler": "Atölyeler & Fiyatlar", "fiyatkararlari": "Fiyat Kararları", "maliyetler": "Maliyetler", "ihaleler": "İhaleler & Alımlar",
             "temin": "Doğrudan Temin", "rehber": "Telefon Rehberi", "notlar": "Notlar & Ajanda", "genel": "Sözleşmeler"}  # web'deki BOLUM ile aynı
TUR_BOLUM = {**dict.fromkeys(("kalem", "firma", "sozlesme", "gider", "bakim", "odeme", "dosya"), "genel"), "rehber": "rehber", "atolye": "atolyeler", "urun": "atolyeler",
             "maliyet": "maliyetler", "ihale": "ihaleler", "notlar": "notlar", "gorevli": "temin", "satinalma": "temin", "sorumlu": "temin", "temin": "temin",
             "fiyatkarar": "fiyatkararlari", "kurul": "fiyatkararlari"}
# Bir bölümün formu başka bölümün kaydından seçim yapıyorsa, o bölümü göremeyene yalnız gereken alanlar gider: tür -> (isteyen bölümler, alanlar ya da hepsi)
BAGLI = {"atolye": (("temin", "fiyatkararlari"), ("id", "ad", "sef", "yedek1", "yedek2")), "urun": (("fiyatkararlari",), None), "gorevli": (("fiyatkararlari",), None),
         "rehber": (("atolyeler", "temin", "fiyatkararlari"), ("id", "grup", "ad")), "maliyet": (("fiyatkararlari",), ("id", "yil", "imzalar")), "kurul": (("temin", "maliyetler"), None)}

OTURUM = {}  # anahtar -> {"id": kullanıcı, "kapandi": penceresi kapandı mı}. Program kapanınca silinir
DENEME = {}  # kullanıcı adı -> [yanlış sayısı, son deneme]
EN_COK_YANLIS, BEKLEME = 5, 30


class Kisi:
    """İsteği yapan. satir yoksa kullanıcı sistemi açılmamıştır, her şey serbesttir."""

    def __init__(self, satir=None):
        self.satir, self.yonetici = satir, satir is None or bool(satir["yonetici"])
        self.yetki = {} if satir is None else json.loads(satir["yetki"])

    def duzey(self, bolum):
        return SIL if self.yonetici else self.yetki.get(bolum, 0)

    def gerek(self, bolum, duzey):
        if self.duzey(bolum) < duzey:
            raise s.Yetkisiz(f"{BOLUM_ADI[bolum]} bölümünde {('', 'kayıtları görme', 'kayıt ekleme ve düzenleme', 'kayıt silme')[duzey]} yetkiniz yok. Yöneticinize başvurun.")

    def yonetici_gerek(self):
        if not self.yonetici:
            raise s.Yetkisiz("Bunu yalnız yönetici yapabilir.")


# ---------- şifre ----------

def karistir(sifre, tuz=None):
    tuz = tuz or secrets.token_bytes(16)
    return tuz.hex() + "$" + hashlib.scrypt(sifre.encode(), salt=tuz, n=2**14, r=8, p=5, maxmem=64 * 1024 * 1024).hex()


def tutar(sifre, kayitli):
    return hmac.compare_digest(karistir(sifre, bytes.fromhex(kayitli.split("$")[0])), kayitli)


def sifre_al(v, alan="sifre"):
    p = v.get(alan)
    if not isinstance(p, str) or not 6 <= len(p) <= 200:
        raise s.Hata("Şifre en az 6 karakter olmalıdır.")
    return p


def anahtar(ad):
    """DENEME, Deneme ve deneme aynı kullanıcıdır; ı ile i ayrılmaz."""
    return s.sade(ad).replace("ı", "i")


def dene(ad, dogru_mu):
    """Şifreyi denetler. Art arda yanlış girilince bekletir."""
    d = DENEME.get(ad, [0, 0.0])
    kalan = int(d[1] + BEKLEME - time.time()) + 1
    if d[0] >= EN_COK_YANLIS and kalan > 0:
        raise s.Hata(f"Çok fazla yanlış deneme yapıldı. {kalan} saniye sonra tekrar deneyin.")
    if dogru_mu():
        DENEME.pop(ad, None)
        return True
    DENEME[ad] = [d[0] + 1, time.time()]
    return False


def kod_uret():
    h = "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(16))
    return "-".join(h[i:i + 4] for i in range(0, 16, 4))


def kod_duz(kod):
    return "".join(c for c in str(kod or "").upper() if c.isalnum())


# ---------- oturum ----------

def cerez_adi(istek):
    return f"oturum{istek.server.server_port}"  # çerezler kapıya göre ayrılmaz, öbür kopya bunu ezmesin


def oturum_al(istek):
    try:
        c = SimpleCookie(istek.headers.get("Cookie", "")).get(cerez_adi(istek))
    except CookieError:
        return None
    return c.value if c and c.value in OTURUM else None


def oturum_ac(istek, kid):
    a = secrets.token_urlsafe(32)
    OTURUM[a] = {"id": kid, "kapandi": False}
    return {"Set-Cookie": f"{cerez_adi(istek)}={a}; Path=/; HttpOnly; SameSite=Strict"}


def oturumlari_kapat(kid, haric=None):
    for a in [a for a, o in OTURUM.items() if o["id"] == kid and a != haric]:
        del OTURUM[a]


def pencere(istek, kapandi):
    a = oturum_al(istek)
    if a:
        OTURUM[a]["kapandi"] = kapandi


def kim(istek, yeni_pencere=False):
    """İsteği yapan kişi. Yetki her istekte kayıttan okunur; yöneticinin değişikliği hemen geçerli olur.
    Pencere kapatılıp yeniden açıldıysa program hâlâ arkada çalışıyor olsa bile şifre yeniden sorulur."""
    a = oturum_al(istek)
    if a and yeni_pencere and OTURUM[a]["kapandi"]:
        del OTURUM[a]
        a = None
    with closing(s.baglan()) as b:
        if not b.execute("SELECT 1 FROM kullanici").fetchone():
            return Kisi()
        k = a and b.execute("SELECT * FROM kullanici WHERE id = ?", (OTURUM[a]["id"],)).fetchone()
    if not k:
        raise s.GirisGerekli("Giriş yapın.")
    return Kisi(k)


# ---------- işlemler: her biri (yanıt, ek başlık) döndürür ----------

def giris(istek, v):
    ad = anahtar(str(v.get("kullanici") or ""))
    with closing(s.baglan()) as b:
        k = next((x for x in b.execute("SELECT * FROM kullanici") if anahtar(x["kullanici"]) == ad), None)
    sifre = str(v.get("sifre") or "")[:200]
    if not dene(ad, lambda: tutar(sifre, k["sifre"] if k else karistir("")) and k is not None):
        raise s.Hata("Kullanıcı adı ya da şifre yanlış.")
    return {}, oturum_ac(istek, k["id"])


def cikis(istek, v):
    OTURUM.pop(oturum_al(istek), None)
    return {}, None


def bilgiler(b, v, kid=None):
    ad, kullanici = s.metin(v, "ad", "Ad soyad", True, 100), s.metin(v, "kullanici", "Kullanıcı adı", True, 40)
    if len(kullanici) < 3 or any(c.isspace() for c in kullanici):
        raise s.Hata("Kullanıcı adı en az 3 karakter olmalı, içinde boşluk olmamalıdır.")
    if any(anahtar(x["kullanici"]) == anahtar(kullanici) for x in b.execute("SELECT kullanici FROM kullanici WHERE id <> ?", (kid or 0,))):
        raise s.Hata(f"{kullanici} kullanıcı adı zaten var.")
    return {"ad": ad, "kullanici": kullanici}


def yonetici_kur(istek, v):
    kod = kod_uret()
    with closing(s.baglan()) as b, b:
        if b.execute("SELECT 1 FROM kullanici").fetchone():
            raise s.Yetkisiz("Yönetici hesabı zaten var.")
        kid = s.yaz(b, "kullanici", None, {**bilgiler(b, v), "sifre": karistir(sifre_al(v)), "yonetici": 1, "kurtarma": karistir(kod_duz(kod))})
    return {"kod": kod}, oturum_ac(istek, kid)


def kurtar(istek, v):
    """Yönetici şifresini unuttuysa kurtarma koduyla yenisini koyar. Kod bir kez kullanılır, yenisi verilir."""
    yeni = sifre_al(v)
    with closing(s.baglan()) as b, b:
        k = b.execute("SELECT * FROM kullanici WHERE yonetici = 1").fetchone()
        if not k or not dene("*kurtarma", lambda: tutar(kod_duz(v.get("kod")), k["kurtarma"])):
            raise s.Hata("Kurtarma kodu yanlış.")
        kod = kod_uret()
        b.execute("UPDATE kullanici SET sifre = ?, kurtarma = ? WHERE id = ?", (karistir(yeni), karistir(kod_duz(kod)), k["id"]))
    oturumlari_kapat(k["id"])
    DENEME.pop(anahtar(k["kullanici"]), None)
    return {"kod": kod, "kullanici": k["kullanici"]}, oturum_ac(istek, k["id"])


def sifrem(istek, v):
    """Girmiş olan kişi kendi şifresini değiştirir."""
    k = kim(istek).satir
    if k is None:
        raise s.Hata("Önce yönetici hesabı oluşturun.")
    yeni = sifre_al(v)
    if not dene(anahtar(k["kullanici"]), lambda: tutar(str(v.get("eski") or "")[:200], k["sifre"])):
        raise s.Hata("Şimdiki şifre yanlış.")
    with closing(s.baglan()) as b, b:
        b.execute("UPDATE kullanici SET sifre = ? WHERE id = ?", (karistir(yeni), k["id"]))
    oturumlari_kapat(k["id"], oturum_al(istek))
    return {}, None


def yonetici_al(istek):
    k = kim(istek)
    k.yonetici_gerek()
    if k.satir is None:
        raise s.Hata("Önce yönetici hesabı oluşturun.")
    return k.satir


def kaydet(istek, v):
    """Personel ekler ya da düzenler. Yöneticinin yalnız adı değişir; yetkisi kısılamaz."""
    ben, kid = yonetici_al(istek), v.get("id")
    with closing(s.baglan()) as b, b:
        a = bilgiler(b, v, kid)
        if not (kid and s.tek(b, "kullanici", kid)["yonetici"]):
            yetki = v.get("yetki")
            if not isinstance(yetki, dict) or any(h not in BOLUM_ADI or type(d) is not int or not 0 <= d <= SIL for h, d in yetki.items()):
                raise s.Hata("Yetkiler okunamadı. Sayfayı yenileyip tekrar deneyin.")
            if not any(yetki.values()):
                raise s.Hata("En az bir bölüm için yetki seçin.")
            a["yetki"] = json.dumps(yetki)
            if not kid or v.get("sifre"):
                a["sifre"] = karistir(sifre_al(v))
        yeni = s.yaz(b, "kullanici", kid, a)
    if "sifre" in a and kid != ben["id"]:
        oturumlari_kapat(yeni)
        DENEME.pop(anahtar(a["kullanici"]), None)
    return {"id": yeni}, None


def sil(istek, v):
    yonetici_al(istek)
    with closing(s.baglan()) as b, b:
        k = s.tek(b, "kullanici", s.tam(v, "id"))
        if k["yonetici"]:
            raise s.Hata("Yönetici silinemez.")
        b.execute("DELETE FROM kullanici WHERE id = ?", (k["id"],))
    oturumlari_kapat(k["id"])
    return {}, None


def yeni_kod(istek, v):
    ben, kod = yonetici_al(istek), kod_uret()
    with closing(s.baglan()) as b, b:
        b.execute("UPDATE kullanici SET kurtarma = ? WHERE id = ?", (karistir(kod_duz(kod)), ben["id"]))
    return {"kod": kod}, None


def girisi_kaldir(istek, v):
    """Bütün kullanıcıları siler; program eskisi gibi şifresiz açılır. Öbür kayıtlara dokunmaz."""
    ben = yonetici_al(istek)
    if not dene(anahtar(ben["kullanici"]), lambda: tutar(str(v.get("sifre") or "")[:200], ben["sifre"])):
        raise s.Hata("Şifre yanlış.")
    with closing(s.baglan()) as b, b:
        b.execute("DELETE FROM kullanici")
    OTURUM.clear()
    return {}, None


ISLEM = {"/api/giris": giris, "/api/cikis": cikis, "/api/yoneticikur": yonetici_kur, "/api/kurtar": kurtar, "/api/sifrem": sifrem,
         "/api/kullanici": kaydet, "/api/kullanicisil": sil, "/api/kurtarmakodu": yeni_kod, "/api/giriskaldir": girisi_kaldir}


# ---------- okuma ----------

def suz(v, kisi):
    """Sayfaya giden kayıtlardan kişinin göremeyeceklerini çıkarır, kim olduğunu ekler."""
    k = kisi.satir
    v["kullanici"] = k and {"id": k["id"], "ad": k["ad"], "kullanici": k["kullanici"], "yonetici": kisi.yonetici, "yetki": kisi.yetki}
    if kisi.yonetici:
        if k:
            with closing(s.baglan()) as b:
                v["kullanicilar"] = [{"id": x["id"], "ad": x["ad"], "kullanici": x["kullanici"], "yonetici": x["yonetici"], "yetki": json.loads(x["yetki"])}
                                     for x in b.execute("SELECT * FROM kullanici ORDER BY yonetici DESC, id")]
        return v
    for tur, bolum in TUR_BOLUM.items():
        if tur not in v or kisi.duzey(bolum):
            continue
        isteyen, alanlar = BAGLI.get(tur, ((), None))
        if not any(map(kisi.duzey, isteyen)):
            v[tur] = []
        elif alanlar:
            v[tur] = [{a: d if a in alanlar else type(d)() for a, d in x.items()} for x in v[tur]]
    v["konum"] = ""
    return v
