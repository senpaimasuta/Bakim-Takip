import hashlib
import io
import json
import os
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
import zipfile
from datetime import date
from pathlib import Path
from unittest import mock
from urllib.parse import quote

GECICI = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ["BAKIM_VERI"] = str(Path(GECICI.name) / "Veri")
import guncelle  # noqa: E402
import sunucu  # noqa: E402
from openpyxl import load_workbook  # noqa: E402


class SabitGun(date):
    @classmethod
    def today(cls):
        return cls(2027, 7, 15)


class Testler(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.yama = mock.patch.object(sunucu, "date", SabitGun)
        cls.yama.start()
        sunucu.hazirla()
        cls.s = sunucu.sunucu_ac(48700)
        threading.Thread(target=cls.s.serve_forever, daemon=True).start()
        cls.kok = f"http://127.0.0.1:{cls.s.server_port}"
        cls.sira = 1000000000

    @classmethod
    def tearDownClass(cls):
        cls.s.shutdown()
        cls.s.server_close()
        cls.yama.stop()

    def iste(self, yol, govde=None, baslik=None):
        veri = govde if isinstance(govde, bytes) else None if govde is None else json.dumps(govde).encode()
        r = urllib.request.Request(self.kok + yol, data=veri, headers=baslik or {})
        try:
            with urllib.request.urlopen(r) as y:
                return y.status, y.read()
        except urllib.error.HTTPError as h:
            return h.code, h.read()

    def tamam(self, yol, govde=None):
        kod, g = self.iste(yol, govde)
        self.assertEqual(kod, 200, g.decode(errors="replace"))
        return json.loads(g)

    def red(self, yol, govde, parca):
        kod, g = self.iste(yol, govde)
        self.assertEqual(kod, 400)
        self.assertIn(parca, json.loads(g)["hata"])

    def firma(self, **k):
        Testler.sira += 1
        return self.tamam("/api/firma", {"ad": "Deneme Ltd.", "kimlik_turu": "VKN", "kimlik_no": str(Testler.sira), **k})["id"]

    def soz(self, f, **k):
        Testler.sira += 1
        return self.tamam("/api/sozlesme", {"no": f"S-{Testler.sira}", "is_turu": "jenerator", "firma_id": f, "tarih": "2026-12-24", "baslangic": "2027-01", "bitis": "2027-12",
                                            "bedel": 5000000, **k})["id"]

    def bakim(self, s, ay="2027-01", **k):
        return self.tamam("/api/bakim", {"sozlesme_id": s, "ay": ay, "tarih": ay + "-10", "gelen": "Ali", "yapilan": "Yağ değişti", "ilgilenen": "Veli", **k})["id"]

    def bul(self, tablo, kid):
        return next((x for x in self.tamam("/api/durum")[tablo] if x["id"] == kid), None)

    def test_kimlik_uzunluklari(self):
        t = lambda tur, no, p: self.red("/api/firma", {"ad": "X", "kimlik_turu": tur, "kimlik_no": no}, p)
        for no in ("123456789", "12345678901", "12345abcde", "١٢٣٤٥٦٧٨٩٠"):
            t("VKN", no, "tam 10 rakam")
        for no in ("1234567890", "123456789012"):
            t("TCKN", no, "tam 11 rakam")
        f = self.firma(kimlik_turu="TCKN", kimlik_no="10000000146", dogum_tarihi="1975-03-09")
        self.assertEqual(self.bul("firma", f)["kimlik_turu"], "TCKN")
        t("TCKN", "10000000146", "zaten kayıtlı")

    def test_dogum_tarihi(self):
        v = {"ad": "Şahıs", "kimlik_turu": "TCKN", "kimlik_no": "10000000078"}
        self.red("/api/firma", v, "Doğum tarihi boş")
        self.red("/api/firma", {**v, "dogum_tarihi": "1899-12-31"}, "geçerli bir tarih değil")
        self.red("/api/firma", {**v, "dogum_tarihi": "2027-07-16"}, "bugünden ileri")
        f = self.tamam("/api/firma", {**v, "dogum_tarihi": "1968-02-29"})["id"]
        self.assertEqual(self.bul("firma", f)["dogum_tarihi"], "1968-02-29")
        self.soz(f)
        k = load_workbook(io.BytesIO(self.iste(f"/api/excel?firma={f}")[1]))["Firmalar"]
        self.assertEqual((k["E1"].value, k["E2"].value.strftime("%Y-%m-%d")), ("Doğum Tarihi", "1968-02-29"))
        self.tamam("/api/firma", {**v, "id": f, "kimlik_turu": "VKN", "kimlik_no": "9000000078", "dogum_tarihi": "1968-02-29"})
        self.assertEqual(self.bul("firma", f)["dogum_tarihi"], "")

    def test_ay_durumlari_ve_odeme_toplami(self):
        s = self.soz(self.firma())
        self.bakim(s, "2027-01")
        a = self.bul("sozlesme", s)["aylar"]
        self.assertEqual([x["durum"] for x in a], ["yapildi"] + ["gecikti"] * 5 + ["bu_ay"] + ["gelecek"] * 5)
        self.tamam("/api/odeme", {"sozlesme_id": s, "tarih": "2027-07-01", "tutar": 2500000})
        k = self.bul("sozlesme", s)
        self.assertEqual((k["odenen"], k["odeme_sayisi"]), (2500000, 1))

    def test_bakim_kurallari(self):
        s = self.soz(self.firma())
        b = self.bakim(s, "2027-02")
        v = {"sozlesme_id": s, "ay": "2027-02", "tarih": "2027-02-10", "gelen": "A", "yapilan": "B", "ilgilenen": "C"}
        self.red("/api/bakim", v, "zaten girilmiş")
        self.red("/api/bakim", {**v, "ay": "2028-01"}, "dönemin")
        self.red("/api/bakim", {**v, "ay": "2027-03", "tarih": "2027-07-16"}, "bugünden ileri")
        self.red("/api/bakim", {**v, "ay": "2027-03", "ilgilenen": " "}, "boş bırakılamaz")
        self.tamam("/api/bakim", {**v, "id": b, "yapilan": "Filtre"})
        self.assertEqual(self.bul("bakim", b)["yapilan"], "Filtre")
        self.red("/api/sozlesme", {"id": s, "no": "Y-1", "firma_id": self.bul("sozlesme", s)["firma_id"], "tarih": "2026-12-24", "baslangic": "2027-03", "bitis": "2027-12"}, "Şubat 2027")

    def test_pul_harc(self):
        s = self.soz(self.firma())
        self.red("/api/gider", {"id": s, "pul_yatti": True, "pul_tutar": 0}, "girilmelidir")
        self.tamam("/api/gider", {"id": s, "pul_yatti": True, "pul_tutar": 28450, "pul_tarih": "2027-01-04", "harc_yatti": False, "harc_tutar": 99})
        k = self.bul("sozlesme", s)
        self.assertEqual((k["pul_yatti"], k["pul_tutar"], k["harc_yatti"], k["harc_tutar"]), (1, 28450, 0, 0))
        v = {a: k[a] for a in ("id", "no", "firma_id", "tarih", "baslangic", "bitis", "bedel")}
        al = lambda: [self.bul("sozlesme", s)[a] for a in ("notlar", "pul_yatti", "pul_tutar", "pul_tarih", "harc_yatti", "harc_tutar")]
        self.tamam("/api/sozlesme", {**v, "notlar": "a"})  # pul ve harç gönderilmezse kayıtlı olan silinmez
        self.assertEqual(al(), ["a", 1, 28450, "2027-01-04", 0, 0])
        self.red("/api/sozlesme", {**v, "notlar": "b", "pul_yatti": False, "harc_yatti": True, "harc_tutar": 0}, "girilmelidir")
        self.assertEqual(al()[:3], ["a", 1, 28450])
        self.tamam("/api/sozlesme", {**v, "notlar": "b", "pul_yatti": False, "harc_yatti": True, "harc_tutar": 5000})
        self.assertEqual(al(), ["b", 0, 0, "", 1, 5000])

    def test_numara_silinince_tekrar_kullanilmaz(self):
        s = self.soz(self.firma(), baslangic="2027-01")
        no = lambda i: int(self.bul("bakim", i)["no"][-4:])
        b = self.bakim(s, "2027-04")
        ilk = no(b)
        self.tamam("/api/sil", {"tur": "bakim", "idler": [b]})
        self.assertGreater(no(self.bakim(s, "2027-04")), ilk)

    def test_sozlesme_no_elle(self):
        f = self.firma()
        s = self.soz(f, no=" 2027/15 İHALE ")
        k = self.bul("sozlesme", s)
        self.assertEqual(k["no"], "2027/15 İHALE")
        yeni = {"is_turu": "asansor", "firma_id": f, "tarih": "2027-01-01", "baslangic": "2027-01", "bitis": "2027-12"}
        self.red("/api/sozlesme", yeni, "Sözleşme no boş")
        self.red("/api/sozlesme", {**yeni, "no": "2027/15 ihale"}, "zaten kayıtlı")
        self.tamam("/api/sozlesme", {**yeni, "id": s, "no": "2027/16"})
        self.assertEqual((self.bul("sozlesme", s)["no"], self.bul("sozlesme", s)["is_turu"]), ("2027/16", "jenerator"))

    def test_bakim_kalemi(self):
        self.assertEqual([k["ad"] for k in self.tamam("/api/durum")["kalem"]][:3], ["Jeneratör", "Kompanzasyon", "Asansör"])
        self.red("/api/kalem", {"ad": " "}, "boş bırakılamaz")
        self.red("/api/kalem", {"ad": "ASANSÖR"}, "zaten")
        i = self.tamam("/api/kalem", {"ad": "Yangın <Tüpü>"})["id"]
        self.tamam("/api/kalem", {"id": i, "ad": "Klima"})
        k = self.bul("kalem", i)
        self.assertEqual(k["ad"], "Klima")
        f = self.firma()
        s = self.soz(f, is_turu=k["anahtar"])
        self.assertEqual(load_workbook(io.BytesIO(self.iste(f"/api/excel?is={k['anahtar']}")[1]))["Sözleşmeler"]["B2"].value, "Klima")
        self.red("/api/sil", {"tur": "kalem", "idler": [i]}, "silinemez")
        self.tamam("/api/sil", {"tur": "sozlesme", "idler": [s]})
        self.tamam("/api/sil", {"tur": "kalem", "idler": [i]})
        self.assertIsNone(self.bul("kalem", i))
        self.red("/api/sozlesme", {"no": "Z", "is_turu": k["anahtar"], "firma_id": f, "tarih": "2027-01-01", "baslangic": "2027-01", "bitis": "2027-12"}, "kalemi seçin")
        self.red("/api/sil", {"tur": "kalem", "idler": [x["id"] for x in self.tamam("/api/durum")["kalem"]]}, "ilinemez" if self.tamam("/api/durum")["sozlesme"] else "En az")

    def test_dosyalar(self):
        s = self.soz(self.firma())
        b = self.bakim(s)
        y = lambda tur, i, ad: f"/api/dosya?tur={tur}&id={i}&ad={quote(ad)}"
        pdf, jpg = b"%PDF-1.7 deneme", b"\xff\xd8\xff\xe0 deneme"
        d = self.tamam(y("sozlesme", s, "Sözleşme şğ.pdf"), pdf)["id"]
        self.assertEqual(self.iste(f"/dosya/{d}"), (200, pdf))
        self.tamam(y("sozlesme", s, "a.docx"), b"PK\x03\x04x")
        self.tamam(y("bakim", b, "form.JPEG"), jpg)
        self.tamam(y("bakim", b, "form.pdf"), pdf)
        self.red(y("bakim", b, "a.docx"), b"PK\x03\x04x", "JPEG, PNG ya da PDF")
        self.red(y("bakim", b, "sahte.png"), b"MZ sahte", "PNG dosyas")
        self.red(y("sozlesme", s, "a.jpg"), jpg, "PDF ya da Word")
        self.red(y("sozlesme", s, "a.pdf"), b"MZ sahte", "dosyası değil")
        self.red(y("sozlesme", s, "a.pdf"), b"", "boş")
        yollar = {x.name for x in sunucu.DOSYALAR.iterdir()}
        self.assertTrue(all(".." not in x for x in yollar))
        self.tamam("/api/sil", {"tur": "sozlesme", "idler": [s]})
        self.assertIsNone(self.bul("bakim", b))
        self.assertEqual(self.iste(f"/dosya/{d}")[0], 400)
        self.assertGreaterEqual(len(list(sunucu.SILINEN.iterdir())), 4)

    def test_toplu_silme(self):
        f = [self.firma() for _ in range(3)]
        s = self.soz(f[0])
        idler = [self.bakim(s, f"2027-0{i}") for i in (1, 2, 3)]
        self.assertEqual(self.tamam("/api/sil", {"tur": "bakim", "idler": idler[:2]})["silinen"], 2)
        self.assertIsNotNone(self.bul("bakim", idler[2]))
        self.assertEqual(self.tamam("/api/sil", {"tur": "firma", "idler": f[:2]})["silinen"], 2)
        self.assertIsNone(self.bul("sozlesme", s))
        self.assertIsNotNone(self.bul("firma", f[2]))
        self.red("/api/sil", {"tur": "sayac", "idler": [1]}, "seçilmedi")
        self.assertTrue(list(sunucu.YEDEKLER.glob("silme-oncesi-*.db")))

    def test_odeme_ve_dekont(self):
        f = self.firma()
        s, s2 = self.soz(f), self.soz(f, is_turu="asansor")
        self.red("/api/odeme", {"tarih": "2027-07-01", "tutar": 5}, "Firma ve sözleşme")
        self.red("/api/odeme", {"sozlesme_id": s, "tarih": "2027-07-01", "tutar": 0}, "girilmelidir")
        o = self.tamam("/api/odeme", {"sozlesme_id": s, "tarih": "2027-07-01", "tutar": 100})["id"]
        d = self.tamam(f"/api/dosya?tur=odeme&id={o}&ad=dekont.pdf", b"%PDF-1.4")["id"]
        self.red(f"/api/dosya?tur=odeme&id={o}&ad=dekont.jpg", b"\xff\xd8\xff", "PDF olmalıdır")
        self.assertEqual(self.bul("dosya", d)["odeme_id"], o)
        self.tamam("/api/odeme", {"id": o, "sozlesme_id": s2, "tarih": "2027-07-02", "tutar": 5000000})
        self.assertEqual((self.bul("sozlesme", s)["odenen"], self.bul("sozlesme", s2)["odenen"]), (0, 5000000))
        k = load_workbook(io.BytesIO(self.iste(f"/api/excel?firma={f}")[1]))
        self.assertEqual([h.value for h in k["Ödemeler"][2]][5:], [50000, None, "dekont.pdf"])
        self.tamam("/api/sil", {"tur": "odeme", "idler": [o]})
        self.assertIsNone(self.bul("dosya", d))

    def test_eski_veritabani_guncellenir(self):
        import sqlite3
        eski_sema = "\n".join(l for l in sunucu.SEMA.splitlines() if "EXISTS kalem" not in l).replace("  odeme_id INTEGER REFERENCES odeme(id) ON DELETE CASCADE,\n", "").replace(", dogum_tarihi TEXT NOT NULL DEFAULT ''", "").replace(
            "(sozlesme_id IS NOT NULL) + (bakim_id IS NOT NULL) + (odeme_id IS NOT NULL) = 1", "(sozlesme_id IS NULL) <> (bakim_id IS NULL)")
        yer = Path(GECICI.name) / "Eski"
        (yer / "Yedekler").mkdir(parents=True)
        b = sqlite3.connect(yer / "bakim.db")
        b.executescript(eski_sema)
        b.execute("INSERT INTO firma (id, no, ad, kimlik_turu, kimlik_no) VALUES (1, 'F-0001', 'A', 'VKN', '1234567890')")
        b.execute("INSERT INTO sozlesme (id, no, is_turu, firma_id, tarih, baslangic, bitis) VALUES (1, 'JEN-2027-001', 'jenerator', 1, '2027-01-01', '2027-01', '2027-12')")
        b.execute("INSERT INTO dosya VALUES (7, 1, NULL, 'a.pdf', 'x.pdf', 3, 't')")
        b.commit()
        b.close()
        with mock.patch.multiple(sunucu, VERI=yer, YEDEKLER=yer / "Yedekler", DOSYALAR=yer / "Dosyalar"):
            sunucu.hazirla()
            sunucu.hazirla()
            v = sunucu.durum()
        self.assertEqual([(d["id"], d["sozlesme_id"], d["odeme_id"], d["ad"]) for d in v["dosya"]], [(7, 1, None, "a.pdf")])
        self.assertEqual((v["firma"][0]["ad"], v["firma"][0]["dogum_tarihi"]), ("A", ""))
        self.assertEqual((len(v["kalem"]), v["sozlesme"][0]["no"]), (3, "JEN-2027-001"))
        self.assertEqual(len(list((yer / "Yedekler").glob("guncelleme-oncesi-*.db"))), 1)

    def test_guncelleme(self):
        yer, inen = Path(GECICI.name) / "Yayin", Path(GECICI.name) / "inen"
        yer.mkdir()
        ic = b"MZ yeni surum" * 1000
        olay = []

        def yaz(**k):
            v = {"surum": "9.10", "boyut": len(ic), "sha256": hashlib.sha256(ic).hexdigest(), "yenilikler": ["<b>x</b>"], **k}
            (yer / "surum.json").write_text(json.dumps(v))

        def bekle(kosul):
            son = time.time() + 10
            while not kosul() and time.time() < son:
                time.sleep(0.05)
            self.assertTrue(kosul())

        baslat = lambda: guncelle.baslat(lambda: olay.append("yedek"), lambda: olay.append("kapat"))
        (yer / guncelle.EXE).write_bytes(ic)
        yaz()
        with mock.patch.multiple(guncelle, KAYNAK=yer.as_uri() + "/", GECICI=inen, SURUM="9.9", _son_denetim=time.time()), \
                mock.patch.object(guncelle.subprocess, "Popen", lambda a, **k: olay.append(a)):
            guncelle.denetle()
            self.assertEqual(self.tamam("/api/surum")["yeni"], {"surum": "9.10", "yenilikler": ["<b>x</b>"]})
            self.red("/api/guncelle", {}, "yalnız kurulu")
            yaz(sha256="0" * 64)
            self.assertTrue(baslat())
            bekle(lambda: guncelle.DURUM["hata"])
            self.assertIn("doğrulanamadı", guncelle.DURUM["hata"])
            self.assertEqual((olay, list(inen.iterdir())), ([], []))
            for bozuk in ({"surum": "x"}, {"boyut": -1}, {"sha256": "../"}):
                yaz(**bozuk)
                self.assertRaises(ValueError, guncelle.bilgi_al)
            (yer / "surum.json").unlink()
            guncelle.denetle()  # internet yok: hata çıkmaz
            yaz(surum="9.9")
            guncelle.denetle()
            self.assertIsNone(guncelle.DURUM["yeni"])
            self.assertFalse(baslat())
            yaz()
            guncelle.denetle()
            self.assertTrue(baslat())
            bekle(lambda: "kapat" in olay)
            self.assertEqual((olay[0], olay[1][1], olay[2]), ("yedek", "--guncelle", "kapat"))
            self.assertEqual(Path(olay[1][0]).read_bytes(), ic)
        guncelle.DURUM.update(asama="", yeni=None, hata="")

    def test_excel(self):
        f = self.firma(ad="=1+1 Firma", kimlik_no="0123456789")
        s = self.soz(f)
        self.bakim(s)
        self.tamam("/api/odeme", {"sozlesme_id": s, "tarih": "2027-07-01", "tutar": 2500050})
        kod, g = self.iste(f"/api/excel?yil=2027&is=jenerator&firma={f}")
        self.assertEqual(kod, 200)
        k = load_workbook(io.BytesIO(g))
        self.assertEqual(k.sheetnames, ["Sözleşmeler", "Aylık Bakımlar", "Ödemeler", "Firmalar"])
        self.assertEqual(k["Firmalar"]["D2"].value, "0123456789")
        self.assertEqual((k["Firmalar"]["B2"].value, k["Firmalar"]["B2"].data_type), ("=1+1 Firma", "s"))
        self.assertEqual((k["Sözleşmeler"]["H2"].value, k["Sözleşmeler"]["I2"].value, k["Sözleşmeler"]["J2"].value), (50000, 25000.5, 24999.5))
        self.assertEqual(k["Aylık Bakımlar"].max_row, 13)
        self.assertEqual(self.iste("/api/excel?yil=2099")[0], 200)

    def test_yedek_ve_guvenlik(self):
        kod, g = self.iste("/api/yedek")
        self.assertIn("bakim.db", zipfile.ZipFile(io.BytesIO(g)).namelist())
        self.assertEqual(self.iste("/api/sil", {"tur": "firma", "idler": [1]}, {"Origin": "https://kotu.example"})[0], 403)
        self.assertEqual(self.iste("/api/durum", None, {"Host": "kotu.example"})[0], 403)
        self.assertEqual(self.iste("/../sunucu.py")[0], 404)


if __name__ == "__main__":
    unittest.main()
