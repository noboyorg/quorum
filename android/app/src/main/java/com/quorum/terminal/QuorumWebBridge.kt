package com.quorum.terminal

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.webkit.JavascriptInterface

/**
 * Safe, read-only + haptic JavaScript bridge exposed as `window.QuorumAndroid`
 * inside the QUORUM Android shell. Never exposes credentials or disk access.
 */
class QuorumWebBridge(private val context: Context) {

    @JavascriptInterface
    fun getAppVersion(): String = BuildConfig.VERSION_NAME

    @JavascriptInterface
    fun getPlatform(): String = "android-native-shell"

    @JavascriptInterface
    fun triggerHaptic(style: String?) {
        val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val manager =
                context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
            manager?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        } ?: return

        if (!vibrator.hasVibrator()) return

        val effect = when (style) {
            "alert" -> VibrationEffect.createWaveform(longArrayOf(0, 22, 36, 22), -1)
            "confirm" -> VibrationEffect.createOneShot(18L, VibrationEffect.DEFAULT_AMPLITUDE)
            else -> VibrationEffect.createOneShot(10L, 90)
        }
        vibrator.vibrate(effect)
    }
}
