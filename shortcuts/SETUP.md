# Shawna on an agent's own phone (iPhone Shortcuts) — setup checklist

Every agent needs the same 4 pieces. Nothing here holds a key: each agent pastes their own web-app link and SHORTCUT_KEY.

| # | What | Type | Why |
|---|------|------|-----|
| 1 | **Shawna Send** | Shortcut | Sends whatever the server hands back (texts and files). Every other piece ends by running it. |
| 2 | **Client texts** | Automation: Message (contains a space " ") → Run Immediately | A client (or the agent) texts in → `?action=sc&key=…&from=…&phone=…&text=…&fmt=json&v=2` → Shawna Send. |
| 3 | **Morning pickup** | Automation: Time of Day 8:25 AM, Daily, Run Immediately | `?action=scout&key=…` → Shawna Send. The morning update and anything queued overnight. Add 12:00 and 5:00 PM copies if wanted. |
| 4 | **Wake-up email** | Automation: Email, Subject contains `Shawna outbox`, Run Immediately | Same steps as #3. Lets Shawna text the agent any time (Settings tab: `SHORTCUT_WAKE_EMAIL` = an address the phone's Mail app gets; iCloud is instant). |

Turn off **Notify When Run** on each automation. The phone must be on and unlocked for automations to run.

## Rules that make it safe at scale
- **Reply-first:** automatic texts only go to people who have texted the agent's number before. Everyone else gets the
  same follow-up by email. Exception: ONE thank-you text after meeting someone in person who gave text consent at the
  open-house sign-in; after that it's email until they text back.
- **Invite the first text everywhere:** the open-house sign-in "Text me" QR, the email footer ("text me at …"), the site's Text me card.
- Pacing, daily caps, STOP handling and duplicate blocking are on the server, the same for every agent.

## Sharing to other agents
Build #1 once, then Share → Copy iCloud Link. Each agent installs it, then builds #2–#4 (automations can't be shared by link)
and pastes their own link + key. Today the server (Apps Script) is one per agent: a new agent needs their own copy of the
sheet + script + keys. A multi-agent server is the step after this (Real Estate Genius).

## Android
See `android/README.md` — the same server endpoints, as a small app instead of Shortcuts.
