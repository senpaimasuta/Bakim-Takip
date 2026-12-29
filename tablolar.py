"""Excel tabloları: atölye fiyat listesi çizelgesi, doğrudan temin örnek dosyası ve doldurulmuş dosyanın okunması."""
import io
import re
import zipfile
from datetime import date, datetime

import isyurdu
import sunucu as s  # karşılıklı içe aktarma: s.* ve isyurdu.* yalnız fonksiyonların içinde kullanılır

# ---------- fiyat listesi ----------
FIYAT_BASLIK = "SİNOP E TİPİ KAPALI VE AÇIK C.İ.K. İŞYURDU MÜDÜRLÜĞÜ FİYAT LİSTESİDİR."


def buyuk(m):
    return m.replace("i", "İ").replace("ı", "I").upper()


def fiyat_kutulari(v, atolyeler):
    """Her atölye bir kutudur; ürünlerinin KDV oranı farklıysa her oran ayrı kutu olur."""
    kutular = []
    for a in atolyeler:
        urunler = [u for u in v["urun"] if u["atolye_id"] == a["id"]]
        ad = buyuk(a["ad"]) if re.search("atölye|depo", s.sade(a["ad"])) else buyuk(a["ad"]) + " ATÖLYESİ"
        kutular += [(f"{ad} (KDV %{kdv})", kdv, [u for u in urunler if u["kdv"] == kdv]) for kdv in dict.fromkeys(u["kdv"] for u in urunler)]
    return kutular


def sutunlara_bol(kutular):
    """En uzun kutudan başlayıp hep kısa kalan sütuna koyar, sütun içinde sıra korunur. Ekrandaki çizelgeyle (fiyatPano) aynıdır."""
    sutun, boy = [[], []], [0, 0]
    for i in sorted(range(len(kutular)), key=lambda i: -len(kutular[i][2])):
        n = int(boy[1] < boy[0])
        sutun[n].append(i)
        boy[n] += 2 + len(kutular[i][2])
    if 0 in sutun[1]:
        sutun.reverse()
    return [[kutular[i] for i in sorted(x)] for x in sutun]


def satir_sayisi(ad, genislik):
    """Adın hücrede kaç satır tutacağı; satır yüksekliği dosyada yazılı olsun diye. Rakam ve noktalama harften dardır."""
    satir, dolu, sinir = 1, 0, genislik * .7
    for k in ad.split():
        boy = sum(1 if c.isalpha() else .6 for c in k)
        if dolu and dolu + .6 + boy > sinir:
            satir, dolu = satir + 1, 0
        dolu += boy + (.6 if dolu else 0)
    return satir


