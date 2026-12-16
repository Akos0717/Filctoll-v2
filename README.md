# Filctoll v2 (HTML/CSS/JS + Natív Android)

A **Filctoll** újraépített, modern, letisztult kiadása Androidra: a teljes felhasználói felület **HTML, CSS és JavaScript** alapú (`WebView` + `WebViewAssetLoader`), miközben a háttérben továbbra is a natív Kotlin Android-motor fut (GPS/Geofence jelenlétkövetés, értesítések, Room adatbázis, Neptun iCal/`.ics`/naptár szinkron, BME-teremfelismerés, PC-s nézet HTTP-szerver és GitHub Releases frissítő).

## Architektúra

- **Felület (`app/src/main/assets/www/`)**
  - `index.html` — mobil-első alkalmazás váz (felső sáv, alsó navigáció, Beállítások, bottom sheetek)
  - `styles.css` — modern, letisztult sötét/világos dizájn, választható kiemelőszínnel (`--accent`) és safe-area támogatással
  - `bridge.js` — `window.FilctollAndroid` híd (böngészőből megnyitva beépített `localStorage` előnézeti móddal)
  - `app.js` — teljes reaktív felület (Áttekintés, Naptár + Napló, Tárgyak + Napok + Kézi órarend, ZH-k, Beállítások, PC-s nézet)
- **Natív Android réteg (`app/src/main/java/hu/filctoll/`)**
  - `MainActivity.kt` — edge-to-edge WebView host, engedélykérők, SAF fájlválasztók, Android Vissza gomb kezelés
  - `web/WebBridge.kt` — `@JavascriptInterface` műveletkezelő
  - `web/StateSerializer.kt` — reaktív Room/Flow állapot sorosítása JSON-be
  - `calendar/`, `data/`, `location/`, `sync/`, `tracking/`, `update/`, `util/` — natív háttérszolgáltatások

## Azonnali előnézet böngészőben

Nyisd meg közvetlenül a `app/src/main/assets/www/index.html` fájlt bármely böngészőben (mobil nézetben / DevTools-ban) — beépített demó adatokkal minden nézet és funkció azonnal kipróbálható!

## Android APK fordítása

JDK 17 és Android SDK 36 szükséges:

```powershell
.\gradlew.bat assembleDebug
.\gradlew.bat testDebugUnitTest
.\gradlew.bat assembleRelease
```

A kész APK helye: `app/build/outputs/apk/<debug|release>/`.
