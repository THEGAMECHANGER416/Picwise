package com.picwise.app.media

import android.app.Activity
import android.app.PendingIntent
import android.content.ContentResolver
import android.content.ContentUris
import android.content.Intent
import android.database.ContentObserver
import android.database.Cursor
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ImageDecoder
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
import java.io.File
import java.io.FileOutputStream
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException
import kotlin.math.max
import kotlin.math.roundToInt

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
      runAsync(promise) { queryPage(null, limit, cursor) }

  override fun getPhotosInRange(
      startMs: Double,
      endMs: Double,
      limit: Double,
      cursor: String?,
      promise: Promise,
  ) = runAsync(promise) { queryPage(TakenRange(startMs.toLong(), endMs.toLong()), limit, cursor) }

  /**
   * One keyset page, optionally limited to photos taken in [range]. "Taken"
   * is DATE_TAKEN, or DATE_ADDED when there is none: the same rule as
   * `takenAt` in [readPhoto], so a photo is always in the month JS expects.
   */
  private fun queryPage(range: TakenRange?, limit: Double, cursor: String?): WritableMap {
    val pageSize = limit.toInt().coerceIn(1, MAX_PAGE_SIZE)
    val after = cursor?.let(PageCursor::decode)

    val clauses = mutableListOf<String>()
    val args = mutableListOf<String>()
    if (range != null) {
      clauses +=
          "(($DATE_TAKEN >= ? AND $DATE_TAKEN < ?) OR " +
              "(($DATE_TAKEN IS NULL OR $DATE_TAKEN <= 0) AND $DATE_ADDED >= ? AND $DATE_ADDED < ?))"
      args += range.startMs.toString()
      args += range.endMs.toString()
      // DATE_ADDED is in seconds: round the bounds up so [start, end) holds.
      args += Math.floorDiv(range.startMs + 999, 1000L).toString()
      args += Math.floorDiv(range.endMs + 999, 1000L).toString()
    }
    if (after != null) {
      clauses += "($DATE_ADDED < ? OR ($DATE_ADDED = ? AND $ID < ?))"
      args += after.dateAdded.toString()
      args += after.dateAdded.toString()
      args += after.id.toString()
    }
    val selection = clauses.takeIf { it.isNotEmpty() }?.joinToString(" AND ")

    val items = Arguments.createArray()
    var last: PageCursor? = null
    var count = 0

    query(PHOTO_PROJECTION, selection, args.takeIf { it.isNotEmpty() }?.toTypedArray(), SORT_ORDER, pageSize)
        ?.use { c ->
          val columns = PhotoColumns(c)
          while (c.moveToNext()) {
            val id = c.getLong(columns.id)
            val dateAdded = c.getLong(columns.dateAdded)
            items.pushMap(readPhoto(c, columns, id, dateAdded))
            last = PageCursor(dateAdded, id)
            count++
          }
        }

    return Arguments.createMap().apply {
      putArray("items", items)
      val next = last
      // A short page means MediaStore is exhausted.
      if (count == pageSize && next != null) putString("nextCursor", next.encode())
      else putNull("nextCursor")
    }
  }

  /**
   * Groups every photo by the calendar month it was taken in (device time
   * zone), reading only the date and size columns.
   */
  override fun getMonthSummaries(promise: Promise) =
      runAsync(promise) {
        val counts = HashMap<Int, Int>()
        val bytes = HashMap<Int, Long>()
        val calendar = Calendar.getInstance(TimeZone.getDefault())
        query(arrayOf(DATE_TAKEN, DATE_ADDED, MediaStore.MediaColumns.SIZE), null, null, null, null)
            ?.use { c ->
              val takenColumn = c.getColumnIndexOrThrow(DATE_TAKEN)
              val addedColumn = c.getColumnIndexOrThrow(DATE_ADDED)
              val sizeColumn = c.getColumnIndexOrThrow(MediaStore.MediaColumns.SIZE)
              while (c.moveToNext()) {
                val taken = c.getLong(takenColumn)
                calendar.timeInMillis = if (taken > 0) taken else c.getLong(addedColumn) * 1000
                val key = calendar.get(Calendar.YEAR) * 100 + calendar.get(Calendar.MONTH) + 1
                counts[key] = (counts[key] ?: 0) + 1
                bytes[key] = (bytes[key] ?: 0L) + c.getLong(sizeColumn)
              }
            }
        Arguments.createArray().apply {
          counts.keys.sortedDescending().forEach { key ->
            pushMap(
                Arguments.createMap().apply {
                  putString("month", "%04d-%02d".format(Locale.ROOT, key / 100, key % 100))
                  putDouble("count", (counts[key] ?: 0).toDouble())
                  putDouble("totalBytes", (bytes[key] ?: 0L).toDouble())
                })
          }
        }
      }

  override fun filterExistingPhotos(ids: ReadableArray, promise: Promise) =
      runAsync(promise) {
        val wanted = (0 until ids.size()).mapNotNull { ids.getString(it)?.toLongOrNull() }
        val found = Arguments.createArray()
        // Chunked: SQLite caps the number of bound parameters.
        wanted.chunked(EXISTS_CHUNK).forEach { chunk ->
          val placeholders = chunk.joinToString(",") { "?" }
          query(arrayOf(ID), "$ID IN ($placeholders)", chunk.map { it.toString() }.toTypedArray(), null, null)
              ?.use { c ->
                val idColumn = c.getColumnIndexOrThrow(ID)
                while (c.moveToNext()) found.pushString(c.getLong(idColumn).toString())
              }
        }
        found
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

  // ------------------------------------------------------------- analysis

  /**
   * Decodes the photo with ImageDecoder (applies EXIF rotation, reads HEIC on
   * devices that support it) straight at the target size, so a 50 MP photo
   * never lands in memory at full resolution. Transparent images are flattened
   * onto white: JPEG has no alpha and would otherwise turn it black.
   */
  override fun exportPhotoForAnalysis(id: String, maxDimension: Double, promise: Promise) {
    val photoId = id.toLongOrNull()
    if (photoId == null) {
      promise.reject(E_EXPORT, "Invalid photo id")
      return
    }
    runAsync(promise, E_EXPORT) {
      val limit = maxDimension.toInt().coerceIn(MIN_EXPORT_DIMENSION, MAX_EXPORT_DIMENSION)
      val source =
          ImageDecoder.createSource(
              reactApplicationContext.contentResolver,
              ContentUris.withAppendedId(collection, photoId))
      val decoded =
          ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
            // Software bitmap: it is drawn and compressed below.
            decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
            val width = info.size.width
            val height = info.size.height
            val scale = limit.toFloat() / max(width, height)
            if (scale < 1f) {
              decoder.setTargetSize(
                  (width * scale).roundToInt().coerceAtLeast(1),
                  (height * scale).roundToInt().coerceAtLeast(1))
            }
          }
      val bitmap = if (decoded.hasAlpha()) flattenOntoWhite(decoded) else decoded

      val dir = analysisDir()
      pruneStaleAnalysisFiles(dir)
      val file = File.createTempFile("photo-$photoId-", ".jpg", dir)
      try {
        FileOutputStream(file).use { out ->
          check(bitmap.compress(Bitmap.CompressFormat.JPEG, EXPORT_JPEG_QUALITY, out)) {
            "JPEG encoding failed"
          }
        }
      } catch (e: Exception) {
        file.delete()
        throw e
      } finally {
        bitmap.recycle()
      }
      file.absolutePath
    }
  }

  override fun deleteAnalysisFile(path: String, promise: Promise) =
      runAsync(promise, E_EXPORT) {
        val file = File(path).canonicalFile
        // Only files this module created; never an arbitrary path from JS.
        if (file.parentFile == analysisDir().canonicalFile) file.delete()
        null
      }

  private fun analysisDir(): File =
      File(reactApplicationContext.cacheDir, ANALYSIS_DIR).apply { mkdirs() }

  /** Leftovers from a run the app didn't finish (killed mid-analysis). */
  private fun pruneStaleAnalysisFiles(dir: File) {
    val cutoff = System.currentTimeMillis() - STALE_ANALYSIS_FILE_MS
    dir.listFiles()?.forEach { if (it.lastModified() < cutoff) it.delete() }
  }

  private fun flattenOntoWhite(source: Bitmap): Bitmap {
    val flat = Bitmap.createBitmap(source.width, source.height, Bitmap.Config.ARGB_8888)
    Canvas(flat).apply {
      drawColor(Color.WHITE)
      drawBitmap(source, 0f, 0f, null)
    }
    source.recycle()
    return flat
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

  /**
   * Runs [block] on the media thread and settles [promise] with stable error
   * codes: E_PERMISSION, else [errorCode].
   */
  private fun runAsync(promise: Promise, errorCode: String = E_QUERY, block: () -> Any?) {
    try {
      executor.execute {
        try {
          promise.resolve(block())
        } catch (e: SecurityException) {
          promise.reject(E_PERMISSION, "Photo library permission not granted", e)
        } catch (e: Exception) {
          promise.reject(errorCode, e.message ?: "Media operation failed", e)
        }
      }
    } catch (e: RejectedExecutionException) {
      promise.reject(errorCode, "Media module is shutting down", e)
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
  private data class TakenRange(val startMs: Long, val endMs: Long)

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
    const val DATE_TAKEN = MediaStore.MediaColumns.DATE_TAKEN
    const val SORT_ORDER = "$DATE_ADDED DESC, $ID DESC"
    const val EXISTS_CHUNK = 500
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
    const val E_EXPORT = "E_EXPORT"
    const val ANALYSIS_DIR = "analysis"
    const val MIN_EXPORT_DIMENSION = 64
    const val MAX_EXPORT_DIMENSION = 4096
    const val EXPORT_JPEG_QUALITY = 90
    const val STALE_ANALYSIS_FILE_MS = 60 * 60 * 1000L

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
