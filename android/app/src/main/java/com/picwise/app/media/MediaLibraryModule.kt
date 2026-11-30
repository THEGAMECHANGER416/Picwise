package com.picwise.app.media

import android.app.Activity
import android.app.PendingIntent
import android.content.ContentResolver
import android.content.ContentUris
import android.content.Intent
import android.database.ContentObserver
import android.database.Cursor
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.BaseColumns
import android.provider.MediaStore
import android.provider.MediaStore.Images.ImageColumns
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.bridge.WritableMap
import com.facebook.react.common.LifecycleState
import com.picwise.app.specs.NativeMediaLibrarySpec
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException

/**
 * Photo library access via MediaStore (minSdk 30 / Android 11).
 *
 * Reads:
 * - All queries run on a dedicated background thread (never the JS thread).
 * - Pages use a keyset cursor on (DATE_ADDED desc, _ID desc) instead of OFFSET,
 *   so page N costs the same as page 1 even in 50k-photo libraries, and new
 *   photos arriving mid-scroll can't shift or duplicate items.
 * - With Android 14 partial ("Select photos") access, MediaStore returns only
 *   the user-selected items: no special handling needed.
 *
 * Writes (trash / delete):
 * - Scoped storage forbids deleting other apps' media directly; Android shows
 *   its own confirmation for a batch via MediaStore.create{Trash,Delete}Request.
 *   One dialog covers any number of photos. Trashed items are restorable for
 *   30 days, then purged by the OS.
 */
class MediaLibraryModule(context: ReactApplicationContext) : NativeMediaLibrarySpec(context) {

  private val executor: ExecutorService =
      Executors.newSingleThreadExecutor { runnable -> Thread(runnable, "picwise-media") }

  private val mainHandler = Handler(Looper.getMainLooper())

  /** Uptime of the first change in the current burst (0 = none pending). Main thread only. */
  private var burstStartedAt = 0L
  private val emitChange = Runnable {
    burstStartedAt = 0L
    emitOnLibraryChanged(System.currentTimeMillis().toDouble())
  }

  /**
   * Coalesces bursts (a burst shot, bulk import, batch delete) into one JS
   * event: trailing debounce, but never later than CHANGE_MAX_WAIT_MS after
   * the burst began, so a long stream (cloud restore) still refreshes the UI.
   */
  private val libraryObserver =
      object : ContentObserver(mainHandler) {
        override fun onChange(selfChange: Boolean) {
          val now = SystemClock.uptimeMillis()
          if (burstStartedAt == 0L) burstStartedAt = now
          val deadline = burstStartedAt + CHANGE_MAX_WAIT_MS
          mainHandler.removeCallbacks(emitChange)
          mainHandler.postDelayed(emitChange, minOf(CHANGE_DEBOUNCE_MS, deadline - now).coerceAtLeast(0L))
        }
      }

