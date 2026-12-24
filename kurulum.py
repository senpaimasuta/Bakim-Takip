"""Kurulum ve kaldırma. Adında "kurulum" geçen exe kendini kullanıcının klasörüne kopyalar; yönetici izni istemez.

Kayıtlar (Veri klasörü) kurulumda, güncellemede ve kaldırmada asla silinmez.
"""
import ctypes
import os
import shutil
import subprocess
import sys
import winreg
from ctypes import wintypes
from pathlib import Path

AD = "İşyurdu Satın Alma"
ESKI_AD, ESKI_EXE = "Bakım Takip", "Bakim-Takip.exe"  # 1.8 ve öncesi
DENEME = os.environ.get("BAKIM_KURULUM_DENEME")  # yalnız testte: her şey bu klasöre kurulur
KAYIT = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\BakimTakip" + ("Deneme" if DENEME else "")


def klasor(csidl, ad):
    if DENEME:
        k = Path(DENEME) / ad
        k.mkdir(parents=True, exist_ok=True)
        return k
    yol = ctypes.create_unicode_buffer(260)
    if ctypes.windll.shell32.SHGetFolderPathW(None, csidl, None, 0, yol):
        raise OSError(f"{ad} klasörü bulunamadı")
    return Path(yol.value)


def yerler(ad=AD):
    """Eski adlı klasör henüz taşınmadıysa kayıtlar oradadır, program da orada kalır."""
    kok = klasor(0x1C, "Yerel") / "Programs"
    hedef = kok / ESKI_AD if (kok / ESKI_AD).is_dir() and not (kok / AD).exists() else kok / AD
    return hedef, hedef / f"{AD}.exe", [klasor(0x10, "Masaustu") / f"{ad}.lnk", klasor(0x02, "Baslat") / f"{ad}.lnk"]


def eski_kurulum(exe):
    """Verilen exe, eski adla kurulmuş program mı?"""
    try:
        return os.path.samefile(exe, klasor(0x1C, "Yerel") / "Programs" / ESKI_AD / ESKI_EXE)
    except OSError:
        return False


def eski_adi_birak():
    """Eski adlı klasörü kayıtlarıyla birlikte yeni ada geçirir. Olmazsa her şey eski yerinde kalır, sonraki kurulumda yeniden denenir."""
    hedef = yerler()[0]
    if hedef.name == ESKI_AD:
        try:
            os.rename(hedef, hedef.with_name(AD))
        except OSError:
            pass


def kisayol(lnk, exe):
    """Windows'un IShellLinkW arayüzüyle kısayol yazar."""
    class GUID(ctypes.Structure):
        _fields_ = [("a", wintypes.DWORD), ("b", wintypes.WORD), ("c", wintypes.WORD), ("d", ctypes.c_ubyte * 8)]

    ole = ctypes.OleDLL("ole32")

    def guid(s):
        g = GUID()
        ole.CLSIDFromString(ctypes.c_wchar_p(s), ctypes.byref(g))
        return g

    def cagir(nesne, sira, turler, *degerler):
        tablo = ctypes.cast(nesne, ctypes.POINTER(ctypes.POINTER(ctypes.c_void_p))).contents
        return ctypes.WINFUNCTYPE(ctypes.HRESULT, ctypes.c_void_p, *turler)(tablo[sira])(nesne, *degerler)

    ole.CoInitialize(None)
    bag, dosya = ctypes.c_void_p(), ctypes.c_void_p()
    ole.CoCreateInstance(ctypes.byref(guid("{00021401-0000-0000-C000-000000000046}")), None, 1,
                         ctypes.byref(guid("{000214F9-0000-0000-C000-000000000046}")), ctypes.byref(bag))
    try:
        cagir(bag, 20, [ctypes.c_wchar_p], str(exe))          # SetPath
        cagir(bag, 9, [ctypes.c_wchar_p], str(exe.parent))    # SetWorkingDirectory
        cagir(bag, 7, [ctypes.c_wchar_p], "İşyurdu Müdürlüğü satın alma işleri")  # SetDescription
        cagir(bag, 0, [ctypes.c_void_p, ctypes.c_void_p], ctypes.byref(guid("{0000010B-0000-0000-C000-000000000046}")), ctypes.byref(dosya))
        try:
            cagir(dosya, 6, [ctypes.c_wchar_p, wintypes.BOOL], str(lnk), True)  # IPersistFile.Save
        finally:
            cagir(dosya, 2, [])
    finally:
        cagir(bag, 2, [])