def fiyat_sayfasi(ws, kutular, tek):
    """Sayfayı doldurur, formüllerin hesaplanmış değerlerini {hücre: değer} döndürür."""
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    ince, kalin = Side(style="thin"), Side(style="medium")
    yazi = lambda kalin_mi=False: Font(name="Times New Roman", size=11, bold=kalin_mi)
    genislik = (48, 16, 15, 16) if tek else (35.1, 13.7, 12, 13.1, 5.4, 35.1, 13.7, 12, 13.1)
    for harf, g in zip("ABCDEFGHI", genislik):
        ws.column_dimensions[harf].width = g
    ws.append([FIYAT_BASLIK])
    ws.merge_cells(start_row=1, end_row=1, start_column=1, end_column=len(genislik))
    ws["A1"].font, ws["A1"].alignment = yazi(True), Alignment(horizontal="center", vertical="center", wrap_text=True)
    ws.row_dimensions[1].height = 22
    degerler, satir_boy, son = {}, {}, 1
    for ilk, sutun in zip((1, 6), [kutular] if tek else sutunlara_bol(kutular)):
        r = 3
        for baslik, kdv, urunler in sutun:
            bas, bit = r, r + 1 + len(urunler)
            ws.cell(r, ilk, baslik).font = yazi(True)
            for n, m in enumerate(("KDV HARİÇ", f"KDV (%{kdv})", "KDV DAHİL"), 1):
                ws.cell(r + 1, ilk + n, m)
            for r, u in enumerate(urunler, r + 2):
                b, c, d = (ws.cell(r, ilk + n) for n in (1, 2, 3))
                ad = ws.cell(r, ilk, u["ad"])
                ad.data_type = "s"  # "=" ile başlayan ad formül sayılmasın
                satir_boy[r] = max(satir_boy.get(r, 1), satir_sayisi(u["ad"], genislik[ilk - 1]))
                b.value = u["haric"] / 100
                if abs(u["haric"] * (100 + kdv) - u["dahil"] * 100) < 50:  # tam yarım kuruşta Excel yukarı yuvarlar, o zaman kayıtlı fiyat yazılır
                    c.value, d.value = f"={b.coordinate}*{kdv}/100", f"={c.coordinate}+{b.coordinate}"
                    degerler[c.coordinate], degerler[d.coordinate] = u["haric"] * kdv / 10000, u["haric"] * (100 + kdv) / 10000
                else:  # elle yuvarlanmış fiyat
                    d.value, c.value = u["dahil"] / 100, f"={d.coordinate}-{b.coordinate}"
                    degerler[c.coordinate] = (u["dahil"] - u["haric"]) / 100
            for x in range(bas, bit + 1):
                for n in range(4):
                    h = ws.cell(x, ilk + n)
                    if x > bas:
                        h.font = yazi()
                        h.alignment = Alignment(vertical="center", wrap_text=not n, horizontal="right" if n else "left")
                    if n and x > bas + 1:
                        h.number_format = '"₺"#,##0.00'
                    if x == bas:
                        h.fill = PatternFill("solid", fgColor="FFFF00")
                    h.border = Border(left=ince if n else kalin, right=kalin if n == 3 else ince, top=kalin if x == bas else ince, bottom=kalin if x in (bas, bit) else ince)
            ws.merge_cells(start_row=bas, end_row=bas, start_column=ilk, end_column=ilk + 3)
            ws.cell(bas, ilk).alignment = Alignment(horizontal="center", vertical="center")
            r = bit + 1
        son = max(son, r - 1)
    for r in range(3, son + 1):
        ws.row_dimensions[r].height = 15 * satir_boy.get(r, 1)
    ws.print_area = f"A1:{'D' if tek else 'I'}{son}"
    ws.page_setup.orientation, ws.page_setup.paperSize = "portrait", 9
    ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 1 if son <= 85 else 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_options.horizontalCentered = True
    ws.page_margins.left = ws.page_margins.right = ws.page_margins.top = ws.page_margins.bottom = .4
    return degerler


def degerleri_yaz(icerik, sayfalar):
    """openpyxl formülün sonucunu yazmaz; Excel'in korumalı görünümünde hücre boş kalmasın diye eklenir."""
    c = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(icerik)) as z, zipfile.ZipFile(c, "w", zipfile.ZIP_DEFLATED) as yeni:
        for d in z.infolist():
            ham = z.read(d)
            if m := re.fullmatch(r"xl/worksheets/sheet(\d+)\.xml", d.filename):
                degerler = sayfalar[int(m[1]) - 1]
                ham = re.sub(r'(<c r="([A-Z]+\d+)"[^>]*><f>[^<]*</f>)<v\s*(?:/>|></v>)', lambda x: f"{x[1]}<v>{round(degerler[x[2]], 4)}</v>", ham.decode()).encode()
            yeni.writestr(d, ham)
    return c.getvalue()


def sayfa_adi(ad, var):
    ad = " ".join(re.sub(r"[\[\]:*?/\\']", " ", ad).split())[:31] or "Atölye"
    n, yeni = 2, ad
    while s.sade(yeni) in var:
        yeni, n = f"{ad[:27]} {n}", n + 1
    var.add(s.sade(yeni))
    return yeni


def fiyat_tablosu(v, secim=""):
    """secim: boş (bütün atölyeler tek çizelgede), "ayri" (her atölye ayrı sayfada) ya da atölyenin no'su. -> (dosya adı, içerik)"""
    from openpyxl import Workbook
    dolu = {u["atolye_id"] for u in v["urun"]}
    atolyeler = [a for a in v["atolye"] if a["id"] in dolu]
    ad = "Fiyat Listesi"
    if secim not in ("", "ayri"):
        atolyeler = [a for a in v["atolye"] if str(a["id"]) == secim]
        if not atolyeler:
            raise s.Hata("Atölye bulunamadı. Silinmiş olabilir, sayfayı yenileyin.")
        ad = re.sub(r'[\\/:*?"<>|]', " ", atolyeler[0]["ad"]) + " Fiyat Listesi"
    kitap, var = Workbook(), set()
    kitap.remove(kitap.active)
    parcalar = [("ATÖLYE FİYATLAR", atolyeler, False)] if not secim or not atolyeler else [(a["ad"], [a], True) for a in atolyeler]
    degerler = [fiyat_sayfasi(kitap.create_sheet(sayfa_adi(baslik, var)), fiyat_kutulari(v, l), tek) for baslik, l, tek in parcalar]
    c = io.BytesIO()
    kitap.save(c)
    return ad, degerleri_yaz(c.getvalue(), degerler)


