# Bakım ve Onarım Takip

Yıllık bakım sözleşmeleri için kayıtları bilgisayarda tutan, internetsiz de çalışan Windows programı: aylık bakım takibi, geciken bakım uyarısı, sözleşme ve evrak saklama, parçalı ödemeler, arşiv, Excel ve yazdırılabilir hesap özeti.

## Kurulum

`Bakim-Takip-Kurulum.exe` dosyasını indirip çalıştırın. Yönetici izni istemez. Aynı dosya kurulu programı günceller; kayıtlar silinmez.

Sürüm 1.2'den sonra yeni sürüm çıkınca programın üstünde **Güncelle** düğmesi görünür. Program bunun için yalnız bu depodaki `surum.json` dosyasını okur; kayıt göndermez, düğmeye basılmadan bir şey indirmez. İnternet yoksa eskisi gibi çalışır.

Kayıtlar yalnız kurulu bilgisayarda, programın yanındaki `Veri` klasöründe durur. Bu depoda kayıt yoktur.

## Geliştirme

Python 3.12 gerekir.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
.\.venv\Scripts\python test_sunucu.py
.\derle.ps1
```

`derle.ps1`, masaüstündeki `Bakım Takip` klasörüne programı, masaüstüne de kurulum dosyasını koyar. Klasörün önceden var olması gerekir. Yeni sürümde `guncelle.py` içindeki `SURUM` artırılır; exe ile `surum.json` depoya **aynı kayıtta** yüklenir.

Simgeler: [Lucide](https://lucide.dev) (ISC lisansı).