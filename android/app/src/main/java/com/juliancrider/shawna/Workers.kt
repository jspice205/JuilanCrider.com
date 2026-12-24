package com.juliancrider.shawna

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters

class IncomingWorker(c: Context, p: WorkerParameters) : Worker(c, p) {
    override fun doWork(): Result = try {
        Shawna.handleIncoming(applicationContext, inputData.getString("from") ?: "", inputData.getString("text") ?: ""); Result.success()
    } catch (e: Exception) { Result.retry() }
}

/** Every 15 minutes: pick up texts Shawna queued (morning update, alerts, scheduled texts). */
class OutboxWorker(c: Context, p: WorkerParameters) : Worker(c, p) {
    override fun doWork(): Result = try { Shawna.pickup(applicationContext); Result.success() } catch (e: Exception) { Result.retry() }
}
