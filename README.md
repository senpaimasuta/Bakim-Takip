# İşyurdu Satın Alma

Kayıtları bilgisayarda tutan, internetsiz de çalışan Windows programı.

- **Sözleşmeler:** yıllık bakım ve onarım sözleşmeleri, aylık bakım takibi, geciken bakım uyarısı, evrak saklama, parçalı ödemeler, arşiv ve yazdırılabilir hesap özeti.
- **Atölyeler ve Fiyatlar, Maliyetler, İhaleler, Telefon Rehberi:** elle girilir ya da Excel dosyalarından aktarılır. Fiyat listesi atölye atölye yazdırılır ya da Excel tablosu olarak alınır.
- **Fiyat Kararları, Doğrudan Temin, Notlar ve Ajanda:** yazdırılabilir kararlar ve evraklar, takvim ve notlar.
- **Kullanıcılar (isteğe bağlı):** bir yönetici ve bölüm bölüm yetki verilen personel. Yönetici hesabı oluşturulmadıkça program şifresiz açılır. `Veri` klasörü şifrelenmez.

Programın eski adı Bakım ve Onarım Takip'ti. Kurulum dosyasının bu depodaki adı aynı kaldı, çünkü eski sürümler güncellemeyi bu adla arar.

## Kurulum

`Bakim-Takip-Kurulum.exe` dosyasını indirip çalıştırın. Yönetici izni istemez. Aynı dosya kurulu programı günceller; kayıtlar silinmez.

Sürüm 1.2'den sonra yeni sürüm çıkınca programın üstünde **Güncelle** düğmesi görünür. Program bunun için yalnız bu depodaki `surum.json` dosyasını okur; kayıt göndermez, düğmeye basılmadan bir şey indirmez. İnternet yoksa eskisi gibi çalışır.

Kayıtlar yalnız kurulu bilgisayarda, programın yanındaki `Veri` klasöründe durur. Bu depoda kayıt yoktur.

## Geliştirme

Python 3.12 gerekir.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
.\.venv\Scripts\python -m unittest test_sunucu test_isyurdu.Isyurdu test_kullanici.Kullanici test_tablolar
.\derle.ps1
```

`derle.ps1`, kurulum dosyasını `yayin` klasörüne koyar. Masaüstünde `İşyurdu Satın Alma` klasörü varsa oradaki programı da yeniler. Yeni sürümde `guncelle.py` içindeki `SURUM` artırılır; exe ile `surum.json` depoya **aynı kayıtta** yüklenir.

Simgeler: [Lucide](https://lucide.dev) (ISC lisansı).