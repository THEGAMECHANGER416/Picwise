package com.picwise.app.viewer

import android.net.Uri
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.SnapSpec
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import com.bumptech.glide.load.resource.bitmap.DownsampleStrategy
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.launch
import me.saket.telephoto.zoomable.ZoomSpec
import me.saket.telephoto.zoomable.glide.ZoomableGlideImage
import me.saket.telephoto.zoomable.rememberZoomableImageState
import me.saket.telephoto.zoomable.rememberZoomableState

/** Pull down at least this far (or flick down) to close the viewer. */
private val DISMISS_DISTANCE = 120.dp
/** Pull up at least this far (or flick up) to open the details panel. */
private val SWIPE_UP_DISTANCE = 64.dp
/** Flick speed that completes either vertical gesture from any distance. */
private val FLICK_VELOCITY = 800.dp // per second
/** If a dismiss didn't close the viewer after this long, re-centre the photo. */
private const val DISMISS_FALLBACK_MS = 800L
/** Upward pulls move the photo less than the finger (the panel is the goal). */
private const val SWIPE_UP_RESISTANCE = 0.35f
/** Deepest zoom, as a multiple of the fitted photo. */
private const val MAX_ZOOM = 5f
/** Zoom fraction (0 = fit … 1 = max) above which the photo counts as zoomed. */
private const val ZOOMED_FRACTION = 0.01f

/**
 * The viewer UI. All motion is library code:
 * - paging: Compose's HorizontalPager (system fling/snap physics; fast,
 *   interrupted swipes behave like the system gallery);
 * - zoom: Telephoto (pinch, double tap, pan with fling; when a zoomed photo
 *   is panned to its edge, further panning moves the pager);
 * - vertical swipes at 1×: Compose's `draggable` (only thresholds here).
 *
 * Pages are keyed by photo id, so when photos are inserted or removed around
 * the current one, the pager stays on the same photo.
 */
@Composable
internal fun PhotoViewerContent(state: PhotoViewerState, events: PhotoViewerEvents) {
  val photos = state.photos
  if (photos.isEmpty()) return

  val pagerState =
      rememberPagerState(initialPage = state.initialIndex.coerceIn(0, photos.lastIndex)) {
        state.photos.size
      }
  val scope = rememberCoroutineScope()
  val density = LocalDensity.current

  // Settled page → JS (also fires when the list shifts under the pager).
  LaunchedEffect(pagerState) {
    snapshotFlow { pagerState.settledPage }
        .distinctUntilChanged()
        .collect { events.onIndexChange(it) }
  }

  // Commands from JS.
  LaunchedEffect(pagerState) {
    for (command in state.commands) {
      when (command) {
        is ViewerCommand.SetIndex ->
            if (state.photos.isNotEmpty()) {
              pagerState.scrollToPage(command.index.coerceIn(0, state.photos.lastIndex))
            }
        ViewerCommand.ResetZoom -> state.currentZoom?.resetZoom()
      }
    }
  }

  // ---- vertical swipes (1× only) -------------------------------------------
  // Finger offset, written synchronously on every drag event (only the
  // graphics layer reads it, so dragging never recomposes). On release it
  // springs back to 0; a new drag cancels that spring and continues from
  // wherever the photo is, so the offset can never get stuck.
  var dragY by remember { mutableFloatStateOf(0f) }
  var springBack by remember { mutableStateOf<Job?>(null) }
  val dismissPx = with(density) { DISMISS_DISTANCE.toPx() }
  val swipeUpPx = with(density) { SWIPE_UP_DISTANCE.toPx() }
  val flickPx = with(density) { FLICK_VELOCITY.toPx() }
  val dragState = rememberDraggableState { delta -> dragY += delta }

  Box(
      modifier =
          Modifier.fillMaxSize()
              .draggable(
                  state = dragState,
                  orientation = Orientation.Vertical,
                  enabled = !state.zoomed,
                  onDragStarted = { springBack?.cancel() },
                  onDragStopped = { velocity ->
                    val y = dragY
                    val dismiss = y > 0 && (y >= dismissPx || velocity >= flickPx)
                    if (dismiss) {
                      events.onDismiss()
                    } else if (y < 0 && (-y >= swipeUpPx || velocity <= -flickPx)) {
                      events.onSwipeUp()
                    }
                    springBack =
                        scope.launch {
                          // Closing: the photo stays where it was let go while
                          // the screen leaves (springing back would pop it to
                          // the centre mid-transition). Leaving disposes this
                          // composition, cancelling the fallback below.
                          if (dismiss) delay(DISMISS_FALLBACK_MS)
                          animate(dragY, 0f) { value, _ -> dragY = value }
                        }
                  },
              )
              .graphicsLayer {
                val y = dragY
                translationY = if (y < 0) y * SWIPE_UP_RESISTANCE else y
              },
  ) {
    HorizontalPager(
        state = pagerState,
        key = { page -> state.photos[page].id },
        beyondViewportPageCount = state.preloadPages,
        modifier = Modifier.fillMaxSize(),
    ) { page ->
      val photo = state.photos[page]
      val zoomState =
          rememberZoomableImageState(
              rememberZoomableState(zoomSpec = ZoomSpec(maxZoomFactor = MAX_ZOOM)))
      val isCurrent = pagerState.settledPage == page

      if (isCurrent) {
        // The settled page owns "zoomed" and answers resetZoom.
        DisposableEffect(zoomState) {
          state.currentZoom = zoomState.zoomableState
          onDispose {
            if (state.currentZoom === zoomState.zoomableState) state.currentZoom = null
          }
        }
        LaunchedEffect(zoomState) {
          snapshotFlow { (zoomState.zoomableState.zoomFraction ?: 0f) > ZOOMED_FRACTION }
              .distinctUntilChanged()
              .collect { zoomed ->
                state.zoomed = zoomed
                events.onZoomChange(zoomed)
              }
        }
      } else {
        // Off-screen pages come back at 1×, like system galleries.
        LaunchedEffect(Unit) { zoomState.zoomableState.resetZoom(animationSpec = SnapSpec()) }
      }

      ZoomableGlideImage(
          model = remember(photo.uri) { Uri.parse(photo.uri) },
          contentDescription = photo.label,
          state = zoomState,
          modifier = Modifier.fillMaxSize(),
          onClick = { events.onTap() },
      ) { request ->
        // Glide's default downsampling keeps both sides at least as large as
        // the viewport, so a panorama decodes at e.g. 5571x2800 and stalls a
        // frame while that texture uploads. Fit inside the viewport instead;
        // zoomed-in detail comes from Telephoto's sub-sampled tiles.
        request.downsample(DownsampleStrategy.FIT_CENTER)
      }
    }
  }
}
