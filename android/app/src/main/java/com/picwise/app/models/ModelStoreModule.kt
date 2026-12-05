package com.picwise.app.models

import android.app.DownloadManager
import android.content.Context
import android.net.ConnectivityManager
import android.net.Uri
import android.os.StatFs
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.WritableMap
import com.picwise.app.specs.NativeModelStoreSpec
import java.io.File
import java.io.FileInputStream
import java.security.MessageDigest
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.atomic.AtomicBoolean
import org.json.JSONObject

/**
 * Downloads the on-device AI model with Android's DownloadManager.
 *
 * - The system service does the transfer: it survives the app being closed or
 *   killed, retries, resumes after network loss, and shows a notification.
 * - Files land in the app's external files dir (`<…>/Android/data/<pkg>/files/models`):
 *   private to the app on Android 11+, no storage permission, removed on uninstall.
 *   Each file downloads to `<name>.part` and is renamed only after its SHA-256
 *   matches, so a final name always means a complete, verified file.
 * - The download ids are kept in SharedPreferences, so status survives restarts.
 *   The manifest (names, URLs, hashes, sizes) comes from JS on every call.
 *
 * Status is polled by JS (DownloadManager has no progress callbacks).
 */
class ModelStoreModule(context: ReactApplicationContext) : NativeModelStoreSpec(context) {

  /** Serializes state changes (status, start, cancel, delete). */
  private val executor: ExecutorService =
      Executors.newSingleThreadExecutor { runnable -> Thread(runnable, "picwise-models") }

  /** Hashing a gigabyte takes seconds; it must not block status polls. */
  private val verifier: ExecutorService =
      Executors.newSingleThreadExecutor { runnable -> Thread(runnable, "picwise-models-verify") }

  private val verifying = AtomicBoolean(false)

  private val downloadManager: DownloadManager
    get() = reactApplicationContext.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager

  private val prefs
    get() = reactApplicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  override fun invalidate() {
    executor.shutdownNow()
    // A verification in flight is simply redone on the next status check.
    verifier.shutdownNow()
    super.invalidate()
  }

  // ------------------------------------------------------------------ API

  override fun getStatus(files: ReadableArray, promise: Promise) =
      runAsync(promise) { readStatus(parseFiles(files)) }

  override fun startDownload(files: ReadableArray, promise: Promise) =
      runAsync(promise) {
        val manifest = parseFiles(files)
        if (loadDownloadIds().isNotEmpty() || verifying.get()) return@runAsync null

        val dir = modelsDir()
        val missing = manifest.filter { !isComplete(dir, it) }
        if (missing.isEmpty()) return@runAsync null

        val needed = missing.sumOf { it.sizeBytes }
        val available = StatFs(dir.path).availableBytes
        if (available < needed + needed / 10) {
          throw ModelStoreException(E_NO_SPACE, "Needs $needed bytes, $available available")
        }

        prefs.edit().remove(KEY_FAILURE).apply()
        val ids = JSONObject()
        try {
          for (file in missing) {
            partFile(dir, file).delete() // DownloadManager renames instead of overwriting
            val request =
                DownloadManager.Request(Uri.parse(file.url))
                    .setTitle(NOTIFICATION_TITLE)
                    .setDescription(file.fileName)
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                    .setAllowedOverMetered(true)
                    .setAllowedOverRoaming(false)
                    .setDestinationInExternalFilesDir(
                        reactApplicationContext, null, "$MODELS_DIR/${file.fileName}$PART_SUFFIX")
            ids.put(file.fileName, downloadManager.enqueue(request))
          }
        } catch (e: Exception) {
          // All or nothing: never leave half the files queued.
          removeDownloads(ids.toIdMap().values)
          throw ModelStoreException(E_DOWNLOAD, e.message ?: "Could not start the download", e)
        }
        saveDownloadIds(ids)
        null
      }

  override fun cancelDownload(promise: Promise) =
      runAsync(promise) {
        cancelActive()
        null
      }

  override fun deleteModel(promise: Promise) =
      runAsync(promise) {
        cancelActive()
        prefs.edit().remove(KEY_FAILURE).apply()
        modelsDir().listFiles()?.forEach { it.delete() }
        null
      }

  override fun isActiveNetworkMetered(promise: Promise) {
    val connectivity =
        reactApplicationContext.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    promise.resolve(connectivity.isActiveNetworkMetered)
  }

  // --------------------------------------------------------------- status

