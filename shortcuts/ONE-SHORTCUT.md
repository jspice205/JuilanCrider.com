# The one "Shawna" shortcut (Real Estate Genius install, Julián's phone first)

About 20–30 minutes. Your current setup keeps working until step D, and you can switch back anytime.
Never share a copy of this shortcut that has your key typed into it.

You need: your web app link (the one your current shortcut uses, ends in `/exec`) and your SHORTCUT_KEY
(copy both from your current shortcut, don't type them in a chat).

---

## A. Build the shortcut (Shortcuts app → + → name it **Shawna**)

Tap the ⓘ at the bottom → turn on **Show in Share Sheet** → under "Receives", pick **Text** and **Messages** only.
Then add these actions in order (search each name in the action bar):

1. **Text** → paste your web app link. Then **Set Variable** → name it `Link`.
2. **Text** → paste your SHORTCUT_KEY. Then **Set Variable** → name it `Key`.
3. **If** → *Shortcut Input* → **has any value**
   - **Get Details of Messages** → *Content* of Shortcut Input → **URL Encode** → **Set Variable** `Msg`
   - **Get Details of Messages** → *Sender* of Shortcut Input → **URL Encode** → **Set Variable** `From`
   - **Get Details of Contacts** → *Phone Number* of the Sender → **URL Encode** → **Set Variable** `Phone`
   - **Text** → `Link`?action=sc&key=`Key`&from=`From`&phone=`Phone`&text=`Msg`&fmt=json&v=2
     (tap to insert each blue variable; no spaces) → **Set Variable** `URL`
4. **Otherwise**
   - **Text** → `Link`?action=scout&key=`Key` → **Set Variable** `URL`
5. **End If**
6. **Get Contents of URL** → `URL` → **Get Dictionary from Input** → **Set Variable** `Answer`
7. **Get Dictionary Value** → *Value* for key `next` in `Answer`
8. **If** → *Dictionary Value* → **has any value**
   - **Get Dictionary Value** → `wait` in `Answer` → **Wait** → (tap the seconds and pick *Dictionary Value*)
   - **Get Contents of URL** → the `next` value from step 7 → **Get Dictionary from Input** → **Set Variable** `Answer`
9. **End If**
10. **Get Dictionary Value** → `send` in `Answer`
11. **Repeat with Each** item in *Dictionary Value*
    - **Get Dictionary Value** → `url` in *Repeat Item* → **If** it **has any value**:
      **Get Contents of URL** (that value) → **Send Message** (the file) to *Repeat Item* → `to`
    - **Otherwise**: **Send Message** → *Repeat Item* → `text`, recipient *Repeat Item* → `to`
    - **End If**
    - On both Send Message actions: tap ▸ and turn **Show When Run** OFF.
12. **End Repeat**

## B. Test it (nothing changes yet)

1. Tap ▶ at the bottom of the shortcut. With no input it's a pickup: it should finish without an error
   (it sends whatever is waiting in your Phone Outbox, often nothing).
2. Share any text message to the shortcut (long-press a message → More → Share → Shawna) with "test shawna" in it.
   Shawna's answer should go back to that person.

If either step shows an error, screenshot it and send it to Claude.

## C. Wake-up email (lets Shawna text you any time)

1. Google Sheet "JC Open House Leads" → **Settings** tab → column A `SHORTCUT_WAKE_EMAIL`, column B your iCloud email.
2. Shortcuts → **Automation** → + → **Email** → Subject contains `Shawna outbox` → **Run Immediately**, Notify When Run OFF
   → action **Run Shortcut** → **Shawna** (leave the input empty).

## D. Switch your message automation over

1. Shortcuts → **Automation** → open your current Message automation (contains " ").
2. Delete its old actions and add one: **Run Shortcut** → **Shawna**, input = **Shortcut Input**.
   (Or turn the old one off and make a new Message automation the same way. Never leave two on: you'd send double replies.)
3. Have someone text your business phone "test shawna hi". You should get the heads-up, then her reply goes out.

## E. Optional

- 8:25 AM backup: Automation → Time of Day 8:25 AM, Daily, Run Immediately → **Run Shortcut → Shawna**. Not needed if C works,
  because missed client texts are now emailed to them after 2 hours anyway.
- Your old Shawna Send / Shawna Outbox shortcuts can stay as a backup. Delete them once the new one has worked for a week.

## For other agents later (Real Estate Genius)

The same shortcut is shared with steps 1–2 changed to **Import Questions** (Shortcut settings → Setup → Import Questions:
"Paste your Shawna link", "Paste your key"), so the copy we share holds no key. Agents then do only C and D.
