# MAHALLE KRALİ — Mobil Paketleme (Android APK/AAB & iPhone PWA)

## 1. iPhone Üzerinde Kurulumsuz Tam Ekran Kullanım (Hazır)
Uygulama PWA (Progressive Web App) uyumludur:
1. Paylaşılan oyun bağlantısını **iPhone Safari** ile açın.
2. **Paylaş → Ana Ekrana Ekle** adımıyla veya başlangıç ekranındaki **"iPhone'a Ekle"** düğmesiyle tam ekran uygulama simgesi oluşturun.

## 2. Android APK / Google Play AAB Paketleme (Capacitor)
Android SDK/Gradle kurulu bir bilgisayarda proje klasöründen şu komutları sırayla çalıştırın:
```bash
npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
npx cap open android
```
Android Studio açıldığında **Build → Generate Signed Bundle / APK** ile imzalı APK/AAB dosyasını üretebilirsiniz.
