package com.juliancrider.shawna

import android.content.Context
import android.telephony.SmsManager
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/** Talks to the agent's Apps Script web app (same endpoints as the iPhone shortcut) and sends what it hands back. */
object Shawna {
    private fun prefs(c: Context) = c.getSharedPreferences("shawna", Context.MODE_PRIVATE)
    fun base(c: Context) = prefs(c).getString("url", "") ?: ""
    fun key(c: Context) = prefs(c).getString("key", "") ?: ""
    fun save(c: Context, url: String, key: String) = prefs(c).edit().putString("url", url.trim()).putString("key", key.trim()).apply()

    private fun enc(s: String) = URLEncoder.encode(s, "UTF-8")

    fun get(url: String): String {
        val conn = URL(url).openConnection() as HttpURLConnection
        conn.instanceFollowRedirects = true  // Apps Script answers with a redirect
        conn.connectTimeout = 20000; conn.readTimeout = 90000
        return conn.inputStream.bufferedReader().use { it.readText() }
    }

    /** An incoming text: ask the server, send the reply + any other texts, follow a "wait then next" answer. */
    fun handleIncoming(c: Context, from: String, text: String) {
        if (base(c).isEmpty()) return
        val url = base(c) + "?action=sc&fmt=json&v=2&key=" + enc(key(c)) + "&from=" + enc(from) + "&phone=" + enc(from) + "&text=" + enc(text)
        process(c, from, get(url))
    }

    fun process(c: Context, from: String?, body: String) {
        val o = try { JSONObject(body) } catch (e: Exception) { return }
        val reply = o.optString("reply", "")
        if (from != null && reply.isNotBlank()) send(from, reply)
        sendList(o)
        val next = o.optString("next", "")
        if (next.isNotBlank()) {
            Thread.sleep(o.optLong("wait", 0) * 1000)
            process(c, from, get(next))
        }
    }

    fun sendList(o: JSONObject) {
        val arr = o.optJSONArray("send") ?: return
        for (i in 0 until arr.length()) {
            val it = arr.getJSONObject(i)
            val to = it.optString("to", ""); if (to.isBlank()) continue
            val text = listOf(it.optString("text", ""), it.optString("url", "")).filter { s -> s.isNotBlank() }.joinToString("\n")
            if (text.isNotBlank()) send(to, text)
        }
    }

    fun pickup(c: Context) {
        if (base(c).isEmpty()) return
        sendList(JSONObject(get(base(c) + "?action=scout&key=" + enc(key(c)))))
    }

    @Suppress("DEPRECATION")
    fun send(to: String, text: String) {
        val sms = SmsManager.getDefault()
        sms.sendMultipartTextMessage(to, null, sms.divideMessage(text), null, null)
    }
}
