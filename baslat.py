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
KAPANIS_PAYI = 75  # saniye; sayfa yenileme ve arka plandaki ikinci pencere için


def pencere_ac(adres):
    for kok in (os.environ.get("ProgramFiles(x86)"), os.environ.get("ProgramFiles"), os.environ.get("LOCALAPPDATA")):
        for alt in (r"Microsoft\Edge\Application\msedge.exe", r"Google\Chrome\Application\chrome.exe"):
            yol = Path(kok or "") / alt
            if kok and yol.exists():
                subprocess.Popen([str(yol), f"--app={adres}", "--window-size=1360,860"], cwd=os.environ.get("SystemRoot"))  # tarayıcı program klasörünü kilitlemesin
                return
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
