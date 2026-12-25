package com.picwise.app.scan

import android.Manifest
import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import android.util.Log
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.bridge.WritableMap
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext
import com.picwise.app.specs.NativeScanServiceSpec

/**
 * JS side of the background scan (spec: src/native/specs/NativeScanService.ts).
 *
 * Two things keep a scan going while the app is minimized, and both are
 * needed:
 * 1. [ScanService], a foreground service, keeps the process alive.
 * 2. A headless JS task ("PicwiseScanKeepAlive") keeps JS timers alive: React
 *    Native pauses every timer when the activity pauses unless a headless task
 *    is running (JavaTimerManager). The task runs in the existing JS runtime;
 *    its JS body just waits until the scan stops.
 *
 * Also reports battery and Battery Saver state, so a scan can pause itself
 * instead of draining a low battery.
 */
class ScanServiceModule(context: ReactApplicationContext) : NativeScanServiceSpec(context) {

  /** Running keep-alive task id. UI thread only. */
  private var keepAliveTaskId: Int? = null

  private var lastPower: PowerSnapshot? = null

  /** A start was sent and no stop since (ScanService.running lags behind). */
  @Volatile private var startRequested = false

  private val powerReceiver =
      object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
          val snapshot = readPower(intent.takeIf { it.action == Intent.ACTION_BATTERY_CHANGED })
          // ACTION_BATTERY_CHANGED also fires for temperature and voltage:
          // tell JS only about what it acts on.
          if (snapshot != lastPower) {
            lastPower = snapshot
            emitOnPowerStateChanged(snapshot.toMap())
          }
        }
      }

  private val serviceEvents =
      object : ScanService.Events {
        override fun onPauseRequested() = emitOnPauseRequested(System.currentTimeMillis().toDouble())

        override fun onStopped(reason: String) = emitOnServiceStopped(reason)
      }

  override fun initialize() {
    super.initialize()
    ScanService.events = serviceEvents
    val filter =
        IntentFilter().apply {
          addAction(Intent.ACTION_BATTERY_CHANGED)
          addAction(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED)
        }
    ContextCompat.registerReceiver(
        reactApplicationContext, powerReceiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED)
  }

  override fun invalidate() {
    if (ScanService.events === serviceEvents) ScanService.events = null
    try {
      reactApplicationContext.unregisterReceiver(powerReceiver)
    } catch (_: IllegalArgumentException) {
      // Never registered.
    }
    // A reload or teardown: the JS that owned the scan is gone.
    stopServiceNow()
    UiThreadUtil.runOnUiThread { finishKeepAlive() }
    super.invalidate()
  }

  // -------------------------------------------------------------- service

  override fun startService(progress: ReadableMap, promise: Promise) {
    ScanService.progress = progress.toProgress()
    // Always send it, even when it seems to run: a stop may be on its way.
    // A start of a running service just re-posts the notification.
    try {
      val intent = Intent(reactApplicationContext, ScanService::class.java).setAction(ScanService.ACTION_START)
      ContextCompat.startForegroundService(reactApplicationContext, intent)
      startRequested = true
      promise.resolve(true)
    } catch (e: Exception) {
      // Android 12+ refuses to start one from the background.
      Log.w(TAG, "Scan service not started", e)
      promise.resolve(false)
    }
  }

  override fun updateProgress(progress: ReadableMap) {
    ScanService.progress = progress.toProgress()
    if (ScanService.running) notifyProgress()
  }

  override fun stopService() = stopServiceNow()

  private fun stopServiceNow() {
    // Both: running lags behind a start just sent.
    if (!startRequested && !ScanService.running) return
    startRequested = false
    try {
      reactApplicationContext.startService(
          Intent(reactApplicationContext, ScanService::class.java).setAction(ScanService.ACTION_STOP))
    } catch (_: Exception) {
      // Not allowed (we're in the background without the service): it's
      // already gone or about to be.
      reactApplicationContext.stopService(Intent(reactApplicationContext, ScanService::class.java))
    }
  }

  private fun notifyProgress() {
    // Without the permission (Android 13+) the notification is hidden, but
    // the service still runs: nothing to update.
    if (Build.VERSION.SDK_INT >= 33 &&
        ContextCompat.checkSelfPermission(reactApplicationContext, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED) {
      return
    }
    reactApplicationContext
        .getSystemService(NotificationManager::class.java)
        .notify(ScanService.NOTIFICATION_ID, ScanService.buildNotification(reactApplicationContext, ScanService.progress))
  }

  // ------------------------------------------------------------ keep-alive

  override fun startKeepAlive() {
    UiThreadUtil.runOnUiThread {
      val tasks = HeadlessJsTaskContext.getInstance(reactApplicationContext)
      val running = keepAliveTaskId
      if (running != null && tasks.isTaskRunning(running)) return@runOnUiThread
      keepAliveTaskId =
          try {
            tasks.startTask(
                HeadlessJsTaskConfig(
                    KEEP_ALIVE_TASK,
                    Arguments.createMap(),
                    /* timeout */ 0,
                    /* isAllowedInForeground */ true))
          } catch (e: Exception) {
            null
          }
    }
  }

  override fun stopKeepAlive() {
    UiThreadUtil.runOnUiThread { finishKeepAlive() }
  }

  private fun finishKeepAlive() {
    val id = keepAliveTaskId ?: return
    keepAliveTaskId = null
    // Idempotent: a no-op when the JS task already reported itself finished.
    HeadlessJsTaskContext.getInstance(reactApplicationContext).finishTask(id)
  }

  // ----------------------------------------------------------------- power

  override fun getPowerState(promise: Promise) {
    promise.resolve(readPower(null).also { lastPower = it }.toMap())
  }

  private data class PowerSnapshot(
      val level: Int,
      val charging: Boolean,
      val powerSave: Boolean,
  ) {
    fun toMap(): WritableMap =
        Arguments.createMap().apply {
          putDouble("batteryLevel", level.toDouble())
          putBoolean("charging", charging)
          putBoolean("powerSave", powerSave)
        }
  }

  private fun readPower(batteryIntent: Intent?): PowerSnapshot {
    val battery =
        batteryIntent
            ?: ContextCompat.registerReceiver(
                reactApplicationContext,
                null,
                IntentFilter(Intent.ACTION_BATTERY_CHANGED),
                ContextCompat.RECEIVER_NOT_EXPORTED)
    val level = battery?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
    val scale = battery?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
    val percent = if (level >= 0 && scale > 0) level * 100 / scale else -1
    // Plugged in, not EXTRA_STATUS: battery protection stops charging at 80%
    // or so (NOT_CHARGING), yet the phone still runs on external power.
    val charging = (battery?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0
    val power = reactApplicationContext.getSystemService(PowerManager::class.java)
    val powerSave = power?.isPowerSaveMode == true
    return PowerSnapshot(percent, charging, powerSave)
  }

  private fun ReadableMap.toProgress() =
      ScanService.Progress(
          title = getString("title") ?: "",
          text = getString("text") ?: "",
          done = getDouble("done").toInt(),
          total = getDouble("total").toInt())

  private companion object {
    /** Registered with AppRegistry.registerHeadlessTask in index.js. */
    const val KEEP_ALIVE_TASK = "PicwiseScanKeepAlive"
    const val TAG = "PicwiseScan"
  }
}
