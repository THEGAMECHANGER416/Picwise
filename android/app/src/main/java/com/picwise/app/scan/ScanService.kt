package com.picwise.app.scan

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import com.picwise.app.MainActivity
import com.picwise.app.R

/**
 * Foreground service shown while Picwise scans photos for clutter. It does no
 * work itself: the scan runs in JS (the AI model is driven from there). It
 * keeps the process at foreground priority, with an honest ongoing
 * notification, so Android doesn't freeze or kill it while the app is
 * minimized, and the CPU awake, so the scan goes on with the screen off.
 *
 * - Type: mediaProcessing on Android 15+ (on-device media work), dataSync
 *   before that. Both have a daily time limit on Android 15+: [onTimeout]
 *   stops the service and tells JS.
 * - START_NOT_STICKY: never restarted after the process dies. The scan's
 *   progress is persisted in JS and resumes on the next launch.
 * - The "Pause" action and system stops are reported through [events].
 * - Start and stop arrive as intents, in the order they were sent, so a stop
 *   followed by a start always ends with the service running (the module
 *   never second-guesses them from [running], which lags behind).
 */
class ScanService : Service() {

  /** What the module needs to hear about; set while the module is alive. */
  interface Events {
    fun onPauseRequested()

    fun onStopped(reason: String)
  }

  /** Held while the service runs, at most WAKE_LOCK_MAX_MS. */
  private var wakeLock: PowerManager.WakeLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_PAUSE -> {
        Log.i(TAG, "Pause tapped in the notification")
        events?.onPauseRequested()
        stopSelfNow()
        return START_NOT_STICKY
      }
      ACTION_STOP -> {
        Log.i(TAG, "Stopped")
        stopSelfNow()
        return START_NOT_STICKY
      }
    }
    // ACTION_START, and a plain update: (re)post the notification. Must
    // reach startForeground on every start, or Android crashes the app.
    val notification = buildNotification(this, progress)
    val started =
        startForegroundAs(notification, serviceType()) ||
            // e.g. the daily limit of one type is used up: try the other.
            (serviceType() != FALLBACK_TYPE && startForegroundAs(notification, FALLBACK_TYPE))
    if (started) {
      if (!running) {
        Log.i(TAG, "Started")
        acquireWakeLock()
      }
      running = true
    } else {
      // The scan simply won't survive being minimized.
      running = false
      releaseWakeLock()
      stopSelf()
      events?.onStopped("start-refused")
    }
    return START_NOT_STICKY
  }

  private fun startForegroundAs(notification: Notification, type: Int): Boolean =
      try {
        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, type)
        true
      } catch (e: Exception) {
        // ForegroundServiceStartNotAllowedException and friends.
        Log.w(TAG, "startForeground refused (type $type)", e)
        false
      }

  override fun onTimeout(startId: Int, fgsType: Int) {
    // Android 15+: the daily limit for this service type was reached.
    Log.w(TAG, "Time limit reached (type $fgsType)")
    events?.onStopped("timeout")
    stopSelfNow()
  }

  override fun onDestroy() {
    running = false
    releaseWakeLock()
    super.onDestroy()
  }

  private fun acquireWakeLock() {
    if (wakeLock?.isHeld == true) return
    wakeLock =
        getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Picwise:scan")
            .apply {
              setReferenceCounted(false)
              acquire(WAKE_LOCK_MAX_MS)
            }
  }

  private fun releaseWakeLock() {
    wakeLock?.let { if (it.isHeld) it.release() }
    wakeLock = null
  }

  private fun stopSelfNow() {
    running = false
    releaseWakeLock()
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  /** Notification content; written by the module, read when posting. */
  data class Progress(val title: String, val text: String, val done: Int, val total: Int)

  companion object {
    const val ACTION_START = "com.picwise.app.scan.START"
    const val ACTION_PAUSE = "com.picwise.app.scan.PAUSE"
    const val ACTION_STOP = "com.picwise.app.scan.STOP"
    private const val TAG = "PicwiseScan"
    /**
     * Default importance (status-bar icon, top of the shade) but no sound or
     * vibration: a scan the user started should be easy to find and pause.
     * Low importance hid it in the collapsed "Silent" section.
     */
    private const val CHANNEL_ID = "scan_progress"
    /** The first channel (low importance); removed on first use. */
    private const val OLD_CHANNEL_ID = "scan"
    const val NOTIFICATION_ID = 0x5CA9

    @Volatile var events: Events? = null
    @Volatile var running = false
      private set
    @Volatile var progress = Progress("Finding clutter", "", 0, 0)

    /**
     * Longest the CPU is kept awake per run. Google Play marks down apps that
     * hold wake locks for hours a day; after this, a scan with the screen off
     * goes on only while something else keeps the phone awake.
     */
    private const val WAKE_LOCK_MAX_MS = 60 * 60 * 1000L

    private const val FALLBACK_TYPE = ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC

    fun serviceType(): Int =
        if (Build.VERSION.SDK_INT >= 35) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROCESSING
        else FALLBACK_TYPE

    fun ensureChannel(context: Context) {
      val manager = context.getSystemService(NotificationManager::class.java)
      if (manager.getNotificationChannel(CHANNEL_ID) == null) {
        manager.deleteNotificationChannel(OLD_CHANNEL_ID)
        manager.createNotificationChannel(
            NotificationChannel(CHANNEL_ID, "Photo scanning", NotificationManager.IMPORTANCE_DEFAULT)
                .apply {
                  description = "Shown while Picwise looks for clutter in your photos"
                  setSound(null, null)
                  enableVibration(false)
                  setShowBadge(false)
                })
      }
    }

    fun buildNotification(context: Context, progress: Progress): Notification {
      ensureChannel(context)
      val open =
          PendingIntent.getActivity(
              context,
              0,
              Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
              },
              PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
      val pause =
          PendingIntent.getService(
              context,
              1,
              Intent(context, ScanService::class.java).setAction(ACTION_PAUSE),
              PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
      return NotificationCompat.Builder(context, CHANNEL_ID)
          .setSmallIcon(R.drawable.ic_stat_picwise)
          .setContentTitle(progress.title)
          .setContentText(progress.text.ifEmpty { null })
          .setProgress(progress.total.coerceAtLeast(0), progress.done.coerceIn(0, maxOf(progress.total, 0)), progress.total <= 0)
          .setOngoing(true)
          .setOnlyAlertOnce(true)
          .setSilent(true)
          .setCategory(NotificationCompat.CATEGORY_PROGRESS)
          .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
          .setContentIntent(open)
          .addAction(0, "Pause", pause)
          .build()
    }
  }
}
