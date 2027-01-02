"""Yeni sürüm denetimi ve güncelleme.

Program GitHub'daki surum.json dosyasını okur; hiçbir kayıt gönderilmez. Kullanıcı "Güncelle"ye basmadan bir şey inmez.
İnen exe doğrulanır ve --guncelle ile açılır: eski program kapanınca kendini onun yerine koyar ve programı başlatır.
"""
import ctypes
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from pathlib import Path

import kurulum

SURUM = "1.29"
# Programdaki "Güncelleme Notları" sayfası. En yeni sürüm en üstte; yeni sürümde buraya bir satır eklenir.
NOTLAR = [
    ("1.29", "2027-01-02", ["Doğrudan teminde Birim Fiyat Araştırması evrakından Miktarı sütunu kaldırıldı; fiyat 1 birim üzerinden sorulur."]),
    ("1.28", "2026-12-29", ["Fiyat kararları yeniden yalnız belge olarak kaydedilir, atölyenin fiyat listesini değiştirmez (1.27'deki değişiklik geri alındı).",
                            "1.27'nin değiştirdiği fiyatlar güncellemeden önceki haline döner; sonradan elle değiştirilen fiyatlara dokunulmaz."]),
    ("1.26", "2026-12-29", ["İşyurdundan sorumlu 2. Müdür ve İdare Memuru bir kez seçilir; yeni fiyat kararı, doğrudan temin ve maliyette seçili gelir, değiştirilebilir.",
                            "Fiyat listesi atölye atölye ayrı alınabilir; çıktısı panodaki sarı başlıklı tablo düzenindedir.",
                            "Fiyat Listesi'ne Tabloya Dök düğmesi eklendi: aynı tabloyu Excel dosyası olarak verir.",
                            "Doğrudan Temin'e Excel'den Al sekmesi eklendi: örnek dosya doldurulup seçilince dosyalar topluca eklenir."]),
    ("1.25", "2026-12-28", ["Doğrudan Temin'e Alım Dökümü sekmesi eklendi: hangi atölyeye neler alındığı, birim fiyatları ve toplam tutarı görülür, yazdırılır.",
                            "Döküm 1, 2, 3, 6 aylık, yıllık, tek bir ay ya da seçilen iki tarih arası için alınabilir."]),
    ("1.24", "2026-12-25", ["Kullanıcılar eklendi: yönetici hesabı oluşturulunca program kullanıcı adı ve şifreyle açılır.",
                            "Yönetici istediği zaman personel ekler; her bölüm için göremez, görür, düzenler ya da siler diye yetki seçer.",
                            "Yönetici hesabı oluşturulmadıkça program eskisi gibi şifresiz açılır."]),
    ("1.23", "2026-12-25", ["Aktif İhaleler'de seçilen ihaleler, panoya asılan ihale takip çizelgesi biçiminde yazdırılabilir."]),
    ("1.22", "2026-12-25", ["Fiyat Kararları bölümü eklendi: sol menüde bütün atölyeler alt başlık olarak açılır, yönetim kurulu kararı atölyenin örnek metniyle hazır gelir.",
                            "Karar no, karar tarihi ve geçerlilik tarihi elle girilir; ürünler atölyenin fiyat listesinden gelir ve değiştirilebilir.",
                            "Karar imzacıları kayıtlardan kendiliğinden seçilir, istenirse değiştirilir."]),
    ("1.21", "2026-12-25", ["Ana menünün altındaki ad yazısı kaldırıldı."]),
    ("1.20", "2026-12-25", ["Doğrudan teminde yaklaşık maliyet, piyasa tutanağı, onay belgesi ve muayene kabulün tarihi kendi ekranından girilir; dosya açılırken sorulmaz."]),
    ("1.19", "2026-12-25", ["Doğrudan teminde ihale yetkilisi, unvanı Kurum Müdürü olan personel olarak kendiliğinden gelir, değiştirilebilir.",
                            "Personel sekmesine Satın Alma Personeli eklendi: başkan ve üyeler, alım yapacak görevliler olarak sırayla gelir.",
                            "Aynı kişi farklı bir unvanla personele ikinci kez eklenebilir."]),
    ("1.18", "2026-12-25", ["Doğrudan teminde atölye listeden seçilir; talep eden atölye şefi, muayene üyeleri şef ve 1. yedek olarak kendiliğinden gelir, değiştirilebilir.",
                            "Doğrudan temin numarasına yalnız sıra yazılır, evraklarda tarih / yıl-sıra olarak çıkar (2026-1).",
                            "Lüzum müzekkeresinde atölye bütün malzemelerin karşısına yazılır; personel alfabetik sıralanır.",
                            "Birim fiyat araştırmasındaki kurum başlığı ortalandı ve büyütüldü."]),
    ("1.17", "2026-12-25", ["Doğrudan Temin bölümü eklendi: malzeme, görevli ve fiyatlar bir kez girilir, yedi evrak hazır çıkar.",
                            "Daha önce kullanılan doğrudan temin sayfasının yedek dosyası bu bölüme alınabilir."]),
    ("1.16", "2026-12-25", ["Notlar ile ajanda ayrıldı: not eklerken tarih ve saat sorulmaz, not hep Notlar'da kalır.",
                            "Ajandadaki bir kayıt, satırındaki düğmeyle Notlar'a taşınabilir."]),
    ("1.15", "2026-12-25", ["Notlar ve Ajanda bölümü eklendi: tarih verilen işler ajandada ve takvimde, tarihsiz olanlar notlarda durur.",
                            "İhaleler ikiye ayrıldı: Aktif İhaleler ve Alımı Tamamlananlar. Bütün teslimler alınınca ihale kendiliğinden taşınır.",
                            "Güncelleme Notları sayfası eklendi.",
                            "Başka sekmeye geçince arama kutusu temizlenir.",
                            "Formlarda dolu bir satır silinirken de onay sorulur."]),
    ("1.14", "2026-12-24", ["Program ekranı kaplayarak açılır, ana menünün altında ad yazar."]),
    ("1.13", "2026-12-24", ["Excel'den Al düzeltildi: seçilen dosya artık kaybolmuyor."]),
    ("1.12", "2026-12-24", ["Bir bilgisayarda Excel'e Aktar ile çıkarılan dosya, öbür bilgisayarda aynı sayfadaki Excel'den Al sekmesinden yüklenir."]),
    ("1.9", "2026-12-24", ["Program dosyalarının ve kısayolların adı İşyurdu Satın Alma oldu; kayıtlar aynı kalır."]),
    ("1.8", "2026-12-24", ["Sol menüdeki açılır başlıklar tıklayınca kapanır."]),
    ("1.7", "2026-12-24", ["Eklenen sözleşmeler sol menüde Sözleşmeler ve Evraklar'ın altında açılır."]),
    ("1.5", "2026-12-24", ["Program İşyurdu Satın Alma düzenine geçti: açılışta ana menü gelir, bakım ve onarım işleri Sözleşmeler başlığının altındadır.",
                           "Her sayfada önceki sayfaya dönüş düğmesi var."]),
    ("1.4", "2026-12-24", ["Yeni bölümler: Atölyeler ve Fiyatlar, Maliyetler, İhaleler, Telefon Rehberi."]),
    ("1.3", "2026-12-24", ["Karar pulu ve sözleşme harcı sözleşme formunda girilir."]),
    ("1.2", "2026-12-24", ["Yeni sürümler programın içindeki Güncelle düğmesiyle kurulur."]),
]
YENILIKLER = [m for n in NOTLAR for m in n[2]][:10]  # güncelleme penceresinde görünür; bilgi_al en çok 10 satır, 200 harf okur
KAYNAK = os.environ.get("BAKIM_GUNCELLEME") or "https://raw.githubusercontent.com/senpaimasuta/Bakim-Takip/main/"  # değişken yalnız testte
EXE = "Bakim-Takip-Kurulum.exe"  # depodaki ad; eski sürümler de bunu arar, değiştirilmemeli
GECICI = Path(tempfile.gettempdir()) / "bakim-takip-guncelleme"
EN_BUYUK = 100 * 1024 * 1024
ARALIK = 3600  # saniye; iki denetim arası

