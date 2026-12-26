package com.picwise.app.viewer

import android.annotation.SuppressLint
import android.widget.FrameLayout
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.ViewCompositionStrategy
import androidx.lifecycle.LifecycleOwner
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.events.Event

/**
 * Native photo pager hosted in React Native (component: PicwisePhotoViewer,
 * spec: src/native/specs/PhotoViewerNativeComponent.ts). The UI is Compose
 * (PhotoViewerContent); this view only bridges props, commands and events.
 */
@SuppressLint("ViewConstructor")
class PhotoViewerView(private val reactContext: ThemedReactContext) :
    FrameLayout(reactContext), PhotoViewerEvents {

  internal val state = PhotoViewerState()

  /** React Native dropped this view (see dispose()). */
  private var dropped = false

  // Fabric measures a new view before attaching it to a window, and a
  // ComposeView can't be measured until it has one (it needs the window's
  // recomposer), so the ComposeView joins on the first attach.
  private var composeView: ComposeView? = null

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    if (composeView == null) {
      composeView =
          ComposeView(reactContext).also {
            // The composition (pages, zoom, loaded images, drag offset) is
            // released only when this view is gone for good: after React
            // Native dropped it AND it left the window (see dispose()), or
            // with the activity. Not on a mere move, and not while a screen
            // transition is still drawing it.
            it.setViewCompositionStrategy(
                (reactContext.currentActivity as? LifecycleOwner)?.let { owner ->
                  ViewCompositionStrategy.DisposeOnLifecycleDestroyed(owner)
                } ?: ViewCompositionStrategy.DisposeOnDetachedFromWindow)
            it.setContent { PhotoViewerContent(state, this) }
            addView(it, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
          }
    }
  }

  /**
   * React Native dropped this view. On a screen pop that happens at the
   * *start* of the exit transition, while Android keeps drawing the view
   * until the transition ends; disposing now would redraw the photo without
   * its state (e.g. snapping a swiped-down photo back to the centre). So
   * release only once the view has actually left the window.
   */
  fun dispose() {
    dropped = true
    if (!isAttachedToWindow) composeView?.disposeComposition()
  }

  override fun onDetachedFromWindow() {
    super.onDetachedFromWindow()
    if (dropped) composeView?.disposeComposition()
  }

  // ---- props / commands -------------------------------------------------------

  fun setPhotos(value: ReadableArray?) {
    val list = ArrayList<ViewerPhoto>(value?.size() ?: 0)
    if (value != null) {
      for (i in 0 until value.size()) {
        val item = value.getMap(i) ?: continue
        list +=
            ViewerPhoto(
                id = item.getString("id") ?: continue,
                uri = item.getString("uri") ?: continue,
                label = item.getString("label") ?: "",
            )
      }
    }
    // Same list again (e.g. a re-sent prop): don't recompose the pager.
    if (list != state.photos) state.photos = list
  }

  fun setInitialIndex(value: Int) {
    state.initialIndex = value
  }

  fun setPreloadPages(value: Int) {
    state.preloadPages = value.coerceAtLeast(0)
  }

  fun setIndex(index: Int) {
    state.commands.trySend(ViewerCommand.SetIndex(index))
  }

  fun resetZoom() {
    state.commands.trySend(ViewerCommand.ResetZoom)
  }

  // ---- events -----------------------------------------------------------------

  override fun onIndexChange(index: Int) {
    state.initialIndex = index
    emit("topIndexChange", Arguments.createMap().apply { putInt("index", index) })
  }

  override fun onTap() = emit("topPhotoTap")

  override fun onZoomChange(zoomed: Boolean) =
      emit("topZoomChange", Arguments.createMap().apply { putBoolean("zoomed", zoomed) })

  override fun onSwipeUp() = emit("topSwipeUp")

  override fun onDismiss() = emit("topDismiss")

  private fun emit(name: String, data: WritableMap = Arguments.createMap()) {
    val dispatcher = UIManagerHelper.getEventDispatcher(reactContext) ?: return
    dispatcher.dispatchEvent(
        ViewerEvent(UIManagerHelper.getSurfaceId(reactContext), id, name, data))
  }

  private class ViewerEvent(
      surfaceId: Int,
      viewId: Int,
      private val name: String,
      private val data: WritableMap,
  ) : Event<ViewerEvent>(surfaceId, viewId) {
    override fun getEventName() = name

    override fun getEventData() = data

    // Every tap / index change matters; never merge them.
    override fun canCoalesce() = false
  }

  // ---- layout -----------------------------------------------------------------

  // React Native lays out native views itself and ignores requestLayout() from
  // their children, so Compose's own layout requests must be honoured here.
  private val measureAndLayout = Runnable {
    measure(
        MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY),
        MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY),
    )
    layout(left, top, right, bottom)
  }

  override fun requestLayout() {
    super.requestLayout()
    post(measureAndLayout)
  }

  companion object {
    /** Direct events, as the JS spec names them (top + capitalised name). */
    val EVENT_NAMES =
        listOf(
            "topIndexChange" to "onIndexChange",
            "topPhotoTap" to "onPhotoTap",
            "topZoomChange" to "onZoomChange",
            "topSwipeUp" to "onSwipeUp",
            "topDismiss" to "onDismiss",
        )
  }
}
