package com.juliancrider.shawna

import android.Manifest
import android.os.Bundle
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import java.util.concurrent.TimeUnit

class MainActivity : AppCompatActivity() {
    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        val url = EditText(this).apply { hint = "Your Shawna web-app link (…/exec)"; setText(Shawna.base(this@MainActivity)) }
        val key = EditText(this).apply { hint = "SHORTCUT_KEY"; setText(Shawna.key(this@MainActivity)) }
        val save = Button(this).apply { text = "Save and turn on" }
        setContentView(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; setPadding(48, 96, 48, 48)
            addView(TextView(this@MainActivity).apply { text = "Shawna"; textSize = 28f })
            addView(url); addView(key); addView(save)
        })
        ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.RECEIVE_SMS, Manifest.permission.SEND_SMS), 1)
        save.setOnClickListener {
            Shawna.save(this, url.text.toString(), key.text.toString())
            WorkManager.getInstance(this).enqueueUniquePeriodicWork("outbox", ExistingPeriodicWorkPolicy.UPDATE,
                PeriodicWorkRequestBuilder<OutboxWorker>(15, TimeUnit.MINUTES).build())
            Toast.makeText(this, "Shawna is on", Toast.LENGTH_SHORT).show()
        }
    }
}