# ---------- doğrudan temin ----------
# (alan, örnek dosyadaki başlık, kabul edilen öbür başlıklar)
TEMIN_SUTUN = (
    ("no", "Doğrudan Temin No", ("temin no", "dt no", "dosya no", "no", "numara")), ("t1", "Lüzum Tarihi", ("tarih", "tarihi", "talep tarihi")),
    ("yer", "Atölye", ("atölye adı", "atölyesi", "hangi atölye için", "hangi atölye", "ne için istenildiği", "ne için", "yer", "birimi / atölye")),
    ("ad", "Malzeme", ("malzeme adı", "malzemenin adı", "malzemenin cinsi", "malın cinsi", "malın adı", "cinsi", "cinsi ve nevi", "malın cinsi ve nevi", "cins ve nevi", "mal kalemi", "mal / hizmet", "ürün", "ürün adı")),
    ("miktar", "Miktar", ("miktarı", "mkt", "adet", "adedi")), ("birim", "Birim", ("birimi", "br", "br.", "ölçü birimi")),
    ("f0", "1. Firma", ("firma", "firma adı")), ("p0", "1. Firma Fiyatı", ("birim fiyat", "birim fiyatı", "fiyat", "fiyatı")),
    ("f1", "2. Firma", ()), ("p1", "2. Firma Fiyatı", ()), ("f2", "3. Firma", ()), ("p2", "3. Firma Fiyatı", ()),
    ("son", "Son Teklif Tarihi", ()), ("ty", "Yaklaşık Maliyet Tarihi", ()), ("tp", "Tutanak Tarihi", ("piyasa araştırma tutanağı tarihi",)), ("t2", "Onay Tarihi", ()),
    ("t3", "Muayene Kabul Tarihi", ("muayene tarihi",)), ("tertip", "Bütçe Tertibi", ()))
TARIHLER = ("t1", "son", "ty", "tp", "t2", "t3")


def temin_ornegi():
    from openpyxl import Workbook
    from openpyxl.styles import Font
    kitap = Workbook()
    kitap.remove(kitap.active)
    basliklar, gun = [b for _, b, _ in TEMIN_SUTUN], datetime(date.today().year, 1, 15)
    s.sayfa_ekle(kitap, "Doğrudan Temin", basliklar, [])
    s.sayfa_ekle(kitap, "Örnek", basliklar, [
        ["1", gun, "Örnek Atölyesi", "Un", 10, "ÇUVAL", "Örnek A Ltd.", 500, "Örnek B Ltd.", 520, "Örnek C Ltd.", 540, None, None, None, None, None, None],
        ["1", gun, "Örnek Atölyesi", "Maya", 2.5, "KG", "Örnek A Ltd.", 90, "Örnek B Ltd.", 85, "Örnek C Ltd.", 95, None, None, None, None, None, None],
        ["2", gun, "Deneme Atölyesi", "Boya", 4, "ADET", "", None, "", None, "", None, None, None, None, None, None, None]], (8, 10, 12))
    ws = kitap["Doğrudan Temin"]
    for i, (alan, _, _) in enumerate(TEMIN_SUTUN, 1):
        for r in range(2, 502):
            h = ws.cell(r, i)
            h.number_format = "DD.MM.YYYY" if alan in TARIHLER else "#,##0.00" if alan[0] == "p" else "@" if alan in ("no", "tertip") else "General"
    ws = kitap["Örnek"]
    for r, m in enumerate(("Bu sayfa yalnız örnektir, programa alınmaz. Kendi kayıtlarınızı \"Doğrudan Temin\" sayfasına yazın.",
                           "Her malzeme bir satırdır. Numarası, tarihi ve atölyesi aynı olan satırlar tek dosya olur; alttaki satırlarda bu üçü boş bırakılabilir.",
                           "Zorunlu olanlar: Lüzum Tarihi, Atölye, Malzeme ve Miktar. Öbürleri boş kalabilir, sonra programdan girilir.",
                           "Doğrudan Temin No'ya yalnız sırayı yazın: 1, 2, 3. Fiyatlar KDV hariç birim fiyattır."), 7):
        ws.cell(r, 1, m).font = Font(italic=True)
    c = io.BytesIO()
    kitap.save(c)
    return c.getvalue()