  private val collection: Uri = MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL)

  /** The single in-flight system confirmation (trash/delete), if any. Main thread only. */
  private var pendingWrite: Promise? = null

  private val activityListener =
      object : BaseActivityEventListener() {
        override fun onActivityResult(
            activity: Activity,
            requestCode: Int,
            resultCode: Int,
            data: Intent?,
        ) {
          if (requestCode != WRITE_REQUEST_CODE) return
          val promise = pendingWrite ?: return
          pendingWrite = null
          // RESULT_OK: the user confirmed and the system applied the change.
          promise.resolve(resultCode == Activity.RESULT_OK)
        }
      }

  override fun initialize() {
    super.initialize()
    reactApplicationContext.contentResolver.registerContentObserver(
        collection, true, libraryObserver)
    reactApplicationContext.addActivityEventListener(activityListener)
  }

  override fun invalidate() {
    reactApplicationContext.contentResolver.unregisterContentObserver(libraryObserver)
    reactApplicationContext.removeActivityEventListener(activityListener)
    mainHandler.removeCallbacks(emitChange)
    // pendingWrite is main-thread state; settle it there (invalidate may not be).
    UiThreadUtil.runOnUiThread {
      pendingWrite?.reject(E_DELETE, "Media module was torn down")
      pendingWrite = null
    }
    executor.shutdownNow()
    super.invalidate()
  }

  // ---------------------------------------------------------------- reads

  override fun getPhotos(limit: Double, cursor: String?, promise: Promise) =
      runAsync(promise) {
        val pageSize = limit.toInt().coerceIn(1, MAX_PAGE_SIZE)
        val after = cursor?.let(PageCursor::decode)

        val selection = after?.let { "($DATE_ADDED < ? OR ($DATE_ADDED = ? AND $ID < ?))" }
        val args =
            after?.let {
              arrayOf(it.dateAdded.toString(), it.dateAdded.toString(), it.id.toString())
            }

        val items = Arguments.createArray()
        var last: PageCursor? = null
        var count = 0

        query(PHOTO_PROJECTION, selection, args, SORT_ORDER, pageSize)?.use { c ->
          val columns = PhotoColumns(c)
          while (c.moveToNext()) {
            val id = c.getLong(columns.id)
            val dateAdded = c.getLong(columns.dateAdded)
            items.pushMap(readPhoto(c, columns, id, dateAdded))
            last = PageCursor(dateAdded, id)
            count++
          }
        }

        Arguments.createMap().apply {
          putArray("items", items)
          val next = last
          // A short page means MediaStore is exhausted.
          if (count == pageSize && next != null) putString("nextCursor", next.encode())
          else putNull("nextCursor")
        }
      }

  override fun getLibraryStats(promise: Promise) =
      runAsync(promise) {
        var count = 0
        var totalBytes = 0L
        // MediaStore rejects aggregate projections (SUM) for apps, so sum the
        // single SIZE column; the cursor already knows the row count.
        query(arrayOf(MediaStore.MediaColumns.SIZE), null, null, null, null)?.use { c ->
          count = c.count
          val sizeColumn = c.getColumnIndexOrThrow(MediaStore.MediaColumns.SIZE)
          while (c.moveToNext()) totalBytes += c.getLong(sizeColumn)
        }
        Arguments.createMap().apply {
          putDouble("count", count.toDouble())
          putDouble("totalBytes", totalBytes.toDouble())
        }
      }

  // --------------------------------------------------------------- writes

  override fun trashPhotos(ids: ReadableArray, promise: Promise) =
      launchWriteRequest(ids, promise) { resolver, uris ->
        MediaStore.createTrashRequest(resolver, uris, true)
      }

  override fun deletePhotos(ids: ReadableArray, promise: Promise) =
      launchWriteRequest(ids, promise) { resolver, uris ->
        MediaStore.createDeleteRequest(resolver, uris)
      }

  /**
   * Shows the system confirmation for [ids]; the promise settles in
   * [activityListener] once the user answers. Only one request at a time.
   */
  private fun launchWriteRequest(
      ids: ReadableArray,
      promise: Promise,
      buildRequest: (ContentResolver, List<Uri>) -> PendingIntent,
  ) {
    val parsed = (0 until ids.size()).map { ids.getString(it)?.toLongOrNull() }
    if (parsed.isEmpty()) {
      promise.resolve(false)
      return
    }
    // All-or-nothing: JS removes every id it sent once this resolves true.
    if (parsed.any { it == null }) {
      promise.reject(E_DELETE, "Invalid photo id")
      return
    }
    val uris = parsed.map { ContentUris.withAppendedId(collection, it!!) }

    UiThreadUtil.runOnUiThread {
      val activity = reactApplicationContext.currentActivity
      // While the system dialog is up our activity is paused. If we're
      // resumed yet a request is still pending, its result was lost (e.g. a
      // context reload swallowed onActivityResult): settle it as cancelled
      // instead of reporting "busy" forever.
      if (pendingWrite != null &&
          reactApplicationContext.lifecycleState == LifecycleState.RESUMED) {
        pendingWrite?.resolve(false)
        pendingWrite = null
      }
      when {
        activity == null -> promise.reject(E_NO_ACTIVITY, "No foreground activity")
        pendingWrite != null -> promise.reject(E_BUSY, "Another delete is awaiting confirmation")
        else ->
            try {
              val request = buildRequest(reactApplicationContext.contentResolver, uris)
              pendingWrite = promise
              activity.startIntentSenderForResult(
                  request.intentSender, WRITE_REQUEST_CODE, null, 0, 0, 0)
            } catch (e: Exception) {
              pendingWrite = null
              promise.reject(E_DELETE, e.message ?: "Could not start delete request", e)
            }
      }
    }
  }

  // -------------------------------------------------------------- helpers

  private fun readPhoto(c: Cursor, col: PhotoColumns, id: Long, dateAdded: Long): WritableMap {
    val rotated = c.getInt(col.orientation).let { it == 90 || it == 270 }
    val rawWidth = c.getInt(col.width)
    val rawHeight = c.getInt(col.height)
    val dateTaken = c.getLong(col.dateTaken)

    return Arguments.createMap().apply {
      putString("id", id.toString())
      putString("uri", ContentUris.withAppendedId(collection, id).toString())
      // Report display dimensions (EXIF-rotated), which is what layout needs.
      putDouble("width", (if (rotated) rawHeight else rawWidth).toDouble())
      putDouble("height", (if (rotated) rawWidth else rawHeight).toDouble())
      putDouble("sizeBytes", c.getLong(col.size).toDouble())
      putDouble("takenAt", (if (dateTaken > 0) dateTaken else dateAdded * 1000).toDouble())
      putString("mimeType", c.getString(col.mimeType) ?: "image/*")
      putString("bucket", c.getString(col.bucket) ?: "")
      putString("name", c.getString(col.name) ?: "")
    }
  }

  private fun query(
      projection: Array<String>,
      selection: String?,
      args: Array<String>?,
      sortOrder: String?,
      limit: Int?,
  ): Cursor? {
    // Structured query args (API 30+); "LIMIT" inside sortOrder is rejected.
    val queryArgs =
        Bundle().apply {
          selection?.let { putString(ContentResolver.QUERY_ARG_SQL_SELECTION, it) }
          args?.let { putStringArray(ContentResolver.QUERY_ARG_SQL_SELECTION_ARGS, it) }
          sortOrder?.let { putString(ContentResolver.QUERY_ARG_SQL_SORT_ORDER, it) }
          limit?.let { putInt(ContentResolver.QUERY_ARG_LIMIT, it) }
        }
    return reactApplicationContext.contentResolver.query(collection, projection, queryArgs, null)
  }

  /** Runs [block] on the media thread and settles [promise] with stable error codes. */
  private fun runAsync(promise: Promise, block: () -> Any?) {
    try {
      executor.execute {
        try {
          promise.resolve(block())
        } catch (e: SecurityException) {
          promise.reject(E_PERMISSION, "Photo library permission not granted", e)
        } catch (e: Exception) {
          promise.reject(E_QUERY, e.message ?: "MediaStore query failed", e)
        }
      }
    } catch (e: RejectedExecutionException) {
      promise.reject(E_QUERY, "Media module is shutting down", e)
    }
  }

  /** Column indexes resolved once per query, not per row. */
  private class PhotoColumns(c: Cursor) {
    val id = c.getColumnIndexOrThrow(ID)
    val dateAdded = c.getColumnIndexOrThrow(DATE_ADDED)
    val dateTaken = c.getColumnIndexOrThrow(MediaStore.MediaColumns.DATE_TAKEN)
    val width = c.getColumnIndexOrThrow(MediaStore.MediaColumns.WIDTH)
    val height = c.getColumnIndexOrThrow(MediaStore.MediaColumns.HEIGHT)
    val orientation = c.getColumnIndexOrThrow(MediaStore.MediaColumns.ORIENTATION)
    val size = c.getColumnIndexOrThrow(MediaStore.MediaColumns.SIZE)
    val mimeType = c.getColumnIndexOrThrow(MediaStore.MediaColumns.MIME_TYPE)
    val bucket = c.getColumnIndexOrThrow(ImageColumns.BUCKET_DISPLAY_NAME)
    val name = c.getColumnIndexOrThrow(MediaStore.MediaColumns.DISPLAY_NAME)
  }

  /**
   * Opaque to JS ("<dateAddedSeconds>:<id>"); only this class reads it.
   * Assumes DATE_ADDED is non-null, which MediaProvider guarantees for every
   * row it indexes. Order is "recently added" (what system galleries call
   * Recents), not capture date.
   */
  private data class PageCursor(val dateAdded: Long, val id: Long) {
    fun encode(): String = "$dateAdded:$id"

    companion object {
      fun decode(raw: String): PageCursor {
        val parts = raw.split(':')
        require(parts.size == 2) { "Malformed cursor" }
        return PageCursor(parts[0].toLong(), parts[1].toLong())
      }
    }
  }

  private companion object {
    const val ID = BaseColumns._ID
    const val DATE_ADDED = MediaStore.MediaColumns.DATE_ADDED
    const val SORT_ORDER = "$DATE_ADDED DESC, $ID DESC"
    const val MAX_PAGE_SIZE = 500
    const val CHANGE_DEBOUNCE_MS = 500L
    const val CHANGE_MAX_WAIT_MS = 2_000L
    /** Arbitrary but unique within this app's activity results. */
    const val WRITE_REQUEST_CODE = 0x9C17
    const val E_PERMISSION = "E_PERMISSION"
    const val E_QUERY = "E_QUERY"
    const val E_DELETE = "E_DELETE"
    const val E_BUSY = "E_BUSY"
    const val E_NO_ACTIVITY = "E_NO_ACTIVITY"

    val PHOTO_PROJECTION =
        arrayOf(
            ID,
            DATE_ADDED,
            MediaStore.MediaColumns.DATE_TAKEN,
            MediaStore.MediaColumns.WIDTH,
            MediaStore.MediaColumns.HEIGHT,
            MediaStore.MediaColumns.ORIENTATION,
            MediaStore.MediaColumns.SIZE,
            MediaStore.MediaColumns.MIME_TYPE,
            ImageColumns.BUCKET_DISPLAY_NAME,
            MediaStore.MediaColumns.DISPLAY_NAME,
        )
  }
}
