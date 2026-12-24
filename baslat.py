"""Programı başlatır: sunucuyu açar, pencereyi gösterir, pencere kapanınca çıkar."""
import ctypes
import json
import os
import shutil
import subprocess
import sys
import threading
import time
import traceback
import urllib.request
import webbrowser
from pathlib import Path

import guncelle
import kurulum
import sunucu

KAPI = sunucu.VERI / "kapi.txt"  # açık programın bağlantı noktası
PENCERE_ADI = "İşyurdu Satın Alma"  # web/index.html başlığı
KAPANIS_PAYI = 75  # saniye; sayfa yenileme ve arka plandaki ikinci pencere için


def pencereler():
    """Açık program pencereleri. Aynı adlı klasör penceresi sayılmasın diye tarayıcı sınıfına da bakılır."""
    u, bulunan = ctypes.windll.user32, set()

    @ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
    def bak(p, _):
        ad, sinif = ctypes.create_unicode_buffer(200), ctypes.create_unicode_buffer(60)
        u.GetWindowTextW(ctypes.c_void_p(p), ad, 200)
        u.GetClassNameW(ctypes.c_void_p(p), sinif, 60)
        if ad.value == PENCERE_ADI and sinif.value.startswith("Chrome_WidgetWin") and u.IsWindowVisible(ctypes.c_void_p(p)):
            bulunan.add(p)
        return True
    u.EnumWindows(bak, None)
    return bulunan


def ekrani_kapla(eski):
    """Tarayıcı zaten açıksa --start-maximized'ı yok sayar, büyütülen pencereyi de ilk anda eski boyutuna döndürebilir.
    Bu yüzden yeni pencere kısa süre izlenir."""
    son, bulundu = time.time() + 10, False
    while time.time() < son:
        for p in pencereler() - eski:
            if not bulundu:
                bulundu, son = True, time.time() + 2
            if not ctypes.windll.user32.IsZoomed(ctypes.c_void_p(p)):
                ctypes.windll.user32.ShowWindow(ctypes.c_void_p(p), 3)  # SW_MAXIMIZE
        time.sleep(0.1)


def pencere_ac(adres):
    for kok in (os.environ.get("ProgramFiles(x86)"), os.environ.get("ProgramFiles"), os.environ.get("LOCALAPPDATA")):
        for alt in (r"Microsoft\Edge\Application\msedge.exe", r"Google\Chrome\Application\chrome.exe"):
            yol = Path(kok or "") / alt
            if kok and yol.exists():
                eski = pencereler()
                subprocess.Popen([str(yol), f"--app={adres}", "--start-maximized"], cwd=os.environ.get("SystemRoot"))  # tarayıcı program klasörünü kilitlemesin
                return ekrani_kapla(eski)
    webbrowser.open(adres)


def acik_kopya(veri=sunucu.VERI):
    """Bu klasördeki program zaten açıksa adresini döndürür. Başka klasördeki kopyaya bağlanmaz."""
    try:
        kapi = int((veri / KAPI.name).read_text())
        with urllib.request.urlopen(f"http://127.0.0.1:{kapi}/api/kimlik", timeout=1) as y:
            if json.load(y).get("konum") == str(veri):
                return f"http://127.0.0.1:{kapi}/"
    except (OSError, ValueError):
        pass
    return None


def main():
    kaldirma = "--kaldir" in sys.argv
    if getattr(sys, "frozen", False) and (kaldirma or "kurulum" in Path(sys.executable).stem.lower()):
        return kurulum.calistir(kaldirma, acik_kopya)
    if getattr(sys, "frozen", False) and "--guncelle" in sys.argv[1:-1]:
        return guncelle.yerine_koy(sys.argv[sys.argv.index("--guncelle") + 1])
    adres = acik_kopya()
    if adres:
        return pencere_ac(adres)
    sunucu.hazirla()
    acilis = time.time()
    s = sunucu.sunucu_ac()
    KAPI.write_text(str(s.server_port))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    adres = f"http://127.0.0.1:{s.server_port}/"
    if "--penceresiz" in sys.argv:
        print(adres, flush=True)
        threading.Event().wait()
    if "--guncellendi" in sys.argv:  # eski pencere kendini yeniler; kapatıldıysa yenisi açılır
        while sunucu.Istek.son_ses < acilis and time.time() - acilis < 12:
            time.sleep(0.5)
        shutil.rmtree(guncelle.GECICI, ignore_errors=True)
    if "--guncellendi" not in sys.argv or sunucu.Istek.son_ses < acilis:
        pencere_ac(adres)
    while not sunucu.Istek.cik:
        time.sleep(1)
        k = sunucu.Istek.kapanis
        if (k and time.time() - k > KAPANIS_PAYI) or time.time() - sunucu.Istek.son_ses > 12 * 3600:
            break
    s.shutdown()


if __name__ == "__main__":
    try:
        main()
    except Exception:
        if "--penceresiz" in sys.argv:
            raise
        ctypes.windll.user32.MessageBoxW(
            0, "Program açılamadı.\n\nProgramı yazma izniniz olan bir klasöre (örneğin Belgeler) koyup tekrar deneyin.\n\n"
            + traceback.format_exc()[-700:], "İşyurdu Satın Alma", 0x10)