def baslik_duz(m):
    return " ".join(re.sub(r"\(.*?\)|[’'`*:]", " ", s.sade(m)).replace("nev i", "nevi").split())


def sayi_oku(h):
    """1250, "1.250,50", "12,5 TL" -> sayı; anlaşılmayan yazı None."""
    if type(h) in (int, float):
        return h
    m = re.sub(r"\s|₺|tl$", "", s.sade(str(h)))
    if re.fullmatch(r"\d{1,3}(\.\d{3})+(,\d+)?|\d+(,\d+)?", m, re.A):
        return float(m.replace(".", "").replace(",", "."))
    return float(m) if re.fullmatch(r"\d+\.\d+", m, re.A) else None


def gun_oku(h):
    if isinstance(h, (datetime, date)):
        return f"{h:%Y-%m-%d}"
    m = re.fullmatch(r"(\d{1,2})[./-](\d{1,2})[./-](\d{4})", str(h).strip(), re.A)
    try:
        return date(int(m[3]), int(m[2]), int(m[1])).isoformat() if m else ""
    except ValueError:
        return ""


def temin_basligi(sf):
    """Malzeme ve miktar sütunu olan ilk satır -> (satır no, {alan: sütun}, okunmayan başlıklar)"""
    adlar = {a: alan for alan, b, l in reversed(TEMIN_SUTUN) for a in (baslik_duz(b), *l)}
    for r in range(min(len(sf), 25)):
        bas = {c: baslik_duz(sf.yazi(r, c)) for c in range(40) if sf.yazi(r, c)}
        sutun = {}
        for c, m in bas.items():
            if m in adlar:
                sutun.setdefault(adlar[m], c)
        if not {"ad", "miktar"} <= set(sutun):
            continue
        if not any(f"p{j}" in sutun for j in range(3)):  # yaklaşık maliyet cetveli gibi: sütunun başlığı firmanın adıdır
            firma = [c for c in bas if c > max(sutun["miktar"], sutun.get("birim", 0)) and c not in sutun.values() and not re.search("fiyat|tutar|toplam|ortalama|kdv|sıra|açıklama|^not", bas[c])
                     and any(sf.sayi(x, c) is not None for x in range(r + 1, len(sf)))]
            for j, c in enumerate(firma[:3]):
                sutun[f"p{j}"], sutun[f"ad{j}"] = c, c
        return r, sutun, [sf.yazi(r, c) for c in bas if c not in sutun.values() and not re.match("sıra|s\\. ?no|toplam|tutar|ortalama", bas[c])]
    return None