  private fun readStatus(manifest: List<ModelFile>): WritableMap {
    val dir = modelsDir()
    val total = manifest.sumOf { it.sizeBytes }
    dropOutdated(dir, manifest)

    if (manifest.all { isComplete(dir, it) }) {
      return status(STATE_READY, total, total, directory = dir.absolutePath)
    }
    if (verifying.get()) {
      return status(STATE_VERIFYING, total, total)
    }
    prefs.getString(KEY_FAILURE, null)?.let { code ->
      return status(STATE_FAILED, 0, total, errorCode = code)
    }

    val ids = loadDownloadIds()
    if (ids.isEmpty()) {
      return status(STATE_ABSENT, 0, total)
    }

    // Files finished before this download (e.g. the model, when only the
    // projector was missing) count as downloaded.
    var downloaded = manifest.filter { it.fileName !in ids && isComplete(dir, it) }.sumOf { it.sizeBytes }
    var allSuccessful = true
    var waitingForNetwork = false
    val found = mutableSetOf<Long>()

    downloadManager.query(DownloadManager.Query().setFilterById(*ids.values.toLongArray()))?.use { c ->
      val idColumn = c.getColumnIndexOrThrow(DownloadManager.COLUMN_ID)
      val statusColumn = c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)
      val reasonColumn = c.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON)
      val bytesColumn = c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)
      while (c.moveToNext()) {
        found += c.getLong(idColumn)
        downloaded += c.getLong(bytesColumn).coerceAtLeast(0)
        when (c.getInt(statusColumn)) {
          DownloadManager.STATUS_SUCCESSFUL -> Unit
          DownloadManager.STATUS_FAILED -> {
            val reason = c.getInt(reasonColumn)
            return fail(
                ids.values,
                if (reason == DownloadManager.ERROR_INSUFFICIENT_SPACE) E_NO_SPACE else E_DOWNLOAD,
                total)
          }
          DownloadManager.STATUS_PAUSED -> {
            allSuccessful = false
            val reason = c.getInt(reasonColumn)
            if (reason == DownloadManager.PAUSED_WAITING_FOR_NETWORK ||
                reason == DownloadManager.PAUSED_QUEUED_FOR_WIFI) {
              waitingForNetwork = true
            }
          }
          else -> allSuccessful = false
        }
      }
    }

    // Cancelled from the notification (or cleared by the system): start over.
    if (found.size != ids.size) {
      cancelActive()
      return status(STATE_ABSENT, 0, total)
    }
    if (allSuccessful) {
      startVerification(manifest, ids)
      return status(STATE_VERIFYING, total, total)
    }
    return status(
        STATE_DOWNLOADING,
        downloaded.coerceAtMost(total),
        total,
        waitingForNetwork = waitingForNetwork)
  }

  /**
   * Hashes every downloaded file, then renames them (or fails the whole download).
   *
   * Hashing runs off the models thread, so a cancel or delete can run meanwhile
   * and remove the files being checked. The outcome is therefore only applied
   * (on the models thread, after any such cancel) if [ids] is still the tracked
   * download; otherwise it is dropped, so a stopped download reads as absent,
   * not as failed.
   */
  private fun startVerification(manifest: List<ModelFile>, ids: Map<String, Long>) {
    if (!verifying.compareAndSet(false, true)) return
    /** Runs [outcome] on the models thread if the download wasn't stopped meanwhile. */
    fun settle(outcome: () -> Unit) {
      try {
        executor.execute {
          try {
            if (loadDownloadIds() == ids) outcome()
          } catch (e: Exception) {
            fail(ids.values, E_STORAGE, 0)
          } finally {
            verifying.set(false)
          }
        }
      } catch (_: RejectedExecutionException) {
        verifying.set(false)
      }
    }
    try {
      verifier.execute {
        val pending = manifest.filter { it.fileName in ids }
        // The directory if every file matches its hash, else null.
        val verifiedDir =
            try {
              modelsDir().takeIf { dir ->
                pending.all { sha256(partFile(dir, it)) == it.sha256.lowercase() }
              }
            } catch (e: Exception) {
              null // unreadable file: drop it and let the user retry
            }
        settle {
          val dir = verifiedDir
          if (dir == null) {
            fail(ids.values, E_CHECKSUM, 0)
          } else {
            pending.forEach { file ->
              val target = File(dir, file.fileName)
              target.delete()
              check(partFile(dir, file).renameTo(target)) { "Could not move ${file.fileName}" }
            }
            // The tracked .part paths no longer exist, so this only drops the records.
            removeDownloads(ids.values)
            clearDownloadIds()
          }
        }
      }
    } catch (e: RejectedExecutionException) {
      verifying.set(false)
    }
  }

  /**
   * The app switched models (e.g. d1-2B → d1-omni-600M): stop a download of
   * files the manifest no longer lists, and delete their files to free space.
   */
  private fun dropOutdated(dir: File, manifest: List<ModelFile>) {
    if (verifying.get()) return
    val names = manifest.map { it.fileName }.toSet()
    val ids = loadDownloadIds()
    if (ids.keys.any { it !in names }) {
      cancelActive()
      prefs.edit().remove(KEY_FAILURE).apply()
    }
    // Partial files belong to a running download only; keep those.
    val active = loadDownloadIds().keys.map { it + PART_SUFFIX }.toSet()
    dir.listFiles()?.forEach { file ->
      if (file.name !in names && file.name !in active) file.delete()
    }
  }

  private fun fail(ids: Collection<Long>, code: String, total: Long): WritableMap {
    removeDownloads(ids) // also deletes the partial files
    clearDownloadIds()
    modelsDir().listFiles { f -> f.name.endsWith(PART_SUFFIX) }?.forEach { it.delete() }
    prefs.edit().putString(KEY_FAILURE, code).apply()
    return status(STATE_FAILED, 0, total, errorCode = code)
  }

  private fun cancelActive() {
    removeDownloads(loadDownloadIds().values)
    clearDownloadIds()
    modelsDir().listFiles { f -> f.name.endsWith(PART_SUFFIX) }?.forEach { it.delete() }
  }

  // -------------------------------------------------------------- helpers

  private fun modelsDir(): File {
    val root =
        reactApplicationContext.getExternalFilesDir(null)
            ?: throw ModelStoreException(E_STORAGE, "Shared storage is not available")
    return File(root, MODELS_DIR).apply { mkdirs() }
  }

  private fun partFile(dir: File, file: ModelFile) = File(dir, file.fileName + PART_SUFFIX)

  private fun isComplete(dir: File, file: ModelFile): Boolean =
      File(dir, file.fileName).let { it.isFile && it.length() == file.sizeBytes }

  private fun removeDownloads(ids: Collection<Long>) {
    if (ids.isNotEmpty()) downloadManager.remove(*ids.toLongArray())
  }

  private fun loadDownloadIds(): Map<String, Long> =
      prefs.getString(KEY_DOWNLOADS, null)?.let { JSONObject(it).toIdMap() } ?: emptyMap()

  private fun saveDownloadIds(ids: JSONObject) =
      prefs.edit().putString(KEY_DOWNLOADS, ids.toString()).apply()

  private fun clearDownloadIds() = prefs.edit().remove(KEY_DOWNLOADS).apply()

  private fun JSONObject.toIdMap(): Map<String, Long> =
      keys().asSequence().associateWith { getLong(it) }

  private fun sha256(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    FileInputStream(file).use { input ->
      val buffer = ByteArray(1 shl 20)
      while (true) {
        val read = input.read(buffer)
        if (read < 0) break
        digest.update(buffer, 0, read)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }

  private fun parseFiles(files: ReadableArray): List<ModelFile> =
      (0 until files.size()).map { index ->
        val map = files.getMap(index) ?: throw IllegalArgumentException("Invalid model file")
        val fileName = map.getString("fileName").orEmpty()
        // A file name only: never a path that escapes the models directory.
        require(fileName.isNotEmpty() && File(fileName).name == fileName && !fileName.startsWith(".")) {
          "Invalid model file name"
        }
        ModelFile(
            fileName = fileName,
            url = map.getString("url").orEmpty().also { require(it.startsWith("https://")) { "Model URL must be HTTPS" } },
            sha256 = map.getString("sha256").orEmpty(),
            sizeBytes = map.getDouble("sizeBytes").toLong(),
        )
      }

  private fun status(
      state: String,
      downloaded: Long,
      total: Long,
      errorCode: String? = null,
      waitingForNetwork: Boolean = false,
      directory: String? = null,
  ): WritableMap =
      Arguments.createMap().apply {
        putString("state", state)
        putDouble("downloadedBytes", downloaded.toDouble())
        putDouble("totalBytes", total.toDouble())
        if (errorCode != null) putString("errorCode", errorCode) else putNull("errorCode")
        putBoolean("waitingForNetwork", waitingForNetwork)
        if (directory != null) putString("directory", directory) else putNull("directory")
      }

  /** Runs [block] on the models thread and settles [promise] with stable error codes. */
  private fun runAsync(promise: Promise, block: () -> Any?) {
    try {
      executor.execute {
        try {
          promise.resolve(block())
        } catch (e: ModelStoreException) {
          promise.reject(e.code, e.message, e)
        } catch (e: Exception) {
          promise.reject(E_DOWNLOAD, e.message ?: "Model storage failed", e)
        }
      }
    } catch (e: RejectedExecutionException) {
      promise.reject(E_DOWNLOAD, "Model module is shutting down", e)
    }
  }

  private data class ModelFile(
      val fileName: String,
      val url: String,
      val sha256: String,
      val sizeBytes: Long,
  )

  private class ModelStoreException(val code: String, message: String, cause: Throwable? = null) :
      Exception(message, cause)

  private companion object {
    const val PREFS_NAME = "picwise_models"
    const val KEY_DOWNLOADS = "downloads"
    const val KEY_FAILURE = "failure"
    const val MODELS_DIR = "models"
    const val PART_SUFFIX = ".part"
    const val NOTIFICATION_TITLE = "Picwise AI model"

    const val STATE_ABSENT = "absent"
    const val STATE_DOWNLOADING = "downloading"
    const val STATE_VERIFYING = "verifying"
    const val STATE_READY = "ready"
    const val STATE_FAILED = "failed"

    const val E_DOWNLOAD = "E_DOWNLOAD"
    const val E_NO_SPACE = "E_NO_SPACE"
    const val E_CHECKSUM = "E_CHECKSUM"
    const val E_STORAGE = "E_STORAGE"
  }
}
