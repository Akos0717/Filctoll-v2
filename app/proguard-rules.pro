# A Room, WorkManager és Play Services saját consumer szabályokat hoz.
# A WebView @JavascriptInterface metódusait meg kell tartani release buildben is:
-keepclassmembers class hu.filctoll.web.WebBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes *Annotation*
