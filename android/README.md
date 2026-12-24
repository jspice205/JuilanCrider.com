# Shawna for Android (first draft, not built or tested yet)

Same server as the iPhone shortcut (`?action=sc`, `?action=scgo`, `?action=scout`), as a small app:
- **SmsReceiver**: every incoming text → `?action=sc&fmt=json&v=2&from=<number>&phone=<number>&text=…` → sends `reply` to the
  sender and every item in `send` (to, text). If the server says wait, it waits, then calls `next`.
- **OutboxWorker**: every 15 minutes → `?action=scout` → sends whatever is waiting (morning update, alerts, scheduled texts).
- **Settings screen**: the agent pastes their web-app link and SHORTCUT_KEY (saved on the phone only).

Files (`url` items: voice memos, photos, PDFs) are sent as a link for now; real MMS comes later.

## Why sideload (for now)
Google Play only allows apps that read/send SMS if they are the phone's default texting app. Installing the APK directly
(Settings → allow installing from this source) avoids that while we test. A Play Store version means building a full
texting app (default SMS handler) — later.

## Build
Open this folder in Android Studio (Hedgehog or newer) → Build → Build APK. Min Android 8 (API 26).