def temin_sayfasi(a, sayfa, sf):
    """Doğrudan temin listesini a (isyurdu.Aktarma) üzerinden kaydeder. Tanımazsa False."""
    if s.sade(sayfa) == "örnek":
        return True
    b = temin_basligi(sf)
    if not b:
        return False
    bas, sutun, okunmayan = b
    ham = lambda r, alan: sf.ham(r, sutun[alan]) if alan in sutun else None
    yazi = lambda r, alan: sf.yazi(r, sutun[alan]) if alan in sutun else ""
    uyar = lambda r, m: a.uyarilar.append(f"{sayfa}, satır {r + 1}: {m}")
    tablo = bool({"no", "t1", "yer"} & set(sutun))
    dosyalar, simdiki = [], None
    for r in range(bas + 1, len(sf)):
        ad = yazi(r, "ad")
        if any(re.match(r"(genel )?toplam", s.sade(sf.yazi(r, c))) for c in range(max(sutun.values()) + 1)):
            if tablo:
                continue
            break  # tek belge: altında imzalar vardır
        anahtar = {"no": temin_no_oku(ham(r, "no"), yazi(r, "no")), "t1": gun_oku(ham(r, "t1") or ""), "yer": yazi(r, "yer")}
        if ham(r, "t1") and not anahtar["t1"]:
            uyar(r, f"lüzum tarihi anlaşılamadı ({yazi(r, 't1')}).")
        if not ad:
            continue
        m = ham(r, "miktar")
        miktar = None if m in (None, "") else sayi_oku(m)
        if miktar is None:
            uyar(r, f"{ad} için miktar {'yazılı değil' if m in (None, '') else f'anlaşılamadı ({m})'}, bu satır alınmadı.")
            continue
        if not simdiki or any(d and s.sade(d) != s.sade(simdiki[k]) for k, d in anahtar.items()):
            if simdiki and not anahtar["no"]:  # numarasız yeni satır: tarih yazılmadıysa üsttekiyle aynı gündür
                anahtar["t1"] = anahtar["t1"] or simdiki["t1"]
                anahtar["yer"] = anahtar["yer"] or simdiki["yer"]
            simdiki = next((d for d in dosyalar if all(s.sade(d[k]) == s.sade(anahtar[k]) for k in anahtar)), None)
            if not simdiki:
                simdiki = {**anahtar, "satir": r, "kalemler": [], "firmalar": ["", "", ""]}
                dosyalar.append(simdiki)
        fiyat = []
        for j in range(3):
            h = ham(r, f"p{j}")
            f = 0 if h in (None, "") else sayi_oku(h)
            if f is None or f < 0:
                uyar(r, f"{ad} için {j + 1}. firmanın fiyatı anlaşılamadı ({h}), boş bırakıldı.")
                f = 0
            fiyat.append(round(f * 100))
            firma = sf.yazi(bas, sutun[f"ad{j}"]) if f"ad{j}" in sutun else yazi(r, f"f{j}")
            if firma and simdiki["firmalar"][j] and s.sade(firma) != s.sade(simdiki["firmalar"][j]):
                uyar(r, f"{j + 1}. firma üstteki satırdan farklı ({firma}). Bir dosyada en çok üç firma olur, {simdiki['firmalar'][j]} olarak alındı.")
            simdiki["firmalar"][j] = simdiki["firmalar"][j] or firma
        for alan in (*TARIHLER[1:], "tertip"):
            h = ham(r, alan)
            if h in (None, "") or simdiki.get(alan):
                continue
            simdiki[alan] = yazi(r, alan) if alan == "tertip" else gun_oku(h)
            if not simdiki[alan]:
                uyar(r, f"tarih anlaşılamadı ({yazi(r, alan)}), boş bırakıldı.")
        simdiki["kalemler"].append({"ad": ad, "miktar": miktar, "birim": yazi(r, "birim"), "fiyat": fiyat})
    if dosyalar and okunmayan:
        a.uyarilar.append(f"{sayfa}: şu sütunlar okunmadı: {', '.join(okunmayan)}.")
    for d in dosyalar:
        temin_ekle(a, sayfa, d)
    return True


def temin_no_oku(h, yazi):
    """Excel 2026-3 yazısını kendiliğinden 1 Mart 2026 tarihine çevirir; geri alınır."""
    if isinstance(h, (datetime, date)):
        return f"{h.year}-{h.month}" if h.day == 1 else f"{h:%d.%m.%Y}"
    return re.sub(r"^(\d{4})\s*/\s*(\d+)$", r"\1-\2", yazi)


def temin_ekle(a, sayfa, d):
    satir = f"{sayfa}, satır {d.pop('satir') + 1}"
    atolye = a.atolye_bul(d["yer"] or sayfa)
    if atolye:
        d["yer"] = atolye["ad"]
    elif not d["yer"]:
        d["yer"] = " ".join(sayfa.split())
        a.uyarilar.append(f"{satir}: atölye yazılı değil, yerine sayfanın adı ({d['yer']}) yazıldı. Dosya Bilgileri'nden atölyeyi seçin.")
    if not d["t1"]:
        d["t1"] = date.today().isoformat()
        a.uyarilar.append(f"{satir}: lüzum tarihi yok, bugünün tarihi yazıldı. Dosya Bilgileri'nden düzeltin.")
    no, ozet = isyurdu.temin_no(d["no"], d["t1"]), lambda l: [(s.sade(k["ad"]), k["miktar"]) for k in l]
    etiket, ayni = " ".join(filter(None, [d["no"], d["yer"]])), False
    for x in a.b.execute("SELECT no, yer, t1, kalemler FROM temin WHERE no = ?", (no,)):
        if no and x["t1"][:4] == d["t1"][:4]:
            ayni = True
            if s.sade(x["yer"]) != s.sade(d["yer"]) or ozet(isyurdu.json.loads(x["kalemler"])) != ozet(d["kalemler"]):
                a.uyarilar.append(f"{etiket}: bu numara {d['t1'][:4]} yılında {x['yer']} dosyasında kullanılmış ve içeriği farklı. Kayıtlı dosya değiştirilmedi, Excel'deki alınmadı.")
        elif not no and (s.sade(x["yer"]), x["t1"], ozet(isyurdu.json.loads(x["kalemler"]))) == (s.sade(d["yer"]), d["t1"], ozet(d["kalemler"])):
            ayni = True
    a.ekle("temin", {**d, "gorevliler": isyurdu.varsayilan_gorevliler(a.b, atolye)}, ayni, etiket)
