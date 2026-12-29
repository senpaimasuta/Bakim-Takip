"""Fiyat listesi tablosu, Excel'den doğrudan temin ve sorumlu kişilerin testleri. Bütün ad ve numaralar uydurmadır."""
import io
import unittest
from contextlib import closing
from datetime import date, datetime, timedelta
from unittest import mock

import test_sunucu as t  # geçici Veri klasörünü kurar
import isyurdu
import sunucu
import tablolar
from openpyxl import load_workbook
from test_isyurdu import kitap

BASLIK = [b for _, b, _ in tablolar.TEMIN_SUTUN]


class Tablolar(unittest.TestCase):
    setUpClass = classmethod(t.Testler.setUpClass.__func__)
    tearDownClass = classmethod(t.Testler.tearDownClass.__func__)
    iste, tamam, red = t.Testler.iste, t.Testler.tamam, t.Testler.red

    def setUp(self):
        with closing(sunucu.baglan()) as b, b:
            for x in ("temin", "gorevli", "urun", "atolye", "kurul", "maliyet", "fiyatkarar"):
                b.execute(f"DELETE FROM {x}")

    def liste(self, tablo):
        return self.tamam("/api/durum")[tablo]

    def tablo(self, secim=""):
        kod, g = self.iste("/api/liste?tur=urun&atolye=" + secim)
        self.assertEqual(kod, 200, g)
        return g, load_workbook(io.BytesIO(g)), load_workbook(io.BytesIO(g), data_only=True)

    def test_fiyat_tablosu(self):
        self.tablo()  # fiyat yokken de açılır
        a = {ad: self.tamam("/api/atolye", {"ad": ad})["id"] for ad in ("Fırın Atölyesi", "Kantin", "Boş Atölye", "Uzun: Ad / İçinde * Yasak ? Karakter [Olan] Atölyesi")}
        urun = lambda ad, u, kdv, h, d: self.tamam("/api/urun", {"atolye_id": a[ad], "ad": u, "kdv": kdv, "haric": h, "dahil": d})
        for n in range(6):
            urun("Fırın Atölyesi", f"Ekmek {n}", 1, 990, 1000)
        urun("Fırın Atölyesi", "=1+1", 1, 6436, 6500)
        urun("Fırın Atölyesi", "Maket", 20, 266600, 320000)  # elle yuvarlanmış
        urun("Kantin", "Çay", 10, 727, 800)
        urun("Kantin", "Gömlek", 10, 45455, 50000)  # hesabı 500,005
        urun(list(a)[3], "Masa", 20, 1000, 1200)
        g, f, d = self.tablo()
        ws, wd = f.active, d.active
        self.assertEqual((ws.title, ws["A1"].value, ws["A3"].value), ("ATÖLYE FİYATLAR", tablolar.FIYAT_BASLIK, "FIRIN ATÖLYESİ (KDV %1)"))
        self.assertEqual([ws.cell(4, c).value for c in range(1, 5)], [None, "KDV HARİÇ", "KDV (%1)", "KDV DAHİL"])
        self.assertEqual((ws["A3"].fill.fgColor.rgb, ws["A3"].font.name, ws["C5"].value, ws["D5"].value), ("00FFFF00", "Times New Roman", "=B5*1/100", "=C5+B5"))
        self.assertEqual((ws["A11"].value, ws["A11"].data_type), ("=1+1", "s"))
        self.assertAlmostEqual(wd["D5"].value, 9.999)  # Excel açmadan da değer görünür
        sol = {r[0]: r[1:4] for r in wd.iter_rows(min_row=3, max_col=4, values_only=True) if r[0]}
        sag = {r[0]: r[1:4] for r in wd.iter_rows(min_row=3, min_col=6, max_col=9, values_only=True) if r[0]}
        hepsi = {**sol, **sag}
        self.assertEqual(hepsi["Maket"], (2666, 534, 3200))
        self.assertEqual(hepsi["Gömlek"], (454.55, 45.45, 500))
        self.assertIn("KANTİN ATÖLYESİ (KDV %10)", hepsi)
        self.assertEqual(len(hepsi), 4 + 11)
        self.assertFalse([1 for r in wd.iter_rows(values_only=True) for h in r if isinstance(h, str) and h.startswith("#")])
        # Tablo programa geri alınınca aynı fiyatlar gelir
        once = sorted((u["ad"], u["kdv"], u["haric"], u["dahil"]) for u in self.liste("urun"))
        with closing(sunucu.baglan()) as b, b:
            b.execute("DELETE FROM atolye")
        self.assertEqual(self.tamam("/api/aktar", g)["uyarilar"], [])
        self.assertEqual(sorted((u["ad"], u["kdv"], u["haric"], u["dahil"]) for u in self.liste("urun")), once)
        # Ayrı ayrı
        l = {x["ad"]: x["id"] for x in self.liste("atolye")}
        _, f, _ = self.tablo("ayri")
        self.assertEqual(len(f.sheetnames), 3)
        _, f, d = self.tablo(str(l["Kantin Atölyesi"]))
        self.assertEqual((f.sheetnames, [h for r in d.active.iter_rows(min_row=3, values_only=True) for h in r]), (["Kantin Atölyesi"], ["KANTİN ATÖLYESİ (KDV %10)", None, None, None, None, "KDV HARİÇ", "KDV (%10)", "KDV DAHİL", "Çay", 7.27, .727, 7.997, "Gömlek", 454.55, 45.45, 500]))
        self.red("/api/liste?tur=urun&atolye=999", None, "Atölye bulunamadı")

    def test_karar_fiyat_listesine_islenir(self):
        a = self.tamam("/api/atolye", {"ad": "Karar Atölyesi"})["id"]
        for ad, kdv, h, d in (("Çay", 10, 727, 800), ("Ekmek", 1, 990, 1000), ("Kalan", 10, 100, 110)):
            self.tamam("/api/urun", {"atolye_id": a, "ad": ad, "kdv": kdv, "haric": h, "dahil": d})
        def karar(gecerlilik, *kalemler, **k):
            return self.tamam("/api/fiyatkarar", {"atolye_id": a, "karar_tarihi": gecerlilik, "gecerlilik": gecerlilik, "gundem": "g", "metin": "m", "kdv": 10, "dahil_goster": True, "imzacilar": [{"rol": "mudur", "ad": "M", "unvan": "U"}],
                                                  "kalemler": [{"ad": ad, "haric": h, "dahil": d} for ad, h, d in kalemler], **k})["id"]
        fiyat = lambda: {u["ad"]: (u["kdv"], u["haric"], u["dahil"]) for u in self.liste("urun")}
        durum = lambda i: next(k["islendi"] for k in self.liste("fiyatkarar") if k["id"] == i)
        gun = lambda n: (sunucu.date.today() + timedelta(n)).isoformat()
        i = karar(gun(-10), ("ÇAY ", 909, 1000), ("Ekmek", 1188, 1200), ("Kahve", 1818, 2000))
        self.assertEqual(fiyat(), {"Çay": (10, 909, 1000), "Ekmek": (1, 1188, 1200), "Kalan": (10, 100, 110), "Kahve": (10, 1818, 2000)})
        self.assertEqual(durum(i), 1)
        karar(gun(-20), ("Çay", 1, 2), ("Eski", 100, 110))  # sonradan girilen eski karar yeni fiyatı bozmaz
        self.assertEqual((fiyat()["Çay"], fiyat()["Eski"]), ((10, 909, 1000), (10, 100, 110)))
        # Listede elle yapılan düzeltme, kararın yazısı ya da başka ürünü değişince durur
        cay = next(u for u in self.liste("urun") if u["ad"] == "Çay")
        self.tamam("/api/urun", {**cay, "haric": 1000, "dahil": 1100})
        kalem = [("ÇAY ", 909, 1000), ("Ekmek", 1188, 1200), ("Kahve", 1818, 2000)]
        karar(gun(-10), *kalem, id=i, metin="yeni")
        self.assertEqual((fiyat()["Çay"], durum(i)), ((10, 1000, 1100), 1))
        karar(gun(-10), *kalem[:2], ("Kahve", 2727, 3000), id=i)
        self.assertEqual((fiyat()["Çay"], fiyat()["Kahve"]), ((10, 1000, 1100), (10, 2727, 3000)))
        # İleri tarihli karar günü gelince, işlenmesin denen hiç işlenmez; KDV dâhili boş olan hesaplanır
        i = karar(gun(3), ("Çay", 1500, 0), dahil_goster=False)
        j = karar(gun(-1), ("Kalan", 900, 990), listeye=False)
        self.assertEqual((fiyat()["Çay"], fiyat()["Kalan"], durum(i), durum(j)), ((10, 1000, 1100), (10, 100, 110), 0, 2))
        class Sonra(sunucu.date):
            @classmethod
            def today(cls):
                return date.fromisoformat(gun_3)
        gun_3 = gun(3)
        with mock.patch.object(sunucu, "date", Sonra):
            self.assertEqual((fiyat()["Çay"], durum(i)), ((10, 1500, 1650), 1))
            self.assertEqual(self.tablo(str(a))[2].active["B4"].value, "KDV HARİÇ")
        self.assertEqual(fiyat()["Kalan"], (10, 100, 110))
        # 1.26'dan kalan kararlar: alan yok, ilk açılışta en yenisi geçerli olacak biçimde işlenir
        with closing(sunucu.baglan()) as b, b:
            b.execute("ALTER TABLE fiyatkarar DROP COLUMN islendi")
            b.execute("UPDATE urun SET haric = 1, dahil = 1")
        sunucu.hazirla()
        self.assertEqual((fiyat()["Kahve"], fiyat()["Kalan"], fiyat()["Çay"]), ((10, 2727, 3000), (10, 900, 990), (10, 909, 1000)))
        self.assertTrue(list(sunucu.YEDEKLER.glob("guncelleme-oncesi-*.db")))

    def test_sorumlular(self):
        kisi = lambda rol, ad, yer="": {"rol": rol, "ad": ad, "unvan": "U", "yer": yer}
        self.tamam("/api/kurul", {"uyeler": [kisi("mudur", "Bir"), kisi("idare", "Eski")]})
        self.red("/api/sorumlu", {"uyeler": [kisi("mudur2", "BİR")]}, "başka bir görevde")
        self.red("/api/sorumlu", {"uyeler": [kisi("mudur2", "İki", "alim0"), kisi("idare", "Üç", "alim0")]}, "aynı yere")
        self.red("/api/sorumlu", {"uyeler": [kisi("mudur2", "İki"), kisi("idare", "iki")]}, "iki yerde")
        self.red("/api/sorumlu", {"uyeler": [kisi("ambar", "İki")]}, "okunamadı")
        self.red("/api/sorumlu", {"uyeler": [kisi("idare", "İki", "asil1")]}, "okunamadı")
        self.tamam("/api/sorumlu", {"uyeler": [kisi("mudur2", "İki", "alim0"), kisi("idare", "Üç", "asil0")]})
        k = lambda: {x["rol"]: (x["ad"], x["yer"]) for x in self.liste("kurul")}
        self.assertEqual(k(), {"mudur": ("Bir", ""), "mudur2": ("İki", "alim0"), "idare": ("Üç", "asil0")})
        self.tamam("/api/kurul", {"uyeler": [kisi("mudur", "Bir"), kisi("idare", "Dört")]})  # karar imzacıları değişince temindeki yeri durur
        self.assertEqual(k(), {"mudur": ("Bir", ""), "idare": ("Dört", "asil0")})

    def test_eski_kayit_yer_alani(self):
        with closing(sunucu.baglan()) as b, b:
            b.execute("DROP TABLE kurul")
            b.execute("CREATE TABLE kurul (id INTEGER PRIMARY KEY AUTOINCREMENT, rol TEXT NOT NULL UNIQUE, ad TEXT NOT NULL, unvan TEXT NOT NULL DEFAULT '')")
            b.execute("INSERT INTO kurul (rol, ad, unvan) VALUES ('idare', 'Eski Kişi', 'İdare Memuru')")
        sunucu.hazirla()
        sunucu.hazirla()
        self.assertEqual([(x["ad"], x["yer"]) for x in self.liste("kurul")], [("Eski Kişi", "")])

    def test_excelden_temin(self):
        self.tamam("/api/atolye", {"ad": "Fırın Atölyesi", "sef": "Şef Kişi (İKM)", "yedek1": "Yedek Kişi"})
        g = {ad: self.tamam("/api/gorevli", {"ad": ad, "unvan": u})["id"] for ad, u in (("Müdür Kişi", "Kurum Müdürü"), ("Yardımcı", "Kurum Müdürü Yardımcısı"), ("Alım Bir", "Memur"), ("Alım İki", "Memur"), ("İdare Kişi", "İdare Memuru"), ("Yedek Kişi", "İKM"))}
        self.tamam("/api/satinalma", {"uyeler": [g["Alım Bir"], g["Alım İki"], g["İdare Kişi"]]})
        self.tamam("/api/sorumlu", {"uyeler": [{"rol": "mudur2", "ad": "Yeni Müdür", "unvan": "İşyurdu 2.Müdürü", "yer": "alim0"}, {"rol": "idare", "ad": "İdare Kişi", "unvan": "İdare Memuru", "yer": "asil0"}]})
        gun = datetime(2026, 11, 5)
        satir = lambda **k: [k.get(a) for a, _, _ in tablolar.TEMIN_SUTUN]
        dosya = kitap(Doğrudan_Temin=[BASLIK,
            satir(no="1", t1=gun, yer="FIRIN ATÖLYESİ", ad="Un", miktar=10, birim="ÇUVAL", f0="A", p0=500, f1="B", p1="1.250,50", f2="C", p2="600 TL", t3="12.11.2026", tertip="T-1"),
            satir(ad="Maya", miktar="2,5", p0=90, p1="abc"),
            satir(),
            satir(no=datetime(2026, 3, 1), t1="06.11.2026", yer="Başka Yer", ad="Boya", miktar=4),  # Excel 2026-3 yazısını tarihe çevirmiş
            satir(no="4", t1=gun, yer="X", ad="Miktarsız"),
            satir(t1="07/11/2026", yer="Numarasız", ad="Çivi", miktar=1),
            satir(ad="TOPLAM", miktar=99)], Örnek=[BASLIK, satir(no="9", t1=gun, yer="X", ad="Alınmaz", miktar=1)])
        v = self.tamam("/api/aktar", dosya)
        self.assertEqual((v["eklenen"], v["atlanan"], v["taninmayan"]), ({"temin": 3}, {}, []), v)
        self.assertEqual(len(v["uyarilar"]), 2, v["uyarilar"])
        l = {x["yer"]: x for x in self.liste("temin")}
        a = l["Fırın Atölyesi"]
        self.assertEqual((a["no"], a["t1"], a["t3"], a["tertip"], a["firmalar"]), ("1", "2026-11-05", "2026-11-12", "T-1", ["A", "B", "C"]))
        self.assertEqual([(k["ad"], k["miktar"], k["birim"], k["fiyat"], k["piyasa"]) for k in a["kalemler"]], [("Un", 10, "ÇUVAL", [50000, 125050, 60000], [None] * 3), ("Maya", 2.5, "ADET", [9000, 0, 0], [None] * 3)])
        self.assertEqual((l["Başka Yer"]["no"], l["Başka Yer"]["t1"], l["Numarasız"]["no"], l["Numarasız"]["t1"]), ("3", "2026-11-06", "", "2026-11-07"))
        ad = {x["id"]: (x["ad"], x["unvan"]) for x in self.liste("gorevli")}
        kim = {k: ad.get(d, ("",))[0] for k, d in a["gorevliler"].items()}
        self.assertEqual(kim, {"talep": "Şef Kişi", "mudur": "Müdür Kişi", "alim0": "Yeni Müdür", "alim1": "Alım İki", "alim2": "İdare Kişi", "asil0": "İdare Kişi", "asil1": "Şef Kişi", "asil2": "Yedek Kişi", "yedek0": "", "yedek1": "", "yedek2": ""})
        self.assertIn(("Şef Kişi", "İ.K.M."), ad.values())
        self.assertEqual(len(ad), 8)  # yalnız şef ve 2. müdür eklendi, ikinci kez eklenmedi
        v = self.tamam("/api/aktar", dosya)
        self.assertEqual((v["eklenen"], v["atlanan"]), ({}, {"temin": 3}))
        v = self.tamam("/api/aktar", kitap(Liste=[BASLIK, satir(no="1", t1=gun, yer="Fırın Atölyesi", ad="Başka", miktar=1)]))
        self.assertEqual((v["eklenen"], v["atlanan"]), ({}, {"temin": 1}))
        self.assertIn("içeriği farklı", v["uyarilar"][0])

    def test_kendi_listesi(self):
        """Yaklaşık maliyet cetveli gibi serbest liste: firma adı sütun başlığındadır, numara ve tarih yoktur."""
        self.tamam("/api/atolye", {"ad": "Sera Atölyesi"})
        v = self.tamam("/api/aktar", kitap(Sera=[["T.C."], ["HESAP CETVELİ"], [], ["Sıra No", "Malın cinsi ve nev’i", "Mkt", "Birim", "ABC Ltd.", "DEF A.Ş.", "Ortalama birim fiyat", "Toplam", "Renk"],
                                                 [1, "Fide", 5, "ADET", 10, 12.5, 11.25, 56.25, "Yeşil"], [2, "Gübre", 1, "KG", 7, 8, 7.5, 7.5], [None, "GENEL TOPLAM TL", None, None, None, None, None, 63.75], [], [None, "Kişi Bir", 3]]))
        self.assertEqual(v["eklenen"], {"temin": 1}, v)
        x, = self.liste("temin")
        self.assertEqual((x["yer"], x["t1"], x["firmalar"], [(k["ad"], k["fiyat"]) for k in x["kalemler"]]), ("Sera Atölyesi", date.today().isoformat(), ["ABC Ltd.", "DEF A.Ş.", ""], [("Fide", [1000, 1250, 0]), ("Gübre", [700, 800, 0])]))
        self.assertEqual(len(v["uyarilar"]), 2)  # tarih yok, Renk okunmadı
        v = self.tamam("/api/aktar", kitap(Alımlar=[["Tarih", "Ne için", "Ürün", "Miktarı", "Firma", "Birim Fiyat"], [datetime(2026, 5, 6), "Kantin", "Bardak", 100, "Z", 1.5]]))
        x = next(k for k in self.liste("temin") if k["yer"] == "Kantin")
        self.assertEqual((x["t1"], x["firmalar"][0], x["kalemler"][0]["fiyat"]), ("2026-05-06", "Z", [150, 0, 0]))
        self.assertEqual(self.tamam("/api/aktar", kitap(Boş=[["Merhaba"]]))["taninmayan"], ["Boş"])

    def test_ornek_dosya(self):
        kod, g = self.iste("/api/liste?tur=temin")
        self.assertEqual(kod, 200)
        k = load_workbook(io.BytesIO(g))
        self.assertEqual((k.sheetnames, [h.value for h in k.active[1]]), (["Doğrudan Temin", "Örnek"], BASLIK))
        self.assertEqual(self.tamam("/api/aktar", g), {"eklenen": {}, "atlanan": {}, "uyarilar": [], "taninmayan": []})  # doldurulmadan yüklenirse örnek kayıtlar girmez

    def test_sayi_ve_tarih(self):
        for m, n in ((5, 5), ("1.250", 1250), ("1.250,75", 1250.75), ("12,5 TL", 12.5), ("₺ 3", 3), ("7.5", 7.5), ("", None), ("10 kg", None), ("-3", None)):
            self.assertEqual(tablolar.sayi_oku(m), n, m)
        for m, n in (("5.1.2026", "2026-01-05"), ("31.02.2026", ""), ("dün", ""), (datetime(2026, 1, 2, 3), "2026-01-02")):
            self.assertEqual(tablolar.gun_oku(m), n, m)


if __name__ == "__main__":
    unittest.main()
