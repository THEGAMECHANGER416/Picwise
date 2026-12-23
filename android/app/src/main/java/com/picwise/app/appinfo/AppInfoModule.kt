package com.picwise.app.appinfo

import com.facebook.react.bridge.ReactApplicationContext
import java.io.File
import com.picwise.app.BuildConfig
import com.picwise.app.specs.NativeAppInfoSpec

/**
 * Build metadata as synchronous constants (read once at startup, zero-cost after).
 * versionName/versionCode come from package.json via android/app/build.gradle.
 * Also the CPU's layout, so on-device AI can stay off the cores the UI needs.
 */
class AppInfoModule(context: ReactApplicationContext) : NativeAppInfoSpec(context) {

  override fun getTypedExportedConstants(): Map<String, Any> =
      mapOf(
          "versionName" to BuildConfig.VERSION_NAME,
          "versionCode" to BuildConfig.VERSION_CODE,
          "isDebug" to BuildConfig.DEBUG,
          "cpuMaxFrequencies" to cpuMaxFrequencies(),
      )

  /** Max clock of each core in kHz, by core index; 0 when unreadable. */
  private fun cpuMaxFrequencies(): List<Double> =
      (0 until Runtime.getRuntime().availableProcessors()).map { core ->
        try {
          File("/sys/devices/system/cpu/cpu$core/cpufreq/cpuinfo_max_freq").readText().trim().toDouble()
        } catch (_: Exception) {
          0.0
        }
      }
}
