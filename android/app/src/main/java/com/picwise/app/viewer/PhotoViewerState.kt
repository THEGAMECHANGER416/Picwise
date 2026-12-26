package com.picwise.app.viewer

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.channels.Channel
import me.saket.telephoto.zoomable.ZoomableState

internal data class ViewerPhoto(val id: String, val uri: String, val label: String)

internal sealed interface ViewerCommand {
  data class SetIndex(val index: Int) : ViewerCommand
  data object ResetZoom : ViewerCommand
}

/** What the viewer reports back to JS. */
internal interface PhotoViewerEvents {
  fun onIndexChange(index: Int)
  fun onTap()
  fun onZoomChange(zoomed: Boolean)
  fun onSwipeUp()
  fun onDismiss()
}

/**
 * Props from JS as Compose state (writes recompose the viewer), plus the
 * command queue. Main thread only.
 */
internal class PhotoViewerState {
  var photos by mutableStateOf<List<ViewerPhoto>>(emptyList())
  /**
   * Page the pager starts on when (re)composed: the JS prop, then the last
   * settled page, so a recreated composition resumes where the user was.
   */
  var initialIndex = 0
  var preloadPages by mutableIntStateOf(1)

  /** The settled page's zoom (null while none is settled). */
  var currentZoom: ZoomableState? = null
  /** The settled page is zoomed: vertical swipes then belong to panning. */
  var zoomed by mutableStateOf(false)

  /** Buffered, so a command sent before the pager is composed still lands. */
  val commands = Channel<ViewerCommand>(capacity = 8, onBufferOverflow = BufferOverflow.DROP_OLDEST)
}
