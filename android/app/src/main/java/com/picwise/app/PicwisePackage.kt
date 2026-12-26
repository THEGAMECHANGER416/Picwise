package com.picwise.app

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.facebook.react.uimanager.ViewManager
import com.picwise.app.appinfo.AppInfoModule
import com.picwise.app.media.MediaLibraryModule
import com.picwise.app.models.ModelStoreModule
import com.picwise.app.scan.ScanServiceModule
import com.picwise.app.specs.NativeAppInfoSpec
import com.picwise.app.specs.NativeMediaLibrarySpec
import com.picwise.app.specs.NativeModelStoreSpec
import com.picwise.app.specs.NativeScanServiceSpec
import com.picwise.app.viewer.PhotoViewerManager

/**
 * Registers Picwise's own TurboModules and Fabric components (specs:
 * src/native/specs). Modules are created lazily on first JS access, not at
 * startup.
 *
 * Module names come from the codegen'd spec classes: Kotlin can't read a Java
 * superclass's static field through a subclass (`MediaLibraryModule.NAME`).
 */
class PicwisePackage : BaseReactPackage() {

  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
      when (name) {
        NativeMediaLibrarySpec.NAME -> MediaLibraryModule(reactContext)
        NativeAppInfoSpec.NAME -> AppInfoModule(reactContext)
        NativeModelStoreSpec.NAME -> ModelStoreModule(reactContext)
        NativeScanServiceSpec.NAME -> ScanServiceModule(reactContext)
        else -> null
      }

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider = ReactModuleInfoProvider {
    mapOf(
        NativeMediaLibrarySpec.NAME to turboModuleInfo(
            NativeMediaLibrarySpec.NAME, MediaLibraryModule::class.java),
        NativeAppInfoSpec.NAME to turboModuleInfo(
            NativeAppInfoSpec.NAME, AppInfoModule::class.java),
        NativeModelStoreSpec.NAME to turboModuleInfo(
            NativeModelStoreSpec.NAME, ModelStoreModule::class.java),
        NativeScanServiceSpec.NAME to turboModuleInfo(
            NativeScanServiceSpec.NAME, ScanServiceModule::class.java),
    )
  }

  override fun createViewManagers(
      reactContext: ReactApplicationContext
  ): List<ViewManager<*, *>> = listOf(PhotoViewerManager())

  private fun turboModuleInfo(name: String, moduleClass: Class<*>): ReactModuleInfo =
      ReactModuleInfo(
          name,
          moduleClass.name,
          /* canOverrideExistingModule */ false,
          /* needsEagerInit */ false,
          /* isCxxModule */ false,
          /* isTurboModule */ true,
      )
}
