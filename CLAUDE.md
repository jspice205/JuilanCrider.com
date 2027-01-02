# juliancrider.com — project guide for Claude

Owner: Julián J. Crider, Las Vegas / Henderson Realtor, license S.0177760, Boeckle & Co.
(broker Landon Boeckle, B.1001882; office 4775 W Teco Ave #220, Las Vegas NV 89118, 725-465-7646).
Julián's number for clients: 702-498-2571. Lead emails go to julianc@bcolv.com.
Julián is not a developer: explain steps click by click, in plain language, and keep all site and
Follow Up Boss work in one thread unless he starts a thread for a specific task.

## How changes go live
The site is served from `main`. Work on the session branch, then open a PR and squash-merge it
yourself (Julián approved this workflow). Never commit private contact data or API keys.

## What's here
- `index.html` — the whole site (single-page app). 4 tabs only: Feed, Homes, Relocate, Julián.
  **Don't add tabs**; use a hamburger/menu if more space is needed. Key pieces: `showTab()`,
  `openRaw()` sheets, `bindOpeners()`, Request a showing form, Book a consultation (`bookFlow`: screens pre-approval + agent status; signed-with-agent gets a polite no;
  then `pickTime` shows open slots from his calendar via the Apps Script), first-visit "What brings you here?"
  question (`askIntent`, shows until answered up to 3 visits; `?start` forces it).
  Mortgage rates + calculator live under Homes > Home value (`showValueRates`), not in the Feed. Book flow also asks Price range and
  "Where do you live now?"; `scoreLead` tags `Luxury Buyer` ($1.3M+), `Relocation` (lives outside NV) and
  `Luxury Relocation 60 Days` (both + Ready now/1–3 months → Hot). Julián's target: out-of-state $1.3M–$3.3M buyers;
  never target/exclude by sex, family status or age (Fair Housing), community map
  REMOVED Nov 19 (his ask; Relocate > Neighborhoods is the area list only), JSON-LD for SEO. Images live in `img/`.
  Nov 14: buttons (.pill/.mini) have the layered look (gradient + inset highlight + shadow, press-down on tap; light and dark).
  Dec 8 (his "11 app buttons that don't feel like AI slop" reel, #11 liquid glass): --glass-* tokens; .pill.ghost and .glass = liquid
  glass (see-through blur, bright rim, top sheen, springy press); phone/tablet tab bar = floating glass capsule (html .tabs, ≤1023px;
  desktop side panel unchanged); .hp-glass and .roles chips glass too. Other ideas from that reel not built yet (spinner→check, shake on error, "Copied").
  Dec 11 (his ask): desktop Feed is as wide as the other pages (1080px), cards in a 2-column (3 at 1280px+) masonry; phones unchanged.
  Photos are files in `img/p/` (were 60 base64 photos inside index.html: 5.8 MB → 230 KB); all <img> lazy-load
  except the header logo. Never paste base64 images into index.html again: save the file in img/ and link it.
- `sign.html` — on-site e-sign page for the single-property, non-exclusive buyer agreement +
  Nevada Duties Owed (form 525). Terms: 3% of purchase price, 30 days, live.
- `robots.txt`, `sitemap.xml`, `llms.txt` — SEO and AI-search files.
- `google-apps-script/Code.gs` + `appsscript.json` — pasted by Julián into the Apps Script of his
  "JC Open House Leads" Google Sheet, deployed as the web app the site posts to (`SHEET_URL`).
  Handles: website leads → sheet tabs + email + Follow Up Boss; mortgage rates; buyer agreements
  (PDF to Drive, emails); FUB Inbox auto-import from Google Drive; lead scoring; FUB Scorecard +
  Hot/Warm tagging (`trackEmailOpens` hourly: FUB emEvents → tags `Opened Email`/`Clicked Email` + "Email Opens" sheet tab;
  Smart List "Opened my emails" = tag Opened Email; `scoreFubDatabase`, nightly via `setupNightlyScoring`; `activityScore` adds lead-side activity:
  replies, calls in, DMs, new inquiries, site/IDX visits, email clicks, RealScout views, fading after 90 days, and
  -10 for "quiet: no reply after 3+ touches"); Monday digest; `loadFubTemplates` (Hot/Warm emails).
  Keys live in Script Properties (`FUB_API_KEY`, etc.), never in code.
  Self-updates hourly from GitHub `main` (`updateFromGitHub`/`setupAutoUpdate`: Apps Script API puts Code + manifest,
  makes a version, repoints the web-app deployment). If an update adds OAuth scopes, the hourly run emails Julián to
  run `updateFromGitHub` once by hand. Until he has run setupAutoUpdate, he pastes and redeploys manually.
  Oct 29: the installer hit 403 "Apps Script API has not been used in project 580055367952" (the script's hidden
  default GCP project). Self-update only works if that API can be enabled there or the script is moved to a standard
  GCP project; otherwise give Julián the raw-link paste steps (raw.githubusercontent.com/.../Code.gs, Ctrl+A/C,
  paste, Deploy > Manage deployments > New version).
  Dec 14: updates stalled (PRs 458-461 not live) most likely at Apps Script's 200-version cap; the updater now emails him
  once a day with the fix (Project History > Bulk delete versions) when POST /versions fails.
  Confirmed Dec 15 (429 "limit of 200 versions"). The Apps Script API can't delete versions, so: hourly runs save the code
  (timed triggers use it at once) but make a version + redeploy the web app at most every VERSION_EVERY_H (6) hours (LAST_VERSION_AT);
  at 185+ versions he gets one warning email a day to bulk-delete.
  Booking: `bookingSlots(meetingFor(q))`/`bookSlot` (GET ?action=slots&kind=&minutes=&holes=, POST action=book). MEETINGS:
  phone + video Mon–Sat 9–6 (video 30 or 45 min, Google Meet link via Calendar REST API, VIDEO_LINK fallback), showing,
  golf by private link juliancrider.com/?golf only (Mon/Tue/Fri tee times 8–3, Thu 11–4; 9 holes 2.5 h / 18 holes 5 h;
  asks tee time booked + course). Busy = personal calendar + bcolv calendar (via mailer). Every booking: calendar event,
  FUB person (created if new), FUB appointment + note (+ task, not for golf), confirmation text; 25-min reminder from
  remindUpcoming (was 15 until Nov 14; events 23-28 min out, later bookings ≥5 min out right away). No coffee/lunch/in-person consults (Julián, Nov 2).
- Texting (bottom of Code.gs): BlueBubbles 1.9.7 on Mariel's MacBook Air (macOS 10.14, so newer versions won't run;
  auto-update off), Messages signed in as julian.crider@gmail.com / 702-498-2571, Cloudflare proxy (URL changes on
  restart; the `new-server` webhook updates BB_URL). Script Properties BB_URL, BB_PASSWORD, BB_KEY. `bbTextPerson` texts
  only `Text OK` (never `Text Opt-Out`) and logs to FUB textMessages; webhook logs replies from FUB contacts + one
  "They texted back" Text task per day; STOP → `Text Opt-Out`; non-FUB senders ignored. `setupTexting`, `testText`.
  Open-house texts: sign-in form shows a consent card under Phone ("By entering your phone number, you agree… Reply STOP")
  with a "Do not text me. Email only." option; phone given and not opted out → Text OK: Yes → tag `Text OK`; consenting guests
  (not Has Agent) get 2 texts via the "Text Queue" sheet tab (editable before send): +2h thank-you and +72h no-oriented
  question (OPEN_HOUSE_TEXTS guest: 2h "Hey… question || [contact card] || juliancrider.com/?relocate || [voice]"/24h/72h aiming for a 2nd showing, then a 90-day follow-up oh-d6/d10/d17/d35/d45/d60/d75/d90 (Joey's 36-touch arc rewritten in
  Julián's voice, approved Nov 10; stops when they reply); website forms (not bookings/showings) get OPEN_HOUSE_TEXTS.website
  (welcome + contact card, then +48h); no street address; neighbor: 2h+voice/72h value;
  agent: 2h feedback). Form asks "What brings you in today?" (Looking to buy / Just looking / I live nearby / I'm a real
  estate agent → tags Agent+Partner, no welcome email or buyer drip). Voice note = Drive file "Quick hello.m4a" (name shows to recipients); contact card = emails/julian-crider.vcf (HD photo from img/julian-headshot-hd.jpg)
  (bbSendAudio, /message/attachment); if missing, the text still goes. processTextQueue every 15 min, 9am-9pm PT (TCPA: never after 9pm), retries ~6h, skips later
  steps once they've texted back. FUB rejects textMessages (its texting is off), so texts are logged as notes.
  Sign-in funnel: juliancrider.com/?signin (or ?openhouse; also a button on Homes > Open house) = same questions one per
  screen, not tied to a listing (open house optional). Every ?signin lead → source juliancrider.com + tag Website Lead (plus Open House if named). No open house → "Signed up: online" → tags Website Lead + Online
  Sign-In, source juliancrider.com, OPEN_HOUSE_TEXTS.online (first text ~3 min: welcome + introduces Julián and the team, [welcome voice] = Drive file "Welcome hello"
  if he records one, no open-house voice note). Step 1 (name,
  phone, email, visitor type) signs them in, later answers post action 'enrich' (enrichSignIn: FUB note, re-tier tags, fills the
  Sign-Ins row, cancels queued texts if Has Agent). Notes carry "Form: funnel" / "Form: page" for the A/B answer-rate test.
  Appointments: bookSlot texts a confirmation; remindUpcoming (every 5 min) texts ~25 min before any Google Calendar
  event with a phone number in its notes/location/title ("Showing"/"Tour" in title → showing wording with location);
  one per event, skips Text Opt-Out, logs a FUB note. Triggers are ensured hourly by autoUpdateFromGitHub.
  Request a showing (button "Next: pick a time") with an address (not signed with an agent) then opens pickTime; bookSlot with kind 'showing'
  creates "Showing: Name" (location = address, phone in notes) → confirmation text + 15-min reminder.
  Outbox: a FUB note with subject "Send text" by user 2 (Claude via fub_api) is texted to that contact within ~5 min
  (processFubOutbox, from remindUpcoming; 9am-9pm PT (TCPA: never after 9pm) only, notes up to 36h old), then logged "Text sent"/"Text NOT sent". Use this to text clients for Julián.
  Email outbox: note subject "Send email" by user 2, body "template: <id>" (+ optional "text: <follow-up text>") →
  processEmailOutbox emails that FUB template from his Gmail (MailApp, adds EMAIL_FOOTER), logs "Email sent", then queues
  the text. OFF since Nov 8 (needs Script Property EMAIL_OUTBOX=on): it sent from his personal Gmail.
  Files by text: a bubble "[file: <Drive file id or name>]" sends that Drive file (e.g. a CMA PDF) as an attachment.
  bcolv email outbox: note subject "Send bcolv email" by user 2, body "Subject: …" / optional "File: <Drive id>" / text →
  processBcolvEmailOutbox emails FROM julianc@bcolv.com (attachments need Shawna Mailer v2; the note waits until then),
  logs "Email sent: …" and renames the note "Send bcolv email - sent". A "Signature: none" header line sends it without the "Julián" + Realtor footer (personal letters, Nov 12).
  Personal letters from his own Gmail (his explicit ask, Nov 12): FUB note "Send personal email" by user 2 ("Subject: …" +
  text) → processPersonalEmailOutbox (remindUpcoming tick, MailApp, no sign-off/footer) → "Send personal email - sent". Never for client business. Web app GET ?action=version shows CODE_VERSION
  (check it before relying on new code). CMAs: reports/cma-template.html + render-cma.js; client data stays local.
  RULES (Julián, Nov 8): client emails always go from julianc@bcolv.com, never julian.crider@gmail.com. Never tell
  Julián something was sent until it's verified (FUB GET emails?personId=… shows status Sent, or a "Text sent" note);
  an action plan reading "Completed" does NOT mean the email went out.
  SUBJECT LINES (Julián, Dec 14, after Herb's email went out as "Our deal" when he wanted "Great talking today"): every one-off
  email Claude queues needs a subject line Julián approved in so many words; show "Subject: …" with the draft and ask before
  queueing. Before saying an email was stopped, check FUB for an "Email sent" note first; never re-queue a note whose email
  already went (that would send a second copy).
- AI assistant "Shawna" (`assistantReply` in Code.gs, called from bbWebhook): Groq (OpenAI-compatible API, model in
  GROQ_MODEL; on 404 groqPickModel lists his account's models and saves the best, since llama-3.3-70b-versatile was retired Nov 2026) drafts replies to inbound texts from FUB contacts. ASSISTANT_NAME
  (default Shawna; future users name their own), ASSISTANT_MODE draft (default: FUB note "Shawna draft" + task) / auto
  (replies 8am-10pm (ASSISTANT_END_HOUR 22; they texted first), scheduled/outbox texts still 9am-9pm; first text = assistantIntro(): "Hi, it's Shawna, Julián's AI
  assistant. Julián's away… text JULIAN to reach him" (ASSISTANT_INTRO overrides); a client texting JULIAN → Julián alerted +
  task, Shawna stays out; client-text alerts only when TEXT_ALERTS=on (off by default since Nov 9; "who texted me?" → TEXT_LOG; texts to him carry no
  FUB links, which open a Zillow Pro sign-in); escalates offers,
  contracts, commission, legal, complaints, Has Agent) / backup (Julián's choice Nov 9: reply held in AI_PENDING,
  sent by processAssistantQueue (1-min trigger) only if he hasn't texted that person within ASSISTANT_DELAY_MIN,
  default 2; his outgoing texts (BlueBubbles isFromMe) cancel it and mute Shawna for that person for ASSISTANT_MUTE_MIN,
  default 30 (AI_MUTE_<phone>; her own sends are marked AI_SENDING_<phone> so they don't count)) / off. Needs GROQ_API_KEY; `testAssistant`.
  Voice rules (Julián): human + Chris Voss, OK to say no / "this isn't for everyone"; "here's what I can do for you",
  "when we work together", "I'll confirm that for you", "I was thinking of you", "the next steps are".
  Email alerts: `checkClientEmails` (5-min tick) pushes "X emailed you" via ntfy (NTFY_TOPIC) for FUB emails with
  status Received, plus one nudge after EMAIL_NUDGE_MIN (60) with no Sent reply; 7am-10pm. notifyJulian also texts his
  personal phone (ALERT_TEXT_TO, else TEST_TEXT_TO) from the business number, and tells him when Shawna answered for him. FUB hides email bodies,
  so answering emails would need a script inside the bcolv Google account.
- Backup brain (Nov 12, "my Groq died"): when groqChat still fails after its retries/fallback, `backupBrain` asks Google
  Gemini (OpenAI-compatible endpoint, GEMINI_API_KEY from aistudio.google.com via the Settings tab, GEMINI_MODEL default
  gemini-2.5-flash). "give me a minute" now names a rejected key (401) or a used-up daily allowance.
- Shawna knows the business from SHAWNA_FACTS in Code.gs + one fact per row in the "Shawna Knowledge" sheet tab
  (assistantKnowledge); humanize() strips dashes from everything she writes and `darkHands` turns every hand emoji
  into the medium-dark skin tone 🏾 (Julián, Nov 17; was 🏿 Nov 14; 🙏🏾 for thank you). Spacing (Nov 14): bbSendNow runs `textParagraphs` on texts to
  clients (not his own phones): 170+ chars, 3+ sentences, no line breaks → 2-3 paragraphs with blank lines, a closing
  question on its own; assistantPrompt asks for \n\n paragraphs too. Nov 14 (Lisa thread, three "Got it, Lisa." texts): assistantReply
  ignores tapbacks ("Liked “…”", "Loved “…”"); closer also matches "Yes…. Thank you so much"; `varyOpener` drops a repeated
  opener (Got it / I hear you / Sounds good…) and their first name when one of our last 4 texts used it; ASSISTANT_MUTE_MIN
  stays 30 (tried 180 on Nov 14; Julián prefers 30). Email anyone (Nov 14, "Joey's not in
  FUB, Shawna emailed toward Jennifer Murphy"): email action → a team member by name (TEAM_EMAILS: joey joeyd@bcolv.com +
  TEAM_EMAILS setting) or an email address he typed goes straight there (approval as usual, no FUB contact needed); "send
  Joey Lisa Dragos' contact info" appends Lisa's real phone/email from FUB; the sent note is logged on Lisa (aboutId). Boss actions also: schedule (personal = his gmail
  calendar or business = bcolv calendar via the Shawna Mailer (bcolvCall action event/events; Boeckle's Workspace
  blocks outside edit sharing, Nov 9); asks "personal or
  business?" if he didn't say; + FUB note, adds new people); calendar shows both, lookup (FUB summary), hot (Tier A list), voicememo (shawnaVoice:
  ElevenLabs TTS, ELEVENLABS_API_KEY + ELEVENLABS_VOICE_ID = her Vapi voice; Reply YES first; text bubble then MP3; testVoiceMemo), callme
  (vapiCall: Vapi POST /call to Julián only; VAPI_API_KEY, VAPI_ASSISTANT_ID, VAPI_PHONE_NUMBER_ID; no AI calls to clients without consent).
- Nov 11 fixes: no "No Name" contacts. Unknown numbers (not in FUB, not in his iPhone contacts) → `newNumber`: Shawna
  replies (they texted first), asks their name once, max 3 replies; added to FUB (tag Texted In) only once Groq hears
  their name; "New Numbers" sheet tab. `realFirst` never greets anyone as "No". Shawna reads the real text thread from the
  Mac (`bbThread`, BlueBubbles GET chat/<guid>/message) + 15 FUB notes (`personHistory`). Replies go back on the chat
  they texted from (BB_CHAT_<number>, so Google Voice/Android get SMS, not iMessage). Groq JSON also returns name +
  intent: `learnFromReply` saves a missing name; `applyIntent` tags `Not Now` (funnel moves them to Long-Term Nurture, no
  Hot/Warm) or `Not Interested` (drip paused). Vapi calls: Groq pulls the caller's name; new callers without one are
  "Caller 702-…", never No Name. Email assistant `processEmailAssistant` (5-min tick, 7am-10pm, Shawna Mailer v3
  actions inbox/reply): unread emails from FUB contacts → reply as Julián; EMAIL_ASSISTANT draft (default, Gmail draft +
  text to Julián) / auto / off; sensitive ones only drafted. Numbers saved in his iPhone contacts stay ignored (personal).
- Vapi sync (Nov 11): `syncVapiAssistant` (hourly from autoUpdateFromGitHub, only when changed; `updateVapiNow` by hand)
  PATCHes the Vapi assistant: system prompt `vapiPrompt()` (built from SHAWNA_FACTS + Shawna Knowledge: one question at a
  time, never ask for the phone number, rates → lender/Julián, Chris Voss), tool `lookup_caller` (server = web app ?vapi=,
  vapiWebhook answers `tool-calls` with `vapiLookup`: FUB name/stage/tags/last notes), endCallMessage, startSpeakingPlan
  waitSeconds 0.8, multilingual (transcriber deepgram nova-3 'multi', ElevenLabs *_v2_5 voice; prompt: answer in the caller's
  current language; texts too). Needs VAPI_API_KEY + VAPI_ASSISTANT_ID. Saved-in-contacts numbers stay ignored unless
  Shawna was already talking with them (NEWNUM_ pending); FUB contacts always get Shawna whether saved or not. First texts to new numbers: if the iMessage is "Not
  Delivered" (Android/Google Voice), `bbDelivered` → resend as SMS; the working chat is saved in BB_CHAT_<number>.
  New numbers keep getting Shawna (Dec 16, his ask "keep Shawna texting until I step in as usual"): no 3-reply cap, no going
  quiet on personal-sounding texts (escalate → one heads-up to him, she still answers); his own text to them = 6 h his; ≤40/day.
  Test numbers: 2493 = Julián's Google Voice 702-763-1554, 2492 = friend; both tagged "Test - do not market".
- Settings tab (Nov 11): Script Properties UI is read-only past 50 entries, so Julián adds keys in the sheet's "Settings"
  tab (name in A, value in B); `applySettings` (5-min tick) saves them to Script Properties and erases the value.
  `cleanupProperties` (hourly) deletes old REM_/AI_MUTE_/AI_SENDING_/NEWNUM_ entries.
- Memory (Nov 11): BOSS_HISTORY 14 days / 30 msgs (<8.5 KB). `personTimeline` = texts (bbThread, falls back to BlueBubbles
  message/query) + 2 weeks of Gmail both ways (`emailHistory`, Shawna Mailer v4 action search) + FUB calls/voice memos/
  notes; boss `read` summarizes it with Groq; client text replies also get their emails. Client auto replies are paced
  like a person (AI_PENDING, `humanDelay`: read + type + think time with jitter, halved in a live back-and-forth, max 120 s,
  plus the 1-min queue tick → ~10 s to 3 min; ASSISTANT_INSTANT=on to send at once); Julián's own commands stay instant.
  `unanswered` skips threads whose last message is from Julián/Shawna, test contacts and "No name".
- Email briefs (Nov 11): processEmailAssistant (unread inbox + FUB "Received" via checkClientEmails) no longer makes
  Gmail drafts or "X emailed you" alerts: it texts Julián "📧 X emailed you: <summary>" + the reply Shawna would send;
  BOSS_PENDING kind email (threadId, valid 6 h) → YES sends in the thread; "change it…" rewrites. EMAIL_ASSISTANT=auto
  sends non-sensitive replies and tells him after. FUB note "Shawna suggested reply".
- Email threads (Nov 11): Shawna Mailer v5 `reply` answers the client's latest message in the thread (reply), or reply-all
  to Julián's latest when the thread is only his (campaign) — never to himself. Boss `email` replies in the latest thread
  with them from 60 days ({from: to:} search); with mailer <5 only threads whose latest message is theirs.
- Campaign replies (Nov 11): checkClientEmails sees FUB "Received" emails (FUB hides bodies) → mailer search from:<their
  email> → processEmailAssistant(list) drafts/intent even if Julián already opened it. ask/read/unanswered send an
  instant "On it 👀 one sec." before the slower answer. FUB sends drips through a connected Gmail (email account 683781,
  gmail threads since Nov 10); replies arrive there.
- Boss action `ask` (Nov 11): answers any question from all sources at once: personTimeline for named people, FUB
  notes feed (calls/texts/emails/notes, 40 newest) + newest contacts, BlueBubbles chat/query latest threads, Gmail
  search (Groq writes the query; mailer v4), Website Leads + Sign-Ins tabs, both calendars (7 days) → Groq answer.
  Alerts that matter: client texts Groq marks important/escalate → notifyJulian (once per person per 2 h, even with
  TEXT_ALERTS off); every real Vapi caller → notifyJulian with the summary.
- Scheduled texts (Nov 11): boss text with "when" (Friday / next week / in 2 weeks; default 10:00, nudged into 9am-9pm) →
  approval shows the time; YES → Text Queue row step "scheduled" (editable in the tab), sent by processTextQueue via
  `sendApprovedText` (Julián-approved: respects Text Opt-Out, not the Text OK tag). "cancel the text to X" → unschedule.
  agenda lists scheduled texts.
- Multi-requests (Nov 11): routing may return {"actions": [...]} (≤5); bossCommand runs `doAction` for each in order (each
  answers separately; approvals get numbered). Routing maxTokens 1000.
- groqChat(key, model, messages, {maxTokens, noPick}) (Nov 11): default max_tokens 900 (routing 700; Groq free tier counts
  requested max_tokens against tokens-per-minute), waits Groq's "try again in Xs" up to 20 s; routing model 404 →
  llama-3.1-8b-instant saved as GROQ_ROUTER_MODEL; "give me a minute (<reason>)" names the cause; ask/read context capped
  at 12k/8k chars. Earlier: reasoning_effort low for gpt-oss (thinking counts toward tokens; 400 cut off JSON);
  on 400 json_validate_failed it uses error.failed_generation if it parses, else retries once.
- Boss routing model (Nov 11): GROQ_ROUTER_MODEL (default openai/gpt-oss-20b, separate Groq rate bucket); main model is the
  retry. "give me a minute" = Groq free-tier rate limits.
- Boss reliability (Nov 11): routing prompt is slim (no SHAWNA_FACTS; last 12 history msgs ≤250 chars); groqChat waits and
  retries once on 429/5xx; if both routing tries fail she says "give me a minute…" once and throws so runBossCommand retries
  (3x). Boss action `agenda` (today/week): both calendars + FUB open tasks (tasks?assignedUserId&isCompleted=false) +
  waiting texts + pending email approval.
- Assistant upgrades (Nov 11): approvals queue BOSS_QUEUE (numbered #n, 6 h; plain YES = newest; "YES 2"/"NO 2");
  `addPending` everywhere (text, email, voice, deal, event). `agendaText(week)` shared by agenda + `morningBriefing`
  (8am daily trigger; MORNING_BRIEFING=off; adds overnight email opens + duplicate count). `weeklyScorecard` Fridays 9am
  (text + email; counters via `stat()` in STAT_<week>: calls, booked, shawnaTexts, neededYou, emailsIn, approved).
  Deal signals: Groq "deal" (offer/under_contract/closed/listing) from texts, emails, calls → `suggestDeal` (YES → `moveDeal`
  moves/creates the FUB deal + contact stage). Vapi bookings: appointmentISO checked against both calendars → FUB
  appointment if found, else pending kind event (YES adds it). `findDuplicates` nightly → "Duplicates" tab. Boss prompt
  "BE A REAL ASSISTANT": never stuck, closest action, one short question if needed.
- Rich texts (Nov 11): website bookings send a tap-to-add calendar invite (`icsInvite`, .ics with 30-min alarm) under the
  confirmation; any text bubble with a listing link (zillow/redfin/realtor/realscout/…) gets its og:image sent as a photo
  bubble (`listingPhoto`, cached 6 h; blocked sites just send the link). Julián rejected numbered quick replies (too old
  school). Tapbacks/typing/effects need a newer Mac + BlueBubbles Private API.
- Tasks from the text thread (Nov 11): agenda lists up to 10 open FUB tasks numbered (AGENDA_TASKS); "do 2" → taskstart
  (Groq drafts the text from personTimeline → BOSS_PENDING with taskId; YES sends and checks the task off; call tasks get
  a briefing + optional text); "done 2" / "clear the old tasks" → taskdone. `cleanupOldTasks` (daily, hourly hook)
  completes automatic reminder tasks older than 7 days. Groq falls back to GROQ_FALLBACK (default llama-3.1-8b-instant)
  when the main model keeps failing.
- Boss prompt has an "understand him like a human" section: casual/urban/voice-to-text phrasings mapped to actions
  (e.g. "who I ain't hit back" → unanswered, "bet"/"run it" → yes). Add new phrasings there when he reports a miss.
- Nov 11 (later): boss commands parse more robustly (retry with short history; "yes please" repeats the offered action).
  New boss actions: read (latest texts via bbThread + latest unread email via mailer inbox or FUB email notes),
  unanswered (TEXT_LOG + unread inbox), allow (`allowShawna`: names → numbers from FUB or his phone contacts →
  SHAWNA_ALLOW). Allowed numbers / "Hey Shawna" threads get `shawnaDirectReply` (no FUB entry). "Hey Shawna" in a text
  Julián sends anyone → SHAWNA_ON_<number>, Shawna joins that thread as his AI assistant. Claude can allow people by a
  FUB note on 2221 with subject "Shawna allow" (one name per line; `processAllowNotes` hourly → "Shawna allow - done").
- Live info (Nov 11): `liveInfo(text)` adds today's rates (`ratesText`, same feed as the site card) when a text mentions
  rates/loans (RATE_Q), and a web answer (`webAnswer`: Groq GROQ_WEB_MODEL, default groq/compound-mini, cached 1 h) for
  current things (WEB_Q: market, news, sports, events…) to client replies, "Hey Shawna" chats and boss action `research`.
  Prompt "WELL ROUNDED": explains loans/process, chats about the world; current numbers only from LIVE INFO. Vapi prompt
  includes today's averages (never their own rate). "Hey Shawna" (also hi/yo, shauna/shwna; not "Shana") answers
  instantly at any hour, and client replies in that thread skip pacing for 3 h (SHAWNA_ON_); if she can't, Julián is told.
  notifyJulian alerts go into BOSS_HISTORY + LAST_ALERT_WHO, so "what does the email say?" reads that person.
- Campaigns + tags (Nov 11): `personCampaigns(id)` = FUB action plans (running/paused/finished; names cached 6 h) + pending
  Text Queue rows; shown in personTimeline (read/ask), lookup ("what campaigns is Dan on") and client-reply context
  (CAMPAIGNS: don't repeat what a drip is about to say). FUB mass-email Campaigns aren't in the API. Groq JSON "tags"
  (SHAWNA_TAGS: moved_away, agent, referral_partner, relocation, seller, investor, has_agent, bought_elsewhere, renter,
  past_client) → `applyShawnaTags` from texts/emails/DMs + note "Shawna tagged: …". Boss action `tag` (add, "remove:").
  checkClientEmails ignores FUB "Received" copies of his own emails (relatedPeople sentByPerson false) and counts them
  as his reply. Margaret Anjewel 1970 (moved to Nashville): Referral Partner, Partner, Moved Away.
- Call notes (Nov 11, option 1): Julián records calls on his iPhone (native recording, both sides hear the notice),
  copies the transcript/summary from Notes and texts Shawna "call notes <name>" + paste (or the "Send call to Shawna"
  shortcut). Webhook `stashCallNotes` keeps long text whole in cache ([callnotes:key], 6 h; CALL_NOTES_RE); bossCommand skips
  routing → `callNotesParse` (Groq: who, summary, details, next, followup date/type, tags, intent, deal, text, email) →
  action `callnotes`: resolvePerson (creates new), FUB call log + "Call notes" note, follow-up task on the agreed day,
  applyShawnaTags/applyIntent/suggestDeal, pending follow-up text (long: 6 h to approve) + recap email from bcolv.
  Unknown/ambiguous name → asks; a short reply within 30 min (CALLNOTES_WAIT) names it.
- Saw-you-called (Nov 11): after a Vapi call from someone already in FUB with Text OK (no recap consent path), Text
  Queue step `call-followup` (~1 min, 9am-9pm): "Hey X, it's Julián. Saw you just called… good time to call you back?"
  Fast replies (Nov 11, Julián: never longer than 10 s): auto and backup modes sleep 3-8 s in the webhook and send (no
  1-min queue; skipped if he texted them meanwhile); ASSISTANT_FAST=off restores the old pacing/backup hold; humanDelay
  max 10 s. Self-texts on the business line (shortcut run on the business iPhone, 2571 → 2571) with "call notes" go to
  Shawna (deduped SELF_ cache); other self-texts are ignored. Vapi: when they ask for Julián, Shawna offers to answer
  their questions in the meantime.
  Vapi versions: syncVapiAssistant PATCH publishes (v35-37 on Nov 11); the dashboard "Draft" is an old local draft, never
  publish it (it has the old receptionist prompt).
- Nov 12 fixes (Lisa thread): STOP opt-out only when the WHOLE text is an opt-out word ("End of Dec you said?" had
  tagged Lisa Dragos 2223 Text Opt-Out; restored Text OK + note). Prompt: few emojis (not every text), paragraphs for
  longer replies, read the whole thread. `rememberJulianText`/`julianVoice` (JULIAN_VOICE, his last 40 texts to FUB
  contacts) → "HOW JULIÁN REALLY TEXTS" in assistantPrompt (persona julian). `detectMeeting` (his outgoing texts and
  client texts matching MEET_HINT; router model reads last 14 thread lines; agreed day+time → calendar event + FUB
  appointment unless one exists, MEET_<id>_<time> dedupe) → notifyJulian + pending kind `invite` (YES texts an .ics).
  Alerts: escalated/sensitive texts say "This one's for you. Want me to write the reply?" (not "I'm handling it");
  LAST_ALERT_ID makes "Lisa" resolve to the Lisa she just alerted about. Router text action "draft": true →
  `draftThreadReply` (whole bbThread + notes + campaigns; no price promises); replying to a text is a text, not email;
  router-invented emails/phones are scrubbed unless he typed them. `liveInfo` opens links (`pageText`, cached 1 h).
  His own texts to FUB contacts are logged as notes "Text from Julián" (Nov 12, his ask). Umar Tomlin 703 = his uncle:
  Trash + Deceased (Nov 12). Lisa Dragos: Onyx Crest walkthrough with Tom, Sat Nov 14 9:30am (FUB appointment 3102).
  Calendar sync (Nov 12): `syncCalendars` (remindUpcoming tick, every 15 min) copies the next 30 days of bcolv calendar
  events (mailer action events) and his FUB appointments onto his personal Google Calendar ("[synced by Shawna]" in the
  description; CALSYNC map; skips ones already there; removes copies when the source moves/cancels). Synced copies get no
  15-min client reminder texts.
  Showing flow (Nov 12, `showingFlow` in index.html): step 1 pick a day/time from his calendar (slots kind showing) or
  "Not sure yet, after talking with Julián"; step 2 home (optional), pre-approval, agent, contact → sendLead + bookSlot
  (property "Home to be chosen with Julián" if blank). The one-home agreement + Duties Owed is emailed even without an
  address: property AGREEMENT_TBD = review copy (sign.html shows it read-only; signAgreement refuses it). Every website
  lead → notifyJulian "🌐 <type>: <name>"; every site booking → "📅 Booked on your site". Shawna: no "Hi Unknown" in voice
  memos; "Hey Shawna" threads expire after 3 h; friends/family threads: she stays out 6 h after Julián texts them
  (AI_LASTME_) and never pitches calls/real estate; bbSend sends one message at a time per person (BUSY_ cache) so
  bubbles don't cross. Call notes: the shortcut can send "call notes <Notes title>\n<body>" after "Add Transcript to Note";
  "Call with X" titles become the name, phone-number titles the phone; the same notes twice are processed once (CNDONE_).
  Audio (Nov 12): bbWebhook transcribes audio attachments (`transcribeAudio`: BlueBubbles attachment/<guid>/download →
  Groq GROQ_WHISPER_MODEL, default whisper-large-v3-turbo; AUD_<guid> dedupe). From Julián/his business line: "Call
  with X.m4a" or >600 chars → call notes (name from the file name), else a spoken boss command. From clients: text
  becomes "(voice message) <words>" and flows as usual. iPhone voice bubbles are .caf; if Whisper rejects one, the client
  text says it couldn't be played. A spoken request from Julián (BOSS_VOICE cache, 2 min) makes `say` also send a
  voice memo of her answer (shawnaVoice, ElevenLabs) under the text. Notes can't add transcripts or share audio automatically (no Shortcuts action).
  To-dos vs calendar (Nov 12): boss `agenda` = `todoText(range)` (FUB tasks due today incl. past due / tomorrow / week,
  waiting texts, scheduled texts, approvals; AGENDA_TASKS keeps due dates); `calendar` = `calendarText(range)` (personal +
  bcolv, Shawna's synced copies skipped, de-duplicated). `agendaRange`: today unless "tomorrow"/"week". morningBriefing
  uses both (agendaText). "clear all"/"read all"/"delete all"/"clear everything" → past-due + today's tasks completed and
  waiting texts marked read (TEXT_LOG read flag); future tasks only one at a time; "no all"/"cancel all" empties the
  approvals queue; pendingLabel never says "undefined".
  Voice in → voice only out (Nov 12): with BOSS_VOICE, `say` sends just the voice memo (text if ElevenLabs fails) and
  keeps LAST_VOICE_TEXT; "transcript" / "text me that" / "text me back your voice memo" sends the written version.
  Already done: "I already called Dan" / "Lisa's handled" → taskdone for that person (their tasks due today or earlier,
  else their next one, even if not on the numbered list); "that's done" → LAST_TASK (the one "do N" started).
  Own numbers (Nov 12): `isOwnNumber` (business 2571, personal 1382, Google Voice 1554, ALERT/TEST_TEXT_TO, OWN_NUMBERS)
  never count as "waiting on you" (textLog skips them; agenda/unanswered filter them); his own reply to someone marks
  their waiting texts read (`textLogAnswered`); approvals addressed to the business number itself are dropped.
  "done N"/"do N" (Nov 12): handled without the router (regex fast path). Numbers come from his text; each is checked
  against open FUB tasks; a number not on the current list (already done, or a stale list) → Shawna shows the real
  open list, renumbered, instead of "which ones?". A view with no tasks never wipes AGENDA_TASKS.
  Folders (Nov 12): Julián's personal notebooks as sheet tabs (NOTE_FOLDERS: Golf Notes, Links [When, Link, Title,
  Note; title from og:title/<title>], SocialPod Notes, Personal Notes; any other name → "<Name> Notes"). Boss actions
  `jot` (save) and `notes` (read latest 8 or answer a question over the folder with Groq). Fast paths: a bare link →
  Links; "golf:/swing thought:", "socialpod:", "note to self:/personal:/jot:/write this down:" prefixes. `remember` stays
  for business facts Shawna uses (Shawna Knowledge tab).
  Nov 12 (Joey test call): vapiWebhook → `vapiEndOfCall`; any error still texts Julián "📞 A call came in" + Vapi's summary.
  Vapi prompt: email optional (asked once; "just text me" = never ask again, that's text consent), NEVER GET STUCK (any
  detail at most twice, then "Julián will confirm by text"), addresses read back once then spelled/"address to confirm".
  Summary textOk also true when the caller asked to be texted. `bossTextSafe`: texts to Julián that fail (Mac asleep)
  go to BOSS_OUTBOX and processAssistantQueue retries every minute for 6 h (notifyJulian + email briefs use it). Email
  assistant skips automatic replies (out of office, "thank you for contacting us", info@/support@); Victor Cohen 731's
  wrong Partner tags removed. Boss `emails`: one line per person (inbox, last 2 days or week, no system mail, nothing he
  sent) with a ≤12-word summary. Folders: Meeting Notes (weekly meetings with Joey) and Listings [When, Address, Status
  (Coming soon / Renovating / Active / Pending / Sold), Notes]; jotting an address already listed updates its status;
  prefixes "meeting:" and "listing:/coming soon:/renovating:".
  Team calls (Nov 12, Joey's test call landed in Joey's FUB and no alert came): vapiEndOfCall → callers whose number is a
  FUB user's (`teamNumbers`: users API phones + TEAM_NUMBERS setting, cached 6 h) get only a "📞 Team call" text, nothing
  in FUB; a matched/created contact that isn't Julián's (`isMine`: assignedUserId ≠ me or unreadable) gets a text only, no
  note/task; new phone leads are created with assignedUserId = Julián; createCallTask always assigns Julián. FUB users:
  Joey 1 (702-300-4349), Julián 2, Tana 3 (702-622-5232).
  Team assistant (Nov 12, Julián: Shawna is his assistant for the team too): `teamDirectory` {phone: name} (FUB users except
  Julián + TEAM_NUMBERS "7025551234 Joey, …"); vapiLookup tells Shawna "TEAM MEMBER: <name>" (take meetings/open houses/
  showings/dinners for Julián: what, day, time, place; no buyer questions, no email, no recap text). After a team call the
  requested appointment (summary appointment/appointmentISO now include requests) goes straight on his personal calendar
  and he gets "📞 <name> called" + summary + "📅 Added to your calendar". Nothing in FUB.
  Team extras (Nov 12): TEAM_EXTRA in Code.gs = Kayleigh 702-985-4247 + Lily (Joey's assistant) 925-395-7855. Team callers
  are also asked the recap question and always get the recap text (bbSend, no CRM). Shawna Log: one row per message
  (shawnaLogDone flips the "in" row to ok/error). Groq key is fine (223 calls/24h); silence = free-tier daily token cap
  on gpt-oss-120b; GEMINI_API_KEY backup saved by Julián Nov 12.
  Mac watch (Nov 12, "Shawna not working": Shawna Log stopped getting rows = texts never reached the script):
  `checkTextingMac` (remindUpcoming tick) pings BlueBubbles; down 10+ min → email NOTIFY_EMAIL + ntfy (every 3 h max);
  back → texts him "I'm back online".
  Full update (Nov 12, "what do I have today" missed calls/emails from while the Mac was down): bossTextSafe → `logAlert`
  (ALERT_LOG, 3 days); `whatsNewText` = calls Shawna took (FUB "Call with Shawna" notes) + alerts + unread inbox emails since
  WHATSNEW_AT (≥18 h, ≤3 days); agenda/morning briefing = calendar + what's new + to-dos (`agendaText`); "my to-do list"/
  "tasks"/tomorrow → todoText only.
  No prompts (Nov 12, Julián: "this isn't 2020"): Shawna's texts to him carry no reply instructions ("Reply YES",
  "do 2"/"done 2", "Text X to…"); she asks like a person ("Want me to send it?"); yesHint = "(#n)" only when several
  approvals wait. YES regex also takes sure/sounds good/perfect/do that/"yes please"/"yes to 2".
  Thanks (Nov 14: his "Thank You" after the Lisa text made a 2nd Lisa draft): a bare thanks/thank you/ty/appreciate it
  → boss fast path `thanks` ("You got it 🙏🏿"), never a new action; router prompt says the same.
  Email replies in the update (Nov 12: Ika Frogel 2029 replied 7:47am to the Re-Intro, missed while the Mac was down):
  whatsNewText also lists FUB "Received" emails (sentByPerson) from people active since the last update, skipping
  auto-replies (<2 min after a Sent one; Victor Cohen 731's 9:06 reply was 6 s after the Legacy email = auto-reply).
  BOSS_OUTBOX keeps retrying alerts for 24 h.
  Unsubscribe (Nov 12, Gina Bauer 1976 asked by email reply on Nov 11; tagged by hand): processEmailAssistant checks
  subject + their own words (quoted email cut off) against UNSUB_RE → `unsubscribeContact` (tags Unsubscribed + Do Not Email +
  Not Interested, pauses running plans, note, notifyJulian "🚫 X unsubscribed", no reply). Funnel + past-client loop skip
  Unsubscribed/Do Not Email. Auto-reply cutoff in whatsNewText is 45 s (Gina's real reply came 101 s after the email).
  Voice on request (Nov 12): typed "send me a voice memo"/"voice memo me…"/"…in a voice memo" (VM regex in bossCommand)
  → wantVoice; alone it re-sends LAST_SAY as a voice memo, with a request it does it and answers by voice. "Send Lisa a
  voice memo" still = voicememo action. Auto-replies (<45 s after a Sent email, `isAutoReplyEmail`, AUTOREPLY_<id>)
  no longer count as "replied by email" in activityScore.
  Follow-through (Nov 12, "which one? Ika Frogel, Tamika O'neal" then "who should I email?"): findOne keeps whole-word name
  matches (Ika ≠ Tamika), prefers LAST_PERSON (set whenever one person is resolved, 3 h); pronouns/missing who on person
  actions = LAST_PERSON; `askWhich` stores PICK_WAIT (action + options, 30 min) so a short answer ("Ika Frogel", "the
  first one", "2") re-runs the original request with personId; router prompt "FOLLOW THE CONVERSATION LIKE A PERSON".
  Campaigns (Nov 13): boss action `campaigns`: with who → `campaignDetailText` (each action plan: emails sent of total from
  FUB emails with actionPlanId/emailTemplateId, last one, next step + date from plan steps runAfterDays since enrolment,
  how many left; plus Text Queue texts sent/pending/skipped); without who → `campaignRosterText` (all running plans with
  counts, or one plan's people with "about N of M" by elapsed days). `planInfo` caches plan steps 6 h (APINFO_).
  Property lookup (Nov 13): boss action `property` → `propertyLookupText`: address → APN via county layer
  Address/Layers/FeatureServer/0 (Number/Direction/Name/Type/Parcel; PROP_ADDR_LAYER) → Assessor ParcelDetail.aspx?hdnParcel=
  <apn>&hdnInstance=pcl (plain GET; owner + mailing address, recorded date, values, lot, year built, sale) → router model
  summary; "who" saves a FUB note "Property records"; "Lisa's house" uses her FUB address. propertyDiscover (one-time,
  PROP_DISCOVERED=3) wrote "Property Lookup Setup.txt" in Drive. Names (Nov 13, Shawna created 2 empty "Emilee Durant"
  for Emilee Durrant 304; deleted): findOneRaw falls back to same first name + last name nameKey/editDistance ≤2;
  findDuplicates also groups "similar name".
  Every caller gets one text (Nov 12, Julián's ask): after any non-team call, Text Queue step `call-thanks` (~1 min,
  9am-9pm, sent via sendApprovedText: respects Text Opt-Out, no Text OK needed, one-time informational reply to someone who
  called, ends "Reply STOP to opt out"); callers who said yes to a recap still get the recap (and Text OK). Joey's Nov 12
  call: Shawna went silent after he spelled his email (audio: he said "Hello" twice, ~40 s of nothing) = the AI model
  stopped answering mid-call, most likely Groq free-tier rate limits on a long prompt; recommended moving Vapi's model to a
  paid provider (e.g. OpenAI gpt-4.1-mini in Vapi) or a paid Groq tier.
  syncVapiAssistant now GETs the assistant hourly and re-pushes the prompt + lookup_caller tool whenever Vapi's live prompt
  differs (e.g. an old dashboard draft got published); the model/provider Julián picks in Vapi is kept (Nov 12: he moved
  the phone brain off Groq to a Vapi-billed model).
  Vapi calls from his own phone (boss) now text him "🧪 Test call logged" + the recap a caller would get.
  Vapi let-them-end-it (Nov 14, Randall Cole call: Shawna said the long goodbye, then endCallMessage repeated it): vapiPrompt
  "LET THEM END IT" (one short natural line after "that's it", wait for their bye, then end call silently); endCallMessage "Take care!".
  Call replies early (Nov 14, Randall called 8:02am, recap waited for 9am): processTextQueue sends call-recap/call-thanks/
  call-followup from 8am (TCPA window 8am-9pm); everything else still 9am-9pm.
  Recap is guaranteed (Nov 14): a caller who said yes always gets the call-recap (generic line if the AI wrote none); only
  an earlier recap in 6 h blocks it (not a thank-you). One call text per person per 6 h (`recentCallText`; Randall's call-back 12 min later had sent a 2nd "thanks for calling").
  bbSendNow marks every script send AI_SENDING_ (so its echo isn't logged "Text from Julián"; dedupe JTXT_<guid>) and runs
  darkHands. Recap prompt: the text IS the recap (never "I'll text you a recap").
  Call recordings by text (Nov 14, his ask: "like getting the voicemail"): vapiEndOfCall → `queueCallAudio` (CALL_AUDIO, calls ≥8 s)
  → `sendCallAudio` (processAssistantQueue, ≥45 s after the call so the summary lands first): "🎧 Call recording: <name> (x min)"
  + the Vapi recording as "Call with <name>.wav" (bbPostAttachment) to his phone; retries 20x / 12 h; >60 MB → link note.
- iMessage from an Apple ID email (no phone): webhook matches FUB by email and Shawna replies to that address (bbSend
  accepts emails). Toll-free senders (8xx) are never added as leads.
- Open to everyone (Nov 9): any number texting the business line gets Shawna (no Text OK needed, they texted first).
  Not in FUB → added (source "Text message", tag "Texted In") unless saved in his iPhone contacts (macContactByPhone,
  cached 6h; personal people are left alone) or SHAWNA_NEW_NUMBERS=off. Tag `No Shawna` opts a contact out. Up to
  ASSISTANT_MAX_PER_DAY (12) replies per person per day.
- ASSISTANT_PERSONA = julian (default, Nov 9): Shawna's client replies are written AS Julián, first person, no intro; if a
  client sincerely asks if it's AI she says yes (never denies). shawna = replies as his assistant with the intro. California
  numbers (CA_AREA_CODES) always get the shawna version + intro (CA bot disclosure law, Julián's choice Nov 9). Prompt has
  human/Chris Voss texting examples, catch up first, 1-2 emojis; temperature 0.7.
- Shawna remembers: BOSS_HISTORY (last 16 messages with Julián, 3 days) is sent to Groq with each command; "remember …" adds
  a row to the Shawna Knowledge tab. Calls: no summary from Vapi → Groq writes one; Julián's own test calls get no task.
- Julián's texts to Shawna go through runBossCommand: script lock, "Shawna Log" sheet tab (in/ok/error), failures retried
  by processAssistantQueue up to 3 times (BOSS_RETRY), then he's told. Check that tab first when something "didn't respond".
- Talk to Shawna (`bossCommand`): texts from Julián's personal phone (ALERT_TEXT_TO / TEST_TEXT_TO) to the business
  number are commands: text a contact (always "Reply YES" first, BOSS_PENDING, 30 min), note, task, who emailed,
  today's calendar, add a contact (resolvePerson: a phone he gives is looked up first, then the name; nobody found → created right away
  via FUB events, tag "Added by Shawna", and the text/note/task/appointment still happens), or bigger work /
  anything she can't do → "Requests for Claude" sheet tab + FUB note subject "Claude request" on contact
  2221 (REQUESTS_PERSON_ID; Julián's test contact, phone = his personal phone).
  Reverse (Nov 21, his explicit OK "you could run Shawna commands"): FUB note on 2221 subject "Shawna command" (by user 2,
  <6 h old) → `processShawnaCommands` (5-min tick, one per tick) → runBossCommand('[from Claude] …'; the tag shows in the Shawna
  Log, stripped before routing) → answers go to his phone; note renamed "Shawna command - done". SHAWNA_COMMANDS=off stops it.
  Approvals still need his YES. An hourly scheduled task (9am-8pm PT)
  wakes this Claude session: GET notes?personId=2221, do each "Claude request", PUT the note subject to
  "Claude request - done", and text him the result with a "Send text" note on 2221. Chat answers otherwise.
- Shawna email: `google-apps-script/bcolv-mailer/Code.gs` runs in Julián's julianc@bcolv.com Google account as a web app
  (BCOLV_MAILER_URL + BCOLV_MAILER_KEY in the main script); `sendFromBcolv` emails FROM bcolv (FUB tracks it via the
  connected inbox). bossCommand action "email" (Reply YES first). `testBcolvMailer`. Mac contacts: `macContact` searches
  his iPhone contacts synced to the texting Mac (BlueBubbles GET contact) when a name isn't in FUB and no number given.
- Shawna on the phone (plan, Nov 9): Vapi assistant (Groq model, Google Calendar tools, free Vapi number; ~$10-15/mo
  for ~90 min) answers forwarded missed calls (carrier no-answer forwarding). End-of-call report → `vapiWebhook`
  (?vapi=VAPI_KEY; `setupVoice` prints the URL) → FUB person by phone (or new, source "Phone call", tag Phone Lead) +
  note (summary, transcript, recording) + call-back task. Recap text (Nov 11): Shawna asks on the call "okay if I text you a
  quick recap?"; only a clear yes (Groq textOk) → tag Text OK + consent note + Text Queue step call-recap (recap + booked
  appointment), 9am-9pm. Otherwise no texts to callers (a call alone isn't text consent). Email briefs skip messages with
  no new words from the client (bounced copies of his own email). Greeting
  must say the call may be recorded (Nevada all-party consent, NRS 200.620). His own calls: iPhone native recording
  (both sides hear a notice; also ask verbally) → paste summary to Claude to log; FUB Calling add-on (~$39/mo, admin) later.
- `fub-connector/worker.js` — Follow Up Boss connector for Claude (Cloudflare Worker "fub-claude",
  MCP server). Tools: hot_list, search_people, get_person, update_person, add_note, log_call,
  create_task, list/start action plans, pipelines and deals, email templates, and `fub_api`
  (any FUB endpoint; DELETE needs confirm). Prefer `fub_api` over adding new tools, because a
  running thread doesn't see tools added after it starts. Julián updates the Worker by pasting code
  in Cloudflare → Edit code → Deploy.

## Follow Up Boss facts
- Deceased contacts: stage Trash + tag `Deceased` (Jared Weiss 437, Don Alves 471, Bishop Cooper 460; Nov 2).
- Shared brokerage account: Joey DeBenedetto (Broker, admin, user 1), Julián (Agent, user 2), Tana Cogan (Agent, 3).
  Julián can't create Automations or enable texting (admin must submit texting registration); his email isn't
  connected to FUB yet. Scoring and funnel only touch contacts assigned to user 2 (checked via GET me).
- Tags: every scored contact has one of `Tier A` (Hot) / `Tier B` (Warm) / `Tier C` (Nurture or Cold), refreshed
  nightly. `Intake Tier A/B/C` = how strong their sign-up was (an input, never overwritten). `Hot`/`Warm` tags are
  never added automatically for Farm, Legacy or "Not DNC checked" contacts.
- Funnel (`runFunnel`, after daily scoring at ~7am PT so emails land in the morning), max 50/day. The API can't touch Automations 2.0 (403), but on Oct 31
  Claude found it can still create/start **Action Plans**: JC Hot 22, JC Warm 23, JC Legacy Re-Intro 24, JC Farm Best 25,
  JC Long-Term Nurture 26 (FUNNEL.plans; stopOnContacted false). API-started plans begin Paused, so the script PUTs
  status Running; it pauses the old JC plan on stage moves/pauses. Tested: Hot 1 delivered to test contact 2221 (Trash).
  Welcome email: open-house sign-ins and website account/guide sign-ups get FUB plan "JC Welcome (sign-in)" (29,
  HTML template 183, emails/welcome.html) right away; the funnel waits 2 days after `created` before starting the drip.
  Re-intro: contacts in FUB 30+ days with no funnel stage (not Farm) first get plan "JC Re-Intro" (30, HTML template 184,
  emails/reintro.html, "It's been a while"); Funnel tab records `reintro-<stage>` and their real drip starts 4+ days later.
  "Old" also = created before LIVE_SINCE (Oct 28-29 bulk import; FUB created = import date). Bug on Nov 1: first run
  skipped re-intro for 50 people (Hot 1/Warm 1/Legacy 1 went first). FUNNEL.rerun sends those 46 (not Emilee 304,
  bounced 267/422/427) the re-intro on Nov 3 and their paused plans resume at email 2 after 4 days (start() resumes a
  paused plan for the stage instead of restarting). Legacy after re-intro uses plan 33 (Legacy 2-4).
  `juliancrider.com/?showing` opens Request a showing.
  Short links (Nov 20, Shawna sent a page that didn't exist): folders consultation/ book/ call/ showing/ tour/ value/ home-value/
  sell/ listing/ relocate/ relocation/ signin/ openhouse/ start/ redirect to the ?x screen; 404.html sends any other path to the
  closest screen (consult/book→?book, tour→?showing, value→?value…) or home. SHAWNA_FACTS: only those links, never invent one.
  Farm – Best get "JC Neighbor Note" (31, template 185, emails/neighbor-note.html) first instead; plan 25 now starts at
  Farm Best 2 (template 177 retired). Open-house form asks "Do you live in this neighborhood?"; Yes → tags `Open House
  Neighbor` + `Likely Seller`, plan "JC Neighbor Welcome" (32, template 186, emails/welcome-neighbor.html) instead of 29,
  then the Farm drip (no Neighbor Note). `juliancrider.com/?value` opens the home-value form.
  Plain-text drip templates 141-180 end with "<p>Julián</p>" + EMAIL_FOOTER (name, title, brokerage, phone, site,
  Instagram, address, license, reply-stop); applyEmailFooter runs once per EMAIL_FOOTER_VERSION from the hourly update.
  When rewriting a template, keep the <!--jc-footer--> part (or bump the version to re-apply).
  Newsletter/content-drop sends: plans 27/28 (templates 181/182, emails/*.html). Contacts tagged "Test…" are skipped.
  The JC tags are still added so Smart Lists show the stage: Hot → `JC Hot`, Warm → `JC Warm`, Legacy →
  `JC Legacy Re-Intro`, Farm – Best → `JC Farm Best`, Tier C (not farm/legacy) → `JC Long-Term Nurture`; after
  25/65/25/60 days they move to Long-Term Nurture (old JC tag removed). `Text OK` people get "<tag> + Text" for stages
  in `FUNNEL.textLive`. Nothing is tagged for a stage until it's in `FUNNEL.live` — flip those in Code.gs when Julián
  says an automation is built (auto-update deploys it within the hour). Replies never stop it. Pause = stage Active Client/Pending/Under
  Contract/Closed or tag `Pause` → JC tag removed; when that clears they restart in Long-Term Nurture. Never starts
  no/bad email, `Bounced` (unless they also have `Opened Email`; bounced people's JC plans are paused once, BOUNCE_CLEANED;
  trackEmailOpens tags bounces), past clients/sphere/trash, Has Agent. In each FUB automation, turn OFF stop-on-reply. "Funnel" sheet tab tracks stage. Text templates: JC Hot Text 1–3
  (31–33), JC Warm Text 1–2 (34–35), JC Nurture Text 1–8 (36–43). `juliancrider.com/?book` opens Book a consultation
  directly (link for Instagram/text auto-replies); site has no sms: links (they open the booking flow).
- Closed client loop (Nov 10, `runPastClientLoop`, after runFunnel each morning; PAST_CLIENTS in Code.gs): Julián only
  moves deal cards. `syncDealStages`: Hot Buyers/Listing Prep/Active Listings → contact stage Active Client; Offer/Due
  Diligence/Loan/Appraisal → Pending; CLOSED (25/26) → Closed (never backwards). Signed buyer agreement → deal card in
  Buyers › HOT BUYERS (`dealForAgreement`). Loop from closing date: day 3 text (email if no Text OK), day 7 email, day 30
  review ask (waits for Script Property REVIEW_LINK), day 60 referral ask, quarterly check-ins (4 rotating), yearly
  anniversary (FUB field customClosingAnniversary if set, also for older clients; filled in at closing); Closed → Past Client after day 30. Tag "past client" (older clients) → quarterly only, first 30-60 days out,
  JC drips paused, funnel skips them. Emails via sendFromBcolv (bcolv), texts via Text Queue (Text OK only). "Past Clients"
  sheet tab; max 15/day; skip tags Pause / No Past Client Loop / Deceased / Has Agent. `previewPastClientLoop`.
- Listing flow (Nov 13, `runListingFlow` after runPastClientLoop each morning; LISTING_FLOW): Sellers pipeline cards in
  Listing Prep 20 / Active 22 / Offers 36 / Due Diligence 24 + Appraisal 29 (escrow) → next due message (prep d0/d3, live d0,
  weekly check-in every 7 days, price talks d14/d21, offer d0, escrow d0/d7) drafted to Julián (bossTextSafe) and queued
  for YES (text if Text OK, else bcolv email). LF_STATE per deal; "Listing Flow" sheet tab; max 4/day. Sellers who close
  (stage 26) get PC_SELLER_<id> → sellerSteps wording for pc-3d/pc-1w in the past-client loop. Evergreen = plan 26 JC
  Long-Term Nurture (24 emails, monthly then every 60 days); 0 running on Nov 13 because the funnel fills hot/warm/legacy/
  farm first and hands off after 25-65 days.
- Deal flows (Nov 13, from Julián's Drive "Deal Flows/Deal Stages" boards, old ISLUXURY/Ivan Sher Group/BHH branding and
  Asana/Calendly/Amitree/Mailchimp steps dropped): LISTING_FLOW also covers Buyers pipeline 19 'buyer' (d0 Duties Owed link,
  d7, every 14 days "line up 2 or 3 homes"), 21 'boffer', 28/23 'bescrow' (d0 timeline + wire-fraud note, d7, d14) and
  Sellers 37 'lost' (every 21 days). Seller prep d0 + buyer d0 carry a Duties Owed signing link ({duties}, skipped if tag
  `Duties Owed signed`). Duties-only signing: createDutiesLink(name,email,phone,'seller'|'buyer') → Buyer Agreements row
  with property "DUTIES ONLY · <role>"; sign.html hides the agreement; signDutiesOnly → PDF, email copy, FUB tag
  `Duties Owed signed`, notifyJulian. Deal parties: boss action `dealparty` ("TC for Lisa's deal is …", "title for Lisa
  is …", "default TC is …") → DEAL_PARTIES_<personId> / DEAL_TC_DEFAULT + FUB note; at escrow day 0 draftPartyHeadsUp
  drafts emails to TC/title for approval (or asks Julián who they are).
- Escrow timeline (Nov 13, from his Amitree templates): bescrow/escrow steps add day-2 earnest money (wire safety), buyer
  day-9 due diligence, seller day-3 HOA/disclosures, and closing-date steps (`close: N` = N days before the deal card's
  projectedCloseDate: utilities/movers 7, loan check 5, walkthrough/keys 2, signing 1). `createEscrowTasks` (ESCROW_TASKS,
  ESCT_<dealId>) makes FUB tasks dated from acceptance once, and from the close date once it's on the card (asks him for it).
- Sellers (Nov 13): juliancrider.com/?sell = `sellPresentation` (listing presentation as a page: pricing, prep, marketing,
  weekly updates, offers→closing, Duties Owed; no stats/promises); ?listing = `listingFlow` (address, timeline, listed now?
  → polite no, at the home / video first) → sendLead "Listing appointment" + pickTime kind `listing` (MEETINGS.listing,
  60 min, location = address, tags Likely Seller + Listing Appointment, task "bring the CMA", text links ?sell). Both on
  Homes > Home value. Closing gift: syncDealStages makes one task "Send a closing gift to X" when a deal entered CLOSED in
  the last 14 days (GIFT_<dealId>). Vendor list: blank fillable "Preferred Vendor List" PDF in Drive Deal Flows for Joey;
  when it comes back, load it into a "Vendors" sheet tab for Shawna (not into the repo).
- Client pages (Nov 13): juliancrider.com/?client=<token> (`clientPage` in index.html; GET ?action=client →
  `clientPageData`, first name only). "Client Pages" sheet tab, one row per item (kind page/home/feedback/update/note; the
  page row holds role buyer|seller + address); CPAGE_<personId> = token. Boss action `clientpage` (`clientPageCommand`):
  "make Lisa a client page", "add <links> to Dan's page" (pageMeta: og title/photo/description), "feedback for Lisa's
  house: …", "market update for Lisa: …", "note for Dan: …", "send Dan his page" (approval; text if Text OK else bcolv
  email). Buyers tap Love/Pass/Tour (+ optional note) → POST clientReact → Reaction cell, FUB note, notifyJulian. Weekly
  listing (la-w) and buyer (lb-w) flow texts add the page link when one exists.
- Client pages v2 (Nov 20, Julián: "most extensive data-driven private page… they might be selling more than one… there was no
  address so the private page shouldn't have went out"): clientPageData (cached 10 min, CPD_<token>) returns properties (Client
  Pages rows kind 'property': address + facts JSON from `propertyFactsFor` = parcelForAddress → parcelFacts, never the owner; filled
  once, retried every 6 h; the old head address is migrated to a property row), deals (FUB deal card → DEAL_STAGES key, days in
  stage, price, projected close) and dutiesSigned. Page: Where we are (5-step path), each home (Google Maps embed, fact tiles, "What
  the numbers say" = $/sq ft at last sale, owned since, list $/sq ft, list vs last sale, only from real numbers), Public record,
  Before photos checklist (ticks in localStorage), showing feedback / market updates / notes with counts, Documents (Duties Owed
  status), buyers: homes + Loved/Tours/Passed counts + today's rates. Several homes → chips. Boss: "address for Charles: 123 Main St"
  (fast path) / "Charles is also selling …" / "remove … from Charles' page" → clientPageCommand adds/removes property rows.
  runListingFlow: a seller page is created/linked only when an address is known (deal name "… · 123 Main" or the contact's
  address); otherwise the heads-up asks Julián for it. Deal-flow auto messages now go the NEXT day at 10am (heads-up the day
  before so he can prepare; AUTO_DELAY_H hours overrides). Charles Walton 2484's page went out Nov 20 with no address.
- 21-day check-ins (Nov 13, `runTouch21` after runListingFlow; TOUCH21): his Text OK contacts (not agents/partners/past
  clients/VIP/in a deal/opted out/not interested/Has Agent/Not DNC checked/test; not new in the last 21 days) get one text
  every 21 days, rotating TOUCH21.general or .homeowner (Likely Seller/neighbor/farm). Skips anyone with Text Queue rows
  waiting, a text sent in 14 days, a reply in 14 days (BB_TASK_ date) or TEXT_LOG in 14 days. Daily batch ≤15 → Text Queue
  status "review" step t21-YYYYMMDD + one approval (pending kind 'holiday', label "21-day check-in") → YES sends at 11am;
  unapproved batches become "not approved" the next morning. T21_RUN = once per day.
- Free in Vegas — TURNED OFF Nov 13 (Julián: not valuable; site card/page/?free removed, FREE_LIVE=false stops the
  Thursday texts, finder, birthday texts and FREE keyword; code kept). Was: juliancrider.com/?free (`freePage`: FREE_SPOTS long-running free spots + "New picks" from GET
  ?action=free + sign-up → Website Leads type "Free in Vegas" → tags Free in Vegas, Text OK, Bday <Month>; welcome text
  OPEN_HOUSE_TEXTS.free). Card on the Relocate tab. Texting FREE: FUB contacts get tags + reply; unknown numbers get the
  sign-up link (no nameless contacts). Julián adds picks by texting "free: …" (boss action `freevegas` → "Free in Vegas"
  tab, Verified Y). `runFreeVegas` (daily hook): Thursdays up to 3 verified unsent picks → one text per subscriber as
  "review" + one approval (noon); 1st of month → "Happy birthday month" for tag Bday <Month>, same approval.
  Never list a pick nobody checked (Julián's rule: verified only).
  Free finder (Nov 13, his sources): FREE_SOURCES food = dealsfinders.com/free-food-days (Wednesdays, deals in the next 9
  days) and bday = freebl.co (25th, birthday freebies) → `findFreePicks` (sourceText + Groq "only what the page says") →
  rows Verified blank + Source + Kind (free|birthday) → one approval (pending kind 'freepicks') → YES marks Y. Birthday
  rows show on ?free under "Birthday freebies" and go in the birthday-month text. Instagram (@secretlasvegas_smn) can't be
  read automatically: "free: <post link>" fills the pick from the post's caption (pageMeta). Claude's container can't
  reach those sites (DNS blocked); Apps Script can.
- Listing playbook (Nov 13): first time a Sellers card is seen in Listing Prep, runListingFlow → createListingTasks makes 9
  FUB tasks (LISTING_PLAYBOOK, due days 0-7: paperwork incl. Duties Owed, prelim/tax, staging, photos, sign/lockbox/
  warranty, description, MLS, just-listed marketing, first open house). LPLAY_ dedupe.
- Holiday texts (Nov 13, from his VIP board): prepareHolidayTexts (hourly hook, after 10am the day before) for New Year,
  Valentine's, 4th of July, Labor Day, Thanksgiving (Mother's/Father's Day left out) → Text Queue rows status "review"
  step holiday-<key>-<year> for Text OK contacts tagged VIP / past client or stage Past Client (max 80) + one approval
  (pending kind 'holiday'); YES flips them to pending for 10am. Quarterly VIP call tasks NOT added (his Oct 29
  inbound-only rule: no outreach/call tasks) unless he asks.
- Nov 13: REVIEW_LINK_DEFAULT = his Google review link (g.page/r/Cbt-6pN_iF5zEAI/review); `isTestPerson` (tag Test…, "test"
  in the name, contact 2221, own numbers) keeps his test contacts out of whatsNewText calls/replies and the email
  assistant; his own test calls to Vapi no longer text him.
- Instagram DMs (Nov 10): ManyChat flow collects email (+ optional phone/text consent) → External Request (ManyChat Pro)
  POST to web app ?ig=IG_KEY → `instagramWebhook`: FUB event source "Instagram", tag "Instagram DM", note, one Follow Up
  task, welcome email from bcolv with juliancrider.com/?book; texts only if body has "text_ok": "yes". `setupInstagram`
  prints URL + JSON body. Free-plan fallback: ManyChat replies with juliancrider.com/?signin (Julián set this up Nov 11).
  `igReply`: the webhook also returns {reply} = Shawna's answer (as Julián, IG_<handle> keeps 8 msgs) for ManyChat Pro to
  send back (map $.reply); works without email/phone; "source": "comment" for comment-to-DM automations.
- Instagram (Metricool brand 5871119, @juliancriderestates): Stories are scheduled with autoPublish false so Julián gets a
  Metricool push and adds a Link sticker (juliancrider.com/?book "Book a free call" or ?relocate "Moving to Vegas? Start
  here"); the API can't add link stickers. Reaction videos (#realestatereaction Reels): Julián wants them uploaded at the
  HIGHEST QUALITY (Nov 13): export/upload 1080x1920, high bitrate; when quality matters, post from the Instagram app with
  Settings → Data usage and media quality → "Upload at highest quality" on (Metricool notification mode).
- His API key cannot create pipelines (403). FUB's API can't create action plans, automations,
  smart lists, or send texts/emails, so give Julián click-by-click steps for those.
- Pipelines: Buyers (Nurture, Hot Buyers, Offer, Due Diligence, Loan/Appraisal, Closed) and
  Sellers (9 stages). Plan: rename Buyers stages to the deal flow from his Asana board
  (Consult Set → Buyer Package + Duties Owed → Pre-Approved → Actively Looking → Offer Submitted →
  In Escrow → Closed).
- Inbound-only rule (Julián's choice, Oct 29): plans do the reaching out; tasks are created only when a lead
  reaches out (website showing/consultation request, or activity score 25+: reply, call, DM, new inquiry, site visits).
  Intake score alone never creates a task. Don't add call lists or outreach tasks.
- Messaging style: Chris Voss (labels, no-oriented questions, calibrated how/what questions).
- Open-house texting (Nov 20, Julián: "anyone I upload to FUB that comes from an open house can now receive text messages; send an
  opt in or out for the first message"): `runOpenHouseOptIn` (remindUpcoming, once a day 9am-6pm, OHO_RUN; OH_OPTIN=off stops it):
  his tag "open house" contacts, not Text OK yet, mobile number, no Has Agent/Agent/Partner/opt-out/unsubscribed/not interested/
  bought elsewhere/No Shawna, not trash/closed/past client, OHO_<id> once → max 10/day as Text Queue step ohopt-YYYYMMDD due NEXT
  day 11am (heads-up the day before; "hold"/"hold the open house texts"). First text OH_OPTIN.text says "reply STOP"; once sent,
  processTextQueue tags Text OK + note "Text consent". Only sign-ins within 90 days ("Signed in:" note date, else FUB created
  after LIVE_SINCE) = federal DNC established-business-relationship window for inquiries; older ones wait until he says
  "they're DNC checked" (OH_OPTIN_ALL=on). 75 open-house contacts on Nov 20.
  Nov 20 (later, his rule): "anyone in my hot or warm list or in a deal stage can receive text messages after that first message";
  agents stay on their own list. `textable(p)`: 'ok' (Text OK) | 'first' (deal stage Active Client/Pending/Under Contract always;
  tags open house/Tier A/B/Hot/Warm with an inquiry in 90 days or OH_OPTIN_ALL) | ''. NO_TEXT_TAGS = opt-out/Has Agent/Agent/
  Partner/Unsubscribed/Not Interested/Deceased/Bought Elsewhere/No Shawna/test. sendTouch texts 'first' people with
  FIRST_TEXT_OPTOUT and then markTextOk (tag + "Text consent" note). runOpenHouseOptIn now covers all those groups (first text
  OH_OPTIN.text for open house, .general for Hot/Warm, .deal for clients in a deal; ohopt rows skip people already Text OK).
  Thanksgiving: blast thanksgiving-2026-text (textOnly, tags Top 200/Tier A/B/Hot/Warm/open house + deal stages, through Wed
  Nov 25) + the email blast now skips textable people (skipTextable). His one-time call "for today, anyone that was at the open
  house, excluding agents, gets the Thanksgiving text": anyOpenHouse → older open-house visitors get that greeting with the STOP
  line ('greeting') but are NOT tagged Text OK.
  Contact card (Nov 20, Julián: "they may not know who sent the text… for future texts add the contact card"): every FIRST text
  ('first'/'greeting' in sendTouch, OH_OPTIN texts) ends with " || [contact card]"; the Thanksgiving text now opens "it's Julián
  Crider". `sendCardCatchup` (remindUpcoming, until Nov 25; CARDCATCH_DONE; CARDCATCH=off) texts the first-timers who already
  got the old Thanksgiving text "P.S. this is Julián Crider, Realtor with Boeckle & Co. 👋🏾 Here's my contact card…" + card.
  Email subjects never carry emoji (sendFromBcolv strips them; the 🦃 showed as ������).
  Text pacing (Nov 20, Julián: "space the text messages out so I don't get flagged as spam by AT&T"): group texts never burst.
  Text blasts and the card catch-up send TEXT_PER_TICK (default 4) per 5-min tick with `textGap()` 20-45 s random gaps (~40/h);
  Text Queue group steps (ohopt/t21/holiday/memo/free/bday) max 4 per 15-min run, same gaps. Emails keep BLAST_PER_TICK.
  No doubles (Nov 20: Michael Wesley 263, Pascal Laoirie 262, Israel Simmons 259 got the Thanksgiving text twice, 10 s apart: a
  tick sending 15 texts at ~15 s each ran past 5 min and the next tick overlapped): runBlasts/sendCardCatchup run one at a time
  (CacheService BLAST_RUN / CARD_RUN, 10 min) and each person is re-checked against the saved state right before sending.
  Group text budget (Julián, Nov 20: "three at a time so I don't get flagged by AT&T"): groupTextsLeft()/groupTextSent() = at most
  TEXT_PER_TICK (default 3) texts in any 5 min (GROUP_TEXTS timestamps), 20-45 s apart, shared
  by text blasts, the card catch-up (runs first each tick) and Text Queue group steps; emails unaffected. Apology texts with his card
  went to Michael Wesley, Pascal Laoirie, Israel Simmons via the outbox; the catch-up skips anyone who already got his card.
  Blue/green (Nov 20, his ask): bbSendNow records the service (BB_LAST_SERVICE); every "Text sent" note subject is built by
  `textSentSubject()` → "Text sent · 🔵 blue (iMessage)" / "Text sent · 🟢 green (SMS)" (green = what carriers see). Subjects still
  start with "Text sent", so /^Text sent/ checks keep working; textStatusText shows the color.
  STOP → Tier C (Nov 20, his ask "just text, keep emails but move them to C"): scoring caps anyone with Text Opt-Out at Nurture
  (Tier C); emails continue. Outboxes (Send text / Send email / Send bcolv email / personal) now scan the newest 100 notes, not 25
  (the Thanksgiving send's hundreds of notes pushed his apology "Send text" notes out of view).
  Thanksgiving results (Nov 20): 71 texts, 176 emails (~13 people got the email twice at 11:48 from an overlapping tick), 2 STOPs
  (Eli Durkovic 299, Joe Liu 310), double texts to Michael Wesley, Pascal Laoirie, Israel Simmons, Emily Travis, Zak Adams, Teddy
  Truong (apology + card sent) and Emilee Durrant.
- RULES (Julián, Nov 20, after the Thanksgiving send): (1) STOP = out of everything: bbWebhook's STOP also runs
  unsubscribeContact (Unsubscribed + Do Not Email + Not Interested, plans paused, he's told); "a STOP is like I don't wanna work
  with you". Eli Durkovic 299, Joe Liu 310, John Chess 275 unsubscribed the same day. (2) The client ends the conversation: an
  emoji-only text, a 👍/❤️, a tapback or an "Edited to “…”" event gets no reply (Mckenna Geary's edit had drawn a 2nd reply).
  (3) Never double-send: bbSendNow refuses the same text to the same number within 6 h (SENT_<md5> cache; logged "Text NOT
  sent · duplicate blocked"). Emilee Durrant 304 got the Thanksgiving text twice while he was re-working her; it bothered him.
- TEST FIRST (Julián, Nov 20: "fix the emails and do the test first moving forward"): every BLASTS entry (unless noTest) first
  runs `blastTest`: the exact text (with STOP line + card) to his phone and the exact email to julianc@bcolv.com, then one
  approval (pending kind 'blast', 6 h); his YES sets BLAST_OK_<id> and the send starts. Emoji subjects: bcolv mailer v6 sends
  with MailApp (GmailApp had mangled 🦃 into ������); main script strips subject emoji only while `mailerVersion()` < 6.
  Julián must paste the v6 mailer once (bcolv account → Shawna Mailer → paste → run setupMailer → Deploy → Manage deployments
  → edit → New version).
- NEVER GUESS (Julián, Nov 20: Shawna told Kim Nguyen 308 "the other unit closed last week, it fetched a solid price", "2074 is slated
  for Q2 2027" and promised a "final sheet", none of it known): SALES_RULES "NEVER GUESS WHAT YOU CAN'T VERIFY" (texts + Vapi):
  sold/closed/listed status, sale prices, build/completion dates, documents only from the thread/notes/knowledge; else "Let me
  find out for you" / "I'll check on that for you" (+ important → Julián alerted) or ask which property. referral_partner tag only
  for agents/pros, not a client who knows someone interested (Kim's wrong Partner tags removed).
- Team inventory (Nov 21, Julián: "is Shawna able to pull our inventory"): `teamInventory()` reads thedebenedettoteamlv.com (TEAM_SITE_URL)
  every 6 h: the page's HOMES (for sale + featured sold, agent) and CLOSED (date, sale/list, DOM, side) arrays → TEAM_INV property
  (≤8.5 KB) + cache; `teamInventoryText()` (15 newest closings) is appended to assistantKnowledge → client texts + Vapi prompt.
  Listed homes are verified facts; anything else stays "let me find out".
- Conversation recap (Nov 21, George thread: Shawna carried it but never told Julián): every Shawna send records AI_CONVO_<personId>
  {from, name, start, last, n, next}; when the client wraps up (closer, or new `closer2`: ≤8 words, no "?", thanks/agree word, no ask)
  or 45 quiet min (recapQuietConversations in processAssistantQueue) → `conversationRecap`: router model reads the last 40 thread
  lines → one text "📋 Recap" (summary / what they want / what we told them / 👉 next step) + FUB note "Conversation recap" + FUB
  task due today when something is owed. Prompt PROMISES + PACE: she can't search MLS or send lists, so no "I'll pull MLS… today";
  a call offer at most once per conversation; 👋🏾 only on the first text.
- Texting only to people who gave consent. Sahara Investment Group (SIG) outreach needs
  compliance approval first.

- AUTO MODE (Nov 13, Julián: "I want to get to the point where I'm not approving things"): `autoMode()` (Script Property
  AUTO_SEND, default on; "off" restores approvals). Automatic, with ONE heads-up text and no approval: 21-day check-ins,
  Free in Vegas weekly + birthday months, holiday texts (rows go straight to 'pending'), Free in Vegas source picks (marked
  Y), and deal-flow messages (runListingFlow → Text Queue step auto-<id> (text via sendApprovedText, Text OK only) or
  autoemail-<id> ("Subject: …" + body, sent from bcolv by processTextQueue) due in AUTO_DELAY_H hours, default 2).
  "hold" / "hold Lisa" / "hold the check-ins" (boss fast path → `holdAuto`, AUTO_LAST 2 days) flips waiting rows to 'held'.
  Still asked first: his own one-off requests (texts/emails he dictates), email replies, deal moves, TC/title emails,
  calendar events, voice memos.

- Deal cards (Nov 13): boss action `dealmove` ("Lisa is in escrow, closing Dec 20", "list Lisa's house", "Dan's offer got
  accepted"; router picks a DEAL_STAGES key) → `setDealStage` (moves the open card in that pipeline or creates one, sets
  projectedCloseDate/price, contact stage forward only, FUB note) → runListingFlow right away. His words are the approval.
  Boss action `pipeline` → `pipelineText(ask)` (open deals by stage, days in stage, closing date; "who's in escrow" → only
  Due Diligence/Loan/Appraisal cards with closing date and days to close). moveDeal (suggestDeal YES) uses
  setDealStage too. Automatic cards: bookSlot kind listing → Sellers 35 "PERSONAL LISTINGS (follow up)"; a pre-approved/cash
  buyer booking a consult or showing → Buyers 32 NURTURE (no flow messages in those stages). Client pages start themselves
  at lb-0 (HOT BUYERS) / lp-0 / la-0 (link added to that first message). Julián's views: FUB Deals board + smart lists
  (Hot leads = tag Tier A, Active clients = stage Active Client, In escrow = stage Pending, Past clients); no separate dashboard.

- Shared account guard (Nov 13): runListingFlow skips deals whose users don't include Julián and people assigned to Joey/Tana
  (lfMe), so their clients get none of his flow texts, tasks, client pages or escrow tasks. Everything else (funnel, scoring,
  21-day, holidays, past-client loop) already filters to assignedUserId = Julián. Smart lists: POST smartLists exists but
  needs a "conditions" format we don't know (guess → 500; docs.followupboss.com unreachable), so Julián clicks them.
  Later (his ask): triggers that move a card when the client does something (e.g. signs Duties Owed / buyer agreement).

- Sifter + analytics (Nov 13): scoreFubDatabase tags the 200 best-scored Hot/Warm/Nurture contacts "Top 200" (removed when
  they drop out), tracks tier moves (up/down) and `funnelSnapshot` appends one row per night to the "Funnel History" tab
  (tiers, Top 200 mix, moves, JC campaign counts, Text OK, opened/clicked/bounced/unsubscribed, active/escrow, who moved
  up); FUNNEL_WEEK collects the week's movers; weeklyScorecard adds `funnelWeekText` (Hot/Warm/Nurture with change vs 7 days
  ago, movers, opens/clicks/text OK/bounced). Nov 13 baseline: 1,991 contacts; Tier A 28, B 37, C 1,904; JC Hot 27, Warm 11,
  Legacy 164, Farm 0, LTN 0; Opened 188, Clicked 24, Bounced 70, Unsubscribed 6, Text OK 6, Not DNC checked 1,394.
  Julián's plan: run it with real clients 1-2 months, keep what works. The 12 old FUB smart lists (2024 defaults) are
  shared with the team: leave them; he adds his own.

- Wrong-person guard (Nov 13: his "Rewrite the email" for Emilee Durrant 304 was re-routed to Deborah Faustina 1475, a farm
  contact, and sent after his YES; subject "Re: Your comp report for 6522 Castalnova Bend"): an email action while an email
  approval is waiting keeps the SAME person/email/thread and only swaps the text unless he names someone new;
  `greetMismatch(body, person)` ("Hi Emilee" to a non-Emilee) blocks the draft (email + text) and again at YES before sending.
  Follow-up (Nov 13, "Hi Susan" draft resolved to Deborah again via LAST_PERSON): doAction only fills a missing "who" from
  LAST_PERSON when the draft's greeting matches that person; otherwise the greeted name becomes "who". On a mismatch the
  email/text action looks up the greeted name and switches to that person (one match), asks which (several), or asks for
  the full name (none).
  Draft-only emails (Nov 13, Susan Krygiell had no email; his "just write it" looped on Deborah): the email action writes the
  draft, saves FUB note "Email draft (not sent)" on the person and texts it to him ("📝 DRAFT only, nothing was sent")
  when there's no email on file or he says just draft / I'll send it myself / don't send / format of an email / in notes.
  findOne's personId path (PICK_WAIT answers) now sets LAST_PERSON too.

- Channel line (Nov 13, Julián: "have her say text or email"): every approval / heads-up names how it goes out:
  `viaText(phone)` "📱 TEXT (iMessage/SMS) from your business line 702-498-2571 to 702-…" or `viaEmail(addr, thread)`
  "✉️ EMAIL from julianc@bcolv.com to …" (+ "reply in their email thread"); voice memos "🎙️ VOICE MEMO by text…";
  pendingLabel shows the number/address. Use these helpers in any new approval message.

- Client gets the last word (Nov 13, Julián): assistantPrompt rule "LET THEM END IT" (no wrap-up sign-offs; leave an easy
  opening). A client text that only closes ("thanks", "ok", "sounds good", 👍; `closer` regex) gets no reply and no "answer
  today" task. Alerts are never mixed: `willAnswer` → "💬 X texted (I'm answering)… if you text them yourself, I step back";
  otherwise "🙋 X needs YOU… I did NOT reply". ASSISTANT_MAX_PER_DAY default 40 (was 12) so she doesn't drop a live thread.

- All clear (Nov 13, Julián: "it should say everything done for the day so I feel accomplished"): "clear" / "clear all" /
  "clear everything" also empties BOSS_QUEUE, ALERT_LOG and sets WHATSNEW_AT, then replies "🎉 All clear. Everything's done
  for today." (+ counts, + how many future-dated tasks remain). whatsNewText now covers only since WHATSNEW_AT (no forced
  18-hour window). agendaText adds "🎉 Everything's done for today. Nice work." when nothing new, no tasks, no waiting texts,
  no approvals. "cancel <name> email/text" drops matching approvals. Test contacts: notifyJulian skips who/title with "test",
  logAlert skips "Julian TEST"/"(email Test)", pendingQueue drops test who / julian.crider@gmail.com, checkClientEmails skips
  isTestPerson; email nudges are once per email (NUDGED_<id>, Julian TEST got three on Nov 13).
  Readable updates (Nov 13, Julián: "too hard to read"): every list in calendarText / whatsNewText / todoText has a blank
  line after its header and between items; alerts, calls and unread emails put the time (or sender) on its own line.

- Question bank (Nov 14, from Julián's sales question list, rewritten for real estate in Chris Voss style: what/how, no
  "why", labels, no-oriented asks; B2B, demo and cold-call lines dropped): CLIENT_QUESTIONS (discovery, cost of waiting,
  vision, sellers, decision, after a showing, labels, Fair Housing guard; trimmed Nov 14 to the 14 best + 2 labels) is in assistantPrompt (one per message,
  only when it fits) and vapiPrompt (one at a time on the phone; pushed by syncVapiAssistant).

- Scheduling texts (Nov 14: "schedule a text to Emilee Monday at 10a" made calendar events on Fri Nov 20 and Mon Nov 16
  instead of a text): `resolveWhen(text)` turns weekday / "the 16th" / "Nov 20" / tomorrow + "10a"/"2pm" into the date in code
  (overrides the router's "when" for text/task/schedule); "schedule a text…" with no calendar words = action text; a date-only
  reply right after a text approval moves that text instead of creating a calendar event.
  Relative times (Nov 14: "remind me to call Lisa is about an 1hr" became Sun Nov 15): resolveWhen handles in/is/within
  N min/hours/days/weeks ("an hour", "a couple", "half an hour"). Task with a time → FUB dueDateTime, and when he said
  remind/ping, BOSS_REMINDERS → processAssistantQueue texts him "⏰ Reminder: …" at that time.

- Market voice memo (Nov 14): monthly, in Julián's OWN voice (never Shawna's AI voice to clients). `monthlyMarketMemo` (hourly
  hook, first Tuesday 9am+, MEMO_RUN_<yyyymm>; MARKET_MEMO=off stops it) texts him a 45-second script (`memoScriptText`: only
  ratesText + webAnswer numbers). Texting "market memo" gets a script any time and opens a 30-min window (MEMO_NEXT). His audio
  (isMarketMemo: window, starts with "market memo", or a market-sounding recording within 7 days of the script) →
  `queueMarketMemo`: saved to Drive "Market memo YYYY-MM", Text Queue step memo-YYYYMMDD for Text OK contacts (freeSubscribers
  'Text OK', not agents/partners/Has Agent/Not Interested, max 150), "Hey {first}, quick market update for you 🎙️ || [file: id]",
  due max(11am, +2h); heads-up; "hold the memo" stops it. First one: Tue Dec 1, 2026.

- Listing pages (Nov 14, like the ListingCraft app): juliancrider.com/?home=<token> (`homePage` in index.html, navy/gold; GET
  ?action=listing → `listingPageData`). "Listing Pages" sheet tab (HOME_TAB, one row per home: facts JSON, price, photos JSON
  [{o: original Drive id, e: enhanced id}], MLS / portal / Instagram copy, Use originals). Boss fast path "listing page <address>,
  details…" → `listingPageCommand` (Groq pulls his details; Clark County records via parcelForAddress/parcelRecord; Groq writes
  MLS ~100 words, portal ~150, Instagram; only given facts, Fair Housing safe; LISTING_ACTIVE 6 h). Photos he texts from his
  phone while a page is active → bbWebhook `queueListingPhotos` (LISTING_PHOTO_Q) → `processListingPhotos` (processAssistantQueue,
  3 per tick): originals to Drive "Listing Photos/<address>" (shared view-only, page uses drive.google.com/thumbnail), then
  `geminiEnhance` (GEMINI_API_KEY, GEMINI_IMAGE_MODEL default gemini-2.5-flash-image, ENHANCE_PROMPT = Phase One XC IQ4 look,
  never change the scene) unless his text says "original"; one summary text when the batch is done. "use original photos" /
  "use enhanced photos" / "remove photo 3" → `listingPhotoCommand`. No made-up comps/price: price only when he gives it.
  Nov 14 (later): page restyled to the site's own look (reader layout, var(--surface) cards, .pill buttons) + Map / Listing /
  Share buttons, "The plan, start to finish" (5 steps), "Before photo day" checklist, "Ready-made marketing", link to ?sell,
  parcel number in the footer. A bare Zillow/Redfin/Realtor.com/Homes.com home link texted to Shawna (or "listing page <link>")
  → listing page: `addressFromListingUrl` reads the address from the URL, pageMeta adds beds/baths/size when the site allows
  (never its price), facts.link keeps the link. Listing-site photos are NOT copied (MLS photo copyright); his own photos only.
  Nov 14 (Kinlock test): Gemini made 0 enhanced photos (free plan doesn't cover image editing; billing on in AI Studio would fix it).
  Backup look: listingPageData serves un-enhanced photos through wsrv.nl (free image proxy, bri/con/sat/sharp, no account);
  the page falls back to the plain Drive photo on error (`originals`). Parcel lookup: Kinlock Ct wasn't in the Address layer →
  `parcelByGeocode` (county GeocodeServer Clark_County_Composite_All_Pro → Assessor/Layers/MapServer/1 parcels within 160 ft →
  match "Location Address <num> <street>" on each Assessor page, fetchAll). `parcelFacts(raw)` reads sq ft (all floors +
  casita + finished basement + additions), beds, baths (full + half), year, lot, garage, pool, style, city by regex
  (parcelRecord now keeps 7000 chars; at 3500 the building section was cut off). Page: no header bar (.sheet.hp, floating ✕),
  price with commas + $/sq ft, "Market snapshot" from his text (facts.snapshot: estimate/low/high/comps/ppsf/dom/active/
  pending/sold/note; only what he says).
  Premium pass (Nov 14, his screenshot still showed the X bar = old cached page): .sheet.hp hides .shead entirely; floating
  glass controls (.hp-top: white logo img/p/photo-324da7.png + "Julián J. Crider" pill, ✕ pill); full-bleed .hp-hero
  (74vh photo, gradient, address/place/bd·ba·sqft/price over it); sticky frosted .hp-bar (Call + Book a call); sections fade
  up on scroll (.rv/.in via IntersectionObserver on the sheet, off with prefers-reduced-motion). Site-wide from his UX
  list: .iconbtn 44px hit areas (Fitts), .pill/.mini press = translate 1px + scale .985 (squash, snappy).
  Nov 15 (neon photos): the wsrv.nl backup look is REMOVED (its settings blew colors out); pages show his originals until
  Gemini makes real enhanced copies (billing on in AI Studio). County records now refresh on every "listing page" update and
  beat listing-site/AI values (only details Julián typed, facts.typed, win); parcelFacts also returns facts.record
  (subdivision, last sale + month/year, taxable value + fiscal year, land use, construction, roof, fireplaces, spa, garage sq
  ft, APN; never the owner) → "Public record" section on ?home=. Listing copy gets copyFacts (no sale/tax/parcel numbers).
  Nov 15 (Julián: Google enhancement, FREE plan only, no billing): geminiEnhance tries GEMINI_IMAGE_OK, GEMINI_IMAGE_MODEL,
  gemini-2.5-flash-image, gemini-2.0-flash-preview-image-generation, gemini-2.0-flash-exp-image-generation, gemini-2.0-flash-exp
  (429 "limit: 0"/404 = not on the free plan → next; the working one is saved as GEMINI_IMAGE_OK) and texts the real reason.
  "enhance the photos [for <address>]" re-queues photos without an enhanced copy (queue items {driveId}) → "✨ Enhanced X of Y".
  Nov 15 result: every free Gemini image model failed for Kinlock (free keys get no image output) → photos stay original.
  listingPageData backfills sq ft + facts.record on first view for pages made before the full county read (facts.recordTried).
  His design reference https://305princecharmingv4.vercel.app is unreachable from Claude's container (DNS), even after
  allowing the host; ask him for screenshots.
  Nov 15 redesign from his screenshots of that page: homePage = .hp2 (navy #14214a/#1d3170/#101a3d, red #c0392b, cream
  #f6f4ef; Cormorant Garamond headings + Montserrat tracked labels, loaded on open). Sticky header (red "JC" square = back to
  site, name, "BOECKLE & CO. · S.0177760", 702-498-2571, red SCHEDULE SHOWING → showingFlow(address)) + sticky nav PHOTOS /
  DETAILS / MORTGAGE / SELL YOUR HOME (scroll + active underline). Hero, stat strip, gallery, About, Home details rows
  (Interior / Exterior & lot / Standout features / Public record), "Run your numbers" (price, down + rate sliders, live
  30-yr rate, P&I) + pre-qualify card, navy "Thinking of selling in <subdivision>?" (snapshot tiles only from his numbers;
  no made-up stats like the sample's 98.5%/400+ buyers), Free CMA form → Website Leads "Home value request", marketing copy,
  "Ask about this home" → "Listing page inquiry", navy footer. Reference used the wrong license (S.0200132) and his personal
  cell; the page uses S.0177760 and 702-498-2571.
  Nov 15 (later, Julián: "layout is good but the branding should look like my website"): same layout, site brand: site tokens
  (--bg/--surface/--ink/--red, SF/Inter --font, light + dark), JC mark images in header/footer, pill buttons and nav chips,
  red Schedule a showing pill, one black "For sellers" band. Montserrat/Cormorant no longer loaded.
  UX touches (his 20-principles video): skeleton while loading, sections ease in once (.rv/.in), 150 ms chip feedback,
  photo press squash, payment bump, lightbox fade; all off with prefers-reduced-motion.
  Hero shows "4 bd · 2.5 ba · 2,099 sq ft" under the address (his ask: sq ft next to baths). listingPageData retries the county
  read every 6 h while sqft or record is missing (facts.recordTried = timestamp).
  Free "Pro look" (Nov 15, Julián: Gemini free won't work, wants free): no free open-source model can do it without a paid GPU,
  so photos without an AI copy are graded in the visitor's browser by `proLook` (per-channel levels = gentle white balance,
  shadow lift, soft contrast, vibrance, light unsharp; keeps 15% of the original; never changes the scene). Pixels come from
  GET ?action=photo&id=<token>&i=<n> → `listingPhotoData` (Drive thumbnail w1800 as base64, only that page's photos).
  Originals show first and swap when graded; "use original photos" (useOriginals) turns it off; real AI copies win (enhancedEach).
  Duplicates (Nov 15: "take down duplicate photo in listing page Kinlock" → Shawna asked him for file names): fast path for
  duplicate/dupe/"look the same" + photo → `dedupeListingPhotos` (MD5 of w320 thumbnails, then Gemini 2.5 Flash vision on the
  free plan groups near-repeats; keeps the first of each group). "take down/take out/get rid of photo 3" = remove. homeFor also
  matches the street name alone ("Kinlock") when one page has it. Watermarked MLS photos: never remove watermarks (copyright).
  ChatGPT photos (Nov 15, his ask): `enhancePhoto` → `openaiEnhance` (POST api.openai.com/v1/images/edits, OPENAI_API_KEY via
  Settings tab, OPENAI_IMAGE_MODEL default gpt-image-1, OPENAI_IMAGE_QUALITY default high, input_fidelity high, ENHANCE_PROMPT)
  first, Gemini after. Needs API credit (not a ChatGPT Plus subscription) and OpenAI organization verification.
  Clear photos (Nov 15: "Take out all photos" went to the router and re-ran the listing page twice): boss fast path any
  remove/take out/clear … photo(s) (not text/email/send) → listingPhotoCommand; no number or "all" → h.photos = [] (Drive copies
  kept). Kinlock baths show 3 because he typed "3 bath" (facts.typed wins over the county's 2 full + 1 half).
  Honesty guard (Nov 15: before that fix deployed, the router answered "All photos … have been removed" as chat and nothing
  ran): a chat reply that claims a completed action (removed/sent/added/updated/scheduled…) is replaced by "I can't do that
  one myself… passed it to Claude" + a Claude request. Listing photo intake skips PNGs (iPhone screenshots) unless his text
  says listing/photos/original.

- SALES_RULES (Nov 17, after Emilee Durrant 304 listed with her agent; in assistantPrompt + vapiPrompt): Chris Voss objection
  handling (label, mirror, calibrated questions, accusation audit; 2-3 tries, then get a call on the calendar); a deal's final
  numbers (offer, list price strategy, counters, commission, their payment, credits) never by text/email, just "let's hop on a
  quick call", no reason given; facts not assumptions (never assume a price/budget); never claim a role (payment numbers come
  from "Joey, our mortgage liaison, through Cross Country"); tell agents/developers/GCs/vendors from clients (SHAWNA_TAGS
  developer/contractor/vendor); describe Julián as "a real estate agent, advisor and developer in Las Vegas and Henderson".
  closer also matches "we'll let you know" (Emilee got a reply after "Ok great we will let you know! Thank you!").
  Call audio (Nov 17, Lori's recording link didn't open): sendCallAudio retries with the Vapi key and fresh URLs from GET
  api.vapi.ai/call/<id> (queue keeps callId); tells him after 3 failed tries.
- Nov 17 (later): Top 200 only real, reachable people (no test contacts/Unknown, no Unsubscribed/Do Not Email/Not Interested/Bad
  Email/Text Opt-Out unless Text OK, no Bounced without Opened Email, no never-engaged Farm/Not DNC checked Nurture; it was
  198 with ~110 untouched farm contacts); Hot removes a leftover Warm tag. `trashBouncedOnce` (BOUNCED_TRASHED, hourly hook,
  his OK "move them to Trash"): 88 Bounced → stage Trash + tag Bad Email, except Opened/Clicked Email, past client,
  Referrer, Business & VIP, Top 200 or stage ≠ Lead (tag only); texts him the counts.
  Company lookup: boss "company: X" / "company lookup X" / "registered agent for X" / "look up the company X" →
  `companyLookupText` (OpenCorporates us_nv search link + SilverFlume esos.nv.gov; NV SOS has no API; TruePeopleSearch
  not connected: no API and its terms forbid automated lookups).
  Development Leads: a .xlsx/.xls/.csv texted from his phone → `importDevLeads` (BlueBubbles download; xlsx saved in Drive
  "Development Leads" and converted via Drive v3 copy) → "Development Leads" tab (his columns + Status / Next step / Follow up /
  Last update / Notes; matched by first column). Boss "dev leads" lists them (follow-ups first); "dev: <name> <update>"
  logs a note + "status: …" / "next: …" / a follow-up date (resolveWhen). Due follow-ups show in agendaText.
  RealScout (Nov 17): already connected to FUB (customRealScoutPropertyViewsCount etc. exist, empty so far). Homes > Search leads with a
  "Search all homes" button (Nov 18: MLS IDX search removed, no activity tracking; both buttons, incl. "Live MLS map search", go to RealScout) → https://juliancrider.realscout.com (public search; /agent is his private dashboard). He uses
  RealScout himself for property lookups. API token planned: REALSCOUT_API_KEY via Settings tab + API docs link (not built yet).
  Meta (Nov 17): business portfolio "juliancriderestates" is restricted from Events Manager (Pixel) for years; he was told to
  Request Review + complete Business info; never create a new portfolio to get around a restriction.
  Google Analytics (Nov 17): GA4 G-2Y3G2S4T47 loads in loadThirdParty() only after cookie Accept (consent saved in
  localStorage jc_consent, banner no longer returns); sendLead fires gtag 'generate_lead' {lead_type}. Not on sign.html.
  Social plan: real estate gets its own YouTube channel ("Julián Crider | Las Vegas Real Estate") and TikTok business account;
  "Julian Crider Golfs" stays for golf / Sahara Investment Group content (compliance first). Reels cross-post via Metricool (Nov 18: all 17 scheduled REELs Nov 19-Jan 16 also go to YouTube Shorts (type short, not for kids, title ending #shorts) + TikTok (public); schedule new Reels to all three; Trial Reels stay Instagram-only; Instagram library music (audioConfiguration) does not carry over).
  POSTING ORDER (Julián, Dec 4, from @martinwang.mp4 "Post everything 5x, trial reels edition"): every new Reel goes out 5 times:
  (1) TRIAL_REEL first, (2) main feed REEL (+ YouTube/TikTok) about 3 days later, (3) the same video zoomed 1.05x
  (ffmpeg scale=iw*1.05:ih*1.05,crop=iw/1.05:ih/1.05) as a TRIAL_REEL about a week after, (4) a new on-screen text hook
  (clip.py --hook) as a TRIAL_REEL about a week after that, (5) back on the main feed 90+ days after step 2.
  WINNERS ONLY (Julián, Dec 9: "two trial reels, one got 930 views, the other 134, and you posted the 134 one"): step 2 and 5 are
  earned. A trial wins at 48 h with ≥300 views or ≥ the median of the last 10 trials; new step-2 posts are scheduled as drafts and the
  daily social report turns winners on, drafts losers (they get a new-hook trial instead) and schedules a feed post for any winner
  missing one. The Dec 1 "Wait for it" trial (924) went to the feed Dec 11; the Lakefront trial (129) had gone Dec 8.
  3 TRIALS AT ONCE (Julián, Dec 9: "test multiple trial reels at once, keep the winners"; replaces steps 1, 3, 4 for NEW Reels;
  posts already scheduled through January stay as they are): each new Reel goes out as 3 TRIAL_REELs the same day (11:00, 13:00,
  15:00 PT): A original, B zoomed 1.05x + new on-screen hook, C a different hook; each its own song and caption opener. At 48 h the
  version with the most views wins if it also clears ≥300 or the median of the last 10 trials → main feed REEL (+ YouTube/TikTok),
  scheduled as a draft and switched on by the daily social report. Losers need nothing (trials only reach non-followers). All three
  lose → one more trial with a fresh hook a week later. The winner returns to the feed 90+ days later (new song). Instagram allows
  far more trials (he says ~240/month); volume beyond 3 per Reel is to be discussed with him later.
  LINKED REELS: parked (Julián, Dec 9: "keep everything the same, trying to automate everything"). Metricool's API can't set
  Instagram's Linked Reel and he doesn't want manual steps; social/linked-reels.txt keeps the top-3 list in case the API adds it.
  Metricool: schedule posts without asking first (Julián, Dec 7: "you don't have to ask every time to post to Metricool").
  Repost videos (zoom/hook) are made in the scratchpad, hosted briefly on the session branch for Metricool to copy, never on main.
  VIDEO CHECKLIST (Julián, Dec 8): every video post (Reel, Trial Reel, Short, TikTok, video Story, repost) goes through
  social/VIDEO_CHECKLIST.md before it is scheduled; score it, fix what fails, log the score in social/video-checks.txt.
  NEVER THE SAME SONG TWICE (his rule): every Reel/post/re-post gets a different audioConfiguration track; log each track in
  social/songs-used.txt (date, audioId, title, post) and check it before scheduling. 1495051365995265 is used up.
  TIKTOK + YOUTUBE MUSIC (Julián, Dec 5: "make sure the music is diverse, with music that fits the content, for TikTok and YouTube"):
  Instagram's song (audioConfiguration) does NOT carry over, and Metricool can't pick a song for TikTok videos or YouTube Shorts.
  Videos built here (social/reels, clip.py --mute) have no audio at all, so never send one to TikTok/YouTube silent: put a
  song that fits the mood into the file itself (licensed for commercial use, credit line if the license asks), a different
  song per video and per network than Instagram's, logged in social/songs-used.txt with the network. His own reaction
  videos keep their voice; music only goes under it, low.

- Morning update (Nov 18, Julián: "repeats itself… I was there… more current and future facing… leads I could reach out to"):
  morningBriefing → `morningUpdateText` (the "what do I have today" agenda command is unchanged): today's calendar + tomorrow's
  first 3; "still needs you" = only open loops (client texts whose thread's last line is theirs, one per person; Shawna's
  callers with a real ask, one per person, junk/no-info calls skipped; unread emails 3 days; to-dos/approvals/dev follow-ups
  via todoText); "worth reaching out to" (≤6: email clicks/opens last 24 h, clicks first, then uncontacted leads ≤5 days;
  his contacts only, skips Not Interested/Unsubscribed/Has Agent/Agent/Partner/Trash/Closed/test; Not DNC checked → "email only");
  open deals (closings first); a warning only when the texting Mac is down. Dropped: alert recaps, recording errors,
  cleanup notices, duplicates count, opens list. Team activity: his FUB key can't see Joey's/Tana's contacts (people?assignedUserId=1
  → 0) and the only 3 deals are his, so a team section needs Joey (admin) to share access or a broker-level key.

- Gold mine (Nov 18, Julián: "Shawna should see the database as a gold mine… open house visitors who haven't been spoken
  to… emails, texts or voice memos"; this is his explicit change to the Oct 29 inbound-only rule, approvals only):
  `findOpportunities` runs inside the 8am update only. Pool = his contacts tagged Open House / Phone Lead / Website Lead /
  Texted In / Instagram DM / Tier A / Tier B, scored (open house 5, Tier A 4, B 3, lead source 3, clicked 3/opened 2, buyer/
  seller/relocation 1, Text OK 1); skips test, Not Interested/Unsubscribed/Do Not Email/Has Agent/Agent/Partner/Not Now/
  No Shawna/Pause/Text Opt-Out/Bad Email/Deceased, non-lead stages, people with Text Queue rows waiting, created <2 days, and
  anyone with a personal touch (Text sent/Text from Julián/Email sent/Voice memo/Call notes/Shawna replied notes or a logged call)
  in 14 days. Top 3 (OPPORTUNITIES_PER_DAY) get one Groq-drafted follow-up as Julián (only given facts, no prices, no-oriented
  question), queued as approvals (text if Text OK and not "Not DNC checked", else bcolv email); OPP_SEEN = once per 14 days
  per person; OPPORTUNITIES=off stops it. Approvals: "yes to all" / "send them all" / "yes 1 and 3" approve several at once.
  The "what do I have today/this week" agenda now returns the same trimmed update (agendaText → morningUpdateText({week})),
  without the follow-up drafts.

- Gold mine v2 (Nov 21, Julián: "opportunities should come from my Hot and Warm… say WHY I should call… a plain check-in is a text
  Shawna sends as my AI assistant… send them individually"): findOpportunities pool = Tier A/B/Hot/Warm (allFields), ranked by
  activityScore; activity pts ≥10 → "📞 Worth a call" text (why + Groq meaning + Chris Voss opener + number, no draft); otherwise a
  Shawna check-in (Text OK only, discloses AI, one personal question, "reply here and I'll set it up", no family questions) queued
  as an approval. Each pick is its own text via BOSS_REMINDERS, a minute apart after the 8am update. "Worth reaching out to" lines
  now add what the signal likely means (equity email → possible seller; RealScout → possible buyer).
- RentCast (Nov 21, Julián: "agents shouldn't have to manually search for properties"): RENTCAST_API_KEY (Settings tab; free plan 50
  requests/mo, then $0.20; paid API $74/1,000). `rentcastGet` (api.rentcast.io/v1, X-Api-Key; every call logged to "RentCast Log" tab
  with a sample row, to verify field names: docs host was unreachable from Claude's container, so listing/AVM field names
  hoa/daysOnMarket/comparables are from memory) → boss fast paths: "find homes for George, $180K to $250K, 2 bed, no HOA" →
  `homeSearchText` (SEARCH PLAYBOOK, Julián Nov 21: RULE #1 never show a home without photos (`rcPhotos`; if the source has no photos at all she says so and lists nothing); Active only, price range +3% stretch flagged, beds/baths minimums, no manufactured/land unless asked, known HOA>0 out on no-HOA asks; ranked by fit (in budget, HOA none, fresh ≤14 days, $/sq ft ≤ median, newer, bigger lot), top 5 with "Why" + "Verify" (single story/garage/yard not in data)); "comps 123 Main
  St" / "what's 123 Main St worth" → `compsReport` (avm/value compCount 10) → text summary + one-page PDF (`compsPdf`: HTML → PDF, his name/license footer, saved in Drive "Comps Reports", texted to him via bbPostAttachment). Results to Julián only, "confirm in the MLS".
- Hands-off portal (Nov 21, Julián: "Shawna searches, pulls the photos, client gets a polished portal… I just open the link";
  Street View OK for now, listing photos later via MLS/RealScout feed): GOOGLE_MAPS_KEY (Settings tab; restrict to juliancrider.com,
  it's in the page). homeSearchText: no listing photos → `svPhoto` (free metadata check, then Street View Static URL) on up to 12
  candidates → x._sv counts as the photo for RULE #1. "find homes for George…" with a name → `portalFromSearch` (FUB name search,
  exactly one match) adds the top 5 as 'home' rows on his client page (title "addr · $price", link = `zillowLink`, photo, facts) and
  texts Julián the private link; "take off 2 and 4 from George's page" → `portalRemove`; "send George his page" (existing).
  Never copy/alter listing photos (copyright, misrepresentation; Julián asked about AI re-angling, declined Nov 21).
- Search Report (Nov 21, Julián: "not just a list… branded, enriched… cross-reference Clark County"): every home search now builds a
  private page juliancrider.com/?search=<token> (`searchReport` in index.html; GET ?action=search → `searchReportData`; tab "Search
  Reports" [Token, When, Title, Client, Data JSON ≤49k]). `searchReportCreate` (top 5; SEARCH_TOP setting, max 10): aerial satellite iframe (maps.google.com
  output=embed, no key) stands in for photos when the data has none; listing numbers (price, beds/baths, sq ft, $/sq ft vs the
  group median, lot, year, DOM, HOA, price history `rcHistory`, MLS #, office); Clark County via propertyFactsFor (seller paid +
  when + % vs list, assessed value, subdivision, land use, county sq ft/beds/baths, stories, garage, pool, APN; never owner) with
  flags (sq ft >5% off, beds differ, mobile/manufactured) that also answer single story/garage; Zillow photo button.
- Hang-ups + recordings (Nov 18: 702-233-3301 called twice and said nothing → two "Someone called" alerts + two tasks, and
  "recording 403" twice): vapiEndOfCall → a call where the caller never spoke (no "User:" line in the transcript, or a no-info
  summary) sends one "📞 Missed call from …, hung up before saying anything" + one call-back task per number per 15 min
  (HANGUP_ cache). Recordings are queued for every call (the 8 s minimum is gone, his ask). Vapi's recording URLs are in a
  private R2 bucket ("hipaa-recordings", direct GET → 400 "Authorization"; HIPAA is NOT on, Julián checked). Fix (Nov 18):
  sendCallAudio first calls GET api.vapi.ai/call/<id>/mono-recording (then stereo-recording) with the Vapi key,
  followRedirects false, and downloads the 302 Location (signed, short-lived) WITHOUT the key; old URL tries are the fallback.
  "private" (no call id / key) → one text a day; other failures name the real status code.
- Google Business Profile (Nov 18): connected to Metricool (gbpData accounts/104796038002576044555/locations/8184491172100404827,
  provider "gmb", gmbData type publication). Weekly posts Tue/Thu 10am: Nov 19 relocation, Nov 24 buydowns, Dec 1 Lake Las Vegas,
  Dec 8 sellers/home value, Dec 15 thank-you; no phone numbers in post text (Google rejects them). Advice given: rename to
  "Julián J. Crider, Realtor" (keyword-stuffed name risks suspension), hide 1700 S Pavilion Center Dr unless he meets clients
  there (service areas instead), replace the old Development/Investment/Family logo, description/services/hours provided.
  Q&A is off on his profile (Google's "available soon").

- Weekly articles (Nov 18, Julián: "1-3 SEO and AI-targeting blogs a week… don't make up any information… add value"):
  a weekly scheduled task writes 1-3 new BLOGS entries (fields date + refs [[name, url]] + refnote; facts only from official or
  primary sources found by web search, cited in refs; no prices, rates, stats or claims that can't be sourced; Fair Housing safe;
  plain, engaging, Chris Voss-friendly voice; topics his out-of-state/luxury buyers and Las Vegas sellers search for, never
  repeating a slug). Then `node blog/build.js` (writes static blog/<slug>/index.html pages with title/description/canonical/
  Article JSON-LD + citations, rebuilds the /blog/ lines in sitemap.xml and the "## Articles" list in llms.txt), PR + squash-merge.
  The SPA renderer shows the date and a Sources list; "See the original post" only for Instagram-sourced articles (b.ig).
  First two: nevada-property-tax-cap (Clark County 3%/up-to-8% abatement) and nevada-duties-owed-form (NRED Form 525, NRS 645.252).

- RealScout alerts (Nov 18, his ask): RealScout activity arrives in FUB as events (source "RealScout", e.g. type "Viewed Page").
  `checkRealScout` (remindUpcoming, every 5 min; RS_LAST_EVENT = last event id seen, first run starts from now): requests
  (a message or type inquiry/registration/request/showing/tour/offer/seller) → notifyJulian "🏡 X sent a request on RealScout" +
  a Text task; browsing → one "👀 X is active on RealScout" per person per 2 h (RS_ACT_ cache) with types and up to 3 homes.
  Skips realscout.com/agent/ page views (his own dashboard), other agents' contacts (isMine) and test contacts. The morning
  update's "worth reaching out to" lists people active on RealScout in the last 24 h.

- Open-house dates (Nov 19): Claude sent Raj Sharma 306, David Persin 276, John Chess 275 "thanks for … the open house on
  Oct 28" (bcolv, verified Sent), but Oct 28 was the FUB bulk-import date; they signed in Oct 11, Aug 2, Aug 1.
  findOpportunities now reads the "Signed in:" date from their notes (FUB created only if after LIVE_SINCE) and the prompt
  never guesses a date. Always check a contact's real sign-in date before writing "on <date>".

- Pull-outs (Nov 19 look-back: Lisa's "not going to work for us" got an instant Shawna reply; Emilee's "Our agent thinks we can
  get $785K" got "sounds solid"): ASSISTANT.pullout (not going to work / decided to go with / another agent|home / our agent /
  listed with / no longer interested…) makes the text sensitive (no auto reply) and always alerts "🙋 X may be pulling out.
  This one's yours" (bypasses the 2-h throttle). Emilee Durrant 304: their home lists Dec 1 with their agent Austin; their
  Montagna/Vineyards purchase waits on that sale → FUB tasks Dec 15 + Jan 5 to check whether it's under contract.

- CMA "two numbers and a plan" (Nov 19, after losing Emilee's listing to a higher, likely padded number): reports/cma-template.html
  page "Pricing strategy" when CMA.strategy is set: appraisal value (default = his "Average (most likely)" tier) with the
  lender/renegotiation explanation, test-the-market list range (listLow/listHigh), plan "if no strong showings by day
  reviewDay (14), adjust to adjustTo", "What happens at each price" table (default rows use the sold comps' median DOM and
  plain Low/Medium/High risk, never invented odds), optional appraisers list (only names Julián gives). Comps come from him:
  RPR (free with NAR, AI CMA) or the MLS, exported and sent to Claude; RPR has no API for agents, so nothing is "connected".
  COMPS MODEL (Dec 7, his rule, from Joey's "6522 Castalnova" comps report): Joey's report is the model for every future comp.
  Price estimate page = low / middle / high by $/sq ft × the home's sq ft (CMA.range {low, mid, high[, sqft]}, else the comps'
  own lowest/highest $/sq ft) + Active averages (average list price of the active comps); LIST PRICE = the MIDDLE number.
  Julián's own "Comp like an Appraiser" Average (most likely) = what it will likely APPRAISE for. The strategy page ("two numbers
  and a plan") now shows by default (CMA.strategy false hides it). Text "comps <address>" (compsReport → `compsTwoNumbers`) gives
  the same two numbers from RentCast comps, in the text and the PDF. Castalnova: list $776,000 (Joey's middle, $250/sq ft ×
  3,104) vs likely appraisal $657,380.
  Two kinds (Dec 7, his ask): SELLER comps (default; "comps/seller comps <address>") = list price + likely appraisal + plan;
  BUYER comps ("buyer comps <address>", "comps for a buyer", "offer …") = fair value (likely appraisal) + offer range (low end of the
  range up to fair value; above it = appraisal-gap cash or renegotiate) + asking check (CMA.kind 'buyer', CMA.asking; buyerPage).
  CLIENT DOCUMENT (Dec 7, later, his rule): LEAVE OUT the appraised value (likely appraisal / fair value, also county assessor and RPR
  values) and the average list price of actives. Template shows them only with CMA.showAppraisal / showActiveAvg; seller page =
  list price + plan (listPlanPage), buyer comps have no offer page or offer range at all (his ask, Dec 7; CMA.showOffer brings it back); Shawna's comps PDF the same (the numbers stay in her text to him).
  His own listing photos go in CMA.photos ("The home in photos" page + cover).
  Comps photos by text (Dec 7, his ask): photos he texts after "comps <address>" (2 h; or with "comp" in the text; or sent up to
  30 min BEFORE the comps text) → COMPS_PHOTO_Q → saved privately in Drive "Comps Reports/Photos <address>" (BlueBubbles download
  width=1200) → the PDF comes back with them (first big, rest in a grid; max 9). processCompsPhotos (1-min tick) rebuilds from the
  cached report (COMPS_DATA 6 h, no extra RentCast call). Same address within 7 days keeps its photos. "remove the photos from the
  comp" clears them. Any text with comp/comps/CMA/comparables/value report + a street address = the comps fast path (Dec 7: "Shawna send a comp
  for 2207 Overlook Canyon Ln…" went to the router, which told him to use the MLS); the router prompt also knows action comps. Listing pages still get photos when his latest listing page is newer than his latest comp or he says "listing".
  FULL REPORT + SOLD ONLY (Dec 7, later, his asks: "pull the Seller and buyer comps that we created in a pdf" / "always sold
  properties"): Shawna's comps PDF = reports/cma-template.html itself (`cmaPdf`: fetched from main, render() run in Apps Script,
  CMA_COMPAT_CSS swaps grid/flex for inline blocks; `cmaFromRentCast` maps the data; old one-page compsPdf = fallback). No kind
  named → BOTH PDFs (seller + buyer). Comps = recorded SALES only (`rcSoldComps`: RentCast properties near the home, saleDateRange
  180 → 365 days, radius 1 → 1.5 → 3 mi, same type, sq ft ±25%); the range/list price/appraisal use sold homes only; active listings
  only on "The competition" page. RentCast off-market listings are a labeled fallback when no recorded sales come back.
  OUR COMP GUIDELINES (Dec 8, Julián: Shawna's 2207 Overlook Canyon comps said $988,700 from 1-mile RentCast sales in other
  neighborhoods; his Dec 2 county CMA said ~$2M): `countyComps` = Clark County Assessor recorded sales (parcels within half a mile of
  the home via Assessor/Layers/MapServer/1, each ParcelDetail page read, CR_<apn> cached 6 h), SAME SUBDIVISION (countyBase drops
  AMD/phase/unit), same story count, sq ft ±25%, sale type R, last 12 months; widens only below 3 (same story within 0.5 mi → subdivision
  any style → 24 months). Up to 6 used for pricing (highlighted rows, ✅ in her text) + other subdivision sales for context. Then comp like
  an appraiser on the used ones. RentCast is only the homes-for-sale page + its estimate, and the comps fallback when the county has
  fewer than 2. Overlook check: the same 4 one-story Parcel C/D sales as his CMA → list $2,017,100, likely appraisal $1,901,000.
  No-photo comps (Dec 8, his ask): `cmaFallbackPhotos` when he texted no photos: his listing-page photos for that address →
  Google Street View of the home (GOOGLE_MAPS_KEY, Street View Static API) → an area photo from juliancrider.com/img (Henderson /
  Summerlin / Southwest / Strip by city, zip, subdivision) for the COVER only, never on "The home in photos".
  Add photos after the fact (Dec 8, his 5 Castalnova photos were saved images (PNG) dropped as screenshots, then "Use these photos in
  the comps" became a new report for "89166 using the provided photos"): every photo batch from him is kept 30 min (RECENT_IMGS); PNGs
  count while a comp is the photo target; fast path "photos/these + comps" with no street → `compsAddRecentPhotos` (latest comp 24 h,
  processCompsPhotos(true) sends the updated PDFs now); compsReport refuses a zip or "<number> using/with…" as an address.
  Time budget (Dec 8, first live run "timed out": ~450 county pages inside the 5-min tick passed Apps Script's 6-min limit): countyComps
  reads the nearest 150 parcels first, the rest (≤450) only if fewer than 3 sales or only a wide step matched, stops at 150 s, and caches
  the result 6 h (CC_<md5 of address>; parcel pages CR_ 6 h), so a retry is instant.
  RentCast optional (Dec 8, "comp for 9609 Kinlock ct" died with "Timeout: api.rentcast.io/v1/avm/value"): rentcastGet never throws
  (code 0 + error), and compsReport skips RentCast when the county read took over 120 s. Comps work with RentCast down.
- 60-second window (Dec 8, Julián: "if I text back Shawna doesn't automatically respond, I have 60 seconds to respond to each message";
  12 h was too long; PR #387 had read an earlier ask as "should respond"): every client text Shawna would auto-answer waits
  ASSISTANT_HOLD_SEC (default 60) in AI_PENDING (from when it arrived); his own text to them cancels it (assistantCancel in bbWebhook);
  processAssistantQueue (1-min trigger) sleeps until an item due within 50 s and re-reads the queue before sending. No long mute
  (ASSISTANT_STEP_BACK_MIN=N adds an N-minute one). Never sleep in bbWebhook: doPost holds the script lock, so his text event would wait.
  "Hey Shawna" threads answer instantly. Friends/family (not in FUB) stay his for 6 h (AI_LASTME_).
- Bounced numbers (Dec 7: Michelle Vega 2527 gave Shawna 954-653-8401 on a call; the call-thanks came back as 4 "Error Invalid Number"
  texts): a carrier error naming the failed number → `markUndeliverable`: NOTEXT_<+1…> (bbSendNow refuses it forever), Text OK
  removed, tag Bad Phone + note, one alert to Julián. Never resend to a number a carrier rejected (it gets his line flagged).

- Thanksgiving article (Nov 19, his ask: value for his top active clients, "something they'd tell a family member"):
  blog thanksgiving-week-las-vegas-free (Butterball + USDA hotlines with Pacific times, Bellagio Conservatory free display,
  Ethel M lights (not confirmed free: $3 last season), NFPA cooking-fire tip, North Las Vegas turkey giveaway Sat Nov 21 8am
  Liberty Park first 500 households (to share), property-tax-cap link). Email/text to the Top 200 only after his OK.

- Campaign sends + birthdays (Nov 19, his OK "send whenever you feel is best"): BLASTS in Code.gs (runBlasts on the 5-min
  remindUpcoming tick, 9am-8pm PT, BLAST_PER_TICK 15, BLAST_<id> {done, text, email, skip, finished}): to his contacts with
  the tags, text if Text OK else bcolv email via `sendTouch` (skips test/agents/partners/opted out/unsubscribed/Bad Email/
  Has Agent/Not Interested/Trash; "Caller …" names greet "there"); one "🦃 Done" summary text. The "FUB note outbox" can't do
  bulk (it only scans the newest 25 notes). First: thanksgiving-2026 to tag Top 200 (190 people, ~170 emails, a few texts),
  Fri Nov 20 9am through Sat 8pm. BLASTS=off stops all. `runBirthdays` (daily 10am-7pm, BDAY_<id>_<year>): FUB custom field
  customBirthday 3 days out, or tag "Bday <Month>" when the 1st is 3 days out, pool Top 200/VIP/past client/Text OK → early
  birthday note with freebl.co (sign up in the apps a few days ahead); heads-up text listing who got it; BIRTHDAYS=off stops it.
  Few contacts have customBirthday filled yet.
  Outage recovery (Nov 20: the Thanksgiving send stalled after 22 emails at 9:08am; a text to a Text OK person threw while the
  texting Mac was down and runBlasts retried that same person every tick): sendTouch falls back to email when the text fails;
  a person who still fails is retried up to 6 ticks then skipped, and never blocks the people after them (st.fail); "finished"
  only when everyone is done. processTextQueue: while BB_DOWN_SINCE is set, text rows wait without using tries (autoemail rows
  still go); `requeueTextQueue(hours)` puts "failed: …" rows (never sent, due in the window) back to pending when the Mac comes
  back (checkTextingMac recovery) and once on deploy (REQUEUE_20261120, 48 h).
  Text status (Nov 20: asked "did Lily's text go out" and "what about the 21 day check in", Shawna mixed up Lilian Montenegro 1906
  with Lily and invented texts "on 11/10", then said nothing was scheduled at 11am right after her own 21-day heads-up): boss fast
  path → action `textstatus` → `textStatusText(who)`: records only (Text Queue last 3 days + next 7, FUB "Text sent"/"Text NOT
  sent" notes 14 days), whole-first-name matching, near misses offered ("Did you mean Lilian Montenegro?"), never AI. The router
  prompt says never answer those itself. Article themes: blog/build.js THEMES (b.theme 'thanksgiving' = autumn colors,
  banner) on the static /blog/ page.

- Booking like GlossGenius (Nov 19, his screenshots of Skin by Lily): every site booking (Book a consultation, Request a
  showing, listing appointment, golf) = 3 circles (details grid → calendar → person). ① the flow's own questions (no contact
  fields; signed-with-agent / listed-now still get the polite no here) → ② `pickTime(c)`: month calendar "Select a day" (open
  days from ?action=slots, others greyed, ‹ › between months that have slots) then "Select a time" list (start – end, golf =
  tee time) with a "Details" box (day • what) → ③ "Your information" (first, last, email, phone all required; optional note;
  unchecked "Text me helpful updates" box → book payload textOk Yes → bookSlot tags Text OK + "Text consent" note). The lead
  (c.lead → sendLead with "Requested time" + "Text OK") is sent only at step 3, then the slot is booked. Showing keeps "Not
  sure yet" (c.allowTbd); no slots / slots fail → straight to step 3 as a request. `ggSteps(n)` draws the circles (class ok,
  never .done: that's the success-screen class).
  After booking (Nov 19, "they receive an email and a text"): text from the business line (confirmation + .ics bubble, as
  before) AND an email from julianc@bcolv.com ("You're booked: <label>", what/where/how + .ics attached, FUB note "Email sent:").
  The calendar event no longer adds the client as a guest, so Google never emails them from his personal Gmail.
  How to meet (Nov 19, bookFlow `meetOpts`): Buying = Phone / Video / Tour a home (→ showingFlow, agreement first); Selling = Phone /
  Video / At my home (→ kind listing, 60 min, address required); New construction = Phone / Video / Meet at a model home (community
  field → kind `model`, MEETINGS.model 60 min 9-5 Mon-Sat; texts/email say don't visit the builder before, he must be there the
  first visit; task "register as their agent"); Relocating = Video / Phone; Just a question = Phone / Video. "How long?" shows only
  for video. No coffee or golf on the public form (his Nov 2 rule).
  Tour a home (Nov 20, his ask): picking it shows "Which home(s) would you like to tour?" (address/MLS inputs + "Add another home",
  blank = Julián helps pick) → showingFlow(homes joined by "; ", {pre, agent, back}) skips the repeat questions and goes to day/time. Seller timelines start "Now / This month".

- No bounce replies (Dec 7: Lucy 954-516-0478 called for an optical department and still got the call-thanks SMS; the carrier's
  error robot "1121611611" texted "Error Invalid Number…" and Shawna answered it): bbWebhook ignores senders that aren't real
  NANP numbers (+1, area code + exchange 2-9) and any text matching CARRIER_ERROR_RE; the wrong-number check also catches
  "trying to reach/looking for" another business, optical/eye care, "not about real estate", and the recap's "can't help";
  recaps never start with a second "Thanks for calling".
  Not a lead (Dec 7, Julián: "Lucy and Ashley are obviously not leads, they don't need to go to Follow Up Boss"; Ashley Trent was a
  "Tax Advocacy Council… press 2" robocall): `wrongCall` (Groq realEstate:false or WRONG_CALL_RE: wrong number, other business,
  robocalls/scams/sales pitches) → a NEW caller is never added to FUB, no text/task/alert; Lucy 2525 + Ashley 2524 deleted. Call texts skip FUB numbers marked isLandline (isLandlineNum; Lucy 2525 was one: Trash + Wrong Number).
- Boss brain (Dec 7, "Text Kim George and Emilee…" became one person "Kim George" and a filler text to Emilee about hang-ups): his
  commands route on Groq openai/gpt-oss-120b (BOSS_MODEL; free plan, private), falling back to gpt-oss-20b when the daily allowance
  runs out. Router prompt: voice-to-text lists = one action per person; his instructions never go into a client text. Other
  router uses keep GROQ_ROUTER_MODEL (20b). Paid upgrade offered: Claude Haiku 5.5 (~$1/mo) via ANTHROPIC_API_KEY (not built yet).
  Backup order when Groq fails (Dec 7, his ask): `cerebrasChat` (api.cerebras.ai, CEREBRAS_API_KEY via Settings, CEREBRAS_MODEL
  default gpt-oss-120b, free) → free Gemini last. Nano Banana = gemini-2.5-flash-image, already tried first by geminiEnhance; free keys
  get no image output, so it needs AI Studio billing.
- Two brains (Dec 8, his ask): Julián's commands + everything written for him = large model (BOSS_MODEL / GROQ_MODEL,
  gpt-oss-120b); Shawna's texts to everyone else (assistantReply, shawnaDirectReply, newNumber, igReply, t21Write) =
  `clientModel()` (CLIENT_MODEL, default openai/gpt-oss-20b), so clients don't use up his large-model daily allowance.
  Later Dec 8 (his ask: "larger model for deep conversation, small model for follow up"): `convoModel(text)` gives live client
  conversations (assistantReply, shawnaDirectReply, igReply) the large model when the text has a "?" or 8+ words, at most
  CLIENT_BIG_MAX (40) a day so his allowance comes first; short texts + follow-ups (t21Write, newNumber) stay small.
  Breaker now 2 undelivered in a row (was 3); BOSS_DAILY_CAP default 100 (the breaker guards failures).
- Vapi goodbye (Dec 6, his ask): the closing line always ends "Thank you for calling, bye!"; endCallMessage the same.
- Vapi goodbye (Nov 22, Andrew Mays 735 call ended silent after "that's all, thank you": the old rule said hang up silently and let endCallMessage speak, but it didn't play when she used the end call tool): vapiPrompt LET THEM END IT now = one warm closing line with their name, THEN the end call tool.
- Morning update v2 (Nov 22, his asks): morningBriefing sends one text per section (greeting+calendar, still needs you, to-dos,
  worth reaching out, deals; morningUpdateText({parts:true})). "Still needs you" skips conversation enders via `convoEnded`
  (tapbacks/reactions/edits, emoji-only, ≤8-word thank-you/agree texts with no ask). "Worth reaching out to" adds the contact's
  FUB address + Google Maps link, and for possible sellers "text me: comps <street>". Has Agent / Not Now / Not Interested /
  Bought Elsewhere / Moved Away never make the Top 200; a fresh Has Agent tag (applyShawnaTags) pauses running drips and drops
  Top 200. Not Now = Long-Term Nurture plan 26 (~2 years of monthly/60-day emails). Emily Travis 293: Has Agent, plan 23 paused.
- Property enrich (Nov 22, his ask, Top 200 only): `enrichTop200` (hourly hook, ENRICH_PER_HOUR 8, ENRICH=off) → `enrichPerson`: FUB
  address → parcelForAddress; no address → `ownerSearch` (Assessor ownr.aspx POST with viewstate, current owners, "LAST FIRST" in
  owner/owner2, no LLC/INC; several homes → only the one whose mailing address = the home). Owner ≠ contact → "renter?" (no tags).
  Match → tags Homeowner (+ Owned 7+ Years), address added only if FUB had none, note "Property record (Clark County)", tab "Property
  Enrich", ENR_<id> (90-day recheck). Morning "worth reaching out to" adds `enrichLine` ("🏛 owns … since …, bought …").
- Nov 23 (his asks): opportunity "Worth a call" picks with Text OK now come as "📈 Worth reaching out" + a drafted text AS Julián
  (Groq "text" for kind call; no mention of email opens; no prices) queued for his YES (addPending); no Text OK → the old call card.
  Top 200 people without Text OK (not Not DNC checked / NO_TEXT_TAGS) may get that FIRST opportunity text (his ask, Nov 23): it ends with
  FIRST_TEXT_OPTOUT + [contact card]; pend.firstText → markTextOk after his YES. Later: OPP_AUTO=on (not built yet) to send without asking. Opportunity + "worth reaching out" lines show `enrichLine` (owns/since/
  paid); people without a record are looked up on the fly (≤4 per run). Price buckets by purchase price: tags Paid $1M+ / Paid
  $500K-1M / Paid under $500K (`priceBucket`, BUCKETS; backfilled once for older records). Boss "top 200 prices" / "what people paid"
  / "price mix" → `homePriceMixText`. After the Top 200, enrichTop200 continues through his whole database (100/page via
  ENRICH_NEXT; ENRICH_ALL=off stops). ENR_<id> is compact now ({at, r:'m'|'x', addr, since, paid, years, owns, b}).
- Multi-part texts (Nov 24, Darryl Curry 2512: open-house 2h text + card arrived over green SMS, but the link and voice note never did,
  silently): bbSendParts glues a bare-link part onto the text bubble before it; on SMS, attachments are checked with
  `bbLastSendFailed` (Messages error code) and retried once; failed parts go in BB_PART_FAILS and textSentSubject appends
  "⚠️ didn't go through: voice note…" to the FUB note. A failing later text part no longer aborts the rest.
- Silent Shawna (Nov 25, "Shawna isn't responding to clients": Justin 2510 Nov 23 and George 427 Nov 25 got no reply, only an
  "Answer today" task 6 s later; last client reply was Kim Nov 21): assistantReply's context (rules, team inventory, his texts, thread,
  notes, emails) is now capped; if the AI call fails it retries with a slim context (no team inventory / his-voice samples, last 12
  thread lines, 5 notes); if that fails too → Shawna Log row "error", LAST_AI_ERROR (shown in GET ?action=version as lastAiError)
  and notifyJulian "🙋 X texted and I couldn't answer (reason)". Check ?action=version first when she goes quiet.
- Old sign-in link (Nov 25, Julián at an open house with jcsignin.vercel.app while the site was down: "even though there's no okay
  to text just add an opt out stop"): Sign-Ins rows not made on juliancrider.com (no consent box) with a phone, no Has Agent/Agent →
  queueOpenHouseTexts(..., {firstText: true}): same guest/neighbor series, first step renamed "<step>-first" with FIRST_TEXT_OPTOUT +
  [contact card]; processTextQueue sends it via sendApprovedText and then tags Text OK + "Text consent" note; later steps need Text OK.
- Dropped calls (Nov 25, his 1:39am test call "went to voicemail"; FUB "Call with Shawna (0 min)", no transcript): vapiEndOfCall keeps
  Vapi's endedReason in the note ("Ended: …") and texts Julián "⚠️ Shawna's phone line dropped a call…" when a call ends under 10 s
  with no caller words (not customer-ended), even for his own test calls.
- Domain lapsed (Nov 25; Julián renews juliancrider.com on Dec 4): ASSET_BASE = raw.githubusercontent.com/jspice205/JuilanCrider.com/main/
  for the email footer photo (EMAIL_FOOTER_VERSION v3 re-applied to 141-180), CONTACT_CARD and HTML templates 181+ (`swapTemplateAssets`,
  hourly hook, once per ASSET_BASE). AFTER THE RENEWAL: set ASSET_BASE back to 'https://juliancrider.com/' and bump EMAIL_FOOTER_VERSION
  (swapTemplateAssets then moves 181+ back). Site links in texts/emails (?book, ?relocate, client pages, blog) stay dead until then.
- No resend loops (Nov 25: his personal phone was off (unpaid bill); one call recording showed ~50 times "Not Delivered" and a Doug
  alert 3 times): sendCallAudio counts + saves the attempt before sending, max 3 per recording; BOSS_OUTBOX items max 4 tries.
- Texts to Julián paused (Nov 26, his ask: AT&T service off, "stop Shawna text messages until Dec 4th"): bbSendNow/bbPostAttachment
  hold anything to ALERT_TEXT_TO/TEST_TEXT_TO until BOSS_PAUSE_UNTIL ('2026-12-04'; Script Property overrides, "off" ends it). Clients unaffected.
- iMessage to Julián (Dec 4, "my iMessage is down… it turned off Shawna for weeks"): after his line was off, Apple dropped his
  number from iMessage and Shawna's texts to him sat "Not Delivered". bbSendNow now checks every text to HIS phone
  (bbLastSendFailed): undelivered iMessage → resend as SMS, SMS first for 12 h (BOSS_SMS_UNTIL), one email + ntfy with the fix
  (`bossImessageDown`, BOSS_IMSG_WARN 12 h); SMS undelivered too → throws, bossTextSafe emails the alert and queues the retry
  (a failed send no longer leaves the 6-h duplicate block). The Mac's "Julian J. Crider" card has an old elliman.com email.
  Domain renewed Dec 4: ASSET_BASE back to juliancrider.com, EMAIL_FOOTER_VERSION v4. Metricool paid monthly plan (Dec 4).
- iMessage BLOCKED (Dec 4, Apple told Julián 702-498-2571 is blocked for iMessage; the Mac and business iPhone both stopped):
  Julián thinks the ~50 "Not Delivered" resends to his dead personal phone triggered it: bbSendNow now stops texting HIM for 12 h
  after 2 failed sends in a row (BOSS_FAILS, BOSS_HOLD_UNTIL; alerts go by email meanwhile).
  ALL TEXTING OFF (his call, Dec 4: "wait till iMessage is back on to use Shawna's texting feature at all"): `textingOff()`
  (TEXTING_OFF = true; Settings TEXTING=on): bbSendNow throws, bbPostAttachment skips, assistantModeNow() = draft (client texts →
  FUB "Shawna draft" note + task), bossTextSafe emails alerts to julianc@bcolv.com. Turn back on only when he says iMessage is back.
  `outboundTextsPaused()` (OUTBOUND_TEXTS_PAUSED = true; Settings OUTBOUND_TEXTS=on resumes) stops processTextQueue, runBlasts,
  runTouch21, prepareHolidayTexts, runBirthdays, runOpenHouseOptIn, sendCardCatchup; rows wait. Long-term: automated/bulk texts
  belong on a registered A2P service (FUB texting via Joey, or Twilio 10DLC), not personal iMessage.
- TEXTING BACK ON, SAFELY (Dec 6, Apple unblocked 702-498-2571; Julián: "let's make that not happen again and be smart about it"):
  TEXTING_OFF = false. Guards in bbSendNow: daily cap (TEXT_DAY; TEXT_DAILY_CAP clients default 50 total (all clients together, not per person), BOSS_DAILY_CAP default 100 (Dec 8; was 40, then 60),
  one email when hit), a client text into an existing chat that shows "Not Delivered" is never resent, and the breaker: 3
  undelivered texts in a row (anyone) → textingOff() for 6 h (TEXT_BREAKER_UNTIL; Settings 0 clears it), one email + ntfy push.
  OUTBOUND_TEXTS still paused: blasts, 21-day, holidays, birthdays, open-house opt-ins, card catch-up wait; processTextQueue sends
  only one-to-one rows meanwhile (call-recap/thanks/followup, scheduled, autoemail). Turn group sends back on gradually, with him.
  Campaign switches (Dec 6, his ask: "21 days check ins and birthdays can be turned on"): campaignPaused(kind) with
  TEXT_CAMPAIGNS_ON {t21, bday} ON; holiday, blast, ohopt, card follow OUTBOUND_TEXTS (paused). Settings TEXTS_<KIND>=on/off
  overrides one. TOUCH21.perDay 5 (was 15). Birthdays text only Text OK people (others get the email), inside the shared
  3-per-5-min budget, finishing over several ticks (BDAY_LIST, summary once). Plan for group texts: email for holidays/blasts
  now; a registered texting service (FUB texting via Joey, or Twilio 10DLC) before group texts come back.
  New Year by email (Dec 6, his ask): HOLIDAYS newyear has email: true (prepareHolidayTexts skips it); BLASTS 'newyear-2027' is
  email-only (tags Top 200/VIP/past client + stage Past Client, bcolv), test email Dec 30 10am (testFrom) → his YES → sends Dec 31
  9am-Jan 1 8pm. runBlasts pauses only blasts with a text (campaignPaused('blast')); email-only blasts run.
  Wrong numbers (Dec 6: Beverly 2522 was calling her eye doctor and still got the call-thanks SMS): vapiEndOfCall skips the
  call-thanks text when the summary/caller words say wrong number; tag Wrong Number + stage Trash.
- Dec 6 tune-up (his asks): 21-day check-ins send with NO heads-up text and add value instead of "are you ready": one real fact per
  text, rotating per person through T21_TOPICS (rates / a team closing with area + price / the market / a team listing / the economy;
  t21Facts from ratesText, teamInventory, webAnswer; t21Write → Groq, numbers only from the fact; TOUCH21_VALUE_FALLBACK). Hang-ups
  (caller never spoke): no alert, no task, no recording text, unknown numbers not added to FUB (his Vapi number used to be an
  office line). Worth reaching out = Tier A / Hot + deal stages only (no Warm); a text from him first for approval, call card only
  when they reached out themselves in 7 days; skips tags Supporter and Referral 100. valueLine: RentCast estimate + % gain since
  purchase (loan unknown), VAL_<id> 30 days, max VAL_PER_MONTH 25. Price focus: Top 200 ranks $1.3M+ (Luxury Buyer / Paid $1M+ /
  price) first; contacts known under $650K (FUB price, else paid × 1.04^years) never make the Top 200, the best 100 of them get
  "Referral 100" (pass to another agent). Supporter tag = cheers him on from afar, no services (Brett Avner 741). Teresa Neal 1910's
  email was an office auto-reply (note). Lilian = family test contact. Next: $4M+ listings later.
- Texts to him are saved (Dec 8, his ask "save a copy of every text she sends you"): bbSendNow/bbPostAttachment append an "out" row
  (full text, "to <number> · iMessage/SMS") to the Shawna Log tab for every text to his own numbers; the tab keeps ~3000 rows. To answer
  "what did Shawna text me this morning?": Drive download_file_content of "JC Open House Leads" as xlsx → Shawna Log rows with What = out.
  Morning update v3 (Dec 8, his review of that day's update): findOpportunities had a duplicate `first` key (first name overwrote the
  first-text flag), so EVERY pick got the STOP line + contact card and would be tagged Text OK after YES (Charles Walton, already Text OK,
  got "First text to them") → renamed firstName. Drafts: a different opener per person, "would it be crazy" at most once (all 3 copied
  the prompt's example), clients in a deal get a next-step check-in, never "would you sell". Interest tags shown as words ("Seller").
  "Worth reaching out to" applies his Dec 6 rule (Hot / Tier A or in a deal; new leads still listed); phones formatted; lines cut at a
  word (clipWords); a caller already under "📞 Call back" isn't repeated as a to-do; "Wait for …" tasks go on one "⏳ waiting on them" line.
- Shawna follows up herself (Dec 9, Julián: "the only text that should get a clearance is the ones in my deal stage like Charles…
  I don't want to do any outreach or talk to anyone until they are ready to talk"): morningUpdateText collects the signal people
  (email clicks/opens, RealScout, new leads) and passes them to findOpportunities(6, signals); everyone NOT in a deal gets the
  follow-up automatically (Text Queue step opp-YYYYMMDD via sendApprovedText, or opp-…-first with STOP + card → Text OK; no text
  consent → autoemail-opp from bcolv; FUB note "Shawna follow-up") and he gets one "✅ I followed up for you" summary. Deal-stage
  clients still need his YES. OPP_AUTO=off restores approvals. "Worth reaching out to" in the 8am update now lists only clients in
  a deal. assistantPrompt READY TO TALK: wants to talk → booking link (?book) in that reply + important (alerts him).
  Deal-flow messages (runListingFlow) wait for his YES again (DEAL_AUTO=on = old send-after-heads-up). $1M+ (tags Paid $1M+ /
  Luxury Buyer, Top 200) → Hot drip plan 22 once (LUX_HOT) from runFunnel (Imtiaz Tar 700). Under $650K stays Referral 100 (Frank).
  STOP once (Dec 9, his ask): the STOP line + card go only in the first text; a prior "Text sent" note containing "reply STOP" (no
  opt-out since) = Text OK (markTextOk), no STOP line. Susan & Scott Hoag 252 replied Stop to his Dec 8 first text → unsubscribed.
  STOP mid-send (Dec 9, his screenshot: Susan Hoag replied "Stop" and a 2nd contact card went out after it): the card's SMS
  "failed" check had resent it. Now a STOP sets OPTOUT_<number> (START/UNSTOP clears it); bbSendNow/bbPostAttachment refuse
  opted-out client numbers; bbSendParts checks `bbTheyReplied` before each later part and before any resend (their reply = stop).
  Search to client (Dec 9, his ask): homeSearchText with a named client → `sendSearchToClient` texts them the Search Report link 15 min
  later (Text Queue opp-search-YYYYMMDD[-first], or autoemail-search from bcolv; autoNote so "hold George" works); deal-stage clients
  → approval. SEARCH_SEND=off. ?search= page: no sheet header bar (class hp + floating glass ✕), "Verify in the MLS" → "I'll confirm for you".
- Nevada law (Dec 9, Julián: "train Shawna on the latest Nevada real estate license material, OnlineEd and Key Realty"): those course
  books are paid/copyrighted and unreachable, and they teach from the statutes, so Shawna reads the statutes: `refreshNevadaLaw`
  (hourly hook, every 30 days; NVLAW=off) downloads NRS 645 / 113 / 116 / 40 from leg.state.nv.us (Apps Script can reach it, Claude's
  container can't), keeps the NV_LAW sections word for word in Drive "Shawna Nevada Law.txt" (NVLAW_FILE); liveInfo adds the matching
  sections when a text hits LAW_Q (agency/dual, Duties Owed, buyer/brokerage agreements, seller disclosure, earnest money, HOA resale
  package, stigma). General info with the section number, never legal advice; SALES_RULES still win. ?action=version shows nevadaLaw.
- Split link asks (Dec 9: "Can you text this link to George Cefali" + the link arrived as two bubbles; the bare link was saved to
  Links and George got nothing): bossCommand joins a bare link sent within 10 min of a send/text-this-link ask (or an ask right
  after a bare link) into one request, so it becomes the text approval.
- Shawna Notes (Dec 9, his ask: Shawna on a three-way call "like a stenographer"): a SECOND Vapi number + assistant "Shawna Notes"
  (setupNotetaker: hourly hook or GET ?action=notesetup; NOTES_ASSISTANT_ID / NOTES_NUMBER_ID / NOTES_NUMBER; NOTETAKER=off). He merges
  it into a call (Add Call → Shawna Notes → Merge); she says NOTES_LINE (recording notice, NRS 200.620) then replies empty (notesPrompt,
  maxTokens 5; Vapi has no true listen-only switch, so notesEndOfCall texts him if she spoke). The number called tells her apart from
  main Shawna. vapiEndOfCall → isNotesCall → notesEndOfCall: recording texted (queueCallAudio), transcript → "call notes" via BOSS_RETRY
  → callnotes action (asks "who was that call with?" when unclear). maxDuration 60 min. Vapi bills per minute (~5-15¢).
- Invite/person/link guards (Dec 9: his pasted "…Tuesday Dec 15th 5:30p works for him… send an invite with Alan with Sahara investment group
  for Kyle Henry" became a 5:00 text to George (LAST_PERSON) with the link rewritten "juliancrender.com/?search=70f5895db04940"; he said No):
  doAction turns "send/set up an invite" into schedule (then asks for guests' emails); text/email to someone he didn't name while he named
  others → asks "who should this go to?"; LAST_PERSON isn't used then; `fixUrls` swaps any link not in his message/BOSS_HISTORY for the
  closest real one; resolveWhen prefers the time written right after the date. Kyle Henry 747's email bounced (Bad Email), Alan (SIG) not in FUB.
- Fake numbers (Dec 11, Dulcie Crawford 1997: her follow-up went to a 698 area code number, iMessage Not Delivered then 4 "Error
  Invalid Number" SMS bounces; Julián: "don't text a number that gets this response more than once, it could flag iMessage"): bbE164
  rejects numbers that can't exist (area code 0/1 start, middle digit 9, N11, exchange 0/1); `goodPhones(p)` (every FUB phone pick)
  skips phones FUB marks status Invalid and landlines; bbSendParts: a client's first bubble sent as SMS that the carrier refuses →
  markUndeliverable (NOTEXT_ forever, Text OK off, Bad Phone) and no further parts. Dulcie is an agent (tagged Agent, Bad Phone).
- Social numbers (Nov 22, his ask): Metricool's API needs its paid plan, so a daily scheduled task (Claude, ~7:40am PT) pulls the
  last 7 days from Metricool (brand 5871119: Instagram followers/gained/reach/reel views/saves/shares + best post; YouTube/TikTok
  when connected) and writes FUB note "Social report" on 2221 (plain text, short). Boss text "how's my social / instagram this
  week / followers" → `socialReportText` reads the newest one; older than 36 h → files a "Claude request" to refresh (SOCIAL_REQ 2 h).

- MARKETING (Dec 12, Julián: lead generation = a separate paid RealEstateGenius service; management already built). Every ad/funnel/post
  follows his "illusion of novelty" rule: (1) a new reveal they haven't heard, (2) contrast it with what they believe, (3) urgency with a
  REAL clock (never a fake deadline: FTC), (4) Claude checks the source of every fact. Follow through on everything promised. Buy box for
  marketing: buyers $1M+, listings $2M+, anything under is referred out (code thresholds Top 200 $1.3M / Referral under $650K unchanged
  until he confirms). Housing ads = Meta Special Ad Category (no age/gender/zip targeting) + Fair Housing. Every lead source lands in FUB
  with a source tag + consent record, measured weekly (leads, cost per lead, replies, deals). Plan order: Facebook Lead Ads → FUB, then a
  mobile quiz funnel (archetypes → one landing page each, instant text + voice note, Shawna qualifies and books), Sendblue trial (blue
  texts via a registered service), keyword map / SEO audit. Declined: bought backlinks (Distribb, ".gov" links), LinkedIn/Reddit
  automation and unofficial "api-anything" scraping (against those sites' terms), mentor agents that impersonate real people.

- LEARNING LOOP (Dec 16, from his "Marketing in 2027" PDF): social/learnings.md = one line per test result (date | test | numbers | what we do
  now) + an angle phase check (asymmetric / replication / commodity: retire commodity angles) + one core message (wording for him to
  confirm). The weekly job reads it first and appends lessons; the daily social report leads with money signals (?action=moneystats:
  tours, calls, listing appts, DMs, leads), then saves/shares/link taps, views last. Every reaction/script is fact-checked before
  scheduling (the Net zero reaction was re-cut Dec 16 as "2023 New American Home": LEED/net-zero line, guessed price, "off grid" cut).
  All "03 Reactions" Drive files are used as of Dec 16: he needs to record new ones.
- FUNNEL BUILD (Dec 12, his "build everything"): he wants his OWN engine (FUB = database only, no FUB-native Facebook
  integration). Buy box: FUNNEL only = buyers $1M+, listings $2M+, under → Refer Out; his existing database rules unchanged.
  juliancrider.com/?quiz (`quizFunnel`, /quiz/): 5 questions → 4 results (The Desert Move / The Upgrade / The Next Chapter /
  The Second Home) → name + email (+ optional phone with an unchecked text-consent box) → Website Leads "Quiz: <result>";
  scoreLead tags Quiz Lead + Quiz: <result>, Funnel Qualified (+ Luxury Buyer / Likely Seller) or Prospect (+ Refer Out under
  the box); Prospect and Relocation Partner never make the Top 200. Ads point at ?quiz&utm_source=… ("Landing:" in notes).
  juliancrider.com/?partners (`partnersPage`, /partners/, /relocation-partners/): B2B page for HR, relocation managers and
  physician recruiters (relocation companies like Cartus/SIRVA/Graebel usually need Boeckle in their broker network; hospital
  recruiters; the A's front office) → "Relocation partner" → tags Relocation Partner + Partner (no drips/texts).
  Newsletter (option 2, his pick): BLASTS 'newsletter-2026-12' = Top 200 only, email only from julianc@bcolv.com, designed HTML
  emails/newsletter-YYYY-MM.html (b.html, read from GitHub main by `blastHtml`; sendFromBcolv rawHtml), perDay 50, weekdays,
  test email + his yes first. Every number cited in a Sources block. Each issue also features his most-watched Instagram Reel of the last 30 days
  (his ask; Metricool IGRE23 views; cover saved to emails/img/reel-*.jpg with a play button, links to the Reel). 2-4 issues a month = one new file + BLASTS entry each.
  Tools reviewed Dec 12: StreetText ($79/mo real-estate FB/IG ads + remarketing + "Julie" AI texter; overlaps Shawna, its
  remarketing is the useful part), Pozy ($29/mo marketing MCP, comment-to-DM; overlaps Metricool), Monid (pay-per-call tool
  marketplace; Ahrefs keyword data useful, its scrapers off-limits). Microphone "listening" ads: declined (NRS 200.620 all-party
  consent; browsers allow mic only with their own prompt while the page is open); legal version = remarketing + intent signals
  + an opt-in "Talk to Shawna" voice button (not built yet).
- RELOCATION NETWORK (Dec 12, his: "we have to create our own relocation network"; kit in marketing/relocation-network.md): ?partners
  form now gives each partner their own link juliancrider.com/?relocate&ref=<org> (JC_REF, localStorage 180 days → every later form
  carries "Partner link: <Org>" → FUB tags Via Partner + Partner: <Org>; Relocate tab shows "Welcome, <Org> team"). ?refer / ?agents
  (folders refer/, agents/) = out-of-state agent referral form (type "Agent referral" → Agent, Referral Partner, Partner, Agent Referral
  In; fee only broker-to-broker). Never pay/promise HR or recruiters anything for referrals (NV: only licensees). A's: Marc Badain,
  President (led the Raiders' move), HR lead not published; letter asks him who handles employee relocation. Outreach 1:1 only.
  Keyword Planner (Adspirer) allowance used up until Jan 9, 2027.
- EQUITY LINE (Dec 12, his ask "one line price… how much is it worth now… automatically send someone how much equity"): `homeValue(id)`
  = RentCast estimate (VAL_<id> 30 days, VAL_PER_MONTH 25) + equity ESTIMATE (loan assumed: 30-yr, 20% down, that year's average rate,
  RATE_BY_YEAR, never refinanced; 30+ years with no price = likely paid off). `valueLine` "💰 Worth about $X today (up $Y since they
  bought) · est. equity ~$Z (N%)" shows in "worth reaching out to", the deals section and opportunity cards. Shawna's automatic
  follow-ups to homeowners (not in a deal) may lead with the rounded online estimate + gain since purchase and offer real comps;
  never their loan or equity % to clients.
- OPEN HOUSE TEXTS (Dec 12, his ask: "pull the people that came to the Rustic Ridge open house and text them… have Shawna do that if
  I text her"): boss fast path "text everyone from the <place> open house[: words]" → `openHouseTextCommand` → `openHouseVisitors`
  (Sign-Ins "Open House Address" matches + sign-ins on days his calendars show an "Open House … <place>" event, last 180 days; the old
  sign-in link wrote just "Open House") → FUB by phone/email; skips NO_TEXT_TAGS/Trash/no mobile; no Text OK = first text with STOP +
  card only if visited ≤90 days. Drafts one text (or uses his words, {first}) → Text Queue rows 'review' step ohtext-<stamp>[-first] +
  one approval (kind holiday, step2); YES → paced 3 per 5 min (group budget), allowed while group sends are paused (he approved it).
  Rustic Ridge (5054 Rustic Ridge, Spanish Hills): Darryl Curry 2512 (Nov 23), Doug Green 2513, Derek Zambon 2514, Dave Dean 2515 (Nov 25).
- ONE SEND + PERSONAL BRAND (Dec 12, his screenshot: Lilian got the same 21-day check-in 3 times, 2 blue + 1 green; it called an Aug 18
  team sale "just sold" and said "the DeBenedetto Team"): bbSendNow checks `bbAlreadySent` (any chat, same words, no error, since the
  first try) before trying another route, so a BlueBubbles timeout after Messages already sent can't double it. Check-in facts: a team
  closing counts only if ≤45 days old (with "N days ago"); t21Write never says just/recently/new without that, and never interprets
  ("that shows buyers value…"). NAMING (his rule): Shawna says I / me / my team / our team, never "The DeBenedetto Team" or the team
  website; brokerage = Boeckle & Co. (SHAWNA_FACTS rule; signatures, emails, vcf, blog footers, site legal line, llms.txt changed;
  EMAIL_FOOTER_VERSION v6). His own listings: `myListings()` = Listings tab (Active / Coming soon first) → t21 listing topic + "JULIÁN'S
  OWN LISTINGS" in Shawna's knowledge. Claude's daily social check reads his Instagram captions (Metricool) for just listed / coming
  soon / new listing / sold and files each as a "Shawna command" note "listing: <address> <status> · <caption gist>". Lilian 1906 =
  his wife: tag Test - do not market.
- NO REPEATS (Dec 12, Derek Zambon 2514 got the Rustic Ridge text 6+ times, 14:21-15:10: every send reached him but came back
  "Not Delivered"/error, the 6-h SENT_ block was cleared, processTextQueue retried every 15 min): bbSendNow reads the client's real
  Messages threads (bbAlreadySent, last 10 per chat) BEFORE every client text and refuses the same words sent in 6 h; a "failed"
  send found in the thread counts as sent; the SENT_ block is only cleared for texts to Julián; client text rows fail after 2 tries
  (emails keep 24). Derek was stopped by a temporary Text Opt-Out tag (removed once his row was skipped).
- QUIET SENDS (Dec 12, his BlueBubbles screenshot: "Can't get buddy id … (-1728)" alerts for Lance 1994 / James / Arnel 2158, and a
  Messages "could not be sent… Resend?" dialog on Derek's thread): the "existing chat" routes in bbSendNow first check the chat exists
  (`bbChatExists`); no chat → skip to chat/new without running AppleScript (no alert). Never click "Resend Message" on that Mac's
  dialog (it would send another copy); click Ignore. Opportunity drafts get TODAY's date: no passed holidays ("Thanksgiving
  leftovers" went out Dec 10), no "new year" before Jan 1 (Lance got "start of the new year" Dec 11).
- EMAIL PHOTOS (Dec 12, his ask "on all my emails including my newsletter make sure the photo in my signature is working"): every
  email photo loads from GitHub raw (EMAIL_IMG_BASE; checked 200 image/jpeg): signature FOOTER_IMG, emails/*.html src= links, FUB
  templates 181+ (swapTemplateAssets once per EMAIL_IMG_BASE, only src= attributes) and blastHtml rewrites any juliancrider.com
  image src in newsletters. New email files: use https://raw.githubusercontent.com/jspice205/JuilanCrider.com/main/ for images.
- ESTATE SERIES (Dec 13, his phase three "buy an estate, not a house"): 6 scripts in social/explainers/estate-series.md (facts point to
  attorney/CPA/insurance broker; end card "Not legal or tax advice"). His pick: cartoon host + AI voice. `social/toon.js epN` draws an original
  cartoon host (his look: fade, beard, black bomber, open-hand wave, never a single raised finger) lip-synced to a Kokoro narrator
  (`social/tts.py`, Apache-2.0, local, free; KOKORO_DIR = model files from github.com/thewh1teagle/kokoro-onnx releases; voice am_michael,
  speed 1.12) → social/reels/estate-epN-toon.mp4. Turn on Instagram's "AI info" label when posting (synthetic voice). social/explainer.js =
  the text-only version.
- PITCHES ≠ LEADS (Dec 13: "Adriana Cukaj" 3495, Adriana Systems, a web designer in Europe (+41), pasted a sales pitch into the
  open-house sign-in at 9:13 PM PT Dec 12 → FUB lead + welcome email + open-house text series; Julián: "how did I get a sign in on the
  13th?"): `isSolicitation(d)` (4+ signals: unsubscribe/stop line, regards, "I build/offer", web design/SEO/automation/agency, link,
  >600 chars, non-+1 phone) in doPost → sheet row kept, nothing to FUB, no emails/texts, one "🚫 Sales pitch" line to him. 3495 → Trash +
  Solicitation, Not a Lead, Text Opt-Out, No Shawna. FUB dates are UTC: everything Shawna reads uses `ptDate()` (Las Vegas time).
- NURTURE TEST (Dec 13, his pick "do group A, B & D"; C = his own voice, last resort, maybe a cloned voice one day): automatic
  follow-ups (t21 + opp rows, not -first/opp-search) go through `nurtureSend` by contact id % 3: A plain text, B Shawna voice memo
  (ElevenLabs, says she's his AI assistant, script = his text in third person, no new numbers) + topic photo img/nurture/<topic>.jpg,
  D rotates voice+photo → explainer video (social/reels/estate-epN-toon.mp4, iMessage only) → text. "Nurture Test" tab logs every
  send; `nurtureStats` (GET ?action=nurturestats, boss "how's the test") = reply within 7 days per group. Starts Dec 14, judge ~Jan 13.
  His rule: all of this is lead generation; he doesn't reach out until they're ready to buy, sell or refer. NURTURE_TEST=off stops it.
  Estate series on TikTok + YouTube (Dec 13, his ask "track how those perform and convert… we'll triple down"): every episode also
  posts 4pm PT the same day as its IG trial, own Kevin MacLeod track per network baked in, AI label on (24 posts, Dec 14-Jan 8).
  This is his explicit change to the Nov 14 "never Shawna's AI voice to clients" note (disclosed AI only, Text OK only).
- FAL HOST (Dec 16, his ask "use Kling and fal and Seedream for the cartoon character"): his character sheet = social/toon/julian-sheet.jpg
  Approved pose: social/toon/poses/host.png (waist-up, open palms low). Kling pointed a single finger on the first test pose (hand at chest), so prompts keep hands low with open palms; check frames for pointing before posting. Kling takes ~3.5 min per clip.
  (+ hero/full crops). `social/falhost.py pose <name> "<pose>"` → Seedream v4 edit on fal (FAL_POSE_MODEL) → social/toon/poses/<name>.png;
  `FAL_HOST=social/toon/poses/<name>.png node social/toon.js epN` → falhost.py avatar (Kling AI Avatar, FAL_AVATAR_MODEL) lip-syncs the
  Kokoro narration on that pose and toon.js overlays it where the drawn SVG host was (feathered mask; captions stay). Cached in
  ~/.cache/falhost. fal key = network secret for queue.fal.run (header "Authorization: Key …"). Paid per use: check cost with him
  before batch runs. AI label on when posting.
- SPENDING RULE (Julián, Dec 17, after an unplanned ~$32 fal bill for the Estate host videos): NO paid run of any kind (fal/Kling,
  Monid, RentCast beyond free, ElevenLabs, OpenAI images, Lob…) without a written cost estimate and his yes first. A paid connector that
  costs more than expected is PAUSED until something cheaper is found. fal/Kling is paused (balance -$21.93, no top-up); ep14-16 jobs
  are saved in ~/.cache/falhost/*.job. Free first: social/lipsync_free.py (local Wav2Lip) failed on the cartoon (chin smear); open-source
  options (MuseTalk MIT, LatentSync) need a GPU this container doesn't have. Cheap option shown to him: Kling on hook + ending only
  (~55¢/ep, still pose in the middle).
  NEVER PAY FOR VIDEO AGAIN (Julián, Dec 17, after topping up fal $30 + $10 just to unlock ep14-16): no more fal/Kling or any paid
  video/avatar generation, ever, and never ask him to top up. Free only (free daily credits, open-source on a free GPU, or the $0 drawn
  host). Paid cost for reference: Kling avatar $0.0562/s → ~45 s episode ≈ $2.50; 1/day ≈ $75/mo, 2/day ≈ $150/mo. fal credit left
  ($14.02, Dec 17) is only for downloading the already-paid ep14-16 jobs.
  FREE HOST TEST (Dec 17, his ask): social/kaggle/infinitetalk-host.ipynb = InfiniteTalk (Apache-2.0) on Kaggle's free T4 (int8 talking
  model with the 4-8 step speed-up merged, fp8 text encoder, low-VRAM offload, 480p). `EXPORT_VOICE=social/kaggle/epN-voice.wav node
  social/toon.js epN` saves the narration (push it to main so the notebook can wget it); he runs the notebook and sends back
  host_epN_full.mp4; `FAL_HOST=social/toon/poses/host.png HOST_CLIP=<that mp4> node social/toon.js epN` builds the episode for $0.
  Untested on a T4 when written (RAM ~29 GB is tight). Kaggle is CONNECTED (Dec 16: Basic secret for www.kaggle.com on Test Code;
  api.kaggle.com is blocked, so KGAT tokens don't work). First API run: kernel juliancrider/estate-ep14-host. NEXT (his OK, after he
  sees ep14): weekly batch = models saved once as a private Kaggle dataset (no 30 GB download per run) + one run making 3-5 episodes. ep14-16 fal jobs: fal later answered "Request not found" (results gone).
  RESULT (Dec 17): kernel juliancrider/estate-ep14-host ran by API (Python 3.13 image: shims for xfuser/xformers/decord, SDPA fallback
  for flash-attn, split_num 20). It works but is far too slow: 10 s of video took 546 min (8 steps x ~16 min x 4 chunks, model
  offloading on the T4); a 35 s episode needs ~32 h, more than Kaggle's 30 free GPU h/week. Free Kaggle InfiniteTalk = not viable
  for daily or 3/week. Test clip downloaded once www.kaggleusercontent.com was allowed (Dec 17).
  MOUTH-ONLY (Dec 17, works): social/kaggle/musetalk-mouth.ipynb (kernel juliancrider/estate-ep14-mouth) = MuseTalk v1.5 (MIT) in a
  Python 3.10 uv venv (torch 2.0.1 cu118, mmcv 2.0.1, setuptools<70, MPLBACKEND=Agg) re-lip-syncs the 10 s InfiniteTalk body clip
  social/kaggle/host-loop-ep14.mp4 (played back and forth) to a full narration: 35 s in 4.2 min, 6 min per run, $0, clean cartoon mouth.
  Then KOKORO_DIR=… FAL_HOST=social/toon/poses/host.png HOST_CLIP=host_epN_mt.mp4 node social/toon.js epN. Daily is easy on the free quota.
- KLING IS BACK (Dec 18, Julián's call after seeing the free avatar: "not bad but not good… let's do them through fal and I'll add money from
  time to time"): this replaces the Dec 17 NEVER PAY FOR VIDEO rule for the Estate host only. Kling AI Avatar via fal (falhost.py avatar,
  standard ~$0.056/s ≈ $2 per 35 s episode), ONE episode a week, cost named before each run, stop when the fal balance runs out and ask
  him to top up (he adds money himself). Judge after the first 12 posted episodes, then pick the next series. Free fallback =
  social/kaggle/musetalk-mouth.ipynb (MuseTalk mouth-only, batches several episodes, ~4.5 min each).
  HOLD (Julián, Dec 17 night): no new Estate episodes and no weekly video batch (Kling or free) until all 16 episodes have run as
  trial Reels and he has seen how they did (views, saves, shares, follows, DMs/calls). Report the results across all 16 first; he decides.
- INTEREST VIDEOS (Dec 13, his ask: "if I search for home equity but I get an explainer video about trust… I could blow it off"): the
  nurture video step picks by interest, not rotation: `nurtureInterest(p, text)` (tags + the follow-up's subject) → seller / relocation /
  newbuild / luxury / buyer / general → NURTURE_INTERESTS episode order → first one they haven't had (Nurture Test tab Topic = epN).
  New eps 13 equity ("that online number isn't an appraisal"), 14 list price vs appraisal, 15 new construction (agent on the first
  visit), 16 first 30 days in Nevada (DMV license + registration). Videos stay generic (public repo): names only in Shawna's bubble.
- MONEY, NOT VIEWS (Dec 13, his ask: "track DMs, tour requests and booked calls… within 30 days"): "Outcomes" sheet tab (logOutcome: one
  row per person per kind per day): tour (showing booked/requested, "Tour this home" on a Search Report), call (consult booked/requested),
  listing appt, dm (Instagram DM via ManyChat webhook), lead (other forms). Source = ?v=<id> / utm_content on the link they came from
  (site keeps it 30 days in localStorage jc_v; forms add "From: …", bookings send v) or search:<token>. GET ?action=moneystats&days=30;
  boss "how's the test" / "what's making me money" → moneyStatsText (by source + nurture groups with tours/calls/DMs 30 days after the
  first send). Video links: juliancrider.com/?book&v=<video id> (YouTube descriptions, Story stickers, texts). Instagram DMs only count
  when ManyChat Pro sends them to instagramWebhook (free plan can't).
  Group E (his yes): buyers with a budget (FUB price, or Luxury Buyer = $1M-3.3M), every 4th (id % 4 = 3) → Shawna texts a private
  Search Report of homes that fit (nurtureHomes, RentCast; NURTURE_HOMES_MAX 15 searches/month, free plan is 50).
- HOME VIDEOS (Dec 13): `node social/toon.js home social/homes/<slug>.json A|B|C` → full-bleed photo Reel (no cartoon host): hook (3 versions
  for the 3-trials rule), price + beds/baths/sq ft, listing points, "Want to see it?" + juliancrider.com/?showing; a legal line on every
  frame ("Listed by <agent>, Boeckle & Co. · Equal Housing Opportunity"). JSON = [spoken, on-screen] pairs, facts from the listing only.
  Photos must be ones the team owns (listing photographer's set from the listing agent), never pulled from Zillow/Homes.com.
  Caption link: juliancrider.com/?showing&v=home-<slug>-<a|b|c> so tours count per video. social/homes/sample.json = the look demo.
- INVENTORY RULE (Julián, Dec 13: "I'm not the product, the home is the product… our team is like Chanel"): PUBLIC posts/ads = his and
  the team's own listings + new construction (builders let agents promote); never advertise another brokerage's listing publicly.
  PRIVATE 1:1 sends of any MLS listing to a client who's looking are fine (his call: no written consent needed for that); still never
  copy or alter listing photos (link to them). Selling content leads with the home, not with him.
- QUIZ GUIDES (Dec 13, his ask "the pdf … of information people that fill it out can download"): guides/build.js writes guides/<slug>.html
  + .pdf (desert-move / the-upgrade / next-chapter / second-home; facts only from the cited sources: NV Constitution, DMV, Clark County,
  NRS 113/116/361/375/645/645D, NRED forms; "not legal, tax or lending advice"). Quiz result lines now only describe what the guide
  covers (no video-walkthrough or "trusted agent" promises); after submit: Download the PDF / Read it online / Book a free call. Apps
  Script emails the guide link from bcolv right away (note "Email sent: quiz guide"); texts only when "Text OK: Yes" (series quiz:
  guide link + card, then one question at 48 h). Edit a guide → change build.js, run it (needs Playwright), commit both files.
- HEALTHCARE (Dec 18, his yes): juliancrider.com/?healthcare (`healthcarePage` in index.html, folder healthcare/) = page for doctors,
  nurses, residents moving here: 10 hospitals + UNLV med school with addresses and areas (SNHD directory, UNLV), license boards
  (medboard.nv.gov: no job commitment before the license number; DOs → osteopathic board; nurses: endorsement via Nursys + Nevada
  Nurse Portal + fingerprints), physician loans in plain words (AMA link, "not lending advice"), form → Website Leads type
  "Healthcare relocation" (Role / Hospital / Start date / Buy or rent / Price range / Lives in → Relocation tag when out of state).
  Recruiter letters: marketing/letterhead/healthcare/build.js → one letter + PDF per hospital/school, each with ?healthcare&ref=<slug>
  (JC_REF → Via Partner + Partner: <Name>); addressed to the department, never a named person in the repo; mailing-list.txt = public
  addresses, verify ZIPs before mailing. Mailing via Lob/Monid costs money: estimate + his yes first. Never pay or promise recruiters anything.
  Letters mailed Dec 18-19 via Lob/Monid, tag hc-letter (12 letters, ~$1.23 each; all COMPLETED 200; expected ~Dec 29-31).
- A's LETTER MAILED (Dec 14, his yes): Lob via Monid, run 01M9S64REJ70CD89EHDSW3BSE5 (tag as-letter), color First Class to Marc Badain,
  400 Ball Park Dr, West Sacramento CA 95691-2824, expected ~Dec 22; track with Lob /mail/tracking. Letters: typed + script signature
  (not fake handwriting). Team listing photos: Drive "Listing Photos/Team Listings - drop photos here" (1QikeTLyw6lDGzsis7dfyHvshCXSUIVyw),
  one subfolder per address + READ ME; share it with Lily/Joey when he gives their emails.
- INVESTOR BUY BOX (Dec 13, the 36-home investor; Landon, his broker, is the possible buyer): single story; gated, guard-gated
  preferred; views or a big lot; a two-story only if it's something special or has views. Screen the investor's parcels against this.
- UNFINISHED SIGN-INS (Dec 14, Matt at the 2074 Cherry Creek open house typed his info but never tapped Sign in): `watchDraft` on
  both sign-in forms (?signin funnel + Homes > Open house) sends action 'draft' (name + phone or email) after 20 s idle or when the
  page is left; a line under the button says what's typed is shared with Julián. `saveDraftSignIn` → "Unfinished Sign-Ins" tab
  only (no FUB, no texts/emails: they never finished, so no consent); `processDraftSignIns` (remindUpcoming) alerts him 10+ min
  later unless a real sign-in with that phone/email arrived. He adds them himself ("add <name> <phone>").
  Forewarn (his ask: look up phone numbers by name + county address to enrich contacts): declined. Forewarn has no API, its terms
  allow identity/safety checks on people he's meeting, not data enrichment or marketing, and a number found that way has no text
  consent. Enrichment stays on public county records (enrichPerson) + what people give him.
- STREET VIEW FRONTS (Dec 14, his yes): `streetViewBatch` (hourly hook) reads Drive "Street View list.txt" ("Label | address" per
  line) and saves one Street View JPEG per line into Drive folder "Street View Photos" (GOOGLE_MAPS_KEY; skips saved labels;
  no-imagery lines → "Street View Photos - missing.txt"). The list stays in Drive, never in the repo. Used for the investor
  portfolio decks (built in Claude's scratchpad, not the repo).
- DUTIES (UNREPRESENTED SELLER) + SIGNED PAPERWORK (Dec 14): boss fast path "duties link for <name>, <email>, <phone>, acting for
  <buyer>[, other licensees]" → createDutiesLink(..., 'seller', {actingFor, extra}) → juliancrider.com/sign.html link where the
  seller signs Duties Owed as the UNREPRESENTED party (Buyer box checked, "acting for <buyer>", additional licensees Yes + 525A note
  when asked); FUB note "Duties link" on 2221 holds the link. `fileSignedPaperwork` (remindUpcoming, every 15 min, SIGNED_FILING=off):
  e-sign completion emails (Authentisign/lwolf/DocuSign/dotloop/SkySlope/zipForm, PDF attached, 3 days) in his Gmail → Drive "Signed
  Paperwork/<date subject>", FUB note on the client matched by email, one text to him. Needs the gmail.readonly scope in
  appsscript.json, which is NOT added yet: a scope change holds every auto-update until he runs updateFromGitHub by hand, so add it
  only when he's ready to click Run. Portfolio deal: seller-paid commission via GLVAR Irrevocable Real Estate Commission Agreement
  (buyer = Landon Boeckle and/or affiliates/assigns; Landon signs as broker), seller gets Duties Owed as unrepresented party.
- VOICE MEMOS v2 (Dec 14, his review of the first ones: "need to be information and value… sound like me… 'he asked me to pass this
  along, reply to this text' sounds like a robot"; Sarah Johnson 269's memo never went): `nurtureVoicePlan` writes a real voicemail from
  his office: NO AI line, no "Julián asked me", no third person; value in order = their home by STREET NAME (owners: online estimate,
  what they paid, rough equity, said to them as "your home"), the market, rates (averages), one line on their interest; ends with one
  Chris Voss open question, which is also texted after the audio. AI disclosure only in the text bubble, once per person ("it's Shawna,
  Julián's AI assistant"; later "Shawna here"). `speakNumbers` writes every number out in words for ElevenLabs; names are spelled how
  they sound (say_name) or left out. A duplicate-blocked bubble on a retry now finishes the missing photo/audio (NURT_<id>_<step>).
- WHO THEY ARE (Dec 14, Sal Salomon 3497, Julián: "he's an agent and developer that builds homes, he's not trying to buy… you should be
  able to tell"): assistantReply adds `whoTheyAre(tags)` (Agent/Realtor, Developer/Builder, General Contractor, Vendor) → Shawna talks
  shop as a peer, no buyer/seller questions, and never commits Julián to a visit/call/time herself. Agents are still texted. Sal = Developer.
- EMAIL OPENS (Dec 14, his ask after "has Herb opened the email?"): every sendFromBcolv email (not to his own addresses) carries a 1x1
  pixel `emailPixel` → web app GET ?action=px&k=<token> → `emailOpened`: "Email Tracking" tab (Sent, Token, To, Subject, Opens, First/Last
  open, Notify), first open → FUB note "Opened email: <subject>" + tag Opened Email; a reopen 12+ h later → note "Opened email again". NO texts to him
  (his ask: "I just need you and Shawna to be able to look"); answer "did X open it?" from those notes / the tab. Opens <20 s after send = scanner,
  ignored. Image-blocking apps never count; Apple Mail Privacy can fake an open. EMAIL_TRACKING=off. Herb's Dec 14 email predates it.
- SCREEN TAG (Dec 16, Janet 3513, 647-852-4530, likely bot): tag `Screen` → whoTheyAre adds SCREENING to Shawna's prompt (find out how they
  got his number, who they are, what they want; only juliancrider.com; no photos/personal info/codes/links/other apps/money talk; flags him).
- MEMO + FOLLOW-UP WORDING (Dec 16, his review): a voice memo that mentions specific homes ends by offering to send them ("Want me to send you any of those?") instead of a call ask; memos and opportunity texts never mention admin (email address, phone, "double-check") or assume life events (showings, a move) the notes don't show. Closing gift tasks suggest Goody (ongoody.com: gift sent by text, the client enters their own address). His personal calendar is CalendarApp.getDefaultCalendar() (the script owner's account), already read by Shawna.
- SLOW ROLL (Dec 17, his ask: "add value before you ask for the call… you have to get a response first… real estate is a slow roll"):
  nurtureVoicePlan(p, text, {replied, ask}): replied = BB_TASK_<id> (they've texted in). Never replied → no call/meeting/showing/booking/
  "let's connect" in the memo or its question (pushy regex rejects the script → plain text fallback). A question only every other memo
  (c.n % 2 === 0), and it invites them to talk about themselves/vent, never about a call. nurtureFacts adds f.news = one live headline
  (business, economy, AI/tech, Las Vegas) via webAnswer, opened first and tied back to homes/money; never news from memory (he asked about
  "Warren Buffett's death": not confirmable, Shawna only uses sourced live news). SALES_RULES "SLOW ROLL" = tactical empathy in our own
  words (labels, mirrors, silence, "that's right"). His Never Split the Difference PDF is NOT added: copyrighted (and likely a pirated
  copy) and this repo is public; principles only, in our words.
- COMMUNITY SEARCH (Dec 19, his "Search all the Contata's for sale in Anthem Country Club" went to `ask` and failed): boss fast path
  ("for sale"/listings + search/find/show/what + "in <place>") → `communitySearchText`: RentCast active listings (zip/city) → each
  listing's lat/long on the Assessor parcel layer → its Assessor page; only homes whose "Assessor Description" subdivision matches the
  community (csMatches: COUNTRY = CNTRY) are listed, with county sq ft/year/style. The county record has NO builder field: builder +
  model come from the "Community Models" tab (fast path "model: <community>, <plan>, <builder>, <sq ft>, <beds>, <stories>, <floor plan
  link>"); a home is "likely the <plan> (verify)" when county sq ft is within 2%. Unknown plan → web search hint labeled NOT verified.
  Floor plans are linked, never copied. No community named → normal homeSearchText.
- VALUE FIRST (Dec 19, Julián: "give them the candy, don't ask if they want candy"): findOpportunities follow-ups (texts, emails, Shawna
  check-ins) GIVE one piece of real expert advice fitted to their interest (owner: estimate + appraisal note, 3% tax cap claim, updates that pay
  back; buyer: full pre-approval, seller buydown, HOA resale package, agent on first new-build visit; relocation: no state income tax, DMV 30 days,
  areas; seller: price to the appraisal). Never "want me to send…/next step?/does that match?", no vague market claims, at most 1 in 3 ends with
  a question about them. Voice memos ask a question every 3rd memo (was every 2nd) and never offer to send. First texts still skip the
  voice/text test (they carry STOP + card). Contact card now loads from GitHub raw (5/5 Dec 18-19 first-text cards failed); FUB "didn't go
  through" notes now include the reason.
- DID YOU KNOW (Dec 19, Julián: "trust, land trust, ownership, LLC purchases… act as a $10,000,000 real estate advisor, not a first time buyer
  advisor"): DID_YOU_KNOW in Code.gs = 12 sourced ownership facts (living trust/probate, NV deed upon death NRS 111.655, Garn-St Germain trust vs
  LLC due-on-sale, LLC and title/insurance, owner privacy, land trust = privacy only, homestead $605K NRS 115.010, Section 121, 1031, 3% tax cap,
  no state income tax, NRS 375.090 trust transfer). DID_YOU_KNOW_RULES (follow-ups + voice memos): luxury/owner audience by default, one fact
  as "Did you know…", always "I'm not an attorney, run it by a tax attorney; happy to introduce you to the one I trust" (tax attorney, not CPA), never tells them what to do. Add facts only
  with a source.
- GOOGLE ADS (Dec 19, his ask "do whatever needs to be done to better my Google ads"): Adspirer free plan (15 calls/mo) is used up until
  Jan 9, so the account review + changes happen then (plan in marketing/google-ads-plan.md: negatives, Search-only, relocation + luxury
  ad groups, GA4 generate_lead import, budget only with his yes). Site now remembers ad clicks 90 days (index.html JC_AD: gclid or
  utm_medium cpc/paid) → forms carry "Ad: google · campaign · keyword" → FUB source "Google Ads" + tags Google Ads, Paid Ad (adSource).
- EMAIL ALERTS NOW (Dec 19, Darryl Curry 2512 emailed 3:54pm and Julián only got the 60-min "Still waiting"; his ask "anytime I get an
  email send me a text immediately"): checkClientEmails texts "📧 X just emailed you" + their own words right away whenever the email
  brief didn't go; processEmailAssistant texts what they wrote even when the AI draft fails. "email … text me" no longer flips TEXT_ALERTS.
- NOTES FROM THE RECORDING (Dec 19, his ask "cheaper, it's just recording"): Vapi bills per connected minute even when Shawna Notes is
  silent. notesEndOfCall now queues NOTES_AUDIO; processNotesAudio (processAssistantQueue, 60 s+ after the call) downloads the recording
  (`vapiRecording`, shared with sendCallAudio) and types it out with free Groq Whisper; Vapi's live transcript (cache NOTESBK_) is the
  backup after 4 tries or a >24 MB file. Turning Vapi's live transcriber down/off still needs Vapi's docs (docs.vapi.ai blocked here).
- SHAWNA NOTES ON TWILIO (Dec 19, his pick over a 2nd Vapi number: Vapi's Usage-only plan allows 1 free number, main Shawna has it):
  a plain Twilio number (+1 725-550-5736) + TwiML Bin (<Play> audio/shawna-notes-greeting.mp3 = Bella (Kokoro af_bella) recording notice, <Record maxLength 3600> with recordingStatusCallback = web app ?twrec=1).
  doPost → `twilioRecording` (only AccountSid = Settings TWILIO_SID, RecordingUrl on api.twilio.com) → NOTES_AUDIO {tw:1} →
  processNotesAudio downloads <url>.mp3 with TWILIO_SID/TWILIO_TOKEN (Settings tab), texts him the mp3, Whisper → call notes. No AI on the line.
- THIS WEEK IN VEGAS (Dec 20, his yes: lifestyle value, not just real estate): a weekly local list (events, free stuff, new food spots,
  holidays) as a 5-slide Instagram carousel (social/this-week/build.js: edit the slides array, run it in a scratch folder, slides go to
  social/carousels/twiv-MMDD-N.jpg). Every item re-checked on the venue's/city's own page or a dated news report the week it posts (the
  Summerlin parade ended Dec 19, so it was cut); sources on each slide; no prices or hours we can't confirm; tag businesses only if verified.
  A weekly scheduled task (Wednesdays ~1:37pm PT) builds the Thursday edition. Group texts of it only once OUTBOUND_TEXTS is back on.
  First edition Dec 21-27: Bellagio Conservatory, Ethel M lights, Sam's Town Mystic Falls.
- LINKEDIN (Dec 21): personal profile connected in Metricool (brand 5871119, urn:li:person:4e0cGzox7j). Plan in marketing/linkedin-strategy.md: founder first (SocialPod), real estate as proof, 2-3 posts a week (Mon founder, Wed carousel as PDF via linkedinData.publishImagesAsPDF, optional relocation post), audience = HR/relocation/recruiters, high earners moving, referral agents. No automation or pods; SocialPod facts only from him. First post: ownership carousel Dec 23 9am. Familynk is a separate Metricool brand (8760928): leave it alone.
- APPLICATION CONTENT (Dec 21, his yes, from @elitecontentplaybook "storytelling / tactical / application, skip EduSlop"): one
  application post a week = his expertise on a real home, home first: "Here's what I'd offer on this home" (team listing or new
  construction: $/sq ft, days on market, what to watch), "$1.5M from LA, where would I put you?", walkthrough red flags, "I'd list this
  for X, not Y". No price promises, Fair Housing safe, team/own listings + new construction only in public posts, photos the team owns
  (Drive "Team Listings - drop photos here", empty Dec 21). Fewer estate/how-to explainers (under 20 views vs 120-250 for home posts).
  Dec 21 (his call): he won't film these; later we build an AI tool/plug-in that makes application videos (free first, spending
  rule applies). Off-market homes only with the owner's OK, a no-address breakdown, or a hypothetical (never present a private home as for sale).
- REPLY-FIRST TEXTING (Dec 23, Julián's yes, after Apple blocked iMessage on 702-498-2571: Apple support said someone who hadn't saved
  his number tapped "Report Junk"; Apple says a message can't be reported once the person has replied): an AUTOMATIC text goes only
  to a number that has texted his line before (`hasTextedIn`: any message from them in a Mac chat → TEXTED_IN_<number>). bbSendNow
  refuses the rest ("Reply-first: …"; Text Queue rows → "skipped: has not texted you yet"); textable/sendTouch/findOpportunities/
  runListingFlow send email instead. Texts Julián asks for himself (his commands to Shawna, scheduled texts, Claude's "Send text"
  notes) set BB_APPROVED and still go. Settings REPLY_FIRST=off turns it off. Open-house and website contacts are invited to
  text first: Julián tab "Text me" card (sms: link + img/qr-text-julian.png) and the printable open-house sign
  img/qr-open-house-sign.jpg (no address; prefilled "I was at your open house today"). Texting itself is still OFF
  (TEXTING_HARD_OFF = true, Dec 22) until he says iMessage is back.
- SHORTCUTS TEST (Dec 23, his yes; goal: Shawna/Real Estate Genius texting from the agent's own number with no Mac): web app GET
  ?action=sc&key=<SHORTCUT_KEY>&from=<sender>&text=<message> → `shortcutReply` returns Shawna's answer as plain text (sends nothing
  itself); the iPhone automation "When I get a message containing test shawna" → Run Immediately → URL Encode + Get Contents of URL →
  Send Message to the sender. SHORTCUT_KEY via Settings tab; until SHORTCUT_MODE=live only "test shawna" texts get answers. Shawna Log
  rows What = shortcut (with seconds taken). To learn: does the trigger fire for any sender, and while the phone is locked.
  terminal-phone (govijr) ruled out: iPhone only, no input while locked, needs a Mac + Xcode, unauthenticated control port.
  Android plan: our own app (SMS permission; Play Store limits it to default texting apps, else direct download).
  RESULT Dec 23: it WORKS over green SMS (his number is still blocked for iMessage): the automation fired on a "test shawna" text
  and Shawna's answer went back. Limits found: it only runs while the iPhone is UNLOCKED ("automation will run once iPhone is
  unlocked"), and texts sent as iMessage go to the Mac signed into that Apple ID instead of the phone. So a product version needs a
  spare iPhone kept unlocked on a charger, or Android.
  SAFETY + FUB (Dec 23, his yes): shortcutReply → saved-in-his-phone senders arrive as a NAME → stay out (unless exactly one FUB
  contact of his has that name); his own numbers (or SHORTCUT_BOSS_NAME = how his personal phone is saved) → `shortcutBoss`: "Shawna
  on/off/test" (SHORTCUT_MODE), "pause Shawna [N hours]" (SC_PAUSE_UNTIL, default 4 h) / "resume Shawna", "pause <name|number>" (12 h,
  SC_PAUSE_<phone>: the stand-in for the 60-second window, since a shortcut can't see his own texts), else bossCommand with SC_CAPTURE
  (her texts to him are returned, not sent; sends to anyone else error "isn't built yet"). Clients: STOP → OPTOUT_ + Text Opt-Out +
  unsubscribeContact; quiet hours 8am-10pm; SHORTCUT_DAILY_CAP 60 total + ASSISTANT_MAX_PER_DAY per person (SC_DAY); FUB lookup by
  phone (other agents' contacts skipped; unknown numbers → newNumber, captured); `shortcutClient` = notes "Text from X · 📱 iPhone" /
  "Text sent · 📱 iPhone shortcut", thread memory SC_THR_<phone> (7 days, 16 lines), escalations/Has Agent/pull-outs → no reply +
  draft note + notifyJulian, closers/tapbacks/emoji get no reply.
  SENDING TO OTHERS (Dec 23, his ask "text Lisa… Shawna should do everything exactly the same"): the new shortcut calls with &fmt=json
  and &phone=<sender's number from Get Details of Contacts> and gets {"reply", "send": [{to, text}]}; it texts reply to the sender and
  Repeats over "send" (Send Message item.text to item.to). In boss capture with json, bbSendNow puts sends to anyone else in that list
  (STOP/NOTEXT respected, approvals as usual: "text Lisa…" → "Want me to send it?" → YES → the list); attachments to clients are skipped.
  &phone= also replaces SHORTCUT_BOSS_NAME (saved senders: FUB lookup by that number; his own number = boss). Old shortcut (no fmt) =
  plain-text reply only.
  PHONE TEXTING (Dec 23, his ask "everything exactly the same… scheduled texts, photos, voice memos"): Settings TEXT_VIA=phone →
  textingOff() false, bbSendNow/bbPostAttachment put every send in the "Phone Outbox" tab (phoneQueue; files = Drive "Shawna Phone
  Files" anyone-with-link uc?export=download, trashed after 3 days); Mac checks (bbAlreadySent/bbLastSendFailed/bbTheyReplied/
  checkTextingMac/BB_DOWN_SINCE) are skipped. The phone picks up waiting items with every shortcut reply (send list) and via the
  "Shawna Outbox" shortcut (GET ?action=scout&key=; Time of Day automations / "Hey Siri"; optional SHORTCUT_WAKE_EMAIL wake-up mail,
  ≤1 per 10 min). Send items = {to, text, url}: url → Get Contents of URL + Send Message. Client items only 8am-9pm PT, expire after
  24 h, STOP re-checked at handover; notes say "Text sent · 📱 handed to your iPhone" (not verified delivered). Group sends stay
  paused (OUTBOUND_TEXTS). TEXT_VIA unset = old Mac path (still off).
  HOURS (Dec 24, his ask "agents should set the time Shawna can respond"): text "Shawna hours 9am to 7pm" from his phone →
  ASSISTANT_START_HOUR / ASSISTANT_END_HOUR (clamped 8am-10pm); "Shawna hours?" shows them. Call recordings (Vapi) also go
  through the phone outbox as files. He confirmed the automation runs whenever the phone is on and unlocked (not only on the home screen).
  YOUR TURN FIRST (Dec 24, his ask): shortcut v2 (&v=2) client replies are held SHORTCUT_WAIT_SEC (default 60, max 300; "Shawna wait 2
  minutes" sets it, "Shawna wait 0" = instant): response {send: [heads-up to him with her draft], wait, go}; the shortcut Waits, then GET
  ?action=scgo&key=&go= → the reply, unless he cancelled it (the response also carries "next" = that full link, so the shortcut
  just does Get Value for next → Wait → Get Contents of URL → Run Shawna Send). TAG TEAM (Dec 24, his ask): "mine"/"skip" = skip only that reply (she
  answers their next text; the iPhone can't see his own texts, so he has to say it); "take over [name]" / "pause <name>" = she stays
  out 30 min (SHORTCUT_TAKEOVER_MIN; was 12 h, his call); "finish up [name]" = back in + sends the reply she held (SC_KEPT_, 30 min).
  Note "Text NOT sent · Julián took it" on skipped replies.
  LIVE CONVERSATION (Dec 24, his ask): heads-up + wait only on the first reply; once she has answered that person twice within
  45 min (SHORTCUT_CONVO_MIN) she replies at once with no heads-up. "test shawna" texts skip Shawna's hours. Responses are always JSON.
  AREA RULES (Dec 24, his yes): SALES_RULES "AREAS AND COMMUNITIES" = community facts only when given (no made-up sizes/amenities),
  never "family-friendly"/schools/safety, schools → ccsd.net; shortcutClient FH_RE guard rewrites once, then holds it for him. Client
  sign-offs (closer or convoEnded) get no reply.
  REAL AREA FACTS (Dec 24, his ask "have Shawna pull real information"): AREA_Q texts (communities, neighborhoods, gated, HOA…) →
  liveInfo adds areaFacts (webAnswer, groq/compound-mini web search, with the last thread lines so "rundown on ridges" resolves);
  she says it's from public sources. Note: The Ridges is in Summerlin (Las Vegas), not Henderson.
  REAL LISTINGS FOR CLIENTS (Dec 24, his yes): a client asking for listings/homes for sale (LISTING_Q) → scClientListings: router
  model turns their words + thread into city/zip/price (FUB price as budget) → homeSearchText (no who: no auto-send/portal) → Search
  Report link in Shawna's reply + FUB note "Search Report sent by Shawna" + important alert. SHORTCUT_SEARCH_MAX 20/month (RentCast).
  BACK WAY IN (Dec 24, his ask): while Mac texting is off, BB_APPROVED texts (his commands, scheduled texts, Claude's "Send text"
  notes on any contact) go to the Phone Outbox (PHONE_ROUTED; dup-checked 6 h, STOP respected); the iPhone sends them on its next
  shortcut run or via the wake-up email (SHORTCUT_WAKE_EMAIL + Mail automation → scout link → Shawna Send). SC_OUTBOX=off stops it.
  REPLY TO (Dec 24, his ask): "reply to Lily" → router text draft:true → draftThreadReply reads the shortcut thread (SC_THR_) first;
  every text the iPhone sends for him is added to that thread (scThrAdd). TEXT_VIA=phone → Mac-side client texts become drafts only.
  TEXTS FIRST, EMAIL IF DOWN (Dec 24, his rule): updates/alerts to him go to the phone as texts; phoneBossFallback (every 5 min) emails
  any he-bound Phone Outbox rows still waiting after PHONE_EMAIL_AFTER_MIN (15) and marks them so the phone won't send them late.
  NO FAKE LISTINGS (Dec 24: his "send her the list" drafted 3 invented Ridges addresses + prices): boss text actions that ask for
  listings, or whose draft has an address + $ price, are replaced by the real Search Report link (scClientListings) or refused;
  shortcutClient escalates a reply listing homes with no Search Report built.
  Voice messages/photos reach the shortcut with no words → notifyJulian "🎙️ X sent a voice message or photo" (no reply). His own spoken
  commands: use keyboard dictation (the mic key) so they arrive as text.
  SHOW, DON'T JUST TELL (Dec 24, his ask "everything the same"): shortcutClient's prompt offers an optional JSON "attach" (≤2): map:<addr>
  (Maps link), photo:<addr> (Street View JPEG file), card (contact card), page (client page link), guide:<slug> (quiz guide PDF);
  addresses only from the thread/notes/FUB address. `scAttachments` adds links to her text and files after it; listing links in her
  reply get their og:image photo. Polls aren't possible (iMessage-only, not from shortcuts).
  Slow boss jobs (Dec 24): a shortcut command taking >50 s (comps, county, community search) also puts its answer + files in the Phone
  Outbox (phoneDrain now runs even without TEXT_VIA=phone), so it arrives with his next text / pickup if the phone stopped waiting.
  One shortcut does everything: run with no text (Time of Day automations) = outbox pickup. Client voice messages don't reach the
  shortcut (text only); Shawna's voice memos use ElevenLabs (Apps Script can't run Kokoro/Bella).
  TEXT FIRST (Dec 24, his rule: "Shawna should only text if there's a back and forth… emails to new clients… encourage them to text first"):
  reply-first stays on, also on the iPhone path. In phone mode hasTextedIn also counts FUB notes "Text from <them>"/"They texted" (NOTIN_ 30 min).
  Any queued text that hits reply-first goes by EMAIL instead (textAsEmail, his call: "instead of texting them email them the follow up"). Open-house
  sign-in done screens (form + ?signin funnel) show "Text me so you don't miss my messages": img/qr-open-house-text.png (SMSTO
  "Hi Julián! We met at your open house today.", for the kiosk iPad) + a tap-to-text button. EMAIL_FOOTER v7 adds "Fastest way to reach
  me: text me at 702-498-2571" (sms: link). Texting stays on the iPhone shortcut even after iMessage returns (his call).
  ONE TEXT AFTER MEETING (Dec 24, his rule): the open-house thank-you (oh-2h) goes as one text to a guest with Text OK + tag Open House
  (not Online Sign-In) even before they text (FIRST_MEET); everything after is email until they text back. Agents' setup = shortcuts/SETUP.md
  (4 pieces: Shawna Send, message automation, 8:25 pickup, wake-up email). Android first draft in android/ (Kotlin, sideload; SmsReceiver →
  ?action=sc, OutboxWorker every 15 min → ?action=scout; files sent as links; untested, build in Android Studio). Newsletters get original
  designed artwork (New Year: emails/img/newyear-2027.jpg, drawn in code).
  DRIP REDESIGN (Dec 24, his yes): Hot/Warm 141-148 + Legacy/Nurture 149-176 (v2; Legacy/Nurture keep his approved words from source.json) = artwork (emails/img/drip-*.jpg, emails/drips/art.js) + one useful tip
  (facts only from his sourced articles) + "text me" close; bodies in emails/drips/bodies.json (emails/drips/build.js), loaded by
  applyDripDesign once per DRIP_DESIGN_VERSION from the hourly hook. Edit build.js, rebuild, bump the version to re-load.
  SHORTCUTS STAY (Dec 24, his call): texting stays on the iPhone shortcut (TEXT_VIA=phone) even after Apple unblocks iMessage;
  don't switch back to the Mac/BlueBubbles. The 8am update waits in the Phone Outbox until the phone runs the shortcut, so he
  needs a Time of Day automation (~8:25 AM: Get Contents of ?action=scout&key= → Shawna Send); else it's emailed after 15 min.
  REAL ESTATE GENIUS INSTALL (Dec 24, his call: "this shortcut process and automation is basically your AI assistant installation
  process"): ONE shared "Shawna" shortcut holds every step (sc call, wait/next, Shawna Send, pickup when run with no input), with Apple
  Import Questions for the agent's link, key and email (the shortcut passes the email so Shawna saves SHORTCUT_WAKE_EMAIL itself; not
  built yet). Agents then make only 2 automations (Apple can't share automations): Message contains " " → Run Shawna with Shortcut
  Input, and Email subject "Shawna outbox" → Run Shawna. 8:25 AM Time of Day = optional backup (iCloud mail is instant). Never share a
  shortcut that has a key inside. Julián's own setup keeps working; swap to the one-shortcut version only after a side-by-side test.
  CLIENT EMAIL FALLBACK (Dec 24, his yes, "we can launch with this"): phoneClientFallback (inside phoneBossFallback, 5-min tick,
  10am-8pm PT) emails a client any Phone Outbox text the iPhone hasn't picked up after CLIENT_EMAIL_AFTER_MIN (120) min, via
  textAsEmail from bcolv (one email per person, STOP respected, file-only rows skipped) and marks the row so the phone won't send it
  late. With his own 15-min fallback, this is the Real Estate Genius backup for a missed wake-up (no 8:25 automation needed).
  CLIENT_EMAIL_FALLBACK=off stops it. Possible later: wake the phone with a registered-number text (one automation total).
  NO COMPANY TEXTS (Dec 31, his ask after Shawna answered VESSEL's 833 marketing texts 4 times): shortcutReply skips toll-free
  senders (800/833/844/855/866/877/888) and short codes: no reply, no FUB contact (Shawna Log "skipped (toll-free…)").
  STOP ANSWERING SOMEONE (Dec 31, his "Stop texting Serena" went to the router and cancelled a finished group send): boss fast path
  "stop texting/replying to X", "don't text X", "block X", "leave X alone", "that's spam" → scBlockCommand: SC_BLOCK_<phone> (permanent)
  + tag No Shawna on his FUB contact; blank/"them"/"that number" = the last texter (SC_LAST_IN); "unblock X" undoes it.
  Dec 31 ("Stop texting Jennifer" = a number saved as Jennifer in his phone; got "Which one? Jennifer Huynh…"): a name right after
  someone texted (≤3 h) blocks that last texter unless they're a FUB contact with a different first name.
  SHAWNA CHAT (Dec 31, his ask "make it to where she responds even if the phone is off… more interactive, like photos"):
  juliancrider.com/shawna/ (shawna/index.html, Add to Home Screen) = private chat with Shawna straight through the web app
  (GET ?action=chat&key=SHORTCUT_KEY&text= → shawnaChat → shortcutBoss with CHAT_MODE: no 50-s outbox cut-off, files come back
  with mime/name). No business iPhone needed. Photos/voice memos/PDFs show in the chat, links become buttons (homes, map, FUB),
  street addresses get a 📍 Maps button. Texts to clients still need his YES, then wait in the Phone Outbox (iPhone or 2-h email
  fallback). Open page polls every 30 s (no text) → chatInbox shows his waiting Phone Outbox texts (marked "shown in Shawna chat").
  Key is typed by him on the page, saved in that phone's localStorage only. Shawna Log What = chat.
  WRONG-NUMBER SCAMS (Dec 31, "Serena" 548-998-9395, FUB 3533 → Trash + Scam: neighbor/wrong number/"may I know your age",
  Cyrillic look-alike letters; Shawna told her "I'm 38"): isScamText (SCAM_TEXT_RE + mixed Latin/Cyrillic words) from a stranger
  (no FUB or only Texted In) → SC_BLOCK_, Trash + Scam/Not a Lead/No Shawna, one alert, no reply. SALES_RULES PRIVATE: never share or
  invent anything personal about Julián. Strangers (Texted In) always get the 60-s heads-up (no live-conversation skip), since
  the iPhone can't see his own texts: he replies "mine" / "take over <name>" to stop her.
  BLESSINGS (Dec 31, his rule after Shawna turned down a free MGM Grand room for him and he lost it): any gift/free offer/comp/favor/
  opportunity → never say no or "not interested", never decide for him; warm thanks + "let me check and get right back to you", marked
  important so he decides (SALES_RULES BLESSINGS; PRIVATE no longer says "never accept" offers, it says never accept OR turn down).
  DAY CARDS (Dec 31, his ask "send photos of the calendar… text widgets explaining the day", mockups = dark glass, purple→teal like
  his SG avatar, never red): each morning-update section and every agenda/calendar/to-do answer gets a picture card first (`dayCard` →
  `dayCardSvg`: calendar time pills, still needs you, to-dos, deals with a Lead→Prep→Active→Pending→Closed stepper; no emoji in the
  picture), then its text (what he replies to). PNG via Cloudflare Browser Rendering (CF_ACCOUNT_ID + CF_BROWSER_TOKEN, else
  CF_AI_TOKEN) or Drive's thumbnail of the SVG ("Shawna Cards" folder); neither → text only. ?action=version lastCard = which worked.
  DAY_CARDS=off. Shawna chat page recolored purple→teal, "SG" avatar. His 8-min wait Dec 31: the server answered in 2.2 s; the delay
  was before the text reached it (iPhone automation), and ?action=chat wasn't live yet (6-h version budget; running updateFromGitHub
  by hand skips it).
  SHAWNA SPEAKS (Dec 31, his ask): chat page 🔊 = replies read aloud by the phone's own voice (speechSynthesis, free; her voice memos
  play instead), 🎙️ = speak a message (Web Speech where the browser allows; else the keyboard mic), tap a bubble to hear it. He prefers
  texting Shawna; the app is the Real Estate Genius standalone idea. Day cards arrive by text (photo + text) too.
  MORNING VOICE BRIEF (Dec 31, his ask: "3 things that will make me smarter… international; the Fed/national finance and how it plays
  out for national real estate, crypto/bitcoin, AI, stocks, bonds; my local market… an encouraging word and something to better myself…
  just a voice memo"): morningVoiceBrief (trigger 7am PT; text "brief me"/"morning brief" = now) → 3 groundedSearch calls (Gemini + Google
  Search, else Groq compound) + ratesText → BOSS_MODEL writes a ~3-min script (numbers only from the research; MVB_TIPS keeps the last 14
  tips so they don't repeat) → Kokoro Bella WAV to his phone only. "transcript" texts the script; voice fails → written brief. MORNING_VOICE=off.
  Fix (Dec 31, his first brief said "Tuesday, Jan 1st" on Thu Dec 31 afternoon): the greeting is built in code from the real clock
  ("Good afternoon, Julián. It's Shawna with your brief for Thursday, December 31st.") and the writer gets the date + "never say another";
  3+ topics (at least international / money: Fed, national finance → housing, mortgage rates, crypto/bitcoin, AI, stocks, bonds / local),
  ~3-4 min. Real Estate Genius: BRIEF_CITY (default Las Vegas, Henderson and Clark County), BRIEF_NAME, ASSISTANT_NAME; "brief me on Phoenix" = that city.
  WAKE RETRY (Dec 29: a 2nd answer 8 min after the 1st got no wake-up email (10-min throttle) and went by email at 15 min): wake-up
  emails at most every 3 min from phoneQueue, and phoneBossFallback re-sends one (every 5 min) while a text to him waits 3+ min.
  SEARCH FOLLOW-UP (Dec 29, PR 568): "look up / get me / need / want" + homes/properties/single story + $M or million = home search;
  a home-search ask is kept 30 min (LAST_HOMEQ) and a short area reply ("Summerlin guard gated") runs the search with both.
  REAL ESTATE GENIUS HOURS (Dec 24, his call): Shawna's REPLIES default 8am-10pm and each agent may set them up to 24 hours (they
  texted first, so it's a conversation). Anything Shawna STARTS (follow-ups, check-ins, campaigns, first texts) stays 8am-9pm in the
  CLIENT's time zone (TCPA quiet hours, 47 CFR 64.1200(c)(1)); some states are stricter (e.g. Florida 8am-8pm), so use the client's area
  code/state; the agent setting can't widen this. Today Julián's "Shawna hours" clamps replies to 8am-10pm; not built for 24 h yet.
  ONE-TEXT HAND-OFF (Dec 28, tested on his phone: a message automation with Text "Sender⏎Content" → Run Shortcut showed the sender
  number on line 1 and "Testin hi" on line 2): agents' message automation = Text (Shortcut Input → Sender, Return, Shortcut Input →
  Content) + Run Shortcut Shawna, no Dictionary. The Shawna shortcut sends that text as &raw= (URL Encode Shortcut Input); shortcutReply
  splits line 1 = from (+ phone if digits), rest = text. Picture guides (drawn iPhone screens, red TAP rings) are private artifacts "Shawna
  text setup" and "Shawna wake-up email setup". On his iOS, "New Blank Automation" is a big gray tile. Idea for Real Estate Genius: an
  "Add Shawna to your phone" page = cards + a screenshot helper chat + a checklist that turns green when the server sees the first
  pickup / first text / first wake-up.
  KEY + SPACE (Dec 28, 2 hours lost): a space after "key=" in the shortcut's Text box makes Get Contents fail SILENTLY (nothing reaches the
  server); a mistyped web-app address gives Google "file does not exist". Safari is no test: scout answers {"send":[]} for right AND wrong
  keys, and Safari signed into 2 Google accounts shows "unable to open the file". Debug with a Show Result of URL after End If. Wrong keys
  are now logged in Shawna Log ("wrong key: got N chars ending …xx"); keys compare ignoring capitals/spaces. Agents' shortcut must ask for
  the key via Import Questions (no typing into links). He chose NO Mac (Dec 28): memory = "Text Memory" sheet tab (memAdd/memThread, every
  text in/out via the iPhone, 30 days, 40 lines into Shawna's prompt + draftThreadReply); voice messages + delivery receipts stay
  impossible on the iPhone (a registered texting service would fix both, paid: estimate first).
- WORKING DOTS (Dec 29, his ask: "I don't know if she's working on it… have her send three dots back"): his shortcut commands of
  5+ words (not yes/no/mine/pause/Shawna on-off/hours/wait) get "💭 …" back at once (wait 1 + next = ?action=scgo&go=b…); the scgo
  call runs shortcutBoss (SC_BJOB_<token>, 15 min) and sends the answer. SHORTCUT_DOTS=off stops it.
- SINGLE STORY + TEAM LISTINGS (Dec 29, his ask): parcelFacts reads the county floor areas (1st/2nd/3rd Floor Sq. Ft.) → f.floors +
  f.stories (all sq ft on the 1st floor = single story; any 2nd floor = two story), beating the Style label. `storiesFor(addr)` (6 h
  cache). homeSearchText with singleStory checks up to 30 candidates (110 s) by county record, drops two-story, unknowns last with
  "verify". Every search adds `teamListingsFor(c)`: team site homes (for sale + coming soon) + his Listings tab (Active/Coming soon) in
  the price range ("not in the MLS feed yet").
- SEARCH MAP + GATED + SUMMERLIN + SAVED LISTS (Dec 29, his asks): every Search Report (?search=) opens with one map of all homes
  (Leaflet + OpenStreetMap from unpkg, numbered pins = cards, red T pins = team listings, placed by the county address locator).
  Search JSON has gated + area: area Summerlin = zips 89135/89134 (main guard-gated) + 89138/89144/89145/89166 (one RentCast call each); gated → `gateFor(county
  subdivision)`: "Gated Communities" tab first (his Yes/No wins), else webAnswer YES/NO saved there as "web (verify)" (≤12 lookups per
  search); not gated dropped, unknown last with "verify gate". Every search is saved (SAVED_SEARCHES, 12); "pull the Summerlin gated
  list" / "pull my list" / "run that search again" → `savedSearchRun` re-runs the closest one.
- AI IMAGES (Dec 29, his ask "whatever free AI image software there is"): Pollinations (no account) allows 1 image / 45 s per network and kept
  refusing from Claude's container; HF inference needs a token. Built `cfImage(prompt)` = Cloudflare Workers AI FLUX.1 schnell (Apache-2.0)
  on his own Cloudflare account's free daily allowance (Settings CF_AI_TOKEN + CF_ACCOUNT_ID; CF_IMAGE_MODEL overrides) → Drive "Shawna Images"
  + texted to him. Boss fast path "make/create/generate/draw an image of …"; testCfImage. AI images = mood/graphics only, never shown as a
  real listing or real home.
- T21 REPEATS FIXED (Dec 29: Arnel 2158 got the same rates email Dec 25-28; Nick Dossa, Levi Luna, David King, Ed Nigro, Roxanne
  Moreno twice): 21-day rows that went by email (status "emailed …", reply-first) never counted as sent, so runTouch21 picked the same
  people daily. "emailed" rows now count as sent (date = Sent col, set now, else Due).
- VOICE MEMOS BY EMAIL (Dec 29, his ask): automatic t21/opp follow-ups that go by email (reply-first) attach the same Shawna voice memo
  (`voiceEmailMemo`: nurtureVoicePlan + shawnaVoice → MP3 via the bcolv mailer) for nurture groups B/D (A = plain control), with one line
  "It's from Shawna, my AI assistant". ON since Dec 29 (his yes after the switch to free Kokoro Bella; this replaces the own-voice-only rule for email memos, AI disclosed in the email); Settings VOICE_EMAIL=off stops it; VOICE_EMAIL_MAX/day (default 2).
- KOKORO BELLA VOICE (Dec 29, his ask "use Kokoro Bella, you don't need ElevenLabs if not necessary"): shawnaVoice → kokoroVoice = the free
  public Kokoro demo (hexgrad-kokoro-tts.hf.space; its API list is hidden, so queue/join fn_index 4 [text, voice, speed, gpu] + queue/data
  stream → WAV URL; KOKORO_VOICE af_bella, KOKORO_SPEED, KOKORO_FN) → WAV memo; ElevenLabs only as backup (VOICE_FALLBACK=off = text instead;
  KOKORO=off = ElevenLabs only). ?action=version shows lastVoiceError. Also fixed "send me a voice memo says hello and tell me about the
  market" (the "say" match left "S hello…" and texted it back): "says" matched whole, a "saying" that holds a request is done as a request.
  Stories (Dec 29, his yes "Start Stories 3x Week"): Mon/Wed/Fri noon, autoPublish false (he adds the link sticker); cards in social/stories.
- OPEN HOUSE LIST + VALUE EMAILS (Dec 29, his "Build It"): `openHousePriorityText` = his "open house" FUB contacts split into agents/partners
  (referral network), already have an agent (Has Agent / Bought Elsewhere / Moved Away), opted out, and the rest ranked (visit ≤30 days,
  timeline, $ in sign-in notes, Tier A/B, $1M+, clicks, replies; an email of theirs with no reply = ⚠️ first). Mondays it's added to the 8am
  update (OH_LIST=off); boss "open house list" any time. `runOpenHouseEmails` (remindUpcoming, 10am-4pm, OH_EMAILS_PER_DAY 10, OH_EMAILS=off):
  guests from the Sign-Ins tab (last 10 days, email, not agent/neighbor/has agent/opted out) get day 1 "Thanks for coming by <place>"
  (seller disclosure NRS 113.130 + HOA 5-day cancel NRS 116.4109) and day 7 "A Nevada tax rule worth knowing" (3% cap NRS 361.4723 +
  blog link) from julianc@bcolv.com, FUB note each.
- NEVER GUESS, BOSS SIDE (Dec 30: his "voice memo about the real estate market" got router-written "prices up about 3 percent… rates
  around 6.5 percent"): a voice memo to HIM about the market/rates/anything with a number → research (liveInfo), and a chat reply with a
  % or $ market number is re-run as research; research prompt: every number must be in LIVE INFO or left out. Small talk is honest (no
  made-up day). Audio: Shawna sends WAV; the iPhone turns it into AMR only because SMS/MMS requires it (iMessage keeps WAV). Links only for email.
- EMAIL EMOJI + PHOTOS (Dec 30, his New Year test: 🥂 came through as ������, the hero and Reel photo were missing): sendFromBcolv
  turns 4-byte emoji into HTML entities (&#129346;) in every HTML email; newsletters link images with a ?v=N cache-buster and the
  Reel section has a cover photo (emails/img/reel-*.jpg, frame from the Reel + play button). BLASTS testV: bump it to send him a
  fresh test after a fix (newyear-2027 testV 2).
- EYE DOCTOR CALLERS (Dec 30, his ask): the Vapi number used to be a Nevada eye doctor's office; vapiPrompt tells those callers the
  office's number changed and to look it up online (never a guessed number). BLASTS `ok: '<date>'` = his approval given to Claude
  directly (sets BLAST_OK_); newyear-2027 approved Dec 30, sends Dec 31 9am by email.
- LOOK ANYTHING UP (Dec 30, his ask "like ChatGPT or Claude… recommendations from online sources, for Shawna and Real Estate Genius";
  "antique appraisers or dealers in Las Vegas" got "I'm not seeing any listings"): `webResearch(q)` = Gemini with Google Search grounding
  (free, GEMINI_API_KEY, GEMINI_SEARCH_MODEL) → Groq groq/compound (GROQ_RESEARCH_MODEL) → webAnswer; names, phone/website, reviews,
  sources; cached 6 h (WR2_). Fix same night (his 2nd try still said "could not confirm"): Gemini 2.5 thinking ate maxOutputTokens → thinkingBudget 0, 2048 tokens; the reply lists the closest matches whenever the search names businesses; ?action=version shows lastResearch (which engine answered + status codes). Boss research always uses it (3-5 picks, one per line); a chat/ask/claude route with a lookup ask (RECO_Q) becomes
  research. Client texts matching RECO_Q get it in LIVE INFO ("public listings and reviews, not vetted by Julián"). WEB_RESEARCH=off.
- REAL ESTATE GENIUS NEEDS (Jan 1, Julián): an agent who plugs Shawna into their own phone expects her to (1) read the real text
  thread with each person (past conversation, not just what she saw herself) and (2) know who is already saved in their phone
  (those are people they know: stay out unless asked). The iPhone shortcut passes only the sender's number and one message, so
  neither works yet; a real fix needs a registered texting service (Twilio) or an Android app with SMS access. His own
  Shawna-to-Julián updates have been spotty when the business iPhone doesn't run the shortcut (Jan 1: nothing picked up after
  9 PM Dec 31, morning update + brief went by email); a path to him that doesn't need that iPhone is the priority.
- CHAT ONCE (Jan 1: one tap on "What do I have today?" in juliancrider.com/shawna/ reached the script 4 times in 16 s, answers took
  25-46 s, the copies hit Groq's per-minute limit and the page sat on the dots): the page sends &rid= per message (95 s timeout, retries
  with the same rid); shawnaChat runs each rid once (CHATRUN_/CHATR_ cache 10 min; old pages: same words within 90 s), copies wait for
  that answer. Scale idea for Real Estate Genius: the chat as a home-screen web app with Web Push (iOS 16.4+), sent via a Cloudflare
  Worker, so agents need no extra app and no business iPhone.
- FALLBACK EMAIL WITH CARDS (Jan 1, his ask "fix morning updates and brief so it sends the cards"): phoneBossFallback's email now shows
  Phone Outbox images (day cards) inline in order and attaches voice memos/PDFs (Drive blobs, ≤18 MB), instead of bare links. The real
  fix for texts: Time of Day automations on the business iPhone at 7:05 and 8:05 AM (Run Shawna, no input = pickup). His rule: don't
  break what works; voice memos must arrive as audio files (WAV), not links, so Twilio/MMS links are not a substitute for them.
- PUSH NOTIFICATIONS (Jan 2, his yes: "until the texting happens they can message Shawna on the app… add push notification to Shawna's
  chat"; Real Estate Genius alerts plan = push first, a Twilio texting line later): shawna/index.html 🔔 (home-screen web app, iOS 16.4+)
  → shawna/sw.js + manifest.json → GET ?action=pushkey (Shawna's own VAPID P-256 key, made once in Script Properties WP_PRIV/WP_PUB,
  ES256 signed in plain JS with BigInt) → ?action=pushsub&key=SHORTCUT_KEY&sub= (PUSH_SUBS, max 6 devices). phoneQueue → webPushAll()
  for every text to him (empty push, ≤1 per 15 s); the worker asks ?action=peek (newest waiting text, not marked) and shows it; tapping
  opens the chat (chatInbox shows + marks them). ?action=version lastPush = last push status. PUSH=off stops it. Twilio A2P 10DLC
  registration for 725-550-5736 = the wake-up text later (steps given Jan 2).
  TEXT FIRST (Jan 2, his call): "everyone has an AI assistant in an app, no one can talk to theirs by text, that's what we're
  solving": Shawna ↔ the agent must be TEXT; push notifications are only an extra/backup, never the main channel. A notification
  can't trigger an iPhone automation, so the reliable wake-up for the business iPhone = a text from Shawna's Twilio number (next step).
- CALL INVITES (Dec 29, his ask): boss "schedule a call with <name> [about …]" with no day/time → action callinvite → an email approval
  (subject "Quick call?", asks for a 15-minute call, link juliancrider.com/?book, "or reply with a couple of times"); his YES sends it from
  julianc@bcolv.com. A day/time in the text stays a calendar event. rentEstimateBatch now runs first in the hourly update.
## Later, when Julián starts paying for tools (Nov 13)
ChatGPT photo enhancement (OPENAI_API_KEY; code ready Nov 15, steps: platform.openai.com billing + org verification + key in Settings tab), ManyChat Pro (Instagram DM → External Request → instagramWebhook/igReply; until then the free ManyChat flow sends people to
juliancrider.com/?signin), Mac mini for BlueBubbles (Shawna's texting Mac), Opus Clips, Metricool paid plan, Vercel.
He's not renaming the Buyers stages for now.

## Open to-dos (as of Oct 2026)
1. Templates loaded: Hot/Warm/Legacy 1–4 (141–152), JC Nurture 01–24, JC Farm Best 1–4. Julián builds the JC
   Automations in FUB (trigger: tag added; build sheet in his Drive); then set FUNNEL.live and the nightly funnel runs.
2. Texts only for `Text OK` (open house sign-in form has no text-consent line yet); SIG content only after compliance approval.
3. Smart list cleanup (7 lists: Call Today, New Not Contacted, Active on Site, Warm Check-in,
   Likely Sellers, Under Contract, Past Clients & Sphere) and pause unused starter plans.
4. Apps Script: make sure the latest Code.gs + manifest are pasted and redeployed; run
   setupFubInbox, setupWeeklyDigest, previewAgreement.
5. YouTube section is OPEN (Nov 19, his ask: "open even for Shorts and full videos"): Julián tab > Watch: Subscribe
   (?sub_confirmation=1) + `loadYouTube` (GET ?action=youtube → `youtubeVideos`: channel RSS, no key, cached 30 min; Shorts = /shorts/
   link) → Shorts row (9:16 tiles) + Videos (16:9 cards); tap plays in a sheet (youtube-nocookie) with Book a free call / Moving to
   Vegas / Subscribe. No videos yet → "New videos show up here…". YOUTUBE_CHANNEL setting overrides the id. Still to do when his
   first full video posts: tell the old "Notify me" sign-ups (Website Leads "Account / guide request" mentioning YouTube). Channel:
   UCDqgwRG3yjItvj8HG7D-xtg (Shorts cross-post there since Nov 18) = his real estate channel (confirmed Nov 19). His plan: Shorts
   first, then a full-length video for the Shorts with the most views; the weekly social report ranks the Shorts by views so he
   knows which ones to make full videos of.
5. Later: agent network list, SIG/Apollo (after compliance), social posting, Meta audiences.
