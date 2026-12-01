package com.picwise.app.viewer

import com.facebook.react.bridge.ReadableArray
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.ViewManagerDelegate
import com.facebook.react.viewmanagers.PicwisePhotoViewerManagerDelegate
import com.facebook.react.viewmanagers.PicwisePhotoViewerManagerInterface

/** Fabric view manager for PhotoViewerView; props/commands typed by codegen. */
class PhotoViewerManager :
    SimpleViewManager<PhotoViewerView>(), PicwisePhotoViewerManagerInterface<PhotoViewerView> {

  private val delegate = PicwisePhotoViewerManagerDelegate(this)

  override fun getDelegate(): ViewManagerDelegate<PhotoViewerView> = delegate

  override fun getName() = NAME

  override fun createViewInstance(context: ThemedReactContext) = PhotoViewerView(context)

  override fun onDropViewInstance(view: PhotoViewerView) {
    view.dispose()
    super.onDropViewInstance(view)
  }

  override fun setPhotos(view: PhotoViewerView, value: ReadableArray?) = view.setPhotos(value)

  override fun setInitialIndex(view: PhotoViewerView, value: Int) = view.setInitialIndex(value)

  override fun setPreloadPages(view: PhotoViewerView, value: Int) = view.setPreloadPages(value)

  override fun setIndex(view: PhotoViewerView, index: Int) = view.setIndex(index)

  override fun resetZoom(view: PhotoViewerView) = view.resetZoom()

  override fun getExportedCustomDirectEventTypeConstants(): Map<String, Any> =
      PhotoViewerView.EVENT_NAMES.associate { (event, prop) ->
        event to mapOf("registrationName" to prop)
      }

  companion object {
    const val NAME = "PicwisePhotoViewer"
  }
}
