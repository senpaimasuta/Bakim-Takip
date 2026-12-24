# Bakım ve Onarım Takip

Yıllık bakım sözleşmeleri için internetsiz çalışan Windows programı: aylık bakım takibi, geciken bakım uyarısı, sözleşme ve evrak saklama, parçalı ödemeler, arşiv, Excel ve yazdırılabilir hesap özeti.

## Kurulum

`Bakim-Takip-Kurulum.exe` dosyasını indirip çalıştırın. Yönetici izni istemez. Aynı dosya kurulu programı günceller; kayıtlar silinmez.

Kayıtlar yalnız kurulu bilgisayarda, programın yanındaki `Veri` klasöründe durur. Bu depoda kayıt yoktur.

## Geliştirme

Python 3.12 gerekir.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
.\.venv\Scripts\python test_sunucu.py
.\derle.ps1
```

`derle.ps1`, masaüstündeki `Bakım Takip` klasörüne programı, masaüstüne de kurulum dosyasını koyar. Klasörün önceden var olması gerekir.

Simgeler: [Lucide](https://lucide.dev) (ISC lisansı).