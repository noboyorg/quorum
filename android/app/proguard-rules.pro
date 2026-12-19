# Keep QUORUM WebView JavaScript bridge methods
-keepclassmembers class com.quorum.terminal.QuorumWebBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes *Annotation*