def kur(kaynak):
    eski_adi_birak()
    hedef, exe, baglar = yerler()
    hedef.mkdir(parents=True, exist_ok=True)
    gecici = hedef / "Bakim-Takip.yeni"
    try:
        shutil.copyfile(kaynak, gecici)
        if (hedef / ESKI_EXE).exists():
            os.replace(gecici, hedef / ESKI_EXE)  # program açıksa burada durur, eski sürüm bozulmaz
            os.replace(hedef / ESKI_EXE, exe)
        else:
            os.replace(gecici, exe)  # program açıksa burada durur
    finally:
        gecici.unlink(missing_ok=True)
    eksik = []
    for b in baglar:
        try:
            kisayol(b, exe)
        except OSError:
            eksik.append(b)
    for b in yerler(ESKI_AD)[2]:
        try:
            b.unlink(missing_ok=True)
        except OSError:
            pass
    try:
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, KAYIT) as k:
            for ad, d in (("DisplayName", AD), ("DisplayIcon", str(exe)), ("InstallLocation", str(hedef)),
                          ("Publisher", "İşyurdu Müdürlüğü"), ("UninstallString", f'"{exe}" --kaldir')):
                winreg.SetValueEx(k, ad, 0, winreg.REG_SZ, d)
            for ad in ("NoModify", "NoRepair"):
                winreg.SetValueEx(k, ad, 0, winreg.REG_DWORD, 1)
    except OSError:
        pass                         # kayıt defteri kapalıysa program yine çalışır, yalnız "Uygulamalar" listesinde görünmez
    return exe, eksik


def kaldir():
    hedef, exe, baglar = yerler()
    for b in baglar:
        b.unlink(missing_ok=True)
    try:
        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, KAYIT)
    except OSError:
        pass
    # Çalışan exe kendini silemez; kapanınca silinir. rmdir yalnız boş klasörü kaldırır, Veri durur.
    subprocess.Popen(f'cmd /d /c "(for /l %i in (1,1,30) do @if exist "{exe}" (ping -n 2 127.0.0.1 >nul & del /q "{exe}")) & rmdir "{hedef}""',
                     cwd=os.environ.get("SystemRoot"), creationflags=subprocess.CREATE_NO_WINDOW,
                     stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def kutu(metin, tur):
    return ctypes.windll.user32.MessageBoxW(0, metin, f"{AD} Kurulumu", tur | 0x10000)


def calistir(kaldirma, program_acik):
    """program_acik: kurulu kopya çalışıyorsa doğru döndüren işlev"""
    sessiz = "--sessiz" in sys.argv
    hedef, exe, _ = yerler()
    acik = "Program şu an açık. Penceresini kapatın, bir iki dakika bekleyip tekrar deneyin."
    if kaldirma:
        if not sessiz and kutu(f"{AD} kaldırılsın mı?\n\nKayıtlarınız ve belgeleriniz silinmez, şu klasörde kalır:\n" + str(hedef / "Veri"), 0x24) != 6:
            return
        if program_acik(hedef / "Veri"):
            return kutu(acik, 0x30) if not sessiz else sys.exit(2)
        kaldir()
        return None if sessiz else kutu("Program kaldırıldı.", 0x40)
    guncelleme = exe.exists() or (hedef / ESKI_EXE).exists()
    soru = ("Program bu bilgisayarda kurulu. Yeni sürümle güncellensin mi?\n\nKayıtlarınız olduğu gibi kalır." if guncelleme
            else f"{AD} bu bilgisayara kurulsun mu?\n\nMasaüstüne ve Başlat menüsüne kısayol eklenir. Kurulacağı klasör:\n" + str(hedef))
    if not sessiz and kutu(soru, 0x24) != 6:
        return
    if program_acik(hedef / "Veri"):
        return kutu(acik, 0x30) if not sessiz else sys.exit(2)
    try:
        exe, eksik = kur(sys.executable)
    except PermissionError:
        if sessiz:
            raise
        return kutu("Program dosyası yazılamadı. Program açıksa kapatıp bir iki dakika sonra tekrar deneyin.", 0x30)
    if sessiz:
        return
    ek = f"\n\nKısayol oluşturulamadı. Programı buradan açabilirsiniz:\n{exe}" if eksik else ""
    if kutu(("Program güncellendi." if guncelleme else "Kurulum tamamlandı.") + ek + "\n\nProgram şimdi açılsın mı?", 0x44) == 6:
        subprocess.Popen([str(exe)], cwd=exe.parent, env={**os.environ, "PYINSTALLER_RESET_ENVIRONMENT": "1"})
