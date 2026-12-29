"""Giriş ve yetki testleri. Bütün ad ve şifreler uydurmadır."""
import json
import re
import unittest
import urllib.error
import urllib.request
from contextlib import closing
from pathlib import Path
from unittest import mock

import test_sunucu as t  # geçici Veri klasörünü kurar
import isyurdu
import kullanici
import sunucu
from test_isyurdu import kitap

SIFRE = "deneme-sifresi"


class Kullanici(unittest.TestCase):
    setUpClass = classmethod(t.Testler.setUpClass.__func__)
    tearDownClass = classmethod(t.Testler.tearDownClass.__func__)

    def setUp(self):
        self.temizle()
        self.addCleanup(self.temizle)  # öbür testler şifresiz çalışır

    @staticmethod
    def temizle():
        with closing(sunucu.baglan()) as b, b:
            b.execute("DELETE FROM kullanici")
        kullanici.OTURUM.clear()
        kullanici.DENEME.clear()

    def iste(self, yol, govde=None, cerez=""):
        veri = govde if isinstance(govde, bytes) else None if govde is None else json.dumps(govde).encode()
        try:
            with urllib.request.urlopen(urllib.request.Request(self.kok + yol, data=veri, headers={"Cookie": cerez} if cerez else {})) as y:
                return y.status, y.read(), (y.headers.get("Set-Cookie") or "").split(";")[0]
        except urllib.error.HTTPError as h:
            return h.code, h.read(), ""

    def tamam(self, yol, govde=None, cerez=""):
        kod, g, c = self.iste(yol, govde, cerez)
        self.assertEqual(kod, 200, g.decode(errors="replace"))
        return json.loads(g), c

    def kod(self, beklenen, yol, govde=None, cerez="", parca=""):
        kod, g, _ = self.iste(yol, govde, cerez)
        self.assertEqual(kod, beklenen, f"{yol} {g[:200]}")
        self.assertIn(parca, g.decode(errors="replace"))

    def yonetici(self):
        v, c = self.tamam("/api/yoneticikur", {"ad": "Yönetici Deneme", "kullanici": "Yonetici", "sifre": SIFRE})
        return v["kod"], c

    def personel(self, y, ad="personel", **yetki):
        kid = self.tamam("/api/kullanici", {"ad": "Personel Deneme", "kullanici": ad, "sifre": SIFRE, "yetki": yetki}, y)[0]["id"]
        return kid, self.tamam("/api/giris", {"kullanici": ad, "sifre": SIFRE})[1]

    def test_kullanici_yokken_serbest(self):
        self.assertIsNone(self.tamam("/api/durum")[0]["kullanici"])
        self.kod(400, "/api/kullanici", {"ad": "A", "kullanici": "abc", "sifre": SIFRE, "yetki": {"temin": 1}}, parca="Önce yönetici")
        for v, m in (({"kullanici": "ab"}, "en az 3"), ({"kullanici": "a b c"}, "boşluk"), ({"sifre": "12345"}, "en az 6"), ({"ad": ""}, "boş")):
            self.kod(400, "/api/yoneticikur", {"ad": "A", "kullanici": "abc", "sifre": SIFRE, **v}, parca=m)

    def test_girmeden_hicbir_sey_acilmaz(self):
        _, y = self.yonetici()
        for yol in ("/api/durum", "/api/excel", "/api/liste?tur=ihale", "/api/yedek", "/dosya/1", "/api/olmayan"):
            self.kod(401, yol)
            self.kod(401, yol, cerez=y + "x")
        for ad in (*sunucu.KAYDET, *isyurdu.KAYDET, "sil", "aktar", "teminaktar", "guncelle", "dosya?tur=bakim&id=1&ad=a.pdf", "kullanici", "kullanicisil", "kurtarmakodu", "giriskaldir", "sifrem"):
            self.kod(401, "/api/" + ad, {})
        self.kod(403, "/api/yoneticikur", {"ad": "B", "kullanici": "baska", "sifre": SIFRE})
        self.assertNotIn(b"sifre", self.iste("/api/durum", cerez=y)[1])
        self.assertNotIn(SIFRE.encode(), (sunucu.VERI / "bakim.db").read_bytes())

    def test_giris(self):
        self.yonetici()
        self.kod(400, "/api/giris", {"kullanici": "yonetici", "sifre": "yanlis"}, parca="yanlış")
        self.kod(400, "/api/giris", {"kullanici": "yok", "sifre": SIFRE}, parca="yanlış")
        c = self.tamam("/api/giris", {"kullanici": " YONETICI ", "sifre": SIFRE})[1]
        self.assertTrue(self.tamam("/api/durum", cerez=c)[0]["kullanici"]["yonetici"])
        self.tamam("/api/cikis", {}, c)
        self.kod(401, "/api/durum", cerez=c)
        for _ in range(5):
            self.kod(400, "/api/giris", {"kullanici": "yonetici", "sifre": "yanlis"}, parca="Kullanıcı adı ya da")
        self.kod(400, "/api/giris", {"kullanici": "yonetici", "sifre": SIFRE}, parca="saniye sonra")
        kullanici.DENEME["yonetici"][1] -= 31
        self.tamam("/api/giris", {"kullanici": "yonetici", "sifre": SIFRE})

    def test_her_bolumun_duzeyleri(self):
        """Her tür, her düzeyde: görmeyen boş alır, gören yazamaz, yazan silemez."""
        _, y = self.yonetici()
        kid, p = self.personel(y, notlar=1)
        turler = {**{a: a for a in (*sunucu.KAYDET, *isyurdu.KAYDET)}, "dosya": None}
        self.assertEqual(set(turler), set(kullanici.TUR_BOLUM))
        for bolum in kullanici.BOLUM_ADI:
            for duzey in range(4):
                diger = "notlar" if bolum != "notlar" else "rehber"
                self.tamam("/api/kullanici", {"id": kid, "ad": "P", "kullanici": "personel", "yetki": {bolum: duzey, diger: 1}}, y)
                for tur, b in kullanici.TUR_BOLUM.items():
                    d = duzey if b == bolum else 1 if b == diger else 0
                    if turler[tur]:
                        self.assertEqual(self.iste("/api/" + tur, {"id": 999999}, p)[0] == 403, d < 2, (bolum, duzey, tur, "kaydet"))
                    self.assertEqual(self.iste("/api/sil", {"tur": tur, "idler": []}, p)[0] == 403, d < 3, (bolum, duzey, tur, "sil"))
                for tur in isyurdu.EXCEL_ADI:
                    b = kullanici.TUR_BOLUM[tur]
                    self.assertEqual(self.iste("/api/liste?tur=" + tur, cerez=p)[0], 200 if (duzey if b == bolum else b == diger) else 403)
                genel = duzey if bolum == "genel" else 0
                self.assertEqual(self.iste("/api/excel", cerez=p)[0], 200 if genel else 403)
                self.assertEqual(self.iste("/dosya/999999", cerez=p)[0], 400 if genel else 403)
                self.assertEqual(self.iste("/api/dosya?tur=bakim&id=1&ad=a.pdf", b"x", p)[0], 400 if genel > 1 else 403)
        for yol, g in (("/api/yedek", None), ("/api/guncelle", {}), ("/api/kullanici", {}), ("/api/kullanicisil", {"id": kid}), ("/api/kurtarmakodu", {}), ("/api/giriskaldir", {"sifre": SIFRE})):
            self.kod(403, yol, g, p)

    def test_goremedigi_gelmez(self):
        _, y = self.yonetici()
        a = self.tamam("/api/atolye", {"ad": "Yetki Atölyesi", "sef": "Ali", "notlar": "GIZLI-A"}, y)[0]["id"]
        self.tamam("/api/urun", {"atolye_id": a, "ad": "Masa", "kdv": 20, "haric": 777001, "dahil": 900000}, y)
        self.tamam("/api/rehber", {"grup": "firma", "ad": "Yetki Firması", "vkn": "1234567890", "telefon": "GIZLI-T", "notlar": "GIZLI-R"}, y)
        self.tamam("/api/maliyet", {"ad": "GIZLI-M", "yil": 2031, "talep": 777002, "kalemler": [{"ad": "GIZLI-G", "tutar": 3}], "imzalar": [{"ad": "İmzacı Kişi", "gorev": "Müdür"}]}, y)
        self.tamam("/api/ihale", {"ad": "GIZLI-I", "tarih": "2026-12-01"}, y)
        self.tamam("/api/notlar", {"metin": "GIZLI-N"}, y)
        kid, p = self.personel(y, temin=1)
        v, _ = self.tamam("/api/durum", cerez=p)
        ham = json.dumps(v, ensure_ascii=False)
        self.assertNotIn("GIZLI", ham)
        self.assertNotIn("7770", ham)
        self.assertNotIn("1234567890", ham)
        self.assertNotIn("kullanicilar", v)
        self.assertEqual((v["konum"], v["urun"], v["maliyet"], v["ihale"], v["notlar"]), ("", [], [], [], []))
        self.assertIn("Yetki Firması", [r["ad"] for r in v["rehber"]])  # firma adı fiyat formunda seçilir
        self.assertEqual(next(x["sef"] for x in v["atolye"] if x["id"] == a), "Ali")
        self.tamam("/api/kullanici", {"id": kid, "ad": "P", "kullanici": "personel", "yetki": {"fiyatkararlari": 1}}, y)
        v, _ = self.tamam("/api/durum", cerez=p)
        self.assertNotIn("GIZLI", json.dumps(v))
        self.assertTrue([u for u in v["urun"] if u["haric"] == 777001])
        self.assertIn("İmzacı Kişi", [i["ad"] for m in v["maliyet"] for i in m["imzalar"]])
        self.tamam("/api/kullanici", {"id": kid, "ad": "P", "kullanici": "personel", "yetki": {"notlar": 1}}, y)
        v, _ = self.tamam("/api/durum", cerez=p)
        self.assertEqual([k for k in kullanici.TUR_BOLUM if v.get(k) and k != "notlar"], [])

    def test_personel_yonetimi(self):
        _, y = self.yonetici()
        self.kod(400, "/api/kullanici", {"ad": "P", "kullanici": "YÖNETİCİ".replace("Ö", "O").replace("İ", "I"), "sifre": SIFRE, "yetki": {"temin": 1}}, y, "zaten var")
        for yetki in ({}, {"temin": 0}, {"yok": 1}, {"temin": 4}, {"temin": True}, {"temin": "1"}, None):
            self.kod(400, "/api/kullanici", {"ad": "P", "kullanici": "personel", "sifre": SIFRE, "yetki": yetki}, y)
        self.kod(400, "/api/kullanici", {"ad": "P", "kullanici": "personel", "yetki": {"temin": 1}}, y, "en az 6")
        kid, p = self.personel(y, temin=1)
        self.tamam("/api/kullanici", {"id": kid, "ad": "P", "kullanici": "personel", "sifre": "", "yetki": {"temin": 2}}, y)
        self.assertEqual(self.tamam("/api/durum", cerez=p)[0]["kullanici"]["yetki"], {"temin": 2})  # hemen geçerli, şifre aynı
        self.tamam("/api/kullanici", {"id": kid, "ad": "P", "kullanici": "personel", "sifre": "yeni-sifre", "yetki": {"temin": 2}}, y)
        self.kod(401, "/api/durum", cerez=p)
        p = self.tamam("/api/giris", {"kullanici": "personel", "sifre": "yeni-sifre"})[1]
        self.kod(400, "/api/sifrem", {"eski": "yanlis", "sifre": "ucuncu-sifre"}, p, "Şimdiki şifre")
        self.tamam("/api/sifrem", {"eski": "yeni-sifre", "sifre": "ucuncu-sifre"}, p)
        self.tamam("/api/durum", cerez=p)
        ben = self.tamam("/api/durum", cerez=y)[0]["kullanici"]["id"]
        self.kod(400, "/api/kullanicisil", {"id": ben}, y, "Yönetici silinemez")
        self.tamam("/api/kullanici", {"id": ben, "ad": "Yeni Ad", "kullanici": "yonetici", "yetki": {"temin": 0}}, y)
        self.assertTrue(self.tamam("/api/durum", cerez=y)[0]["kullanici"]["yonetici"])
        self.tamam("/api/kullanicisil", {"id": kid}, y)
        self.kod(401, "/api/durum", cerez=p)
        self.kod(400, "/api/giris", {"kullanici": "personel", "sifre": "ucuncu-sifre"})

    def test_kurtarma_ve_kaldirma(self):
        kod, y = self.yonetici()
        self.kod(400, "/api/kurtar", {"kod": "AAAA", "sifre": "yeni-sifre"}, parca="Kurtarma kodu")
        v, c = self.tamam("/api/kurtar", {"kod": kod.lower().replace("-", " "), "sifre": "yeni-sifre"})
        self.kod(401, "/api/durum", cerez=y)
        self.tamam("/api/durum", cerez=c)
        self.kod(400, "/api/kurtar", {"kod": kod, "sifre": "baska-sifre"})
        ikinci = self.tamam("/api/kurtarmakodu", {}, c)[0]["kod"]
        self.kod(400, "/api/kurtar", {"kod": v["kod"], "sifre": "baska-sifre"})
        self.tamam("/api/kurtar", {"kod": ikinci, "sifre": "baska-sifre"})
        c = self.tamam("/api/giris", {"kullanici": "yonetici", "sifre": "baska-sifre"})[1]
        self.kod(400, "/api/giriskaldir", {"sifre": "yanlis"}, c, "yanlış")
        self.tamam("/api/giriskaldir", {"sifre": "baska-sifre"}, c)
        self.assertIsNone(self.tamam("/api/durum")[0]["kullanici"])

    def test_kapanan_pencere(self):
        _, y = self.yonetici()
        self.iste("/api/kapandi", b"", y)
        self.tamam("/api/durum", cerez=y)  # sayfa yenilendi: giriş durur
        self.iste("/api/ses", b"", y)      # yeni açılan pencerenin ilk sesi girişi geri getirmez
        self.kod(401, "/api/durum?yeni=1", cerez=y)
        y = self.tamam("/api/giris", {"kullanici": "yonetici", "sifre": SIFRE})[1]
        self.iste("/api/kapandi", b"", y)
        self.iste("/api/ses", b"1", y)     # iki pencereden biri kapandı, öbürü açık
        self.tamam("/api/durum?yeni=1", cerez=y)

    def test_exceldan_alma_yetkiye_uyar(self):
        _, y = self.yonetici()
        _, p = self.personel(y, rehber=2, atolyeler=1)
        self.tamam("/api/atolye", {"ad": "Boş Görevli Atölyesi"}, y)
        ic = kitap(Atölyeler=[["Atölye", "Atölye Şefi", "1. Yedek Görevli", "2. Yedek Görevli", "Notlar"], ["Boş Görevli Atölyesi", "Yazılmamalı", "", "", ""], ["Yeni Yetkisiz", "A", "", "", ""]],
                   Firmalar=[["Ad", "Kurum", "Birim", "Yetkili", "Telefon", "Telefon 2", "Dahili", "E-posta", "Vergi No", "TCKN", "Doğum Tarihi", "Notlar"], ["Excel Yetki Firması", "", "", "", "0368", "", "", "", "", "", "", ""]])
        v = self.tamam("/api/aktar", ic, p)[0]
        self.assertEqual(v["eklenen"], {"rehber": 1})
        self.assertIn("yetkiniz yok", v["uyarilar"][0])
        self.assertNotIn("Yazılmamalı", json.dumps(self.tamam("/api/durum", cerez=y)[0]["atolye"], ensure_ascii=False))

    def test_sayfa_sunucuyla_ayni(self):
        """Yeni bölüm ya da tür eklenince yetki listesi unutulmasın."""
        web = Path(sunucu.KAYNAK)
        js = "".join((web / a).read_text("utf-8") for a in ("isyurdu.js", "karar.js"))
        self.assertEqual(set(re.findall(r'\{ h: "(\w+)", alt:', js)), set(kullanici.BOLUM_ADI))
        k = (web / "kullanici.js").read_text("utf-8")
        turler = dict(re.findall(r'(\w+): "(\w+)"', re.search(r"const TUR_BOLUM = \{(.*?)\};", k)[1]))
        for tur, b in turler.items():
            self.assertEqual(kullanici.TUR_BOLUM[tur], b)
        self.assertEqual({t for t, b in kullanici.TUR_BOLUM.items() if b != "genel"} - set(turler), {"satinalma", "kurul", "sorumlu"})


if __name__ == "__main__":
    unittest.main()