ACILIS = str(time.time_ns())  # sayfa, programın yeniden başladığını bundan anlar
DURUM = {"asama": "", "yuzde": 0, "hata": "", "yeni": None}  # asama: "", iniyor, kuruluyor
_kilit = threading.Lock()
_son_denetim = 0.0


def sayi(s):
    return tuple(map(int, s.split(".")))


def bilgi_al():
    """Yayındaki sürümün bilgisi. Biçimi bozuksa ValueError."""
    with urllib.request.urlopen(KAYNAK + "surum.json", timeout=8) as y:
        v = json.loads(y.read(20000))
    if not (isinstance(v, dict) and re.fullmatch(r"\d{1,4}(\.\d{1,4}){1,3}", str(v.get("surum"))) and re.fullmatch(r"[0-9a-f]{64}", str(v.get("sha256")))
            and type(v.get("boyut")) is int and 0 < v["boyut"] <= EN_BUYUK):
        raise ValueError("surum.json okunamadı")
    yenilik = v.get("yenilikler") if isinstance(v.get("yenilikler"), list) else []
    return {"surum": v["surum"], "sha256": v["sha256"], "boyut": v["boyut"], "yenilikler": [str(m)[:200] for m in yenilik[:10]]}


def denetle():
    try:
        v = bilgi_al()
        DURUM["yeni"] = v if sayi(v["surum"]) > sayi(SURUM) else None
    except (OSError, ValueError):
        pass  # internet yok ya da GitHub kapalı: program eskisi gibi çalışır


