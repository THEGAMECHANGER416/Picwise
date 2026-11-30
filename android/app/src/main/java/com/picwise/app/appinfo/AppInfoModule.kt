package com.picwise.app.appinfo

import com.facebook.react.bridge.ReactApplicationContext
import com.picwise.app.BuildConfig
import com.picwise.app.specs.NativeAppInfoSpec

/**
 * Build metadata as synchronous constants (read once at startup, zero-cost after).
 * versionName/versionCode come from package.json via android/app/build.gradle.
 */
class AppInfoModule(context: ReactApplicationContext) : NativeAppInfoSpec(context) {

  override fun getTypedExportedConstants(): Map<String, Any> =
      mapOf(
          "versionName" to BuildConfig.VERSION_NAME,
          "versionCode" to BuildConfig.VERSION_CODE,
          "isDebug" to BuildConfig.DEBUG,
      )
}
