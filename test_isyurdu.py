"""İşyurdu bölümlerinin testleri. Bütün ad ve numaralar uydurmadır."""
import io
import sqlite3
import unittest
from datetime import datetime

import test_sunucu as t  # geçici Veri klasörünü kurar
import guncelle
import isyurdu
import sunucu
from openpyxl import Workbook, load_workbook


def kitap(**sayfalar):
    k = Workbook()
    k.remove(k.active)
    for ad, satirlar in sayfalar.items():
        w = k.create_sheet(ad.replace("_", " "))
        for r in satirlar:
            w.append(r)
    c = io.BytesIO()
    k.save(c)
    return c.getvalue()


class Isyurdu(unittest.TestCase):
    setUpClass = classmethod(t.Testler.setUpClass.__func__)
    tearDownClass = classmethod(t.Testler.tearDownClass.__func__)
    iste, tamam, red, bul = t.Testler.iste, t.Testler.tamam, t.Testler.red, t.Testler.bul

    def liste(self, tablo):
        return self.tamam("/api/durum")[tablo]

    def test_formlar(self):
        a = self.tamam("/api/atolye", {"ad": "Deneme Atölyesi", "sef": "Ali"})["id"]
        self.red("/api/atolye", {"ad": "DENEME ATÖLYESİ"}, "zaten kayıtlı")
        u = {"atolye_id": a, "ad": "Masa", "kdv": 20, "haric": 1000, "dahil": 1200}
        self.tamam("/api/urun", u)
        self.red("/api/urun", {**u, "ad": "masa"}, "zaten var")
        self.red("/api/urun", {**u, "ad": "X", "dahil": 900}, "düşük olamaz")
        self.red("/api/urun", {**u, "ad": "X", "kdv": "20"}, "KDV oranı")
        self.tamam("/api/sil", {"tur": "atolye", "idler": [a]})
        self.assertFalse([x for x in self.liste("urun") if x["atolye_id"] == a])
        self.red("/api/rehber", {"grup": "x", "ad": "A"}, "Grup")
        self.red("/api/rehber", {"grup": "firma", "ad": "A", "vkn": "123"}, "tam 10 rakam")
        m = {"ad": "Yelek", "yil": 2030, "talep": 5, "kalemler": [{"ad": "Kumaş", "tutar": 3}]}
        i = self.tamam("/api/maliyet", m)["id"]
        self.assertEqual(self.bul("maliyet", i)["kalemler"], [{"ad": "Kumaş", "tutar": 3, "not": ""}])
        self.red("/api/maliyet", {**m, "ad": "YELEK"}, "zaten kayıtlı")
        self.red("/api/maliyet", {**m, "yil": 2031, "kalemler": []}, "En az bir gider")
        self.red("/api/maliyet", {**m, "yil": 2031, "kalemler": "x"}, "okunamadı")
        h = {"ad": "Alım", "ikn": "2030/1", "tarih": "2030-01-05", "kalemler": [{"ad": "İp", "miktar": 2.5, "fiyat": 100}], "teslimler": [{"ad": "Tamamı", "tarih": "2030-03-01"}]}
        i = self.tamam("/api/ihale", h)["id"]
        self.assertEqual(self.bul("ihale", i)["teslimler"], [{"ad": "Tamamı", "tarih": "2030-03-01", "alindi": False}])
        self.tamam("/api/ihale", {**h, "id": i, "teslimler": [{**h["teslimler"][0], "alindi": True}]})
        self.assertTrue(self.bul("ihale", i)["teslimler"][0]["alindi"])
        self.red("/api/ihale", h, "zaten kayıtlı")
        self.red("/api/ihale", {**h, "ikn": "", "kalemler": [{"ad": "İp", "miktar": 0, "fiyat": 1}]}, "sıfırdan büyük")
        for tur in ("rehber", "atolye", "maliyet", "ihale"):
            self.assertEqual(self.iste("/api/liste?tur=" + tur)[0], 200, tur)
        self.red("/api/liste?tur=firma", None, "tanınmadı")
        self.assertNotIn("karar", self.tamam("/api/durum"))
        k = load_workbook(io.BytesIO(self.iste("/api/liste?tur=ihale")[1]))["Kalemler"]
        self.assertEqual([[h.value for h in r][3:] for r in k.iter_rows(min_row=2) if r[0].value == "2030/1"], [["İp", 2.5, 1, 2.5]])

    def test_dogrudan_temin(self):
        p = [self.tamam("/api/gorevli", {"ad": f"Deneme Kişi {n}", "unvan": "Memur"})["id"] for n in "AB"]
        self.red("/api/gorevli", {"ad": "deneme kişi a"}, "zaten kayıtlı")
        self.red("/api/gorevli", {"ad": "DENEME KİŞİ A", "unvan": "memur."}, "bu unvanla zaten kayıtlı")
        iki = self.tamam("/api/gorevli", {"ad": "Deneme Kişi A", "unvan": "Kurum Müdürü"})["id"]
        self.red("/api/gorevli", {"id": iki, "ad": "Deneme Kişi A", "unvan": "Memur"}, "zaten kayıtlı")
        sira = lambda: {k["satinalma"]: k["id"] for k in self.liste("gorevli") if k["satinalma"]}
        self.tamam("/api/satinalma", {"uyeler": [p[1], p[0], 0]})
        self.assertEqual(sira(), {1: p[1], 2: p[0]})
        self.red("/api/satinalma", {"uyeler": [p[0], iki, 0]}, "iki yere")
        self.red("/api/satinalma", {"uyeler": [99999]}, "personel bulunamadı")
        self.tamam("/api/gorevli", {"id": p[1], "ad": "Deneme Kişi B", "unvan": "Memur"})
        self.assertEqual(sira(), {1: p[1], 2: p[0]})  # reddedilen kayıt ve düzenleme seçimi bozmaz
        self.tamam("/api/satinalma", {"uyeler": [0, 0, p[0]]})
        self.assertEqual(sira(), {3: p[0]})
        self.tamam("/api/sil", {"tur": "gorevli", "idler": [iki]})
        t = {"no": "T-1", "yer": "Deneme Atölyesi", "t1": "2030-01-05", "firmalar": ["X", "Y", "Z"], "gorevliler": {"talep": p[0]},
             "kalemler": [{"ad": "Kömür", "miktar": 2.5, "birim": "KG", "fiyat": [100, 200, 300], "piyasa": [None, 150, None]}]}
        i = self.tamam("/api/temin", t)["id"]
        k = self.bul("temin", i)
        self.assertEqual((k["kalemler"], k["firmalar"], k["gorevliler"]["talep"], k["gorevliler"]["mudur"], k["son"]), (t["kalemler"], t["firmalar"], p[0], 0, ""))
        self.assertEqual([k[a] for a in ("ty", "tp", "t2", "t3")], [""] * 4)
        gunler = {"ty": "2030-01-06", "tp": "2030-01-07", "t2": "2030-01-08", "t3": "2030-01-09"}
        self.tamam("/api/temin", {**t, "id": i, **gunler})
        self.assertEqual({a: self.bul("temin", i)[a] for a in gunler}, gunler)
        self.red("/api/temin", {**t, "tp": "2030-13-01"}, "Tutanak tarihi")
        self.red("/api/temin", {**t, "kalemler": []}, "En az bir malzeme")
        self.red("/api/temin", {**t, "yer": ""}, "Ne için")
        self.red("/api/temin", {**t, "t1": ""}, "Lüzum tarihi")
        self.red("/api/temin", {**t, "gorevliler": {"talep": 99999}}, "personel bulunamadı")
        self.red("/api/temin", {**t, "kalemler": [{"ad": "K", "miktar": 1, "fiyat": [1.5]}]}, "geçerli bir tutar değil")
        for yazilan, saklanan in (("007", "7"), ("2030-8", "8"), ("2029-8", "2029-8"), ("T-1", "T-1"), ("", "")):
            self.tamam("/api/temin", {**t, "id": i, "no": yazilan})
            self.assertEqual(self.bul("temin", i)["no"], saklanan)
        yeni = {"ad": "Yeni Şef", "unvan": "İ.K.M."}
        once = len(self.liste("gorevli"))
        self.red("/api/temin", {**t, "gorevliler": {"talep": yeni, "mudur": 99999}}, "personel bulunamadı")
        self.assertEqual(len(self.liste("gorevli")), once)
        self.tamam("/api/temin", {**t, "id": i, "gorevliler": {"talep": yeni, "asil1": {**yeni, "ad": "YENİ ŞEF"}, "mudur": p[0]}})
        g = self.bul("temin", i)["gorevliler"]
        self.assertEqual((g["talep"], len(self.liste("gorevli")), self.bul("gorevli", g["talep"])["unvan"]), (g["asil1"], once + 1, "İ.K.M."))
        self.red("/api/sil", {"tur": "gorevli", "idler": [p[0]]}, "silinemez")
        self.tamam("/api/sil", {"tur": "gorevli", "idler": [p[1]]})
        self.tamam("/api/sil", {"tur": "temin", "idler": [i]})
        self.tamam("/api/sil", {"tur": "gorevli", "idler": [p[0]]})

    def test_fiyat_karari(self):
        a = self.tamam("/api/atolye", {"ad": "Karar Denemesi Atölyesi"})["id"]
        kisi = lambda rol, ad, **k: {"rol": rol, "ad": ad, "unvan": "Memur", **k}
        v = {"atolye_id": a, "karar_tarihi": "2030-01-27", "karar_no": "2030/015", "gecerlilik": "2030-02-01", "gundem": "konu", "metin": "karar", "kdv": 10, "dahil_goster": True,
             "kalemler": [{"ad": "ÇAY", "haric": 909, "dahil": 1000}], "imzacilar": [kisi("sef", "Şef Kişi"), kisi("mudur", "Müdür Kişi"), kisi("mudur2", "İkinci Kişi", izinli=True)]}
        i = self.tamam("/api/fiyatkarar", v)["id"]
        k = self.bul("fiyatkarar", i)
        self.assertEqual((k["atolye"], k["karar_no"], k["kalemler"]), ("Karar Denemesi Atölyesi", "15", v["kalemler"]))
        self.assertEqual([(x["rol"], x["izinli"]) for x in k["imzacilar"]], [("mudur", False), ("mudur2", True), ("sef", False)])
        for yazilan, saklanan in (("7", "7"), ("2029/7", "2029/7"), ("", "")):
            self.tamam("/api/fiyatkarar", {**v, "id": i, "karar_no": yazilan})
            self.assertEqual(self.bul("fiyatkarar", i)["karar_no"], saklanan)
        for degisen, hata in (({"karar_tarihi": ""}, "Karar tarihi"), ({"gecerlilik": "2030-02-31"}, "Geçerlilik tarihi"), ({"metin": " "}, "Karar metni"), ({"kdv": "10"}, "KDV oranı"), ({"kalemler": []}, "En az bir ürün"),
                              ({"kalemler": [{"ad": "ÇAY", "haric": 0, "dahil": 5}]}, "girilmelidir"), ({"kalemler": [{"ad": "ÇAY", "haric": 9, "dahil": 5}]}, "düşük olamaz"), ({"imzacilar": [kisi("sef", "A")]}, "müdürü seçin"),
                              ({"imzacilar": [kisi("mudur", "Ali"), kisi("sef", "ALİ")]}, "iki yerde"), ({"imzacilar": [kisi("x", "Ali")]}, "okunamadı"), ({"atolye_id": 99999}, "Kayıt bulunamadı")):
            self.red("/api/fiyatkarar", {**v, **degisen}, hata)
        self.tamam("/api/fiyatkarar", {**v, "id": i, "dahil_goster": False, "kalemler": [{"ad": "REÇEL", "haric": 19544, "dahil": 0}]})
        self.tamam("/api/kurul", {"uyeler": [kisi("mudur", "Bir"), kisi("ambar", "İki")]})
        self.red("/api/kurul", {"uyeler": [kisi("mudur", "Bir"), kisi("ambar", "BİR")]}, "iki yerde")
        self.assertEqual([(x["rol"], x["ad"]) for x in self.liste("kurul")], [("mudur", "Bir"), ("ambar", "İki")])
        self.tamam("/api/kurul", {"uyeler": []})
        self.tamam("/api/sil", {"tur": "atolye", "idler": [a]})  # atölye silinse de karar durur ve düzenlenir
        k = self.bul("fiyatkarar", i)
        self.assertEqual((k["atolye_id"], k["atolye"]), (None, "Karar Denemesi Atölyesi"))
        self.tamam("/api/fiyatkarar", {**k, "karar_no": "8"})
        self.tamam("/api/sil", {"tur": "fiyatkarar", "idler": [i]})

    def test_dogrudan_temin_eski_sayfa(self):
        dosya = lambda **m: {"id": "k1", "items": [{"ad": "KÖMÜR", "mik": 4000, "br": "KG", "f": [56.25, 57.5, 57], "g": [None, 55.1, None]}], "firms": ["A", "B", "C"], "s": {"talep": "p0", "mudur": "p1", "alim0": ""},
                             "m": {"yer": "TABLDOT", "no": "", "tertip": "03", "t1": "2030-02-09", "son": "", "t2": "2030-02-10", "t3": "", **m}}
        yedek = {"per": [{"id": "p0", "ad": "Eski Kişi", "unvan": "Memur"}, {"id": "p1", "ad": "Eski Müdür", "unvan": "Müdür"}, {"id": "p2", "ad": "", "unvan": ""}], "kayit": [dosya(), dosya(no="BOZUK", t1="")]}
        gonder = lambda v: self.tamam("/api/teminaktar", v)
        s = gonder(yedek)
        self.assertEqual((s["temin"], s["gorevli"], s["atlanan"], len(s["uyarilar"])), (1, 2, 0, 1))
        k = next(x for x in self.liste("temin") if x["yer"] == "TABLDOT")
        self.assertEqual((k["kalemler"][0]["fiyat"], k["kalemler"][0]["piyasa"]), ([5625, 5750, 5700], [None, 5510, None]))
        self.assertEqual(self.bul("gorevli", k["gorevliler"]["mudur"])["ad"], "Eski Müdür")
        self.assertEqual((k["ty"], k["tp"]), (k["t1"], k["t2"]))
        s = gonder(yedek)
        self.assertEqual((s["temin"], s["gorevli"], s["atlanan"]), (0, 0, 1))
        self.red("/api/teminaktar", {"x": 1}, "tanınmadı")
        self.red("/api/teminaktar", [1], "tanınmadı")

    def test_temin_tarihleri_ekle(self):
        b = sqlite3.connect(":memory:")
        b.execute("CREATE TABLE temin (id INTEGER, t1 TEXT, t2 TEXT)")
        b.execute("INSERT INTO temin VALUES (1, '2030-01-05', '2030-01-08')")
        isyurdu.temin_tarihleri_ekle(b)
        self.assertEqual(b.execute("SELECT ty, tp FROM temin").fetchone(), ("2030-01-05", "2030-01-08"))

    def test_notlar(self):
        self.red("/api/notlar", {"baslik": " "}, "Not boş")
        self.red("/api/notlar", {"metin": "x", "tarih": "2030-02-01"}, "Başlık")
        n = self.tamam("/api/notlar", {"metin": "başlıksız not"})["id"]
        self.assertEqual(self.bul("notlar", n)["tarih"], "")
        self.tamam("/api/sil", {"tur": "notlar", "idler": [n]})
        self.red("/api/notlar", {"baslik": "A", "tarih": "2030-02-31"}, "geçerli bir tarih değil")
        self.red("/api/notlar", {"baslik": "A", "tarih": "2030-02-01", "saat": "25:00"}, "Saat")
        i = self.tamam("/api/notlar", {"baslik": "Teslim", "tarih": "2030-02-01", "saat": "09:30", "metin": "bir\niki"})["id"]
        self.tamam("/api/notlar", {**self.bul("notlar", i), "yapildi": True})
        self.tamam("/api/notlar", {"id": i, "baslik": "Teslim 2", "tarih": "2030-02-02"})  # form yapıldı bilgisini göndermez, kalır
        k = self.bul("notlar", i)
        self.assertEqual((k["baslik"], k["tarih"], k["saat"], k["yapildi"]), ("Teslim 2", "2030-02-02", "", 1))
        self.tamam("/api/notlar", {"id": i, "baslik": "Not", "saat": "10:00"})  # tarih silinince normal nota döner
        k = self.bul("notlar", i)
        self.assertEqual((k["tarih"], k["saat"], k["yapildi"]), ("", "", 0))
        self.assertEqual(self.tamam("/api/sil", {"tur": "notlar", "idler": [i]})["silinen"], 1)

    def test_ihale_ciktisi(self):
        js = self.iste("/isyurdu.js")[1].decode()
        for m in ("Seçilenlerin Çıktısını Al", "ihalecikti(idler", "function ihalePano", "Tahsil Edilmedi."):
            self.assertIn(m, js)

    def test_ihale_tamamlanma(self):
        t = lambda *a: [{"ad": f"T{n}", "tarih": "2030-03-01", "alindi": x} for n, x in enumerate(a)]
        h = {"ad": "Tamam denemesi", "tarih": "2030-01-05", "teslimler": t(True, False)}
        i = self.tamam("/api/ihale", h)["id"]
        durum = lambda: self.bul("ihale", i)["tamamlandi"]
        kaydet = lambda **k: self.tamam("/api/ihale", {**self.bul("ihale", i), **k})
        self.assertEqual(durum(), 0)
        kaydet(teslimler=t(True, True)); self.assertEqual(durum(), 1)      # son teslim alındı
        kaydet(teslimler=t(True, False)); self.assertEqual(durum(), 0)     # teslim geri alındı
        kaydet(tamamlandi=True); self.assertEqual(durum(), 1)              # elle taşındı
        self.tamam("/api/ihale", {**h, "id": i}); self.assertEqual(durum(), 1)  # form durumu göndermez, kalır
        self.tamam("/api/sil", {"tur": "ihale", "idler": [i]})
        eski = sqlite3.connect(":memory:")
        eski.row_factory = sqlite3.Row
        eski.execute("CREATE TABLE ihale (id INTEGER PRIMARY KEY, teslimler TEXT)")
        eski.executemany("INSERT INTO ihale (teslimler) VALUES (?)", [("[]",), ('[{"alindi": true}]',), ('[{"alindi": true}, {"alindi": false}]',)])
        isyurdu.tamamlandi_alani_ekle(eski)
        self.assertEqual([r["tamamlandi"] for r in eski.execute("SELECT * FROM ihale ORDER BY id")], [0, 1, 0])
        eski.close()

    def test_surum_notlari(self):
        self.assertEqual(guncelle.NOTLAR[0][0], guncelle.SURUM)
        self.assertEqual(self.liste("surumler")[0][0], guncelle.SURUM)
        self.assertTrue(guncelle.YENILIKLER and all(len(m) <= 200 for m in guncelle.YENILIKLER))

    def test_excelden_aktar(self):
        g = datetime(2029, 1, 6)
        dosya = kitap(
            FİRMALAR=[["FİRMA ADI", "DOĞUM TARİHİ", "T.C. KİMLİK NO", "VERGİ NO", "TELEFON NUMARASI", "TELEFON NUMARASI 2", "FİRMA YETKİLİ", "MAİL ADRESİ", "DAHİLİ TELEFON"],
                      ["ÖRNEK AŞ", datetime(1980, 1, 2), "1000000001", None, 5000000001, "Ayşe Örnek", None, 5000000002, "12 - 13"], ["KISA NO", None, None, "123456789", None, None, None, "a@b.c", None]],
            PERSONEL=[["AD SOYAD", "TELEFON"], ["DENEME KİŞİ", 5000000003]],
            ÖRNEK_KURUM=[["BİRİM", "AD SOYAD", "TELEFON NUMARASI"], ["BÜTÇE", "X BEY", "0 312 000 00 00"]],
            Liste=[["KURUM FİYAT LİSTESİ"], [], ["KAPALI ÖRNEK ATÖLYESİ (KDV %10)", None, None, None, None, "KAPALI FIRIN ATÖLYESİ KDV %1)"], [None, "KDV HARİÇ", "KDV", "KDV DAHİL"],
                   ["AYRAN", 9.09, None, 10, None, "SİMİT", 11.88, 0.1188, 11.9988], ["TABAK", None, None, 11]],
            Atölye=[["ATÖLYE", None, "ATÖLYE ŞEFİ", "1. YEDEK GÖREVLİ", "2. YEDEK GÖREVLİ"], ["Fırın Atölyesi", ":", "Usta (İKM)", "B", "C"]],
            YELEK=[[], [None, "2029 YILI YELEK MALİYETİ ( KDV HÂRİÇ )"], [None, "KUMAŞ", None, None, 10.5, "TL", "(3*3,5)"], [None, "İŞÇİLİK", None, None, 4, "TL"],
                   [None, "TOPLAM YELEK MALİYETİ", None, None, 15, "TL"], [None, "TALEP EDİLEN", None, None, 20], [None, "2028 YILI FİYATI", None, None, 12], [None, "ARADAKİ FARK", None, None, 8], [],
                   ["Bir KİŞİ", None, None, "İki KİŞİ"], ["Müdür", None, None, "İ.K.M."], [None, None, None, "(Atölye Sorumlusu)"], [], ["Üç KİŞİ"], ["Memur"]],
            İHALE=[[None, None, None, None, None, "YAN MALZEME ALIMI- 2028/78"], ["KUMAŞ ALIMI - 2028/77", None, None, None, None, "1. KISIM (İP)"], ["İhale Tarihi", g, None, None, None, "İhale Tarihi", g],
                   ["Yaklaşık Maliyet:", 5000, None, None, None, "Yaklaşık Maliyet:", 100], ["BİR LTD", None, None, None, None, "İKİ LTD"], ["Vergi Kimlik No:", "1000000001", None, None, None, "Vergi Kimlik No / T.C.K.N.", "1000000002 / 10000000001"],
                   ["Cinsi", "Miktar", "Birim Fiyat", "Toplam"] + [None] + ["Cinsi", "Miktar", "Birim Fiyat", "Toplam"], ["Kumaş", 100, 1.5, 150, None, "İP", 10, 0.11, 1.1],
                   ["Tel: 0500 000 0001", "Sözleşme Tarihi", None, g, None, "TOPLAM", None, None, 9], ["Mal Teslim:", "50 metre", None, g, None, "Tel: 0500 000 0002", "Sözleşme Tarihi", None, g],
                   [None, "50 metre daha", None, g, None, "Mal Teslim:", "Tamamı", None, g], ["Sözleşme Harcı ve Karar Pulu Tahsil Edildi."]],
            Kararlar=[["KURUM"], ["2029 YILI YÖNETİM KURULU KARARLARI"], ["NO", "AÇIKLAMA"], [101, "Örnek karar"], [102, None]],
            Bilinmeyen=[["başka", "tablo"]], Boş=[])
        v = self.tamam("/api/aktar", dosya)
        self.assertEqual(v["eklenen"], {"rehber": 4, "atolye": 2, "urun": 3, "maliyet": 1, "ihale": 2})
        self.assertEqual((v["atlanan"], v["taninmayan"]), ({}, ["Bilinmeyen"]))
        uyari = "\n".join(v["uyarilar"])
        for parca in ("isim vardı", "e-posta yoktu", "T.C. kimlik no sütunundaki", "123456789", "toplam 15.00", "toplam 9.00"):
            self.assertIn(parca, uyari)
        self.assertEqual(len(v["uyarilar"]), 6)
        d = self.tamam("/api/durum")
        f = next(k for k in d["rehber"] if k["ad"] == "ÖRNEK AŞ")
        self.assertEqual((f["vkn"], f["tckn"], f["telefon"], f["yetkili"], f["dogum_tarihi"], f["notlar"], f["dahili"]),
                         ("1000000001", "", "0500 000 00 01", "Ayşe Örnek", "1980-01-02", "Diğer telefon: 0500 000 00 02", "12 - 13"))
        self.assertEqual([(k["grup"], k["kurum"], k["telefon"]) for k in d["rehber"] if k["ad"] in ("DENEME KİŞİ", "X BEY")], [("personel", "", "0500 000 00 03"), ("kurum", "ÖRNEK KURUM", "0312 000 00 00")])
        firin = next(a for a in d["atolye"] if "Fırın" in a["ad"])
        self.assertEqual((firin["ad"], firin["sef"], len([a for a in d["atolye"] if "Fırın" in a["ad"]])), ("Kapalı Fırın Atölyesi", "Usta (İKM)", 1))
        self.assertEqual([(u["ad"], u["kdv"], u["haric"], u["dahil"]) for u in d["urun"]], [("AYRAN", 10, 909, 1000), ("TABAK", 10, 1000, 1100), ("SİMİT", 1, 1188, 1200)])
        m = next(k for k in d["maliyet"] if k["yil"] == 2029)
        self.assertEqual((m["kalemler"][0], m["talep"], m["onceki"]), ({"ad": "KUMAŞ", "tutar": 1050, "not": "(3*3,5)"}, 2000, 1200))
        self.assertEqual(m["imzalar"], [{"ad": "Bir KİŞİ", "gorev": "Müdür"}, {"ad": "İki KİŞİ", "gorev": "İ.K.M. (Atölye Sorumlusu)"}, {"ad": "Üç KİŞİ", "gorev": "Memur"}])
        a, b = (next(k for k in d["ihale"] if k["ikn"] == n) for n in ("2028/77", "2028/78"))
        self.assertEqual((a["ad"], a["firma"], a["telefon"], a["pul_harc"], len(a["teslimler"]), a["sozlesme_tarihi"]), ("KUMAŞ ALIMI", "BİR LTD", "0500 000 00 01", 1, 2, "2029-01-06"))
        self.assertEqual((b["kisim"], b["vkn"], b["tckn"], b["pul_harc"], b["kalemler"]), ("1. KISIM (İP)", "1000000002", "10000000001", 0, [{"ad": "İP", "miktar": 10, "fiyat": 11}]))
        v = self.tamam("/api/aktar", dosya)  # ikinci aktarma hiçbir şeyi çoğaltmaz
        self.assertEqual((v["eklenen"], v["atlanan"]), ({}, {"rehber": 4, "atolye": 1, "urun": 3, "maliyet": 1, "ihale": 2}))
        self.assertGreaterEqual(len(list(sunucu.YEDEKLER.glob("aktarma-oncesi-*.db"))), 2)
        turler = ("rehber", "atolye", "maliyet", "ihale")
        self.tamam("/api/ihale", {**a, "tamamlandi": True})  # elle tamamlanan ihale Excel'le taşınınca da tamamlanmış kalır
        self.tamam("/api/rehber", {"grup": "kurum", "ad": "Notlu", "kurum": "K", "notlar": "bir\niki"})
        cikti = [self.iste("/api/liste?tur=" + x)[1] for x in turler]
        sade = lambda d: {x: sorted((str({a: b for a, b in k.items() if a not in ("id", "atolye_id")}) for k in d[x])) for x in (*turler, "urun")}
        once = self.tamam("/api/durum")
        for x in turler:  # programın kendi çıktısı boş programa kayıpsız geri alınır
            self.tamam("/api/sil", {"tur": x, "idler": [k["id"] for k in once[x]]})
        for c in cikti:
            v = self.tamam("/api/aktar", c)
            self.assertEqual((v["atlanan"], v["uyarilar"], v["taninmayan"]), ({}, [], []))
        self.assertEqual(sade(self.tamam("/api/durum")), sade(once))
        for c in cikti:
            self.assertEqual(self.tamam("/api/aktar", c)["eklenen"], {})
        self.red("/api/aktar", b"%PDF", "okunamadı")
        self.red("/api/aktar", b"PK\x03\x04bozuk", "okunamadı")


if __name__ == "__main__":
    unittest.main()
