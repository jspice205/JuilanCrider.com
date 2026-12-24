package com.juliancrider.shawna

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.workDataOf

class SmsReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, intent: Intent) {
        val parts = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
        if (parts.isEmpty()) return
        val from = parts[0].originatingAddress ?: return
        val text = parts.joinToString("") { it.messageBody ?: "" }
        WorkManager.getInstance(c).enqueue(OneTimeWorkRequestBuilder<IncomingWorker>()
            .setInputData(workDataOf("from" to from, "text" to text)).build())
    }
}