def durum():
    """Beklemeden yanıt verir; zamanı geldiyse arka planda denetim başlatır."""
    global _son_denetim
    with _kilit:
        if time.time() - _son_denetim > ARALIK and not DURUM["asama"]:
            _son_denetim = time.time()
            threading.Thread(target=denetle, daemon=True).start()
    y = DURUM["yeni"]
    return {"surum": SURUM, "acilis": ACILIS, "asama": DURUM["asama"], "yuzde": DURUM["yuzde"], "hata": DURUM["hata"],
            "yeni": y and {"surum": y["surum"], "yenilikler": y["yenilikler"]}}


def indir(v):
    """Yeni exe'yi geçici klasöre indirir, boyutunu ve özetini doğrular."""
    shutil.rmtree(GECICI, ignore_errors=True)
    GECICI.mkdir(parents=True, exist_ok=True)
    hedef, ozet, inen = GECICI / "Bakim-Takip-Yeni.exe", hashlib.sha256(), 0
    with urllib.request.urlopen(KAYNAK + EXE, timeout=20) as y, open(hedef, "wb") as f:
        while parca := y.read(262144):
            inen += len(parca)
            if inen > v["boyut"]:
                break
            f.write(parca)
            ozet.update(parca)
            DURUM["yuzde"] = inen * 100 // v["boyut"]
    if inen != v["boyut"] or ozet.hexdigest() != v["sha256"]:
        hedef.unlink(missing_ok=True)
        raise ValueError("doğrulanamadı")
    return hedef


def ortam():
    return {**os.environ, "PYINSTALLER_RESET_ENVIRONMENT": "1"}


def baslat(yedek_al, kapat):
    """Güncellemeyi arka planda yürütür. False: yeni sürüm yok."""
    with _kilit:
        if DURUM["asama"]:
            return True  # öbür pencereden başlatılmış, bu pencere de ilerlemeyi izler
        if not DURUM["yeni"]:
            return False
        DURUM.update(asama="iniyor", yuzde=0, hata="")

    def is_():
        try:
            v = bilgi_al()  # düğme eskiden göründüyse en son sürüm insin
            exe = indir(v)
            yedek_al()
            DURUM["asama"] = "kuruluyor"
            subprocess.Popen([str(exe), "--guncelle", sys.executable], cwd=GECICI, env=ortam())
            time.sleep(2)  # sayfa "kuruluyor" bilgisini alsın
            kapat()
        except ValueError:
            DURUM.update(asama="", hata="İnen dosya doğrulanamadı, bir şey değişmedi. Birkaç dakika sonra tekrar deneyin.")
        except Exception:
            DURUM.update(asama="", hata="Güncelleme yapılamadı, bir şey değişmedi. İnternet bağlantısını kontrol edip tekrar deneyin.")
    threading.Thread(target=is_, daemon=True).start()
    return True


def yerine_koy(hedef, bekle=60):
    """İnen yeni exe'de çalışır: eski program kapanınca onun yerine geçer ve programı başlatır."""
    hedef = Path(hedef)
    if not hedef.is_file() or hedef.suffix.lower() != ".exe":
        return
    gecici, son = hedef.with_name("Bakim-Takip.yeni"), time.time() + bekle
    try:
        shutil.copyfile(sys.executable, gecici)
        while True:
            try:
                os.replace(gecici, hedef)  # program açıkken izin verilmez, eski sürüm bozulmaz
                break
            except PermissionError:
                if time.time() > son:
                    raise
                time.sleep(0.5)
    except OSError:
        gecici.unlink(missing_ok=True)
        ctypes.windll.user32.MessageBoxW(0, "Güncelleme tamamlanamadı. Eski sürüm ve kayıtlarınız duruyor.", "İşyurdu Satın Alma", 0x10030)
    else:
        if kurulum.eski_kurulum(hedef):
            try:
                hedef = kurulum.kur(sys.executable)[0]
            except OSError:  # yeni ada geçilemedi; program taşınmış ya da taşınmamış klasöründen açılır
                hedef = next((y for y in (hedef, kurulum.yerler()[1], kurulum.yerler()[0] / hedef.name) if y.exists()), hedef)
    subprocess.Popen([str(hedef), "--guncellendi"], cwd=hedef.parent, env=ortam())


if __name__ == "__main__":  # derle.ps1 çağırır: guncelle.py <exe> <surum.json>
    ic = Path(sys.argv[1]).read_bytes()
    Path(sys.argv[2]).write_text(json.dumps({"surum": SURUM, "boyut": len(ic), "sha256": hashlib.sha256(ic).hexdigest(), "yenilikler": YENILIKLER},
                                            ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
