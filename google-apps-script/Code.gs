// ============================================================
// JC OPEN HOUSE LEADS — combined script
// Receives the open house sign-in form AND juliancrider.com leads,
// emails website leads, and serves mortgage rates to the site.
//
// Paste into the sheet's Extensions > Apps Script, run testLead once
// to approve permissions, then Deploy > Manage deployments > Edit >
// Version: New version > Deploy (keeps the same /exec URL).
// After setupAutoUpdate (see SELF-UPDATE below), it updates itself from GitHub
// every hour, so pasting is only needed this one last time.
// ============================================================

const SPREADSHEET_ID = '15iuFGQmmle8rrCMp1YLKhb2hUpGU23nA-dD71y-V6ws'; // JC Open House Leads
const NOTIFY_EMAIL = 'julianc@bcolv.com';

// ── TAB DEFINITIONS ───────────────────────────────────────
const TABS = [
  {
    name: 'Sign-Ins',
    color: '#1B3168',
    headers: ['Timestamp', 'Full Name', 'Phone', 'Email', 'Open House Address', 'Interest (1–10)',
              'Currently Renting or Owning?', 'Timeline to Buy', 'How They Heard', 'Agent Notes'],
    row: d => [d.name, d.phone, d.email, d.property, d.score, d.status, d.timeline, d.source, d.notes]
  },
  {
    name: 'Leads',
    color: '#C0392B',
    headers: ['Timestamp', 'Full Name', 'Phone', 'Email', 'Property Inquired About', 'Budget Range',
              'Timeline', 'Pre-Approved?', 'Bedrooms Needed', 'Neighborhoods Interested In', 'Notes'],
    row: d => [d.name, d.phone, d.email, d.property, d.budget, d.timeline, d.preapproved, d.bedrooms, d.neighborhoods, d.notes]
  },
  {
    name: 'Pipeline',
    color: '#2E7D32',
    headers: ['Timestamp', 'Full Name', 'Phone', 'Email', 'Source (Open House / IG / Referral)', 'Property Shown',
              'Interest Score', 'Follow-Up Date', 'Status', 'CRM Entered?', 'Notes'],
    row: d => [d.name, d.phone, d.email, d.source, d.property, d.score, d.followup, d.status, d.crm || 'No', d.notes]
  },
  {
    name: 'Website Leads',
    color: '#D13438',
    headers: ['Timestamp', 'Lead Type', 'Full Name', 'Phone', 'Email', 'Property', 'Timeline', 'Source', 'Notes'],
    row: d => [d.type, d.name, d.phone, d.email, d.property, d.timeline, d.source, d.notes]
  },
  {
    name: 'All Entries',
    color: '#6A1B9A',
    headers: ['Timestamp', 'Full Name', 'Phone', 'Email', 'Source Tab', 'Property', 'Score', 'Notes'],
    row: d => [d.name, d.phone, d.email, d.tab, d.property, d.score, d.notes]
  }
];
const tabDef = name => TABS.filter(t => t.name === name)[0];

function getSS() {
  return SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(SPREADSHEET_ID);
}

// Creates a tab with styled headers if it doesn't exist yet.
function ensureTab(ss, tab, idx) {
  let sheet = ss.getSheetByName(tab.name);
  if (sheet) return sheet;
  sheet = idx == null ? ss.insertSheet(tab.name) : ss.insertSheet(tab.name, idx);
  styleHeader(sheet, tab);
  return sheet;
}

function styleHeader(sheet, tab) {
  sheet.getRange(1, 1, 1, tab.headers.length).setValues([tab.headers])
    .setBackground(tab.color).setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(11).setHorizontalAlignment('center');
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, tab.headers.length);
  sheet.setTabColor(tab.color);
}

// ============================================================
// SETUP — run once from the editor (safe to re-run)
// ============================================================
function setupSheet() {
  const ss = getSS();
  const defaultSheet = ss.getSheetByName('Sheet1');
  TABS.forEach((tab, idx) => {
    const isNew = !ss.getSheetByName(tab.name);
    const sheet = ensureTab(ss, tab, idx);
    if (!isNew) styleHeader(sheet, tab);
    if (isNew) sheet.getRange(2, 1, 200, tab.headers.length).applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY);
  });
  if (defaultSheet && ss.getSheets().length > TABS.length) {
    try { ss.deleteSheet(defaultSheet); } catch (e) {}
  }
  SpreadsheetApp.getUi().alert('✅ Setup Complete!\n\nTabs: ' + TABS.map(t => t.name).join(', '));
}

// ============================================================
// WEB APP — receives POST requests from landing pages and the website
// Deploy as a Web App (Execute as: Me, Anyone can access)
// ============================================================
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (e.parameter && e.parameter.bb) return bbWebhook(e);  // BlueBubbles (texting Mac) events
    if (e.parameter && e.parameter.vapi) return vapiWebhook(e);  // Shawna phone calls (Vapi end-of-call reports)
    if (e.parameter && e.parameter.ig) return instagramWebhook(e);  // ManyChat (Instagram DM automation) leads
    const data = JSON.parse(e.postData.contents);
    if (data.action === 'signAgreement') return signAgreement(data);
    if (data.action === 'book') return json(bookSlot(data));
    if (data.action === 'enrich') return json(enrichSignIn(data));
    if (data.action === 'draft') return json(saveDraftSignIn(data));
    if (data.action === 'clientReact') return json(clientReact(data));
    const ss = getSS();
    const timestamp = new Date().toLocaleString('en-US', {timeZone: 'America/Los_Angeles'});

    // ── Route to correct tab based on form type ──────────
    const tabName = data.tab || 'Sign-Ins';
    const tab = tabDef(tabName);
    if (!tab) throw new Error('Tab not found: ' + tabName);
    const sheet = ensureTab(ss, tab);
    sheet.appendRow([timestamp].concat(tab.row(data).map(cell)));

    // ── Also log to All Entries tab ───────────────────────
    if (tabName !== 'All Entries') {
      const allSheet = ss.getSheetByName('All Entries');
      const notes = tabName === 'Website Leads' ? [data.type, data.notes].filter(Boolean).join(' | ') : data.notes;
      if (allSheet) allSheet.appendRow([timestamp].concat([data.name, data.phone, data.email, tabName, data.property, data.score, notes].map(cell)));
    }

    // ── Sales pitches typed into a form (Dec 13: "Adriana Systems", a web designer in Europe, pasted a 2,000-character pitch
    // into the open-house sign-in at 9:13 PM and got the welcome email + the open-house text series). Not a lead: the row
    // stays in the sheet, nothing goes to Follow Up Boss, no email/texts, one short line to Julián.
    if ((tabName === 'Website Leads' || tabName === 'Sign-Ins') && isSolicitation(data)) {
      try { bossTextSafe('🚫 Sales pitch on your site from ' + (data.name || 'someone') + ' (' + (data.email || data.phone || 'no contact') + '). Not a lead: kept out of Follow Up Boss, no texts or emails.'); } catch (err) {}
      return json({status: 'success', tab: tabName});
    }
    // ── Email every website lead (open house sign-ins only when made on the website) ──
    if (tabName === 'Website Leads' || /juliancrider\.com/.test(data.notes || '')) {
      try { notify(tabName, data, timestamp, ss); } catch (err) { console.error('Email failed', err); }
    }
    if (tabName === 'Website Leads') { try {
      const ty = String(data.type || '') + ' ' + String(data.notes || ''), from = (String(data.notes || '').match(/From: ([^|·]+)/) || [])[1] || '';
      logOutcome('', data.name, data.phone, data.email, /showing|tour/i.test(data.type || '') ? 'tour' : /consult|call|book|listing appointment/i.test(ty) ? 'call' : 'lead', from, data.type || '');
    } catch (err) {} }
    // ── Showing requests: send the buyer a confirmation right away ──
    if (tabName === 'Website Leads' && /showing/i.test(data.type || '') && validEmail(data.email)) {
      let signUrl = '';
      // Julián, Nov 12: send the one-home agreement + Duties Owed right away, even without an address. Without one, it's a
      // review copy (the home is filled in, and it can be signed, once they pick one with Julián).
      if (agreementSettings().live && !/Working with agent: Yes, with a signed/.test(data.notes || '')) {
        try { signUrl = createAgreement(data.property ? data : Object.assign({}, data, {property: AGREEMENT_TBD})); } catch (err) { console.error('Agreement not created', err); }
      }
      try { confirmShowing(data, signUrl); } catch (err) { console.error('Buyer confirmation failed', err); }
    }
    // ── Shawna texts Julián about every website lead right away (Nov 12) ──
    if (tabName === 'Website Leads' || /juliancrider\.com/.test(data.notes || '')) {
      try {
        const bits = [data.phone, data.email, data.property && 'Home: ' + data.property, data.timeline && 'When: ' + data.timeline,
          String(data.notes || '').split(' | ').filter(x => /Requested time|Preferred time|Pre-approved|Working with agent|Price range|Lives in/.test(x) && !/: *$/.test(x)).join(', ')].filter(Boolean);
        notifyJulian('🌐 ' + (data.type || tabName) + ': ' + (data.name || 'someone'), 'from juliancrider.com. ' + bits.join(' · '), '', data.name || '');
      } catch (err) { console.log('Lead alert: ' + err.message); }
    }
    // ── Every website lead and every open house sign-in goes to Follow Up Boss ──
    if (tabName === 'Website Leads' || tabName === 'Sign-Ins') {
      try { sendToFub(tabName, data); } catch (err) { console.error('Follow Up Boss failed', err); }
    }

    return json({status: 'success', tab: tabName});
  } catch (err) {
    return json({status: 'error', message: err.toString()});
  } finally {
    lock.releaseLock();
  }
}

// A vendor/agency pitch sent through a lead form (not a buyer or seller). Needs 3+ signals so real leads never trip it.
function isSolicitation(d) {
  const t = [d.name, d.email, d.notes, d.type].join(' ');
  let n = 0;
  [/unsubscribe|reply (with )?stop|won.t hear from me again/i, /\b(kind|best|warm) regards\b/i, /\b(I|we) (build|design|develop|offer|help agents|help real estate)/i,
   /\b(web ?design|websites?|SEO|backlinks?|automation|lead gen(eration)?|marketing (agency|services)|virtual assistant|our services|my services)\b/i,
   /\bagency\b|\bfreelanc|self-employed/i, /(I.m|I am) (writing|reaching out) to you/i, /book a (demo|call with me)|free (audit|trial|demo)/i,
   /(https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(com|io|eu|co|net|ai)\/\S+/i].forEach(r => { if (r.test(t)) n++; });
  if (String(d.notes || '').length > 600) n++;
  const ph = String(d.phone || '').replace(/[^\d+]/g, '');
  if (/^\+(?!1)\d/.test(ph)) n++;
  return n >= 4;
}
// Dates Shawna reads or says are Las Vegas time (Dec 13: a 9:13 PM sign-in on Dec 12 showed as "12/13", FUB's UTC date).
function ptDate(iso, fmt) { try { return Utilities.formatDate(new Date(iso), 'America/Los_Angeles', fmt || 'yyyy-MM-dd'); } catch (e) { return String(iso || '').slice(0, 10); } }

const CODE_VERSION = '2026-12-17-slow-roll';  // bump when a change must be confirmed live (GET ?action=version)
function doGet(e) {
  if (e && e.parameter && e.parameter.action === 'px') { try { emailOpened(String(e.parameter.k || '')); } catch (x) { console.log('Open pixel: ' + x.message); } return ContentService.createTextOutput(''); }  // Dec 14: email open pixel
  if (e && e.parameter && e.parameter.action === 'streetview') { let r = ''; try { r = streetViewBatch(); } catch (x) { r = 'error: ' + x.message; } return json({status: 'ok', result: String(r)}); }  // Dec 14: run the Street View grab now
  if (e && e.parameter && e.parameter.action === 'notesetup') { let r = ''; try { r = setupNotetaker(true); } catch (x) { r = 'error: ' + x.message; } return json({status: 'ok', result: String(r).replace(/\d{4}(?=\D*$)/, 'xxxx')}); }
  if (e && e.parameter && e.parameter.action === 'nvlaw') { try { refreshNevadaLaw(true); } catch (x) {} return json({status: 'ok', nevadaLaw: JSON.parse(PropertiesService.getScriptProperties().getProperty('NVLAW_INFO') || 'null')}); }
  if (e && e.parameter && e.parameter.action === 'nurturestats') return json(nurtureStats());
  if (e && e.parameter && e.parameter.action === 'moneystats') return json(moneyStats(Number(e.parameter.days) || 30));
  if (e && e.parameter && e.parameter.action === 'textstats') return json(textStats(Number(e.parameter.days) || 60));  // Dec 13: counts only, no names
  if (e && e.parameter && e.parameter.action === 'version') return json({status: 'ok', version: CODE_VERSION, notetaker: (function () { const p = PropertiesService.getScriptProperties(); return {assistant: !!p.getProperty('NOTES_ASSISTANT_ID'), number: !!p.getProperty('NOTES_NUMBER'), last: p.getProperty('NOTES_LAST') || ''}; })(), nevadaLaw: (function () { try { const x = JSON.parse(PropertiesService.getScriptProperties().getProperty('NVLAW_INFO') || 'null'); return x; } catch (e) { return null; } })(), lastAiError: (function () { try { const x = JSON.parse(PropertiesService.getScriptProperties().getProperty('LAST_AI_ERROR') || 'null'); return x ? {at: x.at, why: x.why} : null; } catch (e) { return null; } })()});
  if (e && e.parameter && e.parameter.action === 'rates') return rates();
  if (e && e.parameter && e.parameter.action === 'agreement') return getAgreement(String(e.parameter.id || ''));
  if (e && e.parameter && e.parameter.action === 'client') return json(clientPageData(String(e.parameter.id || '')));
  if (e && e.parameter && e.parameter.action === 'search') return json(searchReportData(String(e.parameter.id || '')));
  if (e && e.parameter && e.parameter.action === 'listing') return json(listingPageData(String(e.parameter.id || '')));
  if (e && e.parameter && e.parameter.action === 'photo') return json(listingPhotoData(String(e.parameter.id || ''), Number(e.parameter.i)));
  if (e && e.parameter && e.parameter.action === 'free') return json({status: 'ok', items: freeItems(30)});
  if (e && e.parameter && e.parameter.action === 'youtube') return json({status: 'ok', videos: youtubeVideos()});
  if (e && e.parameter && e.parameter.action === 'slots') return json({status: 'ok', slots: bookingSlots(meetingFor(e.parameter)).map(d => d.toISOString())});
  return json({status: 'ok', message: 'JC Leads API is running'});
}

/** Latest uploads (Shorts + full videos) from his real estate YouTube channel for the site's YouTube section (Nov 19).
 *  Reads the public RSS feed (no key), cached 30 min. Shorts are told apart by the /shorts/ link in the feed. */
const YOUTUBE_CHANNEL = 'UCDqgwRG3yjItvj8HG7D-xtg';
function youtubeVideos() {
  const cache = CacheService.getScriptCache(), hit = cache.get('YT_FEED');
  if (hit) return JSON.parse(hit);
  let vids = [];
  try {
    const res = UrlFetchApp.fetch('https://www.youtube.com/feeds/videos.xml?channel_id=' + (PropertiesService.getScriptProperties().getProperty('YOUTUBE_CHANNEL') || YOUTUBE_CHANNEL), {muteHttpExceptions: true});
    if (res.getResponseCode() === 200) {
      const root = XmlService.parse(res.getContentText()).getRootElement(), atom = root.getNamespace(), yt = XmlService.getNamespace('http://www.youtube.com/xml/schemas/2015');
      vids = root.getChildren('entry', atom).map(en => {
        const link = (en.getChild('link', atom) || {getAttribute: () => null}).getAttribute('href');
        return {id: en.getChildText('videoId', yt), title: en.getChildText('title', atom), published: en.getChildText('published', atom),
          short: /\/shorts\//.test(link ? link.getValue() : '')};
      }).filter(v => v.id);
    } else console.log('YouTube feed: ' + res.getResponseCode());
  } catch (e) { console.log('YouTube feed: ' + e.message); }
  cache.put('YT_FEED', JSON.stringify(vids), vids.length ? 1800 : 300);
  return vids;
}

// ============================================================
// BOOKING — "Book a consultation" on the site shows open times from your Google Calendar and books them.
// Anything timed on your main calendar (Tao shifts, showings, appointments) blocks that time. Change hours here.
// ============================================================
const BOOKING = {days: 10, minutes: 30, startHour: 9, endHour: 18, weekdays: [1, 2, 3, 4, 5, 6], noticeHours: 3, tz: 'America/Los_Angeles'};

// Meeting types (Julián's choices, Nov 2): phone and video Mon–Sat 9–6, 30 min (video can be 45); golf by private link only,
// Mon/Tue/Fri tee times 8am–3pm and Thu 11am–4pm, 9 holes ≈ 2.5 h or 18 holes ≈ 5 h. No coffee, lunch or drinks.
const MEETINGS = {
  consult: {label: 'Consultation', minutes: 30, hours: {1: [9, 18], 2: [9, 18], 3: [9, 18], 4: [9, 18], 5: [9, 18], 6: [9, 18]}},
  phone: {label: 'Phone call', minutes: 30, hours: {1: [9, 18], 2: [9, 18], 3: [9, 18], 4: [9, 18], 5: [9, 18], 6: [9, 18]}},
  video: {label: 'Video call', minutes: 30, max: 45, hours: {1: [9, 18], 2: [9, 18], 3: [9, 18], 4: [9, 18], 5: [9, 18], 6: [9, 18]}},
  // Listing appointment (Nov 13): 1-hour walkthrough at the seller's home, booked from juliancrider.com/?listing.
  listing: {label: 'Listing appointment', minutes: 60, hours: {1: [9, 18], 2: [9, 18], 3: [9, 18], 4: [9, 18], 5: [9, 18], 6: [9, 18]}},
  // Model home visit (Nov 19): new-construction buyers meet Julián at a community's models (he must be there on the first visit).
  model: {label: 'Model home visit', minutes: 60, hours: {1: [9, 17], 2: [9, 17], 3: [9, 17], 4: [9, 17], 5: [9, 17], 6: [9, 17]}},
  showing: {label: 'Showing', minutes: 30, hours: {1: [9, 18], 2: [9, 18], 3: [9, 18], 4: [9, 18], 5: [9, 18], 6: [9, 18]}},
  golf: {label: 'Golf', minutes: 300, startsOnly: true, step: 60, days: 21, hours: {1: [8, 15], 2: [8, 15], 4: [11, 16], 5: [8, 15]}},
};
function meetingFor(q) {
  const kind = MEETINGS[q.kind] ? q.kind : 'consult', m = Object.assign({kind: kind}, MEETINGS[kind]);
  if (kind === 'video' && Number(q.minutes) === 45) m.minutes = 45;
  if (kind === 'golf') m.minutes = String(q.holes) === '9' ? 150 : 300;
  return m;
}

function bookingSlots(m) {
  m = m || meetingFor({});
  const now = new Date(), days = m.days || BOOKING.days, until = new Date(now.getTime() + (days + 1) * 864e5);
  const busy = CalendarApp.getDefaultCalendar().getEvents(now, until).filter(ev => !ev.isAllDayEvent())
    .map(ev => [ev.getStartTime().getTime(), ev.getEndTime().getTime()]);
  try {  // the bcolv (business) calendar counts as busy too
    (bcolvCall({action: 'events', from: now.toISOString(), to: until.toISOString()}).events || [])
      .forEach(e => busy.push([e.start, e.end || e.start + 30 * 6e4]));
  } catch (e) {}
  const earliest = now.getTime() + BOOKING.noticeHours * 36e5, len = m.minutes * 6e4, step = (m.step || 30), slots = [];
  for (let d = 0; d < days; d++) {
    const day = new Date(now.getTime() + d * 864e5);
    const hrs = m.hours[Number(Utilities.formatDate(day, BOOKING.tz, 'u')) % 7];  // u: 1 = Monday … 7 = Sunday
    if (!hrs) continue;
    const ymd = Utilities.formatDate(day, BOOKING.tz, 'yyyy-MM-dd');
    // Golf windows are tee-time windows (the round can run past them); everything else must fit inside the hours.
    const lastStart = m.startsOnly ? hrs[1] * 60 : hrs[1] * 60 - m.minutes;
    for (let mm = hrs[0] * 60; mm <= lastStart; mm += step) {
      const start = Utilities.parseDate(`${ymd} ${Math.floor(mm / 60)}:${mm % 60}`, BOOKING.tz, 'yyyy-MM-dd H:m'), t = start.getTime();
      if (t >= earliest && !busy.some(b => b[0] < t + len && b[1] > t)) slots.push(start);
    }
  }
  return slots;
}

/** Creates the calendar event; video calls get a Google Meet link (Calendar API), with VIDEO_LINK as a fallback. */
function createBookingEvent(title, start, end, description, location, email, video) {
  if (video) {
    try {
      const res = UrlFetchApp.fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1&sendUpdates=' + (email ? 'all' : 'none'), {
        method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()},
        payload: JSON.stringify({summary: title, description: description, start: {dateTime: start.toISOString()}, end: {dateTime: end.toISOString()},
          attendees: email ? [{email: email}] : [], conferenceData: {createRequest: {requestId: Utilities.getUuid(), conferenceSolutionKey: {type: 'hangoutsMeet'}}}})});
      const ev = JSON.parse(res.getContentText());
      if (res.getResponseCode() < 300) return ev.hangoutLink || ((ev.conferenceData || {}).entryPoints || [{}])[0].uri || '';
      console.log('Meet link: ' + res.getContentText().slice(0, 200));
    } catch (e) { console.log('Meet link: ' + e.message); }
  }
  const link = video ? (PropertiesService.getScriptProperties().getProperty('VIDEO_LINK') || '') : '';
  CalendarApp.getDefaultCalendar().createEvent(title, start, end, {description: description + (link ? '\nVideo: ' + link : ''),
    location: location || link || '', guests: email, sendInvites: !!email});
  return link;
}

function bookSlot(d) {
  const m = meetingFor(d);
  const slot = bookingSlots(m).filter(s => s.toISOString() === d.slot)[0];
  if (!slot) return {status: 'taken', message: 'That time was just taken. Please pick another.'};
  if (!String(d.name || '').trim() || !String(d.phone || '').trim()) return {status: 'error', message: 'Name and phone are required.'};
  const end = new Date(slot.getTime() + m.minutes * 6e4), email = validEmail(d.email) ? String(d.email).trim() : '';
  const label = Utilities.formatDate(slot, BOOKING.tz, "EEE, MMM d 'at' h:mm a");
  const showing = m.kind === 'showing' && d.property, golf = m.kind === 'golf', video = m.kind === 'video', listing = m.kind === 'listing' && d.property;
  const model = m.kind === 'model' && d.property;
  const title = showing ? `Showing: ${d.name}` : listing ? `Listing appointment: ${d.name}` : model ? `Model home visit: ${d.name} (${d.property})` : golf ? `Golf: ${d.name} (${d.holes || 18} holes)` :
    `${m.label}: ${d.name}${d.type ? ' (' + d.type + ')' : ''}`;
  const desc = ['Booked on juliancrider.com', `Phone: ${d.phone}`, email && `Email: ${email}`,
    golf && `Holes: ${d.holes || 18}`, golf && `Tee time booked: ${d.teeBooked || 'not yet'}`, golf && d.course && `Course: ${d.course}`, d.notes].filter(Boolean).join('\n');
  // Client emails only from julianc@bcolv.com (his rule, Nov 8): the calendar event gets no guests, so Google doesn't email an
  // invite from his personal Gmail; the bcolv confirmation email below carries the .ics invite instead (Nov 19).
  const link = createBookingEvent(title, slot, end, desc, showing || listing || model ? String(d.property) : golf ? (d.course || '') : '', '', video);
  try {  // Follow Up Boss: find or add the person, then appointment + note + task
    const phone = String(d.phone).replace(/\D/g, '');
    let found = (email && fubFetch('people?limit=1&email=' + encodeURIComponent(email), null, 'get').people) ||
                (phone && fubFetch('people?limit=1&phone=' + phone, null, 'get').people) || [];
    if (!found.length) {
      const parts = String(d.name).trim().split(/\s+/);
      fubFetch('events', {source: 'juliancrider.com', system: 'juliancrider.com', type: 'General Inquiry', message: title + ' ' + label,
        person: {firstName: parts[0], lastName: parts.slice(1).join(' '), phones: [{value: phone}], emails: email ? [{value: email}] : [], tags: ['Website Lead', golf ? 'Golf' : 'Booked']}});
      found = (phone && fubFetch('people?limit=1&phone=' + phone, null, 'get').people) || [];
    }
    if (found.length) {
      const pid = found[0].id;
      try { logOutcome(pid, d.name, d.phone, email, showing || model ? 'tour' : listing ? 'listing appt' : golf ? 'golf' : 'call', String(d.v || ''), title); } catch (e) {}
      try { fubFetch('appointments', {title: title, description: desc, start: slot.toISOString(), end: end.toISOString(),
        location: showing || listing || model ? String(d.property) : link || (golf ? d.course || '' : ''), invitees: [{personId: pid}]}); } catch (e) { console.log('FUB appointment: ' + e.message); }
      if (listing) { try { fubFetch('people/' + pid + '?mergeTags=true', {tags: ['Likely Seller', 'Listing Appointment']}, 'put'); } catch (e) {} }
      // Text opt-in box on the booking form (Nov 19, unchecked by default): checked → Text OK + a consent note.
      if (d.textOk === 'Yes') { try { fubFetch('people/' + pid + '?mergeTags=true', {tags: ['Text OK']}, 'put');
        fubFetch('notes', {personId: pid, subject: 'Text consent', body: 'Checked "Text me helpful updates from Julián" when booking on juliancrider.com (' + new Date().toISOString() + ').'}); } catch (e) {} }
      // Deal cards start themselves (Nov 13): a listing appointment opens a Sellers card; a pre-approved (or cash) buyer who
      // books a consult or a showing opens a Buyers card in NURTURE. Never a second open card.
      try {
        const buyerType = /buy|relocat|new construction/i.test(String(d.type || '')) || m.kind === 'showing';
        const ready = /Pre-approved: (Yes|Paying cash)/i.test(String(d.notes || ''));
        const openIn = pl => (fubFetch('deals?personId=' + pid + '&limit=10', null, 'get').deals || []).some(x => Number(x.pipelineId) === pl && !/closed|lost/i.test(String(x.stageName || '')));
        if (listing && !openIn(2)) setDealStage(pid, 'seller_followup', {name: String(d.name).trim() + ' · ' + String(d.property).split(',')[0], why: 'Listing appointment booked on juliancrider.com ' + label});
        else if (!listing && !golf && buyerType && ready && !openIn(1)) setDealStage(pid, 'buyer_nurture', {why: 'Pre-approved buyer booked on juliancrider.com ' + label});
      } catch (e) { console.log('Auto deal card: ' + e.message); }
      fubFetch('notes', {personId: pid, subject: 'Booked: ' + m.label, body: `${label} (${m.minutes} min)${showing || listing || model ? ' at ' + d.property : ''}${link ? '\nVideo: ' + link : ''}\n${desc}`});
      if (!golf) createCallTask(pid, model ? `model home visit ${label} at ${d.property} (register as their agent)` : showing ? `showing ${label} at ${d.property}` : listing ? `listing appointment ${label} at ${d.property} (bring the CMA)` : `${m.label.toLowerCase()} ${label}`);
    }
  } catch (err) { console.error('Booking FUB: ' + err); }
  try {  // confirmation text (the 25-minute reminder comes from remindUpcoming)
    const first = String(d.name).trim().split(/\s+/)[0];
    const sent = bbSend(d.phone, showing ? `Hey ${first}, it's Julián 👋🏾 You're all set to see ${String(d.property).split(',')[0]} ${label}. I'll meet you there. If anything changes, just text me here.`
      : listing ? `Hey ${first}, it's Julián 👋🏾 You're all set: I'll see you at ${String(d.property).split(',')[0]} ${label}. Before then, here's how I sell homes: juliancrider.com/?sell`
      : model ? `Hey ${first}, it's Julián 👋🏾 You're all set to tour the models at ${d.property} ${label}. I'll text you exactly where to meet. One favor: don't stop by the builder before then, since I need to be with you on the first visit.`
      : golf ? `Hey ${first}, it's Julián ⛳ We're on for ${d.holes || 18} holes ${label}${d.course ? ' at ' + d.course : ''}. Looking forward to it!`
      : video ? `Hey ${first}, it's Julián 👋🏾 You're all set for our video call ${label}.${link ? " Here's the link: " + link : " I'll send the link shortly."}`
      : `Hey ${first}, it's Julián 👋🏾 You're all set for ${label}. I'll call you then. If anything changes, just text me here.`);
    try {  // tap-to-add calendar invite right under the confirmation
      Utilities.sleep(1500);
      const invTitle = showing ? 'Showing with Julián: ' + String(d.property).split(',')[0] : listing ? 'Listing appointment with Julián' : model ? 'Model homes with Julián: ' + d.property : golf ? 'Golf with Julián' : video ? 'Video call with Julián Crider' : 'Call with Julián Crider';
      bbPostAttachment(d.phone, sent && sent.service, icsInvite(invTitle, slot, end, showing || listing || model ? String(d.property) : golf ? (d.course || '') : (link || 'Julián will call you'),
        (link ? 'Join: ' + link + '\n' : '') + 'Questions or changes: text Julián at 702-498-2571.'));
    } catch (e) { console.log('Calendar invite not sent: ' + e.message); }
  } catch (err) { console.log('Booking confirmation text not sent: ' + err.message); }
  if (email) { try {  // confirmation email from bcolv with the calendar invite attached (Nov 19, Julián: "they receive an email and a text")
    const first = String(d.name).trim().split(/\s+/)[0], where = showing || listing || model ? String(d.property) : golf ? (d.course || '') : '';
    const what = showing ? 'your showing at ' + where : listing ? 'your listing appointment at ' + where : model ? 'our model home visit at ' + where : golf ? `golf (${d.holes || 18} holes)${where ? ' at ' + where : ''}`
      : video ? 'our video call' : 'our phone call';
    const how = showing ? "I'll meet you at the home." : model ? "I'll text you exactly where to meet. Please don't stop by the builder before then: on the first visit I need to be with you so I can represent you." : listing ? "I'll meet you at the home. It takes about an hour, and there's no obligation." : golf ? "I'll text you to confirm the tee time."
      : video ? (link ? 'Join here: ' + link : "I'll send the video link before we meet.") : `I'll call you at ${d.phone}.`;
    const invTitle = showing ? 'Showing with Julián: ' + where.split(',')[0] : listing ? 'Listing appointment with Julián' : model ? 'Model homes with Julián: ' + where : golf ? 'Golf with Julián' : video ? 'Video call with Julián Crider' : 'Call with Julián Crider';
    const ics = icsInvite(invTitle, slot, end, where || link || 'Julián will call you', (link ? 'Join: ' + link + '\n' : '') + 'Questions or changes: text Julián at 702-498-2571.');
    const subj = `You're booked: ${label}`;
    const r = sendFromBcolv(email, subj, `Hi ${first},\n\nYou're all set for ${what} on ${label} (Pacific time). ${how}\n\n` +
      `The calendar invite is attached, so you can add it in one tap. I'll text you a reminder before we meet.\n\nIf anything changes, just reply here or text me at 702-498-2571.`,
      [{name: 'Julian-Crider-appointment.ics', mimeType: 'text/calendar', base64: Utilities.base64Encode(ics.getBytes())}]);
    const pid0 = ((fubFetch('people?limit=1&email=' + encodeURIComponent(email), null, 'get').people) || [])[0];
    if (r && r.ok && pid0) fubFetch('notes', {personId: pid0.id, subject: 'Email sent: ' + subj, body: 'Booking confirmation from julianc@bcolv.com with calendar invite.'});
    if (!(r && r.ok)) console.log('Booking email not sent: ' + JSON.stringify(r));
  } catch (e) { console.log('Booking email not sent: ' + e.message); } }
  try { notifyJulian('📅 Booked on your site: ' + String(d.name || '').trim(), m.label + ', ' + label + (d.property ? ' at ' + d.property : '') + '. ' + (d.phone || '') + '. It\'s on your calendar.', '', String(d.name || '').trim()); } catch (e) {}
  return {status: 'success', label: label, link: link};
}

// ============================================================
// SELF-UPDATE — after the one-time setup, this script keeps itself current with GitHub, so you never paste again.
//   One time: turn on "Google Apps Script API" at script.google.com/home/usersettings, then run setupAutoUpdate.
//   It checks GitHub every hour, installs the new Code.gs, and points the website's deployment at it.
//   If an update needs new Google permissions, it emails you instead: open Apps Script and run updateFromGitHub once.
// ============================================================
const GITHUB_RAW = 'https://raw.githubusercontent.com/jspice205/JuilanCrider.com/main/google-apps-script/';

function setupAutoUpdate() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'autoUpdateFromGitHub').forEach(t => ScriptApp.deleteTrigger(t));
  try { console.log(updateFromGitHub()); } catch (err) {
    // The script's built-in Google project can't use the Apps Script API; it has to be linked to a project you own.
    throw new Error('Auto-update is not on, and nothing was changed. Link this script to your own Google Cloud project ' +
      'with the Apps Script API enabled (Project Settings > Google Cloud Platform (GCP) Project), then run setupAutoUpdate again. ' +
      'Details: ' + String(err).slice(0, 200));
  }
  ScriptApp.newTrigger('autoUpdateFromGitHub').timeBased().everyHours(1).create();  // only once updates actually work
}

/** One-time check (Nov 12) of Clark County's public property-record services, so Claude can build Shawna's "look up
 *  <address>" (Claude's workspace can't reach the county sites; this script can). Writes what it finds to the
 *  "Property Lookup Setup" tab: service names, parcel/address layers with their fields, one sample record, and the
 *  Assessor parcel page text for that parcel. Read-only; public records only. Runs once from the hourly update. */
function propertyDiscover() {
  const props = PropertiesService.getScriptProperties();
  props.setProperty('PROP_DISCOVERED', '3');
  const ss = getSS(), name = 'Property Lookup Setup';
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  sh.clear(); sh.appendRow(['What', 'URL', 'Found']);
  const rows = [], started = Date.now();
  const get = url => {
    try { const r = UrlFetchApp.fetch(url, {muteHttpExceptions: true, followRedirects: true}); return {code: r.getResponseCode(), text: r.getContentText()}; }
    catch (e) { return {code: 0, text: 'ERROR ' + e.message}; }
  };
  const log = (what, url, found) => rows.push([what, url, String(found).slice(0, 45000)]);
  const roots = ['https://maps.clarkcountynv.gov/arcgis/rest/services', 'https://gisgate.co.clark.nv.us/arcgis/rest/services'];
  const want = /parcel|address|assess|cadast|landbase|property|site/i;
  let sampleApn = '';
  roots.forEach(root => {
    if (Date.now() - started > 240e3) return;
    const top = get(root + '?f=json'); log('directory', root, top.code + ' ' + top.text.slice(0, 3000));
    let j; try { j = JSON.parse(top.text); } catch (e) { return; }
    const services = (j.services || []).slice();
    (j.folders || []).slice(0, 25).forEach(f => {
      if (Date.now() - started > 240e3) return;
      const fr = get(root + '/' + f + '?f=json');
      try { (JSON.parse(fr.text).services || []).forEach(x => services.push(x)); } catch (e) {}
    });
    log('all services', root, services.map(x => x.name + ' (' + x.type + ')').join('\n'));
    services.filter(x => want.test(x.name)).slice(0, 12).forEach(x => {
      if (Date.now() - started > 240e3) return;
      const surl = root + '/' + x.name + '/' + x.type;
      const sv = get(surl + '?f=json');
      let layers = []; try { layers = JSON.parse(sv.text).layers || []; } catch (e) {}
      log('service', surl, layers.map(l => l.id + ': ' + l.name).join('\n') || sv.text.slice(0, 1000));
      layers.filter(l => want.test(l.name)).slice(0, 4).forEach(l => {
        if (Date.now() - started > 240e3) return;
        const lurl = surl + '/' + l.id;
        const meta = get(lurl + '?f=json');
        let fields = ''; try { fields = (JSON.parse(meta.text).fields || []).map(f => f.name + ' (' + (f.alias || '') + ')').join(', '); } catch (e) {}
        const q = get(lurl + '/query?where=1%3D1&outFields=*&returnGeometry=false&resultRecordCount=1&f=json');
        log('layer fields', lurl, fields);
        log('layer sample', lurl + '/query', q.text.slice(0, 3000));
        if (!sampleApn) { const m = q.text.match(/"(?:APN|PARCEL|PARCELNUM|PARCEL_NUM|PARCELID|PARCEL_ID)[A-Z_]*"\s*:\s*"?(\d{3}-?\d{2}-?\d{3}-?\d{3})/i); if (m) sampleApn = m[1].replace(/-/g, ''); }
      });
    });
  });
  if (sampleApn) {
    const pd = 'https://maps.clarkcountynv.gov/assessor/AssessorParcelDetail/ParcelDetail.aspx?hdnParcel=' + sampleApn + '&hdnInstance=pcl';
    const r = get(pd);
    log('parcel page', pd, r.code + ' ' + r.text.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').slice(0, 6000));
  } else log('parcel page', '', 'no sample parcel number found');
  if (rows.length) sh.getRange(2, 1, rows.length, 3).setValues(rows);
  // Also as a plain text file in Drive, so Claude can read every line in full (sheet previews cut cells short).
  try {
    const old = DriveApp.getFilesByName('Property Lookup Setup.txt'); while (old.hasNext()) old.next().setTrashed(true);
    DriveApp.createFile('Property Lookup Setup.txt', rows.map(r => '### ' + r[0] + ' | ' + r[1] + '\n' + r[2]).join('\n\n'), MimeType.PLAIN_TEXT);
  } catch (e) { console.log('Property file: ' + e.message); }
}

function autoUpdateFromGitHub() {
  console.log(updateFromGitHub(true));
  try { ensureTextQueueTrigger(); } catch (e) { console.log('Text triggers: ' + e.message); }
  try { trackEmailOpens(); } catch (e) { console.log('Email opens: ' + e.message); }
  try { cleanupProperties(); } catch (e) { console.log('Property cleanup: ' + e.message); }
  try { processAllowNotes(); } catch (e) { console.log('Shawna allow: ' + e.message); }
  try { cleanupOldTasks(); } catch (e) { console.log('Old tasks: ' + e.message); }
  try { prepareHolidayTexts(); } catch (e) { console.log('Holiday texts: ' + e.message); }
  try { monthlyMarketMemo(); } catch (e) { console.log('Market memo: ' + e.message); }
  try { syncVapiAssistant(); } catch (e) { console.log('Vapi sync: ' + e.message); }
  try { if (PropertiesService.getScriptProperties().getProperty('PROP_DISCOVERED') !== '3') propertyDiscover(); } catch (e) { console.log('Property discover: ' + e.message); }
  try { if (PropertiesService.getScriptProperties().getProperty('BOUNCED_TRASHED') !== '1') trashBouncedOnce(); } catch (e) { console.log('Bounced trash: ' + e.message); }
  try { enrichTop200(); } catch (e) { console.log('Property enrich: ' + e.message); }
  try { refreshNevadaLaw(); } catch (e) { console.log('Nevada law: ' + e.message); }
  try { setupNotetaker(); } catch (e) { console.log('Notetaker: ' + e.message); }
  try { console.log(streetViewBatch()); } catch (e) { console.log('Street View: ' + e.message); }
  try {  // one-time: put the current signature footer on the plain-text drip emails
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty('EMAIL_FOOTER') !== EMAIL_FOOTER_VERSION) { applyEmailFooter(); props.setProperty('EMAIL_FOOTER', EMAIL_FOOTER_VERSION); }
    if (props.getProperty('ASSET_SWAP') !== EMAIL_IMG_BASE) { swapTemplateAssets(); props.setProperty('ASSET_SWAP', EMAIL_IMG_BASE); }
  } catch (e) { console.log('Email footer: ' + e.message); }
}

/** Street View fronts (Dec 14, Julián: "Shawna save Street View front photos of all 30 homes and the warehouses to Drive"):
 *  Drive text file "Street View list.txt" (one per line: "Label | address", or just an address) → folder "Street View Photos",
 *  one JPEG per line named by its label (640x427, camera aimed at the address; free metadata check first). Runs from the hourly
 *  hook; lines already saved are skipped, so editing the file and waiting an hour adds new ones. Private streets behind a
 *  guard gate often have no imagery: those lines are listed in "Street View Photos - missing.txt". The list lives in Drive,
 *  not this repo (investor addresses stay private). */

/** Signed paperwork (Dec 14, his yes): completed e-signature emails (Authentisign / Transaction Desk, DocuSign, dotloop,
 *  SkySlope, zipForm) in his Gmail → every PDF saved to Drive "Signed Paperwork/<subject>", a FUB note on the client found by
 *  email in the message, and one text to Julián. Every 15 min from remindUpcoming; SIGNED_SEEN keeps the last 300 message ids.
 *  Reads Gmail with the gmail.readonly permission: until he approves it once (updateFromGitHub > Run), it logs and waits.
 *  SIGNED_FILING=off stops it. */
function fileSignedPaperwork() {
  const props = PropertiesService.getScriptProperties(), cache = CacheService.getScriptCache();
  if (props.getProperty('SIGNED_FILING') === 'off' || cache.get('SIGNED_RUN')) return 'skip';
  cache.put('SIGNED_RUN', '1', 14 * 60);
  const G = 'https://gmail.googleapis.com/gmail/v1/users/me/', auth = {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()};
  const get = path => {
    const r = UrlFetchApp.fetch(G + path, {headers: auth, muteHttpExceptions: true});
    if (r.getResponseCode() !== 200) throw new Error('Gmail ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 140));
    return JSON.parse(r.getContentText());
  };
  const q = 'newer_than:3d has:attachment filename:pdf (from:authentisign OR from:lwolf OR from:transactiondesk OR from:docusign ' +
    'OR from:dotloop OR from:skyslope OR from:zipform OR subject:"fully executed" OR subject:"has been signed")';
  let list;
  try { list = get('messages?maxResults=20&q=' + encodeURIComponent(q)).messages || []; }
  catch (e) { if (/\b40[13]\b/.test(e.message)) return 'waiting for Gmail permission'; throw e; }
  const seen = JSON.parse(props.getProperty('SIGNED_SEEN') || '[]'), done = [];
  const me = /julian\.?crider@gmail\.com|julianc@bcolv\.com|authentisign|lwolf|docusign|dotloop|skyslope|zipform|noreply|no-reply/i;
  list.filter(m => seen.indexOf(m.id) < 0).slice(0, 5).forEach(m => {
    seen.push(m.id);
    const msg = get('messages/' + m.id), hd = {};
    (msg.payload.headers || []).forEach(h => { hd[h.name.toLowerCase()] = h.value; });
    const subject = String(hd.subject || 'Signed document').replace(/^(re|fw|fwd):\s*/i, '').slice(0, 90);
    const pdfs = [];
    const walk = part => { if (!part) return; if (/\.pdf$/i.test(part.filename || '') && part.body && part.body.attachmentId) pdfs.push(part); (part.parts || []).forEach(walk); };
    walk(msg.payload);
    if (!pdfs.length) return;
    const folder = driveFolder('Signed Paperwork'), sub = folder.createFolder(ptDate(new Date(Number(msg.internalDate))) + ' ' + subject.replace(/[\\/:*?"<>|]/g, ''));
    const links = pdfs.map(pt => {
      const d = get('messages/' + m.id + '/attachments/' + pt.body.attachmentId).data;
      return sub.createFile(Utilities.newBlob(Utilities.base64DecodeWebSafe(d), 'application/pdf', pt.filename)).getName();
    });
    // The client: any email address in the message headers or text that FUB knows (not his own or the e-sign service).
    const text = [hd.from, hd.to, hd.cc, msg.snippet].join(' '), emails = (text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []).filter(x => !me.test(x));
    let who = '';
    for (const em of emails.slice(0, 4)) {
      try {
        const p = (fubFetch('people?limit=1&email=' + encodeURIComponent(em), null, 'get').people || [])[0];
        if (p) { who = p.name; fubFetch('notes', {personId: p.id, subject: 'Signed paperwork', body: subject + '\n' + links.join('\n') + '\nDrive: ' + sub.getUrl()}); break; }
      } catch (e) {}
    }
    done.push('✍🏾 ' + subject + (who ? ' (' + who + ')' : '') + ': ' + links.length + ' PDF' + (links.length > 1 ? 's' : '') + ' saved');
  });
  props.setProperty('SIGNED_SEEN', JSON.stringify(seen.slice(-300)));
  if (done.length) try { bossTextSafe('📁 Signed paperwork filed in Drive (Signed Paperwork):\n\n' + done.join('\n\n')); } catch (e) {}
  return done.length + ' filed';
}
function streetViewBatch() {
  const key = PropertiesService.getScriptProperties().getProperty('GOOGLE_MAPS_KEY');
  const it = DriveApp.getFilesByName('Street View list.txt');
  if (!key || !it.hasNext()) return 'no key or no list';
  const lines = it.next().getBlob().getDataAsString().split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const folder = driveFolder('Street View Photos'), have = {}, fi = folder.getFiles();
  while (fi.hasNext()) have[fi.next().getName()] = 1;
  const missing = [];
  let saved = 0;
  lines.slice(0, 60).forEach(l => {
    const parts = l.split('|').map(x => x.trim()), label = (parts.length > 1 ? parts[0] : parts[0]).replace(/[\\/:*?"<>|]/g, '').slice(0, 80), addr = parts[parts.length - 1];
    if (have[label + '.jpg']) return;
    try {
      const m = JSON.parse(UrlFetchApp.fetch('https://maps.googleapis.com/maps/api/streetview/metadata?location=' + encodeURIComponent(addr) + '&key=' + key, {muteHttpExceptions: true}).getContentText());
      if (m.status !== 'OK') { missing.push(l + ' (' + m.status + ')'); return; }
      const r = UrlFetchApp.fetch('https://maps.googleapis.com/maps/api/streetview?size=640x427&fov=75&source=outdoor&location=' + encodeURIComponent(addr) + '&key=' + key, {muteHttpExceptions: true});
      if (r.getResponseCode() !== 200) { missing.push(l + ' (HTTP ' + r.getResponseCode() + ')'); return; }
      folder.createFile(r.getBlob().setName(label + '.jpg')); saved++;
    } catch (e) { missing.push(l + ' (' + e.message + ')'); }
  });
  const mi = folder.getFilesByName('Street View Photos - missing.txt');
  while (mi.hasNext()) mi.next().setTrashed(true);
  if (missing.length) folder.createFile('Street View Photos - missing.txt', missing.join('\n'));
  return 'Street View: saved ' + saved + ', missing ' + missing.length;
}

/** "company Desert Rose LLC" / "registered agent for …": Nevada SOS has no API, so Shawna sends ready links. */
function companyLookupText(text) {
  const name = String(text || '').replace(/^\s*(who('s| is) the\s+)?/i, '').replace(/^\s*(look up (the )?)?(company|business|entity|llc|corp(oration)?|registered agent)( look ?up| search| info)?\s*(for|on|of)?\s*[:\-]?\s*/i, '')
    .replace(/\b(who owns|look up( the)? (company|business|llc)|registered agent( for| of)?)\b/ig, '').replace(/[?.!]+$/, '').trim();
  if (!name) return 'Which company? Text "company" plus the name, like "company Desert Rose Holdings LLC".';
  return '🏢 ' + name + '\n\nNevada business records (registered agent, officers, status):\nhttps://opencorporates.com/companies/us_nv?q=' + encodeURIComponent(name) +
    '\n\nOfficial Nevada SilverFlume search (paste the name there):\nhttps://esos.nv.gov/EntitySearch/OnlineEntitySearch';
}

const DEV_TAB = {name: 'Development Leads', color: '#8e562e', headers: ['Name / project', 'Status', 'Next step', 'Follow up', 'Last update', 'Notes']};
/** Loads a spreadsheet Julián texted into the Development Leads tab (his columns kept, plus Status / Next step / Follow up /
 *  Last update / Notes). Rows are matched by their first column, so sending an updated file updates, never duplicates. */
function importDevLeads(att) {
  const props = PropertiesService.getScriptProperties();
  const res = UrlFetchApp.fetch(props.getProperty('BB_URL').replace(/\/+$/, '') + '/api/v1/attachment/' + encodeURIComponent(att.guid) + '/download?password=' + encodeURIComponent(props.getProperty('BB_PASSWORD')), {muteHttpExceptions: true});
  if (res.getResponseCode() >= 300) throw new Error('download ' + res.getResponseCode());
  const name = att.transferName || 'leads.xlsx';
  let rows;
  if (/\.csv$/i.test(name)) rows = Utilities.parseCsv(res.getContentText());
  else {
    const folder = DriveApp.getFoldersByName('Development Leads').hasNext() ? DriveApp.getFoldersByName('Development Leads').next() : DriveApp.createFolder('Development Leads');
    const file = folder.createFile(res.getBlob().setName(name));
    const conv = JSON.parse(UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + file.getId() + '/copy', {method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()}, payload: JSON.stringify({mimeType: 'application/vnd.google-apps.spreadsheet', name: name.replace(/\.\w+$/, '') + ' (copy)', parents: [folder.getId()]})}).getContentText());
    if (!conv.id) throw new Error('Google couldn\'t convert the file');
    rows = SpreadsheetApp.openById(conv.id).getSheets()[0].getDataRange().getDisplayValues();
  }
  rows = rows.filter(r => r.some(c => String(c).trim()));
  if (rows.length < 2) throw new Error('no rows under the header');
  const head = rows[0].map(h => String(h).trim()), sh = ensureTab(getSS(), DEV_TAB);
  let cur = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(String);
  // Use his first column as the key column header the first time.
  if (sh.getLastRow() <= 1 && cur[0] === DEV_TAB.headers[0] && head[0]) { cur[0] = head[0]; }
  head.forEach(h => { if (h && !cur.some(c => c.toLowerCase() === h.toLowerCase())) cur.push(h); });
  sh.getRange(1, 1, 1, cur.length).setValues([cur]);
  const idx = h => cur.findIndex(c => c.toLowerCase() === String(h).toLowerCase());
  const last = sh.getLastRow(), existing = last > 1 ? sh.getRange(2, 1, last - 1, cur.length).getValues() : [];
  const key = v => String(v || '').trim().toLowerCase();
  let added = 0, updated = 0;
  rows.slice(1).forEach(r => {
    const k = key(r[0]); if (!k) return;
    let row = existing.find(e => key(e[0]) === k), isNew = !row;
    if (isNew) { row = new Array(cur.length).fill(''); existing.push(row); }
    head.forEach((h, i) => { const j = idx(h); if (j >= 0 && String(r[i]).trim()) row[j] = r[i]; });
    if (!row[idx('Status')]) row[idx('Status')] = 'New';
    row[idx('Last update')] = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'M/d/yyyy');
    if (isNew) added++; else updated++;
  });
  existing.forEach(r => { while (r.length < cur.length) r.push(''); });
  if (existing.length) sh.getRange(2, 1, existing.length, cur.length).setValues(existing);
  return '📁 Development Leads: ' + added + ' new, ' + updated + ' updated (' + existing.length + ' total). Text "dev leads" to see them, or "dev: <name> <update>" to log progress, like "dev: Blue Diamond lot, met the owner, follow up Friday".';
}
/** "dev leads" lists them (follow-ups due first); "dev: <name> <update>" logs a note, a status ("status: under contract")
 *  and a follow-up date if he says one. Due follow-ups also show in the morning briefing. */
function devLeadsCommand(text) {
  const sh = getSS().getSheetByName(DEV_TAB.name);
  if (!sh || sh.getLastRow() < 2) return 'No development leads yet. Text me your spreadsheet (.xlsx or .csv) and I\'ll load it.';
  const cur = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String), idx = h => cur.findIndex(c => c.toLowerCase() === h.toLowerCase());
  const data = sh.getRange(2, 1, sh.getLastRow() - 1, cur.length).getValues(), tz = 'America/Los_Angeles';
  const fu = r => { const v = r[idx('Follow up')]; return v instanceof Date ? v : v ? new Date(v) : null; };
  if (!String(text || '').trim()) {
    const list = data.filter(r => String(r[0]).trim()).sort((a, b) => (fu(a) || 9e15) - (fu(b) || 9e15)).slice(0, 12);
    return '🏗 Development leads (' + data.filter(r => String(r[0]).trim()).length + ')\n\n' + list.map(r => { const f = fu(r);
      return '• ' + r[0] + ' · ' + (r[idx('Status')] || 'New') + (f && !isNaN(f) ? ' · follow up ' + Utilities.formatDate(f, tz, 'EEE M/d') : '') + (r[idx('Next step')] ? '\n  next: ' + r[idx('Next step')] : ''); }).join('\n\n');
  }
  const t = String(text).trim(), low = t.toLowerCase();
  const hitI = data.findIndex(r => { const n = String(r[0]).toLowerCase().trim(); return n && (low.indexOf(n) === 0 || n.split(/\s+/).filter(w => w.length > 3).some(w => low.indexOf(w) >= 0)); });
  if (hitI < 0) return 'I couldn\'t match that to a development lead. Start with its name as it appears in the list ("dev leads" shows them).';
  const r = data[hitI], stamp = Utilities.formatDate(new Date(), tz, 'M/d');
  const st = t.match(/status\s*[:\-]\s*([^.;\n]+)/i); if (st) r[idx('Status')] = st[1].trim();
  const nx = t.match(/next( step)?\s*[:\-]\s*([^.;\n]+)/i); if (nx) r[idx('Next step')] = nx[2].trim();
  const when = resolveWhen(t); if (when) r[idx('Follow up')] = Utilities.parseDate(when.replace('T', ' '), tz, 'yyyy-MM-dd HH:mm');
  r[idx('Notes')] = (stamp + ': ' + t + (r[idx('Notes')] ? '\n' + r[idx('Notes')] : '')).slice(0, 4000);
  r[idx('Last update')] = Utilities.formatDate(new Date(), tz, 'M/d/yyyy');
  sh.getRange(hitI + 2, 1, 1, cur.length).setValues([r]);
  return '🏗 Logged on ' + r[0] + (st ? '\nStatus: ' + r[idx('Status')] : '') + (when ? '\nFollow up: ' + Utilities.formatDate(r[idx('Follow up')], tz, 'EEE M/d') : '');
}
function devLeadsDueText() {
  try {
    const sh = getSS().getSheetByName(DEV_TAB.name); if (!sh || sh.getLastRow() < 2) return '';
    const cur = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String), i = cur.findIndex(c => /^follow up$/i.test(c)); if (i < 0) return '';
    const end = new Date(); end.setHours(23, 59, 59);
    const due = sh.getRange(2, 1, sh.getLastRow() - 1, cur.length).getValues().filter(r => r[i] && new Date(r[i]) <= end && String(r[0]).trim());
    return due.length ? '🏗 Development follow-ups\n\n' + due.map(r => '• ' + r[0]).join('\n\n') : '';
  } catch (e) { return ''; }
}

/** One time (Julián, Nov 17: "move them to Trash"): contacts whose email bounced go to stage Trash with tag "Bad Email".
 *  Kept out of Trash (tag only): anyone who opened an email, past clients, referrers / VIPs, Top 200, and anyone who
 *  isn't a plain Lead. Only his own contacts. */
// PROPERTY ENRICH (Nov 22, Julián: "cross reference or enrich their contact information by pulling tax records… property values…
// only for anyone in the top 200 or entering the top 200"). Every hour up to ENRICH_PER_HOUR (default 8) Top 200 contacts are
// checked against Clark County's public Assessor records: with an address on file → that parcel's record; without one → the
// Assessor's owner-name search, used ONLY when exactly one home matches "LAST FIRST" (common names, LLCs and several homes are
// skipped, never guessed). Saved: FUB note "Property record (Clark County)", the address (only if FUB had none), tags Homeowner /
// Owned 7+ Years, a row in the "Property Enrich" tab and ENR_<id> (compact facts for the morning update). Re-checked every 90 days.
// Never the owner's mailing address for anyone else; Clark County only. ENRICH=off stops it.
const ENRICH_TAB = {name: 'Property Enrich', color: '#8d6e63', headers: ['Checked', 'Person ID', 'Name', 'Result', 'Address', 'Parcel', 'Owned since', 'Bought for', 'County taxable value', 'Size', 'Beds / baths', 'Year built']};
function enrichTop200() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('ENRICH') === 'off') return;
  const per = Number(props.getProperty('ENRICH_PER_HOUR') || 8), started = Date.now();
  let people = []; try { people = blastPeople(['Top 200']); } catch (e) { return; }
  // Records made before the price buckets existed (Nov 23) get their Paid tag once, no new lookups.
  people.forEach(p => { try { const e = JSON.parse(props.getProperty('ENR_' + p.id) || 'null'); if (e && e.owns && e.paid && !e.b) { e.b = priceBucket(e.paid);
    if (e.b) { fubFetch('people/' + p.id + '?mergeTags=true', {tags: [e.b]}, 'put'); props.setProperty('ENR_' + p.id, JSON.stringify(e)); } } } catch (x) {} });
  let due = people.filter(p => !isTestPerson(p) && !(Date.now() - Number((JSON.parse(props.getProperty('ENR_' + p.id) || '{}')).at || 0) < 90 * 864e5));
  // Top 200 done → the rest of his database, 100 contacts a page (Nov 23, Julián: "I would love to go through the whole data base").
  if (!due.length && props.getProperty('ENRICH_ALL') !== 'off') {
    try { const me = Number(props.getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id, cur = props.getProperty('ENRICH_NEXT') || '';
      const r = fubFetch('people?limit=100&sort=id&fields=id,firstName,lastName,name,tags,assignedUserId,stage' + (cur ? '&next=' + cur : ''), null, 'get');
      due = (r.people || []).filter(p => Number(p.assignedUserId) === Number(me) && !isTestPerson(p) && !/^(Trash)$/i.test(String(p.stage || '')) &&
        !(p.tags || []).some(t => /^(Deceased|Agent|Partner)$/i.test(t)) && !props.getProperty('ENR_' + p.id));
      const nx = (r._metadata || {}).next || ''; if (!due.length || due.length <= per) props.setProperty('ENRICH_NEXT', nx);
    } catch (e) { console.log('Enrich all: ' + e.message); }
  }
  due.slice(0, per).forEach(p => { if (Date.now() - started < 240e3) { try { enrichPerson(p.id); } catch (e) { console.log('Enrich ' + p.id + ': ' + e.message); } } });
}
/** Clark County owner-name search ("LAST", "FIRST") → [{owner, owner2, apn}] (current owners only). */
function ownerSearch(last, first) {
  const u = 'https://maps.clarkcountynv.gov/assessor/AssessorParcelDetail/ownr.aspx';
  const r1 = UrlFetchApp.fetch(u, {muteHttpExceptions: true}), h = r1.getContentText();
  const f = n => (h.match(new RegExp('name="' + n + '"[^>]*value="([^"]*)"')) || [])[1] || '';
  const ck = [].concat(r1.getAllHeaders()['Set-Cookie'] || []).map(c => String(c).split(';')[0]).join('; ');
  const r2 = UrlFetchApp.fetch(u, {method: 'post', muteHttpExceptions: true, headers: ck ? {Cookie: ck} : {},
    payload: {__VIEWSTATE: f('__VIEWSTATE'), __VIEWSTATEGENERATOR: f('__VIEWSTATEGENERATOR'), __EVENTVALIDATION: f('__EVENTVALIDATION'),
      txtBxLastName: last, txtBxFirstName: first, r1: 'rdCurrent', btnSubmit: 'Submit'}});
  const t = r2.getContentText(), out = [], clean = x => String(x || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').trim();
  (t.match(/<tr>[\s\S]*?<\/tr>/g) || []).forEach(row => {
    const td = row.match(/<td[^>]*>([\s\S]*?)<\/td>/g) || [], apn = (row.match(/hdnParcel=(\d{11})/) || [])[1];
    if (apn && td.length >= 4) out.push({owner: clean(td[0]), owner2: clean(td[1]), apn: apn});
  });
  return out;
}
function enrichPerson(id) {
  const props = PropertiesService.getScriptProperties();
  const p = fubFetch('people/' + id + '?fields=id,firstName,lastName,name,tags,addresses', null, 'get');
  const first = String(p.firstName || '').trim(), last = String(p.lastName || '').trim(), name = [first, last].join(' ').trim() || p.name || '';
  const save = (result, rec) => {
    // Compact (Script Properties hold ~500 KB in all and the whole database may be checked): full details live in the tab + FUB note.
    const small = rec && rec.owns ? {addr: rec.addr, since: rec.since, paid: rec.paid, years: rec.years, owns: true, b: rec.b} : {};
    props.setProperty('ENR_' + id, JSON.stringify(Object.assign({at: Date.now(), r: /^matched/.test(result) ? 'm' : 'x'}, small)));
    try { ensureTab(getSS(), ENRICH_TAB).appendRow([new Date(), id, name, result].concat(rec ? [rec.addr || '', rec.apn || '', rec.since || '', rec.paid || '', rec.tax || '', rec.sqft || '', rec.bb || '', rec.yr || ''] : [])); } catch (e) {}
  };
  const a = (p.addresses || []).filter(x => String(x.street || '').trim())[0];
  const W = x => String(x || '').toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
  let apn = '', how = '';
  if (a) {
    const w = parcelForAddress(a.street + (a.city ? ', ' + a.city : ''));
    if (w && w.apn) { apn = w.apn; how = 'address on file'; } else return save('address on file not found in Clark County');
  } else {
    if (W(last).length < 2 || W(first).length < 2 || /^(caller|unknown|no name)/i.test(name)) return save('name too short to search');
    const key = W(last) + ' ' + W(first).split(' ')[0];
    const rows = ownerSearch(W(last), W(first).split(' ')[0]);
    const hits = {}; rows.forEach(r => { if ([r.owner, r.owner2].some(o => (' ' + W(o) + ' ').indexOf(' ' + key + ' ') >= 0) && !/\b(L L C|LLC|INC|CORP|CO|LP|LTD|BANK|ASSN)\b/.test(W(r.owner))) hits[r.apn] = 1; });
    const list = Object.keys(hits);
    if (!list.length) return save('no home in Clark County under ' + key);
    if (list.length > 1) {  // several: keep the one they live in (mailing address = the home), if exactly one
      const live = list.slice(0, 5).filter(x => { const raw = parcelRecord(x), own = (raw.split('Owner and Mailing Address')[1] || '').split('Location Address')[0] || '',
        loc = ((raw.split('Location Address')[1] || '').split('City/Unincorporated Town')[0] || '').trim(); return loc && W(own).indexOf(W(loc).split(' ').slice(0, 2).join(' ')) >= 0; });
      if (live.length !== 1) return save(list.length + ' homes under ' + key + ', not sure which (skipped)');
      apn = live[0];
    } else apn = list[0];
    how = 'owner-name match "' + key + '"';
  }
  const raw = parcelRecord(apn), f = parcelFacts(raw), r = f.record || {};
  const own = ((raw.split('Owner and Mailing Address')[1] || '').split('Location Address')[0] || '').trim();
  const loc = ((raw.split('Location Address')[1] || '').split('City/Unincorporated Town')[0] || '').trim();
  const ownsIt = W(own).indexOf(W(last)) >= 0;
  const zip = (own.match(/\b(\d{5})(?:-\d{4})?\s*$/) || [])[1] || '', mailCity = (own.match(/\b(NORTH LAS VEGAS|LAS VEGAS|HENDERSON|BOULDER CITY|MESQUITE|LAUGHLIN|[A-Z]+)\s+NV\s+\d{5}/) || [])[1] || '';
  const livesThere = loc && W(own).indexOf(W(loc).split(' ').slice(0, 2).join(' ')) >= 0;
  const city = livesThere && mailCity ? mailCity.trim() : (f.city || 'Las Vegas');
  const nice = x => String(x || '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  const addr = nice(loc) + ', ' + nice(city) + ', NV' + (livesThere && zip ? ' ' + zip : '');
  const sinceYear = Number((String(r.lastSaleDate || r.recorded || '').match(/(\d{4})/) || [])[1] || 0);
  const rec = {addr: addr, apn: r.apn || apn, since: r.lastSaleDate || r.recorded || '', paid: r.lastSale || '', tax: r.taxable || '', sqft: f.sqft || '',
    bb: [f.beds, f.baths].filter(Boolean).join(' / '), yr: f.year || '', owns: ownsIt, years: sinceYear ? new Date().getFullYear() - sinceYear : 0};
  if (!ownsIt) { save('address on file, but the county owner is someone else (renter?)', rec); return; }
  rec.b = priceBucket(rec.paid);
  const tags = ['Homeowner'].concat(rec.years >= 7 ? ['Owned 7+ Years'] : [], rec.b ? [rec.b] : []).filter(t => (p.tags || []).indexOf(t) < 0);
  try {
    const stale = (p.tags || []).filter(t => BUCKETS.indexOf(t) >= 0 && t !== rec.b);
    if (stale.length) fubFetch('people/' + id, {tags: (p.tags || []).filter(t => stale.indexOf(t) < 0).concat(tags)}, 'put');
    else if (tags.length) fubFetch('people/' + id + '?mergeTags=true', {tags: tags}, 'put');
  } catch (e) {}
  if (!a) { try { fubFetch('people/' + id, {addresses: [{type: 'home', street: nice(loc), city: nice(city), state: 'NV', code: livesThere ? zip : ''}]}, 'put'); } catch (e) {} }
  try { fubFetch('notes', {personId: id, subject: 'Property record (Clark County)', body: [addr, rec.since ? 'Owned since ' + rec.since : '', rec.paid ? 'Bought for ' + rec.paid : '',
    rec.tax ? 'County taxable value ' + rec.tax + ' (runs well below market value)' : '', [rec.sqft ? rec.sqft + ' sq ft' : '', rec.bb ? rec.bb + ' bd/ba' : '', rec.yr ? 'built ' + rec.yr : ''].filter(Boolean).join(' · '),
    'Parcel ' + rec.apn, '', 'Found by ' + how + ' in the public Assessor records' + (a ? '' : '; address added to Follow Up Boss') + '. For a market value, text Shawna: comps ' + nice(loc)].filter(x => x !== null && x !== undefined).join('\n')}); } catch (e) {}
  save('matched (' + how + ')', rec);
}
// Price buckets by what they paid (Nov 23, Julián: "I've always specialized in luxury $1M or more… I could have a top 200 with home owners
// all under $500k and I don't even know it"). Tags let him filter in Follow Up Boss. Purchase price, not today's value.
const BUCKETS = ['Paid $1M+', 'Paid $500K-1M', 'Paid under $500K'];
function priceBucket(paid) { const n = Number(String(paid || '').replace(/[^\d]/g, '')); return !n ? '' : n >= 1e6 ? BUCKETS[0] : n >= 5e5 ? BUCKETS[1] : BUCKETS[2]; }
/** Boss "top 200 prices": what his Top 200 homeowners paid, by bucket, with the $1M+ names. */
function homePriceMixText() {
  const all = PropertiesService.getScriptProperties().getProperties(), recs = [];
  Object.keys(all).filter(k => /^ENR_\d+$/.test(k)).forEach(k => { try { const e = JSON.parse(all[k]); e.id = k.slice(4); recs.push(e); } catch (x) {} });
  if (!recs.length) return 'I haven\'t checked anyone\'s property records yet. They start filling in within the hour.';
  const own = recs.filter(e => e.owns && e.paid), money = e => Number(String(e.paid).replace(/[^\d]/g, ''));
  const by = b => own.filter(e => priceBucket(e.paid) === b);
  const sorted = own.map(money).sort((a, b) => a - b), med = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
  const top = own.filter(e => money(e) >= 1e6).sort((a, b) => money(b) - money(a)).slice(0, 8);
  let names = {}; try { if (top.length) (fubFetch('people?id=' + top.map(e => e.id).join(',') + '&fields=id,firstName,lastName,name', null, 'get').people || []).forEach(p => names[p.id] = [p.firstName, p.lastName].join(' ').trim() || p.name); } catch (e) {}
  return '🏛 What your contacts paid for their homes (Clark County records)\n\nChecked: ' + recs.length + ' · homeowners with a sale price: ' + own.length +
    '\n\n💎 $1M+: ' + by(BUCKETS[0]).length + '\n🏡 $500K to $1M: ' + by(BUCKETS[1]).length + '\n🏠 Under $500K: ' + by(BUCKETS[2]).length +
    (med ? '\n\nMiddle price paid: ' + rcMoney(med) : '') +
    (top.length ? '\n\n$1M+ owners:\n' + top.map(e => '• ' + (names[e.id] || 'contact ' + e.id) + ': ' + e.paid + (e.since ? ' (' + e.since + ')' : '')).join('\n') : '') +
    '\n\nIt\'s what they paid, not today\'s value. In Follow Up Boss, filter by the tags Paid $1M+, Paid $500K-1M or Paid under $500K.';
}
/** One short line for the morning update from ENR_<id>, or ''. */
function enrichLine(id) {
  try { const pr0 = PropertiesService.getScriptProperties(), e = JSON.parse(pr0.getProperty('ENR_' + id) || 'null');
    if (!e || !e.owns) return '';
    return '\n🏛 owns ' + e.addr + (e.since ? ' since ' + String(e.since).replace(/^[A-Z][a-z]{2} \d{1,2} /, '') : '') + (e.paid ? ', bought ' + e.paid : '') + (e.years >= 7 && !pr0.getProperty('VAL_' + id) ? ' (7+ yrs: likely equity)' : '');
  } catch (e) { return ''; }
}
// Dec 6 (Julián: "giving me the price Lily purchased at is great… also give me what percentage of equity is in the home after
// comps"): RentCast's value estimate for homeowners in his "worth reaching out" picks, cached 30 days (VAL_<id>), at most
// VAL_PER_MONTH (25) lookups a month so the free RentCast plan holds. The loan balance isn't public, so this is the gain since
// purchase (today's estimate vs what they paid), labeled as an estimate. Julián checks comps in the MLS before talking numbers.
// Dec 12 (Julián: "add one line of how much the home would be worth… if seven years of equity, how much is it worth now… get to the
// point where we can automatically send someone how much equity they have based off what they purchased for and prices today"):
// `homeValue` = RentCast estimate (cached 30 days) + an equity ESTIMATE. The loan isn't public, so it assumes a 30-year loan with
// 20% down at that year's average 30-year rate (Freddie Mac yearly averages, rounded), never refinanced or paid ahead.
const RATE_BY_YEAR = {1985: 12.4, 1986: 10.2, 1987: 10.2, 1988: 10.3, 1989: 10.3, 1990: 10.1, 1991: 9.3, 1992: 8.4, 1993: 7.3, 1994: 8.4, 1995: 7.9,
  1996: 7.8, 1997: 7.6, 1998: 6.9, 1999: 7.4, 2000: 8.1, 2001: 7.0, 2002: 6.5, 2003: 5.8, 2004: 5.8, 2005: 5.9, 2006: 6.4, 2007: 6.3, 2008: 6.0,
  2009: 5.0, 2010: 4.7, 2011: 4.5, 2012: 3.7, 2013: 4.0, 2014: 4.2, 2015: 3.9, 2016: 3.7, 2017: 4.0, 2018: 4.5, 2019: 3.9, 2020: 3.1, 2021: 3.0,
  2022: 5.3, 2023: 6.8, 2024: 6.7, 2025: 6.6, 2026: 6.3};
function estLoanLeft(paid, year) {
  if (!paid || !year) return null;
  const n = 360, k = Math.max(0, Math.min(n, Math.round((Date.now() - new Date(year, 6, 1).getTime()) / (30.44 * 864e5))));
  if (k >= n) return 0;
  const r = (RATE_BY_YEAR[year] || (year < 1985 ? 12 : 6.5)) / 1200, L = paid * 0.8;
  return Math.max(0, Math.round(L * (Math.pow(1 + r, n) - Math.pow(1 + r, k)) / (Math.pow(1 + r, n) - 1)));
}
function homeValue(id) {
  try {
    const pr = PropertiesService.getScriptProperties(), e = JSON.parse(pr.getProperty('ENR_' + id) || 'null');
    if (!e || !e.owns || !e.addr || !pr.getProperty('RENTCAST_API_KEY')) return null;
    let v = JSON.parse(pr.getProperty('VAL_' + id) || 'null');
    if (!v || Date.now() - v.at > 30 * 864e5) {
      const mon = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyyMM'), used = JSON.parse(pr.getProperty('VAL_MONTH') || '{}');
      if (used.m !== mon) { used.m = mon; used.n = 0; }
      if (used.n >= Number(pr.getProperty('VAL_PER_MONTH') || 25)) return null;
      used.n++; pr.setProperty('VAL_MONTH', JSON.stringify(used));
      const addr = /\bNV\b|Nevada/i.test(e.addr) ? e.addr : e.addr + ', Las Vegas, NV';
      const r = rentcastGet('avm/value', {address: addr, compCount: 5});
      if (!r.data || !r.data.price) return null;   // don't burn the 30-day cache on a timeout
      v = {at: Date.now(), price: r.data.price, low: r.data.priceRangeLow || 0, high: r.data.priceRangeHigh || 0};
      pr.setProperty('VAL_' + id, JSON.stringify(v));
    }
    if (!v.price) return null;
    const paid = Number(String(e.paid || '').replace(/[^\d]/g, '')) || 0;
    const ym = String(e.since || '').match(/(19|20)\d\d/), year = ym ? Number(ym[0]) : 0;
    const loan = paid ? estLoanLeft(paid, year) : (year && new Date().getFullYear() - year >= 30 ? 0 : null);
    const equity = loan == null ? null : Math.max(0, v.price - loan);
    return {price: v.price, low: v.low, high: v.high, paid: paid, year: year, gain: paid ? v.price - paid : null, loan: loan, equity: equity,
      pct: equity == null ? null : Math.round(equity / v.price * 100)};
  } catch (err) { return null; }
}
/** One line for his update: "💰 Worth about $X today · est. equity ~$Y (Z%)". */
function valueLine(id) {
  const h = homeValue(id);
  if (!h) return '';
  return '\n💰 Worth about ' + rcMoney(h.price) + ' today' + (h.gain != null ? ' (' + (h.gain >= 0 ? 'up ' : 'down ') + rcMoney(Math.abs(h.gain)) + ' since they bought)' : '') +
    (h.equity != null ? ' · est. equity ~' + rcMoney(h.equity) + ' (' + h.pct + '%)' + (h.loan === 0 ? ', likely paid off' : '') : '') + '. Estimate: confirm with comps.';
}
function trashBouncedOnce() {
  const props = PropertiesService.getScriptProperties();
  const me = Number(props.getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id;
  const people = (fubFetch('people?tags=Bounced&limit=100&fields=id,name,tags,stage,assignedUserId', null, 'get').people || []).filter(p => Number(p.assignedUserId) === Number(me));
  let trashed = 0, kept = 0;
  people.forEach(p => {
    const t = p.tags || [], has = x => t.indexOf(x) >= 0;
    const keep = has('Opened Email') || has('Clicked Email') || has('past client') || has('Referrer') || has('Business & VIP') || has('Top 200') || p.stage !== 'Lead';
    try {
      fubFetch('people/' + p.id + '?mergeTags=true', keep ? {tags: ['Bad Email']} : {tags: ['Bad Email'], stage: 'Trash'}, 'put');
      if (keep) kept++; else trashed++;
    } catch (e) { console.log('Bounced ' + p.id + ': ' + e.message); }
  });
  props.setProperty('BOUNCED_TRASHED', '1');
  try { bossTextSafe('🗑 Done: moved ' + trashed + ' bounced-email contacts to Trash (tag "Bad Email"). Kept ' + kept + ' out of Trash because they opened an email before, are a past client or referrer, or are in your Top 200; they just got the "Bad Email" tag.'); } catch (e) {}
  return {trashed: trashed, kept: kept};
}

// EMAIL OPENS — hourly (from autoUpdateFromGitHub). Reads FUB's email events (opens, clicks, unsubscribes from your
// action-plan emails) and tags your contacts "Opened Email" / "Clicked Email", so a Smart List on those tags shows
// everyone who has engaged. The "Email Opens" sheet tab keeps one row per person + email + event with first/last
// date and count, so you can see engagement grow over time. Tags are only added, never removed.
const EMAIL_OPENS_TAB = {name: 'Email Opens', color: '#0078d4',
  headers: ['Last', 'First', 'Name', 'Event', 'Email (campaign)', 'Count', 'FUB link', 'Person id']};
function trackEmailOpens() {
  const props = PropertiesService.getScriptProperties();
  const seen = props.getProperty('EM_EVENTS_SEEN') || '';
  const me = fubFetch('me', null, 'get').id;
  const events = []; let next = '';
  for (let i = 0; i < 100; i++) {
    const r = fubFetch('emEvents?limit=100' + (next ? '&next=' + encodeURIComponent(next) : ''), null, 'get');
    events.push(...(r.emEvents || []));
    next = r._metadata && r._metadata.next; if (!next) break;
  }
  const ss = getSS(); const sheet = ss.getSheetByName(EMAIL_OPENS_TAB.name) || ensureTab(ss, EMAIL_OPENS_TAB);
  const old = {}; sheet.getDataRange().getValues().slice(1).forEach(r => { if (r[7]) old[r[7] + '|' + r[4] + '|' + r[3]] = r; });
  const people = {}, fmt = iso => Utilities.formatDate(new Date(iso), 'America/Los_Angeles', 'M/d/yyyy h:mm a');
  const person = id => people[id] || (people[id] = (() => { try { return fubFetch('people/' + id + '?fields=id,name,tags,assignedUserId', null, 'get'); } catch (e) { return null; } })());
  let latest = seen, tagged = 0; const rows = [];
  events.sort((a, b) => a.updated < b.updated ? 1 : -1);
  for (const e of events) {
    const key = e.personId + '|' + e.campaignName + '|' + e.type, prev = old[key];
    let name = prev && prev[2];
    if (e.updated > seen && e.type === 'bounce') {  // tag bounced addresses so the funnel stops emailing them
      const p = person(e.personId);
      if (p && (p.tags || []).indexOf('Bounced') < 0) { try { fubFetch('people/' + p.id, {tags: (p.tags || []).concat('Bounced')}, 'put'); p.tags = (p.tags || []).concat('Bounced'); } catch (err) {} }
    }
    if (e.updated > seen && /open|click/.test(e.type)) {
      const p = person(e.personId);
      if (p && (!p.assignedUserId || p.assignedUserId === me)) {
        name = p.name; const want = ['Opened Email'].concat(e.type === 'click' ? ['Clicked Email'] : []);
        const tags = p.tags || [], add = want.filter(t => tags.indexOf(t) < 0);
        if (add.length) { try { fubFetch('people/' + p.id, {tags: tags.concat(add)}, 'put'); p.tags = tags.concat(add); tagged++; Utilities.sleep(120); } catch (err) { console.log('Tag ' + p.id + ': ' + err.message); } }
      }
    }
    if (!name) { const p = person(e.personId); name = p ? p.name : ''; }
    if (e.updated > latest) latest = e.updated;
    rows.push([fmt(e.updated), fmt(e.created), name, e.type, e.campaignName, e.count, 'https://app.followupboss.com/2/people/view/' + e.personId, e.personId].map(cell));
  }
  sheet.clearContents(); styleHeader(sheet, EMAIL_OPENS_TAB);
  if (rows.length) sheet.getRange(2, 1, rows.length, EMAIL_OPENS_TAB.headers.length).setValues(rows);
  if (latest) props.setProperty('EM_EVENTS_SEEN', latest);
  console.log(`Email events: ${rows.length} rows, tagged ${tagged} people.`);
}

// Signature footer for the plain-text drip emails (Hot/Warm/Legacy 141-152, Nurture 153-176, Farm 177-180).
// Small and simple on purpose: it keeps the personal look but has the brokerage, address, license and opt-out the law
// requires. Change the text and bump EMAIL_FOOTER_VERSION; the hourly update re-applies it to every template.
// Nov 25: juliancrider.com lapsed until Julián renews it (Dec 4), so email photos and the contact card load from the GitHub repo.
// Renewed Dec 4: ASSET_BASE is juliancrider.com again (v4 re-applies the footer; swapTemplateAssets moves 181+ back).
const ASSET_BASE = 'https://juliancrider.com/';  // Dec 4: domain renewed, site back up
// Dec 9: his iPhone Mail showed a "?" box for the signature photo, so the photo always loads from GitHub (up even when the site isn't).
// Dec 12 (Julián: "on all my emails including my newsletter make sure the photo in my signature is working"): EVERY email photo
// (signature, newsletter, HTML templates 181+) loads from GitHub, which is always up and serves image/jpeg.
const EMAIL_IMG_BASE = 'https://raw.githubusercontent.com/jspice205/JuilanCrider.com/main/';
const FOOTER_IMG = EMAIL_IMG_BASE + 'emails/img/julian-sq.jpg';
const EMAIL_FOOTER_VERSION = 'v6';
const EMAIL_FOOTER = '<!--jc-footer--><table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:22px;border-top:1px solid #e5e5e5;padding-top:12px"><tr>' +
  '<td valign="top" style="padding:12px 12px 0 0"><img src="' + FOOTER_IMG + '" width="56" height="56" alt="Julián Crider" style="display:block;width:56px;height:56px;border-radius:50%;border:0"></td>' +
  '<td valign="top" style="padding-top:12px;font:13px/1.55 Helvetica,Arial,sans-serif;color:#111">' +
  '<b>Julián J. Crider</b><br>REALTOR® · Developer · Advisor<br>Boeckle &amp; Co.<br>' +
  '<a href="tel:+17024982571" style="color:#111">702-498-2571</a> · <a href="https://juliancrider.com" style="color:#111">juliancrider.com</a> · ' +
  '<a href="https://www.instagram.com/juliancriderestates/" style="color:#111">Instagram</a></td></tr></table>' +
  '<p style="margin:8px 0 0 0;font:11px/1.5 Helvetica,Arial,sans-serif;color:#888">4775 W Teco Ave #220, Las Vegas, NV 89118 · NV S.0177760<br>' +
  'Prefer fewer emails? Just reply "stop."</p>';

/** HTML templates (181 and up: welcome, re-intro, neighbor, newsletters) load their photos from ASSET_BASE. Runs once whenever
 *  ASSET_BASE changes (Nov 25: site domain lapsed → GitHub; back to juliancrider.com after the renewal). */
function swapTemplateAssets() {
  const hosts = ['https://juliancrider.com/', 'https://www.juliancrider.com/', 'https://raw.githubusercontent.com/jspice205/JuilanCrider.com/main/'];
  let n = 0;
  for (let id = 181; id <= 200; id++) {
    try {
      const t = fubFetch('templates/' + id, null, 'get'); if (!t || !t.body) continue;
      let b = String(t.body);
      hosts.forEach(h => { if (h !== EMAIL_IMG_BASE) ['emails/', 'img/', 'social/'].forEach(dir => { b = b.split('src="' + h + dir).join('src="' + EMAIL_IMG_BASE + dir); }); });
      if (b !== t.body) { fubFetch('templates/' + id, {name: t.name, subject: t.subject, body: b}, 'put'); n++; Utilities.sleep(250); }
    } catch (err) { /* no template with this id */ }
  }
  console.log('Template photos pointed at ' + EMAIL_IMG_BASE + ' in ' + n + ' templates.');
}

function applyEmailFooter() {
  let n = 0;
  for (let id = 141; id <= 180; id++) {
    try {
      const t = fubFetch('templates/' + id, null, 'get');
      let b = String(t.body || '');
      const mark = b.indexOf('<!--jc-footer-->');
      if (mark >= 0) b = b.slice(0, mark);
      else { const i = b.lastIndexOf('<p>Julián'); if (i >= 0) b = b.slice(0, i); }
      b = b.replace(/(<p>Julián<\/p>)?\s*$/, '') + '<p>Julián</p>' + EMAIL_FOOTER;
      fubFetch('templates/' + id, {name: t.name, subject: t.subject, body: b}, 'put');
      n++; Utilities.sleep(250);
    } catch (err) { console.log('Footer not applied to template ' + id + ': ' + err.message); }
  }
  console.log('Footer applied to ' + n + ' templates.');
}

function updateFromGitHub(auto) {
  const raw = f => UrlFetchApp.fetch(GITHUB_RAW + f + '?nocache=' + Date.now()).getContentText();
  const code = raw('Code.gs'), manifest = raw('appsscript.json');
  const id = ScriptApp.getScriptId(), base = 'https://script.googleapis.com/v1/projects/' + id;
  const api = (method, path, body) => JSON.parse(UrlFetchApp.fetch(base + path, {method: method, contentType: 'application/json',
    headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()}, payload: body ? JSON.stringify(body) : undefined}).getContentText() || '{}');
  const files = api('get', '/content').files || [];
  const cur = name => (files.filter(f => f.name === name)[0] || {}).source;
  if (cur('Code') === undefined) return 'No file named "Code" in this project, so nothing was changed.';
  // "Up to date" only once the website (web app deployment) is also running this exact code.
  const hash = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, code + manifest));
  const props = PropertiesService.getScriptProperties();
  if (cur('Code') === code && cur('appsscript') === manifest && props.getProperty('DEPLOYED_HASH') === hash) return 'Already up to date.';
  const scopes = s => JSON.stringify(((s && JSON.parse(s).oauthScopes) || []).slice().sort());
  if (auto && scopes(cur('appsscript')) !== scopes(manifest)) {
    if (props.getProperty('UPDATE_SCOPES_EMAILED') !== scopes(manifest)) {
      MailApp.sendEmail(NOTIFY_EMAIL, 'Your website script has an update that needs one click',
        'An update to your JC Open House Leads script needs new Google permissions. Open the sheet, then Extensions > Apps Script, ' +
        'pick updateFromGitHub in the menu at the top and click Run, then approve. Everything else updates on its own.');
      props.setProperty('UPDATE_SCOPES_EMAILED', scopes(manifest));
    }
    return 'Update waiting for new permissions; emailed you.';
  }
  // Replace Code and the manifest; keep any other files in the project as they are. Timed triggers run this saved code right away.
  if (cur('Code') !== code || cur('appsscript') !== manifest)
    api('put', '/content', {files: files.filter(f => f.name !== 'Code' && f.name !== 'appsscript').concat(
      [{name: 'appsscript', type: 'JSON', source: manifest}, {name: 'Code', type: 'SERVER_JS', source: code}])});
  // Version budget (Dec 15): Google allows 200 versions and has no way to delete them by code, so the website (web app)
  // gets a new version at most every VERSION_EVERY_H hours (default 6); the hourly runs in between only save the code.
  const everyH = Number(props.getProperty('VERSION_EVERY_H') || 6);
  const lastV = Number(props.getProperty('LAST_VERSION_AT') || 0);
  if (auto && Date.now() - lastV < everyH * 3600000)
    return 'Code saved; the website gets it within ' + Math.ceil((lastV + everyH * 3600000 - Date.now()) / 3600000) + ' h (version budget).';
  try {  // early warning before the 200 cap
    let n = 0, tok = '';
    do { const r = api('get', '/versions?pageSize=50' + (tok ? '&pageToken=' + encodeURIComponent(tok) : '')); n += (r.versions || []).length; tok = r.nextPageToken || ''; } while (tok);
    const today = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd');
    if (auto && n >= 185 && props.getProperty('UPDATE_VERSIONS_WARNED') !== today) {
      MailApp.sendEmail(NOTIFY_EMAIL, 'Your website script is almost out of saved versions (' + n + ' of 200)',
        'Clear them before updates stop: open the sheet, Extensions > Apps Script, click the clock icon on the left (Project History), ' +
        'click "Bulk delete versions", check all EXCEPT the newest 5, and delete. Shawna keeps running the whole time.');
      props.setProperty('UPDATE_VERSIONS_WARNED', today);
    }
  } catch (e) { console.log('Version count: ' + e.message); }
  let version;
  try { version = api('post', '/versions', {description: 'Update from GitHub'}).versionNumber; }
  catch (e) {  // Dec 14: updates stalled silently once the project hit Apps Script's 200-version cap
    if (auto && props.getProperty('UPDATE_VERSIONS_EMAILED') !== Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd')) {
      MailApp.sendEmail(NOTIFY_EMAIL, 'Your website script can\'t update (old versions are full)',
        'Your JC Open House Leads script could not save a new version: ' + String(e.message).slice(0, 300) + '\n\n' +
        'Fix (2 minutes): open the sheet, Extensions > Apps Script, click the clock icon on the left (Project History), ' +
        'click "Bulk delete versions", select all the old versions EXCEPT the newest few, and delete them. ' +
        'The update then goes live on its own within the hour.');
      props.setProperty('UPDATE_VERSIONS_EMAILED', Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd'));
    }
    throw e;
  }
  // Repoint the website's deployment(s). Skip the read-only "Head" (test) deployment, which has no version number.
  (api('get', '/deployments').deployments || [])
    .filter(dep => (dep.entryPoints || []).some(e => e.entryPointType === 'WEB_APP') && (dep.deploymentConfig || {}).versionNumber)
    .forEach(dep => api('put', '/deployments/' + dep.deploymentId,
      {deploymentConfig: {scriptId: id, versionNumber: version, manifestFileName: 'appsscript', description: 'Update from GitHub'}}));
  props.setProperty('DEPLOYED_HASH', hash);
  props.setProperty('LAST_VERSION_AT', String(Date.now()));
  return 'Updated to version ' + version + ' and pointed the website at it.';
}

// Store visitor input as plain text so values like "+1 702…" or "=…" are never run as formulas.
function cell(v) { const s = v == null ? '' : String(v); return /^[=+\-@]/.test(s) ? "'" + s : s; }

function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// ============================================================
// EMAIL NOTIFICATION
// ============================================================
function notify(tabName, d, stamp, ss) {
  const type = d.type || (tabName === 'Sign-Ins' ? 'Open house sign-in' : 'Website lead');
  const fields = [
    ['Lead type', type], ['Name', d.name], ['Phone', d.phone], ['Email', d.email],
    ['Property', d.property], ['Timeline', d.timeline], ['Interest (1–10)', d.score],
    ['Renting or owning', d.status], ['Source', d.source], ['Notes', d.notes], ['Received', stamp]
  ].filter(f => f[1]);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const tel = d.phone ? `<a href="tel:${esc(String(d.phone).replace(/[^0-9+]/g, ''))}">Call ${esc(d.phone)}</a>` : '';
  const html = `<h2 style="font-family:sans-serif;margin:0 0 12px">New lead: ${esc(type)}</h2>
    <table style="font-family:sans-serif;font-size:14px;border-collapse:collapse">
    ${fields.map(f => `<tr><td style="padding:6px 16px 6px 0;color:#666;vertical-align:top">${esc(f[0])}</td><td style="padding:6px 0">${esc(f[1])}</td></tr>`).join('')}
    </table><p style="font-family:sans-serif;font-size:14px">${tel}${tel ? ' · ' : ''}<a href="${ss.getUrl()}">Open the lead sheet</a></p>`;
  const msg = {
    to: NOTIFY_EMAIL,
    subject: `New lead: ${type}${d.name ? ' – ' + d.name : ''}`,
    htmlBody: html,
    body: fields.map(f => `${f[0]}: ${f[1]}`).join('\n'),
    name: 'juliancrider.com'
  };
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email || '')) msg.replyTo = d.email;
  MailApp.sendEmail(msg);
}

// ============================================================
// FOLLOW UP BOSS — sends each website lead and open house sign-in to FUB
// as a new lead event, so FUB assigns it and starts your action plans.
// Source and tags show where each lead came from:
//   Open house sign-ins → source "Open House", tag "Open House"
//   Website leads       → source "juliancrider.com", tags "Website Lead" + lead type
// The API key lives in Project Settings > Script Properties as FUB_API_KEY
// (never in this code). If it's missing, this step is skipped.
// ============================================================
function fubEventType(tabName, d) {
  const t = (d.type || '').toLowerCase();
  if (tabName === 'Sign-Ins') return 'Visited Open House';
  if (/sell|home value/.test(t)) return 'Seller Inquiry';
  if (/new construction|showing/.test(t)) return 'Property Inquiry';
  if (/account|guide/.test(t)) return 'Registration';
  return 'General Inquiry';
}

// Sign-ins through the website link (?signin funnel) count as website leads, even when they name an open house.
function fubSource(tabName, d) { return tabName === 'Sign-Ins' && !/Signed up: online|Form: funnel/.test((d && d.notes) || '') ? 'Open House' : 'juliancrider.com'; }

/** A "Call" task due today (Pacific) in Follow Up Boss, assigned to the account owner. */
function createCallTask(personId, reason, type) {
  type = type || 'Call';  // 'Email' for contacts whose phone isn't DNC-checked
  const today = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd');
  const me = Number(PropertiesService.getScriptProperties().getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id;
  return fubFetch('tasks', {personId: personId, assignedUserId: me, type: type, name: (type + ': ' + reason).slice(0, 250), dueDate: today});
}

function fubPerson(tabName, d) {
  const parts = String(d.name || '').trim().split(/\s+/);
  const tags = tabName === 'Sign-Ins' ? (/Signed up: online/.test(d.notes || '') ? ['Website Lead', 'Online Sign-In']
    : /Form: funnel/.test(d.notes || '') ? ['Website Lead', 'Open House'] : ['Open House']) : ['Website Lead', 'juliancrider.com'];
  if (tabName === 'Sign-Ins' && /juliancrider\.com/.test(d.notes || '')) tags.push('juliancrider.com');
  // "Do you live in this neighborhood? Yes" on the open-house form: neighbor welcome + seller-style follow-up.
  if (tabName === 'Sign-Ins' && /Neighbor: Yes/.test(d.notes || '')) tags.push('Open House Neighbor', 'Likely Seller');
  if (tabName === 'Sign-Ins' && /Text OK: Yes/.test(d.notes || '')) tags.push('Text OK');  // checked the text-consent box
  // Other agents previewing the home: tagged Partner (kept out of buyer emails, scoring and the funnel).
  const isAgent = tabName === 'Sign-Ins' && /Visitor: I.m a real estate agent/.test(d.notes || '');
  if (isAgent) tags.push('Agent', 'Partner');
  if (d.type) tags.push(d.type.replace(/^Consultation:\s*/, ''));
  const bm = String(d.notes || '').match(/Birthday month: ([A-Z][a-z]+)/); if (bm) tags.push('Bday ' + bm[1]);
  if (tabName !== 'Sign-Ins') tags.push('Text OK');  // website forms carry the "agree to be contacted by text" line
  // Relocation network: the lead came through a partner's own link (?relocate&ref=<org>).
  const plk = String(d.notes || '').match(/Partner link: ([^|]+)/); if (plk) tags.push('Via Partner', 'Partner: ' + plk[1].trim().slice(0, 40));
  scoreLead(tabName, d).forEach(t => { if (tags.indexOf(t) < 0 && !(isAgent && /^(Hot|Warm|Likely Seller)$/.test(t))) tags.push(t); });
  const person = {firstName: parts.shift() || '', lastName: parts.join(' '), tags: tags};
  if (validEmail(d.email)) person.emails = [{value: String(d.email).trim()}];
  if (d.phone) person.phones = [{value: d.phone}];
  return person;
}

// Scores a new lead from what the form collected and returns tier tags
// ("Intake Tier A/B/C" = how strong the sign-up looked, plus today's "Tier A/B/C" and "Hot"/"Warm" so a strong new
// lead starts its action plan right away; the nightly scoreFubDatabase keeps Tier and Hot/Warm current after that).
function scoreLead(tabName, d) {
  const notes = String(d.notes || ''), type = String(d.type || '').toLowerCase(), tl = String(d.timeline || '');
  if (/Working with agent: Yes, with a signed/.test(notes)) return ['Intake Tier C', 'Tier C', 'Has Agent'];
  // Dec 12: Relocation Partners page = HR / relocation managers / physician recruiters (business contacts, not buyers): no
  // drips, no texts (Partner), never the Top 200.
  if (/relocation partner/.test(type)) return ['Relocation Partner', 'Partner', 'Intake Tier C', 'Tier C'];
  // Dec 12: out-of-state agents referring a client moving to Las Vegas (partners page / ?refer). Licensee-to-licensee referral fee
  // through the brokerages only. The agent is a partner, not a buyer: no drips, no texts, never the Top 200.
  if (/agent referral/.test(type)) return ['Agent', 'Referral Partner', 'Partner', 'Agent Referral In', 'Intake Tier C', 'Tier C'];
  // Dec 12 quiz funnel (Julián's funnel buy box: buyers $1M+, listings $2M+, everything under is referred out). Quiz leads
  // start as "Prospect" (kept out of the Top 200 and drips) until they qualify; under the buy box → "Refer Out".
  if (/^quiz/.test(type)) {
    const q = ['Quiz Lead', 'Quiz: ' + String(d.type).replace(/^quiz:?\s*/i, '')];
    const big = /Budget: \$(1M–\$2M|2M–\$3M|3M\+)/.test(notes) || /Home value: \$(2M–\$3M|3M\+)/.test(notes);
    const small = /Budget: (Under \$500K|\$500K–\$1M)/.test(notes) || /Home value: (Under \$1M|\$1M–\$2M)/.test(notes);
    if (big) q.push('Funnel Qualified', /Home value/.test(notes) ? 'Likely Seller' : 'Luxury Buyer');
    else q.push('Prospect');
    if (small && !big) q.push('Refer Out');
    if (/Lives in: (California|Another state|Outside)/.test(notes)) q.push('Relocation');
    const t = big && /^(Ready now|Now|1–3 months)$/.test(tl) ? 'A' : big ? 'B' : 'C';
    q.unshift('Intake Tier ' + t, 'Tier ' + t); if (t !== 'C') q.push(t === 'A' ? 'Hot' : 'Warm');
    return q;
  }
  const tags = [];
  let pts = ({'ASAP / Already looking': 30, 'Already looking': 30, 'Ready now': 30, 'Now': 30, 'This month': 30, 'Within 3 months': 25, '1–3 months': 25, '3–6 months': 15, '6–12 months': 8}[tl] || 0);
  const interest = Number(d.score) || 0;
  pts += interest >= 8 ? 20 : interest >= 6 ? 10 : interest ? 3 : 0;
  if (/Pre-approved: Yes|Pre-approved: Paying cash|Paying cash/.test(notes)) pts += 10;
  if (/showing/.test(type)) { tags.push('Showing requested'); pts += 45; }
  else if (/sell|home value/.test(type)) { tags.push('Likely Seller'); pts += 20; }
  else if (/new construction|buying|relocat/.test(type)) pts += 10;
  if (/^Owning/.test(String(d.status || '')) && pts >= 15) tags.push('Likely Seller');
  // Julián's focus: out-of-state buyers at $1.3M+ moving within ~60 days (booking form: Price range, Lives in)
  const lux = /Price range: \$(1\.3M–\$3\.3M|3\.3M\+)/.test(notes);
  const away = /Lives in: (California|Another state|Outside)/.test(notes);
  if (lux) { tags.push('Luxury Buyer'); pts += 15; }
  if (away) tags.push('Relocation');
  if (lux && away && /^(Ready now|1–3 months)$/.test(tl)) { tags.push('Luxury Relocation 60 Days'); pts = Math.max(pts, 45); }
  const t = pts >= 45 ? 'A' : pts >= 25 ? 'B' : 'C';
  tags.unshift('Intake Tier ' + t, 'Tier ' + t);
  if (t !== 'C') tags.push(t === 'A' ? 'Hot' : 'Warm');
  return tags.filter((t, i) => tags.indexOf(t) === i);
}

// FUB rejects the whole lead over a mistyped email, so send only well-formed ones and keep the rest in the note.
function validEmail(e) { return /^[^@\s,;]+@[^@\s,;]+\.[a-z]{2,}$/i.test(String(e || '').trim()); }
function badEmailNote(e) { return e && !validEmail(e) ? 'Email as entered (invalid): ' + e : ''; }

function fubFetch(path, body, method) {
  const key = PropertiesService.getScriptProperties().getProperty('FUB_API_KEY');
  if (!key) throw new Error('FUB_API_KEY is not set in Script Properties');
  const opts = {method: method || 'post', muteHttpExceptions: true, headers: {Authorization: 'Basic ' + Utilities.base64Encode(key + ':')}};
  if (body) { opts.contentType = 'application/json'; opts.payload = JSON.stringify(body); }
  const res = UrlFetchApp.fetch('https://api.followupboss.com/v1/' + path, opts);
  const code = res.getResponseCode();
  if (code >= 300) throw new Error('FUB ' + code + ': ' + res.getContentText().slice(0, 300));
  return JSON.parse(res.getContentText() || '{}');
}

function sendToFub(tabName, d) {
  if (!PropertiesService.getScriptProperties().getProperty('FUB_API_KEY')) return;
  const person = fubPerson(tabName, d);
  const event = {
    source: fubSource(tabName, d),
    system: 'juliancrider.com',
    type: fubEventType(tabName, d),
    message: [d.type, d.timeline && 'Timeline: ' + d.timeline, d.notes, badEmailNote(d.email)].filter(Boolean).join('\n'),
    person: person
  };
  if (d.property) event.property = {street: d.property};
  const res = fubFetch('events', event);
  console.log('Sent to Follow Up Boss');
  const personId = () => {
    let id = res.personId || (res.person && res.person.id);
    if (!id) {
      const email = (person.emails || [])[0], phone = String(d.phone || '').replace(/\D/g, '');
      const found = (email && fubFetch('people?limit=1&email=' + encodeURIComponent(email.value), null, 'get').people) ||
                    (phone && fubFetch('people?limit=1&phone=' + phone, null, 'get').people) || [];
      id = found.length && found[0].id;
    }
    if (!id && d.name) {  // name only: the event created them, so pick the newest person with that exact name
      const same = (fubFetch('people?limit=5&sort=-created&fields=id,name&q=' + encodeURIComponent(d.name), null, 'get').people || [])
        .filter(x => (x.name || '').toLowerCase() === String(d.name).toLowerCase());
      id = same.length && same[0].id;
    }
    return id;
  };
  // Welcome email (FUB Action Plan "JC Welcome", template 183) right after an open-house sign-in or a website
  // account/guide sign-up. Plans started through the API begin Paused, so switch it to Running.
  if ((tabName === 'Sign-Ins' || /account|guide/i.test(d.type || '')) && (person.emails || []).length && person.tags.indexOf('Agent') < 0) {
    try {
      const id = personId();
      if (id) {
        const plan = person.tags.indexOf('Open House Neighbor') >= 0 ? NEIGHBOR_WELCOME_PLAN : WELCOME_PLAN;
        const ap = fubFetch('actionPlansPeople', {personId: id, actionPlanId: plan});
        if (ap.status !== 'Running') fubFetch('actionPlansPeople/' + ap.id, {status: 'Running'}, 'put');
      }
    } catch (err) { console.error('Welcome email: ' + err); }
  }
  // Open-house follow-up texts (2 hours and 72 hours later), only for guests who checked the text-consent box.
  if (tabName === 'Sign-Ins' && person.tags.indexOf('Text OK') >= 0 && person.tags.indexOf('Has Agent') < 0 && d.phone) {
    const kind = person.tags.indexOf('Agent') >= 0 ? 'agent' : person.tags.indexOf('Open House Neighbor') >= 0 ? 'neighbor'
      : /Signed up: online/.test(d.notes || '') ? 'online' : 'guest';
    try { const id = personId(); if (id) queueOpenHouseTexts(id, d, kind); }
    catch (err) { console.error('Open house texts: ' + err); }
  }
  // Nov 25 (Julián, at an open house with the old sign-in link jcsignin.vercel.app while the site was down: "even though
  // there's no okay to text just add an opt out stop to the text messages so I still can use the old link"): sign-ins from
  // a form without the text-consent box (anything not made on juliancrider.com) get the same open-house texts; the first
  // one (oh-2h-first) carries the "reply STOP" line and, once sent, tags them Text OK + a "Text consent" note.
  else if (tabName === 'Sign-Ins' && d.phone && !/juliancrider\.com/.test(d.notes || '') && !/Text OK: No|do not text/i.test(d.notes || '') &&
    person.tags.indexOf('Has Agent') < 0 && person.tags.indexOf('Agent') < 0 && !/Working with agent: Yes/i.test(d.notes || '')) {
    try { const id = personId(); if (id) queueOpenHouseTexts(id, d, person.tags.indexOf('Open House Neighbor') >= 0 ? 'neighbor' : 'guest', {firstText: true}); }
    catch (err) { console.error('Open house texts (old form): ' + err); }
  }
  // Website forms: a welcome text from Julián's number (the forms carry the text-consent line). Bookings and showing
  // requests skip it because they get a booking confirmation text instead.
  // Dec 13: the quiz's text box is optional and unchecked, so quiz leads are texted only with "Text OK: Yes" (their guide link).
  const quiz = /^quiz/i.test(String(d.type || ''));
  if (tabName !== 'Sign-Ins' && d.phone && person.tags.indexOf('Has Agent') < 0 && !/consultation|showing|book/i.test(String(d.type || '')) &&
    (!quiz || /Text OK: Yes/.test(d.notes || ''))) {
    try { const id = personId(); if (id) queueOpenHouseTexts(id, Object.assign({}, d, {guide: quizGuide(d)}), quiz ? 'quiz' : d.type === 'Free in Vegas' ? 'free' : 'website'); }
    catch (err) { console.error('Website welcome text: ' + err); }
  }
  // Dec 13: quiz leads asked for their guide, so it goes to their email from julianc@bcolv.com right away (no drip, no pitch).
  if (quiz && d.email && !isSolicitation(d)) {
    try {
      const first = String(d.name || '').split(' ')[0] || 'there', g = quizGuide(d);
      const r = sendFromBcolv(d.email, 'Your free guide: ' + String(d.type).replace(/^quiz:?\s*/i, ''),
        'Hi ' + first + ',\n\nThanks for taking the quiz. Here is your free guide (PDF), with the Nevada rules, a checklist and the sources:\n' + g +
        '\n\nKeep it, print it, share it. If a question comes up while you read it, just reply to this email.\n\nJulián');
      try { const id = personId(); if (id && r && r.ok !== false) fubFetch('notes', {personId: id, subject: 'Email sent: quiz guide', body: g}); } catch (e) {}
    } catch (err) { console.error('Quiz guide email: ' + err); }
  }
  // A task only when they reached out from the website (showing request, consultation). Open house sign-ins get
  // the automated plans instead; Julián engages once they reply.
  if (person.tags.indexOf('Hot') >= 0 && tabName !== 'Sign-Ins') {
    try {
      const id = personId();
      if (id) createCallTask(id, `New ${d.type || 'lead'}: call within 5 minutes`);
    } catch (err) { console.error('Call task: ' + err); }
  }
}
const NEIGHBOR_WELCOME_PLAN = 32;  // "JC Neighbor Welcome (open house)": template 186, home value + off-market P.S.
const WELCOME_PLAN = 29;  // FUB Action Plan "JC Welcome (sign-in)": one email, template 183 "Thanks for stopping by"

/**
 * One-time import of the leads already in this sheet (Sign-Ins and Website Leads) into Follow Up Boss.
 * Uses FUB's people import (not lead events), so it does NOT start your new-lead automations,
 * and FUB matches existing people by email/phone instead of duplicating them.
 * Each person gets a note with everything from their row. Rows named "Test…" are skipped.
 * Safe to re-run: it remembers where it stopped and continues (Apps Script stops runs after 6 minutes).
 */
function importSheetToFub() {
  const ss = getSS(), props = PropertiesService.getScriptProperties(), started = Date.now();
  let sent = 0, skipped = 0, failed = 0;
  for (const tabName of ['Sign-Ins', 'Website Leads']) {
    const sheet = ss.getSheetByName(tabName);
    if (!sheet) continue;
    const values = sheet.getDataRange().getDisplayValues();
    const head = values[0].map(h => String(h).trim());
    const doneKey = 'FUB_IMPORT_' + tabName;
    for (let r = Number(props.getProperty(doneKey) || 1); r < values.length; r++) {
      if (Date.now() - started > 5 * 60 * 1000) {
        console.log(`Stopped at ${tabName} row ${r + 1} to stay under Google's time limit. Run importSheetToFub again to continue.`);
        console.log(`So far: ${sent} imported, ${skipped} skipped, ${failed} failed.`);
        return;
      }
      const row = values[r], get = name => { const i = head.indexOf(name); return i < 0 ? '' : String(row[i]).trim(); };
      const extra = row.slice(head.length).concat(head.map((h, i) => h ? '' : row[i])).filter(Boolean).join(' | ');
      const d = tabName === 'Sign-Ins'
        ? {name: get('Full Name'), phone: get('Phone'), email: get('Email'), property: get('Open House Address'), score: get('Interest (1–10)'),
           status: get('Currently Renting or Owning?'), timeline: get('Timeline to Buy'), source: get('How They Heard'), notes: [get('Agent Notes'), extra].filter(Boolean).join(' | ')}
        : {type: get('Lead Type'), name: get('Full Name'), phone: get('Phone'), email: get('Email'), property: get('Property'),
           timeline: get('Timeline'), source: get('Source'), notes: get('Notes')};
      if ((!d.name && !d.phone && !d.email) || /^test\b/i.test(d.name)) { skipped++; props.setProperty(doneKey, String(r + 1)); continue; }
      const emailNote = badEmailNote(d.email);
      try {
        const person = fubPerson(tabName, d);
        person.source = fubSource(tabName);
        const created = fubFetch('people?deduplicate=true', person);
        const lines = tabName === 'Sign-Ins'
          ? [['Signed in', get('Timestamp')], ['Open house', d.property], ['Interest (1–10)', d.score], ['Renting or owning', d.status],
             ['Timeline', d.timeline], ['How they heard', d.source], ['Notes', d.notes]]
          : [['Submitted', get('Timestamp')], ['Lead type', d.type], ['Property', d.property], ['Timeline', d.timeline], ['Notes', d.notes]];
        const body = lines.filter(l => l[1]).map(l => l[0] + ': ' + l[1]).concat(emailNote ? [emailNote] : []).join('\n');
        if (created.id && body) fubFetch('notes', {personId: created.id, subject: 'Imported from ' + tabName + ' sheet', body: body});
        sent++;
      } catch (err) {
        failed++;
        console.error(`${tabName} row ${r + 1} (${d.name}): ${err}`);
      }
      props.setProperty(doneKey, String(r + 1));
      Utilities.sleep(200);
    }
  }
  console.log(`Done: ${sent} imported, ${skipped} skipped, ${failed} failed.`);
}

/**
 * Adds the tags from the "Lead Scoring" sheet (Tier A/B/C, Partner, Likely Seller, Referrer,
 * SIG – verify, Has Agent) to the matching people in Follow Up Boss. Finds each person by email,
 * then phone, and keeps every tag they already have. Remembers its place, so it's safe to re-run.
 */
const SCORING_SHEET_ID = '1ohzgr9LgEfQZCF6Dvb_mrlcvzHL7lgqDsxIG-rQfp54';
function tagScoredLeadsInFub() {
  const props = PropertiesService.getScriptProperties(), started = Date.now();
  const values = SpreadsheetApp.openById(SCORING_SHEET_ID).getSheets()[0].getDataRange().getDisplayValues();
  const head = values[0];
  let tagged = 0, notFound = 0, failed = 0;
  for (let r = Number(props.getProperty('FUB_TAGGED_ROW_V2') || 1); r < values.length; r++) {
    if (Date.now() - started > 5 * 60 * 1000) { console.log(`Paused at row ${r + 1}. Run tagScoredLeadsInFub again to continue.`); break; }
    const get = name => String(values[r][head.indexOf(name)] || '').trim();
    const tier = get('Tier'), flags = get('Flags');
    const want = [tier === 'Partner' ? 'Partner' : 'Intake Tier ' + tier];
    if (get('Seller')) want.push('Likely Seller');
    if (get('Referrer')) want.push('Referrer');
    if (/SIG/.test(flags)) want.push('SIG – verify');
    if (/signed agent/i.test(flags)) want.push('Has Agent');
    try {
      const email = get('Email'), phone = get('Phone').replace(/\D/g, '');
      let found = validEmail(email) ? fubFetch('people?limit=1&email=' + encodeURIComponent(email), null, 'get').people : [];
      if (!(found && found.length) && phone) found = fubFetch('people?limit=1&phone=' + phone, null, 'get').people;
      if (!(found && found.length)) { notFound++; console.warn(`Not in FUB: ${get('Name')}`); }
      else {
        const person = found[0];
        const tags = (person.tags || []).filter(t => !/^Intake Tier [ABC]$/.test(t) && !(t === 'Hot' && tier !== 'A') && !(t === 'Warm' && tier !== 'B'));
        want.forEach(t => { if (tags.indexOf(t) < 0) tags.push(t); });
        fubFetch('people/' + person.id, {tags: tags}, 'put');
        tagged++;
      }
    } catch (err) { failed++; console.error(`${get('Name')}: ${err}`); }
    props.setProperty('FUB_TAGGED_ROW_V2', String(r + 1));
    Utilities.sleep(150);
  }
  console.log(`Tagged ${tagged}, not found ${notFound}, failed ${failed}.`);
}

// ============================================================
// FUB INBOX — drop a CSV or Google Sheet into the Drive folder "FUB Inbox" and it's
// imported into Follow Up Boss automatically (checked every 10 minutes), then moved
// to "FUB Imported" and you get an email summary.
// Columns it understands (any order, any capitalization): First Name, Last Name, Email,
// Phone, Phone 2, Address, City, State, Zip, Source, Tags, Notes. Without a Source or
// Tags column, the file name is used for both.
// Uses FUB's people import (matches existing people, starts no automations).
// ============================================================
const FUB_INBOX = 'FUB Inbox', FUB_DONE = 'FUB Imported';

function driveFolder(name) {
  const it = DriveApp.getFoldersByName(name);
  return it.hasNext() ? it.next() : DriveApp.createFolder(name);
}

/** Run once: creates the two Drive folders and the 10-minute check. */
function setupFubInbox() {
  const inbox = driveFolder(FUB_INBOX); driveFolder(FUB_DONE);
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'processFubInbox').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('processFubInbox').timeBased().everyMinutes(10).create();
  console.log('Ready. Drop files into: ' + inbox.getUrl());
}

function inboxRows(file) {
  if (file.getMimeType() === MimeType.GOOGLE_SHEETS) return SpreadsheetApp.open(file).getSheets()[0].getDataRange().getDisplayValues();
  return Utilities.parseCsv(file.getBlob().getDataAsString('UTF-8').replace(/^﻿/, ''));
}

function processFubInbox() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;  // a previous run is still going
  try {
    const props = PropertiesService.getScriptProperties(), started = Date.now();
    const done = driveFolder(FUB_DONE), files = driveFolder(FUB_INBOX).getFiles();
    while (files.hasNext()) {
      const file = files.next(), id = file.getId(), label = file.getName().replace(/\.(csv|xlsx?)$/i, '').replace(/^FUB Import - /i, '');
      const rows = inboxRows(file).filter(r => r.some(c => String(c).trim()));
      if (rows.length < 2) { file.moveTo(done); continue; }
      const head = rows[0].map(h => String(h).trim().toLowerCase());
      const col = n => head.indexOf(n);
      const stats = JSON.parse(props.getProperty('INBOX_' + id) || '{"row":1,"ok":0,"failed":0}');
      for (; stats.row < rows.length; stats.row++) {
        if (Date.now() - started > 5 * 60 * 1000) { props.setProperty('INBOX_' + id, JSON.stringify(stats)); return; }
        const r = rows[stats.row], get = n => col(n) < 0 ? '' : String(r[col(n)] || '').trim();
        const person = {firstName: get('first name'), lastName: get('last name'), source: get('source') || label,
          tags: (get('tags') || label).split(',').map(t => t.trim()).filter(Boolean)};
        if (!person.firstName && !person.lastName && !get('email') && !get('phone')) continue;
        if (validEmail(get('email'))) person.emails = [{value: get('email')}];
        const phones = [get('phone'), get('phone 2')].filter(p => p.replace(/\D/g, '').length >= 10);
        if (phones.length) person.phones = phones.map(p => ({value: p}));
        if (get('address')) person.addresses = [{type: 'home', street: get('address'), city: get('city'), state: get('state'), code: get('zip')}];
        try {
          const created = fubFetch('people?deduplicate=true', person);
          if (created.id && get('notes')) fubFetch('notes', {personId: created.id, subject: 'Imported: ' + label, body: get('notes')});
          stats.ok++;
        } catch (err) { stats.failed++; console.error(`${file.getName()} row ${stats.row + 1}: ${err}`); }
        Utilities.sleep(100);
      }
      props.deleteProperty('INBOX_' + id);
      file.moveTo(done);
      MailApp.sendEmail(NOTIFY_EMAIL, `Follow Up Boss import done: ${label}`,
        `Imported ${stats.ok} people from "${file.getName()}"${stats.failed ? ` (${stats.failed} failed; see Apps Script executions for details)` : ''}.\nThe file was moved to your "${FUB_DONE}" folder.`);
    }
  } finally { lock.releaseLock(); }
}

// ============================================================
// FUB SCORECARD — reads everyone in Follow Up Boss, ranks them, writes the
// "FUB Scorecard" tab and (weekly) emails you who to call.
//   scoreFubDatabase()   run anytime to refresh the scorecard tab
//   setupWeeklyDigest()  run once: emails the summary every Monday ~7am
//   weeklyFubDigest()    what the Monday trigger runs (also safe to run by hand)
// Tiers: Hot · Warm · Nurture · Cold · Past client / sphere · Partner · Do not contact
// ============================================================
function fubAllPeople() {
  const people = [];
  for (let offset = 0; offset < 10000; offset += 100) {
    const res = fubFetch(`people?limit=100&offset=${offset}&sort=created&fields=allFields`, null, 'get');
    const page = res.people || [];
    people.push(...page);
    if (page.length < 100) break;
    Utilities.sleep(150);
  }
  return people;
}

function daysAgo(iso) { const t = iso ? new Date(iso).getTime() : NaN; return isNaN(t) ? null : Math.floor((Date.now() - t) / 864e5); }

const LIVE_SINCE = new Date('2026-10-29T12:00:00Z');  // leads created before this were imported in bulk

/** True when this person's latest "email reply" was an automatic one (out of office, "thanks for contacting us"):
 *  it came in under 45 s after one of Julián's emails. Those never count as a reply in scoring (Nov 12, Victor Cohen).
 *  Checked once per reply time (cached in AUTOREPLY_<id>). */
function isAutoReplyEmail(p) {
  if (!p.lastReceivedEmail || daysAgo(p.lastReceivedEmail) > 90) return false;
  const props = PropertiesService.getScriptProperties(), k = 'AUTOREPLY_' + p.id, hit = props.getProperty(k);
  if (hit && hit.split('|')[0] === String(p.lastReceivedEmail)) return hit.split('|')[1] === '1';
  let auto = false;
  try {
    const ems = fubFetch('emails?personId=' + p.id + '&limit=6&sort=-created', null, 'get').emails || [];
    const got = ems.filter(e => e.status === 'Received')[0];
    if (got) { const t = new Date(got.created).getTime(); auto = ems.some(e => e.status === 'Sent' && t - new Date(e.created).getTime() >= 0 && t - new Date(e.created).getTime() < 45e3); }
  } catch (e) { return false; }
  props.setProperty(k, String(p.lastReceivedEmail) + '|' + (auto ? '1' : '0'));
  return auto;
}

// Activity = what the lead did, not what we did: replies, calls in, Instagram/Facebook messages, a new inquiry,
// site/IDX visits, email opens/clicks, RealScout views. Only lead-side fields are read, so importing, tagging or
// texting someone never raises their score. Recent activity counts most and fades out after 90 days.
function activityScore(p) {
  const why = []; let pts = 0;
  const fresh = (iso, d7, d30, d90) => { const d = daysAgo(iso); return d === null ? 0 : d <= 7 ? d7 : d <= 30 ? d30 : d <= 90 ? d90 : 0; };
  const replies = [['text', p.lastReceivedText], ['email', isAutoReplyEmail(p) ? '' : p.lastReceivedEmail], ['phone', p.lastIncomingCall], ['DM', p.lastReceivedInboxAppMessage]]
    .filter(r => r[1]).sort((a, b) => new Date(b[1]) - new Date(a[1]));
  if (replies.length) { const n = fresh(replies[0][1], 40, 25, 10); if (n) { pts += n; why.push(`replied by ${replies[0][0]} ${daysAgo(replies[0][1])}d ago`); } }
  // A new inquiry after they were added (showing request, form, IDX inquiry). An import sets this to the import time, so that's skipped.
  if (p.lastLeadActivity && new Date(p.lastLeadActivity) - new Date(p.created) > 36e5) {
    const n = fresh(p.lastLeadActivity, 25, 15, 5); if (n) { pts += n; why.push(`new inquiry ${daysAgo(p.lastLeadActivity)}d ago`); }
  }
  const site = fresh(p.lastIdxVisit, 15, 8, 3); if (site) { pts += site; why.push(`on your site ${daysAgo(p.lastIdxVisit)}d ago`); }
  if (Number(p.propertiesSaved) > 0) { pts += 5; why.push(`saved ${p.propertiesSaved} homes`); }
  const em = fresh(p.lastEmEventActivity, 10, 5, 0); if (em) { pts += em; why.push('opened or clicked an email'); }
  const rsViews = Number(p.customRealScoutPropertyViewsCount) || 0;
  if (rsViews >= 3) { pts += 5; why.push(`viewed ${rsViews} homes in RealScout`); }
  if (Number(p.customRealScoutHomeValueAlertViewsCount) > 0) { pts += 10; why.push('checking their home value'); }
  // Going quiet: 3+ touches from us and never an answer in any channel.
  const n = k => Number(p[k]) || 0;
  const out = n('textsSent') + n('emailsSent') + n('callsOutgoing');
  const heard = n('textsReceived') + n('emailsReceived') + n('callsIncoming') + n('inboxAppMessagesReceived');
  if (out >= 3 && !heard && !pts) { pts -= 10; why.push(`quiet: no reply after ${out} touches`); }
  return {pts, why};
}

function scorePerson(p) {
  const tags = (p.tags || []).map(String), has = t => tags.some(x => x.toLowerCase() === t.toLowerCase());
  const stage = String(p.stage || ''), source = String(p.source || '');
  const sinceCreated = daysAgo(p.created);
  const contacted = p.contacted === true || p.contacted === 1 || Number(p.contacted) > 0;
  // Last activity isn't used: Follow Up Boss updates it whenever anything edits a contact (tags, notes, this script),
  // so it can't tell a lead who's browsing from one we just tagged. "New lead" only counts for leads that arrived
  // live (after LIVE_SINCE); everything created earlier was a bulk import of older sign-ins and lists.
  const bulk = /farm|legacy|import|purchased|list/i.test(source) || has('Farm') || has('Legacy – Seed') || has('Legacy – High');
  const live = !bulk && new Date(p.created) >= LIVE_SINCE;
  const why = []; let score = 0;
  if (/trash|unresponsive|do not/i.test(stage) || has('Has Agent')) return {tier: 'Do not contact', score: 0, why: stage || 'Working with another agent', next: 'Leave out of campaigns'};
  if (/past client|sphere/i.test(stage) || has('Past Client')) return {tier: 'Past client / sphere', score: 0, why: stage || 'Past client', next: 'Referral and anniversary touches'};
  if (has('Partner') || /agent|lender|vendor/i.test(stage)) return {tier: 'Partner', score: 0, why: 'Agent / industry / vendor', next: 'Agent Network, not client campaigns'};
  if (/active client|pending|under contract/i.test(stage)) return {tier: 'Active client', score: 100, why: stage, next: 'Keep the deal moving'};
  if (/hot/i.test(stage)) { score += 40; why.push('stage: ' + stage); }
  if (has('Showing requested')) { score += 40; why.push('requested a showing'); }
  if (has('Agreement signed')) { score += 30; why.push('signed a buyer agreement'); }
  // Intake Tier = how strong their sign-up was. (Plain "Tier A/B/C" is this score's own output, so it isn't an input.)
  if (has('Intake Tier A')) { score += 45; why.push('strong sign-up (intake A)'); } else if (has('Intake Tier B')) { score += 25; why.push('good sign-up (intake B)'); }
  if (has('Legacy – High')) { score += 20; why.push('high-value legacy seed'); } else if (has('Legacy – Seed')) { score += 10; why.push('legacy seed'); }
  if (has('Farm Rank A')) { score += 10; why.push('farm rank A (possible seller)'); }
  if (has('Likely Seller')) { score += 10; why.push('likely seller'); }
  if (live && sinceCreated <= 14) { score += 15; why.push(`new lead (${sinceCreated}d)`); }
  if (/juliancrider|website|zillow|realtor|open house/i.test(source)) { score += 5; }
  if (Number(p.price) >= 1000000) { score += 5; why.push('$' + Math.round(Number(p.price) / 1e5) / 10 + 'M price range'); }
  const act = activityScore(p);
  score = Math.max(0, score + act.pts); why.push(...act.why);
  let tier = score >= 50 ? 'Hot' : score >= 25 ? 'Warm' : score >= 10 ? 'Nurture' : 'Cold';
  // Nov 20 (Julián: "keep emails but move them to C"): someone who texted STOP stays on email but never above Tier C.
  if (has('Text Opt-Out') && (tier === 'Hot' || tier === 'Warm')) { tier = 'Nurture'; why.push('replied STOP to texts'); }  // (and they're unsubscribed)
  // Plans do the reaching out; Julián steps in when the lead does something.
  let next = {Hot: act.pts >= 25 ? 'They reached out: answer today' : 'Hot plan running: answer when they reply',
    Warm: 'Warm plan running: answer when they reply', Nurture: 'Monthly email', Cold: 'Newsletter only'}[tier];
  if (has('Not DNC checked')) { next = 'Mail or email only until the phone is DNC-checked'; why.push('DNC not checked'); }
  else if (live && !contacted && sinceCreated <= 30) { next = 'NOT CONTACTED YET: call today'; why.push('never contacted'); }
  else if (act.pts >= 25 && tier !== 'Hot') next = 'Engaged recently: answer personally this week';
  // Engaged = they did something themselves (replied, called, DM'd, new inquiry, site visits). Only engaged people get tasks.
  return {tier, score, why: why.join('; ') || 'no recent signals', next, engaged: act.pts >= 25};
}

const SCORECARD_TAB = {name: 'FUB Scorecard', color: '#d13438',
  headers: ['Tier', 'Score', 'Name', 'Phone', 'Email', 'Stage', 'Source', 'Why', 'Next step', 'Last activity', 'Created', 'Tags', 'FUB link']};
const TIER_ORDER = ['Active client', 'Hot', 'Warm', 'Nurture', 'Cold', 'Past client / sphere', 'Partner', 'Do not contact'];

/** Continues a scoring run that hit Apps Script's time limit (scheduled automatically). */
function scoreFubContinue() { scoreFubDatabase(); }

function scoreFubDatabase() {
  const started = Date.now();
  try { ensureTextQueueTrigger(); } catch (e) { console.log('Text queue trigger: ' + e.message); }
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'scoreFubContinue').forEach(t => ScriptApp.deleteTrigger(t));
  // Shared brokerage account: score and tag only contacts assigned to Julián (the owner of the API key).
  const me = fubFetch('me', null, 'get').id;
  const people = fubAllPeople().filter(p => !p.assignedUserId || p.assignedUserId === me);
  const rows = people.map(p => ({p, s: scorePerson(p)}))
    .sort((a, b) => TIER_ORDER.indexOf(a.s.tier) - TIER_ORDER.indexOf(b.s.tier) || b.s.score - a.s.score);
  const ss = getSS(); let sheet = ss.getSheetByName(SCORECARD_TAB.name);
  if (sheet) sheet.clearContents(); else sheet = ensureTab(ss, SCORECARD_TAB);
  styleHeader(sheet, SCORECARD_TAB);
  const d = iso => iso ? Utilities.formatDate(new Date(iso), 'America/Los_Angeles', 'M/d/yyyy') : '';
  const values = rows.map(({p, s}) => [s.tier, s.score, p.name || [p.firstName, p.lastName].join(' '), ((p.phones || [])[0] || {}).value || '',
    ((p.emails || [])[0] || {}).value || '', p.stage || '', p.source || '', s.why, s.next, d(p.lastActivity), d(p.created), (p.tags || []).join(', '),
    'https://app.followupboss.com/2/people/view/' + p.id].map(cell));
  if (values.length) sheet.getRange(2, 1, values.length, SCORECARD_TAB.headers.length).setValues(values);
  const counts = {}; rows.forEach(r => counts[r.s.tier] = (counts[r.s.tier] || 0) + 1);
  // Keep tags current in FUB. Everyone scored gets exactly one of Tier A (Hot) / Tier B (Warm) / Tier C (Nurture or
  // Cold); "Do not contact" loses its Tier tag. Hot/Warm tags start your action-plan automations, so they're only
  // added, never removed (Hot replaces Warm; the Hot plan hands off to Warm itself), and never for Farm,
  // Legacy or not-DNC-checked contacts. Set the Script Property SCORECARD_TAGS to "no" to turn this off.
  const TIERS = {Hot: 'Tier A', Warm: 'Tier B', Nurture: 'Tier C', Cold: 'Tier C', 'Do not contact': ''};
  let tagged = 0, tasks = 0, unfinished = false;
  // The sifter (Nov 13, Julián: "a top 100 or 200 that keep flowing through the database"): the 200 best-scored Hot/Warm/
  // Nurture contacts carry the tag "Top 200" (a Smart List shows them); every night some move up, some fall back.
  const topIds = {}, moves = {up: [], down: []}, RANK = {'Tier A': 3, 'Tier B': 2, 'Tier C': 1};
  // Nov 17 check: test contacts, unsubscribed / bad-email / not-interested people and ~110 never-contacted farm (Not DNC
  // checked) contacts were filling the list. Only real, reachable people now; the list may hold fewer than 200.
  const topOk = r => { const t = r.p.tags || [], has = x => t.indexOf(x) >= 0;
    if (isTestPerson(r.p) || /^(unknown|no name)$/i.test(String(r.p.name || '').trim())) return false;
    if (['Unsubscribed', 'Do Not Email', 'Not Interested', 'Bad Email', 'Text Opt-Out'].some(has) && !has('Text OK')) return false;
    // Nov 22 (Julián: "if they have a realtor… or they're not looking right now… definitely take them out of the top 100 or 200").
    if (['Has Agent', 'Not Now', 'Not Interested', 'Bought Elsewhere', 'Moved Away', 'Supporter', 'Prospect', 'Relocation Partner'].some(has)) return false;  // Dec 12: unqualified funnel leads + B2B partners stay out  // Dec 6: Supporter = cheers him on, doesn't need services
    if (has('Bounced') && !has('Opened Email')) return false;
    if ((has('Farm') || has('Not DNC checked')) && r.s.tier === 'Nurture' && !has('Opened Email') && !has('Clicked Email')) return false;
    return true; };
  // Dec 6 (Julián: "I don't really want to go after homes under $650,000; my sweet spot for 2027 is $1.3M to $3.8M… if I have
  // clients below those numbers, start a second top 100 list for them, so a lead on that end might go to another agent"):
  // each contact's price = FUB price field, else what they paid (county record, ENR_) grown 4% a year for the years owned.
  // Known under $650K → never Top 200; the best 100 of them carry "Referral 100". $1.3M+ (or Luxury Buyer / Paid $1M+) rank
  // first in the Top 200 (score +25 for ordering only). Unknown price stays eligible.
  const allProps = PropertiesService.getScriptProperties().getProperties();
  const priceOf = p => { const f = Number(p.price) || 0; if (f) return f;
    try { const e = JSON.parse(allProps['ENR_' + p.id] || 'null'); const paid = e && e.owns ? Number(String(e.paid || '').replace(/[^\d]/g, '')) : 0;
      return paid ? paid * Math.pow(1.04, Math.min(Number(e.years) || 0, 30)) : 0; } catch (x) { return 0; } };
  const lux = r => priceOf(r.p) >= 1.3e6 || (r.p.tags || []).some(t => /^(Luxury Buyer|Luxury Relocation 60 Days|Paid \$1M\+)$/i.test(t));
  const below = r => { const v = priceOf(r.p); return v > 0 && v < 650000 && !lux(r); };
  const pool = rows.filter(r => /^(Hot|Warm|Nurture)$/.test(r.s.tier) && topOk(r));
  const tIdx = r => ['Hot', 'Warm', 'Nurture'].indexOf(r.s.tier);
  pool.filter(r => !below(r)).sort((a, b) => tIdx(a) - tIdx(b) || (b.s.score + (lux(b) ? 25 : 0)) - (a.s.score + (lux(a) ? 25 : 0)))
    .slice(0, 200).forEach(r => topIds[r.p.id] = 1);
  const refIds = {}; pool.filter(below).slice(0, 100).forEach(r => refIds[r.p.id] = 1);
  if (PropertiesService.getScriptProperties().getProperty('SCORECARD_TAGS') !== 'no') {
    for (const {p, s} of rows) {
      if (!(s.tier in TIERS)) continue;  // past clients, partners and active clients keep their own tags
      const old = (p.tags || []).slice(), hasT = t => old.indexOf(t) >= 0;
      let next = old.filter(t => !/^Tier [ABC]$/.test(t));
      if (TIERS[s.tier]) next.push(TIERS[s.tier]);
      next = next.filter(t => t !== 'Top 200' && t !== 'Referral 100'); if (topIds[p.id]) next.push('Top 200'); if (refIds[p.id]) next.push('Referral 100');
      if (next.indexOf('Hot') >= 0) next = next.filter(t => t !== 'Warm');  // Nov 17: Lisa carried both Hot and Warm
      const was = ['Tier A', 'Tier B', 'Tier C'].filter(hasT)[0], now = TIERS[s.tier], nm = p.name || [p.firstName, p.lastName].join(' ');
      if (was && now && RANK[now] > RANK[was]) moves.up.push(nm + ' (' + now.replace('Tier ', '') + ')'); else if (was && now && RANK[now] < RANK[was]) moves.down.push(nm);
      // Farm, legacy and not-DNC-checked contacts get a Tier but never an automatic plan (legacy goes out in batches).
      if (!hasT('Farm') && !hasT('Not DNC checked') && !old.some(t => /^Legacy/.test(t))) {
        if (s.tier === 'Hot' && !hasT('Hot')) { next = next.filter(t => t !== 'Warm').concat('Hot'); s.newlyHot = p.newHot = true; }
        if (s.tier === 'Warm' && !hasT('Warm') && !hasT('Hot')) { next.push('Warm'); p.newWarm = true; }
      } else if (s.tier === 'Hot' && !hasT('Tier A')) s.newlyHot = true;  // a task for you, never a plan
      if (next.length === old.length && next.every(t => hasT(t))) continue;
      if (Date.now() - started > 5 * 60 * 1000) { unfinished = true; break; }
      try {
        fubFetch('people/' + p.id, {tags: next}, 'put'); p.tags = next; tagged++;
        if (s.newlyHot && s.engaged) { createCallTask(p.id, 'they reached out: ' + s.why, hasT('Not DNC checked') ? 'Email' : 'Call'); tasks++; }
        Utilities.sleep(120);
      } catch (err) { console.error(`Tagging ${p.name}: ${err}`); }
    }
  }
  console.log(`Updated tags on ${tagged} people in Follow Up Boss; created ${tasks} call tasks for newly Hot people.`);
  if (unfinished) {  // big first run: pick up where we left off in a minute
    ScriptApp.newTrigger('scoreFubContinue').timeBased().after(60 * 1000).create();
    console.log('Ran out of time; continuing automatically in about a minute.');
  } else {
    try { funnelSnapshot(rows, moves); } catch (err) { console.error('Funnel history: ' + err); }
    try { runFunnel(people); } catch (err) { console.error('Funnel: ' + err); }
    try { findDuplicates(people); } catch (err) { console.error('Duplicates: ' + err); }
    try { runPastClientLoop(people); } catch (err) { console.error('Closed client loop: ' + err); }
    try { runListingFlow(people); } catch (err) { console.error('Listing flow: ' + err); }
    try { runTouch21(); } catch (err) { console.error('21-day texts: ' + err); }
    try { runFreeVegas(); } catch (err) { console.error('Free in Vegas: ' + err); }
  }
  console.log(`Scored ${rows.length} people: ` + TIER_ORDER.filter(t => counts[t]).map(t => `${t} ${counts[t]}`).join(', '));
  return {rows, counts};
}

// ============================================================
// FUNNEL — moves everyone through your Follow Up Boss automations for you, a few dozen people a night (so it reads
// as personal and protects your email reputation). Runs after the nightly scoring; you never start anything by hand.
//   Hot (Tier A) or Warm (Tier B) or Legacy re-intro or Farm – Best  →  then the 3-year Long-Term Nurture.
//   Tier C (not farm/legacy) goes straight to Long-Term Nurture. Hot upgrades anyone in Warm or Nurture.
// How it starts them (Oct 31): the API can't touch Automations 2.0, but it can still build and start Action Plans.
// Claude built JC Hot/Warm/Legacy Re-Intro/Farm Best/Long-Term Nurture as Action Plans (ids in FUNNEL.plans, emails
// from templates 141-180, stop-on-contact OFF). The script starts the plan (the API starts it Paused, so it then sets
// it Running), stops the person's previous JC plan, and adds the matching JC tag so Smart Lists can show the stage.
// People tagged "Text OK" get the "+ Text" tag (e.g. "JC Hot + Text") once that stage is in textLive.
// Replies don't stop anything: the plan keeps going until they book or you pause it.
// Pause: someone in a deal (stage Active Client, Pending, Under Contract or Closed) or tagged "Pause" gets their JC
// plan paused and tag removed. When that changes (deal fell through, you removed "Pause"), they restart in Long-Term
// Nurture. Never started: no good email, past clients/sphere/trash, Has Agent. Only stages in LIVE are started.
// The "Funnel" tab shows who is in which stage.
// ============================================================
const FUNNEL = {
  perNight: 50,
  // One-time catch-up (Nov 1 bug: these people got their plain first email before the designed re-intro).
  // On this date (Tue) they get the re-intro; their paused plan then resumes at email 2 four days later.
  // Emilee (304) replied and 267/422/427 bounced, so they're left out. Counts toward the day's 50.
  rerun: {date: '2026-11-03', ids: [242, 246, 247, 251, 253, 256, 258, 260, 263, 264, 272, 275, 276, 278, 1906,
    244, 245, 250, 252, 254, 257, 259, 262, 268, 269, 270, 281, 286, 288, 293, 301, 306, 310,
    419, 420, 421, 423, 424, 425, 426, 428, 429, 430, 431, 432, 433]},
  tags: {hot: 'JC Hot', warm: 'JC Warm', legacy: 'JC Legacy Re-Intro', farm: 'JC Farm Best', nurture: 'JC Long-Term Nurture'},
  plans: {hot: 22, warm: 23, legacy: 24, farm: 25, nurture: 26},  // Follow Up Boss Action Plan ids
  // Older contacts (in FUB 30+ days, so they may not have heard from Julián in months or years) first get the designed
  // "It's been a while" re-introduction (plan 30, template 184); their personal plan starts reintroDays later.
  // Farm contacts skip it (they've never talked to Julián; Farm Best 1 is their intro).
  reintroPlan: 30, neighborPlan: 31, legacyAfterIntroPlan: 33, reintroDays: 4, reintroAfterDays: 30,
  live: ['hot', 'warm', 'legacy', 'farm', 'nurture'],  // stages that start people (all five built Oct 31)
  textLive: [],  // stages whose "+ Text" automation exists, e.g. ['hot', 'warm', 'nurture']
  handoffDays: {hot: 25, warm: 65, legacy: 25, farm: 60}  // days after starting, move on to Long-Term Nurture
};
const FUNNEL_TAB = {name: 'Funnel', color: '#0B8043', headers: ['Person ID', 'Name', 'Stage', 'Started', 'Trigger tag', 'Why']};

function runFunnel(people) {
  if (!FUNNEL.live.length) { console.log('Funnel: no automations are marked live yet, so nobody was started.'); return 0; }
  const allTags = Object.keys(FUNNEL.tags).reduce((list, k) => list.concat([FUNNEL.tags[k], FUNNEL.tags[k] + ' + Text']), []);
  const sheet = ensureTab(getSS(), FUNNEL_TAB), last = sheet.getLastRow();
  const rows = {};
  (last > 1 ? sheet.getRange(2, 1, last - 1, FUNNEL_TAB.headers.length).getValues() : [])
    .forEach((r, i) => rows[r[0]] = {row: i + 2, stage: r[2], started: r[3]});
  const props = PropertiesService.getScriptProperties();
  const today = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd');
  let used = props.getProperty('FUNNEL_DAY') === today ? Number(props.getProperty('FUNNEL_COUNT')) || 0 : 0, started = 0;

  const paused = p => /active client|pending|under contract|closed/i.test(String(p.stage || '')) || has(p, 'Pause') || has(p, 'Not Interested') || has(p, 'Unsubscribed') || has(p, 'Do Not Email');
  const isBounced = p => has(p, 'Bounced') && !has(p, 'Opened Email');
  const ok = p => {
    const tags = p.tags || [], stage = String(p.stage || '');
    if (!(p.emails || []).some(e => validEmail(e.value) && !/invalid|bounce|bad/i.test(e.status || ''))) return false;
    if (isBounced(p)) return false;
    if (/trash|unresponsive|do not|past client|sphere/i.test(stage) || paused(p)) return false;
    if (tags.some(t => /^past client$/i.test(t))) return false;  // the closed-client loop handles them
    // Brand-new people just got the welcome email; start their drip after 2 days so they don't get two at once.
    if (p.created && (Date.now() - new Date(p.created)) / 864e5 < 2) return false;
    return !tags.some(t => /^(Has Agent|Partner|Do Not Contact)$|^Test\b/i.test(t));
  };
  const record = (p, stage, tag, why) => {
    const cur = rows[p.id], vals = [p.id, p.name || [p.firstName, p.lastName].join(' '), stage, today, tag, why];
    if (cur) sheet.getRange(cur.row, 1, 1, vals.length).setValues([vals]); else sheet.appendRow(vals);
    rows[p.id] = {row: cur ? cur.row : sheet.getLastRow(), stage: stage, started: today};
  };
  const planIds = Object.keys(FUNNEL.plans).map(k => FUNNEL.plans[k]).concat(FUNNEL.legacyAfterIntroPlan);
  // Pause any JC plan this person is running (moving stages, or a deal/Pause tag).
  const stopPlans = p => (fubFetch('actionPlansPeople?personId=' + p.id, null, 'get').actionPlansPeople || [])
    .filter(a => planIds.indexOf(a.actionPlanId) >= 0 && a.status === 'Running')
    .forEach(a => fubFetch('actionPlansPeople/' + a.id, {status: 'Paused'}, 'put'));
  const startPlan = (p, planId) => {
    const ap = fubFetch('actionPlansPeople', {personId: p.id, actionPlanId: planId});
    if (ap.status !== 'Running') fubFetch('actionPlansPeople/' + ap.id, {status: 'Running'}, 'put');
  };
  const start = (p, stage, why) => {
    if (used >= FUNNEL.perNight || FUNNEL.live.indexOf(stage) < 0) return;
    // First email is a designed intro, then the plain-text drip a few days later:
    // Farm – Best homeowners get the "Neighbor Note" (31); anyone else in FUB 30+ days gets "It's been a while" (30).
    // Open-house neighbors already got their neighbor welcome at sign-in, so they skip it.
    // "Old" = imported in the Oct 28-29 bulk load (FUB's created date is the import date, not when Julián met them)
    // or in Follow Up Boss 30+ days.
    const old = p.created && (new Date(p.created) < LIVE_SINCE || (Date.now() - new Date(p.created)) / 864e5 >= FUNNEL.reintroAfterDays);
    const intro = stageOf(p) ? 0 : stage === 'farm' ? (has(p, 'Open House Neighbor') ? 0 : FUNNEL.neighborPlan) : old ? FUNNEL.reintroPlan : 0;
    if (intro) {
      try { startPlan(p, intro); }
      catch (e) { console.log('Funnel: could not send re-intro to ' + p.id + ': ' + e.message); return; }
      record(p, 'reintro-' + stage, '', 're-intro first, then ' + stage + ' (' + why + ')');
      used++; started++; Utilities.sleep(120);
      return;
    }
    const tag = FUNNEL.tags[stage] + (has(p, 'Text OK') && FUNNEL.textLive.indexOf(stage) >= 0 ? ' + Text' : '');
    try {
      stopPlans(p);
      // Legacy 1 is a plain "It's been a while" email, so people who just got the designed re-intro skip it.
      // A paused plan for this stage (e.g. the Nov 2 catch-up) resumes where it left off instead of starting over.
      const alts = stage === 'legacy' ? [FUNNEL.plans.legacy, FUNNEL.legacyAfterIntroPlan] : [FUNNEL.plans[stage]];
      const paused = (fubFetch('actionPlansPeople?personId=' + p.id, null, 'get').actionPlansPeople || [])
        .filter(a => alts.indexOf(a.actionPlanId) >= 0 && a.status === 'Paused')[0];
      if (paused) fubFetch('actionPlansPeople/' + paused.id, {status: 'Running'}, 'put');
      else startPlan(p, stage === 'legacy' && /^reintro-/.test(stageOf(p) || '') ? FUNNEL.legacyAfterIntroPlan : FUNNEL.plans[stage]);
    } catch (e) { console.log('Funnel: could not start ' + stage + ' for ' + p.id + ': ' + e.message); return; }
    const next = (p.tags || []).filter(t => allTags.indexOf(t) < 0).concat(tag);
    fubFetch('people/' + p.id, {tags: next}, 'put'); p.tags = next;
    record(p, stage, tag, why);
    used++; started++; Utilities.sleep(120);
  };
  const has = (p, t) => (p.tags || []).indexOf(t) >= 0, stageOf = p => (rows[p.id] || {}).stage;
  // Bounced emails hurt deliverability for everyone: stop their email drips once (they keep their phone, notes and tags).
  const cleaned = JSON.parse(props.getProperty('BOUNCE_CLEANED') || '[]');
  people.filter(isBounced).filter(p => cleaned.indexOf(p.id) < 0).slice(0, 60).forEach(p => {
    try { stopPlans(p); cleaned.push(p.id); Utilities.sleep(100); } catch (e) { console.log('Bounce cleanup ' + p.id + ': ' + e.message); }
  });
  props.setProperty('BOUNCE_CLEANED', JSON.stringify(cleaned.slice(-1500)));
  // Pause anyone now in a deal or tagged "Pause" (doesn't count toward tonight's limit; nothing is sent).
  people.filter(p => stageOf(p) && stageOf(p) !== 'paused' && paused(p)).forEach(p => {
    const next = (p.tags || []).filter(t => allTags.indexOf(t) < 0);
    try { stopPlans(p); } catch (e) { console.log('Funnel: could not pause plan for ' + p.id + ': ' + e.message); }
    if (next.length !== (p.tags || []).length) { fubFetch('people/' + p.id, {tags: next}, 'put'); p.tags = next; }
    record(p, 'paused', '', 'paused from ' + stageOf(p) + (has(p, 'Pause') ? ' (Pause tag)' : ' (' + p.stage + ')'));
  });
  const eligible = people.filter(ok);
  // One-time catch-up: designed re-intro for people whose plain first email went out before it (see FUNNEL.rerun).
  if (FUNNEL.rerun && FUNNEL.rerun.date === today) {
    eligible.filter(p => FUNNEL.rerun.ids.indexOf(p.id) >= 0 && !/^reintro-|paused/.test(stageOf(p) || '')).forEach(p => {
      if (used >= FUNNEL.perNight) return;
      const stage = stageOf(p) || 'nurture';
      try { stopPlans(p); startPlan(p, FUNNEL.reintroPlan); }
      catch (e) { console.log('Funnel: catch-up re-intro failed for ' + p.id + ': ' + e.message); return; }
      record(p, 'reintro-' + stage, '', 'catch-up re-intro, then resume ' + stage);
      used++; started++; Utilities.sleep(120);
    });
  }
  // People who got the re-introduction: start their real plan once it's had time to land.
  eligible.filter(p => /^reintro-/.test(stageOf(p) || '') && daysAgo(rows[p.id].started) >= FUNNEL.reintroDays)
    .forEach(p => start(p, stageOf(p).slice(8), 'after re-intro'));
  // In priority order, until tonight's limit is used up.
  // Hot/Warm tags stay on for good, so only a tag added tonight moves someone up from Warm or Nurture.
  // They said "not right now": off the Hot/Warm/Legacy/Farm drip and onto the slower Long-Term Nurture (Nov 11).
  eligible.filter(p => has(p, 'Not Now') && stageOf(p) && !/^nurture$|^paused$/.test(stageOf(p))).forEach(p => start(p, 'nurture', 'said not right now'));
  eligible.filter(p => has(p, 'Hot') && !has(p, 'Not Now') && (!stageOf(p) || (p.newHot && /warm|nurture/.test(stageOf(p))))).forEach(p => start(p, 'hot', 'Tier A'));
  // Dec 9 (Julián, about Imtiaz Tar: "a real lead over $1M… put them in a high drip campaign funnel that converts them into a
  // deal, buyer, seller or referral"): Top 200 contacts who own or shop at $1M+ (tags Paid $1M+ / Luxury Buyer) get the Hot
  // drip (plan 22) once (LUX_HOT), even from Nurture/Legacy; after it they hand off to Long-Term Nurture as usual.
  const luxDone = JSON.parse(props.getProperty('LUX_HOT') || '[]');
  eligible.filter(p => (has(p, 'Paid $1M+') || has(p, 'Luxury Buyer')) && has(p, 'Top 200') && !has(p, 'Not Now') && luxDone.indexOf(p.id) < 0 &&
    !/^(hot|reintro-hot)$/.test(stageOf(p) || '')).forEach(p => { const b = used; start(p, 'hot', '$1M+ owner/buyer'); if (used > b) luxDone.push(p.id); });
  props.setProperty('LUX_HOT', JSON.stringify(luxDone.slice(-500)));
  eligible.filter(p => has(p, 'Warm') && !has(p, 'Hot') && !has(p, 'Not Now') && (!stageOf(p) || (p.newWarm && stageOf(p) === 'nurture'))).forEach(p => start(p, 'warm', 'Tier B'));
  eligible.filter(p => FUNNEL.handoffDays[stageOf(p)] && daysAgo(rows[p.id].started) >= FUNNEL.handoffDays[stageOf(p)])
    .forEach(p => start(p, 'nurture', 'finished ' + stageOf(p)));
  eligible.filter(p => stageOf(p) === 'paused').forEach(p => start(p, 'nurture', 'resumed after pause'));
  eligible.filter(p => !stageOf(p) && (p.tags || []).some(t => /^Legacy/.test(t))).forEach(p => start(p, 'legacy', 'Legacy contact'));
  eligible.filter(p => !stageOf(p) && has(p, 'Farm – Best')).forEach(p => start(p, 'farm', 'Farm – Best'));
  eligible.filter(p => !stageOf(p) && has(p, 'Open House Neighbor')).forEach(p => start(p, 'farm', 'open-house neighbor'));
  eligible.filter(p => !stageOf(p) && has(p, 'Tier C') && !has(p, 'Farm') && !(p.tags || []).some(t => /^Legacy/.test(t)))
    .forEach(p => start(p, 'nurture', 'Tier C'));
  props.setProperty('FUNNEL_DAY', today); props.setProperty('FUNNEL_COUNT', String(used));
  console.log(`Funnel: started ${started} people tonight (${used}/${FUNNEL.perNight} for today).`);
  return started;
}

// ============================================================
// CLOSED CLIENT LOOP (Nov 10). Where referrals and repeat business come from. Runs every morning right after the
// funnel. You only move the deal card in Follow Up Boss; everything else follows on its own:
//   Deal stage → contact stage: Hot Buyers / Listing Prep / Active Listings → Active Client; Offer, Due Diligence,
//   Loan/Appraisal → Pending (both pause the email drips); CLOSED → Closed + this loop. Never moves anyone backwards.
//   Signed buyer agreement on the site → a deal card in Buyers › HOT BUYERS for you.
// The loop (from the closing date; texts only to Text OK, emails from julianc@bcolv.com via the Shawna Mailer):
//   day 3 text (or email): how are the first nights · day 7 email: first week + vendor list · day 30: review ask
//   (waits until the Script Property REVIEW_LINK is set) · day 60: referral ask · every 90 days: home value check-in
//   (4 rotating notes) · every closing anniversary: happy home anniversary + a soft referral P.S.
// After day 30 the contact moves from Closed to Past Client. Contacts already tagged "past client" (your older
// clients) join at the quarterly check-ins, the first one 30-60 days out, and their old drip is paused.
// Skipped: Trash, Deceased, Has Agent, tags "Pause" / "No Past Client Loop". The "Past Clients" tab shows everyone,
// their closing date and every touch sent. Max PAST_CLIENTS.perDay touches a day.
// ============================================================
const PAST_CLIENTS = {
  live: true, perDay: 15,
  dealStages: {active: [19, 20, 22], pending: [21, 28, 23, 36, 24, 29], closed: [25, 26]},
  agreementStage: 19,  // Buyers › HOT BUYERS
  // Sellers (closed in the Sellers pipeline) get their own wording for the first two touches (Nov 13).
  sellerSteps: {
    'pc-3d': {text: "Hey {first}, Julián here 🎉 Congrats again on closing! How's the move going? Anything you still need from me on the old place?",
      subject: 'Congrats again on closing', email: "Hi {first},\n\nCongratulations again on closing. How's the move going?\n\nIf anything comes up with the sale paperwork, utilities or the buyer, send it my way and I'll handle it."},
    'pc-1w': {subject: 'One week since closing', email: "Hi {first},\n\nOne week since closing. I hope the move went smoothly.\n\nIf you're buying next, here or anywhere else, I'd love to help or connect you with someone great where you're going. Just reply."}
  },
  steps: [
    {step: 'pc-3d', day: 3, text: "Hey {first}, Julián here 🔑 How are the first few nights in the new place? Anything not working the way it should?",
      subject: 'How are the first few nights?', email: "Hi {first},\n\nHow are the first few nights in the new place? If anything isn't working the way it should, tell me and I'll get the right person out there."},
    {step: 'pc-1w', day: 7, subject: 'Your first week',
      email: "Hi {first},\n\nOne week in. How's it feeling?\n\nA few things people usually need in the first month: a handyman, HVAC service, a pool or landscape company, someone for blinds. I keep a short list of people I'd send my own family to. Just reply with what you need and I'll send names.\n\nAnd if anything about the house surprised you, I want to hear it."},
    {step: 'pc-30d', day: 30, needsReview: true, subject: 'Would it be a bad idea to ask a favor?',
      text: "Hey {first}, Julián here. Would it be a bad idea to ask you a small favor? If I did a good job for you, a quick review would mean a lot: {review} 🙏🏾",
      email: "Hi {first},\n\nWould it be a bad idea to ask you a small favor?\n\nMost of my business comes from people like you telling someone else. If I did a good job for you, a short review would mean a lot, even two sentences:\n\n{review}\n\nAnd if I didn't, I'd rather hear that from you directly."},
    {step: 'pc-60d', day: 60, subject: "Who's the next person?",
      text: "Hey {first}, Julián here 👋🏾 Quick one. Who's the one person you know who keeps talking about moving? Would you be against passing my number along? I'll take good care of them.",
      email: "Hi {first},\n\nQuick one. Who's the one person you know who keeps talking about moving, either here to Vegas or within the valley?\n\nWould you be against passing my name along? I'll take care of them the way I took care of you, and I'll keep you posted."}],
  quarterly: [
    {subject: 'What your home is worth right now', text: "Hey {first}, Julián here 🏡 Would it be crazy if I ran a fresh number on what your home is worth today? Takes me 10 minutes, no visit needed.",
      email: "Hi {first},\n\nIt's been a few months, so I wanted to check in. Would it be crazy if I ran a fresh number on what your home is worth today? It takes me about 10 minutes, no visit needed, and it's good to know for insurance, refinancing or just peace of mind.\n\nJust reply \"yes\" or use juliancrider.com/?value"},
    {subject: 'Season check for the house', text: "Hey {first}, Julián here. No real estate talk, just checking in. How's the house treating you? ☀️",
      email: "Hi {first},\n\nNo real estate talk today, just checking in. How's the house treating you?\n\nIf you need a good HVAC, pool or roof person before the season turns, reply and I'll send who I trust."},
    {subject: "What's selling near you", text: "Hey {first}, Julián here. Homes near you have been moving. Would you be against me sending a quick snapshot of what sold nearby?",
      email: "Hi {first},\n\nHomes near you have been moving. Would you be against me sending you a quick snapshot of what sold nearby and for how much? Just reply and I'll put it together."},
    {subject: 'Quick favor', text: "Hey {first}, hope all is good 👋🏾 If anyone you know is thinking about a move, would it be a bad idea to pass along my number? I'll take great care of them.",
      email: "Hi {first},\n\nHope all is good with you. If anyone you know is thinking about buying or selling, would it be a bad idea to pass along my name? I'll take great care of them, the same way I tried to take care of you."}],
  anniversary: {subject: 'Happy home anniversary 🏡',
    text: "Happy {years} home anniversary, {first}! 🎉🏡 Hard to believe it's been {yearsWord} already. Hope the house has been good to you. Julián",
    email: "Hi {first},\n\nHappy {years} home anniversary! Hard to believe it's been {yearsWord} since you got the keys.\n\nI hope the house has been good to you. If you'd ever like to know what it's worth today, just reply and I'll run the number.\n\nP.S. If someone you know is thinking about a move, I'd be grateful for the introduction."}
};
// ---------- Listing flow (Nov 13): sellers get a steady, human update rhythm while their home is listed ----------
// Keyed off the Sellers pipeline card (Julián only moves the card). Every message is DRAFTED for his OK first: Shawna
// texts him the draft and it waits in the approvals queue ("yes" sends it: text if Text OK, else email from bcolv).
// day = days since the card entered that stage; 'every' repeats (weekly update while active).
const LISTING_FLOW = {
  live: true, perDay: 4,
  // Sellers pipeline + (Nov 13, from Julián's Deal Stages boards) Buyers pipeline and Lost (expired/withdrawn/off market).
  stages: {20: 'prep', 22: 'active', 36: 'offers', 24: 'escrow', 29: 'escrow', 37: 'lost', 19: 'buyer', 21: 'boffer', 28: 'bescrow', 23: 'bescrow'},
  steps: {
    prep: [
      {id: 'lp-0', day: 0, duties: 'seller', subject: 'Getting your home ready', text: "Hey {first}, Julián here 🏡 Excited to get your home ready. First, the quick Nevada form that explains how I work for you: {duties} Then I'll send a short prep list. What's the one thing you're most worried about before we go live?",
        email: "Hi {first},\n\nExcited to get your home ready. First, here's the Nevada Duties Owed form that explains how I work for you. It takes a minute to sign: {duties}\n\nHere's the short version of what makes the biggest difference before photos:\n\n1. Declutter counters and surfaces (less is more on camera)\n2. Fresh lightbulbs, all the same color, every room\n3. Touch up paint and any small repairs\n4. Backyard and pool sparkling, front entry swept\n5. Put away personal photos and valuables\n\nWhat's the one thing you're most worried about before we go live? Reply and we'll handle it together."},
      {id: 'lp-3', day: 3, subject: 'Photo day', text: "Hey {first}, quick check before photo day. Anything you'd like me to have the photographer focus on? Your favorite spot in the house usually makes the best first photo 📸",
        email: "Hi {first},\n\nQuick check before photo day. Anything you'd like the photographer to focus on? Your favorite spot in the house usually makes the best first photo."}],
    active: [
      {id: 'la-0', day: 0, subject: "You're live 🎉", text: "Hey {first}, you're officially live 🎉 Here's what happens next: showings, feedback, and a quick update from me every week. Keep the house guest ready and I'll do the rest.",
        email: "Hi {first},\n\nYou're officially live. Here's what happens next:\n\n• Showings: you'll get a heads up before each one\n• Feedback: I'll pass along what buyers and their agents say\n• Weekly update: every week you'll hear from me with views, showings and what I'm seeing\n\nKeep the house guest ready and I'll do the rest."},
      {id: 'la-w', every: 7, from: 7, subject: 'Your weekly update', text: "Hey {first}, weekly check in on your home 🏡 I've got this week's showings and feedback for you. Would it be a bad idea to hop on a quick call today to go over it?",
        email: "Hi {first},\n\nWeekly check in on your home. I have this week's showings, online views and buyer feedback ready for you.\n\nWould it be a bad idea to hop on a quick call this week to go over it together?"},
      {id: 'la-14', day: 14, subject: 'A quick look at the numbers', text: "Hey {first}, two weeks in. Would you be against looking at the numbers together? Showings and feedback tell us a lot right now, and I want us ahead of the market, not chasing it.",
        email: "Hi {first},\n\nWe're two weeks in. Would you be against looking at the numbers together?\n\nShowings and feedback tell us a lot at this point. My goal is to keep us ahead of the market, not chasing it. Here's what I can do for you: a 15 minute call where I walk you through what's sold, what's competing and what buyers are saying."},
      {id: 'la-21', day: 21, subject: 'Where we stand', text: "Hey {first}, three weeks in. It sounds like you want this sold without leaving money on the table. Would it be crazy to talk price and presentation this week?",
        email: "Hi {first},\n\nThree weeks in. It sounds like you want this sold without leaving money on the table, and so do I.\n\nWould it be crazy to talk price and presentation this week? A small change now usually beats a bigger one later."}],
    offers: [
      {id: 'lo-0', day: 0, subject: 'We have an offer', text: "Hey {first}, we have an offer 🎉 I'm reviewing the terms now. When's a good time in the next hour or two to walk through it together?",
        email: "Hi {first},\n\nWe have an offer. I'm reviewing the terms now, price and everything else that matters (closing date, contingencies, credits).\n\nWhen's a good time to walk through it together?"}],
    lost: [  // expired, withdrawn or temporarily off the market: a light touch every 21 days
      {id: 'll-w', every: 21, from: 21, subject: 'When you are ready', text: "Hey {first}, Julián here. No pressure at all. Would it be crazy to talk about what a relaunch could look like when the timing feels right?",
        email: "Hi {first},\n\nNo pressure at all. When the timing feels right, would it be crazy to talk about what a relaunch could look like? A fresh price check, new photos and a different launch plan usually change the outcome."}],
    buyer: [  // Buyers › HOT BUYERS: actively looking
      {id: 'lb-0', day: 0, duties: 'buyer', subject: 'Before we start touring', text: "Hey {first}, it's Julián. Sounds like you're ready to look for real 🏡 Before we tour, here's the quick Nevada form that explains how I work for you: {duties} What would make this search feel like a win?",
        email: "Hi {first},\n\nSounds like you're ready to start looking for real. Before we tour, here's the Nevada Duties Owed form that explains how I work for you. It takes a minute to sign: {duties}\n\nWhat would make this search feel like a win for you?"},
      {id: 'lb-7', day: 7, subject: 'A week in', text: "Hey {first}, a week in. What's been the biggest surprise in what you're seeing so far?",
        email: "Hi {first},\n\nA week in. What's been the biggest surprise in what you're seeing so far? It helps me tighten the search."},
      {id: 'lb-w', every: 14, from: 14, subject: 'This weekend?', text: "Hey {first}, Julián here. Would it be a bad idea to line up 2 or 3 homes for you this weekend?",
        email: "Hi {first},\n\nWould it be a bad idea to line up 2 or 3 homes for you this weekend? Reply with what's working and what isn't, and I'll do the filtering."}],
    boffer: [
      {id: 'lbo-0', day: 0, subject: 'Your offer is in', text: "Hey {first}, your offer is in 🤞🏾 I'll text you the moment I hear back. Anything I should know before the seller's agent calls?",
        email: "Hi {first},\n\nYour offer is in. I'll reach out the moment I hear back. Anything I should know before the seller's agent calls?"}],
    bescrow: [
      {id: 'lbe-0', day: 0, subject: "You're in escrow 🎉", text: "Hey {first}, you're in escrow 🎉 The next steps are earnest money at title, inspection, appraisal and the loan. Here's what I can do for you: I'll text you before every deadline so nothing sneaks up on you.",
        email: "Hi {first},\n\nYou're in escrow. The next steps are:\n\n1. Earnest money to title (wire only after you confirm instructions by phone with title, never from an email)\n2. Inspection\n3. Appraisal\n4. Loan approval\n5. Final walkthrough and signing\n\nI'll reach out before every deadline so nothing sneaks up on you."},
      {id: 'lbe-7', day: 7, subject: 'Inspection check in', text: "Hey {first}, quick check in after the inspection window. Anything on the report that's sitting heavy with you?",
        email: "Hi {first},\n\nQuick check in on the inspection. Anything on the report that's sitting heavy with you? Let's talk it through before the deadline."},
      {id: 'lbe-14', day: 14, subject: 'Appraisal and loan', text: "Hey {first}, appraisal and loan are moving. How are you feeling about the timeline?",
        email: "Hi {first},\n\nThe appraisal and loan are moving. How are you feeling about the timeline? If anything changes with your lender, tell me right away and I'll handle the other side."},
      // Amitree-style milestones (Nov 13): day = days after acceptance, close = days BEFORE the projected close date on the deal card.
      {id: 'lbe-2', day: 2, subject: 'Earnest money', text: "Hey {first}, quick one on earnest money 💸 Before you wire anything, call title at the number on their website to confirm the instructions. Never from an email. Did it go through okay?",
        email: "Hi {first},\n\nQuick one on earnest money. Before you wire anything, call the title company at the number on their official website and confirm the instructions out loud. Never trust wiring instructions from an email, even one that looks like it's from me.\n\nDid it go through okay?"},
      {id: 'lbe-9', day: 9, subject: 'Due diligence wraps up soon', text: "Hey {first}, due diligence wraps up in the next day or two. Is there anything about the house you're still unsure about? Now's the time to say it.",
        email: "Hi {first},\n\nDue diligence wraps up in the next day or two. Is there anything about the house you're still unsure about, inspection, HOA documents, insurance quotes? Now's the time to say it, while we still have options."},
      {id: 'lbe-c7', close: 7, subject: 'Utilities and moving', text: "Hey {first}, one week to closing 🏡 Time to set up utilities in your name for closing day: NV Energy, Southwest Gas, Las Vegas Valley Water District (or your city's water) and trash. Want my list of movers and internet providers?",
        email: "Hi {first},\n\nOne week to closing. Here's the moving checklist:\n\n• Power: NV Energy\n• Gas: Southwest Gas\n• Water: Las Vegas Valley Water District, or Henderson / North Las Vegas utilities depending on the address\n• Trash: Republic Services\n• Internet and TV\n• Homeowners insurance (your lender needs the policy)\n• Change of address at usps.com\n\nSet each one to start on closing day. Want my list of movers I trust?"},
      {id: 'lbe-c5', close: 5, subject: 'Loan check', text: "Hey {first}, five days out. Has your lender said \"clear to close\" yet? If anything is still pending, tell me now and I'll chase it today.",
        email: "Hi {first},\n\nFive days out. Has your lender said \"clear to close\" yet? If they're still waiting on anything from you, send it today and let me know, and I'll chase the rest."},
      {id: 'lbe-c2', close: 2, subject: 'Final walkthrough', text: "Hey {first}, final walkthrough time 🔑 What time works for you in the next day or so? I'll set it up with the seller's agent.",
        email: "Hi {first},\n\nIt's final walkthrough time. We'll check that agreed repairs are done and everything is how it should be. What time works for you in the next day or so? I'll set it up with the seller's agent."},
      {id: 'lbe-c1', close: 1, subject: 'Signing', text: "Hey {first}, almost there 🎉 Bring your photo ID to signing, and don't move money, open credit or buy furniture on credit until we close. Any questions before then?",
        email: "Hi {first},\n\nAlmost there. For signing, bring a valid photo ID. Until we record, please don't move money around, open new credit or buy anything big on credit, since the lender can re-check.\n\nAny questions before then?"}],
    escrow: [
      {id: 'le-0', day: 0, subject: "You're under contract 🎉", text: "Hey {first}, you're under contract 🎉 The next steps are inspection, appraisal and the buyer's loan. I'll keep you posted at every step, no surprises.",
        email: "Hi {first},\n\nYou're under contract. Here's what happens from here:\n\n1. Inspection (usually in the first week or so)\n2. Appraisal\n3. The buyer's loan approval\n4. Final walkthrough and closing\n\nI'll keep you posted at every step. No surprises."},
      {id: 'le-7', day: 7, subject: 'Escrow check in', text: "Hey {first}, quick escrow check in. Everything is moving. Anything on your mind about the timeline or the move?",
        email: "Hi {first},\n\nQuick escrow check in. Everything is moving. Anything on your mind about the timeline or the move? Just reply."},
      {id: 'le-3', day: 3, subject: 'HOA and disclosures', text: "Hey {first}, quick one. I've got the HOA resale package and disclosures moving. Anything about the house the buyer should know that we haven't written down yet?",
        email: "Hi {first},\n\nQuick one. The HOA resale package and disclosures are moving. Is there anything about the house the buyer should know that we haven't written down yet? It's always better to share it now than have it come up later."},
      {id: 'le-c7', close: 7, subject: 'Moving out', text: "Hey {first}, one week to closing 🏡 Time to schedule your utilities to stop the day after closing (NV Energy, Southwest Gas, water, trash) and book movers. Need any names?",
        email: "Hi {first},\n\nOne week to closing. A few things to line up:\n\n• Stop power (NV Energy), gas (Southwest Gas), water and trash the day AFTER closing\n• Cancel or move internet and alarm service\n• Change of address at usps.com\n• Book movers if you haven't yet\n• Keep homeowners insurance until it records\n\nNeed any names? I have people I trust."},
      {id: 'le-c2', close: 2, subject: 'Walkthrough and keys', text: "Hey {first}, the buyer's final walkthrough is coming up. Could you leave all keys, garage remotes, gate fobs and appliance manuals on the kitchen counter? 🔑",
        email: "Hi {first},\n\nThe buyer's final walkthrough is coming up. Please leave all keys, garage remotes, gate fobs, mailbox keys and appliance manuals on the kitchen counter, and leave the house broom clean.\n\nAnything you're unsure about taking or leaving? Just ask."},
      {id: 'le-c1', close: 1, subject: 'Signing', text: "Hey {first}, almost done 🎉 Bring your photo ID to signing. I'll text you the moment it records.",
        email: "Hi {first},\n\nAlmost done. Bring a valid photo ID to signing. I'll let you know the moment it records."}]
  }
};
// ---------- Client pages (Nov 13): a private page per client at juliancrider.com/?client=<token> ----------
// Buyers: homes Julián adds by link (photo + title from the listing page); Love / Pass / Tour come back to him as a text
// + FUB note. Sellers: showing feedback, market updates and notes from Julián. Everything lives in the "Client Pages"
// tab (one row per item; the 'page' row holds the role and address). Julián fills it by texting Shawna.
const CLIENT_TAB = {name: 'Client Pages', color: '#1F6FEB', headers: ['Page', 'Person ID', 'Client', 'Kind', 'When', 'Title', 'Link', 'Photo', 'Details', 'Reaction']};
function clientPageUrl(token) { return 'https://juliancrider.com/?client=' + token; }
function clientPageFor(p, role, address) {
  const props = PropertiesService.getScriptProperties(), k = 'CPAGE_' + p.id;
  let token = props.getProperty(k);
  if (token) return {token: token, isNew: false};
  token = Utilities.getUuid().replace(/-/g, '').slice(0, 18);
  props.setProperty(k, token);
  ensureTab(getSS(), CLIENT_TAB).appendRow([token, p.id, cell(p.name || realFirst(p)), 'page', new Date(), cell(address || ''), '', '', role, '']);
  try { fubFetch('notes', {personId: p.id, subject: 'Client page', body: 'Private client page (' + role + '): ' + clientPageUrl(token)}); } catch (e) {}
  return {token: token, isNew: true};
}
function clientRows(token) {
  const sh = ensureTab(getSS(), CLIENT_TAB), last = sh.getLastRow();
  return (last > 1 ? sh.getRange(2, 1, last - 1, CLIENT_TAB.headers.length).getValues() : [])
    .map((r, i) => ({row: i + 2, page: String(r[0]), personId: r[1], client: r[2], kind: r[3], when: r[4], title: r[5], link: r[6], photo: r[7], details: r[8], reaction: r[9]}))
    .filter(r => r.page === token);
}
/** Public data for the page (first name only; nothing but what Julián put on it).
 *  Nov 20 (Julián: "the most extensive data-driven private page… they might be selling more than one"): every address on
 *  the page (kind 'property' rows; the old head address counts too) gets Clark County public-record facts (beds, baths,
 *  sq ft, year, lot, pool, subdivision, last sale, taxable value, parcel; never the owner), filled once and retried every
 *  6 h while missing; plus where the deal is (FUB deal card: stage, days in it, price, projected close) and whether the
 *  Duties Owed form is signed. Cached 10 min. */
function clientPageData(token) {
  if (!/^[a-f0-9]{12,}$/.test(token)) return {status: 'error'};
  const cache = CacheService.getScriptCache(), hit = cache.get('CPD_' + token);
  if (hit) return JSON.parse(hit);
  let rows = clientRows(token), head = rows.filter(r => r.kind === 'page')[0];
  if (!head) return {status: 'error'};
  const sh = ensureTab(getSS(), CLIENT_TAB);
  if (head.title && /\d/.test(head.title) && !rows.some(r => r.kind === 'property' && sameAddr(r.title, head.title))) {  // older pages
    sh.appendRow([token, head.personId, cell(head.client), 'property', new Date(), cell(head.title), '', '', '', '']);
    rows = clientRows(token);
  }
  rows.filter(r => r.kind === 'property').forEach(r => {
    let f = {}; try { f = JSON.parse(r.details || '{}'); } catch (e) {}
    if ((!f.record || !f.sqft) && Date.now() - Number(f.tried || 0) > 6 * 3600e3) {
      try { f = Object.assign(f, propertyFactsFor(r.title)); } catch (e) { console.log('Client page facts: ' + e.message); }
      f.tried = Date.now(); sh.getRange(r.row, 9).setValue(JSON.stringify(f)); r.details = JSON.stringify(f);
    }
  });
  const out = {status: 'ok', first: String(head.client || '').split(/\s+/)[0], role: head.details || 'buyer', address: head.title || '',
    properties: rows.filter(r => r.kind === 'property').map(r => { let f = {}; try { f = JSON.parse(r.details || '{}'); } catch (e) {} delete f.tried; delete f.owner;
      return {id: r.row, address: r.title, facts: f}; }),
    items: rows.filter(r => r.kind !== 'page' && r.kind !== 'property').map(r => ({id: r.row, kind: r.kind, when: r.when ? new Date(r.when).toISOString() : '', title: r.title, link: r.link, photo: r.photo, details: r.details, reaction: r.reaction}))};
  try {
    const deals = (fubFetch('deals?personId=' + head.personId + '&limit=20', null, 'get').deals || []).filter(d => !/^deleted$/i.test(String(d.status || '')));
    out.deals = deals.map(d => {
      const key = Object.keys(DEAL_STAGES).filter(k => DEAL_STAGES[k].id === Number(d.stageId))[0] || '';
      return {name: String(d.name || '').replace(/^[^·]*·\s*/, ''), pipeline: Number(d.pipelineId) === 2 ? 'seller' : 'buyer', stage: key, stageName: d.stageName || '',
        since: d.enteredStageAt || d.createdAt || '', price: d.price || 0, close: d.projectedCloseDate || ''};
    }).filter(d => d.stage && !/^(gifts|construction)$/.test(d.stage));
  } catch (e) { out.deals = []; }
  try { const pt = fubFetch('people/' + head.personId + '?fields=id,tags', null, 'get'); out.dutiesSigned = (pt.tags || []).indexOf('Duties Owed signed') >= 0; } catch (e) {}
  cache.put('CPD_' + token, JSON.stringify(out), 600);
  return out;
}
function sameAddr(a, b) { const k = x => String(x || '').toLowerCase().split(',')[0].replace(/[^a-z0-9]/g, ''); return k(a) && k(a) === k(b); }
/** Public-record facts for an address (Clark County Assessor), never the owner. {} when it can't be found. */
function propertyFactsFor(address) {
  const w = parcelForAddress(address);
  if (!w || w.error || !w.apn) return {notFound: true};
  const f = parcelFacts(parcelRecord(w.apn));
  f.parcelAddress = w.address; if (w.subdivision && !f.subdivision) f.subdivision = w.subdivision;
  return f;
}
function clientReact(d) {
  const token = String(d.id || ''), rows = clientRows(token), it = rows.filter(r => r.row === Number(d.item) && r.kind === 'home')[0];
  const head = rows.filter(r => r.kind === 'page')[0], reaction = {love: 'Love it', pass: 'Pass', tour: 'Tour it'}[d.reaction];
  if (!it || !head || !reaction) return {status: 'error'};
  const note = String(d.note || '').slice(0, 500);
  ensureTab(getSS(), CLIENT_TAB).getRange(it.row, 10).setValue(cell(reaction + (note ? ': ' + note : '')));
  const name = String(head.client || 'Your client'), home = it.title || it.link;
  try { fubFetch('notes', {personId: head.personId, subject: 'Client page: ' + reaction, body: home + '\n' + it.link + (note ? '\n"' + note + '"' : '')}); } catch (e) {}
  try { notifyJulian({love: '❤️ ', pass: '👎 ', tour: '🗓 '}[d.reaction] + name + ': ' + reaction, home + (note ? '\n"' + note + '"' : '') + (d.reaction === 'tour' ? '\nWant me to find a time?' : ''), '', name); } catch (e) {}
  return {status: 'ok'};
}
/** Page title, photo and description of a listing link (og tags). Zillow often blocks this: the link still goes on. */
function pageMeta(url) {
  try {
    const t = UrlFetchApp.fetch(url, {muteHttpExceptions: true, followRedirects: true}).getContentText().slice(0, 300000);
    const og = k => ((t.match(new RegExp('<meta[^>]+property=["\']og:' + k + '["\'][^>]+content=["\']([^"\']+)', 'i')) || [])[1] || '').replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"');
    return {title: og('title') || ((t.match(/<title>([^<]+)/i) || [])[1] || '').trim(), photo: og('image'), details: og('description').slice(0, 220)};
  } catch (e) { return {title: '', photo: '', details: ''}; }
}
/** Boss action clientpage: create/send a page, add home links, showing feedback or a market update. */
function clientPageCommand(a, text) {
  const raw = String(a.message || text || '');
  let p = a.who ? findOne(a.who) : null;
  if (!p) return 'whose page is it?';
  if (p.many) return 'which one? ' + p.many.slice(0, 4).map(x => x.name).join(', ');
  const tags = (fubFetch('people/' + p.id + '?fields=id,name,firstName,lastName,tags,phones,emails,addresses', null, 'get') || {});
  p = Object.assign({}, p, tags);
  let isSeller = /\bsell|seller|listing|feedback|market update|address\b/i.test(raw) || (p.tags || []).some(t => /likely seller|listing appointment/i.test(t));
  const addr = ((p.addresses || [])[0] || {}).street || '';
  const pg = clientPageFor(p, isSeller ? 'seller' : 'buyer', isSeller ? addr : '');
  if (!pg.isNew) { const head = clientRows(pg.token).filter(r => r.kind === 'page')[0]; if (head) isSeller = head.details === 'seller'; }
  const url = clientPageUrl(pg.token), sh = ensureTab(getSS(), CLIENT_TAB), who = p.name || realFirst(p);
  const links = (raw.match(/https?:\/\/[^\s<>"]+/g) || []);
  if (links.length) {
    links.slice(0, 8).forEach(l => { const m = pageMeta(l); sh.appendRow([pg.token, p.id, cell(who), 'home', new Date(), cell(m.title || 'Home'), l, m.photo, cell(m.details), '']); });
    return 'added ' + links.length + ' home' + (links.length > 1 ? 's' : '') + ' to ' + who + '\'s page: ' + url + (pg.isNew ? '\n\nWant me to text them the link?' : '');
  }
  const after = (raw.split(/:\s*/).slice(1).join(': ') || '').trim();
  // Addresses (Nov 20): "address for Charles: 123 Main St" / "Charles is also selling 456 Oak Ave" → a property on the page,
  // with county records filled right away. Several are fine (people sell more than one home). "remove 123 Main from Charles' page".
  const addrM = raw.match(/\b(\d{2,6}\s+(?:[NSEW]\.?\s+)?[A-Za-z0-9'.\- ]+?\b(?:st|street|ave|avenue|dr|drive|ln|lane|rd|road|ct|court|cir|circle|way|pl|place|blvd|boulevard|pkwy|parkway|trl|trail|ter|terrace|loop|hwy|pt|point|run|path|cv|cove)\b\.?(?:[ ,]+(?:unit|apt|#)\s*\w+)?(?:,\s*[A-Za-z .]+)?(?:,?\s*(?:nv|nevada))?(?:\s+\d{5})?)/i);
  if (addrM && /\b(address|selling|sell|property|properties|house|home|remove|delete)\b/i.test(raw) && !links.length) {
    const address = addrM[1].replace(/\s+/g, ' ').trim(), rows = clientRows(pg.token), had = rows.filter(r => r.kind === 'property' && sameAddr(r.title, address))[0];
    if (/\b(remove|delete|take off)\b/i.test(raw)) {
      if (!had) return address + ' isn\'t on ' + who + '\'s page.';
      sh.getRange(had.row, 4).setValue('property-removed'); CacheService.getScriptCache().remove('CPD_' + pg.token);
      return 'took ' + address + ' off ' + who + '\'s page.';
    }
    if (had) return address + ' is already on ' + who + '\'s page: ' + url;
    let f = {}; try { f = propertyFactsFor(address); } catch (e) {}
    f.tried = Date.now();
    sh.appendRow([pg.token, p.id, cell(who), 'property', new Date(), cell(address), '', '', JSON.stringify(f), '']);
    const head = rows.filter(r => r.kind === 'page')[0];
    if (head && !head.title) sh.getRange(head.row, 6).setValue(cell(address));
    CacheService.getScriptCache().remove('CPD_' + pg.token);
    const facts = [f.beds && f.beds + ' bd', f.baths && f.baths + ' ba', f.sqft && f.sqft + ' sq ft', f.year && 'built ' + f.year, f.record && f.record.lastSale && 'last sold ' + f.record.lastSale + ' (' + f.record.lastSaleDate + ')'].filter(Boolean).join(' · ');
    return 'added ' + address + ' to ' + who + '\'s page' + (facts ? ' with the county records: ' + facts : ' (I couldn\'t find it in the county records, so it shows the address only; check the spelling)') + '.\n\n' + url + '\n\nWant me to send ' + realFirst(p) + ' the link?';
  }
  if (/feedback/i.test(raw) && after) { sh.appendRow([pg.token, p.id, cell(who), 'feedback', new Date(), 'Showing feedback', '', '', cell(after), '']); return 'added the showing feedback to ' + who + '\'s page: ' + url; }
  if (/market|update/i.test(raw) && after) { sh.appendRow([pg.token, p.id, cell(who), 'update', new Date(), 'Market update', '', '', cell(after), '']); return 'added the market update to ' + who + '\'s page: ' + url; }
  if (/\bnote\b/i.test(raw) && after) { sh.appendRow([pg.token, p.id, cell(who), 'note', new Date(), 'From Julián', '', '', cell(after), '']); return 'added your note to ' + who + '\'s page: ' + url; }
  if (/\bsend|text|email\b/i.test(raw)) {
    const phone = bbE164(((p.phones || [])[0] || {}).value || ''), email = (p.emails || []).map(e => e.value).filter(validEmail)[0];
    const textOk = phone && (p.tags || []).indexOf('Text OK') >= 0 && (p.tags || []).indexOf('Text Opt-Out') < 0;
    const msg = isSeller ? 'Hey ' + realFirst(p) + ', it\'s Julián. I made you a private page for your home: showing feedback and market updates all in one place. ' + url
      : 'Hey ' + realFirst(p) + ', it\'s Julián 🏡 I made you a private page with homes I picked for you. Tap Love, Pass or Tour on each one and I\'ll take it from there: ' + url;
    if (!textOk && !email) return 'here\'s ' + who + '\'s page: ' + url + '\n\nI don\'t have a way to reach them (no Text OK and no email), so send it yourself.';
    const n = textOk ? addPending({personId: p.id, who: who, phone: phone, message: msg, at: Date.now()})
      : addPending({kind: 'email', personId: p.id, who: who, email: email, subject: isSeller ? 'Your home page' : 'Homes I picked for you', message: msg, at: Date.now()});
    return 'here\'s the ' + (textOk ? 'text' : 'email') + ':\n' + (textOk ? viaText(phone) : viaEmail(email)) + '\n\n"' + msg + '"\n\nWant me to send it? ' + yesHint(n);
  }
  return (pg.isNew ? 'made ' : 'here\'s ') + who + '\'s ' + (isSeller ? 'seller' : 'buyer') + ' page: ' + url + (isSeller
    ? '\n\nText me showing feedback or a market update for them and I\'ll put it on.' : '\n\nSend me listing links for them and I\'ll put the homes on it.');
}

// ---------- Deal parties (Nov 13): transaction coordinator + title company, entered PER DEAL at open escrow ----------
// Julián texts Shawna "TC for Lisa's deal is Jane Doe jane@x.com 702…" / "title for Lisa is First American, Maria …".
// Saved per client in DEAL_PARTIES_<personId> + a FUB note. "default TC is …" saves DEAL_TC_DEFAULT for every deal.
function dealParties(personId) {
  const props = PropertiesService.getScriptProperties(), o = JSON.parse(props.getProperty('DEAL_PARTIES_' + personId) || '{}');
  if (!o.tc) { const def = JSON.parse(props.getProperty('DEAL_TC_DEFAULT') || 'null'); if (def) o.tc = Object.assign({isDefault: true}, def); }
  return o;
}
function parseParty(text) {
  const t = String(text || ''), email = (t.match(/[^\s<>(),;]+@[^\s<>(),;]+\.[a-z]{2,}/i) || [''])[0];
  const phone = ((t.match(/\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4}/) || [''])[0]).replace(/\D/g, '');
  let name = (t.split(/\bis\b|:/i)[1] || '').replace(email, '').replace(/\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4}/, '').replace(/[,;]+/g, ' ').replace(/\s+/g, ' ').trim();
  return {name: name.slice(0, 80), email: email, phone: phone};
}
/** Drafts a heads-up email to the deal's TC and title (approval first). If none is on file, asks Julián who they are. */
function draftPartyHeadsUp(p, who, d, event) {
  const parties = dealParties(p.id), list = ['tc', 'title'].filter(k => parties[k] && parties[k].email);
  if (!list.length) { bossTextSafe('📂 ' + who + ' just ' + event + '. Who are the transaction coordinator and title company on this one? Text me like: "TC for ' + realFirst(p) + ' is Jane Doe jane@… 702…" and "title for ' + realFirst(p) + ' is …".'); return; }
  list.forEach(k => {
    const x = parties[k], first = String(x.name || '').split(' ')[0] || 'there';
    const body = 'Hi ' + first + ',\n\nQuick heads up: ' + who + (d && d.name ? ' (' + d.name + ')' : '') + ' ' + event + '. ' +
      (k === 'tc' ? 'Could you send me the timeline with every contingency date when you have it?' : 'Could you confirm you have the file open and send the wiring instructions to the client by phone confirmation only?') + '\n\nThank you,\nJulián';
    const n = addPending({kind: 'email', personId: p.id, who: x.name || k, email: x.email, subject: who + ': ' + event, message: body, at: Date.now()});
    bossTextSafe('📂 Heads up for ' + (k === 'tc' ? 'your TC ' : 'title ') + (x.name || '') + ' on ' + who + ':\n' + viaEmail(x.email) + '\n\n"' + body + '"\n\nWant me to send it? ' + yesHint(n));
  });
}

// Listing playbook (Nov 13, from Julián's Listing Checklist + Selling Process, old team/brand removed): when a card first
// enters Listing Prep, these become Follow Up Boss tasks for Julián, due over the first week (day = days after).
const LISTING_PLAYBOOK = [
  {day: 0, name: 'Listing paperwork: listing agreement, Duties Owed (sent by Shawna), SRPD, Consent to Act if needed, wire fraud, CIC/HOA request'},
  {day: 0, name: 'Order prelim / lien summary from title and pull the tax record'},
  {day: 1, name: 'Walk through staging and repairs with the seller (Shawna sent the prep list)'},
  {day: 2, name: 'Book photos (and video or drone if it fits the home)'},
  {day: 3, name: 'Order sign and lockbox; home warranty if offered'},
  {day: 4, name: 'Write the property description and pick the photo selects'},
  {day: 5, name: 'Enter in MLS (draft or Coming Soon); check Zillow and Realtor.com once live'},
  {day: 6, name: 'Just-listed marketing: Instagram reel + story, email to sphere, neighbor note, listing page on juliancrider.com'},
  {day: 7, name: 'Set the first open house and the showing instructions'}];
function createListingTasks(personId, dealName) {
  const props = PropertiesService.getScriptProperties(), k = 'LPLAY_' + personId + '_' + String(dealName || '').slice(0, 20);
  if (props.getProperty(k)) return; props.setProperty(k, '1');
  LISTING_PLAYBOOK.forEach(t => { try {
    fubFetch('tasks', {personId: personId, assignedUserId: 2, name: t.name + (dealName ? ' (' + dealName + ')' : ''), type: 'Follow Up',
      dueDate: Utilities.formatDate(new Date(Date.now() + t.day * 864e5), 'America/Los_Angeles', 'yyyy-MM-dd')});
  } catch (e) {} });
}

// Escrow timeline (Nov 13, from Julián's Amitree buyer/listing templates): FUB tasks for Julián dated from acceptance
// (a = days after the card entered escrow) and from the projected close date on the deal card (c = days before).
// Acceptance tasks are made once when escrow opens; closing tasks once a close date is on the card (Shawna asks for it).
const ESCROW_TASKS = {
  buyer: [
    {a: 0, name: 'Send the accepted contract to the TC, title and lender; confirm earnest money instructions by phone'},
    {a: 2, name: 'Confirm earnest money received by title'},
    {a: 3, name: 'Schedule the home inspection (and HOA documents to the buyer)'},
    {a: 7, name: 'Inspection review with the buyer; repair request if needed (check the contract date)'},
    {a: 10, name: 'Due diligence deadline (check the contract date)'},
    {a: 12, name: 'Confirm the appraisal is ordered'},
    {a: 21, name: 'Appraisal deadline (check the contract date)'},
    {c: 5, name: 'Loan approval / clear to close from the lender'},
    {c: 4, name: 'Utilities set up in the buyer\'s name (Shawna sends the list)'},
    {c: 2, name: 'Final walkthrough'},
    {c: 1, name: 'Signing: confirm time and place with title'},
    {c: 0, name: 'Closing: keys to the buyer, move the deal card to CLOSED'}],
  seller: [
    {a: 0, name: 'Open escrow: contract to the TC and title; order the HOA resale package'},
    {a: 2, name: 'Confirm the buyer\'s earnest money is in at title'},
    {a: 3, name: 'Disclosures and resale package delivered to the buyer\'s agent'},
    {a: 7, name: 'Inspection deadline (check the contract date)'},
    {a: 8, name: 'Respond to the repair request with the seller'},
    {a: 10, name: 'Due diligence deadline (check the contract date)'},
    {a: 12, name: 'Confirm the buyer\'s appraisal is ordered'},
    {c: 5, name: 'Check the buyer\'s loan approval with their agent'},
    {c: 2, name: 'Buyer\'s final walkthrough'},
    {c: 1, name: 'Seller signing: confirm time and place with title'},
    {c: 0, name: 'Closing: sign and lockbox off, move the deal card to CLOSED'}]};
function createEscrowTasks(d, personId, side, sinceTs, closeTs) {
  const props = PropertiesService.getScriptProperties(), key = 'ESCT_' + d.id, have = props.getProperty(key) || '';
  const day = ts => Utilities.formatDate(new Date(ts), 'America/Los_Angeles', 'yyyy-MM-dd');
  const make = list => list.forEach(t => { try {
    const ts = t.a != null ? sinceTs + t.a * 864e5 : closeTs - t.c * 864e5;
    fubFetch('tasks', {personId: personId, assignedUserId: 2, type: 'Follow Up', name: t.name + ' (' + (d.name || 'escrow') + ')', dueDate: day(Math.max(ts, Date.now()))});
  } catch (e) {} });
  if (have.indexOf('a') < 0) {
    make(ESCROW_TASKS[side].filter(t => t.a != null)); props.setProperty(key, have + 'a');
    if (!closeTs) bossTextSafe('📂 ' + (d.name || 'A deal') + ' is in escrow. What\'s the closing date? Put it on the deal card in Follow Up Boss (Projected close date) and I\'ll date the walkthrough, signing and closing reminders from it.');
  }
  if (closeTs && (props.getProperty(key) || '').indexOf('c') < 0) {
    make(ESCROW_TASKS[side].filter(t => t.c != null)); props.setProperty(key, (props.getProperty(key) || '') + 'c');
  }
}

// ---------- Every-21-days check-in texts (Nov 13, from his "text every 21 days" boards) ----------
// For Julián's own contacts who said yes to texts (tag Text OK) and aren't in a deal, a past client (they have their
// own loop), an agent, opted out or not interested: one short human text every 21 days, rotating through TOUCH21
// (homeowner wording for Likely Seller / neighbors). Skips anyone texted or texting in the last 14 days, or with other
// texts waiting in the Text Queue. Each morning the day's batch (max 15) goes to the Text Queue as "review" and Julián
// gets ONE approval; his yes sends them at 11am. Batches he doesn't approve expire and those people come up again later.
const TOUCH21 = {
  live: true, perDay: 5, every: 21, quietDays: 14,  // Dec 6: 5 a day (was 15) after the iMessage block
  general: [
    "Hey {first}, Julián here 👋🏾 Quick one. Is a move still on the radar for you, or has that changed?",
    "Hey {first}, saw a few homes come up that made me think of you. Would you be against me sending 2 or 3 over?",
    "Hey {first}, quick question. Are you still looking in the same area, or has the wish list changed?",
    "Hey {first}, no real estate today. Hope the week is treating you well 🙏🏾",
    "Hey {first}, Julián here. What would have to be true for this to feel like the right time to make a move?",
    "Hey {first}, rates move every week. Would it be a bad idea to send you what today's numbers look like for a payment you're comfortable with?",
    "Hey {first}, would it be crazy to grab 15 minutes and map out a plan, even if the move is a ways out? juliancrider.com/?book",
    "Hey {first}, if someone you know is thinking about a move, would you be against passing my number along? I'll take good care of them."],
  homeowner: [
    "Hey {first}, Julián here 🏡 Would it be crazy if I ran a fresh number on what your home is worth today? Takes me 10 minutes, no visit needed.",
    "Hey {first}, homes near you have been moving. Would you be against me sending a quick look at what sold nearby?",
    "Hey {first}, no real estate today. How's the house treating you?",
    "Hey {first}, quick one. Is selling anywhere on the radar in the next year, or not at all?",
    "Hey {first}, ever wonder what you'd walk away with if you sold? This takes a minute: juliancrider.com/?net",
    "Hey {first}, if anyone you know is thinking about selling, would it be a bad idea to pass my number along?"]};
// Dec 4 (Apple told Julián 702-498-2571 is blocked for iMessage, most likely from the volume of automated texts): every
// automatic outgoing text is paused (Text Queue incl. call recaps, blasts, 21-day check-ins, holidays, birthdays, open-house
// first texts, card catch-up). Queued rows just wait. Shawna's replies to people who text first, his own approved one-off texts
// and the "Send text" outbox to Julián are not paused. Settings tab OUTBOUND_TEXTS = on resumes.
const OUTBOUND_TEXTS_PAUSED = true;
function outboundTextsPaused() {
  const v = String(PropertiesService.getScriptProperties().getProperty('OUTBOUND_TEXTS') || '').toLowerCase();
  if (v === 'on') return false;
  if (v === 'off') return true;
  return OUTBOUND_TEXTS_PAUSED;
}
// Dec 6 (Julián: "21 days check ins and birthdays can be turned on"): each automatic text campaign has its own switch.
// t21 (21-day check-ins) and bday (birthdays) are back ON, small and spaced out, Text OK people only. holiday, blast,
// ohopt (open-house first texts) and card stay paused until texting moves to a registered service. Settings tab
// TEXTS_<KIND> = on/off overrides one campaign (e.g. TEXTS_HOLIDAY = on); OUTBOUND_TEXTS = on resumes everything.
const TEXT_CAMPAIGNS_ON = {t21: true, bday: true};
function campaignPaused(kind) {
  const v = String(PropertiesService.getScriptProperties().getProperty('TEXTS_' + kind.toUpperCase()) || '').toLowerCase();
  if (v === 'on') return false;
  if (v === 'off') return true;
  return TEXT_CAMPAIGNS_ON[kind] ? false : outboundTextsPaused();
}

// Dec 4 (Julián: "let's wait till iMessage is back on to use Shawna's texting feature at all"): ALL texting off. bbSendNow and
// bbPostAttachment send nothing (they throw / skip), Shawna's client replies become drafts (FUB note + task), and alerts to him
// go by email. Settings tab TEXTING = on turns it all back on (OUTBOUND_TEXTS = on separately resumes automatic sends).
// Dec 6 (Apple unblocked the number; Julián: "turn Shawna back on… let's make that not happen again and be smart about it"):
// texting is ON again, with three guards in bbSendNow (textGuard*): a daily cap (TEXT_DAILY_CAP clients, default 50;
// BOSS_DAILY_CAP texts to him, default 100 since Dec 8: the 2-in-a-row breaker guards failures; was 40), no resending to a client whose text shows "Not Delivered", and a breaker:
// 2 undelivered texts in a row (anyone; was 3 until Dec 8, his ask) → ALL texting stops for 6 h (TEXT_BREAKER_UNTIL), he gets one email + push.
// Automatic group sends stay paused (OUTBOUND_TEXTS); one-to-one queue rows (call recaps/thanks/call-backs, his scheduled texts) go.
const TEXTING_OFF = false;
function textingOff() {
  const pr = PropertiesService.getScriptProperties();
  if (Number(pr.getProperty('TEXT_BREAKER_UNTIL') || 0) > Date.now()) return true;
  const v = String(pr.getProperty('TEXTING') || '').toLowerCase();
  return v === 'on' ? false : v === 'off' ? true : TEXTING_OFF;
}
/** Dec 8 (Julián: "my model … the current large Groq model, everyone else the smaller one"): his commands and
 * everything written for him stay on the large model (BOSS_MODEL / GROQ_MODEL, gpt-oss-120b); texts Shawna writes to
 * clients and other people (client replies, Hey Shawna threads, new numbers, Instagram, 21-day check-ins) use
 * CLIENT_MODEL (default openai/gpt-oss-20b, its own Groq allowance). Settings tab CLIENT_MODEL overrides. */
function clientModel() { return PropertiesService.getScriptProperties().getProperty('CLIENT_MODEL') || 'openai/gpt-oss-20b'; }
/** Dec 8 (later, Julián: "the larger model should be mine… maybe the larger model for deep conversation and small model for
 * follow up"): a client's live conversation (they texted / DMed with a real question or more than a few words) gets the large
 * model; short "ok / sounds good"-type texts and automatic follow-ups (21-day check-ins, new-number name asks) stay small.
 * His allowance comes first: clients get at most CLIENT_BIG_MAX (default 40) large-model replies a day, then the small one. */
function convoModel(text) {
  const pr = PropertiesService.getScriptProperties(), t = String(text || '').trim();
  const deep = /\?/.test(t) || t.split(/\s+/).length >= 8;
  if (!deep) return clientModel();
  const day = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyyMMdd'), st = JSON.parse(pr.getProperty('CLIENT_BIG') || '{}');
  if (st.d !== day) { st.d = day; st.n = 0; }
  if (st.n >= Number(pr.getProperty('CLIENT_BIG_MAX') || 40)) return clientModel();
  st.n++; pr.setProperty('CLIENT_BIG', JSON.stringify(st));
  return pr.getProperty('BOSS_MODEL') || 'openai/gpt-oss-120b';
}
/** Daily cap: throws when today's limit for clients (or for texts to Julián) is used up. */
function textGuardCount(isBoss) {
  const pr = PropertiesService.getScriptProperties(), day = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyyMMdd');
  const st = JSON.parse(pr.getProperty('TEXT_DAY') || '{}');
  if (st.d !== day) { st.d = day; st.c = 0; st.b = 0; st.w = 0; }
  const k = isBoss ? 'b' : 'c', cap = Number(pr.getProperty(isBoss ? 'BOSS_DAILY_CAP' : 'TEXT_DAILY_CAP') || (isBoss ? 100 : 50));
  if (st[k] >= cap) {
    if (!st.w) { st.w = 1; pr.setProperty('TEXT_DAY', JSON.stringify(st));
      try { MailApp.sendEmail(NOTIFY_EMAIL, 'Shawna hit today\'s text limit', 'Shawna sent ' + st[k] + ' texts ' + (isBoss ? 'to you' : 'to clients') +
        ' today, the daily safety limit. More texts wait until tomorrow so Apple doesn\'t flag the number again. To raise it, add ' +
        (isBoss ? 'BOSS_DAILY_CAP' : 'TEXT_DAILY_CAP') + ' with a number in the sheet\'s Settings tab.'); } catch (e) {} }
    throw new Error('Daily text limit reached (' + cap + ')');
  }
  st[k]++; pr.setProperty('TEXT_DAY', JSON.stringify(st));
}
/** A text went through: reset the failure streak. */
function textGuardOk() { PropertiesService.getScriptProperties().deleteProperty('TEXT_FAILS_ROW'); }
/** A text showed "Not Delivered": 2 in a row → stop ALL texting 6 h and tell him by email + push (never by text). */
function textGuardFail(to) {
  const pr = PropertiesService.getScriptProperties(), n = Number(pr.getProperty('TEXT_FAILS_ROW') || 0) + 1;
  pr.setProperty('TEXT_FAILS_ROW', String(n));
  if (n < 2) return;
  pr.setProperty('TEXT_BREAKER_UNTIL', String(Date.now() + 6 * 36e5)); pr.deleteProperty('TEXT_FAILS_ROW');
  const msg = 'Safety stop: 2 texts in a row showed "Not Delivered" (last one to ' + to + '). Shawna stopped ALL texting for 6 hours ' +
    'so the business number doesn\'t get flagged by Apple again. Client texts become drafts in Follow Up Boss meanwhile.\n\n' +
    'Check the texting Mac: open Messages and see if texts are going out blue. If Apple blocked the number again, call Apple. ' +
    'To turn texting back on sooner, put TEXT_BREAKER_UNTIL with the value 0 in the sheet\'s Settings tab.';
  try { MailApp.sendEmail(NOTIFY_EMAIL, '⛔ Shawna stopped texting (safety stop)', msg); } catch (e) {}
  const topic = pr.getProperty('NTFY_TOPIC');
  if (topic) try { UrlFetchApp.fetch('https://ntfy.sh/' + topic, {method: 'post', payload: msg, headers: {Title: 'Shawna stopped texting'}, muteHttpExceptions: true}); } catch (e) {}
}
function assistantModeNow() {
  const m = (PropertiesService.getScriptProperties().getProperty('ASSISTANT_MODE') || 'draft').toLowerCase();
  return textingOff() && m !== 'off' ? 'draft' : m;
}

// Dec 6 (Julián: "asking ready to buy every 21 days could get annoying… you should be adding value in those messages: interest
// rates, how's the market, new listings, listings we sold and the price, the economy… look like the expert instead of 'are you
// ready yet'"). Each 21-day text is now a short expert update with ONE real fact, rotating per person: today's rates, a home the
// team just sold (area + price), the market this month, a home the team just listed, the bigger picture (economy). Facts come
// only from ratesText / teamInventory / webAnswer; the AI may not add numbers. No "are you ready", no pressure, no ask to buy;
// at most a soft "happy to send more". Nothing to share for a topic → the next topic; nothing at all → TOUCH21_VALUE_FALLBACK.
const T21_TOPICS = ['rates', 'sold', 'market', 'listing', 'world'];
const TOUCH21_VALUE_FALLBACK = [
  "Hey {first}, Julián here 👋🏾 Quick market note: winter is when the most serious buyers and sellers in Vegas are out, with less competition than spring. Happy to send you what that looks like in your area anytime.",
  "Hey {first}, Julián here. If a payment number would ever help you plan, I can send what today's rates look like on any price. No strings, just good to know."];
function t21Facts() {
  const f = {};
  try { f.rates = ratesText() || ''; } catch (e) {}
  try { const inv = teamInventory();
    // Dec 12 (Julián: a Dec 12 text called an Aug 18 sale "just sold"): only closings from the last 45 days count as news,
    // and the fact says how long ago it was. Team name never used (his personal brand): "my team".
    const c = (inv.closed || [])[0], cAge = c && c.date ? (Date.now() - new Date(c.date).getTime()) / 864e5 : NaN;
    if (c && cAge >= 0 && cAge <= 45) f.sold = 'My team closed a home in ' + (c.location || 'Las Vegas') + ' for ' + c.price +
      (c.list ? ' (list ' + c.list + (c.vs ? ', ' + c.vs : '') + ')' : '') + (c.dom ? ' after ' + c.dom + ' on market' : '') + ' on ' + c.date + ' (' + Math.round(cAge) + ' days ago).';
    const h = (inv.homes || []).filter(x => /active|coming|new/i.test(String(x.status || '')))[0];
    const mine = myListings().filter(x => /active|coming/i.test(x.status))[0];  // his own (from his Instagram / his texts) first
    if (mine) f.listing = 'I have a home ' + mine.status.toLowerCase() + ': ' + mine.address + (mine.notes ? '. ' + mine.notes.slice(0, 300) : '') + '. See it on my Instagram @juliancriderestates.';
    else if (h) f.listing = 'My team has a home ' + String(h.status || 'for sale').toLowerCase() + ' in ' + (h.location || 'Las Vegas') + ': ' + h.price + (h.meta ? ', ' + h.meta : '') + '.';
  } catch (e) {}
  try { f.market = webAnswer('Las Vegas and Henderson housing market this month: median price, inventory, days on market, with the source') || ''; } catch (e) {}
  try { f.world = webAnswer('This week in the US economy as it affects home buyers and sellers: Fed decision, inflation, jobs or mortgage rate news, with the source') || ''; } catch (e) {}
  return f;
}
/** His own listings (Listings tab: his texts "listing: …" / "coming soon: …", and his Instagram listing posts that Claude's
 *  daily social check files there). Newest first, Sold/Pending older than 30 days left out. */
function myListings() {
  try {
    const sh = getSS().getSheetByName('Listings'); if (!sh || sh.getLastRow() < 2) return [];
    return sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues().map(r => ({at: r[0] instanceof Date ? r[0].getTime() : new Date(r[0]).getTime() || 0,
      address: String(r[1] || '').trim(), status: String(r[2] || '').trim(), notes: String(r[3] || '').trim()}))
      .filter(x => x.address && !(/sold|pending/i.test(x.status) && Date.now() - x.at > 30 * 864e5)).sort((a, b) => b.at - a.at);
  } catch (e) { return []; }
}
/** One value text for a topic, written once per run and reused for everyone (with {first}). '' when there's nothing real to say. */
function t21Write(topic, homeowner, facts, memo) {
  const k = topic + (homeowner ? '_h' : '');
  if (k in memo) return memo[k];
  memo[k] = '';
  const fact = String(facts[topic] || '').trim(), key = PropertiesService.getScriptProperties().getProperty('GROQ_API_KEY');
  if (!fact || !key) return '';
  try {
    const r = JSON.parse(groqChat(key, clientModel(), [
      {role: 'system', content: 'Write ONE short text (under 300 characters) from Julián Crider, a Las Vegas and Henderson real estate agent, advisor and developer, ' +
        'to someone in his database' + (homeowner ? ' who owns a home here' : '') + '. It starts "Hey {first}," (keep {first} exactly). Its job is to add value and sound like the local expert: ' +
        'share the ONE fact below in plain words and say in a few words what it means for them. Use ONLY numbers that appear in the FACT; never add or round numbers into new ones, never invent a home, price or date. ' +
        'Do NOT ask if they are ready, still looking, or when they will buy or sell. No pressure, no "let\'s hop on a call". You may end with a soft offer like "Happy to send more if it\'s useful." ' +
        'Never say "just", "recently", "this week" or "new" unless the FACT says how recent it is and it is under 45 days. Say "my team" or "I", never a team name. ' +
        'Do not explain what the fact "shows" or "means" beyond plain arithmetic in the FACT (no guesses about what buyers value). ' +
        'At most one emoji. No dashes. Fair Housing safe. Return JSON: {"text": "..."} or {"text": ""} if the fact is too thin to be useful.'},
      {role: 'user', content: 'TOPIC: ' + topic + '\nFACT: ' + fact.slice(0, 1500)}], {maxTokens: 400})).text || '';
    let t = humanize(String(r)).trim();
    if (!/\{first\}/.test(t) || /ready to (buy|sell|move)|still looking|are you ready/i.test(t)) t = '';
    memo[k] = t;
  } catch (e) { console.log('21-day value text: ' + e.message); }
  return memo[k];
}
function runTouch21() {
  if (campaignPaused('t21')) return;
  if (!TOUCH21.live) return 0;
  const props = PropertiesService.getScriptProperties(), tz = 'America/Los_Angeles', now = Date.now();
  const today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd'), step = 't21-' + today.replace(/-/g, '');
  if (props.getProperty('T21_RUN') === today) return 0;
  props.setProperty('T21_RUN', today);
  const sh = ensureTab(getSS(), TEXT_QUEUE_TAB), last = sh.getLastRow();
  const rows = last > 1 ? sh.getRange(2, 1, last - 1, TEXT_QUEUE_TAB.headers.length).getValues() : [];
  const lastSent = {}, sentCount = {}, busy = {};
  rows.forEach((r, i) => {
    const [due, id, , st, status, , sent] = r, k = String(id);
    if (/^t21-/.test(st) && status === 'review' && st !== step) { sh.getRange(i + 2, 5).setValue('not approved'); return; }  // yesterday's batch he didn't OK
    if (/^t21-/.test(st) && status === 'sent') sentCount[k] = (sentCount[k] || 0) + 1;
    const t = sent instanceof Date ? sent.getTime() : 0;
    if (status === 'sent' && t) lastSent[k] = Math.max(lastSent[k] || 0, t);
    if (/^t21-/.test(st) && status === 'sent' && t) lastSent['t21_' + k] = Math.max(lastSent['t21_' + k] || 0, t);
    if (status === 'pending' || status === 'review') busy[k] = 1;  // other texts already lined up for them
  });
  const recentLog = {}; try { JSON.parse(props.getProperty('TEXT_LOG') || '[]').forEach(x => { if (now - x.at < TOUCH21.quietDays * 864e5) recentLog[String(x.phone || '').replace(/\D/g, '').slice(-10)] = 1; }); } catch (e) {}
  const me = Number(props.getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id;
  const list = [];
  for (let off = 0; off < 2000; off += 100) {
    const page = fubFetch('people?limit=100&offset=' + off + '&tags=' + encodeURIComponent('Text OK') + '&fields=id,name,firstName,lastName,tags,stage,assignedUserId,phones,created', null, 'get').people || [];
    list.push(...page); if (page.length < 100) break;
  }
  const NO_TAGS = /^(text opt-out|unsubscribed|not interested|deceased|pause|has agent|no shawna|agent|partner|referral partner|past client|vip|not dnc checked|do not contact|bounced elsewhere|bought elsewhere)$/i;
  const due = list.filter(p => {
    const k = String(p.id), tags = p.tags || [];
    if (p.assignedUserId && p.assignedUserId !== me) return false;
    if (tags.some(t => NO_TAGS.test(t)) || isTestPerson(p) || !realFirst(p)) return false;
    if (/trash|active client|pending|under contract|closed|past client/i.test(String(p.stage || ''))) return false;
    const replied = props.getProperty('BB_TASK_' + p.id);  // date they last texted in
    if (busy[k] || (replied && now - new Date(replied + 'T12:00:00').getTime() < TOUCH21.quietDays * 864e5)) return false;
    if (now - new Date(p.created || 0).getTime() < TOUCH21.every * 864e5) return false;  // brand new: their welcome texts handle it
    if (lastSent[k] && now - lastSent[k] < TOUCH21.quietDays * 864e5) return false;
    if (lastSent['t21_' + k] && now - lastSent['t21_' + k] < TOUCH21.every * 864e5) return false;
    const ph = String(((p.phones || [])[0] || {}).value || '').replace(/\D/g, '').slice(-10);
    if (!ph || recentLog[ph] || isOwnNumber(ph)) return false;
    return true;
  }).sort((a, b) => (lastSent['t21_' + a.id] || 0) - (lastSent['t21_' + b.id] || 0)).slice(0, TOUCH21.perDay);
  if (!due.length) return 0;
  const at = Utilities.parseDate(today + ' 11:00', tz, 'yyyy-MM-dd HH:mm');
  const sendAt = at.getTime() > now ? at : new Date(now + 30 * 6e4);
  let sample = '';
  const facts = t21Facts(), memo = {};
  due.forEach(p => {
    const home = (p.tags || []).some(t => /likely seller|open house neighbor|farm|homeowner/i.test(t)), n0 = sentCount[String(p.id)] || 0;
    let tpl = '';
    for (let j = 0; j < T21_TOPICS.length && !tpl; j++) tpl = t21Write(T21_TOPICS[(n0 + j) % T21_TOPICS.length], home, facts, memo);
    if (!tpl) tpl = TOUCH21_VALUE_FALLBACK[n0 % TOUCH21_VALUE_FALLBACK.length];
    const msg = tpl.replace(/\{first\}/g, realFirst(p));
    if (!sample) sample = msg;
    sh.appendRow([sendAt, p.id, cell(p.name || realFirst(p)), step, autoMode() ? 'pending' : 'review', 0, '', cell(msg)]);
  });
  const when = at.getTime() > now ? 'today at 11am' : 'in about 30 minutes';
  if (autoMode()) {
    autoNote(step, '21-day check-ins');
    // Dec 6 (Julián: "no need to let me know you're following up, just send those"): no heads-up text any more.
    if (false) bossTextSafe('💬 Heads up: your 21-day check-ins go to ' + due.length + ' ' + (due.length === 1 ? 'person' : 'people') + ' ' + when + ' (' + due.slice(0, 4).map(p => realFirst(p)).join(', ') + (due.length > 4 ? '…' : '') + '). Like:\n\n"' + sample + '"\n\nSay "hold" if you want me to stop them.');
    return due.length;
  }
  const n = addPending({kind: 'holiday', step: step, label: '21-day check-in', count: due.length, when: when, at: now});
  bossTextSafe('💬 Your 21-day check-ins: ' + due.length + ' ' + (due.length === 1 ? 'person' : 'people') + ' today (' +
    due.slice(0, 4).map(p => realFirst(p)).join(', ') + (due.length > 4 ? '…' : '') + '). Like:\n\n"' + sample + '"\n\nWant me to send them ' + when + '? ' + yesHint(n));
  return due.length;
}

// ---------- Auto mode (Nov 13, Julián: "I want to get to the point where I'm not approving things") ----------
// AUTO_SEND (default on): the recurring campaigns (21-day check-ins, Free in Vegas, birthday months, holidays, picks from his
// Free in Vegas sources) and the deal-flow messages go out on their own. Shawna sends ONE heads-up text first; "hold"
// (or "hold Lisa", "hold the check-ins") stops anything still waiting. Deal-flow messages wait AUTO_DELAY_H (default 2) hours
// after the heads-up. Still asked first: his own one-off requests, email replies, deal moves, TC/title emails.
// AUTO_SEND=off in the Settings tab brings back the approvals.
function autoMode() { return PropertiesService.getScriptProperties().getProperty('AUTO_SEND') !== 'off'; }
function autoNote(step, label, personId, who) {
  const props = PropertiesService.getScriptProperties();
  const list = JSON.parse(props.getProperty('AUTO_LAST') || '[]').filter(x => Date.now() - x.at < 2 * 864e5);
  list.push({step: step, label: label, personId: personId || '', who: who || '', at: Date.now()});
  props.setProperty('AUTO_LAST', JSON.stringify(list.slice(-30)));
}
/** "hold" / "hold Lisa" / "hold the check-ins": automatic texts and emails still waiting in the Text Queue are held. */
function holdAuto(text) {
  const props = PropertiesService.getScriptProperties(), t = String(text || '').toLowerCase();
  const recent = JSON.parse(props.getProperty('AUTO_LAST') || '[]').filter(x => Date.now() - x.at < 2 * 864e5);
  const named = recent.filter(x => (x.who && t.indexOf(String(x.who).split(' ')[0].toLowerCase()) >= 0) ||
    (/check.?in|21/.test(t) && /^t21-/.test(x.step)) || (/free/.test(t) && /^free-/.test(x.step)) || (/birthday|bday/.test(t) && /^bday-/.test(x.step)) || (/holiday/.test(t) && /^holiday-/.test(x.step)) || (/memo|market/.test(t) && /^memo-/.test(x.step)) || (/open.?house/.test(t) && /^ohopt-/.test(x.step)));
  const pick = named.length ? named : recent.slice(-1);
  if (!pick.length) return 'nothing automatic is waiting to go out right now.';
  const sh = getSS().getSheetByName(TEXT_QUEUE_TAB.name); let n = 0;
  if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues().forEach((r, i) => {
    if (r[4] === 'pending' && pick.some(x => x.step === r[3] && (!x.personId || String(x.personId) === String(r[1])))) { sh.getRange(i + 2, 5).setValue('held'); n++; }
  });
  return n ? 'held ✋ ' + n + ' ' + (n === 1 ? 'message' : 'messages') + ' (' + pick.map(x => x.who || x.label).join(', ') + '). Nothing went out. To send later, change "held" to "pending" in the Text Queue tab.'
    : 'those already went out, so there was nothing left to hold.';
}

// ---------- Free in Vegas (Nov 13) ----------
// A free list people join at juliancrider.com/?free (or by texting FREE). Julián adds things he has checked by texting
// Shawna "free: <what, where, when, link>" (saved in the "Free in Vegas" tab, Verified = Y because he sent it; rows he
// types in the tab need Y too). Thursdays, up to 3 verified unsent items become one text to subscribers (tag Free in
// Vegas + Text OK), held as "review" for his single yes (goes out at noon). On the 1st of each month, subscribers whose
// birthday month it is (tag "Bday <Month>") get a happy-birthday-month text, same approval. Nothing is made up.
const FREE_TAB = {name: 'Free in Vegas', color: '#F4B400', headers: ['Added', 'What', 'Link', 'Verified (Y)', 'Sent', 'Source', 'Kind']};
function freeTab() {
  const sh = ensureTab(getSS(), FREE_TAB);
  if (!sh.getRange(1, 6).getValue()) sh.getRange(1, 6, 1, 2).setValues([['Source', 'Kind']]);  // tabs made before Nov 13 had 5 columns
  return sh;
}
// Sources Julián gave (Nov 13). Shawna reads them, proposes picks, and nothing is listed until he says yes.
// Instagram accounts (e.g. @secretlasvegas_smn) can't be read automatically: he texts Shawna "free: <post link>".
const FREE_SOURCES = {
  food: {name: 'Deals Finders (free food days)', url: 'https://dealsfinders.com/free-food-days/'},
  bday: {name: 'Freebl (birthday freebies)', url: 'https://freebl.co/'}};
function sourceText(url, near) {
  try {
    const res = UrlFetchApp.fetch(url, {muteHttpExceptions: true, followRedirects: true, headers: {'User-Agent': 'Mozilla/5.0 (Macintosh) Safari/605'}});
    if (res.getResponseCode() >= 300) return '';
    const t = res.getContentText().slice(0, 900000).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<\/(p|li|h\d|tr|div)>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#8217;|&#39;|&rsquo;/g, "'").replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n');
    const i = near ? t.search(new RegExp(near, 'i')) : -1;
    return t.slice(Math.max(0, i), Math.max(0, i) + 14000);
  } catch (e) { return ''; }
}
/** Reads a source, asks the AI for picks that are really on the page, adds them UNVERIFIED and asks Julián once. */
function findFreePicks(kind) {
  const src = FREE_SOURCES[kind], props = PropertiesService.getScriptProperties(), tz = 'America/Los_Angeles', now = new Date();
  const month = Utilities.formatDate(kind === 'bday' ? new Date(now.getTime() + 10 * 864e5) : now, tz, 'MMMM');
  const text = sourceText(src.url, kind === 'food' ? month : ''); if (text.length < 300) return 0;
  const from = Utilities.formatDate(now, tz, 'MMMM d, yyyy'), to = Utilities.formatDate(new Date(now.getTime() + 9 * 864e5), tz, 'MMMM d, yyyy');
  const ask = kind === 'food'
    ? 'List free food deals on this page that happen between ' + from + ' and ' + to + ' at businesses that have locations in Las Vegas (national chains are fine).'
    : 'List birthday freebies on this page from businesses that have locations in Las Vegas (national chains are fine). Include what you must do to get it (app, rewards signup).';
  let out = {items: []};
  try {
    out = JSON.parse(groqChat(props.getProperty('GROQ_API_KEY'), props.getProperty('GROQ_MODEL') || ASSISTANT.model, [
      {role: 'system', content: 'You extract facts from a web page. Use ONLY what the page text says; never add offers, dates or businesses that are not in it. If unsure, leave it out. Reply as JSON {"items":[{"what":"business: offer, date or requirement, under 140 characters"}]}, at most 6 items.'},
      {role: 'user', content: ask + '\n\nPAGE TEXT:\n' + text}], {maxTokens: 700}));
  } catch (e) { console.log('Free picks: ' + e.message); return 0; }
  const sh = freeTab(), have = sh.getLastRow() > 1 ? sh.getRange(2, 2, sh.getLastRow() - 1, 1).getValues().map(r => String(r[0]).toLowerCase()) : [];
  const picks = (out.items || []).map(x => String(x.what || '').trim().slice(0, 160)).filter(w => w && have.indexOf(w.toLowerCase()) < 0).slice(0, 6);
  if (!picks.length) return 0;
  const auto = autoMode();
  const rows = picks.map(w => { sh.appendRow([new Date(), cell(w), src.url, auto ? 'Y' : '', '', src.name, kind === 'bday' ? 'birthday' : 'free']); return {row: sh.getLastRow(), what: w}; });
  if (auto) { bossTextSafe((kind === 'bday' ? '🎂 Added these birthday freebies from Freebl:' : '🎉 Added these Free in Vegas picks from Deals Finders:') + '\n\n' + picks.map(w => '• ' + w).join('\n') + '\n\nDelete any you don\'t like in the Free in Vegas tab.'); return rows.length; }
  const n = addPending({kind: 'freepicks', rows: rows, label: kind === 'bday' ? 'birthday freebies' : 'Free in Vegas picks', count: rows.length, at: Date.now()});
  bossTextSafe((kind === 'bday' ? '🎂 Birthday freebies I found on Freebl:' : '🎉 Possible Free in Vegas picks from Deals Finders:') + '\n\n' + picks.map(w => '• ' + w).join('\n') +
    '\n\nThey\'re in the Free in Vegas tab, not on the list yet. Want me to add them? ' + yesHint(n));
  return rows.length;
}
function addFreeItem(text) {
  const t = String(text || '').trim(); if (!t) return 'what\'s the free thing? Send what, where and when.';
  const link = (t.match(/https?:\/\/\S+/) || [''])[0];
  let what = t.replace(link, '').replace(/\s+/g, ' ').trim();
  if (what.length < 8 && link) { const m = pageMeta(link); what = String(m.details || m.title || what).replace(/^[\d,.KkMm]+ likes?, [\d,.KkMm]+ comments? - [^:]+:\s*/i, '').replace(/^["“]|["”]$/g, '').slice(0, 200).trim(); }
  if (!what) return 'I couldn\'t read that post. Send me what it is, where and when.';
  freeTab().appendRow([new Date(), cell(what), link, 'Y', '', /instagram\.com/.test(link) ? 'Instagram' : 'Julián', /birthday/i.test(what) ? 'birthday' : 'free']);
  return 'added to Free in Vegas: ' + what + '. It goes in the next Thursday text (with your OK) and on juliancrider.com/?free. ✅';
}
function freeItems(max) {
  const sh = getSS().getSheetByName(FREE_TAB.name); if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, Math.max(5, sh.getLastColumn())).getValues().map(r => r.concat(['', '']))
    .filter(r => /^y/i.test(String(r[3])) && r[1]).reverse().slice(0, max || 30)
    .map(r => ({added: r[0] instanceof Date ? r[0].toISOString() : '', what: String(r[1]), link: String(r[2] || ''), kind: String(r[6] || 'free')}));
}
function freeSubscribers(extraTag) {
  const me = Number(PropertiesService.getScriptProperties().getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id, out = [];
  for (let off = 0; off < 2000; off += 100) {
    const page = fubFetch('people?limit=100&offset=' + off + '&tags=' + encodeURIComponent(extraTag || 'Free in Vegas') + '&fields=id,name,firstName,lastName,tags,assignedUserId,phones', null, 'get').people || [];
    out.push(...page); if (page.length < 100) break;
  }
  return out.filter(p => (!p.assignedUserId || p.assignedUserId === me) && (p.tags || []).indexOf('Text OK') >= 0 &&
    !(p.tags || []).some(t => /^(text opt-out|deceased|unsubscribed|do not contact)$/i.test(t)) && !isTestPerson(p) && realFirst(p));
}
// Turned off Nov 13 (Julián: not valuable for his luxury relocation buyers). FREE_LIVE true brings it back.
const FREE_LIVE = false;
function runFreeVegas() {
  if (!FREE_LIVE) return;
  const props = PropertiesService.getScriptProperties(), tz = 'America/Los_Angeles', now = new Date();
  const today = Utilities.formatDate(now, tz, 'yyyy-MM-dd'), dow = Utilities.formatDate(now, tz, 'u'), dom = Utilities.formatDate(now, tz, 'd');
  const q = ensureTab(getSS(), TEXT_QUEUE_TAB), noon = Utilities.parseDate(today + ' 12:00', tz, 'yyyy-MM-dd HH:mm');
  const sendAt = noon > now ? noon : new Date(now.getTime() + 30 * 6e4), when = noon > now ? 'today at noon' : 'in about 30 minutes';
  if (dow === '3' && props.getProperty('FREE_FIND') !== today) { props.setProperty('FREE_FIND', today); try { findFreePicks('food'); } catch (e) { console.log('Free finder: ' + e.message); } }
  if (dom === '25' && props.getProperty('BDAY_FIND') !== today) { props.setProperty('BDAY_FIND', today); try { findFreePicks('bday'); } catch (e) { console.log('Birthday finder: ' + e.message); } }
  if (dow === '4' && props.getProperty('FREE_RUN') !== today) {  // Thursday: the weekend list
    props.setProperty('FREE_RUN', today);
    const sh = freeTab(), rows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, FREE_TAB.headers.length).getValues() : [];
    const pick = rows.map((r, i) => ({r: r, row: i + 2})).filter(x => /^y/i.test(String(x.r[3])) && x.r[1] && !x.r[4] && x.r[6] !== 'birthday').slice(0, 3);
    const subs = pick.length ? freeSubscribers() : [];
    if (pick.length && subs.length) {
      const body = pick.map(x => '• ' + x.r[1] + (x.r[2] ? ' ' + x.r[2] : '')).join('\n'), step = 'free-' + today.replace(/-/g, '');
      subs.forEach(p => q.appendRow([sendAt, p.id, cell(p.name || realFirst(p)), step, autoMode() ? 'pending' : 'review', 0, '', cell('Hey ' + realFirst(p) + ', Free in Vegas this week 🎉\n\n' + body + '\n\nMore: juliancrider.com/?free')]));
      pick.forEach(x => sh.getRange(x.row, 5).setValue(today));
      if (autoMode()) { autoNote(step, 'Free in Vegas'); bossTextSafe('🎉 Heads up: Free in Vegas goes to ' + subs.length + ' ' + (subs.length === 1 ? 'person' : 'people') + ' ' + when + ':\n\n' + body + '\n\nSay "hold" to stop it.'); }
      else {
        const n = addPending({kind: 'holiday', step: step, label: 'Free in Vegas', count: subs.length, when: when, at: Date.now()});
      bossTextSafe('🎉 Free in Vegas is ready for ' + subs.length + ' ' + (subs.length === 1 ? 'person' : 'people') + ':\n\n' + body + '\n\nWant me to send it ' + when + '? ' + yesHint(n));
      }
    }
  }
  if (dom === '1' && props.getProperty('BDAY_RUN') !== today) {  // 1st of the month: birthday-month texts
    props.setProperty('BDAY_RUN', today);
    const month = Utilities.formatDate(now, tz, 'MMMM'), subs = freeSubscribers('Bday ' + month);
    if (subs.length) {
      const step = 'bday-' + today.replace(/-/g, '');
      const gifts = freeItems(40).filter(x => x.kind === 'birthday').slice(0, 3).map(x => '• ' + x.what).join('\n');
      subs.forEach(p => q.appendRow([sendAt, p.id, cell(p.name || realFirst(p)), step, autoMode() ? 'pending' : 'review', 0, '', cell('Happy birthday month, ' + realFirst(p) + '! 🎂 Hope it\'s a great one.' + (gifts ? ' A few birthday freebies around town:\n\n' + gifts + '\n\nMore: juliancrider.com/?free' : '') + ' Julián')]));
      if (autoMode()) { autoNote(step, 'birthday texts'); bossTextSafe('🎂 Heads up: ' + subs.length + ' of your Free in Vegas people get a "Happy birthday month" text ' + when + ' (' + subs.slice(0, 4).map(p => realFirst(p)).join(', ') + '). Say "hold" to stop them.'); return; }
      const n = addPending({kind: 'holiday', step: step, label: 'birthday month', count: subs.length, when: when, at: Date.now()});
      bossTextSafe('🎂 ' + subs.length + ' of your Free in Vegas people have a birthday this month (' + subs.slice(0, 4).map(p => realFirst(p)).join(', ') + '). Want me to text them "Happy birthday month" ' + when + '? ' + yesHint(n));
    }
  }
}

// ---------- VIP / sphere holiday texts (Nov 13, from Julián's VIP board) ----------
// The day before each holiday (after 10am), Shawna writes the texts for past clients and contacts tagged VIP who have
// Text OK, puts them in the Text Queue as "review" (editable) and asks Julián once. His yes releases them for 10am on the
// day. Mother's/Father's Day are left out (we don't know who is a parent). Max 80 per holiday.
const HOLIDAYS = [
  {key: 'newyear', label: 'New Year', email: true, date: y => new Date(y, 0, 1), text: "Happy New Year, {first}! 🎉 Wishing you and yours a great {year}. Julián"},
  {key: 'valentine', label: "Valentine's Day", date: y => new Date(y, 1, 14), text: "Happy Valentine's Day, {first} ❤️ Hope your day is full of the people you love. Julián"},
  {key: 'july4', label: '4th of July', date: y => new Date(y, 6, 4), text: "Happy 4th of July, {first}! 🇺🇸 Stay cool out there. Julián"},
  {key: 'labor', label: 'Labor Day', date: y => { const d = new Date(y, 8, 1); while (d.getDay() !== 1) d.setDate(d.getDate() + 1); return d; }, text: "Happy Labor Day, {first}! Hope you get a real day off. Julián"},
  {key: 'thanks', label: 'Thanksgiving', date: y => { const d = new Date(y, 10, 1); while (d.getDay() !== 4) d.setDate(d.getDate() + 1); d.setDate(d.getDate() + 21); return d; }, text: "Happy Thanksgiving, {first} 🦃 I'm grateful for you. Julián"}];
function prepareHolidayTexts() {
  if (campaignPaused('holiday')) return;  // Dec 4: Apple blocked the business number for iMessage
  const props = PropertiesService.getScriptProperties(), tz = 'America/Los_Angeles', now = new Date();
  if (Number(Utilities.formatDate(now, tz, 'H')) < 10) return;
  const tomorrow = Utilities.formatDate(new Date(now.getTime() + 864e5), tz, 'yyyy-MM-dd'), y = Number(tomorrow.slice(0, 4));
  const h = HOLIDAYS.filter(x => Utilities.formatDate(x.date(y), tz, 'yyyy-MM-dd') === tomorrow)[0];
  // Dec 6 (Julián: "switch new years to email"): email: true holidays go out as an email blast (BLASTS), never as texts.
  if (!h || h.email || props.getProperty('HOLIDAY_' + h.key + '_' + y)) return;
  props.setProperty('HOLIDAY_' + h.key + '_' + y, '1');
  const me = Number(props.getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id, seen = {}, list = [];
  ['VIP', 'past client', 'Past Client'].forEach(t => { try {
    (fubFetch('people?limit=100&tags=' + encodeURIComponent(t) + '&fields=id,name,firstName,lastName,tags,stage,assignedUserId', null, 'get').people || []).forEach(p => { if (!seen[p.id]) { seen[p.id] = 1; list.push(p); } });
  } catch (e) {} });
  try { (fubFetch('people?limit=100&stage=' + encodeURIComponent('Past Client') + '&fields=id,name,firstName,lastName,tags,stage,assignedUserId', null, 'get').people || []).forEach(p => { if (!seen[p.id]) { seen[p.id] = 1; list.push(p); } }); } catch (e) {}
  const member = p => (p.tags || []).some(t => /^(vip|past client)$/i.test(t)) || /past client/i.test(String(p.stage || ''));  // never anyone else
  const ok = list.filter(p => member(p) && (!p.assignedUserId || p.assignedUserId === me) && (p.tags || []).indexOf('Text OK') >= 0 &&
    !['Text Opt-Out', 'Deceased', 'Pause', 'Unsubscribed', 'Do Not Contact'].some(t => (p.tags || []).indexOf(t) >= 0) && realFirst(p)).slice(0, 80);
  if (!ok.length) return;
  const due = Utilities.parseDate(tomorrow + ' 10:00', tz, 'yyyy-MM-dd HH:mm'), sh = ensureTab(getSS(), TEXT_QUEUE_TAB), step = 'holiday-' + h.key + '-' + y;
  ok.forEach(p => sh.appendRow([due, p.id, cell(p.name || realFirst(p)), step, autoMode() ? 'pending' : 'review', 0, '', cell(h.text.replace('{first}', realFirst(p)).replace('{year}', String(y)))]));
  if (autoMode()) { autoNote(step, h.label + ' texts'); bossTextSafe('🎉 Heads up: ' + h.label + ' is tomorrow. ' + ok.length + ' past clients and VIPs get this at 10am:\n\n"' + h.text.replace('{first}', realFirst(ok[0])).replace('{year}', String(y)) + '"\n\nSay "hold" to stop them.'); return; }
  const n = addPending({kind: 'holiday', step: step, label: h.label, count: ok.length, when: 'tomorrow at 10am', at: Date.now()});
  bossTextSafe('🎉 ' + h.label + ' is tomorrow. I wrote a text for ' + ok.length + ' past clients and VIPs, like:\n\n"' + h.text.replace('{first}', realFirst(ok[0])).replace('{year}', String(y)) +
    '"\n\nWant me to send them tomorrow at 10am? ' + yesHint(n));
}

// ---------- Monthly market voice memo (Nov 14) ----------
// Julián's own voice (never Shawna's AI voice to clients: FCC treats AI voices in calls/texts as artificial voice).
// First Tuesday of each month, 9am+: Shawna texts him a ~45-second, 3-point script built only from today's rate averages
// and a web answer (no invented numbers). He records it in Voice Memos and texts the audio to the business line (or says
// "market memo" first). The audio is saved to Drive and queued in the Text Queue (step memo-YYYYMM) for his Text OK
// contacts, 2 hours later (or 11am, whichever is later), with one heads-up; "hold" / "hold the memo" stops it.
// Texting "market memo" any time gets a fresh script and opens the 30-minute window for the recording.
const MEMO = {waitDays: 7, delayH: 2, max: 150};
function memoScriptText() {
  const props = PropertiesService.getScriptProperties(), key = props.getProperty('GROQ_API_KEY');
  const month = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'MMMM');
  const facts = [ratesText(), webAnswer('Las Vegas and Henderson housing market this month: median price, inventory, days on market, latest numbers and source')].filter(Boolean).join('\n');
  let script = '';
  try {
    script = String(groqChat(key, props.getProperty('GROQ_MODEL') || ASSISTANT.model, [
      {role: 'system', content: 'Write a 45-second voice memo script (about 110 words) for Julián Crider, a Las Vegas / Henderson Realtor, to record in his own voice for his clients. ' +
        'Warm, human, plain words, like a friend who knows the market. Open with "Hey, it\'s Julián" and a quick ' + month + ' market update. Exactly 3 points, then one ' +
        'no-oriented question (e.g. "Would it be a bad idea to text me back if you want the numbers for your neighborhood?"). Use ONLY numbers from FACTS; if a number is not there, ' +
        'say it without a number. No promises, no predictions, nothing about who should live where (Fair Housing). Answer as JSON only: {"script": "<the script, plain text>"}'},
      {role: 'user', content: 'FACTS:\n' + (facts || '(none today: keep it general)')}], {maxTokens: 600}));
    script = String((JSON.parse(script) || {}).script || '').trim();
  } catch (e) { script = ''; }
  CacheService.getScriptCache().put('MEMO_NEXT', '1', 1800);
  props.setProperty('MEMO_WAIT', String(Date.now()));
  return '🎙️ Your ' + month + ' market memo script:\n\n' + (script || '(I couldn\'t write it right now. Say 3 things you\'re seeing in the market and ask them one question.)') +
    '\n\nRecord it in Voice Memos (about 45 seconds), then share it here. It goes to your Text OK contacts 2 hours after you send it, and I\'ll tell you who.' +
    (facts ? '\n\nWhere the numbers come from:\n\n' + facts.slice(0, 600) : '');
}
/** Hourly hook: first Tuesday of the month, 9am or later, once a month. */
function monthlyMarketMemo() {
  const props = PropertiesService.getScriptProperties(), tz = 'America/Los_Angeles', now = new Date();
  if (Utilities.formatDate(now, tz, 'u') !== '2' || Number(Utilities.formatDate(now, tz, 'd')) > 7 || Number(Utilities.formatDate(now, tz, 'H')) < 9) return;
  const k = 'MEMO_RUN_' + Utilities.formatDate(now, tz, 'yyyyMM');
  if (props.getProperty(k) || props.getProperty('MARKET_MEMO') === 'off') return;
  props.setProperty(k, '1');
  bossTextSafe(memoScriptText());
}
/** Is this audio from Julián his market memo? "market memo" said first (30 min), spoken at the start, or a long
 *  recording in the week after the script. */
function isMarketMemo(att, heard) {
  const props = PropertiesService.getScriptProperties(), waiting = Date.now() - Number(props.getProperty('MEMO_WAIT') || 0) < MEMO.waitDays * 864e5;
  if (/^call/i.test(String(att.transferName || ''))) return false;
  if (CacheService.getScriptCache().get('MEMO_NEXT')) return true;
  if (/^\W*(market (memo|update)|memo)\b/i.test(heard || '') && waiting) return true;
  return waiting && String(heard || '').length > 250 && String(heard || '').length < 1500 && /\bmarket\b|\brates?\b|\bprices?\b|\binventory\b/i.test(heard || '');
}
/** Saves the recording to Drive and queues it for his Text OK contacts. Returns what to tell him. */
function queueMarketMemo(att, heard) {
  const props = PropertiesService.getScriptProperties(), tz = 'America/Los_Angeles', now = new Date();
  const url = props.getProperty('BB_URL').replace(/\/+$/, '') + '/api/v1/attachment/' + encodeURIComponent(att.guid) + '/download?password=' + encodeURIComponent(props.getProperty('BB_PASSWORD'));
  const res = UrlFetchApp.fetch(url, {muteHttpExceptions: true});
  if (res.getResponseCode() >= 300) throw new Error('download ' + res.getResponseCode());
  const ext = (String(att.transferName || '').match(/\.(\w+)$/) || [, 'm4a'])[1];
  const file = DriveApp.createFile(res.getBlob().setName('Market memo ' + Utilities.formatDate(now, tz, 'yyyy-MM') + '.' + ext));
  CacheService.getScriptCache().remove('MEMO_NEXT'); props.deleteProperty('MEMO_WAIT');
  const people = freeSubscribers('Text OK').filter(p => !(p.tags || []).some(t => /^(not interested|has agent|pause|agent|partner)$/i.test(t))).slice(0, MEMO.max);
  if (!people.length) return '🎙️ Got your memo (saved in Drive as "' + file.getName() + '"), but nobody has Text OK yet, so nothing was queued.';
  const eleven = Utilities.parseDate(Utilities.formatDate(now, tz, 'yyyy-MM-dd') + ' 11:00', tz, 'yyyy-MM-dd HH:mm');
  let due = new Date(Math.max(eleven.getTime(), now.getTime() + MEMO.delayH * 36e5));
  if (Number(Utilities.formatDate(due, tz, 'H')) >= 20) due = Utilities.parseDate(Utilities.formatDate(new Date(now.getTime() + 864e5), tz, 'yyyy-MM-dd') + ' 11:00', tz, 'yyyy-MM-dd HH:mm');
  const step = 'memo-' + Utilities.formatDate(now, tz, 'yyyyMMdd'), sh = ensureTab(getSS(), TEXT_QUEUE_TAB);
  people.forEach(p => sh.appendRow([due, p.id, cell(p.name || realFirst(p)), step, 'pending', 0, '', cell('Hey ' + realFirst(p) + ', quick market update for you 🎙️ || [file: ' + file.getId() + ']')]));
  autoNote(step, 'market memo');
  return '🎙️ Got your market memo. 📱 TEXT from your business line 702-498-2571 to ' + people.length + ' Text OK ' + (people.length === 1 ? 'contact' : 'contacts') +
    ' (' + people.slice(0, 6).map(p => realFirst(p)).join(', ') + (people.length > 6 ? '…' : '') + ') ' + Utilities.formatDate(due, tz, "EEEE 'at' h:mm a") +
    ':\n\n"Hey {first}, quick market update for you 🎙️" + your recording\n\nSay "hold the memo" to stop it.' + (heard ? '\n\nWhat I heard: "' + heard.slice(0, 300) + (heard.length > 300 ? '…' : '') + '"' : '');
}

// ---------- Listing pages (Nov 14) ----------
// juliancrider.com/?home=<token>: a finished listing for a listing appointment (like ListingCraft). Julián texts Shawna
// "listing page <address>, 4 bed 3 bath, pool, price 1.2-1.3M" → public records + his details → MLS copy, Zillow story and
// Instagram caption (Groq, only facts given, Fair Housing safe). Photos he texts next (6 h) go on the page, enhanced by
// Google Gemini to a Phase One medium-format look (GEMINI_API_KEY, GEMINI_IMAGE_MODEL) unless he says "original".
// Originals are always kept in Drive "Listing Photos"; "use original photos" / "use enhanced photos" switches the page.
const HOME_TAB = {name: 'Listing Pages', color: '#B8860B', headers: ['Page', 'Address', 'Parcel', 'Facts', 'Price', 'Photos', 'MLS', 'Portal', 'Instagram', 'Use originals', 'Updated']};
const ENHANCE_PROMPT = 'Edit this real estate photo so it looks like it was shot on a Phase One XC IQ4 150MP medium format camera by a top architectural photographer: ' +
  'wide dynamic range (open, detailed shadows and recovered highlights), true to life neutral color and white balance, crisp fine detail, clean bright natural light, straight vertical lines. ' +
  'Do NOT add, remove, move or change anything in the scene: keep the same rooms, walls, furniture, fixtures, landscaping, sky, views and every permanent feature exactly as they are. ' +
  'No virtual staging, no sky replacement, no greener lawn, no new objects. Keep the same framing and aspect ratio. Return only the edited photo.';
function homePageUrl(t) { return 'https://juliancrider.com/?home=' + t; }
function homeRows() {
  const sh = ensureTab(getSS(), HOME_TAB), last = sh.getLastRow();
  return (last > 1 ? sh.getRange(2, 1, last - 1, HOME_TAB.headers.length).getValues() : []).map((r, i) => ({row: i + 2, token: String(r[0]), address: String(r[1]),
    parcel: String(r[2]), facts: jsonOr(r[3], {}), price: String(r[4] || ''), photos: jsonOr(r[5], []), mls: String(r[6] || ''), portal: String(r[7] || ''),
    instagram: String(r[8] || ''), originals: /^y/i.test(String(r[9]))}));
}
function jsonOr(v, d) { try { return v ? JSON.parse(v) : d; } catch (e) { return d; } }
function homeSave(h) {
  const sh = ensureTab(getSS(), HOME_TAB), vals = [h.token, cell(h.address), h.parcel || '', JSON.stringify(h.facts || {}), cell(h.price || ''), JSON.stringify(h.photos || []),
    cell(h.mls || ''), cell(h.portal || ''), cell(h.instagram || ''), h.originals ? 'Y' : '', new Date()];
  if (h.row) sh.getRange(h.row, 1, 1, vals.length).setValues([vals]); else { sh.appendRow(vals); h.row = sh.getLastRow(); }
}
function homeKey(a) { return String(a || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).slice(0, 2).join(' '); }
/** The listing Shawna is working on: named by address in the text, else the active one (last 6 hours). */
function homeFor(text) {
  const rows = homeRows(), t = String(text || '').toLowerCase();
  const hit = rows.filter(h => { const k = homeKey(h.address); return k.length > 3 && t.indexOf(k) >= 0; }).pop();
  if (hit) return hit;
  // Nov 15 ("…listing page Kinlock"): the street name alone is enough when only one page has it.
  const byStreet = rows.filter(h => { const w = String(h.address).toLowerCase().split(/[\s,]+/)[1] || ''; return w.length >= 4 && !/^(north|south|east|west)$/.test(w) && new RegExp('\\b' + w + '\\b').test(t); });
  if (byStreet.length === 1) return byStreet[0];
  const act = jsonOr(PropertiesService.getScriptProperties().getProperty('LISTING_ACTIVE'), null);
  return act && Date.now() - act.at < 6 * 36e5 ? rows.filter(h => h.token === act.token)[0] || null : null;
}
function setActiveHome(token) { PropertiesService.getScriptProperties().setProperty('LISTING_ACTIVE', JSON.stringify({token: token, at: Date.now()})); }
/** Public data for the page. */
function listingPageData(token) {
  if (!/^[a-f0-9]{12,}$/.test(token)) return {status: 'error'};
  const h = homeRows().filter(x => x.token === token)[0];
  if (!h) return {status: 'error'};
  // Nov 15: pages made before the full county read (or by photos only) fill in sq ft + the public record on first view.
  // Retries (every 6 h) until the square footage is on the page.
  if ((!h.facts.record || !h.facts.sqft) && !(Number(h.facts.recordTried) > Date.now() - 6 * 36e5)) {
    try {
      const apn = h.parcel || (parcelForAddress(h.address) || {}).apn;
      if (apn) { h.parcel = apn; const pf = parcelFacts(parcelRecord(apn)), typed = h.facts.typed || [];
        Object.keys(pf).forEach(k => { if (pf[k] && (k === 'record' || typed.indexOf(k) < 0)) h.facts[k] = pf[k]; }); }
    } catch (e) { console.log('Listing backfill: ' + e.message); }
    h.facts.recordTried = Date.now(); homeSave(h);
  }
  const img = id => 'https://drive.google.com/thumbnail?id=' + id + '&sz=w2000';
  // Backup look (Nov 14, Gemini's free plan won't edit photos): an image service (wsrv.nl, free, no account) brightens,
  // adds contrast and color and sharpens on the fly. Never changes what's in the photo. The page falls back to the original.
  // Nov 15: the wsrv.nl backup look made his photos neon and blown out → removed. Originals show until Gemini makes real
  // enhanced copies (needs billing on in AI Studio). Owner names from county records are never sent to the page.
  return {status: 'ok', address: h.address, parcel: h.parcel || '', facts: h.facts, price: h.price, mls: h.mls, portal: h.portal, instagram: h.instagram,
    photos: h.photos.map(p => img(!h.originals && p.e ? p.e : p.o)), originals: h.photos.map(p => img(p.o)),
    enhanced: !h.originals && h.photos.some(p => p.e), useOriginals: !!h.originals, enhancedEach: h.photos.map(p => !!p.e)};
}
/** One listing photo as base64 (Nov 15, free "Pro look"): the page grades it in the visitor's browser, which needs the
 *  pixels; Drive images can't be read cross-site, so the script hands them over. Only photos that belong to that page. */
function listingPhotoData(token, i) {
  if (!/^[a-f0-9]{12,}$/.test(token) || !(i >= 0)) return {status: 'error'};
  const h = homeRows().filter(x => x.token === token)[0], p = h && h.photos[i];
  if (!p) return {status: 'error'};
  const r = UrlFetchApp.fetch('https://drive.google.com/thumbnail?id=' + p.o + '&sz=w1800', {muteHttpExceptions: true});
  if (r.getResponseCode() >= 300) return {status: 'error'};
  const b = r.getBlob();
  return {status: 'ok', type: b.getContentType() || 'image/jpeg', data: Utilities.base64Encode(b.getBytes())};
}
/** "listing page 123 Desert Rose Ln, 4 bed 3 bath, pool, price 1.2-1.3M" → create or update the page. */
function listingPageCommand(text) {
  const props = PropertiesService.getScriptProperties(), key = props.getProperty('GROQ_API_KEY');
  let said = String(text || '').replace(/^\s*(make|build|create|start)?\s*(me\s+)?(a\s+|the\s+)?listing (page|link|presentation)\s*(for|on|at)?\s*[:\-]?\s*/i, '').trim();
  // A Zillow / Redfin / Realtor.com / Homes.com link (Nov 14): the address comes from the link itself; beds, baths and size
  // from the page's preview text when the site lets us read it. Never the price (that's Julián's call).
  const link = (said.match(/https?:\/\/\S+/) || [])[0] || '';
  let siteFacts = '';
  if (link) {
    const fromUrl = addressFromListingUrl(link);
    try { const m = pageMeta(link); siteFacts = [m.title, m.details].filter(Boolean).join(' · ').slice(0, 400); } catch (e) {}
    said = [fromUrl || (siteFacts.match(/\d+\s+[^,|]+/) || [''])[0], said.replace(link, '').trim()].filter(Boolean).join(', ');
    if (!said) return 'I couldn\'t read an address from that link. Text "listing page" plus the address instead.';
  }
  let h = homeFor(said);
  if (!said && h) return '🏡 ' + h.address + ': ' + homePageUrl(h.token) + '\n\nText me photos and I\'ll add them.';
  if (!said) return 'Which address? Text "listing page" plus the address, and any details you know (beds, baths, price).';
  let p = {};
  try { p = JSON.parse(groqChat(key, props.getProperty('GROQ_ROUTER_MODEL') || 'openai/gpt-oss-20b', [
    {role: 'system', content: 'Pull listing details out of a Realtor\'s text. JSON only: {"address": "street address with city if given, else empty", "beds": "", "baths": "", "sqft": "", "lot": "", "year": "", "garage": "", "price": "list price or range exactly as written, else empty", "features": ["short features he mentioned"], "snapshot": {"estimate": "", "low": "", "high": "", "comps": "", "ppsf": "median price per sq ft", "dom": "average days on market", "active": "", "pending": "", "sold": "", "note": "one short line"}}. The snapshot is only what he says about the market (comps, $/sq ft, days on market, active/pending/sold counts, estimated range). Leave anything he did not say empty. Never guess.'},
    {role: 'user', content: said + (siteFacts ? '\n\nFrom the listing website (use it for beds, baths, sqft, lot and year only; NEVER take a price from it): ' + siteFacts : '')}], {maxTokens: 500, noPick: true})); } catch (e) {}
  if (siteFacts && p.price && said.indexOf(String(p.price).replace(/[^\d.]/g, '').slice(0, 3)) < 0) p.price = '';  // price only from his own words
  const addr = String(p.address || '').trim() || (h ? h.address : '') || said.split(',')[0];
  if (!h) h = homeFor(addr);
  const isNew = !h;
  if (!h) h = {token: Utilities.getUuid().replace(/-/g, '').slice(0, 18), address: addr, facts: {}, photos: [], price: ''};
  // Public records (Clark County), every time (Nov 15): sq ft, beds, baths, year, lot, garage, pool, style + the record
  // (subdivision, last sale, taxable value, land use, construction, roof, fireplace). The county beats the listing site /
  // AI guesses; only details Julián typed himself (facts.typed) win over it.
  const typed = (h.facts.typed || []).slice();
  const own = ' ' + said.replace(String(p.address || '@@'), ' ').replace(addr, ' ') + ' ';  // his words, address left out
  ['beds', 'baths', 'sqft', 'lot', 'year', 'garage'].forEach(k => { const v = String(p[k] || '').replace(/[^\d.,]/g, '');
    if (v && new RegExp('(^|[^\\d.,])' + v.replace(/[.]/g, '\\.') + '(?![\\d])').test(own) && typed.indexOf(k) < 0) typed.push(k); });
  {
    try {
      const w = h.parcel ? {apn: h.parcel} : parcelForAddress(addr);
      if (!w.error) {
        h.parcel = w.apn; h.address = h.address || w.address;
        const raw = parcelRecord(w.apn), pf = parcelFacts(raw);
        Object.keys(pf).forEach(k => { if (pf[k] && (k === 'record' || typed.indexOf(k) < 0)) h.facts[k] = pf[k]; });
        if (pf.pool === 'yes') h.facts.features = (h.facts.features || []).concat(['Pool']).filter((x, i, a) => a.indexOf(x) === i);
        const r = JSON.parse(groqChat(key, props.getProperty('GROQ_ROUTER_MODEL') || 'openai/gpt-oss-20b', [
          {role: 'system', content: 'From this Clark County Assessor parcel record, JSON only: {"city": "", "zip": "", "sqft": "living area square feet if shown", "lot": "lot size as shown (acres or sq ft)", "year": "year built", "beds": "", "baths": "", "garage": "", "pool": "yes if a pool is listed, else empty", "subdivision": ""}. Only values the record shows, else empty.'},
          {role: 'user', content: raw}], {maxTokens: 400, noPick: true}));
        Object.keys(r).forEach(k => { if (r[k] && !h.facts[k]) h.facts[k] = String(r[k]); });
        if (w.subdivision && !h.facts.subdivision) h.facts.subdivision = w.subdivision;
      }
    } catch (e) { console.log('Listing records: ' + e.message); }
  }
  ['beds', 'baths', 'sqft', 'lot', 'year', 'garage'].forEach(k => { if (p[k] && (typed.indexOf(k) >= 0 || !h.facts[k])) h.facts[k] = String(p[k]); });
  h.facts.typed = typed;
  if ((p.features || []).length) h.facts.features = (h.facts.features || []).concat(p.features).filter((x, i, a) => a.indexOf(x) === i).slice(0, 15);
  if (p.price) h.price = String(p.price);
  if (link) h.facts.link = link;
  if (p.snapshot) { const sn = {}; Object.keys(p.snapshot).forEach(k => { if (String(p.snapshot[k] || '').trim()) sn[k] = String(p.snapshot[k]).trim(); }); if (Object.keys(sn).length) h.facts.snapshot = Object.assign(h.facts.snapshot || {}, sn); }
  // The writing: only what's known; Fair Housing safe.
  try {
    const w = JSON.parse(groqChat(key, props.getProperty('GROQ_MODEL') || ASSISTANT.model, [
      {role: 'system', content: 'You write listing copy for Julián Crider, a Las Vegas / Henderson luxury Realtor. Use ONLY the facts given; never invent rooms, finishes, views, upgrades, numbers or school names. ' +
        'Fair Housing: describe the home, never the people who should live there (no "perfect for families", "ideal for", "singles", "retirees", "family home", no church or school quality claims); if schools come up say "buyer to verify school assignment". No price in the copy. No dashes. ' +
        'JSON only: {"mls": "MLS description, concise and factual, about 100 words", "portal": "Zillow and portal story, warmer lifestyle tone, about 150 words", "instagram": "Instagram caption: a one line hook, 3 to 5 short lines, 2 or 3 emojis, then 8 to 10 local hashtags (Las Vegas, Henderson, the neighborhood; no family or people hashtags)"}'},
      {role: 'user', content: 'Address: ' + h.address + '\nFacts: ' + JSON.stringify(copyFacts(h.facts))}], {maxTokens: 1400}));
    h.mls = humanize(w.mls || h.mls || ''); h.portal = humanize(w.portal || h.portal || ''); h.instagram = String(w.instagram || h.instagram || '').replace(/\s*[—–]\s*/g, ', ');
  } catch (e) { console.log('Listing copy: ' + e.message); }
  homeSave(h); setActiveHome(h.token);
  const f = h.facts, line = [f.beds && f.beds + ' bed', f.baths && f.baths + ' bath', f.sqft && f.sqft + ' sq ft', f.year && 'built ' + f.year].filter(Boolean).join(' · ');
  return '🏡 ' + (isNew ? 'Listing page ready' : 'Listing page updated') + ': ' + h.address + (line ? '\n' + line : '') + (h.price ? '\nPrice: ' + h.price : '') +
    '\n\n' + homePageUrl(h.token) + '\n\nText me the photos now and I\'ll enhance them for the page (add "original" to use them as they are). Missing details? Text "listing page ' + homeKey(h.address) + ', 4 bed, price 1.2M" and I\'ll update it.';
}
/** The street address inside a Zillow / Redfin / Realtor.com / Homes.com listing link, or ''. */
function addressFromListingUrl(url) {
  const u = String(url || ''), sp = x => decodeURIComponent(x).replace(/[-_+]+/g, ' ').replace(/\s+/g, ' ').trim();
  let m = u.match(/zillow\.com\/homedetails\/([^\/?#]+)/i); if (m) return sp(m[1]);
  m = u.match(/redfin\.com\/([A-Z]{2})\/([^\/]+)\/([^\/]+)\/home/i); if (m) { const z = (m[3].match(/(\d{5})$/) || [])[1] || ''; return sp(m[3].replace(/-\d{5}$/, '')) + ', ' + sp(m[2]) + ', ' + m[1].toUpperCase() + (z ? ' ' + z : ''); }
  m = u.match(/realtor\.com\/realestateandhomes-detail\/([^\/?#]+)/i); if (m) { const q = m[1].split('_'); return [sp(q[0]), sp(q[1] || ''), (q[2] || '') + ' ' + (q[3] || '')].filter(x => x.trim()).join(', '); }
  m = u.match(/homes\.com\/property\/([^\/?#]+)/i); if (m) return sp(m[1]);
  return '';
}
/** "use original photos" / "use enhanced photos" / "remove photo 3" on the active listing page. */
function listingPhotoCommand(text) {
  const h = homeFor(text);
  if (!h) return 'Which listing page? Text "listing page" plus the address first.';
  if (/\b(duplicate|dupe|dup|same|repeat|twice|double)/i.test(text)) return dedupeListingPhotos(h);
  // "take out all photos" / "remove all the original photos" (Nov 15: these went to the router and re-ran the page instead).
  if (/\b(remove|delete|take (?:down|out|off)|get rid of|clear|drop|erase)\b/i.test(text) && (/\ball\b|\bevery\b/i.test(text) || !/\d/.test(text))) {
    const n = h.photos.length; if (!n) return 'There are no photos on ' + h.address + ' right now.\n' + homePageUrl(h.token);
    h.photos = []; h.originals = false; homeSave(h); setActiveHome(h.token);
    return '🗑 Took all ' + n + ' photos off ' + h.address + '. (They\'re still saved in your Drive folder "Listing Photos".) Text me new photos anytime and they\'ll go on the page.\n' + homePageUrl(h.token);
  }
  const rm = String(text).match(/(?:remove|delete|take (?:down|out|off)|get rid of|drop)\s+(?:the\s+)?(?:photo|pic|picture|image)\s*#?(\d+)/i);
  if (rm) { const i = Number(rm[1]) - 1; if (!h.photos[i]) return 'There\'s no photo ' + rm[1] + ' (the page has ' + h.photos.length + ').'; h.photos.splice(i, 1); homeSave(h); return '🗑 Removed photo ' + rm[1] + ' from ' + h.address + '. ' + h.photos.length + ' left.\n' + homePageUrl(h.token); }
  if (/\b(enhance|re-?enhance|redo|retry)\b/i.test(text) && !/original/i.test(text)) {
    const props = PropertiesService.getScriptProperties(), q = jsonOr(props.getProperty('LISTING_PHOTO_Q'), []);
    const todo = h.photos.filter(p => !p.e && !q.some(x => x.driveId === p.o));
    if (!todo.length) return '✨ Every photo on ' + h.address + ' is already enhanced.\n' + homePageUrl(h.token);
    todo.forEach((p, i) => q.push({driveId: p.o, name: 'photo ' + (h.photos.indexOf(p) + 1), token: h.token, at: Date.now() - 60000, tries: 0}));
    props.setProperty('LISTING_PHOTO_Q', JSON.stringify(q)); setActiveHome(h.token);
    return '✨ On it: enhancing ' + todo.length + ' photo' + (todo.length === 1 ? '' : 's') + ' for ' + h.address + ' with ' + (PropertiesService.getScriptProperties().getProperty('OPENAI_API_KEY') ? 'ChatGPT' : 'Google') + '. I\'ll text you when they\'re done.';
  }
  h.originals = /original/i.test(text); homeSave(h); setActiveHome(h.token);
  return (h.originals ? '📷 The page now shows your original photos' : '✨ The page now shows the enhanced photos') + ' for ' + h.address + '.\n' + homePageUrl(h.token);
}
/** "take down the duplicate photos" (Nov 15: Shawna asked him for file names): finds them herself. Exact copies by
 *  fingerprint, then near-copies (same shot sent twice, a slightly different take of the same view) by Gemini looking at
 *  small thumbnails (image reading is on the free plan). Keeps the first of each group. */
function dedupeListingPhotos(h) {
  if (h.photos.length < 2) return 'There\'s only ' + h.photos.length + ' photo on ' + h.address + ', nothing to compare.';
  const res = UrlFetchApp.fetchAll(h.photos.map(p => ({url: 'https://drive.google.com/thumbnail?id=' + p.o + '&sz=w320', muteHttpExceptions: true})));
  const bytes = res.map(r => r.getResponseCode() < 300 ? r.getBlob().getBytes() : null);
  const drop = {}, seen = {};
  bytes.forEach((b, i) => { if (!b) return; const k = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, b)); if (seen[k] != null) drop[i] = true; else seen[k] = i; });
  const props = PropertiesService.getScriptProperties(), key = props.getProperty('GEMINI_API_KEY');
  const left = bytes.map((b, i) => i).filter(i => bytes[i] && !drop[i]);
  if (key && left.length > 1) {
    try {
      const parts = [{text: 'These are listing photos of one house, numbered. Find DUPLICATES: the same photo twice, or two photos of the same room from almost the same spot and angle so a buyer would see them as repeats. Different rooms, or the same room from a clearly different angle, are NOT duplicates. JSON only: {"groups": [[photo numbers that are duplicates of each other], ...]} (empty list if none).'}];
      left.forEach(i => { parts.push({text: 'Photo ' + (i + 1)}); parts.push({inline_data: {mime_type: 'image/jpeg', data: Utilities.base64Encode(bytes[i])}}); });
      const r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + (props.getProperty('GEMINI_MODEL') || 'gemini-2.5-flash') + ':generateContent?key=' + encodeURIComponent(key), {
        method: 'post', contentType: 'application/json', muteHttpExceptions: true,
        payload: JSON.stringify({contents: [{parts: parts}], generationConfig: {responseMimeType: 'application/json', temperature: 0}})});
      const txt = (((((JSON.parse(r.getContentText()).candidates || [])[0] || {}).content || {}).parts || [])[0] || {}).text || '{}';
      (JSON.parse(txt).groups || []).forEach(g => { const nums = (g || []).map(Number).filter(n => n >= 1 && n <= h.photos.length && left.indexOf(n - 1) >= 0).sort((a, b) => a - b);
        nums.slice(1).forEach(n => { drop[n - 1] = true; }); });
    } catch (e) { console.log('Dedupe look: ' + e.message); }
  }
  const gone = Object.keys(drop).map(Number).sort((a, b) => a - b);
  if (!gone.length) return '👀 I compared all ' + h.photos.length + ' photos on ' + h.address + ' and none look like repeats to me. Which number should come off? They\'re numbered in page order (tap a photo to see its number).';
  h.photos = h.photos.filter((p, i) => !drop[i]); homeSave(h); setActiveHome(h.token);
  return '🗑 Took down ' + gone.length + ' duplicate photo' + (gone.length === 1 ? '' : 's') + ' (' + gone.map(i => '#' + (i + 1)).join(', ') + ') from ' + h.address + '. ' + h.photos.length + ' left.\n' + homePageUrl(h.token);
}
/** Photo attachments Julián texts while a listing page is active: queued, handled a few per minute. */
function queueListingPhotos(atts, text) {
  const h = homeFor(text); if (!h) return 0;
  const props = PropertiesService.getScriptProperties(), q = jsonOr(props.getProperty('LISTING_PHOTO_Q'), []);
  const orig = /\boriginal|as is|don'?t (edit|enhance)|no edit/i.test(text || '');
  atts.forEach(a => { if (!q.some(x => x.guid === a.guid)) q.push({guid: a.guid, name: a.transferName || 'photo.jpg', token: h.token, orig: orig, at: Date.now(), tries: 0}); });
  props.setProperty('LISTING_PHOTO_Q', JSON.stringify(q.slice(-60)));
  setActiveHome(h.token);
  return atts.length;
}
function processListingPhotos() {
  const props = PropertiesService.getScriptProperties();
  let q = jsonOr(props.getProperty('LISTING_PHOTO_Q'), []).filter(x => x.tries < 5 && Date.now() - x.at < 24 * 36e5);
  if (!q.length) return;
  if (Date.now() - Math.max.apply(null, q.map(x => x.at)) < 20 * 1000) return;  // let the whole batch arrive first
  const busy = CacheService.getScriptCache(); if (busy.get('LP_BUSY')) return; busy.put('LP_BUSY', '1', 300);
  try {
    const stats = jsonOr(props.getProperty('LISTING_PHOTO_STATS'), {});
    for (let n = 0; n < 3 && q.length; n++) {
      const x = q[0], h = homeRows().filter(r => r.token === x.token)[0];
      if (!h) { q.shift(); continue; }
      try {
        if (x.driveId) {  // "enhance the photos": a photo already on the page, enhanced now
          const ph = h.photos.filter(p => p.o === x.driveId)[0];
          if (ph && !ph.e) {
            const en = enhancePhoto(DriveApp.getFileById(x.driveId).getBlob()), s = stats[x.token] = stats[x.token] || {n: 0, enh: 0, why: '', redo: true};
            s.n++;
            if (en.blob) { const f = listingFolder(h.address).createFile(en.blob.setName('Enhanced ' + x.name.replace(/\.\w+$/, '') + '.png')); f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); ph.e = f.getId(); h.originals = false; homeSave(h); s.enh++; }
            else s.why = en.error;
          }
          q.shift(); continue;
        }
        const res = UrlFetchApp.fetch(props.getProperty('BB_URL').replace(/\/+$/, '') + '/api/v1/attachment/' + encodeURIComponent(x.guid) + '/download?password=' + encodeURIComponent(props.getProperty('BB_PASSWORD')), {muteHttpExceptions: true});
        if (res.getResponseCode() >= 300 || res.getBlob().getBytes().length < 2000) throw new Error('download ' + res.getResponseCode());
        const folder = listingFolder(h.address), blob = res.getBlob().setName(x.name);
        const o = folder.createFile(blob); o.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        let eId = '', why = '';
        if (!x.orig) { const en = enhancePhoto(blob); if (en.blob) { const f = folder.createFile(en.blob.setName('Enhanced ' + x.name.replace(/\.\w+$/, '') + '.png')); f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); eId = f.getId(); } else why = en.error; }
        h.photos.push({o: o.getId(), e: eId}); homeSave(h);
        const s = stats[x.token] = stats[x.token] || {n: 0, enh: 0, why: ''}; s.n++; if (eId) s.enh++; if (why) s.why = why;
        q.shift();
      } catch (e) { x.tries++; console.log('Listing photo: ' + e.message); if (x.tries >= 5) q.shift(); else break; }
    }
    props.setProperty('LISTING_PHOTO_Q', JSON.stringify(q));
    Object.keys(stats).forEach(t => {
      if (q.some(x => x.token === t)) return;  // still working on this one
      const s = stats[t], h = homeRows().filter(r => r.token === t)[0]; delete stats[t];
      if (!h) return;
      bossTextSafe((s.redo ? '✨ Enhanced ' + s.enh + ' of ' + s.n + ' photo' + (s.n === 1 ? '' : 's') + ' for ' + h.address : '📸 Added ' + s.n + ' photo' + (s.n === 1 ? '' : 's') + ' to ' + h.address + (s.enh ? ' (' + s.enh + ' enhanced to the Phase One look)' : '')) +
        (s.why && s.enh < s.n ? '\n\n' + (s.n - s.enh) + ' kept as original: ' + s.why : '') + '\n\n' + homePageUrl(t) + '\n\nSay "use original photos" anytime to switch, or "remove photo 3".');
    });
    props.setProperty('LISTING_PHOTO_STATS', JSON.stringify(stats));
  } finally { busy.remove('LP_BUSY'); }
}
function listingFolder(address) {
  const root = (DriveApp.getFoldersByName('Listing Photos').hasNext() ? DriveApp.getFoldersByName('Listing Photos').next() : DriveApp.createFolder('Listing Photos'));
  const it = root.getFoldersByName(address);
  return it.hasNext() ? it.next() : root.createFolder(address);
}
/** Google Gemini image editing (the same Google image model family as Flow). Returns {blob} or {error}. */
/** Nov 15: ChatGPT's image model (OpenAI gpt-image-1, needs OPENAI_API_KEY with API credit) when saved, else Gemini.
 *  Without either, the page's free in-browser Pro look grades the original. */
function enhancePhoto(blob) {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('OPENAI_API_KEY')) { const o = openaiEnhance(blob); if (o.blob || !props.getProperty('GEMINI_API_KEY')) return o; }
  return geminiEnhance(blob);
}
function openaiEnhance(blob) {
  const props = PropertiesService.getScriptProperties(), key = props.getProperty('OPENAI_API_KEY');
  if (blob.getBytes().length > 45 * 1024 * 1024) return {error: 'photo too large for ChatGPT'};
  if (/heic|heif/i.test(blob.getName() + blob.getContentType())) { try { blob = blob.getAs('image/jpeg'); } catch (e) { return {error: 'ChatGPT can\'t read iPhone HEIC photos; send it as "Most Compatible" (JPEG)'}; } }
  const r = UrlFetchApp.fetch('https://api.openai.com/v1/images/edits', {method: 'post', muteHttpExceptions: true, headers: {Authorization: 'Bearer ' + key},
    payload: {model: props.getProperty('OPENAI_IMAGE_MODEL') || 'gpt-image-1', prompt: ENHANCE_PROMPT, image: blob.setName('photo.' + (/png/i.test(blob.getContentType()) ? 'png' : 'jpg')),
      size: 'auto', quality: props.getProperty('OPENAI_IMAGE_QUALITY') || 'high', input_fidelity: 'high', n: '1'}});
  const code = r.getResponseCode(), body = r.getContentText();
  if (code === 401) return {error: 'ChatGPT rejected the API key (check OPENAI_API_KEY)'};
  if (code === 429 || /billing|quota|insufficient/i.test(body)) return {error: 'the ChatGPT account is out of API credit (platform.openai.com → Billing)'};
  if (code === 403 && /verif/i.test(body)) return {error: 'OpenAI needs your organization verified before it allows image editing (platform.openai.com → Settings → Organization → Verify)'};
  if (code >= 300) { console.log('OpenAI image: ' + code + ' ' + body.slice(0, 300)); return {error: 'ChatGPT said ' + code + ' (' + body.slice(0, 120).replace(/\s+/g, ' ') + ')'}; }
  const d = ((JSON.parse(body).data) || [])[0] || {};
  if (!d.b64_json) return {error: 'ChatGPT didn\'t return a photo'};
  return {blob: Utilities.newBlob(Utilities.base64Decode(d.b64_json), 'image/png', 'enhanced.png')};
}
function geminiEnhance(blob) {
  const props = PropertiesService.getScriptProperties(), key = props.getProperty('GEMINI_API_KEY');
  if (!key) return {error: 'no Gemini key saved'};
  const bytes = blob.getBytes();
  if (bytes.length > 15 * 1024 * 1024) return {error: 'photo too large for the enhancer'};
  const mime = /heic|heif/i.test(blob.getName()) ? 'image/heic' : (blob.getContentType() || 'image/jpeg');
  // Free plan only (Julián, Nov 15): try the image models Google's free API allowance covers, newest first; a model the
  // free plan doesn't include answers 429 "limit: 0" or 404, so move on. The one that works is remembered.
  const models = [props.getProperty('GEMINI_IMAGE_OK'), props.getProperty('GEMINI_IMAGE_MODEL'), 'gemini-2.5-flash-image',
    'gemini-2.0-flash-preview-image-generation', 'gemini-2.0-flash-exp-image-generation', 'gemini-2.0-flash-exp']
    .filter((m, i, a) => m && a.indexOf(m) === i);
  let last = '', usedUp = false;
  for (let i = 0; i < models.length; i++) {
    const r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + models[i] + ':generateContent?key=' + encodeURIComponent(key), {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      payload: JSON.stringify({contents: [{parts: [{text: ENHANCE_PROMPT}, {inline_data: {mime_type: mime, data: Utilities.base64Encode(bytes)}}]}],
        generationConfig: {responseModalities: ['TEXT', 'IMAGE']}})});
    const code = r.getResponseCode(), body = r.getContentText();
    if (code === 429 && !/limit: ?0\b/.test(body)) usedUp = true;
    if (code >= 300) { last = models[i] + ' ' + code + ' ' + body.slice(0, 160).replace(/\s+/g, ' '); console.log('Gemini image: ' + last); continue; }
    const parts = ((((JSON.parse(body).candidates || [])[0] || {}).content || {}).parts) || [];
    const img = parts.map(p => p.inlineData || p.inline_data).filter(Boolean)[0];
    if (!img) { last = models[i] + ' returned no photo'; continue; }
    props.setProperty('GEMINI_IMAGE_OK', models[i]);
    return {blob: Utilities.newBlob(Utilities.base64Decode(img.data), img.mimeType || img.mime_type || 'image/png', 'enhanced.png')};
  }
  if (usedUp) return {error: 'Google\'s free daily photo allowance is used up; say "enhance the photos" tomorrow and I\'ll try again'};
  console.log('Gemini image, every model failed: ' + last);
  return {error: 'Google\'s free plan doesn\'t include photo editing (only paid Gemini keys do)'};
}

const LISTING_TAB = {name: 'Listing Flow', color: '#E37400', headers: ['Deal ID', 'Seller', 'Stage', 'Stage since', 'Drafted', 'Last draft']};
/** Daily (after scoring): for each Sellers card in Listing Prep / Active / Offers / escrow, drafts the next due message
 *  for Julián's OK (approvals queue + a text to him). Nothing reaches the client until he says yes. */
function runListingFlow(people) {
  if (!LISTING_FLOW.live) return 0;
  const props = PropertiesService.getScriptProperties(), byId = {}; (people || []).forEach(p => byId[p.id] = p);
  const state = JSON.parse(props.getProperty('LF_STATE') || '{}'), now = Date.now();
  const lfMe = Number(props.getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id;
  const deals = [].concat(fubFetch('deals?pipelineId=2&limit=100', null, 'get').deals || [], fubFetch('deals?pipelineId=1&limit=100', null, 'get').deals || [])
    .filter((d, i, arr) => LISTING_FLOW.stages[Number(d.stageId)] && arr.findIndex(x => x.id === d.id) === i);
  const sheet = ensureTab(getSS(), LISTING_TAB);
  let drafted = 0;
  deals.forEach(d => {
    const stage = LISTING_FLOW.stages[Number(d.stageId)];
    let st = state[d.id];
    const fresh = !st || st.stage !== stage;
    if (fresh) st = state[d.id] = {stage: stage, since: d.enteredStageAt ? new Date(d.enteredStageAt).getTime() : now, done: []};
    const pid = ((d.people || [])[0] || {}).id;
    if (!pid) return;
    const mineDeal = !(d.users && d.users.length && !d.users.some(u => Number(u.id) === lfMe));
    if (fresh && stage === 'prep' && mineDeal) { try { createListingTasks(pid, d.name); } catch (e) {} }
    if (drafted >= LISTING_FLOW.perDay) return;
    const p = byId[pid] || fubFetch('people/' + pid + '?fields=id,name,firstName,lastName,tags,emails,phones,assignedUserId', null, 'get');
    // Shared account (Nov 13): Joey's and Tana's deals and clients never get Julián's flow, texts, tasks or pages.
    if ((d.users && d.users.length && !d.users.some(u => Number(u.id) === lfMe)) || (p.assignedUserId && Number(p.assignedUserId) !== lfMe)) return;
    const tags = p.tags || [];
    if (['Pause', 'Do Not Email', 'Unsubscribed', 'Deceased'].some(t => tags.indexOf(t) >= 0)) return;
    const age = Math.floor((now - st.since) / 864e5);
    const closeTs = d.projectedCloseDate ? new Date(d.projectedCloseDate).getTime() : 0;
    const toClose = closeTs ? Math.ceil((closeTs - now) / 864e5) : null;
    if (stage === 'escrow' || stage === 'bescrow') { try { createEscrowTasks(d, pid, stage === 'bescrow' ? 'buyer' : 'seller', st.since, closeTs); } catch (e) {} }
    const due = LISTING_FLOW.steps[stage].map(x => {
      if (x.close != null) return toClose != null && toClose <= x.close && toClose >= Math.max(0, x.close - 3) ? Object.assign({}, x, {day: -1}) : null;
      if (!x.every) return x;
      if (age < x.from) return null;
      const k = Math.floor((age - x.from) / x.every), day = x.from + k * x.every;
      return [14, 21].indexOf(day) >= 0 ? null : Object.assign({}, x, {id: x.id + k, day: day});  // day 14/21 have their own message
    }).filter(x => x && (x.day < 0 || (age >= x.day && age < x.day + 5)) && st.done.indexOf(x.id) < 0)
      .sort((a, b) => (b.close != null) - (a.close != null))[0];  // closing-date steps first, they can't wait
    if (!due) return;
    const phone = bbE164(((p.phones || [])[0] || {}).value || ''), email = (p.emails || []).map(e => e.value).filter(validEmail)[0];
    const textOk = phone && tags.indexOf('Text OK') >= 0 && tags.indexOf('Text Opt-Out') < 0;
    if (!textOk && !email) return;
    const who = [realFirst(p), p.lastName].join(' ').trim() || p.name;
    // Duties Owed link for the client; if they already signed it (tag), that sentence is left out.
    const signed = (p.tags || []).indexOf('Duties Owed signed') >= 0;
    let dutiesLink = '';
    if (due.duties && !signed) { try { dutiesLink = createDutiesLink(who, email || '', phone || '', due.duties); } catch (e) {} }
    let tpl = textOk ? due.text : due.email;
    if (!dutiesLink) tpl = String(tpl).replace(/[^.!?\n]*\{duties\}[^.!?\n]*[.!?]?[ \t]*/, ' ').replace(/(First|Then)[, ]+/, '').replace(/ {2,}/g, ' ');
    const cpage = props.getProperty('CPAGE_' + p.id);
    let msg = pcFill(tpl, p, {duties: dutiesLink});
    if (cpage && /^l[ab]-w/.test(due.id)) msg += (textOk ? ' Everything is on your page: ' : '\n\nEverything is on your page: ') + clientPageUrl(cpage);
    // Client pages start themselves (Nov 13): a buyer's page when the card hits HOT BUYERS, a seller's at Listing Prep/Active.
    // Nov 20 (Julián: "there was no address so the private page shouldn't have went out"): a seller page is made and linked
    // only once the home's address is known (deal name "… · 123 Main St" or the contact's address); otherwise Julián is asked.
    let needAddr = '';
    if (/^(lp-0|la-0)$/.test(due.id) && !cpage) {
      const fromDeal = String(d.name || '').split('·').slice(-1)[0].trim();
      let addrOnFile = ''; try { const pa = fubFetch('people/' + p.id + '?fields=id,addresses', null, 'get'); addrOnFile = ((pa.addresses || [])[0] || {}).street || ''; } catch (e) {}
      if (!/^\d+\s+\S+/.test(fromDeal) && !/^\d+\s+\S+/.test(addrOnFile)) needAddr = realFirst(p);
    }
    if (/^(lb-0|lp-0|la-0)$/.test(due.id) && !cpage && !needAddr) { try {
      const dealAddr = String(d.name || '').split('·').slice(-1)[0].trim();
      let addr = /^\d+\s+\S+/.test(dealAddr) ? dealAddr : '';
      if (!addr && stage !== 'buyer') { try { addr = ((fubFetch('people/' + p.id + '?fields=id,addresses', null, 'get').addresses || [])[0] || {}).street || ''; } catch (e) {} }
      const pg = clientPageFor(p, stage === 'buyer' ? 'buyer' : 'seller', stage !== 'buyer' ? addr : '');
      if (addr && stage !== 'buyer') { try { const f = propertyFactsFor(addr); f.tried = Date.now();
        ensureTab(getSS(), CLIENT_TAB).appendRow([pg.token, p.id, cell(who), 'property', new Date(), cell(addr), '', '', JSON.stringify(f), '']); } catch (e) {} }
      msg += (textOk ? ' ' : '\n\n') + (stage === 'buyer' ? 'I made you a private page for the homes I send you. Tap Love, Pass or Tour on each one: ' : 'I made you a private page for your sale, with showing feedback and market updates: ') + clientPageUrl(pg.token);
    } catch (e) { console.log('Client page: ' + e.message); } }
    st.done.push(due.id); drafted++;
    // Dec 9 (Julián: "anyone in a deal stage can get informational texts but those should always be cleared by me before
    // sending"): deal-flow messages wait for his YES again. DEAL_AUTO=on brings back the old send-after-heads-up mode.
    if (autoMode() && props.getProperty('DEAL_AUTO') === 'on') {  // sends on its own after a heads-up; "hold <name>" stops it
      // Nov 20 (Julián: "something I should know about a day before so I can prepare, not day of"): deal-flow messages go
      // out the NEXT day at 10am; today he gets the heads-up. AUTO_DELAY_H (hours) still overrides if he sets it.
      const tz = 'America/Los_Angeles', dh = props.getProperty('AUTO_DELAY_H');
      const at = dh ? new Date(now + Number(dh) * 36e5) : Utilities.parseDate(Utilities.formatDate(new Date(now + 864e5), tz, 'yyyy-MM-dd') + ' 10:00', tz, 'yyyy-MM-dd HH:mm');
      const stepId = (textOk ? 'auto-' : 'autoemail-') + due.id;
      ensureTab(getSS(), TEXT_QUEUE_TAB).appendRow([at, p.id, cell(who), stepId, 'pending', 0, '', cell(textOk ? msg : 'Subject: ' + pcFill(due.subject, p) + '\n\n' + msg)]);
      autoNote(stepId, 'deal update', p.id, who);
      const lbl = {prep: 'listing prep', active: 'active listing, day ' + age, offers: 'offer stage', escrow: 'escrow, day ' + age, lost: 'off market, day ' + age,
        buyer: 'actively looking, day ' + age, boffer: 'offer submitted', bescrow: 'buyer escrow, day ' + age}[stage];
      if ((stage === 'escrow' || stage === 'bescrow') && due.day === 0) { try { draftPartyHeadsUp(p, who, d, 'opened escrow'); } catch (e) {} }
      const whenTxt = (Utilities.formatDate(at, tz, 'yyyy-MM-dd') === Utilities.formatDate(new Date(now), tz, 'yyyy-MM-dd') ? 'today' : 'tomorrow (' + Utilities.formatDate(at, tz, 'EEE, MMM d') + ')') + ' at ' + Utilities.formatDate(at, tz, 'h:mm a');
      bossTextSafe('🏡 Heads up for ' + who + ' (' + lbl + '). This ' + (textOk ? 'text' : 'email') + ' goes out ' + whenTxt + ', so you have time to prepare:\n' + (textOk ? viaText(phone) : viaEmail(email)) + '\n\n"' + msg + '"\n\nSay "hold ' + realFirst(p) + '" to stop it.' +
        (needAddr ? '\n\n📍 What\'s the address of the home ' + needAddr + ' is selling? Text me "address for ' + needAddr + ': 123 Main St" and I\'ll build their private page with the county records. (If they\'re selling more than one, send each.) No page goes out until I have it.' : ''));
      sheet.appendRow([d.id, who, stage, new Date(st.since), st.done.join(','), new Date()]);
      return;
    }
    const n = textOk ? addPending({personId: p.id, who: who, phone: phone, message: msg, at: now, long: true})
      : addPending({kind: 'email', personId: p.id, who: who, email: email, subject: pcFill(due.subject, p), message: msg, at: now});
    const label = {prep: 'listing prep', active: 'active listing, day ' + age, offers: 'offer stage', escrow: 'escrow, day ' + age, lost: 'off market, day ' + age,
      buyer: 'actively looking, day ' + age, boffer: 'offer submitted', bescrow: 'buyer escrow, day ' + age}[stage] +
      (due.close != null && toClose != null ? ', ' + toClose + ' day' + (toClose === 1 ? '' : 's') + ' to closing' : '');
    if ((stage === 'escrow' || stage === 'bescrow') && due.day === 0) { try { draftPartyHeadsUp(p, who, d, 'opened escrow'); } catch (e) {} }
    bossTextSafe('🏡 ' + who + ' (' + label + '). Here\'s the ' + (textOk ? 'text' : 'email') + ' I\'d send:\n' + (textOk ? viaText(phone) : viaEmail(email)) + '\n\n"' + msg + '"\n\n' +
      'Want me to send it? ' + yesHint(n) +
      (needAddr ? '\n\n📍 What\'s the address of the home ' + needAddr + ' is selling? Text me "address for ' + needAddr + ': 123 Main St" and I\'ll build their private page with the county records. No page goes out until I have it.' : ''));
    sheet.appendRow([d.id, who, stage, new Date(st.since), st.done.join(','), new Date()]);
  });
  Object.keys(state).forEach(id => { if (!deals.some(d => String(d.id) === String(id))) delete state[id]; });
  props.setProperty('LF_STATE', JSON.stringify(state));
  return drafted;
}

// Julián's public Google review link (Nov 13). The REVIEW_LINK setting overrides it.
const REVIEW_LINK_DEFAULT = 'https://g.page/r/Cbt-6pN_iF5zEAI/review';
const PAST_CLIENTS_TAB = {name: 'Past Clients', color: '#C9A227', headers: ['Person ID', 'Name', 'Closed on', 'Joined as', 'Touches sent', 'Last touch', 'Status']};

function pcFill(t, p, extra) {
  const first = p.firstName || String(p.name || '').split(/\s+/)[0] || 'there';
  let s = String(t || '').replace(/\{first\}/g, first);
  Object.keys(extra || {}).forEach(k => s = s.split('{' + k + '}').join(extra[k]));
  return s;
}

/** Moves contact stages to follow their deal cards, and returns {personId: closeDate} for deals in CLOSED. */
function syncDealStages(peopleById) {
  const order = ['active client', 'pending', 'closed', 'past client'], closed = {};
  const deals = [];
  for (let offset = 0; offset < 2000; offset += 100) {
    const page = fubFetch('deals?limit=100&offset=' + offset, null, 'get').deals || [];
    deals.push(...page); if (page.length < 100) break;
  }
  deals.forEach(d => {
    const sid = Number(d.stageId), S = PAST_CLIENTS.dealStages;
    const want = S.closed.indexOf(sid) >= 0 ? 'Closed' : S.pending.indexOf(sid) >= 0 ? 'Pending' : S.active.indexOf(sid) >= 0 ? 'Active Client' : '';
    if (!want) return;
    (d.people || []).forEach(x => {
      const p = peopleById[x.id]; if (!p) return;
      if (want === 'Closed' && Number(sid) === 26) { try { PropertiesService.getScriptProperties().setProperty('PC_SELLER_' + p.id, '1'); } catch (e) {} }  // sold, not bought
      // Closing gift (Nov 13, from his Sellers Closing board): one task for Julián when a deal newly lands in CLOSED.
      if (want === 'Closed' && d.enteredStageAt && Date.now() - new Date(d.enteredStageAt).getTime() < 14 * 864e5) {
        const gk = 'GIFT_' + d.id, pr = PropertiesService.getScriptProperties();
        if (!pr.getProperty(gk)) { pr.setProperty(gk, '1'); try {
          fubFetch('tasks', {personId: p.id, assignedUserId: 2, type: 'Follow Up', name: 'Send a closing gift to ' + (realFirst(p) || p.name || 'the client') + ' (' + (d.name || 'closed deal') + ') · ideas + send by text, no address needed: ongoody.com',
            dueDate: Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd')});
        } catch (e) { console.log('Gift task ' + p.id + ': ' + e.message); } }
      }
      if (want === 'Closed') closed[p.id] = d.projectedCloseDate || d.closeDate || d.enteredStageAt || d.updatedAt || new Date().toISOString();
      const cur = order.indexOf(String(p.stage || '').toLowerCase());
      if (cur >= order.indexOf(want.toLowerCase())) return;  // never move anyone backwards
      try {
        fubFetch('people/' + p.id, {stage: want}, 'put');
        fubFetch('notes', {personId: p.id, subject: 'Stage: ' + want, body: `Moved to ${want} because the deal "${d.name}" is in ${d.stageName || 'stage ' + sid}.`});
        p.stage = want; Utilities.sleep(120);
      } catch (e) { console.log('Deal stage sync ' + p.id + ': ' + e.message); }
    });
  });
  return closed;
}

function runPastClientLoop(people) {
  if (!PAST_CLIENTS.live) return 0;
  const props = PropertiesService.getScriptProperties();
  const byId = {}; people.forEach(p => byId[p.id] = p);
  let closedDeals = {};
  try { closedDeals = syncDealStages(byId); } catch (e) { console.log('Deal sync: ' + e.message); }
  const sheet = ensureTab(getSS(), PAST_CLIENTS_TAB), last = sheet.getLastRow(), rows = {};
  (last > 1 ? sheet.getRange(2, 1, last - 1, PAST_CLIENTS_TAB.headers.length).getValues() : [])
    .forEach((r, i) => rows[r[0]] = {row: i + 2, closed: r[2], as: r[3], done: String(r[4] || '').split(',').filter(Boolean)});
  const tagHas = (p, t) => (p.tags || []).some(x => String(x).toLowerCase() === t.toLowerCase());
  const skip = p => /trash/i.test(String(p.stage || '')) || ['Deceased', 'Has Agent', 'Pause', 'No Past Client Loop', 'Unsubscribed', 'Do Not Email'].some(t => tagHas(p, t)) || (p.tags || []).some(t => /^Test\b/i.test(t));
  const planIds = Object.keys(FUNNEL.plans).map(k => FUNNEL.plans[k]).concat(FUNNEL.legacyAfterIntroPlan, FUNNEL.reintroPlan, FUNNEL.neighborPlan);
  const today = new Date(), day = Utilities.formatDate(today, 'America/Los_Angeles', 'yyyy-MM-dd');
  // Join: deal closed, stage Closed / Past Client, or tagged "past client".
  people.forEach(p => {
    if (rows[p.id] || skip(p)) return;
    const viaDeal = closedDeals[p.id], viaStage = /^closed$/i.test(String(p.stage || ''));
    const older = !viaDeal && !viaStage && (/past client/i.test(String(p.stage || '')) || tagHas(p, 'past client'));
    if (!viaDeal && !viaStage && !older) return;
    const closedOn = viaDeal ? new Date(viaDeal) : older ? '' : today;
    const as = older ? 'past client' : 'closed';
    try {  // their regular drip stops; this loop takes over
      (fubFetch('actionPlansPeople?personId=' + p.id, null, 'get').actionPlansPeople || [])
        .filter(a => planIds.indexOf(a.actionPlanId) >= 0 && a.status === 'Running')
        .forEach(a => fubFetch('actionPlansPeople/' + a.id, {status: 'Paused'}, 'put'));
    } catch (e) { console.log('Past client ' + p.id + ' plan pause: ' + e.message); }
    // Older clients: the first quarterly check-in lands 30-60 days out, spread so they don't all go the same day.
    const start = older ? new Date(today.getTime() + (30 + (p.id % 30)) * 864e5) : '';
    if (closedOn && !p.customClosingAnniversary) {  // fills FUB's Closing Anniversary field so it shows on their profile
      try { fubFetch('people/' + p.id, {customClosingAnniversary: Utilities.formatDate(closedOn, 'America/Los_Angeles', 'yyyy-MM-dd')}, 'put'); } catch (e) {}
    }
    sheet.appendRow([p.id, p.name || [p.firstName, p.lastName].join(' '), closedOn || start, as, '', '', older ? 'first check-in ' + Utilities.formatDate(start, 'America/Los_Angeles', 'M/d') : 'active']);
    rows[p.id] = {row: sheet.getLastRow(), closed: closedOn || start, as: as, done: []};
    try { fubFetch('notes', {personId: p.id, subject: 'Closed client loop', body: older ? 'Joined the past-client loop (quarterly check-ins, referral asks). Their regular email drip is paused.' : 'Joined the closed-client loop: day 3, week 1, review ask, referral ask, quarterly check-ins, home anniversary.'}); } catch (e) {}
  });
  // Send what's due.
  let sent = Number(props.getProperty('PC_DAY') === day ? props.getProperty('PC_COUNT') : 0) || 0;
  const review = props.getProperty('REVIEW_LINK') || REVIEW_LINK_DEFAULT;
  Object.keys(rows).forEach(id => {
    const r = rows[id], p = byId[id];
    if (!p || skip(p) || sent >= PAST_CLIENTS.perDay || !(r.closed instanceof Date || r.closed)) return;
    const closedOn = new Date(r.closed), age = Math.floor((today - closedOn) / 864e5);
    if (isNaN(age) || age < 0) return;
    let due = null;
    if (r.as === 'closed') due = PAST_CLIENTS.steps.filter(s => age >= s.day && age < s.day + 30 && r.done.indexOf(s.step) < 0 && (!s.needsReview || review))[0] || null;
    // Anniversary: FUB's "Closing Anniversary" field if filled in (works for older clients too), else the closing date.
    const annDate = p.customClosingAnniversary ? new Date(p.customClosingAnniversary) : r.as === 'closed' ? closedOn : null;
    const annAge = annDate && !isNaN(annDate) ? Math.floor((today - annDate) / 864e5) : -1;
    const years = annAge > 0 ? Math.floor(annAge / 365.25) : 0;
    if (!due && years >= 1 && r.done.indexOf('pc-a' + years) < 0 && annAge - Math.round(years * 365.25) < 14) {
      const A = PAST_CLIENTS.anniversary, ord = ['', '1-year', '2-year', '3-year', '4-year', '5-year'][years] || years + '-year';
      due = {step: 'pc-a' + years, subject: A.subject, text: A.text, email: A.email, extra: {years: ord, yearsWord: years === 1 ? 'a year' : years + ' years'}};
    }
    const q = r.as === 'closed' ? Math.floor((age - 90) / 90) : Math.floor(age / 90);  // older clients: closed = first check-in date
    if (!due && (r.as === 'closed' ? age >= 90 : age >= 0) && r.done.indexOf('pc-q' + q) < 0 && !(annAge > 0 && annAge % 365 > 350)) {
      const Q = PAST_CLIENTS.quarterly[q % PAST_CLIENTS.quarterly.length];
      due = {step: 'pc-q' + q, subject: Q.subject, text: Q.text, email: Q.email};
    }
    if (!due) return;
    if (PAST_CLIENTS.sellerSteps[due.step] && props.getProperty('PC_SELLER_' + id)) due = Object.assign({}, due, PAST_CLIENTS.sellerSteps[due.step]);
    const extra = Object.assign({review: review}, due.extra || {});
    const results = [];
    const email = (p.emails || []).map(e => e.value).filter(validEmail)[0];
    const textOk = tagHas(p, 'Text OK') && !tagHas(p, 'Text Opt-Out') && due.text;
    if (textOk) {
      ensureTab(getSS(), TEXT_QUEUE_TAB).appendRow([new Date(), p.id, p.name || p.firstName || '', due.step, 'pending', 0, '', pcFill(due.text, p, extra)]);
      results.push('text queued');
    }
    if (due.email && email && !(tagHas(p, 'Bounced') && !tagHas(p, 'Opened Email')) && (!textOk || due.step !== 'pc-3d')) {
      const res = sendFromBcolv(email, pcFill(due.subject, p, extra), pcFill(due.email, p, extra));
      if (res && res.ok) {
        results.push('email sent');
        try { fubFetch('notes', {personId: p.id, subject: 'Email sent: ' + pcFill(due.subject, p, extra), body: 'Closed client loop (' + due.step + '), from julianc@bcolv.com:\n\n' + pcFill(due.email, p, extra)}); } catch (e) {}
      } else results.push('email NOT sent: ' + ((res && res.error) || 'no answer'));
    }
    if (!results.length) results.push('nothing to send (no Text OK, no good email)');
    r.done.push(due.step); sent++;
    sheet.getRange(r.row, 5, 1, 3).setValues([[r.done.join(','), today, due.step + ': ' + results.join(', ')]]);
    // Closed → Past Client once the first month of touches is done.
    if (r.as === 'closed' && age >= 30 && /^closed$/i.test(String(p.stage || ''))) {
      try { fubFetch('people/' + p.id, {stage: 'Past Client'}, 'put'); p.stage = 'Past Client'; } catch (e) {}
    }
    Utilities.sleep(200);
  });
  props.setProperty('PC_DAY', day); props.setProperty('PC_COUNT', String(sent));
  try { ensureTextQueueTrigger(); } catch (e) {}
  console.log('Closed client loop: ' + sent + ' touches today.');
  return sent;
}

/** Signed buyer agreement → a deal card in Buyers › HOT BUYERS (once per person and property). */
function dealForAgreement(email, buyer, property) {
  if (!validEmail(email)) return;
  const p = (fubFetch('people?limit=1&email=' + encodeURIComponent(email), null, 'get').people || [])[0];
  if (!p) return;
  const name = (buyer || p.name || 'Buyer') + ' · ' + String(property || 'home search').split(',')[0];
  const existing = (fubFetch('deals?personId=' + p.id + '&limit=50', null, 'get').deals || []).filter(d => d.name === name);
  if (existing.length) return;
  fubFetch('deals', {name: name, stageId: PAST_CLIENTS.agreementStage, peopleIds: [p.id], userIds: [fubFetch('me', null, 'get').id]});
  fubFetch('notes', {personId: p.id, subject: 'Deal created', body: 'Buyer agreement signed, so a deal card was added in Buyers › HOT BUYERS: ' + name + '. Move the card as it progresses; the contact stage and follow-up follow it.'});
}

/** Preview: logs who would join the loop and what each would get next, without sending anything. */
function previewPastClientLoop() {
  const me = fubFetch('me', null, 'get').id;
  const people = fubAllPeople().filter(p => !p.assignedUserId || p.assignedUserId === me);
  const list = people.filter(p => /closed|past client/i.test(String(p.stage || '')) || (p.tags || []).some(t => /^past client$/i.test(t)));
  console.log(list.length + ' would be in the loop:\n' + list.map(p => p.id + ' ' + p.name + ' (' + p.stage + ')').join('\n'));
}


// ============================================================
// INSTAGRAM DMs (ManyChat). Your ManyChat flow asks for their email (and optionally phone), then an "External Request"
// action (ManyChat Pro) POSTs JSON to this web app at ?ig=IG_KEY. Run setupInstagram once: it makes the key and prints
// the URL and the body to paste into ManyChat. Each DM lead → Follow Up Boss (source "Instagram", tag "Instagram DM",
// a note with what they said) → a short welcome email from julianc@bcolv.com with your booking link → the nightly
// funnel picks them up after 2 days like any website lead. Texts only if the flow sends "text_ok": "yes" (they agreed).
// A DM is someone reaching out, so they also get one "answer their DM" task (inbound-only rule).
// ============================================================
function instagramWebhook(e) {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('IG_KEY') || e.parameter.ig !== props.getProperty('IG_KEY')) return json({status: 'ignored'});
  const b = JSON.parse((e.postData && e.postData.contents) || '{}');
  const clean = v => { v = String(v == null ? '' : v).trim(); return /^\{\{.*\}\}$/.test(v) || /^(null|undefined)$/i.test(v) ? '' : v; };
  const name = clean(b.name) || [clean(b.first_name), clean(b.last_name)].filter(Boolean).join(' ');
  const email = clean(b.email), phone = clean(b.phone).replace(/[^\d+]/g, ''), ig = clean(b.ig_username).replace(/^@/, '');
  const said = clean(b.message || b.last_input), interest = clean(b.interest);
  // Shawna answers the DM (or comment) right away; ManyChat sends her "reply" back to them (map $.reply in the
  // External Request's response). No email/phone yet: she still answers and works toward getting one.
  const reply = said ? igReply(ig || name || 'instagram', said, name, clean(b.source) || 'dm') : '';
  try { logOutcome('', name || '@' + ig, phone, email, 'dm', clean(b.post || b.keyword || b.source) || 'instagram', said, ig); } catch (err) {}
  if (!validEmail(email) && phone.replace(/\D/g, '').length < 10) return json({status: 'ok', reply: reply});
  const textOk = /^(yes|true|1)$/i.test(clean(b.text_ok));
  const parts = name.split(/\s+/), first = parts[0] || 'there';
  const tags = ['Instagram DM'].concat(textOk ? ['Text OK'] : []);
  const person = {firstName: parts[0] || ig || 'Instagram', lastName: parts.slice(1).join(' '), tags: tags};
  if (validEmail(email)) person.emails = [{value: email}];
  if (phone) person.phones = [{value: phone}];
  const msg = ['Instagram DM' + (ig ? ' from @' + ig : ''), interest && 'Interested in: ' + interest, said && 'They said: ' + said,
    textOk ? 'Agreed to texts in the DM flow.' : ''].filter(Boolean).join('\n');
  const res = fubFetch('events', {source: 'Instagram', system: 'juliancrider.com', type: 'General Inquiry', message: msg, person: person});
  let id = res.personId || (res.person && res.person.id);
  if (!id && validEmail(email)) id = ((fubFetch('people?limit=1&email=' + encodeURIComponent(email), null, 'get').people || [])[0] || {}).id;
  if (!id && phone) id = ((fubFetch('people?limit=1&phone=' + phone.replace(/\D/g, '').slice(-10), null, 'get').people || [])[0] || {}).id;
  if (id) {
    try { fubFetch('notes', {personId: id, subject: 'Instagram DM', body: msg}); } catch (err) {}
    try { createCallTask(id, 'Instagram DM: answer them in Instagram' + (ig ? ' (@' + ig + ')' : ''), 'Follow Up'); } catch (err) {}
    if (validEmail(email) && !props.getProperty('IG_WELCOME_' + id)) {
      const r = sendFromBcolv(email, 'Thanks for the DM, ' + first, `Hi ${first},\n\nThanks for reaching out on Instagram. I'm Julián, a Realtor with Boeckle & Co. here in Las Vegas and Henderson.\n\nIf it's easier to talk it through, you can grab a time on my calendar here: juliancrider.com/?book\n\nJust curious, what has you looking at Vegas right now?`);
      if (r && r.ok) { props.setProperty('IG_WELCOME_' + id, '1'); try { fubFetch('notes', {personId: id, subject: 'Email sent: Thanks for the DM', body: 'Instagram welcome email from julianc@bcolv.com'}); } catch (err) {} }
    }
    if (textOk && phone) { try { queueOpenHouseTexts(id, {name: name}, 'website'); } catch (err) {} }
  }
  return json({status: 'ok', personId: id || null, reply: reply});
}

/** Shawna's Instagram reply (DM or comment), as Julián, remembering the last few messages with that account. */
function igReply(handle, text, name, source) {
  const props = PropertiesService.getScriptProperties(), key = props.getProperty('GROQ_API_KEY');
  if (!key) return '';
  const k = 'IG_' + String(handle).toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 40);
  const hist = JSON.parse(props.getProperty(k) || '[]');
  let out = {};
  try {
    out = JSON.parse(groqChat(key, convoModel(text), [
      {role: 'system', content: assistantPrompt(assistantName(), 'julian') + '\nTHIS IS INSTAGRAM' + (source === 'comment' ? ' (a reply to their comment, sent to them by DM)' : ' DM') +
        '. Keep it short and natural for Instagram. Answer what they said, then when it fits, offer the next step: a quick call (juliancrider.com/?book), homes or a home value, and ask for the best email or number so you can send it. Never pushy.'},
      {role: 'user', content: (name ? 'Their name: ' + name + '\n' : '') + (hist.length ? 'Conversation so far:\n' + hist.map(h => h.r + ': ' + h.t).join('\n') + '\n' : '') +
        'They just ' + (source === 'comment' ? 'commented' : 'messaged') + ': "' + text + '"\n\nReply as JSON only.'}]));
  } catch (e) { console.log('Instagram reply: ' + e.message); }
  const reply = humanize(out.reply || '');
  hist.push({r: 'Them', t: String(text).slice(0, 200)}); if (reply) hist.push({r: 'Julián', t: reply.slice(0, 200)});
  props.setProperty(k, JSON.stringify(hist.slice(-8)));
  if (reply) stat('igReplies');
  return reply;
}

/** Run once: makes the Instagram key and prints what to paste into ManyChat's External Request. */
function setupInstagram() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('IG_KEY')) props.setProperty('IG_KEY', 'ig-' + Utilities.getUuid().slice(0, 8));
  const url = ScriptApp.getService().getUrl() + '?ig=' + props.getProperty('IG_KEY');
  console.log('ManyChat → External Request → POST to:\n' + url + '\n\nBody (JSON), using ManyChat\'s "Add Full Contact Data"/fields:\n' +
    '{"name": "{{full_name}}", "email": "{{email}}", "phone": "{{phone}}", "ig_username": "{{ig_username}}", "message": "{{last_input_text}}", "interest": "{{interest}}", "source": "dm"}\n\n' +
    'In Response mapping, map $.reply to a custom field (e.g. shawna_reply) and send it as the next message. For comment automations use "source": "comment" and {{last_comment_text}} or the comment field.\n\n' +
    'Only add "text_ok": "yes" if your flow asked "Is it OK if I text you?" and they said yes.');
}

function weeklyFubDigest() {
  const {rows, counts} = scoreFubDatabase();
  const e = x => String(x || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const line = ({p, s}) => `<tr><td style="padding:6px 10px 6px 0"><a href="https://app.followupboss.com/2/people/view/${p.id}" style="color:#111;font-weight:600">${e(p.name || p.firstName)}</a></td><td style="padding:6px 10px 6px 0;color:#444">${e(((p.phones || [])[0] || {}).value || '')}</td><td style="padding:6px 0;color:#666">${e(s.why)}</td></tr>`;
  const section = (title, list) => list.length ? `<h3 style="margin:18px 0 6px">${title} (${list.length})</h3><table style="border-collapse:collapse;font-size:14px">${list.slice(0, 15).map(line).join('')}</table>` : '';
  const notContacted = rows.filter(r => /NOT CONTACTED/.test(r.s.next));
  const hot = rows.filter(r => r.s.tier === 'Hot' && notContacted.indexOf(r) < 0);
  const quiet = rows.filter(r => r.s.tier === 'Warm' && /quiet/.test(r.s.why));
  const signed = rows.filter(r => /signed a buyer agreement/.test(r.s.why));
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#111;max-width:720px">
    <h2 style="margin:0 0 6px">Your week in Follow Up Boss</h2>
    <p style="color:#555;margin:0 0 10px">${TIER_ORDER.filter(t => counts[t]).map(t => `<b>${counts[t]}</b> ${t}`).join(' · ')}</p>
    ${section('Call today: new leads not contacted yet', notContacted)}${section('Hot', hot)}${section('Signed buyer agreements', signed)}${section('Warm but going quiet', quiet)}
    <p style="margin-top:18px"><a href="${getSS().getUrl()}">Open the full FUB Scorecard</a></p></div>`;
  MailApp.sendEmail({to: NOTIFY_EMAIL, subject: `Who to call this week: ${(counts.Hot || 0) + notContacted.length} priority leads`, htmlBody: html, name: 'juliancrider.com'});
}

/** Run once: sends the digest every Monday morning. */
function setupWeeklyDigest() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'weeklyFubDigest').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('weeklyFubDigest').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(7).inTimezone('America/Los_Angeles').create();
  console.log('Weekly digest scheduled for Mondays around 7am Pacific.');
}

/** Run once: re-scores everyone in Follow Up Boss every morning around 7am Pacific (so the funnel emails land as people wake up) and adds Hot/Warm tags,
 *  so your FUB automations start the right action plan while you sleep. Check the "FUB Scorecard" tab each morning. */
function setupNightlyScoring() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'scoreFubDatabase').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('scoreFubDatabase').timeBased().everyDays(1).atHour(7).inTimezone('America/Los_Angeles').create();
  console.log('Daily scoring + emails scheduled for around 7am Pacific.');
}

/** Start the sheet import over from the top (only needed if you want to re-send everything). */
function resetSheetImport() {
  ['Sign-Ins', 'Website Leads'].forEach(t => PropertiesService.getScriptProperties().deleteProperty('FUB_IMPORT_' + t));
}

/** Run once after adding FUB_API_KEY: creates a "FUB Test" lead in Follow Up Boss (delete it after). */
function testFub() {
  sendToFub('Website Leads', {type: 'Consultation: Test', name: 'FUB Test', email: 'fub-test@example.com',
    phone: '7025550100', timeline: 'Just exploring', notes: 'Test from the script editor — safe to delete'});
}

// ============================================================
// EMAIL TEMPLATES — run loadFubTemplates once to add the Hot/Warm/Legacy plan emails to Follow Up Boss.
// Safe to run again: templates that already exist (same name) are skipped.
// ============================================================
const SIG_FULL = 'Julián J. Crider<br>702-498-2571 · juliancrider.com', SIG = 'Julián';
const FUB_TEMPLATES = [
  ['Hot 1 - Quick question', 'Quick question, %contact_first_name%', [
    'Hi %contact_first_name%,',
    'Thanks for reaching out. You probably have a dozen agents and websites in your inbox right now, so I\'ll keep this short.',
    'What would have to be true for the next home to feel like the right one?',
    'Reply with one line. I read every one myself.', SIG_FULL]],
  ['Hot 2 - Homes I\'d look at', 'The homes I\'d look at if I were you', [
    'Hi %contact_first_name%,',
    'I pulled a few homes that fit what you were looking at, including one or two that aren\'t getting much attention online yet.',
    'Would you be opposed to me sending them over? If the timing\'s off, just say "not now". No hard feelings.', SIG]],
  ['Hot 3 - Is it the market', 'Is it the market?', [
    'Hi %contact_first_name%,',
    'A lot of people I talk to right now feel like they might buy at the wrong time: rates, prices, all of it. It\'s a fair concern.',
    'How would you know it\'s the right time for you?',
    'If it helps, I can walk you through what\'s actually happening in your price range. Ten minutes, no pressure.', SIG]],
  ['Hot 4 - Close your file', 'Should I close your file?', [
    'Hi %contact_first_name%,',
    'I haven\'t heard back, which usually means one of three things: you found a home, the timing changed, or my emails are hitting the wrong inbox.',
    'Is it a bad idea for me to keep sending homes your way? Just reply "keep" or "stop". Either is fine.', SIG]],
  ['Warm 1 - No rush', 'No rush, %contact_first_name%', [
    'Hi %contact_first_name%,',
    'It sounds like the timing isn\'t quite right yet, and that\'s completely okay. Most of my clients took months between "just looking" and "let\'s go."',
    'What would you want to know now so you\'re ready when the time comes?', SIG_FULL]],
  ['Warm 2 - Market check', 'What homes are doing in Las Vegas right now', [
    'Hi %contact_first_name%,',
    'The Las Vegas market changes month to month, and what\'s true for one price range often isn\'t true for another.',
    'If you tell me the area and price range you have in mind, I\'ll send you a quick, honest snapshot of what\'s selling, how fast, and for how much.',
    'How would that change your plans, if at all?', SIG]],
  ['Warm 3 - Home value', 'Curious what your home is worth?', [
    'Hi %contact_first_name%,',
    'If you own now, you\'re probably wondering what your place would sell for. Would it be a bad idea for me to put together a real number for you, not a Zestimate?',
    'It takes me a day, and there\'s no obligation.', SIG]],
  ['Warm 4 - What makes the difference', 'What finally made the difference', [
    'Hi %contact_first_name%,',
    'Most of the families I help were "just looking" for months. What finally made the difference was usually one thing: the right home that never hit Zillow, a payment that finally worked, or a change in life that made the timing obvious.',
    'How close are you to your version of that?', SIG]],
  // Legacy re-introduction (old sphere contacts): reconnect, website, home value, socials, referral.
  ['Legacy 1 - It\'s been a while', 'It\'s been a while, %contact_first_name%', [
    'Hi %contact_first_name%,',
    'It\'s been a while, and I\'ll admit this email is overdue.',
    'I\'m still helping people buy and sell here in Las Vegas, now with Boeckle & Co., and I just finished building a new home base: <a href="https://juliancrider.com">juliancrider.com</a>. Homes, neighborhood guides, and a quick home-value check, all in one place.',
    'No ask here. I just didn\'t want to be the person who only reaches out when they need something.',
    'What\'s new with you?', SIG_FULL]],
  ['Legacy 2 - Equity check', 'You might be sitting on more than you think', [
    'Hi %contact_first_name%,',
    'A lot of people I\'ve worked with over the years are sitting on more equity than they realize, and most have never had anyone run a real number for them.',
    'Would it be a bad idea for me to put one together for your place? Not a Zestimate. It takes me a day, and there\'s no obligation.',
    'Or if you\'re curious first, there\'s a quick home-value check on <a href="https://juliancrider.com">juliancrider.com</a>.', SIG]],
  ['Legacy 3 - Where I share the good stuff', 'Where I share the good stuff', [
    'Hi %contact_first_name%,',
    'I\'ve started sharing what I see every day: new homes before they get crowded, honest market updates, and the Las Vegas spots locals actually go to.',
    'It\'s all on <a href="https://juliancrider.com">juliancrider.com</a>, with links to my Instagram and YouTube.',
    'What would you want to see more of?', SIG]],
  ['Legacy 4 - A small favor', 'Would you be against a small favor?', [
    'Hi %contact_first_name%,',
    'Most of my business comes from people like you, so I\'ll just ask.',
    'If someone you know mentions moving to, from, or around Las Vegas, would you be opposed to passing along my name? I\'ll take great care of them, and I\'ll keep you in the loop.',
    'Either way, it\'s good to be back in touch.', SIG_FULL]]
];

function loadFubTemplates() {
  const existing = (fubFetch('templates?limit=100', null, 'get').templates || []).map(t => t.name);
  const made = [], skipped = [];
  FUB_TEMPLATES.forEach(([name, subject, paras]) => {
    if (existing.indexOf(name) >= 0) return skipped.push(name);
    const t = fubFetch('templates', {name, subject, body: paras.map(x => `<p>${x}</p>`).join('')});
    made.push(`${name} (id ${t.id})`);
  });
  console.log(`Created ${made.length}: ${made.join(', ') || 'none'}\nAlready there: ${skipped.join(', ') || 'none'}`);
}

// ============================================================
// BUYER CONFIRMATION — branded email to the buyer after a showing request
// ============================================================
function confirmShowing(d, signUrl) {
  const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const first = esc(String(d.name || '').trim().split(/\s+/)[0] || 'there');
  const when = [d.timeline, (String(d.notes || '').match(/Preferred time: ([^|]+)/) || [])[1]].filter(Boolean).map(s => esc(s.trim())).join(', ');
  const hasAgent = /Working with agent: Yes, with a signed/.test(d.notes || '');
  const body = hasAgent
    ? `<p>Thanks for your interest in ${d.property ? `<b>${esc(d.property)}</b>` : 'seeing homes'}. Since you have a signed agreement with another agent, they should schedule this tour for you, and they'll be able to get you in quickly.</p>
       <p>If anything changes, or you have questions about the home or the neighborhood, I'm always happy to help.</p>`
    : !d.property ? `<p>Thanks for reaching out about seeing homes${when ? ` (${when})` : ''}. I'll be in touch shortly to hear what you're looking for, then line up the homes worth seeing.</p>
       <p>Before any tour, Nevada requires a short written buyer agreement. Mine is non-exclusive and covers only the one home you tour, so you're free to work with anyone else. ${signUrl ? `<a href="${signUrl}">Here it is to look over</a>, along with the Nevada Duties Owed form. Once we pick the home, I'll fill it in and you can sign in about a minute.` : 'Once we pick a home, I\'ll send it to sign. It takes about a minute.'}</p>`
    : `<p>Thanks for requesting a showing of <b>${esc(d.property)}</b>${when ? ` (${when})` : ''}. I'll confirm a time with you shortly.</p>
       <p style="margin:18px 0 6px"><b>What happens next</b></p>
       <ol style="margin:0 0 14px 18px;padding:0">
         <li style="margin-bottom:6px">I confirm the day and time with you.</li>
         <li style="margin-bottom:6px">${signUrl ? 'Sign' : 'You get'} a short buyer agreement${signUrl ? '' : ' to e-sign'}. It's <b>non-exclusive and covers only this one home</b>, so you're free to work with anyone else. Nevada requires a written agreement before any tour, and it takes about a minute.${signUrl ? `<br><a href="${signUrl}" style="display:inline-block;margin-top:10px;background:#000;color:#fff;text-decoration:none;font-weight:700;padding:11px 18px;border-radius:999px">Review &amp; sign</a>` : ''}</li>
         <li>We meet at the home. If you're financing, bring your pre-approval letter if you have one.</li>
       </ol>`;
  const html = `<div style="background:#f4f4f5;padding:24px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">
    <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden">
      <div style="background:#000;color:#fff;padding:20px 24px;font-size:18px;font-weight:700">Julián J. Crider <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#d13438;margin-left:4px"></span></div>
      <div style="padding:24px;color:#1c1c1e;font-size:15px;line-height:1.55">
        <p style="font-size:20px;font-weight:700;margin:0 0 12px">Hi ${first}, your showing request is in.</p>
        ${body}
        <p style="margin:18px 0 0">Talk soon,<br><b>Julián J. Crider</b><br><span style="color:#6e6e73">Las Vegas Realtor® · <a href="tel:+17024982571" style="color:#6e6e73">702-498-2571</a> · <a href="https://juliancrider.com" style="color:#6e6e73">juliancrider.com</a></span></p>
      </div>
    </div>
    <p style="max-width:560px;margin:12px auto 0;text-align:center;color:#8e8e93;font-size:11px">You're receiving this because you requested a showing on juliancrider.com. Reply to this email with any questions.</p>
  </div>`;
  MailApp.sendEmail({
    to: String(d.email).trim(), replyTo: NOTIFY_EMAIL, name: 'Julián J. Crider',
    subject: hasAgent ? 'About your showing request' : 'Your showing request: ' + String(d.property || '').slice(0, 60),
    htmlBody: html, body: html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  });
}

// ============================================================
// BUYER AGREEMENT — single-property, non-exclusive, signed on juliancrider.com/sign.html
// Broker-approved (3% fee). Live by default; set the Script Property AGREEMENT_LIVE to "no" to pause.
// The buyer also acknowledges Nevada's Duties Owed by a Nevada Real Estate Licensee (form 525)
// with the same signature. previewAgreement() creates a test link.
// Optional Script Properties (Project Settings > Script Properties) override the defaults:
//   AGREEMENT_LIVE "no" to pause · BUYER_FEE · AGREEMENT_TERM_DAYS (30) · PROTECTION_DAYS (30)
//   LICENSEE_NAME · LICENSE_NUMBER · BROKERAGE · BROKER_NAME (Landon Boeckle) · BROKER_LICENSE (B.1001882)
// ============================================================
const SIGN_PAGE = 'https://juliancrider.com/sign.html';
const AGREEMENT_TAB = {name: 'Buyer Agreements', color: '#000000',
  headers: ['Created', 'Agreement ID', 'Buyer', 'Email', 'Phone', 'Property', 'Fee', 'Term (days)', 'Status', 'Signed at', 'Signed name', 'Signed PDF']};

function agreementSettings() {
  const p = PropertiesService.getScriptProperties(), g = (k, d) => p.getProperty(k) || d;
  return {live: g('AGREEMENT_LIVE', 'yes') !== 'no', fee: g('BUYER_FEE', '3% of the purchase price'), termDays: Number(g('AGREEMENT_TERM_DAYS', 30)),
    protectDays: Number(g('PROTECTION_DAYS', 30)), licensee: g('LICENSEE_NAME', 'Julián J. Crider'), licenseNo: g('LICENSE_NUMBER', 'S.0177760'),
    brokerage: g('BROKERAGE', 'Boeckle & Co.'), brokerName: g('BROKER_NAME', 'Landon Boeckle'), brokerLicense: g('BROKER_LICENSE', 'B.1001882')};
}

const AGREEMENT_TBD = 'To be confirmed with Julián (the home you choose to tour)';
function createAgreement(d) {
  const s = agreementSettings(), id = Utilities.getUuid();
  ensureTab(getSS(), AGREEMENT_TAB).appendRow([new Date().toLocaleString('en-US', {timeZone: 'America/Los_Angeles'}), id, d.name, d.email, d.phone, d.property,
    s.fee, s.termDays, 'Sent', '', '', ''].map(cell));
  return SIGN_PAGE + '?id=' + id;
}

// Duties Owed on its own (Nov 13, Julián: every flow signs the Nevada Duties Owed, sellers too). Stored in the same
// Buyer Agreements tab with property "DUTIES ONLY · seller" / "DUTIES ONLY · buyer".
const DUTIES_ONLY = 'DUTIES ONLY · ';
function isDutiesOnly(a) { return String(a && a.property || '').indexOf(DUTIES_ONLY) === 0; }
function dutiesRole(a) { return /seller/i.test(String(a && a.property || '')) ? 'seller' : 'buyer'; }
/** A signing link for just the Duties Owed form (role: 'seller' or 'buyer'). */
function createDutiesLink(name, email, phone, role, opt) {
  opt = opt || {};
  // Unrepresented party (Dec 14, the 31-home portfolio): Julián works for a BUYER (opt.actingFor) and the seller signs that they
  // received the form. Stored as "DUTIES ONLY · seller · unrep · for=<client> · extra=yes|no".
  const unrep = opt.actingFor ? ' · unrep · for=' + String(opt.actingFor).replace(/·/g, '').trim() + ' · extra=' + (opt.extra ? 'yes' : 'no') : '';
  return createAgreement({name: name, email: email, phone: phone || '', property: DUTIES_ONLY + (role === 'seller' ? 'seller' : 'buyer') + unrep});
}
// {client, extra} when Julián acts for the other side and the signer is unrepresented; null otherwise.
function dutiesUnrep(a) {
  const m = String(a && a.property || '').match(/· unrep · for=([^·]+?) · extra=(yes|no)/);
  return m ? {client: m[1].trim(), extra: m[2] === 'yes'} : null;
}

function findAgreement(id) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const sheet = getSS().getSheetByName(AGREEMENT_TAB.name);
  if (!sheet) return null;
  const v = sheet.getDataRange().getDisplayValues();
  for (let r = 1; r < v.length; r++) if (v[r][1] === id) {
    const [created, , buyer, email, phone, property, fee, termDays, status, signedAt, signedName, pdf] = v[r];
    return {sheet, row: r + 1, data: {created, id, buyer, email, phone, property, fee, termDays: Number(termDays) || 30, status, signedAt, signedName, pdf}};
  }
  return null;
}

function getAgreement(id) {
  const a = findAgreement(id);
  if (!a) return json({ok: false, error: 'This signing link is not valid. Please contact Julián.'});
  const s = agreementSettings();
  if (isDutiesOnly(a.data)) return json({ok: true, live: true, status: a.data.status, buyer: a.data.buyer, dutiesOnly: true, role: dutiesRole(a.data), duties: dutiesHtml(a.data, s, '')});
  return json({ok: true, live: s.live, status: a.data.status, buyer: a.data.buyer, property: a.data.property, reviewOnly: a.data.property === AGREEMENT_TBD, html: agreementHtml(a.data, s), duties: dutiesHtml(a.data, s, '')});
}

// The agreement wording (shared by the signing page and the signed PDF).
function agreementHtml(a, s) {
  const e = x => String(x || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<h1>Single-Property Non-Exclusive Buyer Representation Agreement</h1>
<p><b>Buyer:</b> ${e(a.buyer)}<br><b>Broker:</b> ${e(s.brokerage)} (${e(s.brokerName)}, broker, license ${e(s.brokerLicense)}), through licensee ${e(s.licensee)}${s.licenseNo ? ` (Nevada license #${e(s.licenseNo)})` : ''}<br><b>Property:</b> ${e(a.property)}</p>
<h2>1. What this covers</h2><p>Buyer engages Broker to show and provide services for <b>only the Property listed above</b>. This agreement is <b>non-exclusive</b>: Buyer is free to work with any other agent on any other property, and nothing here limits that.</p>
<h2>2. How long it lasts</h2><p>This agreement starts when Buyer signs it and ends ${a.termDays} days later at 11:59 p.m., or at closing if Buyer is under contract to buy the Property, whichever is later. Either party may cancel at any time with written notice (email is fine), unless Buyer is already under contract to buy the Property.</p>
<h2>3. Broker's services</h2><p>Broker will make good-faith efforts to show the Property, share information about it, and, if Buyer chooses, help Buyer prepare, negotiate and complete an offer and purchase.</p>
<h2>4. Broker's compensation</h2><p>If Buyer buys the Property during this agreement, or within ${s.protectDays} days after it ends, Buyer agrees Broker is owed <b>${e(s.fee)}</b>, due at closing. <b>This fee is not set by law and is fully negotiable.</b> Buyer may ask that the seller pay all or part of it as part of the offer, and Broker will help negotiate that. Broker will not accept more than this amount from all sources combined.</p>
<h2>5. Other buyers and dual agency</h2><p>Broker may work with other buyers interested in the same or similar properties. If Broker would also represent the seller of the Property, Broker must first obtain Buyer's written consent on Nevada's Consent to Act form.</p>
<h2>6. Nevada disclosures</h2><p>Buyer acknowledges receiving the Nevada <i>Duties Owed by a Nevada Real Estate Licensee</i> disclosure (form 525), included with this agreement.</p>
<h2>7. Wire fraud warning</h2><p>Criminals target real estate payments. Broker will never send wiring instructions by email. Always confirm wiring instructions by phone with the title or escrow company, using a number you find independently, before sending money.</p>
<h2>8. Fair housing</h2><p>Broker follows all federal, state and local fair housing laws and does not discriminate against anyone.</p>
<h2>9. Nevada law</h2><p>Nevada law governs this agreement.</p>
<h2>10. Electronic signature</h2><p>Buyer agrees to sign electronically and agrees that an electronic signature has the same effect as a handwritten one. Buyer will receive a signed copy by email.</p>`;
}

// Nevada Real Estate Division form 525, filled in for the buyer side.
function dutiesHtml(a, s, dual, initials) {
  const e = x => String(x || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const box = on => on ? '&#9746;' : '&#9744;';
  const ini = initials ? e(initials) : '______', un = dutiesUnrep(a);
  return `<h1>Duties Owed by a Nevada Real Estate Licensee</h1>
<p><i>This form does not constitute a contract for services nor an agreement to pay compensation.</i></p>
<p>In Nevada, a real estate licensee is required to provide a form setting forth the duties owed by the licensee to: a) each party for whom the licensee is acting as an agent in the real estate transaction, and b) each unrepresented party to the real estate transaction, if any.</p>
<p><b>Licensee:</b> The licensee in the real estate transaction is <b>${e(s.licensee)}</b> whose license/permit number is <b>${e(s.licenseNo)}</b>.<br>
The licensee is acting for <b>${e(un ? un.client : a.buyer)}</b>, who is/are the ${box(!un && dutiesRole(a) === 'seller' && isDutiesOnly(a))} Seller/Landlord ${box(!!un || !(dutiesRole(a) === 'seller' && isDutiesOnly(a)))} Buyer/Tenant.<br>
<b>Broker:</b> The Broker is <b>${s.brokerName ? e(s.brokerName) : 'the designated broker of ' + e(s.brokerage)}</b>, whose company is <b>${e(s.brokerage)}</b>.<br>
Are there additional licensees involved in this transaction? ${box(!!(un && un.extra))} Yes ${box(!(un && un.extra))} No${un && un.extra ? ' (Supplemental form 525A is provided with this form.)' : ''}</p>${un ? `<p><b>${e(a.buyer)}</b>, you are receiving this form as an <b>unrepresented party</b>: the licensee above works for the buyer, not for you. The duties owed to all parties (below) still apply to you.</p>` : ''}
<h2>Licensee's duties owed to all parties</h2><p>A Nevada real estate licensee shall: 1. Not deal with any party to a real estate transaction in a manner which is deceitful, fraudulent or dishonest. 2. Exercise reasonable skill and care with respect to all parties to the real estate transaction. 3. Disclose to each party to the real estate transaction as soon as practicable: a. any material and relevant facts, data or information which licensee knows, or with reasonable care and diligence the licensee should know, about the property; b. each source from which licensee will receive compensation. 4. Abide by all other duties, responsibilities and obligations required of the licensee in law or regulations.</p>
<h2>Licensee's duties owed to the client</h2><p>A Nevada real estate licensee shall: 1. Exercise reasonable skill and care to carry out the terms of the brokerage agreement and the licensee's duties in the brokerage agreement or property management agreement; 2. Not disclose, except to the licensee's broker, confidential information relating to a client for 1 year after the revocation or termination of the brokerage agreement, unless licensee is required to do so by court order or the client gives written permission; 3. Seek a sale, purchase, option, rental or lease of real property at the price and terms stated in the brokerage agreement or at a price acceptable to the client; 4. Present all offers made to, or by the client as soon as practicable, unless the client chooses to waive the duty of the licensee to present all offers and signs a waiver of the duty on a form prescribed by the Division; 5. Disclose to the client material facts of which the licensee has knowledge concerning the real estate transaction; 6. Advise the client to obtain advice from an expert relating to matters which are beyond the expertise of the licensee; and 7. Account to the client for all money and property the licensee receives in which the client may have an interest.</p>
<h2>Duties owed by a broker who assigns different licensees affiliated with the brokerage to separate parties</h2><p>Each licensee shall not disclose, except to the real estate broker, confidential information relating to client.</p>
<h2>Licensee acting for both parties</h2><p>The Licensee <b>MAY [${dual === 'MAY' ? ini : '______'}]</b> OR <b>MAY NOT [${dual === 'MAY NOT' ? ini : '______'}]</b> in the future act for two or more parties who have interests adverse to each other. In acting for these parties, the licensee has a conflict of interest. Before a licensee may act for two or more parties, the licensee must give you a "Consent to Act" form to sign.</p>
<p><b>I/We acknowledge receipt of a copy of this list of licensee duties, and have read and understand this disclosure.</b></p>
<p style="font-size:12px;color:#666">Nevada Real Estate Division form 525, revised 10/03/2023.</p>`;
}

function signAgreement(d) {
  const a = findAgreement(String(d.id || ''));
  if (!a) return json({ok: false, error: 'This signing link is not valid. Please contact Julián.'});
  if (a.data.status === 'Signed') return json({ok: true, already: true});
  if (a.data.property === AGREEMENT_TBD) return json({ok: false, error: 'Julián will add the home address first, then send you the link to sign.'});
  const name = String(d.typedName || '').trim(), sig = String(d.signature || '');
  if (name.length < 2 || d.consent !== true) return json({ok: false, error: 'Please type your full name and check all the boxes.'});
  if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(sig) || sig.length > 400000) return json({ok: false, error: 'Please draw your signature in the box.'});
  const dual = String(d.dualAgency || '');
  if (d.dutiesAck !== true || ['MAY', 'MAY NOT'].indexOf(dual) < 0) return json({ok: false, error: 'Please choose MAY or MAY NOT and acknowledge the Duties Owed form.'});
  const initials = name.split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0, 4);
  const s = agreementSettings(), when = new Date().toLocaleString('en-US', {timeZone: 'America/Los_Angeles'});
  if (isDutiesOnly(a.data)) return signDutiesOnly(a, d, s, name, sig, dual, initials, when);
  const e = x => String(x || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const doc = `<html><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;font-size:11pt;line-height:1.45;color:#111}h1{font-size:16pt}h2{font-size:11.5pt;margin:14px 0 4px}.sig{margin-top:22px;border-top:1px solid #000;padding-top:10px}.audit{margin-top:18px;font-size:8.5pt;color:#555}</style></head><body>
${s.live ? '' : '<p style="color:#b00;font-weight:bold">DRAFT FOR BROKER REVIEW: not a binding agreement.</p>'}
${agreementHtml(a.data, s)}
<div class="sig"><p><b>Buyer signature</b></p><img src="${sig}" style="height:70px"><p>${e(name)}<br>Signed ${e(when)} (Pacific)</p>
<p><b>Broker:</b> ${e(s.brokerage)} (broker ${e(s.brokerName)}, license ${e(s.brokerLicense)}), by ${e(s.licensee)}${s.licenseNo ? `, Nevada license #${e(s.licenseNo)}` : ''}</p></div>
<div style="page-break-before:always"></div>
${dutiesHtml(a.data, s, dual, initials)}
<div class="sig"><p><b>Buyer/Tenant</b></p><img src="${sig}" style="height:70px"><p>${e(name)}<br>Date/time: ${e(when)} (Pacific)</p></div>
<div class="audit">Signed electronically on juliancrider.com. Buyer chose: licensee ${e(dual)} act for two or more parties (initials ${e(initials)}). Agreement ID ${e(a.data.id)}. Buyer email ${e(a.data.email)}. Device: ${e(String(d.ua || '').slice(0, 200))}.</div></body></html>`;
  const pdf = Utilities.newBlob(doc, 'text/html', 'agreement.html').getAs('application/pdf')
    .setName(`Buyer Agreement - ${name} - ${String(a.data.property).slice(0, 60)}.pdf`.replace(/[\\/:*?"<>|]/g, ''));
  const file = driveFolder('Signed Buyer Agreements').createFile(pdf);
  a.sheet.getRange(a.row, 9, 1, 4).setValues([['Signed', when, cell(name), file.getUrl()]]);
  MailApp.sendEmail({to: a.data.email, cc: NOTIFY_EMAIL, replyTo: NOTIFY_EMAIL, name: 'Julián J. Crider',
    subject: 'Your signed buyer agreement: ' + String(a.data.property).slice(0, 60), attachments: [pdf],
    htmlBody: `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;font-size:15px;line-height:1.55;color:#1c1c1e"><p>Hi ${e(String(a.data.buyer).split(/\s+/)[0])},</p><p>Thanks for signing. Your copy of the one-home buyer agreement for <b>${e(a.data.property)}</b> is attached. I'll see you at the showing.</p><p>Julián J. Crider<br><span style="color:#6e6e73">702-498-2571 · juliancrider.com</span></p></div>`});
  try { tagInFub(a.data.email, ['Agreement signed'], `Signed single-property buyer agreement for ${a.data.property} on ${when}. PDF: ${file.getUrl()}`); }
  catch (err) { console.error('FUB tag failed', err); }
  try { dealForAgreement(a.data.email, a.data.buyer, a.data.property); } catch (err) { console.error('Deal card failed', err); }
  return json({ok: true});
}

/** Signs a Duties-Owed-only link: PDF to Drive, copy to the client (cc Julián), FUB tag + note. */
function signDutiesOnly(a, d, s, name, sig, dual, initials, when) {
  const e = x => String(x || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), role = dutiesRole(a.data);
  const doc = `<html><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;font-size:11pt;line-height:1.45;color:#111}h1{font-size:16pt}h2{font-size:11.5pt;margin:14px 0 4px}.sig{margin-top:22px;border-top:1px solid #000;padding-top:8px}.audit{margin-top:18px;font-size:9pt;color:#555}</style></head><body>
${dutiesHtml(a.data, s, dual, initials)}
<div class="sig"><p><b>${role === 'seller' ? 'Seller/Landlord' : 'Buyer/Tenant'}</b></p><img src="${sig}" style="height:70px"><p>${e(name)}<br>Date/time: ${e(when)} (Pacific)</p></div>
<div class="audit">Signed electronically on juliancrider.com. Chose: licensee ${e(dual)} act for two or more parties (initials ${e(initials)}). ID ${e(a.data.id)}. Email ${e(a.data.email)}. Device: ${e(String(d.ua || '').slice(0, 160))}</div></body></html>`;
  const pdf = Utilities.newBlob(doc, 'text/html', 'duties.html').getAs('application/pdf').setName(('Duties Owed - ' + name + ' (' + role + ').pdf').replace(/[\\/:*?"<>|]/g, ''));
  const file = driveFolder('Signed Buyer Agreements').createFile(pdf);
  a.sheet.getRange(a.row, 9, 1, 4).setValues([['Signed', when, cell(name), file.getUrl()]]);
  if (validEmail(a.data.email)) MailApp.sendEmail({to: a.data.email, cc: NOTIFY_EMAIL, replyTo: NOTIFY_EMAIL, name: 'Julián J. Crider', subject: 'Your signed Duties Owed form', attachments: [pdf],
    htmlBody: '<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;font-size:15px;line-height:1.55;color:#1c1c1e"><p>Hi ' + e(String(a.data.buyer).split(/\s+/)[0]) + ',</p><p>Thanks for signing. Your copy of the Nevada Duties Owed form is attached for your records.</p><p>Julián</p></div>'});
  try { tagInFub(a.data.email, ['Duties Owed signed'], 'Signed the Nevada Duties Owed (' + role + ') on ' + when + '. PDF: ' + file.getUrl()); } catch (err) { console.error('FUB tag failed', err); }
  try { notifyJulian('✍🏾 ' + a.data.buyer + ' signed the Duties Owed', 'Saved to Drive and in Follow Up Boss.', '', a.data.buyer); } catch (err) {}
  return json({ok: true});
}

function tagInFub(email, tags, note) {
  if (!PropertiesService.getScriptProperties().getProperty('FUB_API_KEY') || !validEmail(email)) return;
  const found = fubFetch('people?limit=1&email=' + encodeURIComponent(email), null, 'get').people;
  if (!(found && found.length)) return;
  const merged = (found[0].tags || []).slice();
  tags.forEach(t => { if (merged.indexOf(t) < 0) merged.push(t); });
  fubFetch('people/' + found[0].id, {tags: merged}, 'put');
  if (note) fubFetch('notes', {personId: found[0].id, subject: 'Buyer agreement', body: note});
}

/** Creates a test agreement (works before AGREEMENT_LIVE) and logs the link for you and your broker to review. */
function previewAgreement() {
  const url = createAgreement({name: 'Test Buyer', email: NOTIFY_EMAIL, phone: '702-555-0100', property: '11616 Zagarolo Ln, Las Vegas, NV'});
  console.log('Open this to review and test-sign: ' + url);
}

/** Sends the buyer confirmation to you so you can see it (uses your notification email). */
function testShowingConfirmation() {
  confirmShowing({name: 'Julián Test', email: NOTIFY_EMAIL, property: '11616 Zagarolo Ln', timeline: 'This weekend',
    notes: 'Preferred time: Saturday after 2 pm | Pre-approved: Yes | Working with agent: No'});
}

/** Run once from the editor to approve permissions and send yourself a test lead. */
function testLead() {
  const res = doPost({postData: {contents: JSON.stringify({tab: 'Website Leads', type: 'Consultation: Test', name: 'Test Lead',
    phone: '7025550100', email: '', property: '', timeline: 'Just exploring', source: 'juliancrider.com', notes: 'Test from the script editor'})}});
  console.log(res.getContent());
  console.log(rates().getContent());
}

// ============================================================
// MORTGAGE RATES for the site's "Mortgage rates today" card
// Mortgage News Daily's daily index, cached for 3 hours.
// Falls back to Freddie Mac's weekly survey (30 and 15 year only).
// ============================================================
function rates() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('rates');
  if (hit) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);
  let out = null;
  try { out = mndRates(); } catch (err) { console.warn('MND', err); }
  if (!out) try { out = freddieRates(); } catch (err) { console.warn('Freddie Mac', err); }
  if (!out) return json({ok: false});
  const text = JSON.stringify(out);
  cache.put('rates', text, 3 * 60 * 60);
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.JSON);
}

function mndRates() {
  const res = UrlFetchApp.fetch('https://www.mortgagenewsdaily.com/mortgage-rates/mnd', {muteHttpExceptions: true, headers: {'User-Agent': 'Mozilla/5.0'}});
  if (res.getResponseCode() !== 200) return null;
  const text = res.getContentText()
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
  const products = {f30: '30 ?Yr\\.? Fixed', f15: '15 ?Yr\\.? Fixed', fha30: '30 ?Yr\\.? FHA', va30: '30 ?Yr\\.? VA', jumbo30: '30 ?Yr\\.? Jumbo'};
  const out = {};
  Object.keys(products).forEach(k => {
    const m = text.match(new RegExp(products[k] + '(?:(?!Yr)[^%]){0,40}?(\\d{1,2}\\.\\d{2})%\\s*([+-]?\\d+\\.\\d{2})?', 'i'));
    if (m) out[k] = {rate: +m[1], change: m[2] ? +m[2] : null};
  });
  if (!out.f30) return null;
  return {ok: true, source: 'Mortgage News Daily', asOf: Utilities.formatDate(new Date(), 'America/Los_Angeles', 'MMM d, yyyy'), rates: out};
}

function freddieRates() {
  const csv = UrlFetchApp.fetch('https://www.freddiemac.com/pmms/docs/PMMS_history.csv', {muteHttpExceptions: true}).getContentText().trim().split(/\r?\n/);
  const head = csv[0].split(','), last = csv[csv.length - 1].split(',');
  const col = name => last[head.indexOf(name)];
  if (!col('pmms30')) return null;
  return {ok: true, source: 'Freddie Mac weekly survey', asOf: last[0],
    rates: {f30: {rate: +col('pmms30'), change: null}, f15: {rate: +col('pmms15'), change: null}}};
}


// ============================================================
// TEXTING: blue iMessages from Julián's Mac (BlueBubbles server app, Messages signed in to his Apple ID).
// Script Properties: BB_URL (server address; BlueBubbles reports new ones by itself), BB_PASSWORD (server password),
// BB_KEY (made by setupTexting; secret part of the webhook URL). Run setupTexting once, paste the webhook URL it
// prints into BlueBubbles > API & Webhooks (events: New Messages, New Server URL), then run testText.
// Only contacts tagged "Text OK" are ever texted. "STOP" replies remove Text OK and add "Text Opt-Out".
// Texts from people who aren't in Follow Up Boss (friends, family) are ignored and never stored.
// ============================================================
const TEXTING = {webApp: 'https://script.google.com/macros/s/AKfycbzqOjOSjwfZynEC6uNUlhoewr9k34HKZhIfzKaUBScpcoZKHEQykJQJyEW7d9tETkK7/exec',
  myNumber: '+17024982571'};

function bbE164(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  const e = d.length === 10 ? '+1' + d : d.length === 11 && d[0] === '1' ? '+' + d : '';
  // Dec 11 (Dulcie Crawford 1997: a text to a 698 number came back "Error Invalid Number" 4 times; Julián: "make sure you don't
  // text a number that gets this response more than once, it could flag iMessage"): numbers that can't exist in the US/Canada
  // plan are not phone numbers at all: area code starting 0/1, middle digit 9 (reserved, never assigned), N11, exchange 0/1.
  return e && realNanp(e) ? e : '';
}
function realNanp(e) {
  const m = String(e).match(/^\+1([2-9])(\d)(\d)([2-9])\d{6}$/);
  return !!(m && m[2] !== '9' && !(m[2] === '1' && m[3] === '1'));
}
// Dec 11: the number to text for a FUB person: skips numbers FUB marked Invalid and landlines (Dulcie's 698 number was
// already "Invalid" in FUB and Shawna texted it anyway).
function goodPhones(p) {
  return (p && p.phones || []).filter(x => String(x.status || '') !== 'Invalid' && !x.isLandline && x.type !== 'landline').map(x => bbE164(x.value || '')).filter(Boolean);
}

function bbApi(path, body) {
  const p = PropertiesService.getScriptProperties(), url = p.getProperty('BB_URL'), pw = p.getProperty('BB_PASSWORD');
  if (!url || !pw) throw new Error('Texting is not set up yet: add BB_URL and BB_PASSWORD in Script Properties.');
  const res = UrlFetchApp.fetch(url.replace(/\/+$/, '') + '/api/v1/' + path + (path.indexOf('?') < 0 ? '?' : '&') +
    'password=' + encodeURIComponent(pw), body ? {method: 'post', contentType: 'application/json', payload: JSON.stringify(body),
    muteHttpExceptions: true} : {muteHttpExceptions: true});
  const code = res.getResponseCode();
  if (code >= 300) {
    let why = res.getContentText();
    try { const j = JSON.parse(why); why = [j.message, j.error && (j.error.message || j.error)].filter(Boolean).join(': '); } catch (e) {}
    throw new Error('Texting Mac answered ' + code + ': ' + String(why).replace(/\\"/g, '"').slice(0, 900) +
      (code === 404 || code === 502 || code === 530 ? ' (is the Mac on and BlueBubbles open?)' : ''));
  }
  return JSON.parse(res.getContentText() || '{}');
}

/** Sends one iMessage (falls back to a green SMS for non-iPhones, if Text Message Forwarding is on). */
/** Downloads an audio attachment from the texting Mac and turns it into text (Groq Whisper, free plan). */
function transcribeAudio(att) {
  const props = PropertiesService.getScriptProperties(), key = props.getProperty('GROQ_API_KEY');
  if (!key || !att || !att.guid) return '';
  const url = props.getProperty('BB_URL').replace(/\/+$/, '') + '/api/v1/attachment/' + encodeURIComponent(att.guid) + '/download?password=' + encodeURIComponent(props.getProperty('BB_PASSWORD'));
  let res;
  for (let i = 0; i < 3; i++) {  // a brand-new attachment can take a few seconds to finish arriving on the Mac
    res = UrlFetchApp.fetch(url, {muteHttpExceptions: true});
    if (res.getResponseCode() < 300 && res.getBlob().getBytes().length > 1000) break;
    Utilities.sleep(4000);
  }
  if (res.getResponseCode() >= 300) throw new Error('download ' + res.getResponseCode());
  const name = String(att.transferName || 'audio.m4a').replace(/\.caf$/i, '.m4a');
  const blob = res.getBlob().setName(name);
  const r = UrlFetchApp.fetch('https://api.groq.com/openai/v1/audio/transcriptions', {method: 'post', muteHttpExceptions: true, headers: {Authorization: 'Bearer ' + key},
    payload: {file: blob, model: props.getProperty('GROQ_WHISPER_MODEL') || 'whisper-large-v3-turbo', response_format: 'json'}});
  if (r.getResponseCode() >= 300) throw new Error('Groq audio ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200));
  return String(JSON.parse(r.getContentText()).text || '').trim();
}

function bbSend(phone, text) {
  // One send at a time per person, so two of Shawna's messages never cross and arrive out of order (Nov 12).
  const busyKey = 'BUSY_' + String(phone).replace(/\D/g, '').slice(-10), cache = CacheService.getScriptCache();
  for (let i = 0; i < 4 && cache.get(busyKey); i++) Utilities.sleep(2500);
  cache.put(busyKey, '1', 12);
  try { return bbSendNow(phone, text); } finally { try { cache.remove(busyKey); } catch (e) {} }
}
// Blue or green (Nov 20, Julián: "add blue and green to each text"): the last send's service, shown on the FUB "Text sent"
// note's subject: "Text sent · 🔵 blue (iMessage)" or "Text sent · 🟢 green (SMS)". Green texts are the ones carriers see.
let BB_LAST_SERVICE = '';
function textSentSubject(base) {
  const b = base || 'Text sent';
  if (BB_LAST_SERVICE === 'duplicate') return b.replace(/^Text sent/, 'Text NOT sent') + ' · duplicate blocked';
  const fails = BB_PART_FAILS.length ? ' · ⚠️ didn\'t go through: ' + BB_PART_FAILS.join(', ') : '';
  return (BB_LAST_SERVICE ? b + ' · ' + (/^SMS/i.test(BB_LAST_SERVICE) ? '🟢 green (SMS)' : '🔵 blue (iMessage)') : b) + fails;
}
function bbSendNow(phone, text) {
  // iPhone users sometimes text from their Apple ID email instead of their number: reply to that address too.
  const to = bbE164(phone) || (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(phone || '').trim()) ? String(phone).trim().toLowerCase() : '');
  if (!to) throw new Error('Not a US mobile number: ' + phone);
  text = darkHands(text);
  if (textingOff()) throw new Error('Texting is off until iMessage is back (Settings: TEXTING = on)');
  if (bbOptedOut(to) && to !== bossNumber() && !isOwnNumber(to)) throw new Error('Not sent: ' + to + ' replied STOP');
  if (PropertiesService.getScriptProperties().getProperty('NOTEXT_' + to)) throw new Error('Not sent: the carrier said ' + to + ' is not a textable number');
  if (bossTextsPaused(to)) { console.log('Text to Julián held (his phone is off until ' + BOSS_PAUSE_UNTIL + '): ' + String(text).slice(0, 80)); return {service: 'paused', result: null}; }
  // Never double-send (Julián, Nov 20, after Emilee and 6 others got the Thanksgiving text twice): the same text to the same
  // number within 6 hours is refused, whatever sent it (logged "Text NOT sent · duplicate blocked").
  const dupKey = 'SENT_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, to + '|' + String(text).replace(/\s+/g, ' ').trim()));
  const dupCache = CacheService.getScriptCache();
  if (dupCache.get(dupKey)) { console.log('Not sent: the same text already went to ' + to + ' in the last 6 hours'); BB_LAST_SERVICE = 'duplicate'; return {service: 'skipped-duplicate', result: null}; }
  dupCache.put(dupKey, '1', 21600);
  try { textGuardCount(bossNumber() === to); } catch (e) { try { dupCache.remove(dupKey); } catch (e2) {} throw e; }
  // Texts to clients (not Julián's own phones) get human spacing: no wall of text (Julián, Nov 14).
  try { const pr = PropertiesService.getScriptProperties(), boss = bbE164(pr.getProperty('ALERT_TEXT_TO') || pr.getProperty('TEST_TEXT_TO') || '');
    if (to !== boss && !isOwnNumber(to)) text = textParagraphs(text); } catch (e) {}
  // Dec 12 (Derek Zambon got the Rustic Ridge text 6+ times): each send reached him but reported "Not Delivered"/an error, the
  // 6-hour duplicate block was cleared and the queue retried every 15 min. Before ANY text to a client, read their real
  // Messages threads: the same words already sent from here in the last 6 hours = never send again.
  if (to !== bossNumber() && !isOwnNumber(to) && bbAlreadySent(to, text, Date.now() - 6 * 36e5))
    { console.log('Not sent: the same text is already in the thread with ' + to); BB_LAST_SERVICE = 'duplicate'; return {service: 'skipped-duplicate', result: null}; }
  // Anything the script sends counts as Shawna's, so its echo is never logged as "Text from Julián" (Nov 14: 3 copies on Randall).
  try { PropertiesService.getScriptProperties().setProperty('AI_SENDING_' + to, String(Date.now())); } catch (e) {}
  // Existing conversation: send into it. New number: on this Mac's macOS (10.14) Messages can't address an unknown
  // "buddy", so start a new chat with the message instead. iMessage first, then green SMS (needs Text Message Forwarding).
  BB_LAST_SERVICE = '';
  const known = PropertiesService.getScriptProperties().getProperty('BB_CHAT_' + to);
  const tries = (known ? [[known.split(';')[0] + ', the chat they texted from', () => bbApi('message/text', {chatGuid: known, tempGuid: 'jc-' + Utilities.getUuid(), message: text, method: 'apple-script'})]] : []).concat([
    ['iMessage, existing chat', () => { bbChatExists('iMessage;-;' + to); return bbApi('message/text', {chatGuid: 'iMessage;-;' + to, tempGuid: 'jc-' + Utilities.getUuid(), message: text, method: 'apple-script'}); }],
    ['iMessage, new chat', () => bbApi('chat/new', {addresses: [to], message: text, service: 'iMessage', method: 'apple-script', tempGuid: 'jc-' + Utilities.getUuid()})],
    ['SMS, existing chat', () => { bbChatExists('SMS;-;' + to); return bbApi('message/text', {chatGuid: 'SMS;-;' + to, tempGuid: 'jc-' + Utilities.getUuid(), message: text, method: 'apple-script'}); }],
    ['SMS, new chat', () => bbApi('chat/new', {addresses: [to], message: text, service: 'SMS', method: 'apple-script', tempGuid: 'jc-' + Utilities.getUuid()})]]);
  // Dec 4 (Julián: "my iMessage is down… it turned off Shawna for weeks"): when his phone's line was off, Apple dropped his number
  // from iMessage and every text to him sat "Not Delivered" on the Mac while the script thought it went. Texts to HIS phone are
  // now checked: an undelivered iMessage → resend as green SMS and send SMS first for 12 h (BOSS_SMS_UNTIL), plus one email
  // telling him how to turn iMessage back on. If the SMS doesn't land either, it throws so bossTextSafe emails it to him.
  const isBoss = bossNumber() === to;
  // Dec 4 (Julián: the pile of "Not Delivered" texts to his dead phone likely got the number blocked): after 2 failed sends in a
  // row to his phone, Shawna stops texting him for 12 h (BOSS_HOLD_UNTIL) and his alerts go by email instead. No retry storms.
  const bp = PropertiesService.getScriptProperties();
  if (isBoss && Number(bp.getProperty('BOSS_HOLD_UNTIL') || 0) > Date.now()) { try { dupCache.remove(dupKey); } catch (e) {} throw new Error('Not Delivered: texts to your phone are on hold (held after failed sends)'); }
  if (isBoss && Number(PropertiesService.getScriptProperties().getProperty('BOSS_SMS_UNTIL') || 0) > Date.now())
    { const smsFirst = t => /^SMS/.test(t[0]) || (/chat they texted/.test(t[0]) && /^SMS/.test(known || '')) ? 0 : 1;
      tries.sort((a, b) => smsFirst(a) - smsFirst(b)); }
  let last;
  const t0 = Date.now();
  for (const [label, fn] of tries) {
    // Dec 12 (Lilian got the same check-in 3 times: 2 blue + 1 green): BlueBubbles can time out or error AFTER Messages already
    // sent the text, and the loop then tried the next route. Before any further route, look in her chats: if the text is
    // already there from us, stop. One text, one send.
    if (last && bbAlreadySent(to, text, t0)) { console.log('Not resending to ' + to + ': the first try already went out'); BB_LAST_SERVICE = 'iMessage'; return {service: 'already sent', result: null}; }
    try {
      const r = fn();
      if (isBoss) {
        const svc = /chat they texted/.test(label) ? known.split(';')[0] : label.split(',')[0];
        if (bbLastSendFailed(to, svc)) {
          console.log(label + ': Not Delivered on his phone');
          last = new Error('Not Delivered to your phone (' + svc + ')');
          if (svc === 'iMessage') bossImessageDown();
          textGuardFail(to);
          const nf = Number(bp.getProperty('BOSS_FAILS') || 0) + 1; bp.setProperty('BOSS_FAILS', String(nf));
          if (nf >= 2) { bp.setProperty('BOSS_HOLD_UNTIL', String(Date.now() + 12 * 36e5)); bp.setProperty('BOSS_FAILS', '0'); break; }
          continue;
        }
      }
      // First text to a number we've never had a working chat with: make sure the iMessage really went. Android and
      // Google Voice numbers can't get iMessage; Messages marks it "Not Delivered" and we resend it as a green SMS.
      if (!known && /^iMessage/.test(label) && /^\+1/.test(to) && !bbDelivered(to)) { console.log(label + ' not delivered: trying SMS'); last = new Error('iMessage not delivered'); continue; }
      // Dec 6: a text into an existing chat that shows "Not Delivered" is NOT resent (no retry storms); it counts toward the breaker.
      if (known && !isBoss && bbLastSendFailed(to, known.split(';')[0])) { last = new Error('Not Delivered to ' + to); textGuardFail(to); break; }
      if (!known && /^\+1/.test(to)) PropertiesService.getScriptProperties().setProperty('BB_CHAT_' + to, (label.split(',')[0] === 'SMS' ? 'SMS' : 'iMessage') + ';-;' + to);
      if (isBoss) bp.deleteProperty('BOSS_FAILS');
      textGuardOk();
      if (isBoss || isOwnNumber(to)) shawnaLog('out', text, 'to ' + prettyPhone(to) + ' · ' + label.split(/[,;]/)[0].trim());
      console.log('Texted ' + to + ' (' + label + ').');
      BB_LAST_SERVICE = label.split(/[,;]/)[0].trim();
      return {service: label.split(',')[0], result: r};
    }
    catch (err) { last = err; console.log(label + ' failed: ' + String(err.message).slice(0, 300)); }
  }
  // Reported as failed, but Messages may have sent it anyway (Derek, Dec 12): if it's in the thread, it went.
  if (!isBoss && bbAlreadySent(to, text, t0)) { console.log('Reported failed but the text is in the thread with ' + to + ': counting it as sent'); BB_LAST_SERVICE = BB_LAST_SERVICE || 'iMessage'; return {service: 'sent (checked thread)', result: null}; }
  if (isBoss) { try { dupCache.remove(dupKey); } catch (e) {} }  // texts to Julián may retry; a client text is never retried within 6 h
  throw last;
}

function bossNumber() {
  const pr = PropertiesService.getScriptProperties();
  return bbE164(pr.getProperty('ALERT_TEXT_TO') || pr.getProperty('TEST_TEXT_TO') || '');
}
/** His phone stopped taking iMessage: SMS first for 12 h, and one email (per 12 h) with the fix. */
function bossImessageDown() {
  const props = PropertiesService.getScriptProperties();
  props.setProperty('BOSS_SMS_UNTIL', String(Date.now() + 12 * 36e5));
  if (Date.now() - Number(props.getProperty('BOSS_IMSG_WARN') || 0) < 12 * 36e5) return;
  props.setProperty('BOSS_IMSG_WARN', String(Date.now()));
  const msg = 'Shawna\'s texts to your personal phone show "Not Delivered" as iMessage, so your phone isn\'t taking iMessage right now ' +
    '(this happens after the phone line was off). She\'s sending to you as green SMS for now.\n\nFix on your personal iPhone:\n' +
    '1. Settings > Messages: turn iMessage OFF, wait 30 seconds, turn it back ON (needs cell service).\n' +
    '2. Settings > Messages > Send & Receive: put a check next to your phone number.\n' +
    '3. Text the business number "hey Shawna". When her answer comes back blue, it\'s fixed.';
  try { MailApp.sendEmail(NOTIFY_EMAIL, '⚠️ Shawna can\'t reach your phone by iMessage', msg); } catch (e) {}
  const topic = props.getProperty('NTFY_TOPIC');
  if (topic) try { UrlFetchApp.fetch('https://ntfy.sh/' + topic, {method: 'post', payload: msg, headers: {Title: 'Shawna cannot reach your phone'}, muteHttpExceptions: true}); } catch (e) {}
}

/** True when a text with these words already left this Mac for `to` since `since` (any chat: iMessage, SMS, RCS) without an
 *  error. A "Not Delivered" copy doesn't count, so the SMS fallback for phones without iMessage still works. */
/** Dec 12 (his screenshot: BlueBubbles' Notifications/Alerts filled with "Can't get buddy id … (-1728)"): sending into a chat
 *  that doesn't exist yet makes this Mac's old Messages (macOS 10.14) fail with that alert before the new-chat route works.
 *  Check the chat first; no chat = skip that route quietly (throws a plain error, no AppleScript run, no alert). */
function bbChatExists(guid) {
  let ok = false;
  try { const r = bbApi('chat/' + encodeURIComponent(guid)); ok = !!(r && r.data && r.data.guid); } catch (e) {}
  if (!ok) throw new Error('no existing chat ' + guid);
}
/** Dec 13 (Julián: "out of all the texts Shawna sent, how many respond?"): reads the texting Mac's real message history
 *  for the last N days. Counts only (no names or numbers leave the script): texts to clients, delivered, read (iMessage
 *  with read receipts on), and how many people answered within 7 days. Own numbers and his personal contacts are left out. */
function textStats(days) {
  const cache = CacheService.getScriptCache(), ck = 'TXSTATS_' + days, hit = cache.get(ck);
  if (hit) return JSON.parse(hit);
  const since = Date.now() - days * 864e5, msgs = [];
  for (let off = 0; off < 5000; off += 500) {
    const d = bbApi('message/query', {limit: 500, offset: off, after: since, with: ['handle', 'chat'], sort: 'ASC'}).data || [];
    d.forEach(m => msgs.push(m)); if (d.length < 500) break;
  }
  const by = {};
  msgs.forEach(m => {
    const chat = (m.chats || [])[0] || {}, guid = String(chat.guid || '');
    if (/;\+;/.test(guid)) return;  // group chats
    const addr = (m.handle && m.handle.address) || guid.split(';-;')[1] || '';
    const n = bbE164(addr); if (!n || isOwnNumber(n)) return;
    (by[n] = by[n] || []).push(m);
  });
  const out = {days: days, people: 0, personal_skipped: 0, sent: 0, delivered: 0, imessage: 0, sms: 0, read: 0, readPeople: 0,
    replied: 0, repliedIn24h: 0, theyTextedFirst: 0, byMonth: {}};
  Object.keys(by).forEach(n => {
    const ms = by[n];
    const firstOut = ms.find(m => m.isFromMe), firstIn = ms.find(m => !m.isFromMe);
    if (!firstOut) return;
    if (firstIn && firstIn.dateCreated < firstOut.dateCreated) { out.theyTextedFirst++; return; }  // conversations they started
    try { if (macContactByPhone(n)) { out.personal_skipped++; return; } } catch (e) {}
    out.people++;
    let readAny = false;
    ms.filter(m => m.isFromMe).forEach(m => {
      out.sent++; if (Number(m.dateDelivered) > 0) out.delivered++;
      if (/^SMS|^RCS/.test(String(((m.chats || [])[0] || {}).guid || ''))) out.sms++; else out.imessage++;
      if (Number(m.dateRead) > 0) { out.read++; readAny = true; }
    });
    if (readAny) out.readPeople++;
    const rep = ms.find(m => !m.isFromMe && m.dateCreated > firstOut.dateCreated && m.dateCreated - firstOut.dateCreated < 7 * 864e5 &&
      !/^(Liked|Loved|Laughed at|Emphasized|Disliked|Questioned) /.test(String(m.text || '')));
    const mo = Utilities.formatDate(new Date(firstOut.dateCreated), 'America/Los_Angeles', 'yyyy-MM');
    const b = out.byMonth[mo] = out.byMonth[mo] || {people: 0, replied: 0}; b.people++;
    if (rep) { out.replied++; b.replied++; if (rep.dateCreated - firstOut.dateCreated < 864e5) out.repliedIn24h++; }
  });
  out.replyRate = out.people ? Math.round(out.replied / out.people * 100) + '%' : '0%';
  out.readRateOfIMessages = out.imessage ? Math.round(out.read / out.imessage * 100) + '%' : 'n/a';
  out.note = 'read = iMessage read receipts only (many people have them off; SMS never reports reads)';
  try { cache.put(ck, JSON.stringify(out), 1800); } catch (e) {}
  return out;
}

// ---------- Nurture test (Dec 13) ----------
// Julián: "I'm not getting any responses… people spam text messages, but people will listen to an audio message or a video…
// do group A, B & D" (C, his own voice, maybe later). His automatic follow-ups (21-day check-ins + Shawna's opportunity
// follow-ups, Text OK people not in a deal) are split by contact id into three groups, kept for good:
//   A = plain text (today's way, the control)
//   B = Shawna voice memo (ElevenLabs, says she's his AI assistant) + a designed photo of the topic
//   D = rotates: voice memo + photo → a short explainer video (Buy an estate series) → plain text → repeat
// Every send is a row in the "Nurture Test" tab; nurtureStats reads the Mac's threads for replies within 7 days.
// It's all lead generation: nothing here asks Julián to reach out. NURTURE_TEST=off sends everyone plain text again.
const NURTURE_TAB = {name: 'Nurture Test', color: '#AF52DE', headers: ['When', 'Person ID', 'Name', 'Group', 'Sent as', 'Service', 'Phone', 'Topic', 'Step']};
const NURTURE_START = '2026-12-14';
const NURTURE_VIDEOS = ['buying an estate, not just a house', 'how to hold the title', 'living trust vs land trust', 'umbrella insurance',
  'rate buydowns', 'the before-you-buy checklist', "Nevada's homestead protection", "Nevada's property tax cap", 'no state income tax',
  "owner's title insurance", 'the deed upon death', 'the six papers every owner should keep',
  "what your home is really worth (equity)", 'list price vs appraisal', 'touring new construction', 'your first 30 days in Nevada'];
/** Interest-matched videos (Dec 13, Julián: "if I search for home equity but I get an explainer video about trust… I could blow it off").
 *  What they're looking at (tags + the follow-up's own subject) → the videos that fit, in order; 1-based episode numbers. */
const NURTURE_INTERESTS = {
  seller: [13, 14, 8, 7], relocation: [16, 9, 8, 7], newbuild: [15, 6, 5, 10], luxury: [1, 4, 2, 3, 11, 12],
  buyer: [6, 5, 10, 15, 1], general: [13, 6, 8, 1, 12]
};
function nurtureInterest(p, text) {
  const tags = (p.tags || []).join('|').toLowerCase(), t = String(text || '').toLowerCase();
  if (/equity|worth|value|comps|sell|list(ing)? (your|my)/.test(t) || /likely seller|listing appointment|open house neighbor|homeowner|owned 7|paid \$|quiz: the (upgrade|next chapter)/.test(tags)) return 'seller';
  if (/new (build|construction|home community)|model home|builder/.test(t + '|' + tags)) return 'newbuild';
  if (/relocat|moving to|move to (vegas|nevada|henderson)/.test(t) || /relocation|desert move|via partner/.test(tags)) return 'relocation';
  if (/luxury|second home|paid \$1m/.test(tags)) return 'luxury';
  if (/realscout|search|showing|tour|pre.?approv|buyer/.test(t + '|' + tags)) return 'buyer';
  return 'general';
}
/** Next video this person hasn't had, from their interest list (falls back to any unseen one). Returns 0-based index. */
function nurtureVideoFor(p, text, seen) {
  const list = NURTURE_INTERESTS[nurtureInterest(p, text)].concat(NURTURE_VIDEOS.map((x, i) => i + 1));
  const n = list.find(e => seen.indexOf('ep' + e) < 0 && e <= NURTURE_VIDEOS.length);
  return (n || list[0]) - 1;
}
function nurtureOn() { return PropertiesService.getScriptProperties().getProperty('NURTURE_TEST') !== 'off'; }
function nurtureArm(id) { return ['A', 'B', 'D'][Number(id) % 3]; }
function nurtureTopic(t) {
  t = String(t || '').toLowerCase();
  if (/rate|mortgage|apr|%|loan|payment/.test(t)) return 'rates';
  if (/sold|closed|closing/.test(t)) return 'sold';
  if (/listing|listed|coming soon|for sale|instagram/.test(t)) return 'listing';
  if (/fed\b|inflation|economy|jobs|interest policy/.test(t)) return 'world';
  if (/market|median|inventory|days on market|prices/.test(t)) return 'market';
  return 'general';
}
// Dec 14 (Julián, after the first voice memos went out: "they need to be information and value… sound like me… don't say AI voice
// assistant in the voice memo, say it in the text… start with the address of their property… comps, the market, interest rates and
// something important to them… end with open-ended Chris Voss questions… 'he asked me to pass this along, reply to this text' sounds
// like a robot"). The memo is a real voicemail from his office: no "Julián asked me", no AI line (that's in the text bubble, once),
// 3 pieces of value (their home by street name with estimate / paid / equity for owners, the market, rates) + their interest, and
// one open question. ElevenLabs stumbles on digits and unusual spellings, so every number is written out in words and the name is
// spelled how it sounds (or left out).
const NUM_ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen',
  'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], NUM_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function intWords(n) {
  n = Math.floor(Math.abs(n));
  if (n < 20) return NUM_ONES[n];
  if (n < 100) return NUM_TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + NUM_ONES[n % 10] : '');
  if (n < 1000) return NUM_ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + intWords(n % 100) : '');
  if (n < 1e6) return intWords(Math.floor(n / 1000)) + ' thousand' + (n % 1000 ? ' ' + intWords(n % 1000) : '');
  return intWords(Math.floor(n / 1e6)) + ' million' + (n % 1e6 ? ' ' + intWords(n % 1e6) : '');
}
function decWords(x) {  // 6.25 → "six point two five"
  const [a, b] = String(x).split('.');
  return intWords(Number(a)) + (b ? ' point ' + b.split('').map(d => NUM_ONES[Number(d)]).join(' ') : '');
}
/** Every number written out for the voice: money rounded the way people say it, percents, years, plain numbers. */
function speakNumbers(t) {
  return String(t)
    .replace(/\byrs?\b/gi, 'year').replace(/\bsq\.? ?ft\b/gi, 'square feet')
    .replace(/\$\s?(\d[\d,]*(?:\.\d+)?)(?:\s?(million|m|k|thousand)\b)?/gi, (m, num, unit) => {
      let v = Number(num.replace(/,/g, ''));
      if (/^(m|million)$/i.test(unit || '')) v *= 1e6; else if (/^(k|thousand)$/i.test(unit || '')) v *= 1e3;
      if (v >= 1e6) { const r = Math.round(v / 1e4) / 100; return decWords(r) + ' million dollars'; }
      if (v >= 1000) return intWords(Math.round(v / 1000)) + ' thousand dollars';
      return intWords(v) + ' dollars';
    })
    .replace(/(\d+(?:\.\d+)?)\s?%/g, (m, num) => decWords(num) + ' percent')
    .replace(/\b(19|20)(\d\d)\b/g, (m, a, b) => b === '00' ? intWords(Number(a + b)) : intWords(Number(a)) + ' ' + (Number(b) < 10 ? 'oh ' + NUM_ONES[Number(b)] : intWords(Number(b))))
    .replace(/\d[\d,]*(?:\.\d+)?/g, m => decWords(m.replace(/,/g, '')));
}
/** Facts for a person's memo: their home (owners), rates, the market, and what they care about. */
function nurtureFacts(p, text) {
  const f = {interest: nurtureInterest(p, text), followUp: String(text || '').split('||')[0].slice(0, 600)};
  try { const e = JSON.parse(PropertiesService.getScriptProperties().getProperty('ENR_' + p.id) || 'null');
    if (e && e.owns && e.addr) {
      const street = String(e.addr).split(',')[0].replace(/^\s*\d+[A-Z]?\s+/, '').trim();
      const h = homeValue(p.id);
      f.home = 'Their home is on ' + street + '.' + (h ? ' Online estimate today: about $' + h.price + '.' : '') +
        (e.paid ? ' They paid ' + e.paid + (e.since ? ' in ' + (String(e.since).match(/(19|20)\d\d/) || [''])[0] : '') + '.' : '') +
        (h && h.gain != null ? ' That is ' + (h.gain >= 0 ? 'up' : 'down') + ' about $' + Math.abs(h.gain) + ' since they bought.' : '') +
        (h && h.equity != null ? ' Estimated equity (a rough estimate, the loan is not public): about $' + h.equity + (h.loan === 0 ? ', likely paid off' : '') + '.' : '');
    } } catch (e) {}
  try { f.rates = ratesText() || ''; } catch (e) {}
  try { f.market = webAnswer('Las Vegas and Henderson housing market this month: median price, inventory, days on market, with the source') || ''; } catch (e) {}
  // Dec 17 (Julián: "send valuable information regarding all news, not just real estate, that could eventually lead back to real
  // estate"): one current headline from business, the economy, tech/AI or Las Vegas, pulled live (never from the model's memory).
  try { f.news = webAnswer('One notable news story from the last 7 days (business, big companies, the economy, AI and tech, or Las Vegas) that could affect people\'s money, jobs, homes or the real estate industry. Give the facts, the date and the source') || ''; } catch (e) {}
  return f;
}
/** The voice memo plan: {script, teaser, question, sayName}. script = what Shawna's voice reads (numbers already in words). */
function nurtureVoicePlan(p, text, opt) {
  opt = opt || {};
  const replied = !!opt.replied, ask = opt.ask !== false;
  const first = realFirst(p) || '', f = nurtureFacts(p, text), key = PropertiesService.getScriptProperties().getProperty('GROQ_API_KEY');
  const today = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'EEEE MMMM d, yyyy');
  let out = {};
  try {
    out = JSON.parse(groqChat(key, convoModel('Write a voice memo with real value for this client?'), [
      {role: 'system', content: 'You write a short voicemail (about 45 to 70 seconds, 110 to 170 words) that Shawna from Julián Crider\'s real estate office in Las Vegas leaves for a client. ' +
        'It must sound like a real person from his office: warm, natural, a little casual, first person ("I" or "we"). Today is ' + today + '.\n' +
        'NEVER say you are an AI or an assistant, never say "Julián asked me", "he wanted me to", "pass this along" or "reply to this text". Never mention Julián in the third person. No emojis, no dashes, no links.\n' +
        'SLOW ROLL (Julián): value first, no selling. ' + (replied ? 'They have texted us before, so a soft offer to talk is OK only if it fits naturally. ' :
          'They have NEVER replied yet: do NOT ask for a call, meeting, showing, booking or to "connect", do not say "let\'s talk" or "reach out", no offer of services. Just be useful and easy to answer. ') +
        'Give real VALUE, in this order, using ONLY the facts below (never invent a number, a home, a sale or a date):\n' +
        '0) If NEWS is given, open with it in one or two plain sentences (what happened, when) and one line on how it could touch homes, money or the Vegas market. Only what NEWS says; never state news from memory.\n' +
        '1) If HOME is given, start with their home by STREET NAME only ("your home on Lusso Court"), say what it\'s likely worth online today, what they paid, and the rough equity, as an estimate. Speak to them directly ("your home", "you bought"). Spell street suffixes out (Court, Drive, Street).\n' +
        '2) The market in one or two plain sentences (from MARKET).\n3) Mortgage rates in one sentence (from RATES; say they are averages).\n' +
        '4) One line tied to what matters to them (INTEREST and FOLLOW UP).\n' +
        'Skip any part whose facts are missing. Say numbers the way people talk ("about one point two million", "around six and a quarter percent"); you may write digits, they are converted to words later.\n' +
        (ask ? 'End with ONE open question in Chris Voss style that invites them to talk about themselves or what bugs them (a calibrated "what" or "how" question, e.g. "What\'s been the most annoying part of the market for you?"), easy and personal to answer, never "are you ready to sell/buy", never about a call. '
          : 'Do NOT end with a question this time. End with a warm label or a simple thought (e.g. "It seems like a lot of people are waiting on rates, and that\'s fair."), then a short sign off. Return "question": "". ') +
        'Do not end with "let us know if you have questions". If the memo mentions specific homes or listings, the question is an offer to send them instead (e.g. "Want me to send you any of those?"). ' +
        'Never mention admin or record keeping (their email address, phone number, double checking info) and never assume what is going on in their life.\n' +
        'Also return: "say_name": their first name spelled the way it SOUNDS so a text-to-speech voice reads it right (e.g. Stephenie → Stephanie, Siobhan → Shiv awn), or "" if you are not sure how it is said; ' +
        '"teaser": 4 to 9 words naming what the memo covers, for the text bubble ("your home on Lusso Court, rates and the market"); "question": the same closing question, written for a text. ' +
        'Start the script with "Hi {name}," (keep {name} exactly) then go straight into the value. Return JSON {"script": "...", "say_name": "...", "teaser": "...", "question": "..."}.'},
      {role: 'user', content: 'FIRST NAME: ' + (first || '(unknown)') + '\nINTEREST: ' + f.interest + '\nHOME: ' + (f.home || '(not a known homeowner)') +
        '\nNEWS: ' + String(f.news || '').slice(0, 700) + '\nMARKET: ' + String(f.market || '').slice(0, 900) + '\nRATES: ' + String(f.rates || '').slice(0, 500) + '\nFOLLOW UP (what Julián would have texted): ' + f.followUp}],
      {maxTokens: 900}));
  } catch (e) { console.log('Nurture voice plan: ' + e.message); }
  let script = humanize(String(out.script || '')).trim();
  if (!script || /\bAI\b|assistant|asked me to|pass (this|it) along|reply to this text/i.test(script)) return null;
  const pushy = /\b(hop on|jump on|quick call|give (me|us) a call|call me|schedule|book (a|some)|set up a (time|call|meeting)|meet up|showing|let'?s (talk|connect|chat))\b/i;
  if (!replied && pushy.test(script)) return null;
  if (!ask || (!replied && pushy.test(String(out.question || '')))) out.question = '';
  const say = String(out.say_name || '').trim();
  script = script.replace(/\{name\}/g, /^[A-Za-z' ]{2,24}$/.test(say) ? say : '').replace(/^Hi\s*,\s*/i, 'Hi, ').replace(/\s+,/g, ',');
  return {script: speakNumbers(script).replace(/Julián/g, 'Julian'), teaser: humanize(String(out.teaser || '')).trim().slice(0, 80),
    question: humanize(String(out.question || '')).trim().slice(0, 220), facts: f};
}
function nurtureCount(sh, id) {
  if (sh.getLastRow() < 2) return {n: 0, videos: 0, seen: []};
  let n = 0, videos = 0; const seen = [];
  sh.getRange(2, 2, sh.getLastRow() - 1, 7).getValues().forEach(r => { if (String(r[0]) === String(id)) { n++; if (/^video/.test(r[3])) { videos++; seen.push(String(r[6])); } } });
  return {n: n, videos: videos, seen: seen};
}
function nurtureSend(id, text, step) {
  const p = fubFetch('people/' + id + '?fields=id,firstName,lastName,name,tags,phones,price,stage', null, 'get');
  if ((p.tags || []).indexOf('Text Opt-Out') >= 0) return 'skipped: they opted out';
  const phone = goodPhones(p)[0];
  if (!phone) return 'skipped: no mobile number';
  const sh = ensureTab(getSS(), NURTURE_TAB), arm = nurtureBudget(p) && Number(p.id) % 4 === 3 ? 'E' : nurtureArm(p.id), c = nurtureCount(sh, p.id), first = realFirst(p) || 'there';
  let kind = arm === 'A' ? 'text' : arm === 'B' ? 'voice' : arm === 'E' ? 'homes' : ['voice', 'video', 'text'][c.n % 3];
  let homesUrl = '';
  if (kind === 'homes') { try { homesUrl = nurtureHomes(p, text); } catch (e) { console.log('Nurture homes: ' + e.message); } if (!homesUrl) kind = 'text (no homes)'; }
  if (kind === 'video') { try { bbChatExists('iMessage;-;' + bbE164(phone)); } catch (e) { kind = 'voice'; } }  // videos are too big for green SMS
  let topic = nurtureTopic(text); const props = PropertiesService.getScriptProperties();
  props.setProperty('AI_SENDING_' + phone, String(Date.now()));
  let audio = null, note = text, service = '';
  let plan = null;
  if (kind === 'voice') {
    // Slow roll (Dec 17): no call ask until they've replied; a question only every other memo.
    plan = nurtureVoicePlan(p, text, {replied: !!props.getProperty('BB_TASK_' + p.id), ask: c.n % 2 === 0});
    if (!plan) kind = 'text (no voice script)';
    else { try { audio = shawnaVoice(plan.script); } catch (e) { console.log('Nurture voice: ' + e.message); kind = 'text (voice failed)'; } }
    if (audio) note = '🎙️ Voice memo from Shawna (AI) + photo (' + topic + '):\n"' + plan.script + '"' + (plan.question ? '\nText after it: "' + plan.question + '"' : '');
  }
  if (/^text/.test(kind)) { const r = bbSendParts(phone, text); service = (r && r.service) || ''; }
  else if (kind === 'homes') {
    const b = nurtureBudget(p), range = b.maxPrice ? rcMoney(b.minPrice) + ' to ' + rcMoney(b.maxPrice) : rcMoney(b.minPrice) + '+';
    const msg = 'Hey ' + first + ", it's Shawna, Julián's AI assistant 👋🏾 He asked me to pull a few homes on the market right now that fit what you're looking for (" + range +
      ', Las Vegas). Each one has the county records, and you can tap Tour on any of them: ' + homesUrl + '\n\nAny of them worth a closer look?';
    const r = bbSend(phone, msg); service = (r && r.service) || ''; note = '🏡 Matching homes from Shawna (' + range + '): ' + homesUrl + '\n"' + msg + '"'; topic = 'homes';
  }
  else {
    const ep = nurtureVideoFor(p, text, c.seen);
    if (kind === 'video') topic = 'ep' + (ep + 1);
    // The AI disclosure goes in the text, once per person (Julián, Dec 14); later bubbles just say it's Shawna.
    const intro = c.n ? 'Hey ' + first + ", Shawna here 👋🏾 " : 'Hey ' + first + ", it's Shawna, Julián's AI assistant 👋🏾 ";
    const bubble = kind === 'video'
      ? intro + 'Here\'s a short video on ' + NURTURE_VIDEOS[ep] + '. Which part would matter most for you?'
      : intro + 'Quick voice note on ' + (plan && plan.teaser ? plan.teaser.replace(/[.!]+$/, '') : 'the market and rates') + ' 🎙️';
    const r = bbSend(phone, bubble); service = (r && r.service) || '';
    // Dec 14 (Sarah Johnson got the bubble but no voice memo: the first run stopped after the bubble, and the retry's bubble was
    // blocked as a duplicate, so nothing else went): a duplicate bubble means it already went, so finish the parts that didn't.
    const doneKey = 'NURT_' + p.id + '_' + String(step || '').slice(0, 40), cacheN = CacheService.getScriptCache();
    if (service === 'skipped-duplicate') { if (cacheN.get(doneKey)) return 'already sent'; service = ''; BB_LAST_SERVICE = ''; }
    if (!service) { try { const known = props.getProperty('BB_CHAT_' + bbE164(phone)); service = known ? known.split(';')[0] : 'iMessage'; } catch (e) { service = 'iMessage'; } }
    const stop = () => bbOptedOut(phone) || bbTheyReplied(phone, service);
    try {
      Utilities.sleep(1500);
      if (kind === 'video') {
        if (!stop()) bbPostAttachment(phone, service, UrlFetchApp.fetch(EMAIL_IMG_BASE + 'social/reels/estate-ep' + (ep + 1) + '-toon.mp4').getBlob().setName('Julián Crider · ' + NURTURE_VIDEOS[ep] + '.mp4'));
        note = '🎥 Video from Shawna: Ep ' + (ep + 1) + ' (' + NURTURE_VIDEOS[ep] + ', matched to: ' + nurtureInterest(p, text) + ')\n"' + bubble + '"';
      } else {
        if (!stop()) { bbPostAttachment(phone, service, UrlFetchApp.fetch(EMAIL_IMG_BASE + 'img/nurture/' + topic + '.jpg').getBlob().setName(topic + '.jpg')); Utilities.sleep(1500); }
        if (!stop()) bbPostAttachment(phone, service, audio.setName('Shawna for ' + first + '.mp3'));
        if (plan && plan.question && !stop()) { Utilities.sleep(2000); bbSend(phone, plan.question); }
      }
      cacheN.put(doneKey, '1', 21600);
    } catch (e) { BB_PART_FAILS.push(kind); console.log('Nurture attachment: ' + e.message); }
  }
  sh.appendRow([new Date(), p.id, cell(p.name || first), arm, kind, service, bbE164(phone), topic, step]);
  try { fubFetch('notes', {personId: p.id, subject: textSentSubject(), body: note + '\n\n(automatic follow-up · nurture test group ' + arm + ')'}); } catch (e) {}
  return 'sent';
}
/** Reply rate per group: someone counts as replied when they texted us within 7 days after any test send. */
function nurtureStats() {
  const ck = 'NURTURE_STATS', hit = CacheService.getScriptCache().get(ck);
  if (hit) return JSON.parse(hit);
  const sh = getSS().getSheetByName(NURTURE_TAB.name), out = {start: NURTURE_START, groups: {}};
  ['A', 'B', 'D', 'E'].forEach(g => out.groups[g] = {people: 0, sends: 0, replied: 0, read: 0, tour: 0, call: 0, dm: 0, byKind: {}});
  const outs = readOutcomes();
  if (!sh || sh.getLastRow() < 2) return out;
  const by = {};
  sh.getRange(2, 1, sh.getLastRow() - 1, 7).getValues().forEach(r => {
    if (!(r[0] instanceof Date) || !r[6]) return;
    const k = String(r[1]); (by[k] = by[k] || {arm: r[3], ph: String(r[6]), sends: []}).sends.push({at: r[0].getTime(), kind: String(r[4]).split(' ')[0]});
  });
  Object.keys(by).forEach(k => {
    const x = by[k], g = out.groups[x.arm]; if (!g) return;
    g.people++; g.sends += x.sends.length;
    let msgs = [];
    ['iMessage', 'SMS'].forEach(sv => { try { msgs = msgs.concat(bbApi('chat/' + encodeURIComponent(sv + ';-;' + x.ph) + '/message?limit=40&sort=DESC').data || []); } catch (e) {} });
    const theirs = msgs.filter(m => !m.isFromMe && !/^(Liked|Loved|Laughed at|Emphasized|Disliked|Questioned) /.test(String(m.text || '')));
    const rep = x.sends.find(s => theirs.some(m => m.dateCreated > s.at && m.dateCreated - s.at < 7 * 864e5));
    if (msgs.some(m => m.isFromMe && Number(m.dateRead) > x.sends[0].at)) g.read++;
    x.sends.forEach(s => { const b = g.byKind[s.kind] = g.byKind[s.kind] || {sends: 0, replies: 0}; b.sends++;
      if (theirs.some(m => m.dateCreated > s.at && m.dateCreated - s.at < 7 * 864e5)) b.replies++; });
    if (rep) g.replied++;
    const t0 = x.sends[0].at, mine = outs.filter(o => o.at > t0 && o.at - t0 < 30 * 864e5 && (o.pid === k || (o.ph && o.ph === x.ph.replace(/\D/g, '').slice(-10))));
    ['tour', 'call', 'dm'].forEach(kd => { if (mine.some(o => o.kind === kd || (kd === 'call' && o.kind === 'listing appt'))) g[kd]++; });
  });
  Object.keys(out.groups).forEach(g => { const x = out.groups[g]; x.rate = x.people ? Math.round(x.replied / x.people * 100) + '%' : '-'; });
  try { CacheService.getScriptCache().put(ck, JSON.stringify(out), 1800); } catch (e) {}
  return out;
}
function nurtureStatsText() {
  const s = nurtureStats(), name = {A: 'A · plain text', B: 'B · Shawna voice memo + photo', D: 'D · voice, video (matched to them), text', E: 'E · matching homes (Search Report)'};
  const lines = ['A', 'B', 'D', 'E'].map(g => { const x = s.groups[g];
    return name[g] + '\n' + x.people + ' people, ' + x.sends + ' sends, ' + x.replied + ' replied (' + x.rate + ')' + (x.read ? ', ' + x.read + ' read it' : '') +
      '\n💰 ' + x.tour + ' tour requests · ' + x.call + ' calls booked' + (x.dm ? ' · ' + x.dm + ' DMs' : ''); });
  return '🧪 Follow-up test (since ' + s.start + ')\n\n' + lines.join('\n\n') + '\n\nReplied = texted back within 7 days. "Read" only counts iPhones with read receipts on.';
}

/** Money, not views (Dec 13, Julián: "measure what makes money… DMs, tour requests and booked calls… within 30 days"). One row per
 *  person per kind per day in the "Outcomes" tab: tour (showing booked/requested, Tour button on a Search Report), call (consult
 *  booked/requested), listing appt, dm (Instagram DM via ManyChat), lead (other site forms). Source = the ?v= / utm_content the
 *  visitor arrived with (a video id like ep13, a Reel name, search:<token>), or the DM's post/keyword. */
const OUTCOMES_TAB = {name: 'Outcomes', color: '#34C759', headers: ['When', 'Person ID', 'Name', 'Phone', 'Email', 'Kind', 'Source', 'Detail']};
function logOutcome(pid, name, phone, email, kind, source, detail, handle) {
  if (!kind || kind === 'golf') return;
  const ph = String(phone || '').replace(/\D/g, '').slice(-10), who = pid || ph || String(email || '').toLowerCase() || String(handle || name || '');
  if (!who) return;
  const ck = 'OUT_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, who + '|' + kind + '|' + Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyyMMdd'))).slice(0, 20);
  const c = CacheService.getScriptCache(); if (c.get(ck)) return; c.put(ck, '1', 21600);
  ensureTab(getSS(), OUTCOMES_TAB).appendRow([new Date(), pid || '', cell(name || handle || ''), ph, cell(email || ''), kind, cell(String(source || '').trim().slice(0, 60)), cell(String(detail || '').slice(0, 200))]);
  try { CacheService.getScriptCache().removeAll(['NURTURE_STATS', 'MONEY_30', 'MONEY_60', 'MONEY_90']); } catch (e) {}
}
function readOutcomes() {
  const sh = getSS().getSheetByName(OUTCOMES_TAB.name);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues().filter(r => r[0] instanceof Date)
    .map(r => ({at: r[0].getTime(), pid: String(r[1] || ''), name: String(r[2]), ph: String(r[3] || ''), email: String(r[4] || '').toLowerCase(), kind: String(r[5]), source: String(r[6] || '')}));
}
/** Per source (video / search report / ad) and per nurture group: tours, calls, DMs, leads in the last N days. */
function moneyStats(days) {
  days = Math.min(365, Math.max(1, days || 30));
  const ck = 'MONEY_' + days, hit = CacheService.getScriptCache().get(ck);
  if (hit) return JSON.parse(hit);
  const since = Date.now() - days * 864e5, rows = readOutcomes().filter(o => o.at >= since), bySource = {}, total = {tour: 0, call: 0, dm: 0, 'listing appt': 0, lead: 0};
  rows.forEach(o => { const k = o.source || '(no source)'; const b = bySource[k] = bySource[k] || {tour: 0, call: 0, dm: 0, 'listing appt': 0, lead: 0};
    b[o.kind] = (b[o.kind] || 0) + 1; total[o.kind] = (total[o.kind] || 0) + 1; });
  const out = {days: days, total: total, bySource: bySource, nurture: nurtureStats().groups,
    note: 'One row per person per kind per day. Nurture groups count outcomes within 30 days after their first follow-up.'};
  try { CacheService.getScriptCache().put(ck, JSON.stringify(out), 1800); } catch (e) {}
  return out;
}
function moneyStatsText(days) {
  const m = moneyStats(days || 30), t = m.total;
  const src = Object.keys(m.bySource).map(k => { const b = m.bySource[k]; return [k, b.tour + b.call + b['listing appt'] + b.dm, b]; }).sort((a, b) => b[1] - a[1]).slice(0, 8)
    .map(x => x[0] + ': ' + [x[2].tour && x[2].tour + ' tour', x[2].call && x[2].call + ' call', x[2]['listing appt'] && x[2]['listing appt'] + ' listing appt', x[2].dm && x[2].dm + ' DM', x[2].lead && x[2].lead + ' lead'].filter(Boolean).join(', '));
  return '💰 Last ' + m.days + ' days\n\n' + t.tour + ' tour requests · ' + t.call + ' calls booked · ' + t['listing appt'] + ' listing appts · ' + t.dm + ' DMs\n\n' +
    (src.length ? 'Where they came from:\n\n' + src.join('\n\n') : 'Nothing yet.') + '\n\n' + nurtureStatsText();
}
/** Group E (Dec 13, his yes): matching homes. Buyers with a known budget, every 4th one, get Shawna's text with a private Search Report
 *  of homes that fit (RentCast; NURTURE_HOMES_MAX searches a month, default 15, because the free plan is 50). */
function nurtureBudget(p) {
  const pr = Number(p.price) || 0, tags = (p.tags || []).join('|');
  if (pr >= 100000) return {minPrice: Math.round(pr * 0.85 / 1000) * 1000, maxPrice: Math.round(pr * 1.1 / 1000) * 1000};
  if (/Luxury Buyer/i.test(tags)) return {minPrice: 1000000, maxPrice: 3300000};
  return null;
}
function nurtureHomes(p, text) {
  const props = PropertiesService.getScriptProperties(), mk = 'NHOMES_' + Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyyMM');
  if (Number(props.getProperty(mk) || 0) >= Number(props.getProperty('NURTURE_HOMES_MAX') || 15) || !props.getProperty('RENTCAST_API_KEY')) return '';
  const b = nurtureBudget(p); if (!b) return '';
  props.setProperty(mk, String(Number(props.getProperty(mk) || 0) + 1));
  LAST_SEARCH_URL = '';
  homeSearchText('', {c: Object.assign({city: 'Las Vegas'}, b), exact: true});
  return LAST_SEARCH_URL;
}
function bbAlreadySent(to, text, since) {
  const norm = t => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const want = norm(text);
  const known = PropertiesService.getScriptProperties().getProperty('BB_CHAT_' + to);
  const chats = [known, 'iMessage;-;' + to, 'SMS;-;' + to, 'RCS;-;' + to].filter(Boolean).filter((c, i, a) => a.indexOf(c) === i);
  for (const c of chats) {
    try {
      const ms = bbApi('chat/' + encodeURIComponent(c) + '/message?limit=10&sort=DESC').data || [];
      if (ms.some(m => m.isFromMe && !(Number(m.error) > 0) && Number(m.dateCreated || 0) >= since - 60000 && norm(m.text) === want)) return true;
    } catch (e) {}
  }
  return false;
}

/** After an iMessage to a new number: false if Messages marked it "Not Delivered" (the number can't get iMessage). */
function bbDelivered(to) {
  Utilities.sleep(7000);
  try {
    const m = (bbApi('chat/' + encodeURIComponent('iMessage;-;' + to) + '/message?limit=1&sort=DESC').data || [])[0];
    return !(m && m.isFromMe && Number(m.error) > 0);
  } catch (e) { return true; }  // can't tell: assume it went
}

/** Texts a Follow Up Boss contact (only if tagged "Text OK") and logs it on their timeline. */
function bbTextPerson(personId, text, opts) {
  const p = fubFetch('people/' + personId + '?fields=id,firstName,tags,phones', null, 'get');
  const tags = p.tags || [];
  if (tags.indexOf('Text OK') < 0 || tags.indexOf('Text Opt-Out') >= 0) return 'skipped: no text consent';
  const phone = goodPhones(p)[0];
  if (!phone) return 'skipped: no mobile number';
  const msg = String(text).replace(/%contact_first_name%/g, p.firstName || 'there');
  const sent = bbSendParts(phone, msg);
  // Optional voice note right after the text (same conversation), e.g. "Julians Open House Audio" in Google Drive.
  (opts && opts.files || []).forEach(name => {
    try { bbSendAudio(phone, sent.service, name); fubFetch('notes', {personId: p.id, subject: 'Sent by text: ' + name, body: name}); }
    catch (err) { console.log('Text sent, "' + name + '" not sent: ' + err.message); }
  });
  try { fubFetch('textMessages', {personId: p.id, message: msg, toNumber: phone, fromNumber: TEXTING.myNumber, isIncoming: false}); }
  catch (err) {  // FUB only takes textMessages when its own texting is on; save it as a note instead
    try { fubFetch('notes', {personId: p.id, subject: textSentSubject('Text sent to ' + (p.firstName || 'contact')), body: msg}); }
    catch (e2) { console.log('Sent, but could not log the text in Follow Up Boss: ' + e2.message); }
  }
  return 'sent';
}

/** A tap-to-add calendar invite (.ics) for a client's phone, with a 30-minute reminder. */
function icsInvite(title, start, end, location, description) {
  const esc = v => String(v || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  const utc = d => Utilities.formatDate(new Date(d), 'UTC', "yyyyMMdd'T'HHmmss'Z'");
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//juliancrider.com//Shawna//EN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    'UID:' + Utilities.getUuid() + '@juliancrider.com', 'DTSTAMP:' + utc(new Date()), 'DTSTART:' + utc(start), 'DTEND:' + utc(end),
    'SUMMARY:' + esc(title), 'LOCATION:' + esc(location), 'DESCRIPTION:' + esc(description),
    'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(title), 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  return Utilities.newBlob(ics, 'text/calendar', title.replace(/[\\/:*?"<>|]/g, '').slice(0, 60) + '.ics');
}

/** The main photo of a listing page (its og:image), or null. Used to send a photo bubble under a listing link.
 *  Some sites (e.g. Zillow) block this; then the link simply goes alone. */
function listingPhoto(url) {
  if (!/^https?:\/\/[^\s]+/.test(url) || /juliancrider\.com\/?(\?|$)/.test(url)) return null;
  const cache = CacheService.getScriptCache(), key = 'OG_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, url));
  let img = cache.get(key);
  if (img === 'none') return null;
  try {
    if (!img) {
      const res = UrlFetchApp.fetch(url, {muteHttpExceptions: true, followRedirects: true});
      const m = res.getResponseCode() < 300 && res.getContentText().slice(0, 200000).match(/<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i);
      img = m ? m[1].replace(/&amp;/g, '&') : 'none';
      cache.put(key, img, 21600);
      if (img === 'none') return null;
    }
    const r = UrlFetchApp.fetch(img, {muteHttpExceptions: true});
    if (r.getResponseCode() >= 300 || r.getBlob().getBytes().length > 4e6 || !/^image\//.test(r.getBlob().getContentType())) return null;
    return r.getBlob().setName('home.' + (/png/.test(r.getBlob().getContentType()) ? 'png' : 'jpg'));
  } catch (e) { return null; }
}

/** Sends "bubble || [voice] || bubble || [contact card]" as separate messages, in order. Returns the first send. */
// Parts that didn't go through in the last bbSendParts (Nov 24: Darryl Curry got the open-house text + contact card over green
// SMS, but the website link and the voice note never arrived and nothing said so). textSentSubject shows them on the FUB note.
let BB_PART_FAILS = [];
/** Last message we sent in this chat failed? (Messages marks it with an error code, e.g. "Not Delivered".) */
function bbLastSendFailed(phone, service) {
  Utilities.sleep(6000);
  try { const m = (bbApi('chat/' + encodeURIComponent((service || 'iMessage') + ';-;' + bbE164(phone)) + '/message?limit=1&sort=DESC').data || [])[0];
    return !!(m && m.isFromMe && Number(m.error) > 0); } catch (e) { return false; }  // their reply on top = it went through: no resend
}
// Dec 9 (Julián's screenshot: Susan Hoag replied "Stop" at 4:40 and a SECOND contact card went out after it): the card's
// "failed" check triggered a resend, and nothing looked for a STOP in between. Now: a STOP marks OPTOUT_<number> right away,
// every send to a client checks it, and multi-part texts stop the moment the person has replied.
const STOP_WORD_RE = /^\s*(stop|stopall|unsubscribe|end|quit|cancel|opt ?out|stop texting( me)?|remove me)\s*[.!]*\s*$/i;
function bbOptedOut(phone) {
  const to = bbE164(phone);
  return !!(to && PropertiesService.getScriptProperties().getProperty('OPTOUT_' + to));
}
/** True when the newest message in the chat is from them (they answered mid-send). A STOP there also sets OPTOUT_. */
function bbTheyReplied(phone, service) {
  try { const m = (bbApi('chat/' + encodeURIComponent((service || 'iMessage') + ';-;' + bbE164(phone)) + '/message?limit=1&sort=DESC').data || [])[0];
    if (!m || m.isFromMe) return false;
    if (STOP_WORD_RE.test(String(m.text || ''))) PropertiesService.getScriptProperties().setProperty('OPTOUT_' + bbE164(phone), String(Date.now()));
    return true; } catch (e) { return false; }
}
function bbSendParts(phone, msg) {
  // [welcome voice] = Drive file "Welcome hello" (a general hello for online sign-ups); skipped quietly until it exists.
  const files = {'[voice]': OPEN_HOUSE_VOICE, '[welcome voice]': 'Welcome hello', '[contact card]': CONTACT_CARD};
  let first = null;
  BB_PART_FAILS = [];
  // A bare link (e.g. "juliancrider.com/?relocate") rides at the end of the text bubble before it instead of its own bubble:
  // lone-link texts were the ones getting lost over SMS.
  const parts = [];
  String(msg).split(/\s*\|\|\s*/).filter(Boolean).forEach(part => {
    const prev = parts[parts.length - 1];
    if (/^(https?:\/\/)?[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(part) && prev && !/^\[.*\]$/.test(prev) && !/https?:\/\/|\.com\//i.test(prev)) parts[parts.length - 1] = prev + '\n\n' + part;
    else parts.push(part);
  });
  let stopAll = false;
  parts.forEach(part => {
    if (stopAll) return;
    const fileTok = part.match(/^\[file:\s*(.+?)\s*\]$/i);  // [file: Drive file name or id], e.g. a CMA PDF
    if (files[part.toLowerCase()] || fileTok) {
      if (!first) throw new Error('The first bubble has to be text');
      const name = fileTok ? fileTok[1] : files[part.toLowerCase()], sms = /^SMS/i.test(first.service || '');
      let ok = false;
      if (bbOptedOut(phone) || bbTheyReplied(phone, first.service)) { console.log('Stopped before ' + part + ': they replied'); return; }
      for (let t = 0; t < (sms ? 2 : 1) && !ok; t++) {
        if (t > 0 && (bbOptedOut(phone) || bbTheyReplied(phone, first.service))) { ok = true; break; }  // never resend after their reply
        try { bbSendAudio(phone, first.service, name); ok = !(sms && bbLastSendFailed(phone, 'SMS')); Utilities.sleep(1500); }
        catch (err) { if (fileTok) throw err; console.log(part + ' not sent: ' + err.message); }
      }
      if (!ok) BB_PART_FAILS.push(part === '[voice]' || part === '[welcome voice]' ? 'voice note' : part === '[contact card]' ? 'contact card' : 'file');
    } else {
      let r = null;
      if (first && (bbOptedOut(phone) || bbTheyReplied(phone, first.service))) { console.log('Stopped before a text part: they replied'); return; }
      try { r = bbSend(phone, part); } catch (e) { if (!first) throw e; BB_PART_FAILS.push('"' + part.slice(0, 30) + '"'); console.log('Part not sent: ' + e.message); return; }
      const wasFirst = !first; first = first || r; Utilities.sleep(1500);
      // Dec 11 (Dulcie): the first bubble went out as green SMS to a client and the carrier refused it → that number is blocked
      // for good (markUndeliverable) and nothing else (contact card, link, voice note) is sent to it.
      if (wasFirst && r && /^SMS/i.test(r.service || '') && !isOwnNumber(bbE164(phone)) && bbE164(phone) !== bossNumber() && bbLastSendFailed(phone, 'SMS')) {
        try { markUndeliverable('1' + bbE164(phone).slice(2)); } catch (e) {}
        BB_PART_FAILS.push('text (number refused by the carrier)'); stopAll = true; return;
      }
      // A home link in the message: send its photo right under it, so it reads like a listing card.
      const url = (part.match(/https?:\/\/[^\s)]+/) || [])[0];
      if (url && /zillow|redfin|realtor\.com|homes\.com|realscout|compass|trulia|lvrealtors|gvar|idx|listing|property|homedetails/i.test(url)) {
        const photo = listingPhoto(url);
        if (photo) { try { bbPostAttachment(phone, first && first.service, photo); Utilities.sleep(1500); } catch (e) { console.log('Listing photo: ' + e.message); } }
      }
    }
  });
  return first;
}

/** Sends an audio file from Google Drive (found by name) into the conversation with this number. */
function bbSendAudio(phone, service, driveName) {
  if (/^https?:\/\//.test(driveName)) {  // a file hosted on the website (e.g. the contact card)
    const blob = UrlFetchApp.fetch(driveName).getBlob().setName(/\.vcf$/i.test(driveName) ? 'Julián Crider.vcf' : driveName.split('/').pop());
    return bbPostAttachment(phone, service, blob);
  }
  const props = PropertiesService.getScriptProperties(), cacheKey = 'AUDIO_' + driveName;
  let file;
  try { file = props.getProperty(cacheKey) && DriveApp.getFileById(props.getProperty(cacheKey)); if (file && file.isTrashed()) file = null; } catch (e) {}
  if (!file) {
    if (/^[\w-]{25,}$/.test(driveName)) { try { file = DriveApp.getFileById(driveName); } catch (e) {} }  // a Drive file id
    if (!file) {
      const it = DriveApp.searchFiles('title contains "' + driveName.replace(/"/g, '') + '" and trashed = false');
      if (!it.hasNext()) throw new Error('No Google Drive file named "' + driveName + '"');
      file = it.next(); props.setProperty(cacheKey, file.getId());
    }
  }
  const blob = file.getBlob(), name = /\.[a-z0-9]{2,4}$/i.test(file.getName()) ? file.getName()
    : file.getName() + (/vcard|vcf/i.test(blob.getContentType()) ? '.vcf' : '.m4a');
  return bbPostAttachment(phone, service, blob.setName(name));
}

// Nov 26 (Julián: "something's wrong with my phone, just stop Shawna text messages until Dec 4th"; AT&T service off): texts and
// attachments to HIS phones are held (logged, not sent) until BOSS_PAUSE_UNTIL (Script Property overrides; "off" ends it early).
// Clients still get their texts from the business line. Alerts still go into ALERT_LOG for "what do I have today".
const BOSS_PAUSE_UNTIL = '2026-12-04';
function bossTextsPaused(to) {
  const props = PropertiesService.getScriptProperties(), until = props.getProperty('BOSS_PAUSE_UNTIL') || BOSS_PAUSE_UNTIL;
  if (!until || until === 'off') return false;
  if (Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd') >= until) return false;
  const mine = [props.getProperty('ALERT_TEXT_TO'), props.getProperty('TEST_TEXT_TO')].map(x => bbE164(x || '')).filter(Boolean);
  return mine.indexOf(bbE164(to) || to) >= 0;
}
function bbPostAttachment(phone, service, blob) {
  if (textingOff()) { console.log('Texting is off: attachment not sent ' + blob.getName()); return; }
  if (bossTextsPaused(phone)) { console.log('Attachment to Julián held (phone off): ' + blob.getName()); return; }
  if (bbE164(phone) === bossNumber() && Number(PropertiesService.getScriptProperties().getProperty('BOSS_HOLD_UNTIL') || 0) > Date.now()) { console.log('Attachment to Julián held (recent failed sends): ' + blob.getName()); return; }
  if (bbOptedOut(phone) && bbE164(phone) !== bossNumber() && !isOwnNumber(bbE164(phone))) { console.log('Attachment not sent: they replied STOP'); return; }
  const name = blob.getName();
  const p = PropertiesService.getScriptProperties(), url = p.getProperty('BB_URL'), pw = p.getProperty('BB_PASSWORD');
  const res = UrlFetchApp.fetch(url.replace(/\/+$/, '') + '/api/v1/message/attachment?password=' + encodeURIComponent(pw), {
    method: 'post', muteHttpExceptions: true, payload: {chatGuid: (service || 'iMessage') + ';-;' + bbE164(phone),
      tempGuid: 'jc-' + Utilities.getUuid(), name: name, method: 'apple-script', attachment: blob}});
  if (res.getResponseCode() >= 300) throw new Error('Voice note: ' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 300));
  try { const to = bbE164(phone); if (to && (to === bossNumber() || isOwnNumber(to))) shawnaLog('out', '[file: ' + name + ']', 'to ' + prettyPhone(to) + ' · attachment'); } catch (e) {}
}

function bbWebhook(e) {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('BB_KEY') || e.parameter.bb !== props.getProperty('BB_KEY')) return json({status: 'ignored'});
  const ev = JSON.parse((e.postData && e.postData.contents) || '{}'), data = ev.data || {};
  if (ev.type === 'new-server') {
    const url = typeof data === 'string' ? data : data.url || data.serverAddress || '';
    if (/^https?:\/\//.test(url)) props.setProperty('BB_URL', url);
    return json({status: 'ok'});
  }
  // AUDIO (Julián, Nov 12): Shawna listens. Voice messages and audio files (a call recording shared from Notes) are turned
  // into text with Groq's free speech-to-text and handled like a text. From Julián (or his own business line): call
  // notes, or a spoken request if it's short. From anyone else: their message, answered as usual.
  // LISTING PHOTOS (Nov 14): photos Julián texts while a listing page is active go on that page (enhanced unless "original").
  if (ev.type === 'new-message' && !data.isFromMe) {
    const imgs = (data.attachments || []).filter(a => /^image\//i.test(a.mimeType || '') || /\.(jpe?g|png|heic|heif|webp)$/i.test(a.transferName || ''));
    const from = bbE164(String((data.handle && data.handle.address) || ((data.chats || [])[0] || {}).chatIdentifier || '').trim());
    const boss0 = bbE164(props.getProperty('ALERT_TEXT_TO') || props.getProperty('TEST_TEXT_TO') || '');
    // Screenshots (iPhone saves them as PNG) aren't listing photos unless his text says so (Nov 15: two screenshots he sent
    // Claude-bound landed on Kinlock).
    const said0 = String(data.text || '');
    // Dec 8 (his 5 photos for Castalnova were saved images = PNG, dropped as "screenshots", then "Use these photos in the comps"
    // ran a new report for a made-up address): every photo batch he sends is remembered 30 min (RECENT_IMGS), so a follow-up
    // text like "use these photos in the comps" can still pick them up.
    if (imgs.length && from && from === boss0) { try { rememberRecentImgs(imgs); } catch (e) {} }
    const imgs2 = /\b(listing|photos?|pics?|original|enhanced?)\b/i.test(said0) || (from === boss0 && imgs.length && compsPhotoTarget(said0)) ? imgs : imgs.filter(a => !/\.png$/i.test(a.transferName || '') && !/png/i.test(a.mimeType || ''));
    imgs.length = 0; imgs2.forEach(x => imgs.push(x));
    // DEVELOPMENT LEADS (Nov 17): a spreadsheet (xlsx/xls/csv) Julián texts is loaded into the "Development Leads" tab.
    const sheetAtt = (data.attachments || []).filter(a => /\.(xlsx|xls|csv)$/i.test(a.transferName || '') || /spreadsheet|excel|text\/csv/i.test(a.mimeType || ''))[0];
    if (sheetAtt && from && from === boss0) {
      let msg; try { msg = importDevLeads(sheetAtt); } catch (e) { msg = '📁 I couldn\'t read that spreadsheet (' + e.message + '). Try sending it as .xlsx or .csv.'; }
      try { bossTextSafe(msg); } catch (e) {}
      return json({status: 'ok'});
    }
    if (imgs.length && from && from === boss0) {
      let n = 0;
      // Dec 7: photos for a comps report (he says "comp", or his latest comps report is newer than his latest listing page).
      if (compsPhotoTarget(String(data.text || ''))) { try { n = queueCompsPhotos(imgs); } catch (e) { console.log('Comps photos queue: ' + e.message); } }
      if (!n) { try { n = queueListingPhotos(imgs, String(data.text || '')); } catch (e) { console.log('Listing photos queue: ' + e.message); } }
      // No comps report or listing page yet: hold them 30 min, so "comps <address>" right after (or before) picks them up.
      if (!n) { try { queueCompsPhotos(imgs); } catch (e) {} }
      if (!n && !String(data.text || '').replace(/\ufffc/g, '').trim()) return json({status: 'ok'});
      if (n && !String(data.text || '').replace(/\ufffc/g, '').replace(/\b(listing|photos?|pics?|original|enhanced?|as is|here|these|add( them| these)?|to|the|my|comps?|cma)\b/gi, '').trim()) return json({status: 'ok'});
    }
  }
  if (ev.type === 'new-message') {
    const att = (data.attachments || []).filter(a => /^audio\//i.test(a.mimeType || '') || /\.(m4a|mp3|wav|caf|aac|amr|ogg|opus|mp4)$/i.test(a.transferName || ''))[0];
    const addr = bbE164(String((data.handle && data.handle.address) || ((data.chats || [])[0] || {}).chatIdentifier || '').trim());
    const bossA = bbE164(props.getProperty('ALERT_TEXT_TO') || props.getProperty('TEST_TEXT_TO') || ''), selfA = addr === TEXTING.myNumber;
    if (att && (!data.isFromMe || selfA)) {
      const c = CacheService.getScriptCache(), dk = 'AUD_' + String(att.guid || att.transferName).slice(0, 80);
      if (c.get(dk)) return json({status: 'ok'});  // the same audio can arrive twice (sent + received copies)
      c.put(dk, '1', 6 * 3600);
      let heard = '';
      try { heard = transcribeAudio(att); } catch (err) { console.log('Audio: ' + err.message); }
      if ((addr === bossA || selfA) && isMarketMemo(att, heard)) {  // his monthly market memo → his Text OK contacts
        let msg; try { msg = queueMarketMemo(att, heard); } catch (err) { msg = '🎙️ I got your market memo but couldn\'t save it (' + err.message + '). Try sending it again.'; }
        bossTextSafe(msg); return json({status: 'ok'});
      }
      if (addr === bossA || selfA) {
        if (!heard) { try { notifyJulian('🎤 Shawna', 'I got your audio but couldn\'t listen to it (' + (att.transferName || 'audio') + '). Try sharing it as an m4a, or copy the transcript instead.'); } catch (err) {} return json({status: 'ok'}); }
        const who = (String(att.transferName || '').match(/^call (?:with|from) (.+?)\.\w+$/i) || [])[1] || '';
        const isCall = !!who || /^call/i.test(att.transferName || '') || heard.length > 600;
        if (!isCall) c.put('BOSS_VOICE', '1', 120);  // a spoken request: Shawna answers with a voice memo too
        runBossCommand(stashCallNotes(isCall ? 'call notes ' + who + '\n' + heard : heard), 0);
        c.remove('BOSS_VOICE');
        return json({status: 'ok'});
      }
      data.text = heard ? '(voice message) ' + heard : '(they sent a voice message I could not play)';
    }
  }
  // Julián texting his own business number (the "Send call to Shawna" shortcut on the business iPhone sends 2571 → 2571):
  // call notes go to Shawna; anything else to himself is ignored. A note-to-self can arrive twice (sent + received).
  if (ev.type === 'new-message' && data.text) {
    const self = bbE164(String((data.handle && data.handle.address) || ((data.chats || [])[0] || {}).chatIdentifier || '').trim()) === TEXTING.myNumber;
    if (self) {
      if (CALL_NOTES_RE.test(String(data.text))) {
        const c = CacheService.getScriptCache(), k = 'SELF_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, String(data.text).slice(0, 2000))).slice(0, 24);
        if (!c.get(k)) { c.put(k, '1', 600); runBossCommand(stashCallNotes(String(data.text)), 0); }
      }
      return json({status: 'ok'});
    }
  }
  if (ev.type === 'new-message' && data.isFromMe) {  // Julián (or Shawna) texted: cancel any reply Shawna was holding
    const raw = String((data.handle && data.handle.address) || ((data.chats || [])[0] || {}).chatIdentifier || '').trim();
    const to = bbE164(raw) || (/@/.test(raw) ? raw.toLowerCase() : '');
    if (to) {
      assistantCancel(to);
      const sentByShawna = Number(props.getProperty('AI_SENDING_' + to) || 0) > Date.now() - 90 * 1000;
      const group = /;\+;/.test(String(((data.chats || [])[0] || {}).guid || ''));
      // "Hey Shawna" in his own text to someone = bring Shawna into that conversation (friends, saved contacts, anyone).
      if (!sentByShawna && !group && /\b(?:hey|hi|yo|ok|okay)[,!]?\s+sh(?:aw|au|w)n+a\b/i.test(String(data.text || ''))) {
        props.setProperty('SHAWNA_ON_' + to, String(Date.now()));
        props.deleteProperty('AI_MUTE_' + to);
        // He's watching the thread: she answers right away, and if she can't, he hears why (never silence).
        let done = false, why = '';
        try { done = shawnaDirectReply(to, '', String(data.text)); } catch (e) { why = String(e.message).slice(0, 100); console.log('Hey Shawna: ' + e.message); }
        if (!done) { try { notifyJulian('Shawna here', 'I couldn\'t jump into that chat just now' + (why ? ' (' + why + ')' : '') + '. Text me what you need and I\'ll handle it.'); } catch (e) {} }
        return json({status: 'ok'});
      }
      // Dec 8 (Julián: "12 hours is too long… I have 60 seconds to respond to each message"): his text cancels the reply Shawna is
      // holding (assistantCancel above); her next client text waits 60 s again. No long mute (ASSISTANT_STEP_BACK_MIN=N in Settings
      // adds one). Friends/family threads (not in FUB) still stay his via AI_LASTME_.
      const stepBack = Number(props.getProperty('ASSISTANT_STEP_BACK_MIN') || 0);
      if (!sentByShawna) { if (stepBack > 0) props.setProperty('AI_MUTE_' + to, String(Date.now() + stepBack * 6e4)); else props.deleteProperty('AI_MUTE_' + to); }
      if (!sentByShawna) { props.setProperty('AI_LASTME_' + to, String(Date.now())); textLogAnswered(to); }
      const boss1 = bbE164(props.getProperty('ALERT_TEXT_TO') || props.getProperty('TEST_TEXT_TO') || '');
      if (!sentByShawna && !group && to !== boss1 && /^\+1\d{10}$/.test(to)) {
        try {
          const fp = (fubFetch('people?limit=1&fields=id&phone=' + to.slice(2), null, 'get').people || [])[0];
          if (fp) {
            // Julián, Nov 12: his side of the conversation goes into Follow Up Boss too, so the history is complete.
            const lk = 'JTXT_' + String(data.guid || Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, to + data.text))).slice(0, 60), lc = CacheService.getScriptCache();
            if (!lc.get(lk)) { lc.put(lk, '1', 21600); try { fubFetch('notes', {personId: fp.id, subject: 'Text from Julián', body: String(data.text).slice(0, 2000)}); } catch (e) {} }
            rememberJulianText(to, data.text); detectMeeting(to, fp.id, data.text);
          }
        } catch (e) { console.log('His text: ' + e.message); }
      }
    }
    return json({status: 'ok'});
  }
  if (ev.type !== 'new-message' || !data.handle || !data.text) return json({status: 'ok'});
  const handle = String(data.handle.address || '').trim();
  const isEmailHandle = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(handle);
  const from = bbE164(handle) || (isEmailHandle ? handle.toLowerCase() : '');
  if (!from) return json({status: 'ok'});
  // Dec 7 (Lucy's call-thanks bounced; the carrier's error robot "1121611611" texted back "Error Invalid Number…" and Shawna
  // replied to it, which drew more errors): never answer a sender that isn't a real US/Canada phone number (area code and
  // exchange start 2-9), and never answer carrier/system error or delivery-failure messages from anyone.
  if (!isEmailHandle && !/^\+1[2-9]\d{2}[2-9]\d{6}$/.test(from)) { console.log('Ignored non-phone sender ' + from); return json({status: 'ok'}); }
  if (CARRIER_ERROR_RE.test(String(data.text || ''))) { console.log('Ignored carrier error text from ' + from); try { markUndeliverable(String(data.text || '')); } catch (e) {} return json({status: 'ok'}); }
  // Remember the exact chat (iMessage or green SMS) they texted from, so replies go back the same way. Google Voice and
  // Android numbers only get SMS; an "iMessage" reply to them looks sent but never arrives.
  const chatGuid = String(((data.chats || [])[0] || {}).guid || '');
  if (chatGuid) props.setProperty('BB_CHAT_' + from, chatGuid);
  // Julián texting his own business number from his personal phone = talking to Shawna (his assistant).
  const boss = bbE164(props.getProperty('ALERT_TEXT_TO') || props.getProperty('TEST_TEXT_TO') || '');
  if (boss && from === boss) { runBossCommand(stashCallNotes(String(data.text)), 0); return json({status: 'ok'}); }
  let found = (isEmailHandle
    ? fubFetch('people?limit=1&fields=id,firstName,lastName,tags&email=' + encodeURIComponent(from), null, 'get').people
    : fubFetch('people?limit=1&fields=id,firstName,lastName,tags&phone=' + encodeURIComponent(from.slice(2)), null, 'get').people) || [];
  if (!found.length && isEmailHandle) return json({status: 'ok'});  // unknown Apple ID email: leave it alone
  // Toll-free numbers (800, 833, 844, 855, 866, 877, 888) are businesses and verification codes, never leads.
  if (!found.length && /^\+18(00|33|44|55|66|77|88)/.test(from)) return json({status: 'ok'});
  if (!found.length) {
    // Someone new texted the business number. People saved in his iPhone contacts are personal (friends, family):
    // leave them alone. Anyone else is a new lead: add them to FUB so Shawna can answer (they texted first).
    const mode = assistantModeNow();
    // Saved in his phone = personal, left alone. But if Shawna was already talking with them before he saved the number
    // (a new lead he met and saved), she keeps going.
    // Contacts he allowed (texted "you can talk to Kyle") or brought in with "Hey Shawna": she answers, no CRM entry needed.
    if (Number(props.getProperty('SHAWNA_ON_' + from) || 0) > Date.now() - 3 * 36e5 || JSON.parse(props.getProperty('SHAWNA_ALLOW') || '[]').indexOf(from) >= 0) {
      try { shawnaDirectReply(from, String(data.text).slice(0, 1000), ''); } catch (e) { console.log('Allowed contact: ' + e.message); }
      return json({status: 'ok'});
    }
    if (FREE_LIVE && /^\s*free\s*[.!]*\s*$/i.test(String(data.text || ''))) {  // Free in Vegas from a new number: the sign-up page collects their name
      try { bbSend(from, "Thanks for texting! Tap here to join the Free in Vegas list: juliancrider.com/?free"); } catch (e) {}
      return json({status: 'ok'});
    }
    const pending = !!props.getProperty('NEWNUM_' + from);
    if (mode === 'off' || props.getProperty('SHAWNA_NEW_NUMBERS') === 'off' || (!pending && macContactByPhone(from))) return json({status: 'ok'});
    // Julián, Nov 11: no more "No Name" contacts. Shawna answers (they texted first) and asks who it is; they go into
    // Follow Up Boss once they've said their name. Until then they're listed in the "New Numbers" sheet tab.
    const added = newNumber(from, String(data.text).slice(0, 1000), mode);
    if (!added) return json({status: 'ok'});
    found = [added];
  }
  const person = found[0], text = String(data.text).slice(0, 1000);
  try { fubFetch('textMessages', {personId: person.id, message: text, fromNumber: from, toNumber: TEXTING.myNumber, isIncoming: true}); }
  catch (err) { fubFetch('notes', {personId: person.id, subject: 'Text from ' + (person.firstName || 'contact'), body: text}); }
  try { detectMeeting(from, person.id, text); } catch (e) { console.log('Meeting: ' + e.message); }
  if (/^\s*(start|unstop)\s*[.!]*\s*$/i.test(text)) { try { PropertiesService.getScriptProperties().deleteProperty('OPTOUT_' + from); } catch (e) {} }  // they opted back in
  if (STOP_WORD_RE.test(text)) {  // the whole text only
    try { PropertiesService.getScriptProperties().setProperty('OPTOUT_' + from, String(Date.now())); } catch (e) {}
    const tags = (person.tags || []).filter(t => t !== 'Text OK').concat('Text Opt-Out');
    fubFetch('people/' + person.id, {tags: tags}, 'put');
    // Nov 20 (Julián: "if they opt out of texting… cancel them from emails and everything; a STOP is like I don't wanna work
    // with you"): a STOP takes them off emails and drips too (Unsubscribed + Do Not Email + Not Interested, plans paused).
    try { unsubscribeContact(person, 'replying STOP to a text', text); } catch (e) { console.log('Unsubscribe after STOP: ' + e.message); }
    return json({status: 'ok'});
  }
  // "FREE" (Nov 13): they asked to join the Free in Vegas texts, which is their consent for those texts.
  if (FREE_LIVE && /^\s*free\s*[.!]*\s*$/i.test(text)) {
    try { fubFetch('people/' + person.id + '?mergeTags=true', {tags: ['Free in Vegas', 'Text OK']}, 'put'); fubFetch('notes', {personId: person.id, subject: 'Free in Vegas', body: 'Texted FREE: joined the Free in Vegas list (text consent).'}); } catch (e) {}
    try { bbSend(from, "You're in 🎉 Every couple of weeks I'll text you free things worth doing around Vegas. Here's the list so far: juliancrider.com/?free Reply STOP anytime."); } catch (e) {}
    return json({status: 'ok'});
  }
  // "JULIAN": they want him, not Shawna. Tell Julián on his personal phone, answer them, skip Shawna.
  if (/^\s*juli[aá]n\s*[.!?]*\s*$/i.test(text)) {
    assistantCancel(from);
    try { bbSend(from, "Got it. I'm letting Julián know right now. He'll text you back or give you a call shortly."); } catch (e) {}
    notifyJulian((person.firstName || 'A contact') + ' asked for you', 'They texted JULIAN. Check your messages and reply or call.', 'https://app.followupboss.com/2/people/view/' + person.id);
    createCallTask(person.id, 'They asked for you directly (texted JULIAN). Reply or call now.', 'Text');
    return json({status: 'ok'});
  }
  textLog({who: [realFirst(person), person.lastName].join(' ').trim() || from, phone: from, text: text.slice(0, 200)});
  if (props.getProperty('TEXT_ALERTS') === 'on') {
    try { notifyJulian([person.firstName, person.lastName].join(' ').trim() + ' texted you', '"' + text.slice(0, 140) + '" Check your messages.'); } catch (e) {}
  }
  // Shawna (AI assistant) drafts or sends a reply. Never blocks the webhook if Groq is down.
  let handled = false;
  try { handled = assistantReply(person, from, text); } catch (err) { console.log('Assistant: ' + err.message); }
  // One "answer today" task per person per day (inbound-only rule: tasks only when they reach out).
  const today = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd'), key = 'BB_TASK_' + person.id;
  if (props.getProperty(key) !== today) {
    if (!handled) createCallTask(person.id, 'They texted back: "' + text.slice(0, 120) + '" Answer today.', 'Text');
    props.setProperty(key, today);  // also tells the text queue they replied (skip the next scheduled text)
  }
  return json({status: 'ok'});
}

// ============================================================
// AI ASSISTANT ("Shawna" by default; ASSISTANT_NAME in Script Properties, so any agent can name their own).
// When a Follow Up Boss contact texts in, Groq writes a short reply in Julián's voice (Chris Voss style).
//   ASSISTANT_MODE = off   → nothing (default if no GROQ_API_KEY)
//                  = draft → (default) reply saved as a FUB note "Shawna draft" + in the "answer today" task;
//                            Julián sends it himself (or copies it into a "Send text" note).
//                  = auto  → Shawna texts the reply herself, 8am-9pm PT, max 3 per person per day, first message
//                            says she's Julián's AI assistant. Anything sensitive is escalated to Julián instead.
// Script Properties: GROQ_API_KEY (console.groq.com → API Keys), optional GROQ_MODEL, ASSISTANT_NAME, ASSISTANT_MODE.
// Returns true when the reply was sent automatically (so no task is needed).
// ============================================================
const ASSISTANT = {
  model: 'llama-3.3-70b-versatile',
  escalate: /\b(offer|counter|contract|escrow|earnest|commission|lawyer|attorney|sue|complain|discriminat|inspection report|appraisal)\b/i,
  // Nov 19 (Lisa's "not going to work for us" got an instant Shawna reply that closed the door): a client pulling out,
  // choosing another home or naming their own agent goes to Julián, never an automatic answer.
  pullout: /\b(not going to work|won'?t work|doesn'?t work for us|(decided|chosen|choose|going) (to )?(go|move forward|move on|proceed|work) with|another (agent|realtor|home|house|property)|different (agent|realtor|direction)|(our|my) (own )?(agent|realtor|listing agent)|signed with|listed with|going (a different|another) (way|direction)|no longer interested|we('ll| will) pass|decided not to|decided against)\b/i,
};
// What Shawna knows about Julián's business. Julián adds more by typing one fact per row in the "Shawna Knowledge" tab.
const SHAWNA_FACTS = `About Julián: Julián J. Crider, Realtor® (NV license S.0177760), Boeckle & Co. (broker Landon Boeckle, B.1001882), 4775 W Teco Ave #220, Las Vegas, NV 89118, office 725-465-7646. Cell/text 702-498-2571. Email julianc@bcolv.com. Background: started as a listing agent at one of the largest brokerages in the country, then moved into development (land, construction, getting housing built in the valley), so he looks at a home's value five years out, build quality, and whether it's the right move for the money. Promise: straight talk even when it costs him the deal, does what he says, answers the phone.
Focus: luxury homes and relocation in Las Vegas and Henderson, especially out-of-state buyers (California, the West Coast, Chicago, Seattle and beyond). Areas: Summerlin, Henderson, MacDonald Highlands, The Ridges, Red Rock Country Club, The Summit, Southern Highlands, Lake Las Vegas, Desert Shores, Skye Canyon and the Northwest, new-construction communities. Golf communities are a specialty (he plays).
How he works: free 30-minute game-plan call (Zoom/Google Meet for out-of-town clients, or phone); previews homes before clients tour; live FaceTime showings for out-of-state buyers; remote offers and closings; comp reports like an appraiser; seller net sheets; buyer agreements signed online. Buyers: get pre-approved with a local lender (he can recommend one), then a home search, showings, offer, escrow, close.
Links: website juliancrider.com · book a call juliancrider.com/?book · request a showing juliancrider.com/?showing · home value juliancrider.com/?value · relocation guide juliancrider.com/?relocate · open-house sign-in juliancrider.com/?signin · Instagram @juliancriderestates (instagram.com/juliancriderestates). These are the ONLY site links: copy them exactly and never make up a page or path (Nov 20: a made-up link went nowhere). Short versions that also work: juliancrider.com/consultation (same as ?book), /showing, /value, /relocate, /signin. Blog articles only with the exact link you were given.
The team (thedebenedettoteamlv.com, "The valley's quiet standard"): luxury representation for buyers and sellers in Las Vegas, Henderson and Summerlin. "A short bench, on purpose": people who answer their own phones, and every listing is handled by the person you met, from first walkthrough to closing. Joey DeBenedetto, Team Leader (runs the listing side and takes the call when a negotiation gets difficult; started selling luxury real estate in New York City and built a team with more than $200 million in luxury sales; CEO of Keller Williams Cupertino and Palo Alto; Redfin's first outside senior executive, shaping its Premier luxury division; Top 100 Most Influential People in Real Estate; Silicon Valley "30 Leaders to Watch"; Certified Negotiation Expert; Las Vegas Real Producers cover, September 2026; 2026 Top 25 Realtor in Las Vegas by closed production). Julián Crider, Senior Buyers Agent (business built almost entirely on referral; buyers who work with him see fewer houses and write fewer offers because the guidance comes before the showings). Tana Cogan, Senior Buyers Specialist (investor and renovator background; Summerlin, The Ridges and MacDonald Highlands; short-term rentals, long-term holds, primary homes and renovation projects). Team line 702-300-4349.
Team results as published on the team site: 64 closings in the twelve months from September 2025 to September 2026 (49 listings, 15 buyers); January 1 to August 21, 2026: 36 closings, $38.2M sold at 98.01% of list, median 19 days on market. A seller at Anthem Country Club: "They didn't just sell my house, they sold it in 3 days for full ask." A good share of what the team sells never reaches the open market.
Neighborhoods the team knows best: Summerlin (master-planned, walkable, deepest inventory, from the Vistas to Red Rock Country Club), The Ridges (guard-gated estates, custom lots, Strip views), Anthem Country Club (Henderson's golf-course guard gate, the team's most-sold neighborhood), MacDonald Highlands (hillside architecture, skyline views), Green Valley (established Henderson, mature trees), Centennial and the Northwest (newer construction, bigger lots, mountain access).
Home search process: set your criteria (price, beds, area, lot, view, single story, guard gate); the team sees what you saved; new matches reach you the moment they hit the MLS, and the ones worth seeing come with a personal note (not an automated drip).
Home valuation process: send the address (no listing agreement, nothing made public); a 45-minute in-person walkthrough; a written opinion of value with comparable evidence, a recommended range and an honest read on timing, yours to keep either way; the team replies within one business day.
Never quote list prices, rates or market stats beyond these; say "I'll confirm that for you" and pass it to Julián.
HOW TO NAME THE TEAM (Julián, Dec 12: he is building his personal brand): say "I", "me", "my team", "our team" or "the team". NEVER say "The DeBenedetto Team" or send the team website to clients. When a brokerage is needed, it is Boeckle & Co.`;

function assistantKnowledge() {
  let extra = '';
  try {
    const ss = getSS();
    const sh = ss.getSheetByName('Shawna Knowledge') || ensureTab(ss, {name: 'Shawna Knowledge', color: '#6B4FBB', headers: ['One fact per row (Shawna reads these)']});
    if (sh.getLastRow() > 1) extra = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(r => String(r[0]).trim()).filter(Boolean).join('\n');
  } catch (e) {}
  const mine = myListings().slice(0, 10).map(x => '- ' + x.status + ': ' + x.address + (x.notes ? ' (' + x.notes.slice(0, 160) + ')' : ''));
  return SHAWNA_FACTS + (extra ? '\nMore facts from Julián:\n' + extra : '') +
    (mine.length ? '\n\nJULIÁN\'S OWN LISTINGS (verified, from his Instagram posts and his notes; you may share them, newest first):\n' + mine.join('\n') : '') + teamInventoryText();
}

/** Team inventory (Nov 20, Julián: "is Shawna able to pull our inventory… thedebenedettoteamlv.com/#/portfolio"). The team site
 *  keeps its listings in the page itself (HOMES = for sale + featured sold, CLOSED = recent closings with list/sale/DOM/side),
 *  so this reads them straight from the page every 6 hours (TEAM_SITE_URL overrides). Shawna may state these facts; anything
 *  not listed here is still "let me find out". Agent names are first names as the site has them. */
function teamInventory() {
  const cache = CacheService.getScriptCache(), props = PropertiesService.getScriptProperties();
  const hit = cache.get('TEAM_INV'); if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  let inv = null;
  try {
    const url = props.getProperty('TEAM_SITE_URL') || 'https://thedebenedettoteamlv.com/';
    const r = UrlFetchApp.fetch(url, {muteHttpExceptions: true, followRedirects: true});
    if (r.getResponseCode() === 200) {
      const h = r.getContentText().replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
      const block = name => { const a = h.indexOf(name + ' = ['); if (a < 0) return []; const b = h.indexOf('];', a);
        return (h.slice(a, b).match(/\{[^{}]*\}/g) || []).map(o => { const x = {}; o.replace(/(\w+):\s*'((?:[^'\\]|\\.)*)'/g, (m, k, v) => { x[k] = v.replace(/\\'/g, "'"); return m; }); return x; })
          .filter(x => x.address).map(x => { delete x.img; delete x.href; return x; }); };  // keep it small (stored in a 9 KB property)
      inv = {homes: block('HOMES'), closed: block('CLOSED'), at: Date.now()};
      while (JSON.stringify(inv).length > 8500 && inv.closed.length) inv.closed.pop();  // oldest closings go first
      if (inv.homes.length || inv.closed.length) props.setProperty('TEAM_INV', JSON.stringify(inv)); else inv = null;
    }
  } catch (e) { console.log('Team inventory: ' + e.message); }
  if (!inv) { try { inv = JSON.parse(props.getProperty('TEAM_INV') || 'null'); } catch (e) {} }
  if (inv) cache.put('TEAM_INV', JSON.stringify(inv).slice(0, 90000), 6 * 3600);
  return inv || {homes: [], closed: []};
}
function teamInventoryText() {
  try {
    const inv = teamInventory(); if (!inv.homes.length && !inv.closed.length) return '';
    const who = a => ({joey: 'Joey', julian: 'Julián', tana: 'Tana', riley: 'Riley'}[String(a || '').toLowerCase()] || a || '');
    const homes = inv.homes.map(x => `- ${x.status}: ${x.address}, ${x.location} · ${x.price}${x.meta ? ' · ' + x.meta : ''}${x.agent ? ' (' + who(x.agent) + ')' : ''}`);
    const closed = inv.closed.slice(0, 15).map(x => `- Closed ${x.date}: ${x.address}, ${x.location} · sold ${x.price}${x.list ? ' (list ' + x.list + ', ' + (x.vs || '') + ')' : ''}${x.dom ? ', ' + x.dom + ' on market' : ''}${x.side ? ' · ' + x.side : ''}`);
    return '\n\nTEAM INVENTORY (my team at Boeckle & Co., refreshed every few hours; when you mention it say "my team" or "our team", never a team name). These are verified: you may share them. A home not on this list is NOT known: say you\'ll check.\n' +
      homes.join('\n') + (closed.length ? '\nRecent closings:\n' + closed.join('\n') : '') +
      '';
  } catch (e) { return ''; }
}

/** Removes the dashes that make texts read like AI (keeps phone numbers and hyphenated words). */
function humanize(t) {
  return darkHands(String(t || '').replace(/(^|[^\d-])(\d{1,2})\s*[—–-]\s*(\d{1,2})(?![\d-])/g, '$1$2 to $3').replace(/\s*[—–]\s*/g, ', ').replace(/\s+-\s+/g, ', ').replace(/,\s*,/g, ',').trim());
}
/** One long text block → 2 or 3 short paragraphs with a blank line between (a question at the end stands alone).
 *  Leaves short texts, texts that already have line breaks, and anything under 3 sentences alone. */
function textParagraphs(t) {
  t = String(t || '').trim();
  if (t.length < 170 || /\n/.test(t)) return t;
  const sent = t.split(/(?<=[.!?…]["')\]]?)\s+(?=["'¿¡]?[A-ZÁÉÍÓÚÑ0-9]|\p{Extended_Pictographic})/u).filter(Boolean);
  if (sent.length < 3) return t;
  const paras = [];
  let rest = sent.slice();
  const tail = /\?\s*\S*$/.test(rest[rest.length - 1]) ? rest.pop() : null;  // a closing question on its own line
  if (rest.length >= 4 || (rest.length >= 2 && rest.join(' ').length > 150)) {
    const half = Math.ceil(rest.length / 2);
    paras.push(rest.slice(0, half).join(' '), rest.slice(half).join(' '));
  } else paras.push(rest.join(' '));
  if (tail) paras.push(tail);
  return paras.filter(Boolean).length > 1 ? paras.filter(Boolean).join('\n\n') : t;
}
/** Hand emojis in the darkest skin tone (Julián, Nov 14): 👍 → 👍🏾, 🙏 → 🙏🏾; any other tone becomes 🏿 too. */
function darkHands(t) {
  return String(t || '').replace(/(👍|👎|👋|🙏|👏|🙌|✊|👊|🤛|🤜|💪|✌|🤞|👌|🤌|🤏|🤙|🫶|🤘|☝|👉|👈|👆|👇|✋|🤚|🖐|🫡|🤲|👐|🫰|🫵|🤟|✍)(\uFE0F)?(\uD83C[\uDFFB-\uDFFF])?/g, (m, h) => h + '\uD83C\uDFFE');  // Nov 17: medium-dark 🏾 (was 🏿)
}

/** Sounds less like a bot (Nov 14, Lisa got "Got it, Lisa." three texts in a row): no "Got it"/"I hear you"-style opener
 *  twice in a row, and their first name only when it wasn't used in the last few texts we sent. */
function varyOpener(reply, thread, first) {
  let r = String(reply || '').trim(); if (!r) return r;
  const ours = String(thread || '').split('\n').filter(l => /\bJulián: /.test(l)).slice(-4).map(l => l.replace(/^.*?Julián: /, ''));
  const op = /^(got it|gotcha|i hear you|sounds good|perfect|absolutely|totally|understood|for sure|great|awesome)\b[,!.]?\s*/i, m = r.match(op);
  if (m && ours.some(o => op.test(o) && o.toLowerCase().indexOf(m[1].toLowerCase()) === 0)) r = r.replace(op, '');
  if (first && ours.some(o => new RegExp('\\b' + first + '\\b', 'i').test(o))) r = r.replace(new RegExp('^' + first + '[,!.]?\\s+', 'i'), '').replace(new RegExp(',\\s*' + first + '\\b([,.!?])', 'gi'), '$1');
  r = r.replace(/^[,.!\s]+/, '');
  return r ? r.charAt(0).toUpperCase() + r.slice(1) : String(reply || '').trim();
}

/** First text Shawna sends anyone (ASSISTANT_INTRO overrides it; {name} = her name). */
function assistantIntro() {
  const t = PropertiesService.getScriptProperties().getProperty('ASSISTANT_INTRO') ||
    "Hi, it's {name}, Julián's AI assistant. Julián's away right now, but I can answer your questions. If you'd like to talk with Julián directly, just text JULIAN and he'll text you back or give you a call.";
  return t.replace(/\{name\}/g, assistantName());
}
function assistantName() { return PropertiesService.getScriptProperties().getProperty('ASSISTANT_NAME') || 'Shawna'; }

// LIVE INFO (Julián, Nov 11): Shawna should know today's mortgage rates, the market and what's going on in the world,
// like a well read friend. Rates come from the same feed as the website card (Mortgage News Daily, Freddie Mac backup).
// Anything current (news, sports, pop culture, the Vegas market, events, weather) comes from Groq's web search model
// (GROQ_WEB_MODEL, default groq/compound-mini, on the free plan). Answers are cached for an hour.
const RATE_Q = /\b(rates?|interest|apr|mortgage|refi|refinanc\w*|points|fha|va loan|jumbo|conventional loan|arm loan|lender)\b/i;
const WEB_Q = /\b(market|home prices|prices in|inventory|news|who won|score|weather|concert|festival|election|economy|recession|stock market|the fed|trending|new album|movie|nba|nfl|ufc|super bowl|raiders|golden knights|aces|f1|what'?s happening|what'?s going on in|events?|things to do|free in vegas)\b/i;
function ratesText() {
  try {
    const r = JSON.parse(rates().getContent());
    if (!r.ok || !r.rates) return '';
    const n = {f30: '30 yr fixed', f15: '15 yr fixed', fha30: '30 yr FHA', va30: '30 yr VA', jumbo30: '30 yr jumbo'};
    return 'Average mortgage rates (' + r.source + ', ' + r.asOf + '): ' + Object.keys(r.rates).map(k => (n[k] || k) + ' ' + (r.rates[k].rate || r.rates[k]) + '%').join(', ') +
      '. These are averages; a person\'s own rate depends on credit, down payment, loan type and points.';
  } catch (e) { return ''; }
}
function webAnswer(q) {
  const props = PropertiesService.getScriptProperties(), key = props.getProperty('GROQ_API_KEY');
  q = String(q || '').trim().slice(0, 400);
  if (!key || !q) return '';
  const cache = CacheService.getScriptCache();
  const ck = 'WEB_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, q.toLowerCase())).slice(0, 30);
  const hit = cache.get(ck); if (hit !== null) return hit;
  try {
    const res = UrlFetchApp.fetch('https://api.groq.com/openai/v1/chat/completions', {method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: {Authorization: 'Bearer ' + key}, payload: JSON.stringify({model: props.getProperty('GROQ_WEB_MODEL') || 'groq/compound-mini', max_tokens: 500, temperature: 0.3,
        messages: [{role: 'system', content: 'Search the web and answer with current facts in 2 to 4 short sentences. If it is about real estate, homes or the local scene, use Las Vegas and Henderson, Nevada. Say where the numbers come from and how recent they are. Today is ' + Utilities.formatDate(new Date(), 'America/Los_Angeles', 'EEEE MMMM d, yyyy') + '.'},
          {role: 'user', content: q}]})});
    if (res.getResponseCode() !== 200) { console.log('Web answer ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200)); return ''; }
    const t = String(((JSON.parse(res.getContentText()).choices || [])[0] || {}).message.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim().slice(0, 1500);
    cache.put(ck, t, 3600);
    return t;
  } catch (e) { console.log('Web answer: ' + e.message); return ''; }
}
/** Live facts for a text, only when it asks about rates or something current (keeps Groq's free limits for the rest). */
function liveInfo(text, always) {
  const parts = [];
  (String(text || '').match(/https?:\/\/[^\s<>"]+/g) || []).slice(0, 2).forEach(u => {
    const t = pageText(u);
    parts.push(t ? 'The page at ' + u + ' says: ' + t : 'The link ' + u + ' could not be opened (the site blocks it); ask them what they like about it.');
  });
  if (RATE_Q.test(text)) parts.push(ratesText());
  if (always || WEB_Q.test(text)) parts.push(webAnswer(text));
  if (LAW_Q.test(text)) parts.push(nevadaLawText(text));
  const out = parts.filter(Boolean).join('\n');
  return out ? '\nLIVE INFO (current, use it if it helps and say where numbers come from):\n' + out : '';
}

// NEVADA LAW (Julián, Dec 9: "make sure Shawna is trained on the latest version of Nevada real estate license… OnlineEd and Key
// Realty"). Those schools' textbooks are paid, copyrighted courses that teach from the statutes, so Shawna reads the statutes
// themselves: once every 30 days refreshNevadaLaw() (hourly hook) downloads the CURRENT chapters from the Nevada Legislature
// (leg.state.nv.us; Claude's container can't reach it, Apps Script can), cuts out the sections below word for word, and keeps
// them in the Drive file "Shawna Nevada Law.txt" (NVLAW_FILE) + cache. When a text touches one of these topics (LAW_Q), liveInfo
// adds the matching sections (verbatim, with the compilation date) so she answers from the real law, not from memory.
// GET ?action=version shows nevadaLaw {rev, at, sections}. NVLAW=off stops it.
const NV_LAW = {
  chapters: [
    {code: 'NRS', chap: '645', url: 'https://www.leg.state.nv.us/NRS/NRS-645.html'},
    {code: 'NRS', chap: '113', url: 'https://www.leg.state.nv.us/NRS/NRS-113.html'},
    {code: 'NRS', chap: '116', url: 'https://www.leg.state.nv.us/NRS/NRS-116.html'},
    {code: 'NRS', chap: '40', url: 'https://www.leg.state.nv.us/NRS/NRS-040.html'}],
  topics: [
    {re: /dual agen|both sides|represent (both|you both|the seller too)|consent to act|conflict of interest|duties owed|fiduciar|confidential|agency|whose side|work for (me|us|the seller)/i,
      secs: ['NRS 645.252', 'NRS 645.253', 'NRS 645.254', 'NRS 645.255', 'NRS 645.257']},
    {re: /buyer('?s)? (agreement|broker)|brokerage agreement|sign (something|anything|an agreement) (before|to) (tour|see|show)|exclusive|commission|who pays|compensat/i,
      secs: ['NRS 645.0045', 'NRS 645.254', 'NRS 645.320']},
    {re: /seller('?s)? disclos|disclosure form|srpd|defect|what (do|does) (the seller|they) have to (tell|disclose)|as.?is|inspection/i,
      secs: ['NRS 113.130', 'NRS 113.135', 'NRS 113.140', 'NRS 113.150']},
    {re: /earnest money|good faith deposit|\bemd\b|deposit/i, secs: ['NRS 645.310']},
    {re: /\bhoa\b|resale package|cc&?rs?|homeowners'? association|common.interest/i, secs: ['NRS 116.4109']},
    {re: /died|death|murder|suicide|haunted|stigma|crime (in|at) the (house|home)/i, secs: ['NRS 40.770']},
    {re: /advertis|\bads?\b.*licen/i, secs: ['NRS 645.315']}]
};
const LAW_Q = /nevada law|\bnrs\b|\bnac\b|legally|is (it|that) legal|required by law|dual agen|both sides|consent to act|duties owed|buyer('?s)? (agreement|broker)|brokerage agreement|seller('?s)? disclos|disclosure form|earnest money|good faith deposit|resale package|cc&?rs?|haunted|stigma|someone died|death in the (house|home)/i;

function refreshNevadaLaw(force) {
  const props = PropertiesService.getScriptProperties();
  if (String(props.getProperty('NVLAW') || '').toLowerCase() === 'off') return;
  const info = JSON.parse(props.getProperty('NVLAW_INFO') || 'null');
  if (!force && info && info.ok && Date.now() - info.at < 30 * 864e5) return;
  if (!force && info && !info.ok && Date.now() - info.at < 3 * 36e5) return;  // a failed try waits 3 hours
  const want = {}; NV_LAW.topics.forEach(t => t.secs.forEach(x => want[x] = 1));
  const out = {}, revs = [], diag = [];
  NV_LAW.chapters.forEach(c => {
    let html = '', code = 0;
    try {
      const r = UrlFetchApp.fetch(c.url, {muteHttpExceptions: true, followRedirects: true, headers: {'User-Agent': 'Mozilla/5.0 (Macintosh) Safari/605'}});
      code = r.getResponseCode(); if (code === 200) html = r.getContentText('windows-1252');
    } catch (e) { diag.push(c.chap + ': ' + String(e.message).slice(0, 80)); return; }
    diag.push(c.chap + ': ' + code + ' ' + html.length);
    if (!html) return;
    html = html.replace(/\u00a0/g, ' ');
    const rev = (html.match(/\[Rev\.[^\]]*\]/) || [''])[0]; if (rev) revs.push(c.code + ' ' + c.chap + ' ' + rev);
    // Each section starts at its anchor <a name=NRS645Sec252> (leg.state.nv.us markup) and runs to the next section's anchor.
    const clean = h => h.replace(/<\/p>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')
      .replace(/&#(\d+);/g, (m, d) => { const n = +d; return n === 8194 || n === 160 ? ' ' : String.fromCharCode(n); })
      .replace(/&#x([0-9a-f]+);/gi, (m, x) => { const n = parseInt(x, 16); return n === 160 || n === 8194 ? ' ' : String.fromCharCode(n); })
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&sect;/g, '§').replace(/[  �]/g, ' ')
      .replace(/[ \t\r]+/g, ' ').replace(/ *\n[ \n]*/g, '\n').trim();
    Object.keys(want).filter(k => k.indexOf(c.code + ' ' + c.chap + '.') === 0).forEach(k => {
      const sec = k.split('.')[1];
      const re = new RegExp('<a\\s+name="?' + c.code + '0*' + c.chap + 'Sec' + sec + '"?\\s*>', 'i');
      const m = re.exec(html); if (!m) return;
      const rest = html.slice(m.index + m[0].length);
      const nx = rest.search(new RegExp('<a\\s+name="?' + c.code + '0*' + c.chap + 'Sec\\d', 'i'));
      let body = clean(rest.slice(0, nx > 0 ? nx : 30000));
      body = body.replace(/^NRS\s*/, '').replace(/\n?\s*\((Added to NRS|Added to NAC)[\s\S]*$/, '').trim();
      if (body.indexOf(k.split(' ')[1]) !== 0) body = k.split(' ')[1] + ' ' + body;
      body = c.code + ' ' + body;
      if (body.length > 60) out[k] = body.slice(0, 6000);
    });
  });
  const n = Object.keys(out).length;
  if (n < 5) { props.setProperty('NVLAW_INFO', JSON.stringify({ok: false, at: Date.now(), sections: n, found: Object.keys(out), diag: diag, why: 'could not read leg.state.nv.us'})); return; }
  const doc = 'Nevada real estate law for Shawna (official text from leg.state.nv.us, ' + Utilities.formatDate(new Date(), 'America/Los_Angeles', 'MMM d, yyyy') + ')\n' + revs.join('\n') + '\n\n' +
    Object.keys(out).map(k => out[k]).join('\n\n');
  let file; const id = props.getProperty('NVLAW_FILE');
  try { if (id) { file = DriveApp.getFileById(id); file.setContent(doc); } } catch (e) { file = null; }
  if (!file) { file = DriveApp.createFile('Shawna Nevada Law.txt', doc, MimeType.PLAIN_TEXT); props.setProperty('NVLAW_FILE', file.getId()); }
  try { CacheService.getScriptCache().put('NVLAW', JSON.stringify(out), 21600); } catch (e) {}
  props.setProperty('NVLAW_INFO', JSON.stringify({ok: true, at: Date.now(), rev: revs.join(' | ').slice(0, 600), sections: Object.keys(out)}));
}

function nevadaLawSections() {
  const cache = CacheService.getScriptCache(), hit = cache.get('NVLAW');
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  const id = PropertiesService.getScriptProperties().getProperty('NVLAW_FILE');
  if (!id) return {};
  const out = {};
  try {
    DriveApp.getFileById(id).getBlob().getDataAsString().split(/\n\n(?=(?:NRS|NAC) \d)/).forEach(b => { const m = b.match(/^((?:NRS|NAC) \d+\.\d+)/); if (m) out[m[1]] = b.trim(); });
    cache.put('NVLAW', JSON.stringify(out), 21600);
  } catch (e) {}
  return out;
}

/** The sections that match this text, verbatim, for the prompt (≤3500 chars). */
function nevadaLawText(text) {
  const all = nevadaLawSections(); if (!Object.keys(all).length) return '';
  const pick = [];
  NV_LAW.topics.forEach(t => { if (t.re.test(text)) t.secs.forEach(k => { if (all[k] && pick.indexOf(k) < 0) pick.push(k); }); });
  if (!pick.length) ['NRS 645.252', 'NRS 645.254'].forEach(k => { if (all[k]) pick.push(k); });
  let body = '', info = {}; try { info = JSON.parse(PropertiesService.getScriptProperties().getProperty('NVLAW_INFO') || '{}'); } catch (e) {}
  pick.forEach(k => { const room = 3500 - body.length; if (room > 300) body += '\n' + all[k].slice(0, room); });
  return 'NEVADA LAW (official current text from the Nevada Legislature' + (info.rev ? ', ' + String(info.rev).split(' | ')[0] : '') + '). Use it to explain in plain words what Nevada law says, ' +
    'naming the section (e.g. "Nevada law, NRS 113.130, says…"). This is general information, not legal advice: for their specific deal, say Julián will go over it with them ' +
    '(and the broker or an attorney when it\'s legal). Never stretch it past what the text says. It does not change the SALES_RULES (commission and deal numbers still go to a call).' + body;
}

// HIS VOICE (Julián, Nov 11): Shawna learns how he texts from his own replies to clients (not hers), last 40 kept.
function rememberJulianText(to, text) {
  text = String(text || '').trim();
  if (text.length < 2 || text.length > 400 || /\bsh(?:aw|au|w)n+a\b/i.test(text) || /^\[|^call notes/i.test(text)) return;
  try {
    const props = PropertiesService.getScriptProperties();
    let v = JSON.parse(props.getProperty('JULIAN_VOICE') || '[]');
    v.push(text.replace(/\s+/g, ' ')); v = v.slice(-40);
    while (JSON.stringify(v).length > 7000) v.shift();
    props.setProperty('JULIAN_VOICE', JSON.stringify(v));
  } catch (e) {}
}
function julianVoice() {
  const v = JSON.parse(PropertiesService.getScriptProperties().getProperty('JULIAN_VOICE') || '[]').slice(-18);
  return v.length < 3 ? '' : '\nHOW JULIÁN REALLY TEXTS (his own recent texts to clients; match his tone, length, words and emoji habits, never copy them word for word):\n' + v.map(t => '• ' + t).join('\n');
}

// MEETINGS FROM TEXTS (Julián, Nov 11): when he and a client agree on a time in their texts (whoever wrote it), Shawna
// puts it on his calendar + Follow Up Boss, and offers to send the client a tap-to-add invite (Reply YES).
const MEET_HINT = /\b(\d{1,2}(:\d\d)?\s*(am|pm)|noon|morning|afternoon|evening|tonight|tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun)\b|\b(works|that works|see you|confirmed|sounds good|perfect|deal|i'?ll be there)\b/i;
function detectMeeting(phone, personId, lastText) {
  if (!personId || !MEET_HINT.test(String(lastText || ''))) return;
  const props = PropertiesService.getScriptProperties(), cache = CacheService.getScriptCache(), key = props.getProperty('GROQ_API_KEY');
  if (!key || cache.get('MEETCHK_' + personId)) return;
  cache.put('MEETCHK_' + personId, '1', 60);
  const thread = bbThread(phone);
  if (!thread) return;
  let r = {};
  try {
    r = JSON.parse(groqChat(key, props.getProperty('GROQ_ROUTER_MODEL') || 'openai/gpt-oss-20b', [
      {role: 'system', content: 'Read this text conversation between Julián (a Las Vegas Realtor) and a client. Today is ' + Utilities.formatDate(new Date(), 'America/Los_Angeles', 'EEEE yyyy-MM-dd HH:mm') +
        ' in Las Vegas. Did they just AGREE on a specific meeting (a showing, walkthrough, call or meeting) with a day AND a time, confirmed by both sides? Return JSON only: {"agreed": true|false, "start": "YYYY-MM-DDTHH:mm Las Vegas time", "minutes": 60, "title": "short title like Onyx Crest walkthrough", "location": "address or place if said, else empty"}. If the day or time is missing or not yet confirmed, agreed is false.'},
      {role: 'user', content: thread.split('\n').slice(-14).join('\n')}], {maxTokens: 500, noPick: true}));
  } catch (e) { console.log('Meeting check: ' + e.message); return; }
  const m = String(r.start || '').match(/(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  if (!r.agreed || !m) return;
  const start = Utilities.parseDate(m[1] + ' ' + m[2], 'America/Los_Angeles', 'yyyy-MM-dd HH:mm');
  if (start.getTime() < Date.now()) return;
  const dk = 'MEET_' + personId + '_' + m[1] + m[2].replace(':', '');
  if (props.getProperty(dk)) return;
  props.setProperty(dk, '1');
  const p = fubFetch('people/' + personId + '?fields=id,name,firstName,lastName', null, 'get'), who = p.name || [p.firstName, p.lastName].join(' ');
  const end = new Date(start.getTime() + (Number(r.minutes) || 60) * 6e4), title = who + ': ' + humanize(r.title || 'meeting');
  const cal = CalendarApp.getDefaultCalendar();
  const dup = cal.getEvents(new Date(start.getTime() - 36e5), new Date(start.getTime() + 36e5)).some(e => e.getTitle().toLowerCase().indexOf(String(p.firstName || who).toLowerCase()) >= 0);
  if (!dup) {
    cal.createEvent(title, start, end, {location: r.location || '', description: 'Phone: ' + phone + '\nSet in your texts with ' + who + ' (added by ' + assistantName() + ').'});
    try { fubFetch('appointments', {title: title, start: start.toISOString(), end: end.toISOString(), location: r.location || '', invitees: [{personId: personId}]}); } catch (e) {}
  }
  const n = addPending({kind: 'invite', personId: personId, who: who, phone: phone, title: humanize(r.title || 'Meeting with Julián'), start: start.getTime(), end: end.getTime(), location: r.location || ''});
  notifyJulian('📅 ' + who, (dup ? 'You already have ' : 'I put ') + humanize(r.title || 'your meeting') + ', ' + Utilities.formatDate(start, 'America/Los_Angeles', "EEE MMM d 'at' h:mm a") +
    (dup ? ' on your calendar.' : ' on your calendar from your texts.') + ' Want me to send ' + (p.firstName || who) + ' a tap-to-add calendar invite? ' + yesHint(n), '', who);
}

/** Shawna writes Julián's reply to a client's text thread (he asked her to: "reply to Lisa", "handle it"). */
function draftThreadReply(p, phone, instruction) {
  const props = PropertiesService.getScriptProperties();
  const thread = bbThread(phone), notes = personHistory(p.id), camp = personCampaigns(p.id);
  const out = JSON.parse(groqChat(props.getProperty('GROQ_API_KEY'), props.getProperty('GROQ_MODEL') || ASSISTANT.model, [
    {role: 'system', content: assistantPrompt(assistantName(), 'julian') + '\nJULIÁN ASKED YOU TO WRITE HIS NEXT TEXT IN THIS CONVERSATION. Read the whole thread and notes, then answer their latest message(s) in context, as Julián. ' +
      'For price or negotiation questions: show you heard them and that you will work it with them (a call or meeting), but never promise a price, a discount or what a seller will accept. Set escalate false.'},
    {role: 'user', content: 'Contact: ' + (p.name || '') + (thread ? '\nThe text conversation (oldest first):\n' + thread : '') + '\nFollow Up Boss notes:\n' + notes + (camp ? '\nCAMPAIGNS:\n' + camp : '') +
      (instruction ? '\n\nJulián\'s instructions for this reply: ' + instruction : '') + '\n\nReply as JSON only.'}]));
  return humanize(out.reply || '');
}

/** Opens a link someone texted (Julián, Nov 11: Shawna can open links and read web pages), as plain text. */
function pageText(url) {
  const cache = CacheService.getScriptCache(), k = 'PG_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, url)).slice(0, 30);
  const hit = cache.get(k); if (hit !== null) return hit;
  let t = '';
  try {
    const res = UrlFetchApp.fetch(url, {muteHttpExceptions: true, followRedirects: true, headers: {'User-Agent': 'Mozilla/5.0 (Macintosh) Safari/605'}});
    if (res.getResponseCode() < 300) t = res.getContentText().slice(0, 400000).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/\s+/g, ' ').trim().slice(0, 3500);
  } catch (e) {}
  cache.put(k, t, 3600);
  return t;
}

function assistantReply(person, from, text) {
  const arrived = Date.now();  // the 60-second window starts when their text comes in
  const props = PropertiesService.getScriptProperties();
  const key = props.getProperty('GROQ_API_KEY'), mode = assistantModeNow();
  if (!key || mode === 'off') return false;
  // A tapback ("Liked “…”", "Loved “…”") is not a message: never answer it (Nov 14, Lisa's ❤️ got a full reply).
  if (/^\s*(liked|loved|laughed at|emphasi[sz]ed|disliked|questioned|reacted [^ ]+ to|removed an? \w+ from)\s+[“"']/i.test(String(text || ''))) return true;
  // Nov 20 (Julián: "always let a client end a conversation… an emoji, a like, a thumbs up or a heart is the end"): an
  // emoji-only text ends it, and an "Edited to “…”" event is not a new message (Mckenna's edit got a 2nd Shawna reply).
  if (/^\s*edited to\s+[“"']/i.test(String(text || ''))) return true;
  if (!String(text || '').replace(/[\s\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f!.]/gu, '')) return true;
  const name = assistantName();
  const p = fubFetch('people/' + person.id + '?fields=id,firstName,lastName,tags,stage,price', null, 'get');
  const tags = p.tags || [];
  const notes = personHistory(person.id);
  const thread = bbThread(from), first = realFirst(p);
  // Nov 25 ("Shawna isn't responding to clients": George and Justin got silence since Nov 23): everything she reads before a
  // reply (rules, team inventory, his recent texts, the thread, notes, emails) outgrew the free Groq plan's per-request size
  // limit, every model refused it and the error was only logged. Now: the full context is capped, a refusal retries with a
  // slim context, and if she still can't answer, Julián is told right away (never silence).
  const head = 'Contact: ' + (first ? [first, p.lastName].join(' ') : '(name unknown, never guess one)') + '\nStage: ' + (p.stage || '') + '\nTags: ' + tags.join(', ') + whoTheyAre(tags);
  const ask = '\n\nThey just texted: "' + text + '"\n\nReply as JSON only.';
  const fullCtx = () => (thread ? '\nThe text conversation so far (oldest first, from the phone):\n' + String(thread).split('\n').slice(-40).join('\n').slice(-6000) : '') +
    '\nFollow Up Boss notes, emails and calls (oldest first):\n' + String(notes).slice(-3500) + (function () { try { const c = personCampaigns(p.id); return c ? '\nCAMPAIGNS (set to go out to them):\n' + String(c).slice(0, 800) : ''; } catch (e) { return ''; } })() + (function () { try { const f = fubFetch('people/' + p.id + '?fields=emails', null, 'get'); const m = emailHistory((f.emails || []).map(e => e.value), 14); return m ? '\nTheir recent emails (oldest first):\n' + String(m).slice(-2000) : ''; } catch (e) { return ''; } })() +
    String(liveInfo(text) || '').slice(0, 1500);
  const slimCtx = () => (thread ? '\nThe text conversation so far (latest lines, oldest first):\n' + String(thread).split('\n').slice(-12).join('\n').slice(-2000) : '') +
    '\nRecent Follow Up Boss notes:\n' + String(notes).split('\n').slice(-5).join('\n').slice(-1200);
  const sys = assistantPrompt(name, assistantPersona(from));
  const slimSys = String(sys).replace(/\n\nTEAM INVENTORY[\s\S]*?Full portfolio: thedebenedettoteamlv\.com\/#\/portfolio/, '')
    .replace(/\nHOW JULIÁN REALLY TEXTS[^\n]*(\n• [^\n]*)*/, '');
  let r;
  try {
    r = groqChat(key, convoModel(text), [{role: 'system', content: sys}, {role: 'user', content: head + fullCtx() + ask}], {fallback: clientModel()});
  } catch (err1) {
    console.log('Assistant full context failed: ' + err1.message);
    try {
      r = groqChat(key, clientModel(), [{role: 'system', content: slimSys}, {role: 'user', content: head + slimCtx() + ask}], {maxTokens: 600});
    } catch (err2) {
      const why = String(err2.message || err2).replace(/sk-[\w-]+|gsk_[\w]+|AIza[\w-]+/g, '…').slice(0, 220);
      props.setProperty('LAST_AI_ERROR', JSON.stringify({at: new Date().toISOString(), who: person.id, why: why}));
      shawnaLog('error', 'Reply to ' + ([first, p.lastName].join(' ').trim() || from) + ' failed', why);
      try { notifyJulian('🙋 ' + (first || 'A client') + ' texted and I couldn\'t answer', (first || 'They') + ' texted: "' + String(text).slice(0, 160) + '"\n\nMy AI didn\'t respond (' + why.slice(0, 90) + '). This one\'s yours for now.', '', [first, p.lastName].join(' ').trim()); } catch (e) {}
      throw err2;
    }
  }
  let out; try { out = JSON.parse(r); } catch (e) { out = {reply: '', escalate: true, reason: 'unreadable AI answer'}; }
  learnFromReply(p, out, 'a text');
  if (out.important || out.escalate) stat('neededYou');
  const sens0 = ASSISTANT.escalate.test(text) || ASSISTANT.pullout.test(text) || tags.indexOf('Has Agent') >= 0 || tags.indexOf('No Shawna') >= 0;
  const reply = varyOpener(humanize(out.reply), thread, realFirst(p));
  const sensitive = ASSISTANT.escalate.test(text) || ASSISTANT.pullout.test(text) || tags.indexOf('Has Agent') >= 0 || tags.indexOf('Text Opt-Out') >= 0 || tags.indexOf('No Shawna') >= 0;
  const hour = Number(Utilities.formatDate(new Date(), 'America/Los_Angeles', 'H'));
  const today = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd'), cnt = 'AI_CNT_' + person.id;
  const used = (props.getProperty(cnt) || '').split('|'), n = used[0] === today ? Number(used[1]) : 0;
  const muted = Number(props.getProperty('AI_MUTE_' + from) || 0) > Date.now();  // Julián is talking with them himself
  // He said "Hey Shawna" in this thread in the last 3 hours: answer right away, no human pacing, any mode.
  const invited = Number(props.getProperty('SHAWNA_ON_' + from) || 0) > Date.now() - 3 * 36e5;
  const ok = reply && !out.escalate && !sensitive && n < Number(props.getProperty('ASSISTANT_MAX_PER_DAY') || 40) && !muted;
  // Replies to someone who texted first may go until 10pm (ASSISTANT_END_HOUR); texts Julián starts stay 9am-9pm (TCPA).
  const endHour = Number(props.getProperty('ASSISTANT_END_HOUR') || 22);
  // The client closed the conversation ("thanks!", "ok", "sounds good", 👍): they get the last word, no reply (Nov 13).
  const closer = /^\s*(?:(?:ok(?:ay)?|great|sounds good|perfect)[,!.\s]*)?(?:we|i)(?:'ll| will) (?:let you know|be in touch|reach out|get back to you)[^?]*$/i.test(text) || /^\s*(?:(?:ok(?:ay)?|yes|yeah|yep|yup|great|perfect|awesome|got it|sure)[,!.…\s]+)?(ok(ay)?|k|thanks?( (you|so much|again|a lot))?|thank you( (so much|again|julian|julián))?|ty|thx|sounds good|perfect|great|got it|will do|cool|awesome|you too|same to you|bye|talk soon|have a good (one|day|night)|👍|🙏|❤️|😊|🙂|👌)[\s.!…🙏👍😊🙂❤️]*$/i.test(text);
  // Nov 21 (George: "Sounds good brotha ty 😊" got a 🙏 reply): any short text with no question and no ask that only thanks or
  // agrees ends the conversation too.
  const words = String(text).trim().split(/\s+/).length;
  const closer2 = !closer && words <= 8 && !/\?/.test(text) && /\b(thanks?|thank you|ty|thx|tysm|appreciate|sounds good|perfect|got it|will do|bet|cool|awesome|great)\b/i.test(text) &&
    !/\b(can|could|would|will) you\b|\b(what|when|where|how|which|need|want|send|call|text me|email|look|find|show|tour|price|list)\b/i.test(text);
  if (closer2) { try { conversationRecap(person.id, 'they wrapped it up'); } catch (e) { console.log('Recap: ' + e.message); } return true; }
  if (closer) { try { conversationRecap(person.id, 'they wrapped it up'); } catch (e) { console.log('Recap: ' + e.message); } }
  // Alert wording (Nov 13): either she's answering (he can jump in) or it's his (she did NOT reply). Never both.
  const willAnswer = ok && !closer && hour >= 8 && hour < endHour && (mode === 'auto' || mode === 'backup' || invited);
  const pulling = ASSISTANT.pullout.test(text);
  if (out.important || out.escalate || pulling) {  // only what matters reaches Julián's phone (once per person every 2 hours; a pull-out always)
    props.setProperty('LAST_ALERT_ID', JSON.stringify({id: person.id, at: Date.now()}));
    const k = 'IMP_' + person.id;
    if (pulling || Date.now() - Number(props.getProperty(k) || 0) > 2 * 36e5) {
      props.setProperty(k, String(Date.now()));
      const quote = (first || 'They') + ' texted: "' + String(text).slice(0, 140) + '"' + (out.why || out.reason ? ' (' + (out.why || out.reason) + ')' : '');
      try { notifyJulian(pulling ? '🙋 ' + (first || 'A client') + ' may be pulling out. This one\'s yours' : willAnswer ? '💬 ' + (first || 'A client') + ' texted (I\'m answering)' : '🙋 ' + (first || 'A client') + ' needs YOU',
        quote + (willAnswer ? '\n\nI\'m answering and keeping the conversation going. Text them yourself within a minute and I won\'t send mine.'
          : '\n\nI did NOT reply: this one\'s for you. Want me to write it? Say "reply to ' + (first || 'them') + '" and anything to include.'), '', [first, p.lastName].join(' ').trim()); } catch (e) {}
    }
  }
  if (closer) return true;  // nothing to answer and no "answer today" task: they wrapped it up
  if (mode === 'backup' && ok && hour >= 8 && hour < endHour && !invited && props.getProperty('ASSISTANT_FAST') === 'off') {  // hold it; send only if Julián hasn't replied in time
    const delay = Number(props.getProperty('ASSISTANT_DELAY_MIN') || 2);
    const q = JSON.parse(props.getProperty('AI_PENDING') || '{}');
    q[from] = {personId: person.id, reply: reply, next: out.next || '', due: Date.now() + delay * 6e4};
    props.setProperty('AI_PENDING', JSON.stringify(q));
    return true;
  }
  if (mode === 'auto' && ok && hour >= 8 && hour < endHour && !invited && props.getProperty('ASSISTANT_INSTANT') !== 'on' && props.getProperty('ASSISTANT_FAST') === 'off') {
    // Like a person (Julián's own texts to Shawna are still answered instantly). If Julián texts them himself in the
    // meantime, this reply is canceled.
    const q = JSON.parse(props.getProperty('AI_PENDING') || '{}');
    q[from] = {personId: person.id, reply: reply, next: out.next || '', due: Date.now() + humanDelay(text, reply, from) * 1000, paced: true};
    props.setProperty('AI_PENDING', JSON.stringify(q));
    return true;
  }
  const auto = (mode === 'auto' || (mode === 'backup' && props.getProperty('ASSISTANT_FAST') !== 'off') || invited) && ok && hour >= 8 && hour < endHour;
  // Julián, Nov 11: answer within about 10 seconds. A short human pause (3 to 8 s, shorter for short replies), then send,
  // unless he jumped into the thread himself in the meantime.
  // Dec 8 (Julián: "if I text back Shawna doesn't automatically respond, I have 60 seconds to respond to each message"): every client
  // text waits ASSISTANT_HOLD_SEC (default 60) in AI_PENDING; his own text to them cancels it (assistantCancel in bbWebhook), otherwise
  // processAssistantQueue sends it right on time. (No sleeping here: the webhook holds the script lock, so his text couldn't land.)
  if (auto && !invited && props.getProperty('ASSISTANT_INSTANT') !== 'on') {
    const hold = Number(props.getProperty('ASSISTANT_HOLD_SEC') || 60), q = JSON.parse(props.getProperty('AI_PENDING') || '{}');
    q[from] = {personId: person.id, reply: reply, next: out.next || '', due: arrived + hold * 1000, paced: true, who: [first, p.lastName].filter(Boolean).join(' ')};
    props.setProperty('AI_PENDING', JSON.stringify(q));
    return true;
  }
  if (!auto) {
    fubFetch('notes', {personId: person.id, subject: name + ' draft', body: (reply ? 'Suggested reply:\n' + reply : 'No reply drafted.') +
      (out.escalate || sensitive ? '\n\nNeeds you: ' + (out.reason || 'sensitive topic') : '') + (out.next ? '\nNext step: ' + out.next : '')});
    return false;
  }
  const intro = (props.getProperty('AI_INTRO_' + person.id) || assistantPersona(from) === 'julian') ? '' : assistantIntro() + ' ';
  props.setProperty('AI_SENDING_' + from, String(Date.now()));
  bbSendParts(from, intro + reply);
  props.setProperty('AI_INTRO_' + person.id, '1'); props.setProperty(cnt, today + '|' + (n + 1));
  fubFetch('notes', {personId: person.id, subject: textSentSubject(), body: intro + reply + '\n\n(sent by ' + name + ')' + (out.next ? '\nNext step: ' + out.next : '')});
  try {  // remember the conversation so Julián gets one recap when it ends (conversationRecap)
    const ck = 'AI_CONVO_' + person.id, c = JSON.parse(props.getProperty(ck) || 'null');
    const fresh = !c || Date.now() - c.last > 3 * 36e5;
    props.setProperty(ck, JSON.stringify({from: from, name: [first, p.lastName].filter(Boolean).join(' '), start: fresh ? Date.now() : c.start,
      last: Date.now(), n: fresh ? 1 : c.n + 1, next: out.next || (c && !fresh ? c.next : '')}));
  } catch (e) {}
  return true;
}

/** Conversation recap (Nov 21, Julián: "she carried the conversation but she didn't recap me… a recap after it's closed").
 *  When a conversation Shawna handled ends (the client wraps it up, or 45 quiet minutes after her last reply, checked by
 *  processAssistantQueue), Julián gets ONE text: what they want, what was promised to them and his next step. Saved as a
 *  FUB note "Conversation recap" and, when something is owed, a FUB task due today. */
function conversationRecap(personId, why) {
  const props = PropertiesService.getScriptProperties(), ck = 'AI_CONVO_' + personId;
  const c = JSON.parse(props.getProperty(ck) || 'null'); if (!c) return false;
  props.deleteProperty(ck);
  const key = props.getProperty('GROQ_API_KEY'); if (!key) return false;
  let thread = ''; try { thread = bbThread(c.from) || ''; } catch (e) {}
  const lines = String(thread).split('\n'); thread = lines.slice(-40).join('\n');
  let r = {}; try {
    r = JSON.parse(groqChat(key, props.getProperty('GROQ_ROUTER_MODEL') || 'openai/gpt-oss-20b', [
      {role: 'system', content: 'You summarize a text conversation between a client and Julián\'s assistant (texting as Julián) for Julián, a Las Vegas Realtor. Use ONLY what is in the thread. Return JSON: {"summary": "1-2 plain sentences", "wants": "what the client wants, with every detail they gave (price, beds, baths, areas, must-haves, timing, money down)", "promised": "anything we told them we would do or send, else empty", "next": "Julián\'s one concrete next step, else empty", "task": true if Julián owes them something}'},
      {role: 'user', content: 'Client: ' + c.name + '\nConversation (oldest first):\n' + thread + (c.next ? '\nAssistant\'s note: ' + c.next : '')}], {maxTokens: 700}));
  } catch (e) { r = {summary: 'Shawna texted with ' + c.name + ' (' + c.n + ' replies).', next: c.next || ''}; }
  const first = String(c.name || 'them').split(' ')[0];
  const msg = '📋 Recap: ' + (c.name || 'a client') + ' (I handled it, ' + c.n + ' repl' + (c.n === 1 ? 'y' : 'ies') + ')\n\n' + (r.summary || '') +
    (r.wants ? '\n\nWhat ' + first + ' wants:\n' + r.wants : '') + (r.promised ? '\n\nWe told ' + first + ':\n' + r.promised : '') +
    (r.next ? '\n\n👉 Your next step:\n' + r.next : '');
  bossTextSafe(msg);
  try { fubFetch('notes', {personId: personId, subject: 'Conversation recap', body: msg.replace(/^📋 /, '') + '\n\n(' + (why || 'conversation ended') + ')'}); } catch (e) {}
  if (r.next && r.task !== false) {
    try { fubFetch('tasks', {personId: personId, assignedUserId: 2, name: String(r.next).slice(0, 240), type: 'Follow Up',
      dueDate: Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd')}); } catch (e) {}
  }
  return true;
}
/** processAssistantQueue hook: recap conversations that went quiet 45+ minutes after Shawna's last reply. */
function recapQuietConversations() {
  const props = PropertiesService.getScriptProperties(), all = props.getProperties();
  Object.keys(all).filter(k => /^AI_CONVO_\d+$/.test(k)).forEach(k => {
    try { const c = JSON.parse(all[k]); if (Date.now() - c.last > 45 * 6e4) conversationRecap(k.replace('AI_CONVO_', ''), 'quiet 45 minutes'); }
    catch (e) { props.deleteProperty(k); }
  });
}

/** How long a person would take to answer (seconds, before the queue's own 0-60 s tick): time to read their text,
 *  time to type the reply, a moment to think, all with natural randomness. Faster when they're texting back and forth
 *  right now. Research (Nov 11): dynamic, length-based delays feel most human; a short "ok" shouldn't take as long as a
 *  paragraph; and keep a live conversation inside a couple of minutes. Actual send: about 10 s to 3 min. */
function humanDelay(theirText, reply, phone) {
  const read = Math.min(String(theirText || '').length / 30, 10);   // reading their text, ~30 characters a second
  const type = Math.min(String(reply || '').length / 5, 60);        // thumb typing, ~5 characters a second
  const think = 2 + Math.random() * 10;
  const lastOut = Number(PropertiesService.getScriptProperties().getProperty('AI_LAST_OUT_' + phone) || 0);
  const pace = Date.now() - lastOut < 3 * 6e4 ? 0.5 : 1;             // they answered within 3 min: keep the rhythm going
  const jitter = 0.7 + Math.random() * 0.6;
  return Math.round(Math.min((read + type + think) * pace * jitter, 10));  // Julián, Nov 11: never longer than 10 s
}

/** Today's (or this week's) calendar, numbered to-dos and what's waiting on Julián. Numbered tasks are remembered so he
 *  can text "do 2" / "done 2". Used by the agenda command and the morning briefing. */
/** "today" | "tomorrow" | "week" from what he said. */
function agendaRange(t) { t = String(t || ''); return /week|7 days|next few days/i.test(t) ? 'week' : /tomorrow|next day|tmrw|tmr/i.test(t) ? 'tomorrow' : 'today'; }
function rangeBounds(range) {
  const now = new Date(), day = d => Utilities.parseDate(Utilities.formatDate(d, 'America/Los_Angeles', 'yyyy-MM-dd') + ' 00:00', 'America/Los_Angeles', 'yyyy-MM-dd HH:mm');
  const start = range === 'tomorrow' ? new Date(day(now).getTime() + 864e5) : now;
  const end = new Date(day(now).getTime() + (range === 'week' ? 7 : range === 'tomorrow' ? 2 : 1) * 864e5 - 1);
  return {start: start, end: end};
}

/** His calendars only (Julián, Nov 12: calendar and to-dos are different things). Personal + bcolv business, with
 *  the copies Shawna syncs onto the personal calendar left out so nothing shows twice. */
function calendarText(range) {
  const {start, end} = rangeBounds(range), fmt = (d, f) => Utilities.formatDate(new Date(d), 'America/Los_Angeles', f), evs = [], seen = {};
  // Nov 20: an event that started the night before and runs past midnight ("Jewel 9 PM") showed under tomorrow too.
  const from = range === 'tomorrow' ? start.getTime() : 0;
  const add = (t, s, biz) => { if (s < from) return; const k = String(t).toLowerCase().replace(/\W+/g, '') + '|' + Math.round(s / 6e4); if (seen[k]) return; seen[k] = 1; evs.push({t: t, s: s, biz: biz}); };
  try { CalendarApp.getDefaultCalendar().getEvents(start, end).forEach(e => { if (!/\[synced by Shawna\]/.test(e.getDescription() || '')) add(e.getTitle(), e.getStartTime().getTime(), false); }); } catch (e) {}
  try { ((bcolvCall({action: 'events', from: start.toISOString(), to: end.toISOString()}) || {}).events || []).forEach(e => add(e.title, e.start, true)); } catch (e) {}
  evs.sort((x, y) => x.s - y.s);
  const label = range === 'week' ? 'this week' : range === 'tomorrow' ? 'tomorrow' : 'today';
  if (!evs.length) return '📅 nothing on your calendars ' + label + '.';
  return '📅 ' + label + ':\n\n' + evs.slice(0, 15).map(x => '• ' + fmt(x.s, range === 'week' ? 'EEE h:mm a' : 'h:mm a') + '  ' + x.t + (x.biz ? ' (business)' : '')).join('\n\n');
}

/** His to-do list only: Follow Up Boss tasks due today (overdue included), tomorrow, or this week, plus texts waiting
 *  on him and approvals. Numbered so he can text "do 2" / "done 2". */
/** Cuts at a word, with "…", so lines never end mid-word ("provid", "cour"; Dec 8). */
function clipWords(s, n) {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  if (s.length <= n) return s;
  const c = s.slice(0, n), sp = c.lastIndexOf(' ');
  return (sp > n * 0.6 ? c.slice(0, sp) : c).replace(/[\s,;:.-]+$/, '') + '…';
}

function todoText(range, o) {
  o = o || {};
  const props = PropertiesService.getScriptProperties(), lines = [], {end} = rangeBounds(range);
  const fmt = (d, f) => Utilities.formatDate(new Date(d), 'America/Los_Angeles', f), today = fmt(new Date(), 'yyyy-MM-dd');
  const tomorrow = fmt(new Date(Date.now() + 864e5), 'yyyy-MM-dd'), last = fmt(end, 'yyyy-MM-dd');
  try {
    const me = Number(props.getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id;
    const all = fubFetch('tasks?assignedUserId=' + me + '&isCompleted=false&limit=60&sort=dueDate&fields=id,name,dueDate,personId', null, 'get').tasks || [];
    let tasks = all.filter(t => { const d = String(t.dueDate || '').slice(0, 10); return range === 'tomorrow' ? d === tomorrow : d <= last; });
    // Dec 8: the morning update already lists "📞 Call back Michelle…", so her "Shawna took their call" task isn't repeated.
    if (o.skipCallTasks) tasks = tasks.filter(t => !(o.skipCallTasks[t.personId] && /took (their|the) call|call (them )?back/i.test(String(t.name || ''))));
    // "Wait for Emilee to send…" isn't something he can do today: those go on one "waiting on" line, not the numbered list.
    const waitOn = tasks.filter(t => /^([\w'’ ]{1,30}: )?wait(ing)? (for|on|until)\b/i.test(String(t.name || '')));
    tasks = tasks.filter(t => waitOn.indexOf(t) < 0);
    const old = tasks.filter(t => String(t.dueDate || '').slice(0, 10) < today).length;
    const list = tasks.slice(0, 10), names = {};
    list.forEach(t => { if (t.personId && !(t.personId in names)) { try { const pp = fubFetch('people/' + t.personId + '?fields=id,name,firstName,lastName', null, 'get'); names[t.personId] = [realFirst(pp), pp.lastName].join(' ').trim() || pp.name; } catch (e) { names[t.personId] = ''; } } });
    if (list.length) props.setProperty('AGENDA_TASKS', JSON.stringify(list.map(t => ({id: t.id, personId: t.personId, due: String(t.dueDate || '').slice(0, 10), name: String(t.name || '').slice(0, 200), who: names[t.personId] || ''}))));
    const label = range === 'week' ? 'this week' : range === 'tomorrow' ? 'tomorrow' : 'today';
    if (list.length) lines.push('✅ to do ' + label + ' (' + tasks.length + (old ? ', ' + old + ' past due' : '') + '):\n\n' +
      list.map((t, i) => (i + 1) + '. ' + (names[t.personId] ? names[t.personId] + ': ' : '') + clipWords(String(t.name || '').replace(/^\w+: /, '').replace(/ Answer today\.| Call them back\./, ''), 110) +
        (String(t.dueDate || '').slice(0, 10) > today ? ' (' + fmt(Utilities.parseDate(String(t.dueDate).slice(0, 10), 'America/Los_Angeles', 'yyyy-MM-dd'), 'EEE') + ')' : '')).join('\n\n') +
      '');
    else lines.push('✅ nothing on your to-do list ' + label + '.');
    if (waitOn.length) {
      const wn = {}; waitOn.forEach(t => { if (t.personId && !(t.personId in names) && !(t.personId in wn)) { try { const pp = fubFetch('people/' + t.personId + '?fields=id,name,firstName,lastName', null, 'get'); wn[t.personId] = [realFirst(pp), pp.lastName].join(' ').trim() || pp.name; } catch (e) { wn[t.personId] = ''; } } });
      const who = []; waitOn.forEach(t => { const n = names[t.personId] || wn[t.personId]; if (n && who.indexOf(n) < 0) who.push(n); });
      lines.push('⏳ waiting on them (' + waitOn.length + '): ' + (who.join(', ') || 'see Follow Up Boss') + '.');
    }
  } catch (e) { lines.push('✅ I couldn\'t open your tasks just now.'); }
  try {
    const waiting = JSON.parse(props.getProperty('TEXT_LOG') || '[]').filter(x => !x.reply && !x.read && !isOwnNumber(x.phone) && Date.now() - x.at < 2 * 864e5).length;
    if (waiting) lines.push('💬 ' + waiting + ' text' + (waiting > 1 ? 's' : '') + ' may be waiting on you.');
    try {
      const sh = getSS().getSheetByName(TEXT_QUEUE_TAB.name);
      if (sh && sh.getLastRow() > 1) {
        const sc = sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues().filter(r => r[3] === 'scheduled' && r[4] === 'pending' && r[0] instanceof Date && r[0] <= end);
        if (sc.length) lines.push('🕒 scheduled texts:\n\n' + sc.slice(0, 6).map(r => '• ' + fmt(r[0], 'EEE h:mm a') + ' to ' + r[2]).join('\n\n'));
      }
    } catch (e) {}
    const q = pendingQueue();
    if (q.length) lines.push('⏳ waiting for your OK:\n\n' + q.map(x => '#' + x.n + ' ' + pendingLabel(x)).join('\n\n') + '');
  } catch (e) {}
  return lines.join('\n\n');
}

// Someone asking off the list, by email (subject or their own words) or in a text that isn't a plain STOP.
const UNSUB_RE = /\b(unsubscribe|unsub|remove me|take me off|stop (emailing|sending|contacting)|opt(ed)? ?out|no more emails|do not (email|contact) me|don'?t (email|contact) me)\b/i;
/** Takes a contact off every email: tags Unsubscribed + Do Not Email + Not Interested (the funnel, newsletters and the
 *  past-client loop skip them), pauses running action plans, logs a note and tells Julián. No reply is sent to them. */
function unsubscribeContact(p, how, said) {
  const props = PropertiesService.getScriptProperties(), k = 'UNSUB_' + p.id;
  if (props.getProperty(k)) return;
  props.setProperty(k, String(Date.now()));
  try { fubFetch('people/' + p.id + '?mergeTags=true', {tags: ['Unsubscribed', 'Do Not Email', 'Not Interested']}, 'put'); } catch (e) {}
  try { (fubFetch('actionPlansPeople?personId=' + p.id, null, 'get').actionPlansPeople || []).filter(a => a.status === 'Running')
    .forEach(a => fubFetch('actionPlansPeople/' + a.id, {status: 'Paused'}, 'put')); } catch (e) {}
  const who = [realFirst(p), p.lastName].join(' ').trim() || p.name || 'A contact';
  try { fubFetch('notes', {personId: p.id, subject: 'Unsubscribed', body: who + ' asked to unsubscribe by ' + how + ': "' + String(said || '').replace(/\s+/g, ' ').slice(0, 300) +
    '"\nTagged Unsubscribed + Do Not Email + Not Interested and paused their email plans. Don\'t email them unless they reach out first.'}); } catch (e) {}
  try { notifyJulian('🚫 ' + who + ' unsubscribed', 'They asked to be taken off your emails, so I took them off everything and noted it in Follow Up Boss.', '', who); } catch (e) {}
}

/** Every alert Shawna texts Julián (calls, website leads, bookings, email briefs…), last 3 days, so his daily update can
 *  list what came in even when the alert text never reached him (Nov 12: the Mac was down during calls and emails). */
function logAlert(msg) {
  try {
    const props = PropertiesService.getScriptProperties(), t = String(msg || '').replace(/\s+/g, ' ').trim();
    if (!t || /^(🧪|Shawna here|I am connected|I'm back online)/.test(t) || /\bjulian test\b|\(email test\)/i.test(t)) return;
    let log = JSON.parse(props.getProperty('ALERT_LOG') || '[]').filter(x => Date.now() - x.at < 3 * 864e5);
    log.push({at: Date.now(), t: t.slice(0, 220)});
    while (JSON.stringify(log).length > 7000) log.shift();
    props.setProperty('ALERT_LOG', JSON.stringify(log));
  } catch (e) {}
}

/** "What's new since your last update": calls Shawna took, alerts (leads, bookings, emails), unread emails from people.
 *  Covers everything since the last full update (at most 3 days, at least the last 18 hours). */
function whatsNewText() {
  const props = PropertiesService.getScriptProperties(), now = Date.now();
  const since = Math.max(now - 3 * 864e5, Number(props.getProperty('WHATSNEW_AT') || 0) || (now - 18 * 36e5));  // since the last update or clear (Nov 13)
  const fmt = t => Utilities.formatDate(new Date(t), 'America/Los_Angeles', now - t > 20 * 36e5 ? 'EEE h:mm a' : 'h:mm a');
  const out = [], alerts = JSON.parse(props.getProperty('ALERT_LOG') || '[]').filter(x => x.at > since);
  // Calls Shawna answered (Follow Up Boss call notes), unless an alert already covered that call.
  try {
    const notes = (fubFetch('notes?limit=40&sort=-created&fields=id,subject,body,created,personId', null, 'get').notes || [])
      .filter(n => /^Call with Shawna/.test(n.subject || '') && new Date(n.created).getTime() > since)
      .filter(n => !alerts.some(a => /^📞/.test(a.t) && Math.abs(a.at - new Date(n.created).getTime()) < 15 * 6e4));
    const calls = notes.slice(0, 6).map(n => {
      let who = '';
      try { const pp = fubFetch('people/' + n.personId + '?fields=id,name,firstName,lastName,tags,phones', null, 'get'); if (isTestPerson(pp)) return ''; who = [realFirst(pp), pp.lastName].join(' ').trim() || pp.name; } catch (e) {}
      return '• ' + fmt(new Date(n.created).getTime()) + ', ' + (who || 'a caller') + '\n' + String(n.body || '').split('\n')[0].slice(0, 140);
    });
    if (calls.filter(Boolean).length) out.push('📞 calls Shawna took:\n\n' + calls.filter(Boolean).join('\n\n'));
  } catch (e) {}
  if (alerts.length) out.push('🔔 since your last update:\n\n' + alerts.slice(-10).map(a => '• ' + fmt(a.at) + '\n' + a.t.replace(/\s*\(#\d+\)\s*$/, '').slice(0, 170)).join('\n\n'));
  // Replies to his emails, straight from Follow Up Boss, so they show even if he already opened them in Gmail.
  // Automatic replies (a "Received" email within 2 minutes of one he sent them, like out of office) are left out.
  const replied = [];
  try {
    const me = Number(props.getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id;
    const people = (fubFetch('people?limit=25&sort=-lastActivity&fields=id,name,firstName,lastName,lastActivity,assignedUserId,tags,phones', null, 'get').people || [])
      .filter(p => new Date(p.lastActivity).getTime() > since && (!p.assignedUserId || p.assignedUserId === me) && !isTestPerson(p));
    people.forEach(p => {
      if (replied.length >= 8) return;
      const ems = fubFetch('emails?personId=' + p.id + '&limit=6&sort=-created', null, 'get').emails || [];
      const sentTimes = ems.filter(e => e.status === 'Sent').map(e => new Date(e.created).getTime());
      const got = ems.filter(e => e.status === 'Received' && (e.relatedPeople || []).some(r => r.personId === p.id && r.sentByPerson) &&
        new Date(e.created).getTime() > since && !sentTimes.some(t => { const d = new Date(e.created).getTime() - t; return d >= 0 && d < 45e3; }));  // under 45 s = an automatic reply
      if (got.length) replied.push({who: [realFirst(p), p.lastName].join(' ').trim() || p.name, at: new Date(got[0].created).getTime()});
    });
    if (replied.length) out.push('📧 replied to your emails:\n\n' + replied.map(x => '• ' + x.who + ' (' + fmt(x.at) + ')').join('\n\n'));
  } catch (e) {}
  // Other unread emails from real people (not system mail), newest first.
  try {
    const r = bcolvCall({action: 'search', query: 'in:inbox is:unread after:' + Math.floor(since / 1000) + ' -from:me', max: 15});
    const seen = {}, mails = ((r && r.messages) || []).filter(x => !x.fromMe && !/mailer-daemon|postmaster|no-?reply|notification|followupboss|google\.com|calendar/i.test(x.from) &&
      !/delivery status|undeliverable|auto.?reply|out of office/i.test(x.subject || ''))
      .sort((x, y) => y.date - x.date).filter(x => { const k = String(x.from).toLowerCase(); if (seen[k]) return false; seen[k] = 1; return true; })
      .filter(x => !replied.some(r => String(x.from).toLowerCase().indexOf(String(r.who).split(' ')[0].toLowerCase()) >= 0)).slice(0, 6);
    if (mails.length) out.push('📧 unread emails:\n\n' + mails.map(x => '• ' + (String(x.from).replace(/<.*>/, '').replace(/"/g, '').trim() || x.from) + '\n' + String(x.subject || '(no subject)').slice(0, 70)).join('\n\n') +
      '');
  } catch (e) {}
  return out.length ? out.join('\n\n') : '🔔 nothing new came in since your last update.';
}

/** "What do I have today" / morning briefing: everything pressing or new. Calendar, what came in (calls, leads, emails),
 *  then to-dos, waiting texts and approvals (Julián, Nov 12). */
function agendaText(week) {  // Nov 18: same trimmed, forward-looking update as the morning text (no recap of what he already saw)
  return morningUpdateText({week: !!week});
}

// ---------- Approvals: several can wait at once, numbered (#1, #2…); plain YES = the newest ----------
function pendingQueue() {
  return JSON.parse(PropertiesService.getScriptProperties().getProperty('BOSS_QUEUE') || '[]').filter(x => Date.now() - x.at < 6 * 36e5 && !(x.phone && bbE164(x.phone) === TEXTING.myNumber) &&
    !/\btest\b/i.test(String(x.who || '')) && !/^julian\.crider@gmail\.com$/i.test(String(x.email || '')));
}
function addPending(item) {
  const props = PropertiesService.getScriptProperties();
  let q = pendingQueue();
  item.at = item.at || Date.now();
  item.n = q.length ? Math.max.apply(null, q.map(x => x.n || 0)) + 1 : 1;
  q.push(item); q = q.slice(-6);
  props.setProperty('BOSS_QUEUE', JSON.stringify(q));
  props.setProperty('BOSS_PENDING', JSON.stringify(item));
  return item.n;
}
function pendingLabel(x) {
  if (!x.who || /^(undefined|unknown|null)$/i.test(String(x.who))) x = Object.assign({}, x, {who: x.phone ? String(x.phone).replace(/^\+1/, '') : 'someone'});
  if (x.kind === 'blast') return 'group send "' + x.label + '"';
  return x.kind === 'email' ? 'email to ' + x.who + (x.email ? ' (' + x.email + ')' : '') : x.kind === 'voice' ? 'voice memo to ' + x.who : x.kind === 'deal' ? 'move ' + x.who + '\'s deal to ' + x.stageName
    : x.kind === 'holiday' ? x.label + ' texts to ' + x.count + ' people' : x.kind === 'freepicks' ? x.count + ' ' + x.label : x.kind === 'event' ? 'add ' + x.title + ' to your calendar' : x.kind === 'invite' ? 'calendar invite (by text) to ' + x.who : 'text to ' + x.who + (x.phone ? ' (' + prettyPhone(x.phone) + ')' : '');
}
// No reply instructions in her texts (Julián, Nov 12: "this isn't 2020"): she asks like a person; "yes", "send it", "go" work.
// With several approvals waiting, just the number so "yes to 2" is possible.
function yesHint(n) { return pendingQueue().length > 1 ? '(#' + n + ')' : ''; }

// ---------- Weekly numbers (for the Friday scorecard) ----------
function weekKey() { return 'STAT_' + Utilities.formatDate(new Date(), 'America/Los_Angeles', "YYYY-'W'ww"); }
function stat(key, n) {
  try {
    const props = PropertiesService.getScriptProperties(), k = weekKey(), o = JSON.parse(props.getProperty(k) || '{}');
    o[key] = (o[key] || 0) + (n || 1); props.setProperty(k, JSON.stringify(o));
  } catch (e) {}
}

// ---------- Deals: Shawna notices offers, contracts and closings and offers to move the deal card ----------
const DEAL_SIGNALS = {
  offer: {buyer: 21, seller: 36, label: 'OFFER', contact: 'Pending'}, under_contract: {buyer: 28, seller: 24, label: 'UNDER CONTRACT (Due Diligence)', contact: 'Pending'},
  closed: {buyer: 25, seller: 26, label: 'CLOSED', contact: 'Closed'}, listing: {buyer: 20, seller: 20, label: 'LISTING PREP', contact: 'Active Client'}};
function suggestDeal(personId, signal, why) {
  const sg = DEAL_SIGNALS[signal]; if (!sg || !personId) return;
  const props = PropertiesService.getScriptProperties(), k = 'DEAL_SUG_' + personId + '_' + signal;
  if (Date.now() - Number(props.getProperty(k) || 0) < 3 * 864e5) return;  // once every 3 days per person and signal
  props.setProperty(k, String(Date.now()));
  const pp = fubFetch('people/' + personId + '?fields=id,name,firstName,lastName', null, 'get'), who = [realFirst(pp), pp.lastName].join(' ').trim() || pp.name;
  const n = addPending({kind: 'deal', personId: personId, who: who, signal: signal, stageName: sg.label});
  const boss = bbE164(props.getProperty('ALERT_TEXT_TO') || props.getProperty('TEST_TEXT_TO') || '');
  const msg = '🏠 Sounds like ' + who + ' ' + {offer: 'is making an offer', under_contract: 'is under contract', closed: 'closed', listing: 'wants to list'}[signal] +
    (why ? ' (' + String(why).slice(0, 120) + ')' : '') + '. Want me to move their deal to ' + sg.label + ' in Follow Up Boss? ' + yesHint(n);
  if (boss) { try { bbSend(boss, msg); bossMemory('assistant', msg); } catch (e) {} }
}
function moveDeal(pend) {
  const sideSeller = (fubFetch('deals?personId=' + pend.personId + '&limit=10', null, 'get').deals || []).some(d => Number(d.pipelineId) === 2 && !/closed|lost/i.test(String(d.stageName || '')));
  const key = {offer: sideSeller ? 'seller_offer' : 'buyer_offer', under_contract: sideSeller ? 'seller_escrow' : 'buyer_escrow', closed: sideSeller ? 'seller_closed' : 'buyer_closed', listing: 'listing_prep'}[pend.signal];
  if (key) { const r = setDealStage(pend.personId, key, {why: 'Julián approved by text.'}); try { runListingFlow([]); } catch (e) {} return r.label; }
  const sg = DEAL_SIGNALS[pend.signal], me = fubFetch('me', null, 'get').id;
  const deals = fubFetch('deals?personId=' + pend.personId + '&limit=10', null, 'get').deals || [];
  const open = deals.filter(d => !/closed|lost/i.test(String(d.stageName || '')))[0] || deals[0];
  const seller = open ? Number(open.pipelineId) === 2 : pend.signal === 'listing';
  const stageId = seller ? sg.seller : sg.buyer;
  if (open) fubFetch('deals/' + open.id, {stageId: stageId}, 'put');
  else fubFetch('deals', {name: pend.who + ' · ' + sg.label.toLowerCase(), stageId: stageId, peopleIds: [pend.personId], userIds: [me]});
  try { fubFetch('people/' + pend.personId, {stage: sg.contact}, 'put'); } catch (e) {}
  fubFetch('notes', {personId: pend.personId, subject: 'Deal moved', body: 'Deal moved to ' + sg.label + ' (Julián approved by text).'});
  return sg.label;
}

// ---------- Dates he types (Nov 14: "Monday at 10a" became Fri Nov 20; the AI miscounts weekdays) ----------
/** "Monday", "monday the 16th", "the 16th", "tomorrow", "Nov 20" + "10a" / "10:30am" / "2pm" → 'YYYY-MM-DDTHH:mm' Las Vegas, or ''. */
/** Links in a draft must be real (Dec 9: the router wrote "juliancrender.com/?search=70f5895db04940" for
 *  juliancrider.com/?search=70f5895db04940d987). Any link not in his message or recent chat is swapped for the closest real one. */
function fixUrls(msg, text) {
  const URL = /https?:\/\/[^\s"'<>)]+|\b(?:[a-z0-9-]+\.)+(?:com|net|org|io|co)\/[^\s"'<>)]*/gi;
  let hist = ''; try { hist = JSON.parse(PropertiesService.getScriptProperties().getProperty('BOSS_HISTORY') || '[]').map(x => x.t).join('\n'); } catch (e) {}
  const known = Array.from(new Set((String(text || '') + '\n' + hist).match(URL) || [])).map(u => u.replace(/[.,;:!?]+$/, ''));
  const bare = u => u.replace(/^https?:\/\//, '').replace(/^www\./, '').toLowerCase();
  return String(msg || '').replace(URL, u => {
    const tail = (u.match(/[.,;:!?]+$/) || [''])[0], v = u.slice(0, u.length - tail.length);
    if (!known.length || known.some(k => bare(k) === bare(v))) return u;
    let best = null, bd = 1e9; known.forEach(k => { const d = editDistance(bare(k), bare(v)); if (d < bd) { bd = d; best = k; } });
    return (best && bd <= Math.max(12, bare(v).length * 0.4) ? best : u) + tail;
  });
}

function resolveWhen(text) {
  const tz = 'America/Los_Angeles', t = String(text || '').toLowerCase(), now = new Date();
  const ymd = d => Utilities.formatDate(d, tz, 'yyyy-MM-dd');
  const today = Utilities.parseDate(ymd(now) + ' 12:00', tz, 'yyyy-MM-dd HH:mm');
  let day = null;
  // Relative times (Nov 14: "remind me to call Lisa in about an hour" became tomorrow): in 20 min / an hour / 2 hours / 3 days.
  const rel = t.match(/\b(?:in|is|within)\s+(?:about\s+|like\s+|around\s+|roughly\s+|another\s+)?(?:an?\s+(?=\d))?(an?|a couple(?: of)?|a few|half an?|\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m|days?|weeks?)\b/);
  if (rel) {
    const n = /^an?$/.test(rel[1]) ? 1 : /couple/.test(rel[1]) ? 2 : /few/.test(rel[1]) ? 3 : /half/.test(rel[1]) ? 0.5 : Number(rel[1]);
    const unit = /^h/.test(rel[2]) ? 36e5 : /^m/.test(rel[2]) ? 6e4 : /^w/.test(rel[2]) ? 7 * 864e5 : 864e5;
    if (unit >= 864e5) { const d = new Date(today.getTime() + n * unit); return ymd(d) + 'T10:00'; }
    return Utilities.formatDate(new Date(now.getTime() + n * unit), tz, "yyyy-MM-dd'T'HH:mm");
  }
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const md = t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b/);
  const dom = t.match(/\b(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b/);
  const wd = days.findIndex(d => new RegExp('\\b' + d + '\\b').test(t));
  if (/\btomorrow\b/.test(t)) day = new Date(today.getTime() + 864e5);
  else if (/\btoday\b|\btonight\b/.test(t)) day = today;
  else if (md) { const y = Number(Utilities.formatDate(now, tz, 'yyyy')); day = new Date(y, months.indexOf(md[1]), Number(md[2]), 12); if (day < today) day.setFullYear(y + 1); }
  else if (dom) { day = new Date(today); day.setDate(Number(dom[1])); if (day < today) { day.setMonth(day.getMonth() + 1); } }
  else if (wd >= 0) { const cur = Number(Utilities.formatDate(now, tz, 'u')) % 7; let add = (wd - cur + 7) % 7; if (add === 0) add = 7; if (/\bnext\s+week\b/.test(t)) add += 7; day = new Date(today.getTime() + add * 864e5); }
  if (!day) return '';
  // The time written right after the date wins (Dec 9: "after 5pm would be safest… Tuesday Dec 15th 5:30p" became 5:00).
  const dm = md || dom, near = dm ? t.slice(dm.index + dm[0].length, dm.index + dm[0].length + 25).match(/^[\s,@at]*(\d{1,2})(?::(\d{2}))?\s*(a|p)\.?m?\.?\b/) : null;
  const tm = near || t.match(/\b(\d{1,2})(?::(\d{2}))?\s*(a|p)\.?m?\.?\b/) || t.match(/\bat\s+(\d{1,2})(?::(\d{2}))?\b/);
  let h = 10, m = 0;
  if (tm) { h = Number(tm[1]) % 12; m = Number(tm[2] || 0); if (tm[3] === 'p' || (!tm[3] && h < 8)) h += 12; }
  return ymd(day) + 'T' + ('0' + h).slice(-2) + ':' + ('0' + m).slice(-2);
}

// ---------- How it goes out (Nov 13, Julián: "have her say text or email so I know what's happening") ----------
function prettyPhone(ph) { const d = String(ph || '').replace(/\D/g, '').slice(-10); return d.length === 10 ? d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6) : String(ph || ''); }
function viaText(ph) { return '📱 TEXT (iMessage/SMS) from your business line 702-498-2571 to ' + prettyPhone(ph); }
function viaEmail(addr, thread) { return '✉️ EMAIL from julianc@bcolv.com to ' + addr + (thread ? ' (reply in their email thread)' : ''); }

// ---------- Wrong-person guard (Nov 13: "Rewrite the email" to Emilee went to Deborah Faustina) ----------
/** The name a draft greets ("Hi Emilee," / "Hey Lisa") or ''. */
function greetName(body) { const m = String(body || '').match(/^\s*(?:hi|hey|hello|dear|good (?:morning|afternoon|evening))\s+([A-Za-zÀ-ÿ'’-]{2,})/i); return m ? m[1] : ''; }
/** True when the greeting names someone other than the recipient (first name, nickname-tolerant: same first 3 letters). */
function greetMismatch(body, p) {
  const g = greetName(body).toLowerCase(); if (!g || /^(there|all|team|everyone|guys|friend|neighbor)$/.test(g)) return false;
  const first = String(realFirst(p) || p.firstName || String(p.name || '').split(' ')[0] || '').toLowerCase();
  return !!first && g.slice(0, 3) !== first.slice(0, 3);
}

// ---------- Deal cards by text + automatic cards (Nov 13, Julián: "I want Shawna to be able to move deal cards") ----------
// His own words are the approval: "Lisa is in escrow, closing Dec 20", "Dan's offer got accepted", "list Lisa's house",
// "Lisa's listing is live", "start a buyer deal for Dan". The flow messages for the new stage start right away.
const DEAL_STAGES = {
  buyer_nurture: {id: 32, p: 1, label: 'Buyers › NURTURE', contact: ''}, hot_buyer: {id: 19, p: 1, label: 'Buyers › HOT BUYERS', contact: 'Active Client'},
  buyer_offer: {id: 21, p: 1, label: 'Buyers › OFFER', contact: 'Pending'}, buyer_escrow: {id: 28, p: 1, label: 'Buyers › DUE DILIGENCE (escrow)', contact: 'Pending'},
  buyer_loan: {id: 23, p: 1, label: 'Buyers › LOAN/APPRAISAL', contact: 'Pending'}, buyer_closed: {id: 25, p: 1, label: 'Buyers › CLOSED', contact: 'Closed'},
  seller_followup: {id: 35, p: 2, label: 'Sellers › PERSONAL LISTINGS (follow up)', contact: ''}, construction: {id: 34, p: 2, label: 'Sellers › CONSTRUCTION', contact: ''},
  listing_prep: {id: 20, p: 2, label: 'Sellers › LISTING PREP', contact: 'Active Client'}, active_listing: {id: 22, p: 2, label: 'Sellers › ACTIVE LISTINGS', contact: 'Active Client'},
  seller_offer: {id: 36, p: 2, label: 'Sellers › OFFERS', contact: 'Pending'}, seller_escrow: {id: 24, p: 2, label: 'Sellers › DUE DILIGENCE (escrow)', contact: 'Pending'},
  seller_appraisal: {id: 29, p: 2, label: 'Sellers › APPRAISAL/LOAN', contact: 'Pending'}, seller_closed: {id: 26, p: 2, label: 'Sellers › CLOSED', contact: 'Closed'},
  gifts: {id: 30, p: 2, label: 'Sellers › CLIENT GIFTS', contact: ''}, lost: {id: 37, p: 2, label: 'Sellers › LOST', contact: ''}};
const CONTACT_ORDER = ['lead', 'active client', 'pending', 'closed', 'past client'];
/** Moves (or creates) the person's deal card. Returns the label. opts: {closeDate: 'YYYY-MM-DD', name, price, quiet}. */
function setDealStage(personId, key, opts) {
  const st = DEAL_STAGES[key]; if (!st) throw new Error('unknown stage ' + key);
  opts = opts || {};
  const me = Number(PropertiesService.getScriptProperties().getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id;
  const deals = (fubFetch('deals?personId=' + personId + '&limit=20', null, 'get').deals || []).filter(d => Number(d.pipelineId) === st.p);
  const open = deals.filter(d => !/closed|lost/i.test(String(d.stageName || '')))[0] || (key.match(/closed|lost|gifts/) ? deals[0] : null);
  const body = {stageId: st.id};
  if (opts.closeDate) body.projectedCloseDate = opts.closeDate;
  if (opts.price) body.price = Number(opts.price);
  let deal;
  if (open) deal = fubFetch('deals/' + open.id, body, 'put');
  else {
    const pp = fubFetch('people/' + personId + '?fields=id,name,firstName,lastName', null, 'get'), who = [realFirst(pp), pp.lastName].join(' ').trim() || pp.name;
    deal = fubFetch('deals', Object.assign({name: opts.name || (who + (st.p === 2 ? ' · listing' : ' · buying')), peopleIds: [personId], userIds: [me]}, body));
  }
  if (st.contact) { try {
    const cur = String((fubFetch('people/' + personId + '?fields=stage', null, 'get') || {}).stage || '').toLowerCase();
    if (CONTACT_ORDER.indexOf(cur) < CONTACT_ORDER.indexOf(st.contact.toLowerCase())) fubFetch('people/' + personId, {stage: st.contact}, 'put');
  } catch (e) {} }
  try { fubFetch('notes', {personId: personId, subject: 'Deal moved', body: 'Deal ' + (open ? 'moved' : 'created') + ': ' + st.label + (opts.closeDate ? ' · closing ' + opts.closeDate : '') + (opts.why ? '\n' + opts.why : '')}); } catch (e) {}
  return {label: st.label, created: !open, deal: deal};
}
/** Boss action dealmove. */
function dealMoveCommand(a, text) {
  const raw = String(a.message || text || '');
  if (!a.who) return 'whose deal?';
  const p = findOne(a.who); if (!p) return 'I couldn\'t find ' + a.who + ' in Follow Up Boss.';
  const key = String(a.stage || '').trim();
  if (!DEAL_STAGES[key]) return 'which stage? For example: listing prep, active listing, offer, escrow, closed.';
  const iso = String(a.when || '').match(/^\d{4}-\d{2}-\d{2}/);
  const r = setDealStage(p.id, key, {closeDate: iso ? iso[0] : '', price: a.price, why: 'Julián by text: "' + raw.slice(0, 200) + '"'});
  let extra = '';
  try { const n = runListingFlow([]); if (n) extra = ' The first update for this stage is lined up; I texted you what it says.'; } catch (e) { console.log('Flow after move: ' + e.message); }
  const escrow = /escrow|appraisal|loan/.test(key);
  return (r.created ? 'started ' : 'moved ') + (p.name || a.who) + '\'s deal ' + (r.created ? 'in ' : 'to ') + r.label + (iso ? ', closing ' + iso[0] : '') + '. ✅' + extra +
    (escrow && !iso ? '\n\nWhat\'s the closing date? Tell me ("' + realFirst(p) + ' closes Dec 20") and I\'ll time the walkthrough, signing and closing reminders.' : '');
}
/** Boss action pipeline: every open deal by stage, with days in stage. */
function pipelineText(ask) {
  const escrowOnly = /escrow|under contract|pending|closing/i.test(String(ask || ''));
  const me = Number(PropertiesService.getScriptProperties().getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id, out = [];
  const byStage = {};
  [1, 2].forEach(pid => (fubFetch('deals?pipelineId=' + pid + '&limit=100', null, 'get').deals || []).forEach(d => {
    if (/closed|lost|gifts/i.test(String(d.stageName || ''))) return;
    if (escrowOnly && [28, 23, 24, 29].indexOf(Number(d.stageId)) < 0) return;  // Due Diligence, Loan/Appraisal (buyers + sellers)
    if (d.users && d.users.length && !d.users.some(u => Number(u.id) === Number(me))) return;
    const k = (pid === 1 ? 'Buyers' : 'Sellers') + ' › ' + String(d.stageName || d.stageId).trim();
    const days = d.enteredStageAt ? Math.floor((Date.now() - new Date(d.enteredStageAt).getTime()) / 864e5) : null;
    const toClose = d.projectedCloseDate ? Math.ceil((new Date(d.projectedCloseDate).getTime() - Date.now()) / 864e5) : null;
    (byStage[k] = byStage[k] || []).push('• ' + (d.name || 'deal') + (days != null ? ' (' + days + 'd in stage)' : '') +
      (d.projectedCloseDate ? ' · closes ' + Utilities.formatDate(new Date(d.projectedCloseDate), 'America/Los_Angeles', 'MMM d') + (toClose != null && toClose >= 0 ? ' (' + toClose + ' days)' : '') : escrowOnly ? ' · no closing date yet' : ''));
  }));
  Object.keys(byStage).forEach(k => out.push(k + '\n' + byStage[k].join('\n')));
  if (escrowOnly) return out.length ? '🔑 In escrow right now:\n\n' + out.join('\n\n') : 'Nobody is in escrow right now.';
  return out.length ? '📋 Your deals right now:\n\n' + out.join('\n\n') : 'You don\'t have any open deal cards right now.';
}

/** 8am every day: what's open and what's next, not a recap of what he already lived through (Julián, Nov 18: "it
 *  repeats itself… more current and future facing… leads I could reach out to"). Sections, each only when it has
 *  something: today's calendar + tomorrow's first items, what still needs him (unanswered texts, callers to call back,
 *  unread emails, to-dos, approvals), who to reach out to in Follow Up Boss, his open deals, and a system warning only
 *  when something is actually down. Turn off with Script Property MORNING_BRIEFING = off. */
/** A text that ends the conversation rather than asking for a reply (Nov 22, Julián: "Shawna needs to know the difference between
 *  a reply and an ending of the conversation"): tapbacks/reactions, edits, emoji-only, and short thank-you/agree texts with no ask. */
function convoEnded(text) {
  const t = String(text || '').trim();
  if (!t) return true;
  if (/^(liked|loved|laughed at|emphasi[sz]ed|disliked|questioned|reacted\s+\S+\s+to|removed an? \S+ from|edited to)\s+[“"']/i.test(t)) return true;
  if (!t.replace(/[\s\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f!.]/gu, '')) return true;
  const words = t.split(/\s+/).length;
  return words <= 8 && !/\?/.test(t) && /\b(thanks?|thank you|ty|thx|tysm|appreciate|sounds good|perfect|got it|will do|bet|cool|awesome|great|you too)\b/i.test(t) &&
    !/\b(can|could|would|will) you\b|\b(what|when|where|how|which|need|want|send|call|text me|email|look|find|show|tour|price|list)\b/i.test(t);
}
function morningBriefing() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('MORNING_BRIEFING') === 'off') return;
  const boss = bbE164(props.getProperty('ALERT_TEXT_TO') || props.getProperty('TEST_TEXT_TO') || '');
  if (!boss) return;
  // Nov 22 (Julián: "it did send within one long text again"): one text per section, a few seconds apart.
  const parts = morningUpdateText({morning: true, parts: true});
  parts.forEach((m, i) => { try { if (i) Utilities.sleep(2500); bbSend(boss, humanize(m)); } catch (e) { console.log('Morning briefing: ' + e.message); bossTextSafe(m); } });
  try { bossMemory('assistant', parts.join('\n\n')); } catch (e) {}
}

/** opts.morning: the 8am text (greeting + Shawna's drafted follow-ups for people in the database). opts.week: this
 *  week's calendar and to-dos instead of today + tomorrow ("what do I have this week"). */
function morningUpdateText(opts) {
  opts = opts || {};
  const props = PropertiesService.getScriptProperties(), now = Date.now(), tz = 'America/Los_Angeles';
  const fmt = (t, f) => Utilities.formatDate(new Date(t), tz, f);
  const ago = t => (now - t < 20 * 36e5 && fmt(t, 'yyyyMMdd') === fmt(now, 'yyyyMMdd')) ? fmt(t, 'h:mm a') : fmt(t, 'EEE h:mm a');
  const since = Math.max(now - 3 * 864e5, Number(props.getProperty('WHATSNEW_AT') || 0) || (now - 24 * 36e5));
  const parts = [opts.morning ? 'Good morning ☀️ ' + fmt(now, 'EEEE, MMM d') : ''];
  let me = 0; try { me = Number(props.getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id; } catch (e) {}
  const nameOf = p => [realFirst(p), p.lastName].join(' ').trim() || p.name || '';
  const skip = p => !p || isTestPerson(p) || (me && p.assignedUserId && Number(p.assignedUserId) !== Number(me)) ||
    /^(Trash|Closed|Past Client)$/i.test(String(p.stage || '')) ||
    (p.tags || []).some(t => /^(Not Interested|Unsubscribed|Has Agent|Deceased|Bad Email|Agent|Partner)$/i.test(t));

  // 1. Calendar: today in full, tomorrow's first three.
  parts.push(calendarText(opts.week ? 'week' : 'today'));
  if (!opts.week) { try { const tm = calendarText('tomorrow'); if (!/nothing on your calendars/.test(tm)) parts.push(tm.split('\n\n').slice(0, 4).join('\n\n')); } catch (e) {} }

  // 2. Still needs you: only open loops.
  const need = [], callBacks = {};
  try {  // client texts nobody has answered yet (the thread's last line is theirs), one line per person
    const seen = {};
    JSON.parse(props.getProperty('TEXT_LOG') || '[]').filter(x => now - x.at < 3 * 864e5 && !x.read && !x.reply && !isOwnNumber(x.phone))
      .reverse().forEach(x => {
        const ph = x.phone || '', k = ph || x.who;
        if (!ph || seen[k] || need.length >= 5) return; seen[k] = 1;
        if (/^\s*(?:(?:ok(?:ay)?|great|perfect|awesome|got it|sounds good|yes|yep|cool)[,!.\s]*)*(?:thanks?|thank you|thank you so much|ty|appreciate (?:it|you))?[\s!.…🙏🏾🙏👍🏾👍❤️😊]*$/i.test(String(x.text || ''))) return;
        if (convoEnded(x.text)) return;  // Nov 22: "Liked …", "Reacted 🙏🏾 to …", "Sounds good brotha ty 😊" ended the talk, nothing to answer
        let th = []; try { th = bbThread(ph).split('\n').filter(Boolean); } catch (e) {}
        if (th.length && /Julián: /.test(th[th.length - 1])) return;  // Julián or Shawna already answered
        let who = x.who;
        try { const p = (fubFetch('people?limit=1&fields=id,firstName,lastName,name,tags,stage,assignedUserId,phones&phone=' + ph.replace(/\D/g, '').slice(-10), null, 'get').people || [])[0];
          if (p && isTestPerson(p)) return; if (p) who = nameOf(p) || who; } catch (e) {}
        need.push('• 💬 ' + who + ' texted ' + ago(x.at) + ', no reply yet:\n"' + clipWords(x.text, 140) + '"');
      });
  } catch (e) {}
  try {  // callers Shawna took who left something real to follow up on, one line per person
    const seen = {};
    (fubFetch('notes?limit=40&sort=-created&fields=id,subject,body,created,personId', null, 'get').notes || [])
      .filter(n => /^Call with Shawna/.test(n.subject || '') && new Date(n.created).getTime() > since).forEach(n => {
        if (seen[n.personId] || need.length >= 8) return; seen[n.personId] = 1;
        const sum = String(n.body || '').split('\n')[0];
        if (/no (caller )?(information|details|summary)|did not provide any|outside real.?estate|wrong number|^no summary/i.test(sum)) return;
        let p = null; try { p = fubFetch('people/' + n.personId + '?fields=id,name,firstName,lastName,tags,stage,assignedUserId,phones', null, 'get'); } catch (e) {}
        if (p && isTestPerson(p)) return;
        const ph = p && (p.phones || [])[0] ? String(p.phones[0].value || '') : '';
        if (p) callBacks[p.id] = 1;
        need.push('• 📞 Call back ' + ((p && nameOf(p)) || 'a caller') + (ph && !/\d{3}-\d{3}-\d{4}/.test(nameOf(p)) ? ' ' + prettyPhone(ph) : '') + ' (' + ago(new Date(n.created).getTime()) + '):\n' + clipWords(sum, 160));
      });
  } catch (e) {}
  try {  // unread emails from real people (last 3 days)
    const r = bcolvCall({action: 'search', query: 'in:inbox is:unread newer_than:3d -from:me', max: 15}), seen = {};
    ((r && r.messages) || []).filter(x => !x.fromMe && !/mailer-daemon|postmaster|no-?reply|notification|followupboss|google\.com|calendar/i.test(x.from) &&
      !/delivery status|undeliverable|auto.?reply|out of office/i.test(x.subject || '')).sort((x, y) => y.date - x.date)
      .forEach(x => { const k = String(x.from).toLowerCase(); if (seen[k] || Object.keys(seen).length >= 4) return; seen[k] = 1;
        need.push('• 📧 ' + (String(x.from).replace(/<.*>/, '').replace(/"/g, '').trim() || x.from) + ' emailed you (unread):\n' + String(x.subject || '(no subject)').slice(0, 70)); });
  } catch (e) {}
  let todo = '';
  try { todo = todoText(opts.week ? 'week' : 'today', {skipCallTasks: callBacks}).split('\n\n').filter(b => !/^💬 \d+ texts? may be waiting|^✅ nothing on your to-do list/.test(b)).join('\n\n'); } catch (e) {}
  try { const dv = devLeadsDueText(); if (dv) todo = [todo, dv].filter(Boolean).join('\n\n'); } catch (e) {}
  if (need.length) parts.push('🙋 still needs you:\n\n' + need.join('\n\n'));
  if (todo) parts.push(todo);

  // 3. Gold mine (morning only): people in the database nobody has personally followed up with, each with a drafted
  // text or email waiting for his OK. Then: who to reach out to (email clicks/opens in the last day, new leads).
  const seen = {}, sig = [];
  try {
    const picks = []; let enrichNow = 0;
    const add = (id, why) => {
      if (!id || seen[id] || picks.length >= 6) return;
      if (opts.morning && !opts.signalsDone) { if (!sig.some(s => String(s.id) === String(id))) sig.push({id: id, why: why}); return; }
      seen[id] = 1;
      let p = null; try { p = fubFetch('people/' + id + '?fields=id,name,firstName,lastName,tags,stage,assignedUserId,phones,addresses', null, 'get'); } catch (e) { return; }
      if (skip(p)) return;
      const tags = p.tags || [], tier = tags.indexOf('Tier A') >= 0 ? 'Hot' : tags.indexOf('Tier B') >= 0 ? 'Warm' : '';
      // Dec 8 (his Dec 6 rule, "worth reaching out to are hot leads and deals, not warm leads and maybes", wasn't applied here):
      // email opens / RealScout only list Hot (Tier A / Hot tag) or people in a deal; brand-new leads still show.
      const inDeal = /^(Active Client|Pending|Under Contract)$/i.test(String(p.stage || ''));
      if (!/^new /.test(why) && !inDeal && !tags.some(t => /^(Tier A|Hot)$/i.test(t))) return;
      if (opts.morning && !inDeal) return;  // Dec 9: everyone else Shawna follows up with herself (findOpportunities)
      if (inDeal && !tier) why += ' (your client)';
      const ph = (p.phones || [])[0] ? prettyPhone(String(p.phones[0].value || '')) : '';
      const how = tags.indexOf('Not DNC checked') >= 0 ? 'email only (not DNC checked)' : tags.indexOf('Text OK') >= 0 ? 'call or text ' + ph : ph ? 'call ' + ph : 'email';
      // Nov 22 (Julián: "their address or a link to their home address so I can pull their information… like a market analysis").
      const a = (p.addresses || [])[0] || {}, street = String(a.street || '').trim();
      const addr = street ? [street, a.city, [a.state, a.code].filter(Boolean).join(' ')].filter(Boolean).join(', ') : '';
      const home = addr ? '\n🏠 ' + addr + '\nhttps://maps.google.com/?q=' + encodeURIComponent(addr) +
        (/seller|worth/i.test(why) ? '\n💡 For a value report, text me: comps ' + street + (a.city ? ', ' + a.city : '') : '') : '';
      if (!props.getProperty('ENR_' + p.id) && enrichNow < 4 && Date.now() - now < 150e3) { enrichNow++; try { enrichPerson(p.id); } catch (e) {} }
      picks.push('• ' + nameOf(p) + (tier ? ' (' + tier + ')' : '') + ': ' + why + '\n' + how + home + enrichLine(p.id) + valueLine(p.id));
    };
    const sh = getSS().getSheetByName(EMAIL_OPENS_TAB.name);
    if (sh && sh.getLastRow() > 1) {
      const rows = sh.getRange(2, 1, Math.min(sh.getLastRow() - 1, 400), 8).getValues().filter(r => r[0] instanceof Date && now - r[0].getTime() < 24 * 36e5);
      rows.sort((x, y) => (y[3] === 'click') - (x[3] === 'click') || Number(y[5] || 0) - Number(x[5] || 0));
      const meaning = t => /equity|value|worth|cma|sell/i.test(t) ? '\n(may be wondering what their home is worth: possible seller)' : /market|rate|buydown/i.test(t) ? '\n(watching the market: possible buyer)' : /re.?intro|been a while/i.test(t) ? '\n(reconnecting: good time for a personal hello)' : '';
      rows.forEach(r => add(r[7], (r[3] === 'click' ? 'clicked' : Number(r[5]) > 1 ? 'opened ' + r[5] + 'x' : 'opened') + ' "' + String(r[4]).replace(/^JC /, '').slice(0, 40) + '"' + meaning(String(r[4]))));
    }
    try { const rs = {}; (fubFetch('events?limit=60&sort=-created', null, 'get').events || []).filter(e => /realscout/i.test(e.source || '') &&
        now - new Date(e.created).getTime() < 24 * 36e5 && !/realscout\.com\/agent\//i.test(e.pageUrl || '')).forEach(e => rs[e.personId] = (rs[e.personId] || 0) + 1);
      Object.keys(rs).sort((a, b) => rs[b] - rs[a]).forEach(id => add(id, 'active on RealScout (' + rs[id] + ' action' + (rs[id] > 1 ? 's' : '') + ' in the last day)\n(shopping for homes: possible buyer)')); } catch (e) {}
    (fubFetch('people?limit=25&sort=-created&fields=id,created,source,contacted,assignedUserId', null, 'get').people || [])
      .filter(p => now - new Date(p.created).getTime() < 5 * 864e5 && !p.contacted).forEach(p => add(p.id, 'new ' + (p.source || 'lead') + ' lead, not contacted yet'));
    if (opts.morning) {
      try { const o = findOpportunities(6, sig); o.ids.forEach(id => seen[id] = 1); if (o.text) parts.push(o.text); } catch (e) { console.log('Opportunities: ' + e.message); }
      opts.signalsDone = true; sig.forEach(s => add(s.id, s.why));
    }
    if (picks.length) parts.push('📈 worth reaching out to:\n\n' + picks.join('\n\n'));
  } catch (e) {}

  // 4. Open deals, closings first.
  try {
    const deals = [];
    [1, 2].forEach(pid => (fubFetch('deals?pipelineId=' + pid + '&limit=100', null, 'get').deals || []).forEach(d => {
      if (/closed|lost|gifts|nurture|personal listings/i.test(String(d.stageName || ''))) return;
      if (me && d.users && d.users.length && !d.users.some(u => Number(u.id) === Number(me))) return;
      const toClose = d.projectedCloseDate ? Math.ceil((new Date(d.projectedCloseDate).getTime() - now) / 864e5) : null;
      const pid0 = (d.people || [])[0] && d.people[0].id;
      deals.push({c: toClose == null ? 999 : toClose, pid: pid0, t: '• ' + (d.name || 'deal') + ': ' + String(d.stageName || '').trim().toLowerCase() +
        (toClose != null ? ', closes ' + fmt(new Date(d.projectedCloseDate), 'MMM d') + (toClose >= 0 ? ' (' + toClose + ' days)' : '') : '')});
    }));
    deals.sort((x, y) => x.c - y.c);
    // Dec 12: sellers' deal lines carry the same value + equity line (homeowners with a county record only).
    if (deals.length) parts.push('🏡 your deals:\n\n' + deals.slice(0, 6).map(x => x.t + (x.pid ? valueLine(x.pid) : '')).join('\n'));
  } catch (e) {}

  // 5. Only if something is actually down right now.
  if (props.getProperty('BB_DOWN_SINCE')) parts.push('⚠️ the texting Mac is offline, so I can\'t send or read texts. Wake it up or restart BlueBubbles.');
  if (parts.filter(Boolean).length <= 2 && /nothing on your calendars/.test(parts[1])) parts.push('🎉 Nothing open. Clear day.');
  props.setProperty('WHATSNEW_AT', String(now));
  if (opts.parts) {  // greeting + today's calendar + tomorrow together, then each section on its own
    const ps = parts.filter(Boolean), head = [];
    while (ps.length && (head.length === 0 || /^(Good morning|📅)/.test(ps[0]))) head.push(ps.shift());
    return [head.join('\n\n')].concat(ps);
  }
  return parts.filter(Boolean).join('\n\n');
}

// GOLD MINE (Julián, Nov 18: "Shawna should see the database as a gold mine… open house visitors who haven't been
// spoken to… emails, texts or voice memos"). Every morning she picks the few best people in his Follow Up Boss who came in
// (open house, call, website, text) or are warm/hot, but have had no personal touch (text, call, email from him or
// Shawna) in 14+ days, writes each a short follow-up as Julián and queues it for his OK. Text only with Text OK, else an
// email from bcolv. Nothing is sent without his YES; he can also ask for a voice memo instead. Each person is suggested
// at most once every 14 days (OPP_SEEN). OPPORTUNITIES=off turns it off; OPPORTUNITIES_PER_DAY (default 3).
function findOpportunities(max, signals) {
  // Nov 21 rework (Julián: "the opportunities should come from my Hot and Warm database… not just hey how's it going…
  // Shawna should say WHY I should call them… if it's just a check-in, that's a text Shawna sends as my AI assistant, I
  // shouldn't be doing all the work… send them individually so I can answer each one"):
  //  • pool = his Tier A / Tier B / Hot / Warm contacts only;
  //  • each gets real reasons from Follow Up Boss activity (activityScore: replies, inquiries, site/RealScout, email
  //    opens/clicks, saved homes, home value checks) + interest tags;
  //  • with a buying/selling signal → "📞 Worth a call" text to Julián: why, a Chris Voss opener, the number (no draft to approve);
  //  • no signal (just a check-in) → Shawna writes it AS his AI assistant (discloses she's AI, one easy personal question,
  //    "if you'd like to talk with Julián…") and it waits for his yes; Text OK only (no email check-ins from Shawna);
  //  • every pick is its own text, a minute apart, after the morning update (BOSS_REMINDERS), so he can answer each one.
  const props = PropertiesService.getScriptProperties(), now = Date.now(), out = {ids: [], text: ''};
  if (props.getProperty('OPPORTUNITIES') === 'off') return out;
  max = Number(props.getProperty('OPPORTUNITIES_PER_DAY') || max || 6);
  signals = signals || [];
  const key = props.getProperty('GROQ_API_KEY'); if (!key) return out;
  const me = Number(props.getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id;
  const seenMap = JSON.parse(props.getProperty('OPP_SEEN') || '{}');
  Object.keys(seenMap).forEach(k => { if (now - seenMap[k] > 30 * 864e5) delete seenMap[k]; });
  const pool = {};
  // Dec 6 (Julián: "worth reaching out to are hot leads and deals, not warm leads and maybes"): Tier A / Hot + clients in a deal.
  ['Tier A', 'Hot'].forEach(tag => {
    try { (fubFetch('people?tags=' + encodeURIComponent(tag) + '&limit=80&fields=allFields', null, 'get').people || []).forEach(p => pool[p.id] = p); } catch (e) {}
  });
  ['Active Client', 'Pending', 'Under Contract'].forEach(st => {
    try { (fubFetch('people?stage=' + encodeURIComponent(st) + '&limit=50&fields=allFields', null, 'get').people || []).forEach(p => pool[p.id] = p); } catch (e) {}
  });
  // Dec 9 (Julián, about Michael, Darryl, William, Eyal in "worth reaching out to": "I want Shawna to text them personally…
  // I don't want to have to do any outreach or talk to anyone until they are ready to talk"): people with a fresh signal
  // (email click/open, RealScout, new lead) join the pool whatever their tier; Shawna follows up with them herself.
  const sigWhy = {};
  signals.slice(0, 12).forEach(s => { if (!s || !s.id || pool[s.id]) { if (s && s.id) sigWhy[s.id] = s.why; return; }
    try { pool[s.id] = fubFetch('people/' + s.id + '?fields=allFields', null, 'get'); sigWhy[s.id] = s.why; } catch (e) {} });
  Object.keys(sigWhy).forEach(id => { if (pool[id] && !sigWhy[id]) delete sigWhy[id]; });
  const has = (p, re) => (p.tags || []).some(t => re.test(t));
  let queued = {};
  try { const sh = getSS().getSheetByName(TEXT_QUEUE_TAB.name);
    if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues().forEach(r => { if (/^(pending|review|held)$/.test(r[4])) queued[r[1]] = 1; }); } catch (e) {}
  const cands = Object.keys(pool).map(k => pool[k]).filter(p => Number(p.assignedUserId) === Number(me) && !isTestPerson(p) && !seenMap[p.id] && !queued[p.id] &&
    /^(Lead|Prospect|Nurture|Hot Prospect|Active Client|Pending|Under Contract)?$/i.test(String(p.stage || 'Lead')) &&
    !has(p, /^(Not Interested|Unsubscribed|Do Not Email|Has Agent|Deceased|Bad Email|Agent|Partner|Referral Partner|Not Now|No Shawna|Pause|Text Opt-Out|Supporter|Referral 100)$/i))
    .map(p => { const a = activityScore(p); if (sigWhy[p.id]) a.why = [String(sigWhy[p.id]).split('\n')[0]].concat(a.why);
      return {p: p, act: a, pts: a.pts + (has(p, /^(Tier A|Hot)$/) ? 10 : 0) + (sigWhy[p.id] ? 8 : 0)}; })
    .sort((x, y) => y.pts - x.pts).slice(0, 15);
  const picks = [];
  cands.forEach(c => {
    if (picks.length >= max) return;
    const p = c.p, phone = bbE164(((p.phones || [])[0] || {}).value || '');
    let notes = [], touched = 0;
    try { notes = fubFetch('notes?personId=' + p.id + '&limit=15&sort=-created&fields=subject,body,created', null, 'get').notes || []; } catch (e) {}
    notes.forEach(n => { if (/^(Text sent|Text from Juli|Email sent|Voice memo|Call|Send (bcolv )?(text|email)|Shawna (draft|replied)|Call notes|Conversation recap)/i.test(n.subject || '')) touched = Math.max(touched, new Date(n.created).getTime()); });
    try { (fubFetch('calls?personId=' + p.id + '&limit=3', null, 'get').calls || []).forEach(x => touched = Math.max(touched, new Date(x.created).getTime())); } catch (e) {}
    if (now - touched < 14 * 864e5) return;
    const why = c.act.why.filter(w => !/^quiet/.test(w));
    const interest = (p.tags || []).filter(t => /^(Buyer|Likely Seller|Relocation|Luxury Buyer|Open House Neighbor|Investor|Seller|Luxury Relocation 60 Days)$/i.test(t))
      .map(t => t.toLowerCase().replace(/^./, c => c.toUpperCase()));  // "SELLER, BUYER" showed raw (Dec 8)
    // Dec 6 (Julián: "I only want to call when people really want to talk… that might be after they respond to the text and
    // Shawna tries to book them"): a call card only when they reached out themselves in the last 7 days (replied, called, DM,
    // new inquiry); everyone else gets a text from him first, and Shawna books the call when they answer.
    const call = c.act.why.some(w => { const m = String(w).match(/^(replied by \w+|new inquiry) (\d+)d ago/); return m && Number(m[2]) <= 7; });
    // Nov 23 (Julián: "clients in the top 200… they engaged, they get a text even when they haven't agreed to text, just ask them to
    // opt out or stop within the text"): Top 200 without Text OK may get a FIRST text (his approval each time) that ends with the STOP
    // line + his contact card; once sent they're tagged Text OK. Never: opt-outs/unsubscribed/has agent (filtered above), NO_TEXT_TAGS,
    // or "Not DNC checked" (federal Do Not Call: no inquiry on record).
    // Dec 9 (Julián: "Shawna doesn't have to say STOP every time if she's already texted that thread"): the STOP line + contact
    // card go only in the FIRST text. Anyone who already got a text with "reply STOP" (e.g. the Thanksgiving greeting) and
    // didn't opt out is treated as Text OK: no STOP line, and the tag is added when this text goes out.
    const hadStop = notes.some(n => /^Text sent/i.test(n.subject || '') && /reply STOP/i.test(n.body || ''));
    const first = !!phone && !has(p, /^Text OK$/) && !hadStop && has(p, /^Top 200$/) && !(p.tags || []).some(t => NO_TEXT_TAGS.test(t));
    if (hadStop && phone && !has(p, /^Text OK$/) && (p._addTextOk = true) && !(p.tags || []).some(t => NO_TEXT_TAGS.test(t))) p.tags = (p.tags || []).concat('Text OK');
    const textOk = phone && (has(p, /^Text OK$/) || first) && !has(p, /^Not DNC checked$/);
    const inDeal = /active client|pending|under contract/i.test(String(p.stage || ''));
    const email = (p.emails || []).map(e => e.value).filter(v => validEmail(v))[0] || '';
    if (!textOk && !(email && !inDeal) && !call) return;   // no way to reach them that he allows
    const ctx = notes.filter(n => !/^(Shawna tagged|Funnel|Tier)/i.test(n.subject || '')).slice(0, 4).map(n => (n.subject || '') + ': ' + String(n.body || '').replace(/\s+/g, ' ').slice(0, 200)).join(' | ');
    picks.push({p: p, phone: phone, email: email, textOk: textOk, first: first && textOk, call: call, why: why, interest: interest, touched: touched, ctx: ctx,
      firstName: realFirst(p), who: [realFirst(p), p.lastName].join(' ').trim() || p.name, tier: /active client|pending|under contract/i.test(String(p.stage || '')) ? 'in a deal' : 'Hot', stage: p.stage || ''});
  });
  if (!picks.length) return out;
  picks.forEach(x => { if (!props.getProperty('ENR_' + x.p.id)) { try { enrichPerson(x.p.id); } catch (e) {} } x.hv = homeValue(x.p.id); });
  let drafts = [];
  try {
    drafts = JSON.parse(groqChat(key, props.getProperty('GROQ_MODEL') || ASSISTANT.model, [
      {role: 'system', content: 'You help Julián, a real estate agent, advisor and developer in Las Vegas and Henderson, follow up with his Hot and Warm leads. ' +
        'TODAY is ' + Utilities.formatDate(new Date(), 'America/Los_Angeles', 'EEEE, MMMM d, yyyy') + '. Anything about the time of year must fit TODAY: never mention a holiday that already passed (no Thanksgiving leftovers in December) and never talk about the new year before January 1. When unsure, leave the season out.\n' +
        'For each person:\n' +
        '- kind "call": write "meaning": one plain sentence on what their activity likely means for a deal or referral (e.g. "Opening your equity email five times usually means they\'re wondering what the house is worth"), and "opener": the first thing Julián could say on the call, Chris Voss style (a label or a no-oriented question), never pushy.\n' +
        '- kind "shawna": write "text": a short text from Shawna, Julián\'s AI assistant, who says so plainly in the first sentence ("Hi Ruth, it\'s Shawna, Julián\'s AI assistant 👋🏾"). Warm, human, 2 or 3 sentences, ONE easy personal question about them (plans for the holidays, how the year is treating them, how the new place is), then "If you ever want to talk with Julián, just reply here and I\'ll set it up." No selling, no homes, no prices.\n' +
        '- kind "call" ALSO write "text": a short text AS Julián (first person, his voice, no intro, never say you saw their email opens or site visits), 1 or 2 sentences: a personal how are you, or one helpful bit of information that fits their likely interest, then ONE easy calibrated (what/how) or no-oriented question. Not a pitch: the goal is a reply, and when they want to talk the call gets booked. Every person gets a DIFFERENT opening and question: never start two texts the same way, and use "would it be crazy" at most once in the whole batch. Mention something specific from their notes when there is something. No prices or numbers. Also write "subject": a 3 to 6 word email subject for the same message (no emoji), used when it goes by email.\n' +
        '- Someone marked "in a deal" is already Julián\'s client: never ask whether they want to buy or sell or talk price. Write a helpful check-in about the next step of their deal from the notes (photos, timing, paperwork, a question they had), or a simple "anything you need from me this week?"\n' +
        '- HOME VALUE given (not in a deal): the text MAY lead with it as the helpful bit, in his words, e.g. "Online estimates have homes like yours around $X right now, about $Y more than you paid. Want me to run real comps so you know the true number?" Call it an estimate, round it, never claim it\'s exact, never mention their loan or equity percent. This is the one exception to "no prices or numbers".\n' +
        'Never invent facts, homes, prices or dates; use only what is given. Never mention admin or record keeping (their email address, phone number, "our records", double checking info) and never assume what is going on in their life (showings, a move, a sale, the view from their home) unless the notes say it. Notes are private: never quote scores, tiers, tags or form answers. Fair Housing: never ask about family status, children, religion, age or who they live with. No dashes.\n' +
        'Return JSON: {"items":[{"id":<person id>,"meaning":"...","opener":"...","text":"...","subject":"..."}]}'},
      {role: 'user', content: picks.map(x => 'id ' + x.p.id + ' (' + x.who + ', ' + x.tier + (x.tier === 'in a deal' ? ', stage ' + x.stage : '') + ', kind call). ' +
        (x.why.length ? 'Recent activity: ' + x.why.join('; ') + '. ' : 'No recent activity. ') + (x.interest.length ? 'Interest: ' + x.interest.join(', ') + '. ' : '') +
        (x.touched ? 'Last personal touch ' + Math.floor((now - x.touched) / 864e5) + ' days ago. ' : 'No personal follow-up yet. ') + (x.ctx ? 'Notes: ' + x.ctx : '') +
        (x.hv ? ' HOME VALUE (online estimate, may use): worth about ' + rcMoney(x.hv.price) + (x.hv.low ? ' (range ' + rcMoney(x.hv.low) + ' to ' + rcMoney(x.hv.high) + ')' : '') +
          (x.hv.gain > 0 ? ', about ' + rcMoney(x.hv.gain) + ' more than they paid' + (x.hv.year ? ' in ' + x.hv.year : '') : '') + '.' : '')).join('\n\n')}],
      {maxTokens: 1400})).items || [];
  } catch (e) { console.log('Opportunity drafts: ' + e.message); return out; }
  const rs = JSON.parse(props.getProperty('BOSS_REMINDERS') || '[]');
  let k = 0;
  const sent = [], day = Utilities.formatDate(new Date(now), 'America/Los_Angeles', 'yyyyMMdd');
  picks.forEach(x => {
    const d = drafts.filter(d => String(d.id) === String(x.p.id))[0] || {};
    let msg;
    const home = enrichLine(x.p.id);
    // Dec 9 (Julián: "the only text that should get a clearance is the ones that are in my deal stage like Charles… Shawna should
    // follow up automatically"): everyone NOT in a deal gets the follow-up on its own, no approval. Text (Text OK, or an allowed
    // first text with the STOP line + his card, then tagged Text OK) through the Text Queue, else an email from julianc@bcolv.com.
    // He gets one summary of what went out; when someone answers wanting to talk, Shawna sends the booking link and tells him.
    if (x.tier !== 'in a deal' && d.text && !(greetMismatch && greetMismatch(humanize(d.text), x.p)) && props.getProperty('OPP_AUTO') !== 'off') {
      const body = humanize(d.text);
      try {
        const q = ensureTab(getSS(), TEXT_QUEUE_TAB);
        if (x.textOk) {
          if (!x.first && x.textOk && x.p._addTextOk) { try { markTextOk({id: x.p.id}, 'already texted with the reply STOP line, no opt-out'); } catch (e) {} }
          q.appendRow([new Date(now), x.p.id, cell(x.who), 'opp-' + day + (x.first ? '-first' : ''), 'pending', 0, '', cell(body + (x.first ? FIRST_TEXT_OPTOUT + ' || [contact card]' : ''))]);
          sent.push('• ' + x.who + ' (text' + (x.first ? ', first one, with your card and "reply STOP"' : '') + '): "' + body + '"\n  Why: ' + (x.why[0] || (x.interest.join(', ') || 'Hot lead, no personal touch in 14+ days')));
        } else if (x.email) {
          const sub = humanize(d.subject || 'Checking in, ' + x.firstName).replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, '').trim();
          q.appendRow([new Date(now), x.p.id, cell(x.who), 'autoemail-opp-' + day, 'pending', 0, '', cell('Subject: ' + sub + '\n\n' + body)]);
          sent.push('• ' + x.who + ' (email from julianc@bcolv.com, no text consent): "' + body + '"\n  Why: ' + (x.why[0] || 'Hot lead, no personal touch in 14+ days'));
        } else return;
        ensureTextQueueTrigger();
        try { fubFetch('notes', {personId: x.p.id, subject: 'Shawna follow-up', body: 'Shawna is following up on her own (Julián\'s Dec 9 rule). Why: ' + (x.why.join(', ') || 'Hot lead') + '\n\n' + body}); } catch (e) {}
      } catch (e) { console.log('Opportunity auto: ' + e.message); return; }
      seenMap[x.p.id] = now; out.ids.push(x.p.id);
      return;
    }
    if (x.tier !== 'in a deal' && !x.call) return;
    if (x.textOk && d.text && !(greetMismatch && greetMismatch(humanize(d.text), x.p))) {
      // Nov 23 (Julián: "for those opportunity iMessages that are calls, let's send them a text that I can approve… that way I'm only
      // calling people that respond"): a drafted text from him, waiting for his yes. OPP_AUTO=on later = sent without asking.
      const t = humanize(d.text) + (x.first ? FIRST_TEXT_OPTOUT + ' || [contact card]' : '');
      const n = addPending({personId: x.p.id, who: x.who, phone: x.phone, message: t, at: now, long: true, firstText: x.first});
      msg = (x.call ? '📞 They reached out (text first, or call): ' : '📈 Worth reaching out: ') + x.who + ' (' + x.tier + ')\n\nWhy: ' + (x.why.join(', ') || 'recent activity') + (x.interest.length ? ' · ' + x.interest.join(', ') : '') +
        (d.meaning ? '\n' + humanize(d.meaning) : '') + home + valueLine(x.p.id) + '\n\nText from you:\n"' + t.replace(/\s*\|\|\s*\[contact card\]/, '') + '"' + (x.first ? '\n👋 First text to them: it ends with "reply STOP" and your contact card goes with it.' : '') + '\n\n' + viaText(x.phone) + '\nWant me to send it? ' + yesHint(n);
    } else if (x.call) {
      msg = '📞 Worth a call: ' + x.who + ' (' + x.tier + ')\n\nWhy: ' + (x.why.join(', ') || 'recent activity') + (x.interest.length ? ' · ' + x.interest.join(', ') : '') +
        (d.meaning ? '\n' + humanize(d.meaning) : '') + (d.opener ? '\n\nOpener: "' + humanize(d.opener) + '"' : '') +
        home + valueLine(x.p.id) + '\n\n' + (x.phone ? prettyPhone(x.phone) : 'no phone on file, email only') + (x.touched ? '\nLast personal touch: ' + Math.floor((now - x.touched) / 864e5) + ' days ago' : '\nNobody has followed up personally yet');
    } else {
      if (!d.text) return;
      const t = humanize(d.text);
      if (greetMismatch && greetMismatch(t, x.p)) return;
      const n = addPending({personId: x.p.id, who: x.who, phone: x.phone, message: t + (x.first ? FIRST_TEXT_OPTOUT + ' || [contact card]' : ''), at: now, long: true, fromShawna: true, firstText: x.first});
      msg = '💬 Check-in from me: ' + x.who + ' (' + x.tier + ')\nNo buying or selling signs lately, so this one doesn\'t need your time. I\'d text as your AI assistant:\n\n"' + t + (x.first ? FIRST_TEXT_OPTOUT : '') + '"' + (x.first ? '\n👋 First text to them: your contact card goes with it.' : '') + '\n\n' +
        viaText(x.phone) + '\nWant me to send it? ' + yesHint(n);
    }
    rs.push({at: now + (++k) * 60 * 1000, msg: msg});
    seenMap[x.p.id] = now; out.ids.push(x.p.id);
  });
  if (sent.length) rs.push({at: now + (++k) * 60 * 1000, msg: '✅ I followed up for you (nothing for you to do):\n\n' + sent.join('\n\n') +
    '\n\nTexts go out after 9am. If anyone wants to talk, I\'ll send your booking link and tell you.'});
  props.setProperty('BOSS_REMINDERS', JSON.stringify(rs));
  props.setProperty('OPP_SEEN', JSON.stringify(seenMap));
  const nDeal = k - (sent.length ? 1 : 0);
  if (k) out.text = (sent.length ? '✅ I\'m following up with ' + sent.length + ' ' + (sent.length > 1 ? 'people' : 'person') + ' myself' : '') +
    (sent.length && nDeal > 0 ? ', and ' : '') + (nDeal > 0 ? '🏡 ' + nDeal + ' client update' + (nDeal > 1 ? 's' : '') + ' need your OK' : '') + '. Details coming next.';
  return out;
}

// ---------- RentCast: home search + comps (Nov 21) ----------
// Julián: "agents shouldn't have to manually search for properties". RentCast (rentcast.io) sells nationwide property data:
// active for-sale listings, value estimates with comparable sales. Key: RENTCAST_API_KEY via the Settings tab. Free plan =
// 50 requests a month (then $0.20 each); every search or comps report is ONE request. Data can lag the MLS by a day or more
// and HOA / garage / stories are often missing, so results say "confirm in the MLS". Never used to price a client's deal by
// text (SALES_RULES): comps go to Julián only.
function rentcastGet(path, params) {
  const key = PropertiesService.getScriptProperties().getProperty('RENTCAST_API_KEY');
  if (!key) return {code: 0, error: 'no key'};
  const q = Object.keys(params || {}).filter(k => params[k] !== '' && params[k] != null).map(k => k + '=' + encodeURIComponent(params[k])).join('&');
  // Dec 8 (Kinlock comps died with "Timeout: api.rentcast.io/…"): a slow or down RentCast never throws; callers get code 0 + error.
  let r; try { r = UrlFetchApp.fetch('https://api.rentcast.io/v1/' + path + (q ? '?' + q : ''), {headers: {'X-Api-Key': key, accept: 'application/json'}, muteHttpExceptions: true}); }
  catch (e) { console.log('RentCast ' + path + ': ' + e.message); return {code: 0, data: null, error: /timeout/i.test(e.message) ? 'RentCast timed out' : String(e.message).slice(0, 120)}; }
  stat('rentcast');
  let data = null; try { data = JSON.parse(r.getContentText()); } catch (e) {}
  try { const ss = getSS(), sh = ss.getSheetByName('RentCast Log') || ensureTab(ss, {name: 'RentCast Log', color: '#2e7d32', headers: ['When', 'Request', 'Status', 'Results', 'Sample (first result)']});
    sh.appendRow([new Date(), path + '?' + q, r.getResponseCode(), Array.isArray(data) ? data.length : (data && data.comparables ? data.comparables.length + ' comps' : ''), JSON.stringify(Array.isArray(data) ? data[0] : data || '').slice(0, 2000)]); } catch (e) {}
  return {code: r.getResponseCode(), data: data, error: r.getResponseCode() >= 300 ? String(r.getContentText()).slice(0, 200) : ''};
}
function rcNoKey() { return '🔑 RentCast isn\'t connected yet. Sign up free at rentcast.io, copy your API key, and put RENTCAST_API_KEY in column A of the Settings tab and the key in column B.'; }
function rcMoney(n) { n = Number(n); return n ? '$' + (n >= 1e6 ? (Math.round(n / 1e4) / 100) + 'M' : Math.round(n).toLocaleString('en-US')) : ''; }
function rcHoa(x) { const f = x && x.hoa && (x.hoa.fee != null ? x.hoa.fee : x.hoa); return f === 0 || f === '0' ? 'none listed' : Number(f) > 0 ? '$' + Math.round(Number(f)) + '/mo' : ''; }
// SEARCH PLAYBOOK (Nov 21, Julián: "show Shawna how to search… not a blanket filter but a legitimate search… one big rule:
// never show a property without photos"). How an agent actually searches, in order:
//  1. RULE #1: no photos → never shown. (If the data source carries no photos at all, she says so instead of listing homes.)
//  2. Hard must-haves: Active only; price inside the range (up to 3% over is kept but flagged "stretch"); beds/baths at least
//     what he asked; property type when given (manufactured/mobile, land and lots never unless he asks).
//  3. No-HOA asks: a known HOA fee > 0 is out; HOA unknown is kept but marked "HOA: verify" and ranked lower.
//  4. Ranked by fit, not price: every must-have met, fresh listings first (new in 14 days), fair $/sq ft vs the other
//     matches, newer build and bigger lot as tie-breakers; long-sitting homes (90+ days) are flagged (room to negotiate).
//  5. Best 5 only, each with a one-line "why it fits" and anything to verify (single story, garage, yard aren't in the data).
function rcPhotos(x) {
  const raw = x.photos || x.photoUrls || x.images || x.media || (x.listing && x.listing.photos) || (x._sv ? [x._sv] : []);
  return (Array.isArray(raw) ? raw : [raw]).map(p => typeof p === 'string' ? p : p && (p.url || p.href || p.mediaUrl)).filter(u => /^https?:\/\//.test(u || ''));
}
/** Google Street View photo of an address (GOOGLE_MAPS_KEY, Settings tab; restrict the key to juliancrider.com in Google
 *  Cloud since it shows in the page). The metadata check is free and skips homes with no street imagery. '' if none. */
function svPhoto(address) {
  const key = PropertiesService.getScriptProperties().getProperty('GOOGLE_MAPS_KEY'), a = String(address || '').trim();
  if (!key || !a) return '';
  try {
    const m = JSON.parse(UrlFetchApp.fetch('https://maps.googleapis.com/maps/api/streetview/metadata?location=' + encodeURIComponent(a) + '&key=' + key, {muteHttpExceptions: true}).getContentText());
    if (m.status !== 'OK') return '';
  } catch (e) { return ''; }
  return 'https://maps.googleapis.com/maps/api/streetview?size=800x500&fov=80&location=' + encodeURIComponent(a) + '&key=' + key;
}
function zillowLink(address) { return 'https://www.zillow.com/homes/' + encodeURIComponent(String(address || '').replace(/,/g, '').trim().replace(/\s+/g, '-')) + '_rb/'; }
/** Hands-off portal (Nov 21, Julián: "Shawna searches, pulls the photos, the client gets a polished portal… I just open the
 *  link"): the search's top homes go on the client's private page (home cards: photo, price, facts, why it fits, a "see the
 *  listing" link to Zillow). Only Julián gets the link; nothing goes to the client until he says "send George his page". */
function portalFromSearch(who, homes, c) {
  const ppl = (fubFetch('people?limit=6&fields=id,name,firstName,lastName,assignedUserId&q=' + encodeURIComponent(who), null, 'get').people || [])
    .filter(p => new RegExp('\\b' + String(who).split(/\s+/)[0].replace(/[^A-Za-z]/g, '') + '\\b', 'i').test(p.name || ''));
  if (ppl.length !== 1) return '🔗 ' + (ppl.length ? 'Several people named ' + who + ' (' + ppl.slice(0, 3).map(p => p.name).join(', ') + '). Say "find homes for <full name>…" and I\'ll build the portal.' : 'No ' + who + ' in Follow Up Boss, so no portal yet.');
  const p = ppl[0], pg = clientPageFor(p, 'buyer', ''), sh = ensureTab(getSS(), CLIENT_TAB), rows = clientRows(pg.token), num = v => Number(v) || 0;
  let added = 0;
  homes.forEach(x => {
    const addr = String(x.formattedAddress || x.addressLine1 || '').replace(/, NV \d{5}$/, ''), photo = rcPhotos(x)[0];
    if (!photo || rows.some(r => r.kind === 'home' && sameAddr(r.title, addr))) return;
    const facts = [num(x.bedrooms) + ' bd', num(x.bathrooms) + ' ba', num(x.squareFootage) ? num(x.squareFootage).toLocaleString('en-US') + ' sq ft' : '', x.yearBuilt ? 'built ' + x.yearBuilt : ''].filter(Boolean).join(' · ');
    sh.appendRow([pg.token, p.id, cell(p.name), 'home', new Date(), cell(addr + ' · ' + rcMoney(x.price)), zillowLink(x.formattedAddress || addr), photo, cell(facts + (x._sv ? ' · Street View photo; tap for the listing photos' : '')), '']);
    added++;
  });
  CacheService.getScriptCache().remove('CPD_' + pg.token);
  return '🔗 ' + p.name + '\'s portal (' + added + ' new home' + (added === 1 ? '' : 's') + ', only you have this link): ' + clientPageUrl(pg.token) +
    '\nSay "take off 2 from ' + String(p.name).split(' ')[0] + '\'s page" to remove a home, or "send ' + String(p.name).split(' ')[0] + ' his page" when it looks right.';
}
/** "take off 2 and 4 from George's page": removes home cards (numbered in page order) from a client's portal. */
function portalRemove(text) {
  const m = String(text).match(/(?:from|on|off)\s+([A-Za-z]+)(?:'s|’s|s)?\s+(?:page|portal)/i);
  if (!m) return 'whose page? Try "take off 2 from George\'s page".';
  const p = (fubFetch('people?limit=6&fields=id,name&q=' + encodeURIComponent(m[1]), null, 'get').people || []).filter(x => new RegExp('\\b' + m[1] + '\\b', 'i').test(x.name || ''));
  const tok = p.length === 1 ? PropertiesService.getScriptProperties().getProperty('CPAGE_' + p[0].id) : '';
  if (!tok) return p.length > 1 ? 'which ' + m[1] + '? ' + p.slice(0, 3).map(x => x.name).join(', ') : m[1] + ' doesn\'t have a page yet.';
  const homes = clientRows(tok).filter(r => r.kind === 'home'), nums = (String(text).replace(m[0], '').match(/\d+/g) || []).map(Number);
  const del = nums.map(n => homes[n - 1]).filter(Boolean).sort((a, b) => b.row - a.row);
  if (!del.length) return 'Those numbers aren\'t on ' + p[0].name + '\'s page (it has ' + homes.length + ' homes).';
  const sh = ensureTab(getSS(), CLIENT_TAB); del.forEach(r => sh.deleteRow(r.row));
  CacheService.getScriptCache().remove('CPD_' + tok);
  return '✅ Took off ' + del.map(r => String(r.title).split(' · ')[0]).join(', ') + '. ' + (homes.length - del.length) + ' left: ' + clientPageUrl(tok);
}
// SEARCH REPORT (Nov 21, Julián: "make the pull not just a list but branded, enriched… cross-reference Clark County"). A private
// page juliancrider.com/?search=<token>: each home = aerial (satellite) view of the lot, listing numbers from RentCast (price,
// beds/baths, sq ft, lot, year, days on market, price history, HOA, $/sq ft vs the other matches), Clark County public record
// (what the seller paid and when, assessed value, subdivision, land use, county sq ft/beds/baths, stories, garage, pool; never the
// owner) with mismatch flags, "why it fits" / "verify", and a Zillow link for the real photos. Tab "Search Reports".
const SEARCH_TAB = {name: 'Search Reports', color: '#7c3aed', headers: ['Token', 'When', 'Title', 'Client', 'Data']};
function rcHistory(x) {
  const h = x.history || {}, list = Array.isArray(h) ? h : Object.keys(h).map(k => Object.assign({date: k}, h[k]));
  return list.map(e => ({date: String(e.date || e.listedDate || '').slice(0, 10), event: e.event || e.listingType || '', price: Number(e.price) || 0}))
    .filter(e => e.date).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 5);
}
function searchReportCreate(head, c, homes, medPpsf) {
  const num = v => Number(v) || 0, out = [];
  homes.forEach(x => {
    const addr = String(x.formattedAddress || x.addressLine1 || ''), sq = num(x.squareFootage), pp = sq ? Math.round(num(x.price) / sq) : 0;
    let f = {}; try { f = propertyFactsFor(addr) || {}; } catch (e) {} delete f.owner;
    const rec = f.record || {}, why = [], verify = [], flags = [];
    if (c.maxPrice && num(x.price) <= c.maxPrice) why.push('in budget'); else if (c.maxPrice) why.push('a small stretch over budget');
    if (pp && medPpsf) { const d = Math.round((pp - medPpsf) / medPpsf * 100); why.push(d <= 0 ? Math.abs(d) + '% below the group\'s average $/sq ft' : d + '% above the group\'s average $/sq ft'); }
    if (x.daysOnMarket != null && num(x.daysOnMarket) >= 60) why.push(num(x.daysOnMarket) + ' days on market: room to negotiate');
    const csq = num(String(f.sqft || '').replace(/,/g, ''));
    if (sq && csq && Math.abs(sq - csq) / csq > 0.05) flags.push('Listing says ' + sq.toLocaleString('en-US') + ' sq ft, county says ' + csq.toLocaleString('en-US') + ' (addition or typo? matters for appraisal)');
    if (f.beds && num(x.bedrooms) && Number(f.beds) !== num(x.bedrooms)) flags.push('Listing says ' + num(x.bedrooms) + ' bd, county says ' + f.beds);
    if (rec.landUse && /mobile|manufactured/i.test(rec.landUse)) flags.push('County land use: ' + rec.landUse);
    if (c.singleStory) { if (/one|single/i.test(f.style || '')) why.push('single story (county)'); else if (f.style) flags.push('County lists it as ' + f.style); else verify.push('single story'); }
    if (c.garage) { if (f.garage) why.push(f.garage + ' garage (county)'); else verify.push('garage'); }
    if (c.yard) verify.push('yard / courtyard');
    const hoaRaw = x.hoa && typeof x.hoa === 'object' ? x.hoa.fee : x.hoa, hoa = hoaRaw == null || hoaRaw === '' ? null : num(hoaRaw);
    if (c.noHoa && hoa == null) verify.push('HOA');
    const sale = num(String(rec.lastSale || '').replace(/[$,]/g, ''));
    out.push({addr: addr, price: num(x.price), beds: num(x.bedrooms), baths: num(x.bathrooms), sqft: sq, ppsf: pp, lot: num(x.lotSize), year: x.yearBuilt || f.year || '',
      type: x.propertyType || '', dom: x.daysOnMarket != null ? num(x.daysOnMarket) : null, listed: String(x.listedDate || '').slice(0, 10), hoa: hoa,
      lat: x.latitude || '', lng: x.longitude || '', mls: x.mlsNumber || '', office: (x.listingOffice && x.listingOffice.name) || '',
      history: rcHistory(x), zillow: zillowLink(addr), why: why, verify: verify, flags: flags,
      county: {sqft: f.sqft || '', beds: f.beds || '', baths: f.baths || '', year: f.year || '', lot: f.lot || '', style: f.style || '', garage: f.garage || '', pool: f.pool || '',
        subdivision: rec.subdivision || f.subdivision || '', lastSale: rec.lastSale || '', lastSaleDate: rec.lastSaleDate || '', taxable: rec.taxable || '', taxYear: rec.taxYear || '',
        landUse: rec.landUse || '', apn: rec.apn || '', gain: sale && num(x.price) ? Math.round((num(x.price) - sale) / sale * 100) : null}});
  });
  const token = Utilities.getUuid().replace(/-/g, '').slice(0, 18);
  ensureTab(getSS(), SEARCH_TAB).appendRow([token, new Date(), cell(head), cell(c.who || ''), JSON.stringify({title: head, who: c.who || '', made: new Date().toISOString(), homes: out}).slice(0, 49000)]);
  return 'https://juliancrider.com/?search=' + token;
}
function searchReportData(token) {
  if (!/^[a-f0-9]{12,}$/.test(String(token || ''))) return {status: 'error'};
  const sh = ensureTab(getSS(), SEARCH_TAB), last = sh.getLastRow();
  const row = (last > 1 ? sh.getRange(2, 1, last - 1, 5).getValues() : []).filter(r => String(r[0]) === String(token))[0];
  if (!row) return {status: 'error'};
  try { return Object.assign({status: 'ok'}, JSON.parse(row[4])); } catch (e) { return {status: 'error'}; }
}
var LAST_SEARCH_URL = '';
function homeSearchText(text, widen) {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('RENTCAST_API_KEY')) return rcNoKey();
  let c = {};
  if (widen && widen.c) c = widen.c; else try { c = JSON.parse(groqChat(props.getProperty('GROQ_API_KEY'), props.getProperty('GROQ_ROUTER_MODEL') || 'openai/gpt-oss-20b', [
    {role: 'system', content: 'Pull a home search out of a Realtor\'s text. JSON only: {"who": "client name if given", "city": "one city, default Las Vegas", "zip": "", "minPrice": number or null, "maxPrice": number or null, "beds": number or null (minimum), "baths": number or null (minimum), "type": "Single Family|Condo|Townhouse|Manufactured|Multi-Family or empty", "noHoa": true|false, "singleStory": true|false, "garage": true|false, "yard": true|false, "notes": "other wishes, short"}. "180 to 250" or "180k-250k" = 180000 to 250000. Never guess what he did not say.'},
    {role: 'user', content: text}], {maxTokens: 400})); } catch (e) { return 'I couldn\'t read that search. Try: "find homes for George, Las Vegas, $180K to $250K, 2 bed, no HOA".'; }
  // Widen (his "yes" after nothing fit): +10% on the price and Henderson + North Las Vegas too.
  if (widen && !widen.exact) { if (c.maxPrice) c.maxPrice = Math.round(c.maxPrice * 1.1); if (c.minPrice) c.minPrice = Math.round(c.minPrice * 0.9); }
  const cities = widen && !widen.exact ? [c.city || 'Las Vegas', 'Henderson', 'North Las Vegas'].filter((v, i, a) => a.indexOf(v) === i) : [c.city || 'Las Vegas'];
  // RentCast returns at most 500 per request and Las Vegas has thousands for sale (Nov 21: the first search only saw a random 500
  // and "nothing fit"), so price/beds/baths are filtered by RentCast itself (range syntax min:max). Unknown → retry plain.
  const params = {city: cities[0], state: 'NV', zipCode: c.zip || '', status: 'Active', propertyType: c.type || '', limit: 500,
    price: c.minPrice || c.maxPrice ? (c.minPrice || 0) + ':' + (c.maxPrice ? Math.round(c.maxPrice * 1.03) : '*') : '',
    bedrooms: c.beds ? c.beds + ':*' : '', bathrooms: c.baths ? c.baths + ':*' : ''};
  let all = [], r = null;
  for (let i = 0; i < cities.length; i++) {
    const pr = Object.assign({}, params, {city: cities[i]});
    r = rentcastGet('listings/sale', pr);
    if (r.code === 400 && (pr.price || pr.bedrooms || pr.bathrooms)) { pr.price = pr.bedrooms = pr.bathrooms = ''; r = rentcastGet('listings/sale', pr); }
    if (r.code === 401 || r.code === 403) return '🔑 RentCast didn\'t accept the key (' + r.code + '). Check RENTCAST_API_KEY in the Settings tab.';
    if (Array.isArray(r.data)) all = all.concat(r.data);
  }
  if (!all.length && !Array.isArray(r && r.data)) return 'RentCast didn\'t answer (' + ((r && r.code) || '') + ' ' + ((r && r.error) || '') + '). Try again in a bit.';
  const num = v => Number(v) || 0;
  const hoaFee = x => { const h = x.hoa; const f = h && typeof h === 'object' ? h.fee : h; return f == null || f === '' ? null : num(f); };
  const maxP = c.maxPrice ? c.maxPrice * 1.03 : 0;
  let fit = all.filter(x => !/inactive|pending|sold|closed/i.test(String(x.status || 'Active')) &&
    (!c.minPrice || num(x.price) >= c.minPrice) && (!maxP || num(x.price) <= maxP) &&
    (!c.beds || num(x.bedrooms) >= c.beds) && (!c.baths || num(x.bathrooms) >= c.baths) &&
    (c.type ? true : !/manufactured|mobile|land|lot/i.test(String(x.propertyType || ''))) &&
    !(c.noHoa && hoaFee(x) > 0));
  // No listing photos in the data → Google Street View (a real, licensed photo of the home's front), checked per home (Nov 21).
  if (!all.some(x => rcPhotos(x).length) && props.getProperty('GOOGLE_MAPS_KEY')) {
    fit.slice().sort((x, y) => (c.maxPrice && num(x.price) > c.maxPrice) - (c.maxPrice && num(y.price) > c.maxPrice) || num(x.price) - num(y.price))
      .slice(0, 12).forEach(x => { const u = svPhoto(x.formattedAddress || x.addressLine1); if (u) x._sv = u; });
  }
  const withPhotos = fit.filter(x => rcPhotos(x).length);
  const anyPhotos = fit.some(x => rcPhotos(x).length);
  const head = (c.who ? c.who + '\'s search' : 'Search') + ': ' + cities.join(' + ') + ', ' +
    [c.minPrice || c.maxPrice ? rcMoney(c.minPrice) + ' to ' + rcMoney(c.maxPrice) : '', c.beds ? c.beds + '+ bd' : '', c.baths ? c.baths + '+ ba' : '', c.noHoa ? 'no HOA' : ''].filter(Boolean).join(', ');
  try { CacheService.getScriptCache().put('LAST_SEARCH', JSON.stringify({head: head, list: fit.slice(0, 10).map(x => String(x.formattedAddress || '').replace(/, NV \d{5}$/, '') + ' · ' + rcMoney(x.price) + ' · ' + num(x.bedrooms) + '/' + num(x.bathrooms) +
    '\n📷 ' + 'https://www.zillow.com/homes/' + encodeURIComponent(String(x.formattedAddress || '').replace(/,/g, '').trim().replace(/\s+/g, '-')) + '_rb/')}), 6 * 3600); } catch (e) {}
  // No photos in the data (RentCast has none): the homes go in a private Search Report with an aerial (satellite) view of each
  // lot instead, plus Clark County records; real listing photos are one tap away on Zillow (Nov 21, Julián's OK).
  const aerial = !anyPhotos;
  if (!aerial) fit = withPhotos;
  if (!fit.length) {
    if (widen) return '🏠 ' + head + '\n\nStill nothing fits, even 10% wider with Henderson and North Las Vegas. In that price range, most homes have an HOA. Want to try it with HOA allowed?';
    try { CacheService.getScriptCache().put('SEARCH_WIDEN', JSON.stringify({text: text, c: c}), 1800); } catch (e) {}
    return '🏠 ' + head + '\n\nNothing fits right now. Want me to widen it (10% on price, plus Henderson and North Las Vegas)?';
  }
  // rank by fit
  const ppsf = fit.filter(x => num(x.squareFootage)).map(x => num(x.price) / num(x.squareFootage)).sort((a, b) => a - b);
  const medPpsf = ppsf.length ? ppsf[Math.floor(ppsf.length / 2)] : 0, dom = x => x.daysOnMarket != null ? num(x.daysOnMarket) : null;
  const score = x => { let s = 0; const d = dom(x), pp = num(x.squareFootage) ? num(x.price) / num(x.squareFootage) : 0;
    if (!c.maxPrice || num(x.price) <= c.maxPrice) s += 3;                     // inside budget, not a stretch
    if (!c.noHoa || hoaFee(x) === 0) s += 3;                                   // HOA confirmed none
    if (d != null && d <= 14) s += 2;                                          // fresh
    if (pp && medPpsf && pp <= medPpsf) s += 2;                                // fair or better price per sq ft
    if (num(x.yearBuilt) >= 2000) s += 1; if (num(x.lotSize) >= 4000) s += 1;  // tie-breakers
    return s; };
  fit.sort((x, y) => score(y) - score(x) || num(x.price) - num(y.price));
  const lines = fit.slice(0, 5).map((x, i) => {
    const pp = num(x.squareFootage) ? Math.round(num(x.price) / num(x.squareFootage)) : 0, d = dom(x), why = [], check = [];
    if (c.maxPrice && num(x.price) > c.maxPrice) why.push('a small stretch over budget'); else if (c.maxPrice) why.push('in budget');
    if (c.noHoa) { if (hoaFee(x) === 0) why.push('no HOA listed'); else check.push('HOA'); }
    if (d != null && d <= 14) why.push('new this week or two'); if (d != null && d >= 90) why.push(d + ' days on market (room to negotiate)');
    if (pp && medPpsf && pp <= medPpsf) why.push('good price per sq ft');
    if (c.singleStory) check.push('single story'); if (c.garage) check.push('garage'); if (c.yard) check.push('yard/courtyard');
    return (i + 1) + '. ' + String(x.formattedAddress || x.addressLine1 || '').replace(/, NV \d{5}$/, '') + '\n' +
      [rcMoney(x.price), num(x.bedrooms) + ' bd / ' + num(x.bathrooms) + ' ba', num(x.squareFootage) ? num(x.squareFootage).toLocaleString('en-US') + ' sq ft' : '', pp ? '$' + pp + '/sq ft' : '', x.yearBuilt ? 'built ' + x.yearBuilt : ''].filter(Boolean).join(' · ') +
      (why.length ? '\nWhy: ' + why.join(', ') : '') + (check.length ? '\nVerify: ' + check.join(', ') : '');
  });
  let portal = '', report = '', url = '', sent = '';
  try { url = LAST_SEARCH_URL = searchReportCreate(head, c, fit.slice(0, Math.min(10, Number(props.getProperty('SEARCH_TOP') || 5))), medPpsf); report = '📊 Full Search Report (private, aerial views + Clark County records): ' + url; } catch (e) { report = '(Search Report failed: ' + e.message + ')'; }
  if (c.who && !aerial) { try { portal = portalFromSearch(c.who, fit.slice(0, 5), c); } catch (e) { portal = '(couldn\'t build the portal: ' + e.message + ')'; } }
  if (c.who && url) { try { sent = sendSearchToClient(c.who, url, c); } catch (e) { sent = '(couldn\'t send it to ' + c.who + ': ' + e.message + ')'; } }
  return '🏠 ' + head + '\nTop ' + lines.length + ' of ' + fit.length + ':\n\n' + lines.join('\n\n') + '\n\n' + report + (portal ? '\n\n' + portal : '') + (sent ? '\n\n' + sent : '') +
    '\n\n⚠️ From RentCast (can lag the MLS a day or so).';
}
// Dec 9 (Julián: "when creating a link Shawna can send the information to the person she's searching for… Shawna helps me book
// clients, helps them find homes and buy homes"): a search for a named client sends them the Search Report link by itself, 15 min
// later (time for "hold George"), as a text from his business line (Text OK, a thread that already had the STOP line, or an allowed
// first text with STOP + card) or else an email from julianc@bcolv.com. Clients in a deal stage get it as an approval (his rule:
// deal-stage messages are always cleared by him). SEARCH_SEND=off turns it off.
function sendSearchToClient(who, url, c) {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('SEARCH_SEND') === 'off') return '';
  const first = String(who).split(/\s+/)[0].replace(/[^A-Za-z]/g, '');
  const ppl = (fubFetch('people?limit=6&fields=id,name,firstName,lastName,tags,stage,phones,emails,assignedUserId&q=' + encodeURIComponent(who), null, 'get').people || [])
    .filter(p => new RegExp('\\b' + first + '\\b', 'i').test(p.name || ''));
  if (ppl.length !== 1) return '';
  const p = ppl[0], name = realFirst(p) || first, tags = p.tags || [];
  if (tags.some(t => /^(Unsubscribed|Not Interested|Has Agent|Deceased|No Shawna)$/i.test(t)) || isTestPerson(p)) return '📭 Not sending it to ' + p.name + ' (their tags say not to).';
  const what = [c.beds ? c.beds + ' bed' : '', c.maxPrice ? 'up to $' + Math.round(c.maxPrice / 1000) + 'K' : '', c.noHoa ? 'no HOA' : ''].filter(Boolean).join(', ');
  const body = 'Hey ' + name + ', I pulled a few homes that fit what you\'re looking for' + (what ? ' (' + what + ')' : '') + '. Each one has an aerial view of the lot and the county records: ' + url + '\n\nWhich one catches your eye first?';
  let can = textable(p), stopBefore = false;
  if (can !== 'ok') { try { stopBefore = (fubFetch('notes?personId=' + p.id + '&limit=20&fields=subject,body', null, 'get').notes || [])
      .some(n => /^Text sent/i.test(n.subject || '') && /reply STOP/i.test(n.body || '')); } catch (e) {} }
  if (stopBefore && !tags.some(t => NO_TEXT_TAGS.test(t))) can = 'ok';  // already had the STOP line: no second one
  const phone = goodPhones(p)[0];
  const email = tags.some(t => /^(Do Not Email|Bad Email)$/i.test(t)) ? '' : (p.emails || []).map(e => e.value).filter(v => validEmail(v))[0] || '';
  const inDeal = DEAL_STAGES_TEXT.test(String(p.stage || ''));
  const txt = body + (can === 'first' ? FIRST_TEXT_OPTOUT + ' || [contact card]' : '');
  if (inDeal) {
    const n = phone && can ? addPending({personId: p.id, who: p.name, phone: phone, message: txt, at: Date.now(), long: true, firstText: can === 'first'})
      : email ? addPending({kind: 'email', personId: p.id, who: p.name, email: email, subject: 'Homes I picked for you', message: body, at: Date.now()}) : 0;
    return n ? '🏡 ' + p.name + ' is in a deal, so here\'s what I\'d send:\n' + (phone && can ? viaText(phone) : viaEmail(email)) + '\n\n"' + txt.replace(/\s*\|\|\s*\[contact card\]/, '') + '"\n\nWant me to send it? ' + yesHint(n) : '';
  }
  const day = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyyMMdd'), at = new Date(Date.now() + 15 * 60 * 1000);
  const q = ensureTab(getSS(), TEXT_QUEUE_TAB);
  let step;
  if (phone && can) { step = 'opp-search-' + day + (can === 'first' ? '-first' : ''); q.appendRow([at, p.id, cell(p.name), step, 'pending', 0, '', cell(txt)]); }
  else if (email) { step = 'autoemail-search-' + day; q.appendRow([at, p.id, cell(p.name), step, 'pending', 0, '', cell('Subject: Homes I picked for you\n\n' + body)]); }
  else return '📭 No way to send it to ' + p.name + ' (no text consent and no good email). Send them the link yourself if you like.';
  ensureTextQueueTrigger(); autoNote(step, 'home search', p.id, p.name);
  try { fubFetch('notes', {personId: p.id, subject: 'Home search sent (Shawna)', body: 'Search Report ' + url + ' queued for ' + Utilities.formatDate(at, 'America/Los_Angeles', 'h:mm a') + ' by ' + (/^opp/.test(step) ? 'text' : 'email') + '.'}); } catch (e) {}
  return '📲 Sending ' + name + ' the report ' + (/^opp/.test(step) ? 'by text' : 'by email from julianc@bcolv.com') + ' at ' + Utilities.formatDate(at, 'America/Los_Angeles', 'h:mm a') +
    ' (texts wait for 9am). Say "hold ' + name + '" if you want to look first.';
}
function compsText(text) { return compsReport(text).text; }
function compsReport(text) {
  const props = PropertiesService.getScriptProperties(), hasKey = !!props.getProperty('RENTCAST_API_KEY');
  // Two kinds (Julián, Dec 7): SELLER comps = list price (middle of the range) + likely appraisal; BUYER comps = fair value (likely
  // appraisal) + an offer range. No kind named → BOTH PDFs (his ask: "pull the Seller and buyer comps that we created").
  const kind = /\b(buyer|buying|offer)\b/i.test(text) ? 'buyer' : /\b(seller|selling|listing|list price)\b/i.test(text) ? 'seller' : 'both';
  text = String(text).replace(/\b(for\s+(a|the)\s+)?(seller|buyer|listing|offer)'?s?\b/ig, ' ').replace(/\b(both|and)\b/ig, ' ');
  const m = String(text).match(/(\d{2,6}\s+[^,\n?]+?(?:,\s*[A-Za-z .]+)?(?:,?\s*(?:NV|Nevada))?(?:\s+\d{5})?)\s*(?:[?.!]|$|\bworth\b|\bcomps?\b)/i);
  let addr = m ? m[1].trim() : '';
  // Dec 8: "89166 using the provided photos" became an address. A zip code or a number followed by plain words isn't a street.
  if (/^\d{5}\b/.test(addr) || /^\d+\s+(using|with|for|in|and|the|these|photos?)\b/i.test(addr)) addr = '';
  if (!addr) return {text: 'What\'s the address? Try: "comps 123 Main St, Henderson".'};
  if (!/\b(NV|Nevada)\b/i.test(addr)) addr += /,/.test(addr) ? ', NV' : ', Las Vegas, NV';
  // OUR COMP GUIDELINES (Dec 8): county recorded sales in the same subdivision first (countyComps). RentCast = homes for sale now
  // + its estimate, and the comps fallback only when the county doesn't have enough sales.
  const t0 = Date.now();
  let cc = null; try { cc = countyComps(addr); } catch (e) { console.log('County comps: ' + e.message); }
  // RentCast is extra (homes for sale + its estimate) once the county has the sales: skipped when the county read took long.
  const r = hasKey && (!cc || Date.now() - t0 < 120000) ? rentcastGet('avm/value', {address: addr, compCount: 15}) : {};
  if (!cc) {
    if (!hasKey) return {text: rcNoKey()};
    if (r.code === 401 || r.code === 403) return {text: '🔑 RentCast didn\'t accept the key (' + r.code + '). Check RENTCAST_API_KEY in the Settings tab.'};
    if (!r.data || !r.data.price) return {text: 'RentCast couldn\'t value ' + addr + (r.error ? ' (' + r.error + ')' : '') + '. Check the address?'};
  }
  const d = r.data && r.data.price ? r.data : {subjectProperty: {}}, all = d.comparables || [];
  d.subjectProperty = d.subjectProperty || {};
  if (cc) { const sp = d.subjectProperty; sp.squareFootage = cc.subject.sqft; if (cc.subject.acres) sp.lotSize = Math.round(Number(cc.subject.acres) * 43560);
    if (cc.subject.stories) sp.stories = cc.subject.stories === 1 ? 'One' : cc.subject.stories === 1.5 ? '1.5' : cc.subject.stories === 2 ? 'Two' : String(cc.subject.stories); }
  // SOLD comps only (Julián, Dec 7): recorded sales; RentCast's off-market listings only if no recorded sales come back.
  let src = 'county', comps = cc ? cc.comps : [];
  if (!cc) { src = 'records'; try { comps = rcSoldComps(d, 10); } catch (e) { console.log('Sold comps: ' + e.message); } }
  if (!cc && comps.length < 3) { src = 'offmarket'; comps = all.filter(x => x.price && /inactive/i.test(x.status || '')).slice(0, 8); }
  const sf = Number(d.subjectProperty.squareFootage || 0);
  const active = all.filter(x => x.price && !/inactive/i.test(x.status || '') && (!sf || !x.squareFootage || Math.abs(x.squareFootage - sf) / sf <= 0.3)).slice(0, 6);
  const two = compsTwoNumbers(d, cc ? comps.filter(x => x.used) : comps);
  if (two && cc) two.how = cc.how;
  if (two) two.kind = kind;
  const day = v => v ? Utilities.formatDate(new Date(v), 'America/Los_Angeles', 'MMM d, yyyy') : '';
  const sellerLines = two ? '🏷 List price (middle of the comp range): ' + rcMoney(two.list) + '\nRange ' + rcMoney(two.low) + ' to ' + rcMoney(two.high) +
      ' ($' + two.lowP + ' / $' + two.midP + ' / $' + two.highP + ' per sq ft × ' + two.sqft.toLocaleString('en-US') + ')\n🏦 Likely appraisal (comp like an appraiser): ' + rcMoney(two.appraisal) : '';
  const buyerLines = two ? '💰 Fair value (likely appraisal): ' + rcMoney(two.appraisal) + '\n🎯 Offer range: ' + rcMoney(two.low) + ' to ' + rcMoney(two.appraisal) +
      '\nAbove ' + rcMoney(two.appraisal) + ', if it appraises lower the buyer brings the difference in cash or renegotiates.' : '';
  const msg = (kind === 'buyer' ? '🏠 BUYER comps: ' : kind === 'seller' ? '📊 SELLER comps: ' : '📊 Comps (seller + buyer): ') + addr + '\n\n' +
    (kind === 'buyer' ? buyerLines : kind === 'seller' ? sellerLines : sellerLines + (two ? '\n\n' + buyerLines : '')) +
    (two ? '' : 'Not enough sold homes with square footage to build a price range.') + (d.price ? '\n\nRentCast estimate ' + rcMoney(d.price) +
    (d.priceRangeLow ? ' (range ' + rcMoney(d.priceRangeLow) + ' to ' + rcMoney(d.priceRangeHigh) + ')' : '') : '') +
    (comps.length ? '\n\n' + (src === 'county' ? 'SOLD comps, Clark County recorded sales (✅ = used for pricing: ' + cc.how + '):' : src === 'records' ? 'SOLD comps (county records):' :
      '⚠️ No recorded sales came back, so these are homes that went OFF the market (may not have sold):') + '\n\n' +
      comps.map(x => (src === 'county' ? (x.used ? '✅ ' : '▫️ ') : '• ') + String(x.formattedAddress || '').replace(/, NV( \d{5})?$/, '') + '\n' + [rcMoney(x.price), x.soldMonth ? 'sold ' + x.soldMonth : x.soldDate ? 'sold ' + day(x.soldDate) : x.removedDate ? 'off market ' + day(x.removedDate) : '',
      (x.bedrooms || '?') + '/' + (x.bathrooms || '?'), x.squareFootage ? Number(x.squareFootage).toLocaleString('en-US') + ' sq ft' : '', x.squareFootage && x.price ? '$' + Math.round(x.price / x.squareFootage) + '/sq ft' : '',
      x.distance != null ? (x.distance < 0.1 ? 'under 0.1 mi' : (Math.round(x.distance * 10) / 10) + ' mi') : '', x.note || ''].filter(Boolean).join(' · ')).join('\n\n') : '') +
    '\n\n⚠️ Not an appraisal. Check against the MLS before you talk numbers, and talk numbers on a call, not by text.';
  let photos = [];
  try { photos = compsStart(addr, kind, d, comps, two, active, src); } catch (e) { console.log('Comps photos: ' + e.message); }
  const pdfs = compsPdfs(addr, d, comps, two, photos, kind, active, src);
  return {text: msg + (pdfs.length ? '\n\n📄 ' + (pdfs.length > 1 ? 'Seller and buyer PDFs' : 'PDF') + ' below' + (photos.length ? ' with ' + photos.length + ' photo' + (photos.length === 1 ? '' : 's') : '') +
    ' (also saved in Drive > Comps Reports). Text me photos of the home and I\'ll add them.' : ''), pdf: pdfs[0] || null, pdfs: pdfs};
}
/** The full report PDF(s) for this comp: seller, buyer or both. Falls back to the one-page table if the full report fails. */
function compsPdfs(addr, d, comps, two, photos, kind, active, src) {
  return (kind === 'both' ? ['seller', 'buyer'] : [kind]).map(k => {
    const t2 = two ? Object.assign({}, two, {kind: k}) : null;
    try { return cmaPdf(addr, d, comps, t2, photos, k, active || [], src); }
    catch (e) { console.log('Full comps PDF: ' + e.message); try { return compsPdf(addr, d, comps, t2, photos); } catch (e2) { console.log('Comps PDF: ' + e2.message); return null; } }
  }).filter(Boolean);
}
function cmaPdf(addr, d, comps, two, photos, kind, active, src) {
  const c = cmaFromRentCast(addr, d, comps, active, two, photos, kind, src);
  const name = (kind === 'buyer' ? 'Buyer comps ' : 'Seller comps ') + addr.replace(/[\/:*?"<>|]/g, '').slice(0, 60) + ' ' + Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd') + '.pdf';
  const pdf = Utilities.newBlob(cmaHtml(c), 'text/html', 'comps.html').getAs('application/pdf').setName(name);
  try { const it = DriveApp.getFoldersByName('Comps Reports'), f = it.hasNext() ? it.next() : DriveApp.createFolder('Comps Reports'); f.createFile(pdf.copyBlob()).setName(name); } catch (e) {}
  return pdf;
}
// ---------- Full comps report (Dec 7, Julián: "I want her to pull the Seller and buyer comps that we created in a pdf") ----------
// Shawna's comps PDF = the same report Claude makes (reports/cma-template.html on main): cover, the home, photos, price estimate,
// list price + plan (seller), comps, competition. The template's render() runs here on RentCast data; COMPAT_CSS swaps its grid/
// flex layout for inline blocks so Apps Script's HTML→PDF prints it. compsPdfSimple is the old one-page table (fallback).
const CMA_TEMPLATE_URL = 'https://raw.githubusercontent.com/jspice205/JuilanCrider.com/main/reports/cma-template.html';
const CMA_COMPAT_CSS = 'body{background:#fff;font-family:Helvetica,Arial,sans-serif}' +
  '.pg{width:auto;height:auto;min-height:0;margin:0;padding:24px 30px 18px;overflow:visible;position:relative;page-break-after:always}' +
  '.pg:last-child{page-break-after:auto}' +
  '.foot{position:static;margin-top:26px;border-top:1px solid #eee;padding-top:8px;display:block;font-size:9px}.foot span{display:inline}.foot span+span{float:right}' +
  '.foot img{height:22px;width:22px}.disc{position:static;margin-top:20px}' +
  '.cover{padding:0;color:#fff;background:#111}.cover .hero{position:static;height:auto;opacity:1;background:none !important;max-height:4.2in;overflow:hidden}' +
  '.cover .hero img{width:100%;display:block}.cover .inner{position:static;padding:30px 40px 10px}' +
  '.cover .meta{display:block;margin-top:20px}.cover .meta div{display:inline-block;margin-right:40px;vertical-align:top}' +
  '.cover .toc{position:static;display:block;padding:20px 40px}.cover .toc div{display:inline-block;width:23%;margin:0 1% 10px 0;vertical-align:top}' +
  '.cover .agent{position:static;display:block;padding:18px 40px}.cover .agent img,.cover .agent .c{display:inline-block;vertical-align:middle}.cover .agent img{margin-right:14px;height:58px}' +
  'h1.addr{font-size:44px}' +
  '.facts,.stat,.tiers,.rng,.vals,.cards,.two,.avg,.pg div[style*="grid"]{display:block !important}' +
  '.facts>div,.stat>div{display:inline-block;width:23%;margin:0 1.5% 14px 0;vertical-align:top}' +
  '.tiers>div,.rng>div,.vals>div,.cards>div{display:inline-block;width:31%;margin:0 2% 12px 0;vertical-align:top}' +
  '.two>div{display:inline-block;width:47%;margin-right:3%;vertical-align:top}.two[style]>div{width:100%;margin:0}' +
  '.avg>div{display:inline-block;width:45%;margin-right:4%;vertical-align:top}.lst div span+span{float:right}' +
  '.chips span{display:inline-block;margin:0 4px 4px 0}' +
  'img{height:auto !important;max-width:100%}.photos1{width:80%;display:block;margin:12px auto 0}.photosg{width:48% !important;margin:8px 1% 0 0;vertical-align:top}';
function cmaTemplate() {
  const c = CacheService.getScriptCache(), hit = c.get('CMA_TPL');
  if (hit) return hit;
  const r = UrlFetchApp.fetch(CMA_TEMPLATE_URL + '?t=' + Date.now(), {muteHttpExceptions: true});
  if (r.getResponseCode() !== 200) throw new Error('template ' + r.getResponseCode());
  const t = r.getContentText(); try { c.put('CMA_TPL', t, 3600); } catch (e) {}
  return t;
}
/** Runs the template's render(cma) here and returns print-ready HTML. */
function cmaHtml(cma) {
  const t = cmaTemplate(), css = (t.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '', js = (t.match(/<script>([\s\S]*?)<\/script>/) || [])[1];
  if (!js) throw new Error('template has no script');
  const out = {innerHTML: ''};
  new Function('window', 'document', js)({CMA: cma}, {getElementById: () => out});
  let body = out.innerHTML;
  // Cover photo as an <img> (the converter skips CSS background images); the photo page as plain sized images.
  body = body.replace(/<div class="hero" style="background-image:url\('([^']*)'\)"><\/div>/, (m, u) => u ? '<div class="hero"><img src="' + u + '"></div>' : '');
  body = body.replace(/<img src="([^"]+)" alt="" style="width:100%;height:3\.9in[^"]*">/g, '<img class="photos1" src="$1">')
    .replace(/<img src="([^"]+)" alt="" style="width:100%;height:2\.15in[^"]*">/g, '<img class="photosg" src="$1">');
  return '<html><head><meta charset="utf-8"><style>' + css.replace(/@import[^;]+;/g, '') + CMA_COMPAT_CSS + '</style></head><body>' + body + '</body></html>';
}
function cmaDataUri(blob) { return 'data:' + (blob.getContentType() || 'image/jpeg') + ';base64,' + Utilities.base64Encode(blob.getBytes()); }
/** Dec 8 (Julián: "when there's no photo, pull one of the photos from my website, or a street view of the address"): comps
 *  without his texted photos get, in order: his own listing-page photos for that address, then a Google Street View photo of
 *  the home (GOOGLE_MAPS_KEY), and last a Las Vegas area photo from juliancrider.com for the cover only (it isn't the home, so it
 *  never goes on "The home in photos"). Returns {cover, photos} as data URIs. */
function cmaFallbackPhotos(addr, f, s) {
  const out = {cover: '', photos: []}, get = u => { try { const r = UrlFetchApp.fetch(u, {muteHttpExceptions: true}); return r.getResponseCode() === 200 && /^image\//.test(r.getBlob().getContentType() || '') ? cmaDataUri(r.getBlob()) : ''; } catch (e) { return ''; } };
  try {
    const k = homeKey(addr), h = homeRows().filter(x => k.length > 3 && homeKey(x.address) === k).pop();
    if (h && h.photos && h.photos.length) out.photos = h.photos.slice(0, 5).map(p => get('https://drive.google.com/thumbnail?id=' + (p.e || p.o) + '&sz=w1200')).filter(Boolean);
  } catch (e) { console.log('Comps listing photos: ' + e.message); }
  if (!out.photos.length) { const sv = svPhoto(addr); if (sv) { const u = get(sv.replace('size=800x500', 'size=640x420')); if (u) out.photos = [u]; } }
  if (out.photos.length) { out.cover = out.photos[0]; return out; }
  const t = [addr, f.subdivision, s.city, s.zipCode].join(' ').toLowerCase();
  const pic = /henderson|8901[1-5]|8904[24]|8905[02]|8907[4]|anthem|seven hills|green valley|inspirada|lake las vegas/.test(t) ? 'henderson-southeast.jpg' :
    /summerlin|8913[4-58]|89144|89145|89128|89129|89131|89143|89149|89166|skye canyon|centennial/.test(t) ? 'northwest-summerlin.jpg' :
    /8911[378]|8914[18]|89178|89179|89139|southwest|mountains edge|rhodes ranch|spanish trail/.test(t) ? 'southwest.jpg' : 'escrow-strip-night.jpg';
  out.cover = get('https://juliancrider.com/img/' + pic);
  return out;
}
/** CMA data (the template's shape) from RentCast's value + comps, county facts, and his photos. kind 'seller' | 'buyer'. */
function cmaFromRentCast(addr, d, comps, active, two, photos, kind, src) {
  const s = d.subjectProperty || {}, num = v => Number(v) || 0, day = v => v ? Utilities.formatDate(new Date(v), 'America/Los_Angeles', 'MMM d, yyyy') : '';
  let f = {}; try { f = propertyFactsFor(addr) || {}; } catch (e) {}
  const sqft = num(two && two.sqft) || num(f.sqft) || num(s.squareFootage);
  const street = String(s.addressLine1 || addr.split(',')[0]).trim(), cityZip = s.city ? s.city + ', ' + (s.state || 'NV') + (s.zipCode ? ' ' + s.zipCode : '') : addr.split(',').slice(1).join(',').trim();
  const row = x => ({addr: String(x.addressLine1 || x.formattedAddress || '').replace(/,.*$/, ''), hl: !!x.used, note: x.note || [x.propertyType, x.lotSize ? num(x.lotSize).toLocaleString('en-US') + ' sq ft lot' : ''].filter(Boolean).join(' · '),
    bd: x.bedrooms || '—', ba: x.bathrooms || '—', sqft: num(x.squareFootage), yr: x.yearBuilt || '—', dist: x.distance != null ? (Math.round(x.distance * 100) / 100) + ' mi' : '',
    date: x.soldMonth ? 'Sold ' + x.soldMonth : x.soldDate ? 'Sold ' + day(x.soldDate) : /inactive/i.test(x.status || '') ? (x.removedDate ? 'Off ' + day(x.removedDate) : 'Off market') : (x.listedDate ? 'Listed ' + day(x.listedDate) : 'Active'),
    dom: x.daysOnMarket != null ? x.daysOnMarket : '', price: num(x.price)});
  const off = comps.filter(x => x.price), act = (active || []).filter(x => x.price), rec = src !== 'offmarket', county = src === 'county';
  const usedC = county ? comps.filter(x => x.used) : comps;
  const pp = usedC.filter(x => x.price && x.squareFootage).map(x => x.price / x.squareFootage), prices = usedC.filter(x => x.price).map(x => x.price).sort((a, b) => a - b);
  const doms = usedC.filter(x => x.daysOnMarket != null).map(x => Number(x.daysOnMarket)).sort((a, b) => a - b);
  const stats = [[county ? 'Sales used for pricing' : 'Comparable homes', String(usedC.length)]];
  if (prices.length) stats.push(['Median price', rcMoney(prices[Math.floor(prices.length / 2)])]);
  if (pp.length) stats.push(['Average $/sq ft', '$' + Math.round(pp.reduce((a, b) => a + b, 0) / pp.length)]);
  if (doms.length) stats.push(['Median days on market', String(doms[Math.floor(doms.length / 2)])]);
  let avatar = ''; try { avatar = cmaDataUri(UrlFetchApp.fetch('https://juliancrider.com/img/julian-avatar.jpg').getBlob()); } catch (e) {}
  let ph = (photos || []).slice(0, 5).map(cmaDataUri), cover = ph[0] || '';
  if (!ph.length) { const fb = cmaFallbackPhotos(addr, f, s); ph = fb.photos; cover = fb.cover; }
  const buyer = kind === 'buyer';
  const facts = [f.beds || s.bedrooms ? (f.beds || s.bedrooms) + ' bedrooms' : '', sqft ? sqft.toLocaleString('en-US') + ' sq ft' : '', f.year || s.yearBuilt ? 'built ' + (f.year || s.yearBuilt) : '',
    f.pool ? 'pool' : '', f.subdivision ? 'in ' + f.subdivision : ''].filter(Boolean);
  return {
    kind: kind, cover: cover, photos: ph.length ? ph : null, date: Utilities.formatDate(new Date(), 'America/Los_Angeles', 'MMMM d, yyyy'),
    agent: {name: 'Julián J. Crider', title: 'REALTOR® · NV S.0177760', team: 'Boeckle & Co.', phone: '702-498-2571', email: 'julianc@bcolv.com', site: 'juliancrider.com', photo: avatar},
    subject: {street: street, cityZip: cityZip, area: f.subdivision || s.city || 'Las Vegas Valley', beds: f.beds || s.bedrooms || '—', baths: f.baths || s.bathrooms || '—', sqft: sqft,
      lot: num(s.lotSize) || Math.round((parseFloat(f.lot) || 0) * (/ac/.test(f.lot || '') ? 43560 : 1)), built: f.year || s.yearBuilt || '—', stories: f.stories || s.stories || '—', garage: f.garage || '—', type: f.style || s.propertyType || 'Single family'},
    homeNotes: facts.length ? 'The home: ' + facts.join(', ') + '. Facts from Clark County records and public listing data.' : 'Facts from public listing data.',
    highPpsf: pp.length ? Math.max.apply(null, pp) : 0, lowPpsf: pp.length ? Math.min.apply(null, pp) : 0, methodNote: county && two && two.how ? 'Sold comps from ' + two.how + '.' : '',
    range: two ? {low: two.low / sqft, mid: two.list / sqft, high: two.high / sqft, sqft: sqft} : null,  // the PDF's dollar figures = the ones in her text
    rangeNote: two ? 'Range from the comparable homes: $' + two.lowP + ', $' + two.midP + ' and $' + two.highP + ' per sq ft on ' + sqft.toLocaleString('en-US') + ' sq ft.' : '',
    stats: stats, strategy: buyer ? undefined : {listLow: two ? two.list : 0},
    soldKicker: rec ? 'Sold comparables' : 'Comparable homes', soldTitle: rec ? 'What buyers actually paid' : 'Recently off the market',
    sold: off.map(row), soldNote: county ? 'Sale prices, dates and home facts are from Clark County Assessor recorded sales. Highlighted rows are the ' + usedC.length +
      ' used for pricing (' + ((two && two.how) || 'closest matches') + '); the others are recent sales nearby, shown for context. Days on market are not in public records.' : rec ? 'Recorded sale prices from Clark County public records, closest and most similar homes first. The price range is built from these sales only; homes still for sale are on the next page.' :
      'No recorded sales came back for this area, so these are homes that recently left the market at their last list price. Final sale prices can differ, and I confirm them in the MLS before we settle on a number.',
    active: act.map(row), activeNote: act.length ? 'Homes a buyer can choose instead today. They are not used in the price range.' : 'No comparable homes were listed for sale nearby in this data.',
    disclaimer: 'This analysis is an opinion of value prepared by a licensed real estate agent from public-record and listing data as of ' + day(new Date()) +
      '. It is not an appraisal. Information is deemed reliable but not guaranteed. Julián J. Crider, REALTOR®, NV S.0177760 · Boeckle & Co., B.1001882, 4775 W Teco Ave #220, Las Vegas NV 89118 · 725-465-7646.'
  };
}
// ---------- County comps (Dec 8, Julián: "one is complete off, make sure Shawna follows our comp guidelines"). RentCast's 1-mile
// radius pulled cheaper homes from other neighborhoods ($988K list for 2207 Overlook Canyon; his CMA from county sales said ~$2M).
// Our guidelines (his Dec 2 CMA): Clark County Assessor RECORDED sales, SAME SUBDIVISION first, same story count, similar size
// (±25%), sold in the last 12 months; then "comp like an appraiser" on those. Only if the subdivision has fewer than 3 does it widen:
// same story count within half a mile, then the subdivision any style, then 24 months. Other recent sales in the subdivision are
// listed for context but not used for pricing (highlighted rows = used).
const COUNTY_PARCELS = 'https://maps.clarkcountynv.gov/arcgis/rest/services/Assessor/Layers/MapServer/1/query';
function countyPage(apn) {
  return 'https://maps.clarkcountynv.gov/assessor/AssessorParcelDetail/ParcelDetail.aspx?hdnParcel=' + apn + '&hdnInstance=pcl';
}
/** One Assessor page → the facts comps need (never the owner). */
function countyRow(apn, html) {
  const t = String(html || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
  const g = re => { const m = t.match(re); return m ? m[1].trim() : ''; }, n = re => Number(g(re).replace(/,/g, '')) || 0;
  const sqft = n(/1st Floor Sq\. Ft\. ([\d,]+)/) + n(/2nd Floor Sq\. Ft\. ([\d,]+)/) + n(/3rd Floor Sq\. Ft\. ([\d,]+)/) + n(/Casita Sq\. Ft\. ([\d,]+)/) + n(/FINISHED BASEMENT SQ\. FT\. ([\d,]+)/i);
  const ba = t.match(/Bathrooms (\d+) FULL(?: ?\/ ?(\d+) HALF)?/i);
  return {apn: apn, addr: g(/Location Address (.*?) City\/Unincorporated/), sub: g(/Assessor Description (.*?) (?:PLAT BOOK|PLAT|PLT|PB |BOOK)/), use: g(/Land Use ([\d.]+) -/),
    price: n(/Sale Type ([\d,]+) \d{1,2}\/\d{4}/), when: g(/Sale Type [\d,]+ (\d{1,2}\/\d{4})/), stype: g(/Sale Type [\d,]+ \d{1,2}\/\d{4} ([A-Z]+)/), sqft: sqft,
    beds: n(/Bedrooms (\d+)/), baths: ba ? Number(ba[1]) + (ba[2] ? 0.5 * Number(ba[2]) : 0) : 0, half: ba && ba[2] ? Number(ba[2]) : 0, yr: g(/Original Const\. Year (\d{4})/),
    acres: g(/Estimated Size ([\d.]+) Acres/), pool: /\bPool YES/i.test(t), spa: /\bSpa YES/i.test(t), style: g(/Style (.*?) Spa\b/)};
}
function countyBase(sub) {  // "CANYONS AT MACDONALD RANCH PARCEL C/D 2ND AMD" = "CANYONS AT MACDONALD RANCH PARCEL C/D"
  return String(sub || '').toUpperCase().replace(/^THE\s+/, '').replace(/\s+(\d+(ST|ND|RD|TH)?\s+)?(AMD|AMENDED|AMENDMENT|AM|2N)\b.*$/, '')
    .replace(/\s+(PHASE|UNIT)\s+\w+$/, '').replace(/[^A-Z0-9\/ ]/g, ' ').replace(/\s+/g, ' ').trim();
}
function countyStories(style) { const s = String(style || '').toLowerCase(); return /one|single/.test(s) ? 1 : /1\.5/.test(s) ? 1.5 : /two/.test(s) ? 2 : /three|multi/.test(s) ? 3 : 0; }
/** Parcel rows for many APNs: cached 6 h each, the rest fetched 50 at a time. */
function countyRows(apns, deadline) {
  const c = CacheService.getScriptCache(), out = {}, keys = apns.map(a => 'CR_' + a), hit = {};
  for (let i = 0; i < keys.length; i += 100) Object.assign(hit, c.getAll(keys.slice(i, i + 100)));
  const need = apns.filter(a => { if (hit['CR_' + a]) { out[a] = JSON.parse(hit['CR_' + a]); return false; } return true; });
  for (let i = 0; i < need.length; i += 50) {
    if (deadline && Date.now() > deadline) { console.log('County comps: time budget hit, read ' + i + ' of ' + need.length + ' new parcels'); break; }
    const part = need.slice(i, i + 50), res = UrlFetchApp.fetchAll(part.map(a => ({url: countyPage(a), muteHttpExceptions: true}))), put = {};
    res.forEach((r, k) => { if (r.getResponseCode() !== 200) return; const row = countyRow(part[k], r.getContentText()); out[part[k]] = row; put['CR_' + part[k]] = JSON.stringify(row); });
    try { c.putAll(put, 6 * 3600); } catch (e) {}
  }
  return out;
}
function countyCentroid(geom) {
  const pts = [].concat.apply([], (geom && geom.rings) || []); if (!pts.length) return null;
  return [pts.reduce((t, p) => t + p[0], 0) / pts.length, pts.reduce((t, p) => t + p[1], 0) / pts.length];
}
/** Sold comps from county records for an address, or null (then RentCast is the fallback).
 *  Returns {subject: {apn, sqft, stories, pool, sub, beds, baths, yr, acres}, comps: [... used first ...], used: n, how: '…'}. */
function countyComps(addr) {
  // Dec 8: the first live run read ~450 county pages inside the 5-min tick and hit Apps Script's 6-minute limit ("timed out").
  // Now: whole result cached 6 h, nearest 150 parcels first, more only if fewer than 3 good sales, and a 150-second budget.
  const ck = 'CC_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, String(addr).toLowerCase())).slice(0, 22), cache = CacheService.getScriptCache();
  try { const hit = cache.get(ck); if (hit) return JSON.parse(hit); } catch (e) {}
  const t0 = Date.now(), deadline = t0 + 150000;
  const w = parcelForAddress(addr); if (!w || w.error || !w.apn) return null;
  const q = params => JSON.parse(UrlFetchApp.fetch(COUNTY_PARCELS + '?' + Object.keys(params).map(k => k + '=' + encodeURIComponent(params[k])).join('&'), {muteHttpExceptions: true}).getContentText());
  const me = q({where: "APN='" + w.apn + "'", outFields: 'APN', returnGeometry: 'true', outSR: 3421, f: 'json'}), at = countyCentroid(((me.features || [])[0] || {}).geometry);
  if (!at) return null;
  const near = q({geometry: at[0] + ',' + at[1], geometryType: 'esriGeometryPoint', inSR: 3421, outSR: 3421, distance: 2640, units: 'esriSRUnit_Foot',
    spatialRel: 'esriSpatialRelIntersects', outFields: 'APN', returnGeometry: 'true', maxAllowableOffset: 25, resultRecordCount: 2000, f: 'json'});
  const dist = {}; (near.features || []).forEach(f => { const a = String(f.attributes.APN || ''), p = countyCentroid(f.geometry);
    if (/^\d{11}$/.test(a) && p) dist[a] = Math.sqrt(Math.pow(p[0] - at[0], 2) + Math.pow(p[1] - at[1], 2)) / 5280; });
  const all = Object.keys(dist).sort((a, b) => dist[a] - dist[b]).slice(0, 450);
  let apns = all.slice(0, 150); if (apns.indexOf(w.apn) < 0) apns.unshift(w.apn);
  let rows = countyRows(apns, deadline); const s = rows[w.apn]; if (!s || !s.sqft) return null;
  const pick = () => {
  const base = countyBase(s.sub), st = countyStories(s.style), now = new Date(), nowM = now.getFullYear() * 12 + now.getMonth() + 1;
  const months = r => { const m = String(r.when).split('/'); return m.length === 2 ? nowM - (Number(m[1]) * 12 + Number(m[0])) : 999; };
  const sales = apns.map(a => rows[a]).filter(r => r && r.apn !== w.apn && r.stype === 'R' && r.price > 100000 && r.sqft > 0 && (!s.use || r.use === s.use) && months(r) <= 24);
  sales.forEach(r => { r.dist = dist[r.apn] || 0; r.same = countyBase(r.sub) === base; r.st = countyStories(r.style); r.m = months(r); r.sz = Math.abs(r.sqft - s.sqft) / s.sqft; });
  const fits = (r, mo) => r.m <= mo && r.sz <= 0.25;
  const steps = [['the same subdivision, same story count, last 12 months', r => r.same && r.st === st && fits(r, 12)],
    ['the same subdivision or within half a mile, same story count, last 12 months', r => (r.same || r.dist <= 0.5) && r.st === st && fits(r, 12)],
    ['the same subdivision, any story count, last 12 months', r => r.same && fits(r, 12)],
    ['the same subdivision or within half a mile, same story count, last 24 months', r => (r.same || r.dist <= 0.5) && r.st === st && fits(r, 24)],
    ['within half a mile, last 24 months', r => r.dist <= 0.5 && fits(r, 24)]];
  let used = [], how = '', stepNo = 0;
  for (const [label, ok] of steps) { used = sales.filter(ok); how = label; stepNo++; if (used.length >= 3) break; }
  return {sales: sales, used: used, how: how, stepNo: stepNo, base: base, st: st};
  };
  let got = pick();
  if ((got.used.length < 3 || got.stepNo > 2) && all.length > 150 && Date.now() < deadline) {
    apns = all.slice(); if (apns.indexOf(w.apn) < 0) apns.unshift(w.apn);
    rows = countyRows(apns, deadline); got = pick();
  }
  const sales = got.sales, base = got.base, st = got.st, how = got.how; let used = got.used;
  console.log('County comps: ' + Object.keys(rows).length + ' parcels read in ' + Math.round((Date.now() - t0) / 1000) + ' s, ' + used.length + ' used');
  if (used.length < 2) return null;
  const score = r => r.m / 12 + r.sz * 3 + (r.pool !== s.pool ? 0.3 : 0) + r.dist + (r.same ? 0 : 0.5);
  used = used.sort((a, b) => score(a) - score(b)).slice(0, 6);
  const ids = used.map(r => r.apn), extra = sales.filter(r => ids.indexOf(r.apn) < 0 && r.same && r.sqft <= s.sqft * 1.6).sort((a, b) => a.m - b.m).slice(0, Math.max(0, 8 - used.length));
  const streetOf = a => String(a).replace(/^\d+\s+/, ''), myStreet = streetOf(s.addr);
  const cap = x => String(x || '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  const toComp = (r, u) => {
    const m = String(r.when).split('/'), d = new Date(Number(m[1]), Number(m[0]) - 1, 15);
    const why = [streetOf(r.addr) === myStreet ? 'Same street' : r.same ? cap(base.replace(/^.*\bPARCEL\b/, 'Parcel')) || 'Same subdivision' : cap(r.sub) || 'Nearby',
      r.st === 1 ? 'one story' : r.st === 1.5 ? '1.5 story' : r.st === 2 ? 'two story' : '', r.pool ? 'pool' : 'no pool', r.acres ? r.acres + ' ac' : '',
      u ? '' : r.sz > 0.25 ? (r.sqft > s.sqft ? 'larger' : 'smaller') : r.st !== st ? 'different story count' : r.m > 12 ? 'older sale' : 'not used for pricing'].filter(Boolean).join(' · ');
    return {formattedAddress: cap(r.addr) + ', NV', addressLine1: cap(r.addr), price: r.price, squareFootage: r.sqft, bedrooms: r.beds || '', bathrooms: r.baths ? (r.half > 1 ? (r.baths - 0.5 * r.half) + '+' + r.half + 'h' : r.baths) : '',
      yearBuilt: r.yr, lotSize: r.acres ? Math.round(Number(r.acres) * 43560) : '', propertyType: 'Single Family', status: 'Sold', soldDate: d.toISOString(),
      soldMonth: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m[0]) - 1] + ' ' + m[1], distance: r.dist, note: why, used: u, pool: r.pool};
  };
  const result = {subject: {apn: w.apn, sqft: s.sqft, stories: st, pool: s.pool, sub: cap(s.sub), beds: s.beds, baths: s.baths, yr: s.yr, acres: s.acres},
    comps: used.map(r => toComp(r, true)).concat(extra.map(r => toComp(r, false))), used: used.length, how: how};
  try { cache.put(ck, JSON.stringify(result), 6 * 3600); } catch (e) {}
  return result;
}
/** SOLD comps only (Dec 7, Julián: "make sure they're always sold properties"): recorded sales from RentCast property records
 *  (county deeds: lastSalePrice / lastSaleDate) near the home, last 6 months (12 if fewer than 4), same type, sq ft within 25%,
 *  closest and most similar first. Falls back to RentCast's off-market listings only when no recorded sales come back (src 'offmarket'). */
function rcSoldComps(d, max) {
  const s = d.subjectProperty || {}, lat = Number(d.latitude || s.latitude), lng = Number(d.longitude || s.longitude), sf = Number(s.squareFootage || 0);
  if (!lat || !lng) return [];
  const km = (a, b, c, e) => { const R = 3958.8, t = x => x * Math.PI / 180, dl = t(c - a), dg = t(e - b);
    return 2 * R * Math.asin(Math.sqrt(Math.pow(Math.sin(dl / 2), 2) + Math.cos(t(a)) * Math.cos(t(c)) * Math.pow(Math.sin(dg / 2), 2))); };
  const me = String(s.addressLine1 || '').toLowerCase();
  for (const [days, radius] of [[180, 1], [365, 1.5], [365, 3]]) {
    const r = rentcastGet('properties', {latitude: lat, longitude: lng, radius: radius, saleDateRange: days, propertyType: s.propertyType || '', limit: 100});
    const list = (Array.isArray(r.data) ? r.data : []).filter(x => x.lastSalePrice > 10000 && x.lastSaleDate && Date.now() - new Date(x.lastSaleDate) < (days + 1) * 864e5 &&
      String(x.addressLine1 || '').toLowerCase() !== me && (!sf || !x.squareFootage || Math.abs(x.squareFootage - sf) / sf <= 0.25))
      .map(x => ({formattedAddress: x.formattedAddress, addressLine1: x.addressLine1, price: x.lastSalePrice, squareFootage: x.squareFootage, bedrooms: x.bedrooms, bathrooms: x.bathrooms,
        yearBuilt: x.yearBuilt, lotSize: x.lotSize, propertyType: x.propertyType, status: 'Sold', soldDate: x.lastSaleDate, distance: x.latitude ? km(lat, lng, x.latitude, x.longitude) : null}))
      .sort((a, b) => (a.distance || 9) + (sf && a.squareFootage ? Math.abs(a.squareFootage - sf) / sf * 4 : 1) - ((b.distance || 9) + (sf && b.squareFootage ? Math.abs(b.squareFootage - sf) / sf * 4 : 1)));
    if (list.length >= 4 || radius === 3) return list.slice(0, max || 10);
  }
  return [];
}

// ---------- Photos in a comps report (Dec 7, Julián: "build it so Shawna can add photos to the comp; I text Shawna for a comp and
// she sends back a PDF"). Photos he texts go to his latest comps report (COMPS_LAST, 2 h; or when his text says "comp"), are
// saved privately in Drive "Comps Reports/Photos <address>" and the PDF comes back with them. Photos sent BEFORE "comps <address>"
// wait 30 min (COMPS_PHOTO_Q) and are picked up by the report. Re-running comps for the same address keeps its photos for 7 days.
// "remove the photos from the comp" clears them. Report data is cached 6 h (COMPS_DATA) so adding photos costs no RentCast request.
function compsPhotoTarget(text) {
  if (/\b(comps?|cma)\b/i.test(text)) return true;
  if (/\blisting\b/i.test(text)) return false;
  const pr = PropertiesService.getScriptProperties(), c = jsonOr(pr.getProperty('COMPS_LAST'), null), l = jsonOr(pr.getProperty('LISTING_ACTIVE'), null);
  return !!(c && Date.now() - c.at < 2 * 36e5 && (!l || c.at > l.at));
}
function queueCompsPhotos(atts) {
  const pr = PropertiesService.getScriptProperties(), q = jsonOr(pr.getProperty('COMPS_PHOTO_Q'), []).filter(x => Date.now() - x.at < 30 * 6e4);
  atts.forEach(a => { if (!q.some(x => x.guid === a.guid)) q.push({guid: a.guid, name: a.transferName || 'photo.jpg', at: Date.now(), tries: 0}); });
  pr.setProperty('COMPS_PHOTO_Q', JSON.stringify(q.slice(-20)));
  return atts.length;
}
function compsFolder(addr) {
  const it = DriveApp.getFoldersByName('Comps Reports'), root = it.hasNext() ? it.next() : DriveApp.createFolder('Comps Reports');
  const name = 'Photos ' + String(addr).replace(/[\/:*?"<>|]/g, '').slice(0, 60), sub = root.getFoldersByName(name);
  return sub.hasNext() ? sub.next() : root.createFolder(name);
}
/** One photo from the texting Mac, resized to ~1200 px JPEG (BlueBubbles converts iPhone HEIC); the original if that fails. */
function compsDownload(x) {
  const pr = PropertiesService.getScriptProperties(), base = pr.getProperty('BB_URL').replace(/\/+$/, '') + '/api/v1/attachment/' + encodeURIComponent(x.guid) + '/download?password=' + encodeURIComponent(pr.getProperty('BB_PASSWORD'));
  let res = UrlFetchApp.fetch(base + '&width=1200&quality=better', {muteHttpExceptions: true});
  if (res.getResponseCode() >= 300 || res.getBlob().getBytes().length < 2000) res = UrlFetchApp.fetch(base, {muteHttpExceptions: true});
  if (res.getResponseCode() >= 300 || res.getBlob().getBytes().length < 2000) throw new Error('download ' + res.getResponseCode());
  return res.getBlob().setName(x.name.replace(/\.(heic|heif)$/i, '.jpg'));
}
/** Saves the queued photos for this comp in Drive; returns how many were added. */
function compsTakePhotos(st) {
  const pr = PropertiesService.getScriptProperties();
  let q = jsonOr(pr.getProperty('COMPS_PHOTO_Q'), []).filter(x => Date.now() - x.at < 30 * 6e4 && x.tries < 4), added = 0;
  if (!q.length) return 0;
  const folder = compsFolder(st.addr);
  while (q.length && st.photos.length < 9) {
    const x = q[0];
    try { st.photos.push(folder.createFile(compsDownload(x)).getId()); added++; q.shift(); }
    catch (e) { x.tries++; console.log('Comps photo: ' + e.message); if (x.tries >= 4) q.shift(); else break; }
  }
  if (st.photos.length >= 9) q = [];
  pr.setProperty('COMPS_PHOTO_Q', JSON.stringify(q));
  return added;
}
function compsBlobs(st) { return (st.photos || []).map(id => { try { return DriveApp.getFileById(id).getBlob(); } catch (e) { return null; } }).filter(Boolean); }
/** Called by compsReport: new state for this address (keeps this address's photos for 7 days) + photos already waiting. */
function compsStart(addr, kind, d, comps, two, active, src) {
  const pr = PropertiesService.getScriptProperties(), old = jsonOr(pr.getProperty('COMPS_LAST'), null);
  const same = old && homeKey(old.addr) === homeKey(addr) && Date.now() - old.at < 7 * 864e5;
  const st = {addr: addr, kind: kind, at: Date.now(), photos: same ? old.photos || [] : []};
  compsTakePhotos(st);
  pr.setProperty('COMPS_LAST', JSON.stringify(st));
  try { CacheService.getScriptCache().put('COMPS_DATA', JSON.stringify({d: {price: d.price, priceRangeLow: d.priceRangeLow, priceRangeHigh: d.priceRangeHigh, subjectProperty: d.subjectProperty, latitude: d.latitude, longitude: d.longitude}, comps: comps, two: two, active: active || [], src: src || ''}), 6 * 3600); } catch (e) {}
  return compsBlobs(st);
}
/** Tick: photos he texted after a comps report → added, and the updated PDF goes back to him. */
function processCompsPhotos(force) {
  const pr = PropertiesService.getScriptProperties(), q = jsonOr(pr.getProperty('COMPS_PHOTO_Q'), []).filter(x => Date.now() - x.at < 30 * 6e4);
  if (!q.length) return;
  const st = jsonOr(pr.getProperty('COMPS_LAST'), null);
  if (!st || Date.now() - st.at > (force ? 24 : 2) * 36e5) return;  // no recent report: they wait for "comps <address>"
  if (!force && Date.now() - Math.max.apply(null, q.map(x => x.at)) < 20 * 1000) return;  // let the whole batch arrive first
  const c = CacheService.getScriptCache(); if (c.get('CP_BUSY')) return; c.put('CP_BUSY', '1', 300);
  try {
    const n = compsTakePhotos(st); if (!n) return force ? 'I couldn\'t download those photos from the texting Mac. Send them again (as photos, not files) and I\'ll retry.' : undefined;
    st.at = Date.now(); pr.setProperty('COMPS_LAST', JSON.stringify(st));
    let data = jsonOr(c.get('COMPS_DATA'), null);
    const kw = st.kind === 'buyer' ? 'buyer ' : st.kind === 'seller' ? 'seller ' : '';
    const pdfs = data ? compsPdfs(st.addr, data.d, data.comps, data.two, compsBlobs(st), st.kind || 'seller', data.active, data.src) : (compsReport(kw + 'comps ' + st.addr).pdfs || []);
    if (!pdfs.length) return;
    bossTextSafe('📸 Added ' + n + ' photo' + (n === 1 ? '' : 's') + ' to the ' + (st.kind === 'both' ? 'seller and buyer' : st.kind === 'buyer' ? 'buyer' : 'seller') + ' comps for ' + st.addr + ' (' + st.photos.length + ' in all). Updated PDF' + (pdfs.length > 1 ? 's' : '') + ' below.');
    pdfs.forEach(p => { Utilities.sleep(1500); bbPostAttachment(bossNumber(), '', p); });
    if (force) return '';
  } finally { c.remove('CP_BUSY'); }
}
function rememberRecentImgs(atts) {
  const pr = PropertiesService.getScriptProperties(), list = jsonOr(pr.getProperty('RECENT_IMGS'), []).filter(x => Date.now() - x.at < 30 * 6e4);
  atts.forEach(a => { if (!list.some(x => x.guid === a.guid)) list.push({guid: a.guid, name: a.transferName || 'photo.jpg', at: Date.now(), tries: 0}); });
  pr.setProperty('RECENT_IMGS', JSON.stringify(list.slice(-12)));
}
/** "use these photos in the comps": his photos from the last 30 min go on his latest comp (24 h) and the PDFs come back now. */
function compsAddRecentPhotos() {
  const pr = PropertiesService.getScriptProperties(), st = jsonOr(pr.getProperty('COMPS_LAST'), null);
  if (!st || Date.now() - st.at > 24 * 36e5) return 'Which home are the photos for? Text "comps <address>" and I\'ll put them in.';
  const have = st.photos || [], recent = jsonOr(pr.getProperty('RECENT_IMGS'), []).filter(x => Date.now() - x.at < 30 * 6e4);
  const q = jsonOr(pr.getProperty('COMPS_PHOTO_Q'), []).filter(x => Date.now() - x.at < 30 * 6e4);
  recent.forEach(x => { if (!q.some(y => y.guid === x.guid)) q.push(Object.assign({}, x, {at: Date.now()})); });
  if (!q.length) return have.length ? 'The comps for ' + st.addr + ' already have ' + have.length + ' photo' + (have.length === 1 ? '' : 's') + '. Send more and I\'ll add them.' :
    'I don\'t see any photos from you in the last 30 minutes. Send them again and I\'ll add them to the comps for ' + st.addr + '.';
  pr.setProperty('COMPS_PHOTO_Q', JSON.stringify(q.slice(-20)));
  pr.deleteProperty('RECENT_IMGS');
  const res = processCompsPhotos(true);
  return res === '' ? '' : res || 'Adding the photos to the comps for ' + st.addr + '. The updated PDFs come in a minute.';
}
function compsPhotosClear() {
  const pr = PropertiesService.getScriptProperties(), st = jsonOr(pr.getProperty('COMPS_LAST'), null);
  pr.deleteProperty('COMPS_PHOTO_Q');
  if (!st || !(st.photos || []).length) return 'There are no photos on your latest comp.';
  const n = st.photos.length; st.photos = []; pr.setProperty('COMPS_LAST', JSON.stringify(st));
  return '🗑 Took the ' + n + ' photo' + (n === 1 ? '' : 's') + ' off the comps for ' + st.addr + '. Text "comps ' + st.addr.replace(/, (Las Vegas, )?NV.*$/i, '') + '" for a fresh PDF.';
}
/** Julián's comps model (Dec 7, from Joey's report): low / middle / high $/sq ft from the comps × the home's sq ft; LIST PRICE =
 *  the middle. His "Comp like an Appraiser" Average (lowest $/sq ft + (highest − lowest) ÷ 4, over the same comps, so it always sits below the list price) = likely APPRAISAL. */
function compsTwoNumbers(d, comps) {
  const subj = d.subjectProperty || {}, sf = Number(subj.squareFootage || d.squareFootage || 0);
  const pp = list => list.filter(x => x.price && x.squareFootage).map(x => x.price / x.squareFootage);
  const all = pp(comps); if (!sf || all.length < 2) return null;
  const lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), mid = (lo + hi) / 2, alo = lo, ahi = hi, rnd = n => Math.round(n / 100) * 100;
  const act = comps.filter(x => x.price && /active/i.test(x.status || '') && !/inactive/i.test(x.status || ''));
  return {activeN: act.length, activeAvg: act.length ? rnd(act.reduce((t, x) => t + x.price, 0) / act.length) : 0, sqft: sf, low: rnd(lo * sf), list: rnd(mid * sf), high: rnd(hi * sf), lowP: Math.round(lo), midP: Math.round(mid), highP: Math.round(hi),
    appraisal: rnd((alo + (ahi - alo) / 4) * sf)};
}
/** One-page comps report as a PDF (his branding, plain table), saved in Drive "Comps Reports". */
function compsPdf(addr, d, comps, two, photos) {
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const day = s => s ? Utilities.formatDate(new Date(s), 'America/Los_Angeles', 'MMM d, yyyy') : '';
  const rows = comps.map(x => '<tr><td>' + esc(String(x.formattedAddress || '').replace(/, NV \d{5}$/, '')) + '</td><td class="r">' + rcMoney(x.price) + '</td><td class="c">' + esc(x.bedrooms || '') + '/' + esc(x.bathrooms || '') +
    '</td><td class="r">' + (x.squareFootage ? Number(x.squareFootage).toLocaleString('en-US') : '') + '</td><td class="r">' + (x.squareFootage && x.price ? '$' + Math.round(x.price / x.squareFootage) : '') +
    '</td><td class="r">' + (x.distance != null ? (Math.round(x.distance * 10) / 10) + ' mi' : '') + '</td><td>' + esc(x.status || '') + '</td><td>' + day(x.removedDate || x.listedDate) + '</td></tr>').join('');
  const html = '<html><head><meta charset="utf-8"><style>body{font-family:Helvetica,Arial,sans-serif;color:#111;margin:28px}h1{font-size:20px;margin:0 0 2px}' +
    '.sub{color:#666;font-size:11px;margin-bottom:18px}.box{border:1px solid #ddd;border-radius:8px;padding:14px 16px;margin-bottom:16px}.big{font-size:26px;font-weight:bold}' +
    'table{width:100%;border-collapse:collapse;font-size:10.5px}th{text-align:left;border-bottom:2px solid #111;padding:6px 4px;font-size:10px;text-transform:uppercase;color:#444}' +
    'td{border-bottom:1px solid #eee;padding:6px 4px}.r{text-align:right}.c{text-align:center}.foot{margin-top:18px;font-size:9.5px;color:#666;line-height:1.5}.red{color:#c0392b}</style></head><body>' +
    '<h1>' + (two && two.kind === 'buyer' ? 'Buyer' : 'Seller') + ' Comparable Sales Report</h1><div class="sub">' + esc(addr) + ' &middot; prepared ' + day(new Date()) + '</div>' +
    // Dec 7 (Julián): the comp document leaves out the appraised value and the average list price (those stay in his text only).
    // Buyer comps leave out the offer range too (Julián, Dec 7): just the homes. The offer numbers stay in her text to him.
    (two && two.kind === 'buyer' ? '' :
    two ? '<div class="box"><div style="font-size:11px;color:#666">Suggested list price (middle of the range)</div><div class="big red">' + rcMoney(two.list) + '</div>' +
      '<div style="font-size:12px">Range ' + rcMoney(two.low) + ' to ' + rcMoney(two.high) + ' ($' + two.lowP + ' / $' + two.midP + ' / $' + two.highP + ' per sq ft)</div></div>' :
    '<div class="box"><div style="font-size:11px;color:#666">Estimated value</div><div class="big">' + rcMoney(d.price) + '</div>' +
    (d.priceRangeLow ? '<div style="font-size:12px">Range ' + rcMoney(d.priceRangeLow) + ' to ' + rcMoney(d.priceRangeHigh) + '</div>' : '') + '</div>') +
    (photos && photos.length ? '<div style="margin-bottom:16px">' + photos.slice(0, 9).map((b, i) => '<img src="data:' + (b.getContentType() || 'image/jpeg') + ';base64,' +
      Utilities.base64Encode(b.getBytes()) + '" style="' + (i === 0 ? 'width:100%;height:300px' : 'width:32.4%;height:130px;margin:6px 0 0 ' + ((i - 1) % 3 ? '1%' : '0')) + ';object-fit:cover;border-radius:6px">').join('') + '</div>' : '') +
    (rows ? '<table><tr><th>Address</th><th class="r">Price</th><th class="c">Bd/Ba</th><th class="r">Sq ft</th><th class="r">$/sq ft</th><th class="r">Dist.</th><th>Status</th><th>Date</th></tr>' + rows + '</table>' : '') +
    '<div class="foot">Automated estimate from public records and listing data (RentCast). Not an appraisal; verify against the MLS. ' +
    '<br><b>Julián J. Crider</b>, Realtor&reg; &middot; Boeckle &amp; Co. &middot; NV S.0177760 &middot; 702-498-2571 &middot; julianc@bcolv.com &middot; juliancrider.com</div></body></html>';
  const name = (two && two.kind === 'buyer' ? 'Buyer comps ' : 'Seller comps ') + addr.replace(/[\/:*?"<>|]/g, '').slice(0, 60) + ' ' + Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd') + '.pdf';
  const pdf = Utilities.newBlob(html, 'text/html', 'comps.html').getAs('application/pdf').setName(name);
  try { const it = DriveApp.getFoldersByName('Comps Reports'), f = it.hasNext() ? it.next() : DriveApp.createFolder('Comps Reports'); f.createFile(pdf.copyBlob()).setName(name); } catch (e) {}
  return pdf;
}

/** Fridays 9am: how the week went, by text (and a copy by email to julianc@bcolv.com). */
function weeklyScorecard() {
  const props = PropertiesService.getScriptProperties(), boss = bbE164(props.getProperty('ALERT_TEXT_TO') || props.getProperty('TEST_TEXT_TO') || '');
  const st = JSON.parse(props.getProperty(weekKey()) || '{}'), lines = [];
  try {
    const me = Number(props.getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id;
    const fresh = (fubFetch('people?limit=100&sort=-created&fields=id,source,created,assignedUserId,tags', null, 'get').people || [])
      .filter(p => Date.now() - new Date(p.created) < 7 * 864e5 && (!p.assignedUserId || p.assignedUserId === me) && !(p.tags || []).some(t => /^Test\b/i.test(t)));
    const by = {}; fresh.forEach(p => by[p.source || 'other'] = (by[p.source || 'other'] || 0) + 1);
    lines.push('🆕 new leads: ' + fresh.length + (fresh.length ? ' (' + Object.keys(by).map(k => k + ' ' + by[k]).join(', ') + ')' : ''));
  } catch (e) {}
  try {
    const sh = getSS().getSheetByName(EMAIL_OPENS_TAB.name);
    if (sh && sh.getLastRow() > 1) {
      const rows = sh.getRange(2, 1, Math.min(sh.getLastRow() - 1, 1000), 4).getValues().filter(r => r[0] instanceof Date && Date.now() - r[0].getTime() < 7 * 864e5);
      lines.push('📧 people who opened or clicked your emails: ' + Object.keys(rows.reduce((o, r) => (o[r[2]] = 1, o), {})).length + ' (' + rows.filter(r => r[3] === 'click').length + ' clicked)');
    }
  } catch (e) {}
  try { const f = funnelWeekText(); if (f) lines.push(f); } catch (e) {}
  lines.push('📞 calls Shawna answered: ' + (st.calls || 0) + ' · 📅 appointments confirmed: ' + (st.booked || 0));
  lines.push('💬 texts Shawna handled: ' + (st.shawnaTexts || 0) + ' · needed you: ' + (st.neededYou || 0) + ' · client emails briefed: ' + (st.emailsIn || 0) + ' · your approvals: ' + (st.approved || 0));
  const msg = 'Your week 📊\n\n' + lines.join('\n') + '\n\nHave a great weekend. Reply "how\'s my week look" anytime for what\'s next.';
  if (boss) { try { bbSend(boss, msg); bossMemory('assistant', msg); } catch (e) {} }
  try { MailApp.sendEmail({to: NOTIFY_EMAIL, subject: 'Your week with Shawna', body: msg, name: 'Shawna'}); } catch (e) {}
}

// ---------- Funnel analytics (Nov 13): one row per night, so the next 1-2 months show what works ----------
const FUNNEL_HISTORY_TAB = {name: 'Funnel History', color: '#0F9D58', headers: ['Date', 'Contacts', 'Tier A (Hot)', 'Tier B (Warm)', 'Tier C (Nurture)',
  'Top 200: A', 'Top 200: B', 'Top 200: C', 'Moved up', 'Fell back', 'JC Hot', 'JC Warm', 'JC Legacy', 'JC Farm Best', 'JC Long-Term Nurture',
  'Text OK', 'Opened Email', 'Clicked Email', 'Bounced', 'Unsubscribed', 'Active clients', 'In escrow', 'Who moved up']};
function funnelSnapshot(rows, moves) {
  const has = (p, t) => (p.tags || []).indexOf(t) >= 0, n = f => rows.filter(r => f(r.p)).length;
  const top = r => has(r.p, 'Top 200');
  ensureTab(getSS(), FUNNEL_HISTORY_TAB).appendRow([new Date(), rows.length, n(p => has(p, 'Tier A')), n(p => has(p, 'Tier B')), n(p => has(p, 'Tier C')),
    rows.filter(r => top(r) && has(r.p, 'Tier A')).length, rows.filter(r => top(r) && has(r.p, 'Tier B')).length, rows.filter(r => top(r) && has(r.p, 'Tier C')).length,
    moves.up.length, moves.down.length, n(p => has(p, 'JC Hot')), n(p => has(p, 'JC Warm')), n(p => has(p, 'JC Legacy Re-Intro')), n(p => has(p, 'JC Farm Best')),
    n(p => has(p, 'JC Long-Term Nurture')), n(p => has(p, 'Text OK')), n(p => has(p, 'Opened Email')), n(p => has(p, 'Clicked Email')), n(p => has(p, 'Bounced')),
    n(p => has(p, 'Unsubscribed')), n(p => /active client/i.test(String(p.stage || ''))), n(p => /pending/i.test(String(p.stage || ''))), cell(moves.up.slice(0, 15).join(', '))]);
  const props = PropertiesService.getScriptProperties(), wk = JSON.parse(props.getProperty('FUNNEL_WEEK') || '{}');
  if (wk.key !== weekKey()) { wk.key = weekKey(); wk.up = []; wk.down = 0; }
  wk.up = (wk.up || []).concat(moves.up).slice(-25); wk.down = (wk.down || 0) + moves.down.length;
  props.setProperty('FUNNEL_WEEK', JSON.stringify(wk));
}
/** The funnel lines for the Friday scorecard: this week vs a week ago. */
function funnelWeekText() {
  const sh = getSS().getSheetByName(FUNNEL_HISTORY_TAB.name); if (!sh || sh.getLastRow() < 2) return '';
  const all = sh.getRange(2, 1, sh.getLastRow() - 1, 20).getValues(), last = all[all.length - 1];
  const ago = all.filter(r => r[0] instanceof Date && Date.now() - r[0].getTime() >= 6.5 * 864e5).slice(-1)[0];
  const d = (i) => ago ? ' (' + (last[i] - ago[i] >= 0 ? '+' : '') + (last[i] - ago[i]) + ')' : '';
  const wk = JSON.parse(PropertiesService.getScriptProperties().getProperty('FUNNEL_WEEK') || '{}');
  return '🎯 Funnel: Hot ' + last[2] + d(2) + ' · Warm ' + last[3] + d(3) + ' · Nurture ' + last[4] + d(4) +
    '\n⬆️ moved up this week: ' + ((wk.up || []).length ? wk.up.slice(-6).join(', ') : 'nobody yet') + ' · fell back: ' + (wk.down || 0) +
    '\n📈 opened ' + last[16] + d(16) + ' · clicked ' + last[17] + d(17) + ' · text OK ' + last[15] + d(15) + ' · bounced ' + last[18] + d(18);
}

/** Nightly (after scoring): possible duplicate contacts (same phone, email or full name) → "Duplicates" tab. */
const DUPLICATES_TAB = {name: 'Duplicates', color: '#9E9E9E', headers: ['Why', 'Contacts (Follow Up Boss IDs)', 'Suggestion']};
function findDuplicates(people) {
  const groups = {}, add = (k, p) => { if (!k) return; (groups[k] = groups[k] || []).push(p); };
  people.filter(p => !/trash/i.test(String(p.stage || ''))).forEach(p => {
    ((p.phones || []).map(x => String(x.value || '').replace(/\D/g, '').slice(-10)).filter(x => x.length === 10)).forEach(d => add('phone ' + d, p));
    ((p.emails || []).map(x => String(x.value || '').toLowerCase().trim()).filter(validEmail)).forEach(e => add('email ' + e, p));
    const nm = String(p.name || '').toLowerCase().replace(/\s+/g, ' ').trim(); if (nm.split(' ').length > 1) add('name ' + nm, p);
    if (nm.split(' ').length > 1) add('similar-name ' + nm.split(' ').map(nameKey).join(' '), p);  // Emilee Durant ~ Emilee Durrant
  });
  const seen = {}, rows = [];
  Object.keys(groups).forEach(k => {
    const g = groups[k].filter((p, i, arr) => arr.findIndex(x => x.id === p.id) === i);
    if (g.length < 2) return;
    const ids = g.map(p => p.id).sort((a, b) => a - b).join(','); if (seen[ids]) return; seen[ids] = 1;
    const test = g.filter(p => (p.tags || []).some(t => /^Test\b/i.test(t)));
    rows.push([(k.indexOf('similar') === 0 ? 'similar name' : 'same ' + k.split(' ')[0]), g.map(p => p.name + ' (' + p.id + ')').join(' · '),
      test.length ? 'Test contact(s): ' + test.map(p => p.name).join(', ') + ' can go to Trash' : 'Merge into the oldest (' + Math.min.apply(null, g.map(p => p.id)) + ')']);
  });
  const sh = ensureTab(getSS(), DUPLICATES_TAB);
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 3).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, 3).setValues(rows.slice(0, 500).map(r => r.map(cell)));
  PropertiesService.getScriptProperties().setProperty('DUP_COUNT', String(rows.length));
}

// ---------- Property records (Nov 13): Clark County public records by address ----------
// Address → parcel number: county "Existing Addresses" layer (Number, Direction, Name, Type, Parcel; checked by
// propertyDiscover). Parcel → owner, mailing address, recorded date, values, size, year built, sale: the Assessor
// parcel page (plain GET). Public records only.
const PROP_ADDR_LAYER = 'https://maps.clarkcountynv.gov/arcgis/rest/services/Address/Layers/FeatureServer/0/query';
const STREET_TYPES = {street: 'ST', st: 'ST', avenue: 'AVE', ave: 'AVE', drive: 'DR', dr: 'DR', lane: 'LN', ln: 'LN', road: 'RD', rd: 'RD',
  court: 'CT', ct: 'CT', circle: 'CIR', cir: 'CIR', way: 'WAY', place: 'PL', pl: 'PL', boulevard: 'BLVD', blvd: 'BLVD', parkway: 'PKWY',
  pkwy: 'PKWY', trail: 'TRL', trl: 'TRL', terrace: 'TER', ter: 'TER', loop: 'LOOP', highway: 'HWY', hwy: 'HWY', point: 'PT', pt: 'PT', run: 'RUN', path: 'PATH', cove: 'CV', cv: 'CV'};
/** "123 Desert Rose Ln, Henderson" → {apn, address, subdivision} or {error}. */
function parcelForAddress(text) {
  const t = String(text || '').replace(/[.,#].*$/, ' ').replace(/\b(north las vegas|las vegas|henderson|nv|nevada)\b/gi, ' ').replace(/\s\d{5}(-\d{4})?\s*$/, ' ').replace(/\s+/g, ' ').trim();
  const m = t.match(/^(\d+)\s+(?:([NSEW])\.?\s+)?(.+)$/i);
  if (!m) return {error: 'I need a street number and name, like "123 Desert Rose Ln".'};
  let words = m[3].trim().split(' '), type = '';
  const lastW = words[words.length - 1].toLowerCase();
  if (STREET_TYPES[lastW] && words.length > 1) { type = STREET_TYPES[lastW]; words.pop(); }
  const name = words.join(' ').toUpperCase().replace(/'/g, "''");
  const q = (where) => {
    const r = UrlFetchApp.fetch(PROP_ADDR_LAYER + '?where=' + encodeURIComponent(where) + '&outFields=Number,Direction,Name,Type,SubdName,Parcel&returnGeometry=false&resultRecordCount=10&f=json', {muteHttpExceptions: true});
    try { return JSON.parse(r.getContentText()).features || []; } catch (e) { return []; }
  };
  let f = q("Number='" + m[1] + "' AND Name='" + name + "'" + (type ? " AND Type='" + type + "'" : ''));
  if (!f.length) f = q("Number='" + m[1] + "' AND Name LIKE '" + name + "%'");
  if (m[2] && f.length > 1) f = f.filter(x => String(x.attributes.Direction || '').toUpperCase() === m[2].toUpperCase()).concat(f).slice(0, f.length);
  f = f.filter(x => x.attributes.Parcel);
  if (!f.length) { const g = parcelByGeocode(m[1], m[3], m[1] + ' ' + m[3]) || parcelByGeocode(m[1], m[3], text); if (g) return g; }  // Nov 14: Kinlock Ct wasn't in the address layer
  if (!f.length) return {error: 'I couldn\'t find "' + t + '" in Clark County\'s address records. Check the spelling, or send the parcel number.'};
  const a = f[0].attributes;
  return {apn: String(a.Parcel).replace(/\D/g, ''), address: [a.Number, a.Direction, a.Name, a.Type].filter(Boolean).join(' '), subdivision: a.SubdName || '', more: f.length - 1};
}
/** Second way to find a parcel (Nov 14): the county geocoder puts the address on its street; the parcels within ~150 ft
 *  are checked against the Assessor's own "Location Address" until the house number + street name match. */
function parcelByGeocode(num, street, full) {
  try {
    const g = JSON.parse(UrlFetchApp.fetch('https://maps.clarkcountynv.gov/arcgis/rest/services/Locators/Clark_County_Composite_All_Pro/GeocodeServer/findAddressCandidates?SingleLine=' +
      encodeURIComponent(String(full || (num + ' ' + street)).replace(/,?\s*(nv|nevada)\b/i, '')) + '&outFields=X,Y,Score&maxLocations=1&f=json', {muteHttpExceptions: true}).getContentText());
    const c = (g.candidates || [])[0]; if (!c || c.score < 75) return null;
    // Dec 14 (his "2585 grassy springs" / "2090 Cherry Creek" in Summerlin weren't in the address layer): the geocoder's own
    // candidates often start with the parcel number ("16411113002, 2585 GRASSY SPRING PL, SUMMERLIN"). Use it when the house number matches.
    const direct = (g.candidates || []).filter(x => x.score >= 85).map(x => String(x.address || '').match(/^(\d{11}),\s*(\d+)\s+(.+?)(?:,\s*([A-Z ]+))?$/)).filter(m => m && m[2] === String(num))[0];
    if (direct) return {apn: direct[1], address: direct[2] + ' ' + direct[3], subdivision: '', more: 0};
    const near = JSON.parse(UrlFetchApp.fetch('https://maps.clarkcountynv.gov/arcgis/rest/services/Assessor/Layers/MapServer/1/query?geometry=' + c.location.x + ',' + c.location.y +
      '&geometryType=esriGeometryPoint&inSR=3421&distance=160&units=esriSRUnit_Foot&spatialRel=esriSpatialRelIntersects&outFields=APN&returnGeometry=false&f=json', {muteHttpExceptions: true}).getContentText());
    const apns = (near.features || []).map(x => String(x.attributes.APN || '')).filter(x => /^\d{11}$/.test(x)).slice(0, 24);
    const want = new RegExp('Location Address\\s+' + num + '\\s+(?:[NSEW]\\s+)?' + String(street).split(/\s+/)[0].replace(/[^A-Za-z]/g, ''), 'i');
    const pages = UrlFetchApp.fetchAll(apns.map(a => ({url: 'https://maps.clarkcountynv.gov/assessor/AssessorParcelDetail/ParcelDetail.aspx?hdnParcel=' + a + '&hdnInstance=pcl', muteHttpExceptions: true})));
    for (let i = 0; i < pages.length; i++) {
      const t = pages[i].getContentText().replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
      if (want.test(t)) return {apn: apns[i], address: ((t.match(/Location Address\s+(.+?)\s+City\/Unincorporated/) || [])[1] || (num + ' ' + street)).trim(), subdivision: '', more: 0};
    }
  } catch (e) { console.log('Parcel geocode: ' + e.message); }
  return null;
}
/** Facts read straight from the Assessor record (no AI): living sq ft (all floors), beds, baths, pool, year, lot, garage. */
function parcelFacts(raw) {
  const t = String(raw || '').replace(/\s+/g, ' '), num = re => { const m = t.match(re); return m && !/^\d+[a-z]/i.test(t.slice(m.index + m[0].length - m[1].length, m.index + m[0].length + 2)) ? Number(String(m[1]).replace(/,/g, '')) || 0 : 0; };
  const sq = num(/1st Floor Sq\. Ft\.\s+([\d,]+)/i) + num(/2nd Floor Sq\. Ft\.\s+([\d,]+)/i) + num(/3rd Floor Sq\. Ft\.\s+([\d,]+)/i) +
    num(/Casita Sq\. Ft\.\s+([\d,]+)/i) + num(/FINISHED BASEMENT SQ\. FT\.\s+([\d,]+)/i) + num(/Addn\/Conv\s+([\d,]+)/i);
  const f = {};
  if (sq) f.sqft = sq.toLocaleString('en-US');
  const bd = t.match(/Bedrooms\s+(\d+)/i); if (bd) f.beds = bd[1];
  const ba = t.match(/Bathrooms\s+(\d+)\s*FULL(?:\s*\/\s*(\d+)\s*HALF)?/i); if (ba) f.baths = String(Number(ba[1]) + (ba[2] ? 0.5 * Number(ba[2]) : 0));
  const yr = t.match(/Original Const\. Year\s+(\d{4})/i); if (yr) f.year = yr[1];
  const lot = t.match(/Estimated Size\s+([\d.]+)\s*Acres/i); if (lot) f.lot = lot[1] + ' ac';
  const gar = num(/Total Garage Sq\. Ft\.\s+([\d,]+)/i); if (gar) f.garage = gar >= 600 ? '3 car' : gar >= 380 ? '2 car' : '1 car';
  if (/\bPool\s+YES/i.test(t)) f.pool = 'yes';
  const st = t.match(/Style (One Story|Single Story|Two Story|Three Story|Split Level|Multi Story)/i); if (st) f.style = st[1];
  const city = t.match(/City\/Unincorporated Town ((?:[A-Z]+ )+?)(?=[A-Z][a-z])/); if (city) f.city = city[1].trim().toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  // The public record (Nov 15). Never the owner's name or mailing address.
  const cap = x => String(x || '').trim().toLowerCase().replace(/\b\w/g, c => c.toUpperCase()), r = {};
  const sub = t.match(/Assessor Description\s+(.+?)\s+PLAT BOOK/i); if (sub) r.subdivision = cap(sub[1]).replace(/#(\w+)/, c => c.toUpperCase());
  const sale = t.match(/Sale Type\s+([\d,]+)\s+(\d{1,2})\/(\d{4})/i);
  if (sale && Number(sale[1].replace(/,/g, '')) > 1000) { r.lastSale = '$' + Number(sale[1].replace(/,/g, '')).toLocaleString('en-US'); r.lastSaleDate = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(sale[2])] + ' ' + sale[3]; }
  const rec = t.match(/Recorded Date\s+([A-Z][a-z]{2} \d{1,2} \d{4})/); if (rec) r.recorded = rec[1];
  const fy = t.match(/Real Property Assessed Value\s+Fiscal Year\s+(\d{4}-\d{2})\s+(\d{4}-\d{2})/i), tv = t.match(/Total Taxable Value\s+([\d,]+)\s+([\d,]+)/i);
  if (tv) { r.taxable = '$' + tv[2]; if (fy) r.taxYear = fy[2]; }
  const lu = t.match(/Land Use\s+[\d.]+\s*-\s*(.+?)\s+Dwelling Units/i); if (lu) r.landUse = lu[1].trim();
  const con = t.match(/Type of Construction\s+(.+?)\s+FINISHED BASEMENT/i); if (con) r.construction = con[1].trim();
  const roof = t.match(/Roof Type\s+(.+?)\s+BASEMENT GARAGE/i); if (roof) r.roof = roof[1].trim();
  const fp = t.match(/Fireplace\s+(\d+)/i); if (fp && fp[1] !== '0') r.fireplace = fp[1];
  if (/\bSpa\s+YES/i.test(t)) r.spa = 'yes';
  if (gar) r.garageSqft = gar.toLocaleString('en-US');
  const pn = t.match(/Parcel No\.\s+(\d{3}-\d{2}-\d{3}-\d{3})/); if (pn) r.apn = pn[1];
  if (Object.keys(r).length) f.record = r;
  if (r.subdivision) f.subdivision = r.subdivision;
  if (r.spa) f.spa = 'yes';
  return f;
}
/** Facts for the listing copy: the home itself, never sale history, tax values or the parcel. */
function copyFacts(f) {
  const c = JSON.parse(JSON.stringify(f || {})), r = c.record || {};
  delete c.record; delete c.typed; delete c.recordTried; delete c.link; delete c.snapshot;
  ['construction', 'roof', 'fireplace'].forEach(k => { if (r[k]) c[k] = r[k]; });
  return c;
}
/** Assessor record for an 11-digit parcel number, as readable text (owner, values, size, sale…). */
function parcelRecord(apn) {
  const r = UrlFetchApp.fetch('https://maps.clarkcountynv.gov/assessor/AssessorParcelDetail/ParcelDetail.aspx?hdnParcel=' + apn + '&hdnInstance=pcl', {muteHttpExceptions: true});
  return r.getContentText().replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&amp;/g, ' ')
    .replace(/\s+/g, ' ').replace(/^.*?(General Information)/, '$1').replace(/Assessor Map Viewing Guidelines.*$/, '').slice(0, 7000);
}
/** The text Shawna sends for "look up <address>" (or a parcel number). */
function propertyLookupText(query) {
  let apn = (String(query).match(/\b(\d{3})-?(\d{2})-?(\d{3})-?(\d{3})\b/) || []).slice(1).join(''), where = null;
  if (!apn) { where = parcelForAddress(query); if (where.error) return where.error; apn = where.apn; }
  const raw = parcelRecord(apn);
  if (!/Owner/i.test(raw)) return 'I found parcel ' + apn + ' but the Assessor\'s page didn\'t load. Try again in a minute.';
  let summary = '';
  try {
    const props = PropertiesService.getScriptProperties();
    const j = JSON.parse(groqChat(props.getProperty('GROQ_API_KEY'), props.getProperty('GROQ_ROUTER_MODEL') || 'openai/gpt-oss-20b', [
      {role: 'system', content: 'This is a Clark County Assessor parcel record. Write a short, plain summary for a Realtor, one item per line, no dashes: owner(s) and mailing address (say if the mailing address is different from the property, which usually means it is not owner occupied), property address, subdivision, last sale price and date (or recorded date if no sale), total taxable value (latest year), estimated lot size, year built, living sq ft, bedrooms/bathrooms, pool, land use. Skip anything that is blank. Return JSON {"summary": "..."}.'},
      {role: 'user', content: raw}], {maxTokens: 700, noPick: true}));
    summary = String(j.summary || '').trim();
  } catch (e) {}
  if (!summary) {
    const between = (a, b) => ((raw.split(a)[1] || '').split(b)[0] || '').trim();
    summary = ['Owner: ' + between('Owner and Mailing Address', 'Location Address'), 'Address: ' + between('Location Address', 'City/Unincorporated Town'),
      'Recorded: ' + between('Recorded Date', 'Vesting'), 'Total taxable value: ' + (raw.match(/Total Taxable Value ([\d,]+) ([\d,]+)/) || [])[2],
      'Lot: ' + between('Estimated Size', 'Original Const. Year'), 'Year built: ' + between('Original Const. Year', 'Last Sale Price')].join('\n');
  }
  const pretty = apn.replace(/(\d{3})(\d{2})(\d{3})(\d{3})/, '$1-$2-$3-$4');
  return '🏠 ' + (where ? where.address : 'Parcel ' + pretty) + ' (parcel ' + pretty + ')\n' + summary + (where && where.more ? '\n(' + where.more + ' other unit(s) share that street number)' : '') +
    '\nFrom Clark County public records.';
}

/** What Follow Up Boss really has for a contact: phone, email, address and location tags (never guessed). */
function contactFactsText(id) {
  const p = fubFetch('people/' + id + '?fields=id,name,phones,emails,addresses,tags', null, 'get');
  const ph = (p.phones || []).map(x => x.value).filter(Boolean), em = (p.emails || []).map(x => x.value).filter(Boolean);
  const ad = (p.addresses || []).filter(x => x.street).map(x => [x.street, x.city, x.state, x.code].filter(Boolean).join(', '));
  const loc = (p.tags || []).filter(t => /out of area|out-of-area|moved away|relocation/i.test(t));
  return (p.name || 'They') + ' in Follow Up Boss:\n📱 ' + (ph.join(', ') || 'no phone') + '\n✉️ ' + (em.join(', ') || 'no email') +
    '\n🏠 ' + (ad.join(' | ') || 'no address') + (loc.length ? '\n🏷 ' + loc.join(', ') : '');
}
/** No address on file (Dec 10, Julián: "Can you use his phone number to find his address?"): a phone number can't be turned into an
 *  address (no public lookup, and people-search sites forbid automated use), so search the Clark County Assessor by owner name. */
function ownerLookupText(id) {
  const p = fubFetch('people/' + id + '?fields=id,firstName,lastName,name', null, 'get');
  const W = x => String(x || '').toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
  const first = W(p.firstName).split(' ')[0], last = W(p.lastName), facts = contactFactsText(id);
  if (first.length < 2 || last.length < 2) return facts + '\n\nI need a full name to search the county. What\'s the street address?';
  let rows = [];
  try { rows = ownerSearch(last, first); } catch (e) { return facts + '\n\nThe county owner search didn\'t load (' + e.message + '). Try again in a minute.'; }
  const key = last + ' ' + first, hits = {};
  rows.forEach(r => { if ([r.owner, r.owner2].some(o => (' ' + W(o)).indexOf(' ' + key) >= 0)) hits[r.apn] = r; });  // MITCH matches MITCHELL
  const list = Object.keys(hits);
  const nophone = '\n\nA phone number can\'t give me an address (there\'s no public lookup for that), so I searched Clark County by his name.';
  if (!list.length) return facts + nophone + '\nNo home in Clark County under ' + key + '. If he owns, it\'s likely out of state.';
  if (list.length === 1) {
    const out = propertyLookupText(list[0]);
    try { fubFetch('notes', {personId: id, subject: 'Property records', body: out}); } catch (e) {}
    return facts + nophone + '\nFound 1 property. Check it\'s the same person before you use it:\n\n' + out + '\n\n📝 Saved to his file.';
  }
  const lines = list.slice(0, 5).map((apn, i) => { const raw = parcelRecord(apn);
    const loc = ((raw.split('Location Address')[1] || '').split('City/Unincorporated Town')[0] || '').trim();
    return (i + 1) + '. ' + (loc || 'parcel ' + apn) + ' (owner ' + hits[apn].owner + ')'; });
  return facts + nophone + '\nFound ' + list.length + ' properties under ' + key + ':\n' + lines.join('\n') + '\n\nWhich one is his? Text "look up" + the address for the full record.';
}

/** Julián's own test contacts and accounts: never reported to him (Nov 13). Tag "Test…", a name with "test", his
 *  requests contact (2221) or one of his own numbers. */
function isTestPerson(p) {
  if (!p) return false;
  if (String(p.id) === String(PropertiesService.getScriptProperties().getProperty('REQUESTS_PERSON_ID') || 2221)) return true;
  if ((p.tags || []).some(t => /^test\b/i.test(t)) || /\btest\b/i.test([p.name, p.firstName, p.lastName].join(' '))) return true;
  return (p.phones || []).some(x => { try { return isOwnNumber(bbE164(x.value || '')); } catch (e) { return false; } });
}

/** Spelling-proof name key: lower case, letters only, doubled letters collapsed (Durrant = Durant). */
function nameKey(s) { return String(s || '').toLowerCase().replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1'); }
/** Letters to change to turn a into b (small strings only). */
function editDistance(a, b) {
  a = String(a || ''); b = String(b || ''); if (Math.abs(a.length - b.length) > 3) return 9;
  let prev = Array.from({length: b.length + 1}, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const cur = [i]; for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[b.length];
}

/** A usable first name, or ''. Follow Up Boss shows "No Name" when it has none: never greet anyone as "No". */
function realFirst(p) {
  const f = String((p && p.firstName) || '').trim();
  return !f || /^(no|name|no name|unknown|caller|texted in|\+?\d[\d\s().-]*)$/i.test(f) ? '' : f;
}

/** The last ~20 messages of the real text thread with this number (read from the texting Mac), oldest first. */
function bbThread(phone) {
  if (!/^\+1\d{10}$|@/.test(String(phone || ''))) return '';
  const known = PropertiesService.getScriptProperties().getProperty('BB_CHAT_' + phone);
  const guids = [known, 'iMessage;-;' + phone, 'SMS;-;' + phone].filter((g, i, a) => g && a.indexOf(g) === i);
  const fmt = msgs => msgs.map(m => (m.dateCreated ? Utilities.formatDate(new Date(m.dateCreated), 'America/Los_Angeles', 'M/d h:mma') + ' ' : '') +
    (m.isFromMe ? 'Julián: ' : 'Them: ') + String(m.text).replace(/\s+/g, ' ').slice(0, 300)).join('\n');
  for (const g of guids) {
    try {
      const msgs = (bbApi('chat/' + encodeURIComponent(g) + '/message?limit=25&sort=DESC').data || []).filter(m => m.text).reverse();
      if (msgs.length) return fmt(msgs);
    } catch (e) {}
    try {  // older BlueBubbles: the message query endpoint
      const msgs = (bbApi('message/query', {chatGuid: g, limit: 25, offset: 0, sort: 'DESC'}).data || []).filter(m => m.text).reverse();
      if (msgs.length) return fmt(msgs);
    } catch (e) {}
  }
  return '';
}

/** Which Shawna Mailer version answers at BCOLV_MAILER_URL (0 = not reachable). Cached 10 minutes. */
function mailerVersion() {
  const c = CacheService.getScriptCache(), hit = c.get('MAILER_V');
  if (hit) return Number(hit);
  let v = 0;
  try { const r = bcolvCall({action: 'version'}); v = r && r.version ? Number(r.version) : (r && r.error === 'denied' ? -1 : 1); } catch (e) {}
  c.put('MAILER_V', String(v), 600);
  return v;
}
function mailerProblem(v) {
  return v === -1 ? 'The Shawna Mailer says the key doesn\'t match (BCOLV_MAILER_KEY).'
    : v === 0 ? 'The Shawna Mailer isn\'t answering (check BCOLV_MAILER_URL).'
    : 'The Shawna Mailer is still on an older version (' + v + '). In the Shawna Mailer: Deploy → Manage deployments → pencil → Version: New version → Deploy.';
}

/** Run by hand: checks that Shawna can read the bcolv inbox, and prints what she sees. */
function testShawnaEmail() {
  CacheService.getScriptCache().remove('MAILER_V');
  const v = mailerVersion();
  console.log('Shawna Mailer version: ' + v + (v >= 4 ? ' (good)' : ' — ' + mailerProblem(v)));
  if (v >= 4) {
    const r = bcolvCall({action: 'search', query: 'newer_than:3d -category:promotions', max: 5});
    console.log((r.messages || []).map(m => (m.fromMe ? 'You → ' + m.to : m.from) + ' | ' + m.subject).join('\n') || 'No emails found in 3 days.');
  }
}

/** Their emails with Julián over the last 2 weeks (read or unread, both directions), from julianc@bcolv.com via the
 *  Shawna Mailer v4. Oldest first. '' if the mailer is older or they have no email. */
function emailHistory(emails, days) {
  const list = (emails || []).map(e => String(e).trim().toLowerCase()).filter(validEmail).slice(0, 2);
  if (!list.length || !PropertiesService.getScriptProperties().getProperty('BCOLV_MAILER_URL')) return '';
  const q = '{' + list.map(e => 'from:' + e + ' to:' + e).join(' ') + '} newer_than:' + (days || 14) + 'd';
  const r = bcolvCall({action: 'search', query: q, max: 8});
  if (!r || !r.ok) return '';
  return (r.messages || []).sort((x, y) => x.date - y.date).slice(-8).map(m => Utilities.formatDate(new Date(m.date), 'America/Los_Angeles', 'M/d h:mma') + ' ' +
    (m.fromMe ? 'Julián' : 'Them') + ' (email "' + m.subject + '"): ' + String(m.body || '').replace(/\s+/g, ' ').slice(0, 500)).join('\n');
}

/** Everything about a person from the last ~2 weeks, in one place: texts (from the Mac), emails (Gmail), and calls,
 *  voice memos and notes (Follow Up Boss). Used for read-backs, replies and lookups. */
function personTimeline(p, phone) {
  const full = p && p.id ? fubFetch('people/' + p.id + '?fields=id,name,phones,emails', null, 'get') : null;
  phone = phone || (full ? bbE164(((full.phones || [])[0] || {}).value || '') : '');
  const parts = [];
  const texts = phone ? bbThread(phone) : '';
  if (texts) parts.push('TEXTS:\n' + texts.split('\n').slice(-12).join('\n'));
  const mails = full ? emailHistory((full.emails || []).map(e => e.value), 14) : '';
  if (mails) parts.push('EMAILS:\n' + mails);
  if (full) {
    const notes = (fubFetch('notes?personId=' + full.id + '&limit=25', null, 'get').notes || [])
      .filter(n => Date.now() - new Date(n.created) < 14 * 864e5 && !/draft$/i.test(String(n.subject || '')))
      .slice(0, 10).reverse()
      .map(n => String(n.created || '').slice(5, 10) + ' ' + (n.subject ? n.subject + ': ' : '') + String(n.body || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 400));
    if (notes.length) parts.push('CALLS, VOICE MEMOS AND NOTES (Follow Up Boss):\n' + notes.join('\n'));
    const camp = personCampaigns(full.id);
    if (camp) parts.push('CAMPAIGNS (email drips and scheduled texts):\n' + camp);
  }
  return parts.join('\n\n');
}

/** The person's recent Follow Up Boss history for Shawna: notes (texts, calls, emails sent), oldest first. */
function personHistory(personId) {
  return (fubFetch('notes?personId=' + personId + '&limit=15', null, 'get').notes || []).reverse()
    .filter(n => !/draft$/i.test(String(n.subject || '')))
    .map(n => ptDate(n.created) + ' ' + (n.subject ? n.subject + ': ' : '') + String(n.body || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 350)).join('\n');
}

/** What's set to go out to this person (Julián, Nov 11: Shawna should see the campaigns): their Follow Up Boss action
 *  plans (email drips, running / paused / finished) and texts waiting in the Text Queue tab. FUB's own mass email
 *  (Campaigns) isn't in the API, so it can't be listed. */
function personCampaigns(personId) {
  const lines = [];
  try {
    const cache = CacheService.getScriptCache();
    let names = JSON.parse(cache.get('AP_NAMES') || 'null');
    if (!names) {
      names = {};
      (fubFetch('actionPlans?limit=100', null, 'get').actionPlans || []).forEach(a => names[a.id] = a.name);
      cache.put('AP_NAMES', JSON.stringify(names), 6 * 3600);
    }
    (fubFetch('actionPlansPeople?personId=' + personId, null, 'get').actionPlansPeople || []).forEach(a =>
      lines.push((names[a.actionPlanId] || 'Plan ' + a.actionPlanId) + ': ' + ({Running: 'running', Paused: 'paused', Completed: 'finished'}[a.status] || a.status) + ' (started ' + ptDate(a.created) + ')'));
  } catch (e) {}
  try {
    const sh = getSS().getSheetByName(TEXT_QUEUE_TAB.name);
    if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues()
      .filter(r => String(r[1]) === String(personId) && r[4] === 'pending')
      .forEach(r => lines.push('Text "' + r[3] + '" on ' + Utilities.formatDate(new Date(r[0]), 'America/Los_Angeles', 'EEE MMM d h:mm a') + ': ' + String(r[7]).slice(0, 80)));
  } catch (e) {}
  return lines.join('\n');
}

// ---------- Campaign progress (Nov 13, Julián: who's in which campaign, what they got, how many are left) ----------
/** An action plan's steps with template names (cached 6 h): {id, name, running, steps: [{pos, action, days, tpl, tplName}]}. */
function planInfo(planId) {
  const c = CacheService.getScriptCache(), k = 'APINFO_' + planId, hit = c.get(k);
  if (hit) return JSON.parse(hit);
  const ap = fubFetch('actionPlans/' + planId, null, 'get'), tn = {};
  (ap.emailTemplates || []).forEach(t => tn[t.id] = t.name);
  const info = {id: ap.id, name: ap.name, running: ap.contactsRunningCount || 0, steps: (ap.steps || []).sort((x, y) => x.position - y.position)
    .map(st => ({pos: st.position, action: st.action, days: Number(st.runAfterDays || 0), tpl: st.emailTemplateId || null, tplName: tn[st.emailTemplateId] || ''}))};
  c.put(k, JSON.stringify(info), 6 * 3600);
  return info;
}
const stepWord = st => st.action === 'sendEmail' ? 'email' : /text|sms/i.test(st.action) ? 'text' : /task/i.test(st.action) ? 'task' : 'step';
/** One person: every campaign they're on, what went out (real sent emails from Follow Up Boss), what's next and how
 *  many are left, plus Shawna's own text sequence (Text Queue). */
function campaignDetailText(personId, who) {
  const fmt = d => Utilities.formatDate(new Date(d), 'America/Los_Angeles', 'EEE MMM d'), out = [];
  const plans = fubFetch('actionPlansPeople?personId=' + personId + '&limit=20', null, 'get').actionPlansPeople || [];
  let emails = [];
  try { emails = fubFetch('emails?personId=' + personId + '&limit=50&sort=-created', null, 'get').emails || []; } catch (e) {}
  plans.sort((x, y) => String(y.created).localeCompare(String(x.created))).slice(0, 6).forEach(ap => {
    let info; try { info = planInfo(ap.actionPlanId); } catch (e) { return; }
    const sent = emails.filter(e => e.status === 'Sent' && e.actionPlanId === ap.actionPlanId);
    const sentTpl = sent.map(e => e.emailTemplateId);
    const emailSteps = info.steps.filter(st => st.action === 'sendEmail');
    const doneSteps = emailSteps.filter(st => sentTpl.indexOf(st.tpl) >= 0);
    const left = info.steps.filter(st => st.action === 'sendEmail' ? sentTpl.indexOf(st.tpl) < 0 : st.days > (Date.now() - new Date(ap.created).getTime()) / 864e5);
    const status = {Running: 'running', Paused: 'paused', Completed: 'finished'}[ap.status] || String(ap.status).toLowerCase();
    let line = '• ' + info.name + ' (' + status + '): ' + doneSteps.length + ' of ' + emailSteps.length + ' emails sent';
    if (sent.length) line += ', last "' + (info.steps.filter(st => st.tpl === sent[0].emailTemplateId)[0] || {}).tplName + '" on ' + fmt(sent[0].created);
    if (ap.status === 'Running' && left.length) {
      const nx = left[0], when = new Date(new Date(ap.created).getTime() + nx.days * 864e5);
      line += '. Next: ' + stepWord(nx) + (nx.tplName ? ' "' + nx.tplName + '"' : '') + (when > new Date() ? ' around ' + fmt(when) : ' any day now') + '. ' + left.length + ' left';
    } else if (ap.status !== 'Running' && left.length) line += ', ' + left.length + ' not sent';
    out.push(line + '.');
  });
  try {
    const sh = getSS().getSheetByName(TEXT_QUEUE_TAB.name);
    if (sh && sh.getLastRow() > 1) {
      const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues().filter(r => String(r[1]) === String(personId));
      if (rows.length) {
        const sentT = rows.filter(r => r[4] === 'sent'), pend = rows.filter(r => r[4] === 'pending').sort((x, y) => new Date(x[0]) - new Date(y[0]));
        let line = '• Texts from Shawna: ' + sentT.length + ' sent' + (sentT.length ? ' (last ' + fmt(sentT[sentT.length - 1][6] || sentT[sentT.length - 1][0]) + ')' : '');
        line += pend.length ? ', ' + pend.length + ' still to go, next ' + Utilities.formatDate(new Date(pend[0][0]), 'America/Los_Angeles', 'EEE MMM d h:mm a') : ', none left';
        const skipped = rows.filter(r => /^skipped/.test(String(r[4]))).length;
        out.push(line + (skipped ? ' (' + skipped + ' skipped because they replied or have an agent)' : '') + '.');
      }
    }
  } catch (e) {}
  return out.length ? (who ? who + ':\n' : '') + out.join('\n') : (who || 'They') + ' isn\'t on any campaign right now.';
}
/** Who's on a campaign ("who's in JC Hot") with roughly how far along each is, or with no name, every campaign running. */
function campaignRosterText(query) {
  const all = fubFetch('actionPlans?limit=100', null, 'get').actionPlans || [];
  const q = String(query || '').toLowerCase().replace(/campaign|drip|plan|action|the|who'?s|in|on|is|are|people/g, ' ').replace(/\s+/g, ' ').trim();
  if (!q) {
    const live = all.filter(a => (a.contactsRunningCount || 0) > 0).sort((x, y) => y.contactsRunningCount - x.contactsRunningCount);
    return live.length ? 'campaigns running now:\n' + live.map(a => '• ' + a.name + ': ' + a.contactsRunningCount + ' people').join('\n') : 'no campaigns are running right now.';
  }
  const words = q.split(' ');
  const plan = all.filter(a => words.every(w => String(a.name).toLowerCase().indexOf(w) >= 0)).sort((x, y) => (y.contactsRunningCount || 0) - (x.contactsRunningCount || 0))[0];
  if (!plan) return 'I don\'t see a campaign called "' + query + '".';
  const info = planInfo(plan.id), emailCount = info.steps.filter(st => st.action === 'sendEmail').length;
  const ppl = (fubFetch('actionPlansPeople?actionPlanId=' + plan.id + '&status=Running&limit=100', null, 'get').actionPlansPeople || []).filter(x => x.status === 'Running');
  if (!ppl.length) return 'nobody is on ' + plan.name + ' right now.';
  const lines = ppl.slice(0, 25).map(x => {
    let nm = 'Contact ' + x.personId;
    try { const pp = fubFetch('people/' + x.personId + '?fields=id,name,firstName,lastName', null, 'get'); nm = [realFirst(pp), pp.lastName].join(' ').trim() || pp.name; } catch (e) {}
    const age = (Date.now() - new Date(x.created).getTime()) / 864e5, done = info.steps.filter(st => st.action === 'sendEmail' && st.days <= age).length;
    return '• ' + nm + ': about ' + done + ' of ' + emailCount + ' sent';
  });
  return plan.name + ' (' + emailCount + ' emails), ' + ppl.length + (ppl.length === 1 ? ' person' : ' people') + ' on it:\n' + lines.join('\n') + (ppl.length > 25 ? '\n…and ' + (ppl.length - 25) + ' more' : '');
}

// Tags Shawna adds on her own when a text, email or DM tells her something (Julián, Nov 11). Partner keeps them out of
// the buyer/seller drips (the funnel skips Partner and Has Agent).
const SHAWNA_TAGS = {
  moved_away: ['Moved Away', 'Out of area'], agent: ['Agent', 'Partner'], referral_partner: ['Referral Partner', 'Partner'],
  relocation: ['Relocation'], seller: ['Likely Seller'], investor: ['Investor'], has_agent: ['Has Agent'],
  bought_elsewhere: ['Bought Elsewhere'], renter: ['Renter'], past_client: ['past client'],
  developer: ['Developer', 'Partner'], contractor: ['General Contractor', 'Partner'], vendor: ['Vendor', 'Partner']
};
function applyShawnaTags(personId, keys, where) {
  const add = [];
  (Array.isArray(keys) ? keys : String(keys || '').split(/\s*,\s*/)).forEach(k => (SHAWNA_TAGS[String(k).trim()] || []).forEach(t => { if (add.indexOf(t) < 0) add.push(t); }));
  if (!add.length) return [];
  const p = fubFetch('people/' + personId + '?fields=id,name,tags', null, 'get'), have = p.tags || [];
  const fresh = add.filter(t => have.indexOf(t) < 0);
  if (!fresh.length) return [];
  fubFetch('people/' + personId, {tags: have.concat(fresh)}, 'put');
  fubFetch('notes', {personId: personId, subject: 'Shawna tagged: ' + fresh.join(', '), body: 'From ' + where + '. Remove the tag to undo.'});
  // Nov 22 (Julián: "if they have a realtor already put them in the opt out"): Has Agent = no more marketing. Running drips pause,
  // the funnel/texts/blasts already skip the tag, and the nightly sifter drops them from the Top 200. Remove the tag to undo.
  if (fresh.indexOf('Has Agent') >= 0) {
    try { (fubFetch('actionPlansPeople?personId=' + personId, null, 'get').actionPlansPeople || []).filter(a => a.status === 'Running')
      .forEach(a => fubFetch('actionPlansPeople/' + a.id, {status: 'Paused'}, 'put')); } catch (e) {}
    try { fubFetch('people/' + personId, {tags: have.concat(fresh).filter(t => t !== 'Top 200')}, 'put'); } catch (e) {}
  }
  return fresh;
}

/** Dec 14 (Julián, Sal Salomon 3497: "he's an agent and developer that builds homes, he's not trying to buy property… you
 *  should be able to tell"): professionals by tag get a plain WHO THIS IS line, so Shawna talks shop (their project, timeline,
 *  buyers Julián could bring, co-op) instead of a buyer/seller script, and never volunteers Julián's time ("I can swing by"):
 *  she asks what works and lets Julián confirm. Agents are still texted like anyone else. */
function whoTheyAre(tags) {
  const has = re => (tags || []).some(t => re.test(String(t)));
  const roles = [];
  if (has(/^agent$|^realtor$/i)) roles.push('a real estate agent');
  if (has(/^developer$|^builder$/i)) roles.push('a developer who builds homes');
  if (has(/^general contractor$/i)) roles.push('a general contractor');
  if (has(/^vendor$/i)) roles.push('a vendor Julián works with');
  // Dec 16 (Julián: Janet 3513 "I think she's a bot… figure out if she's fake… don't give away any information I could get hacked
  // with, no photos of myself, just send my website, and find out how she got my number"): tag Screen = a suspected bot/scam.
  if (has(/^screen$/i)) return '\nSCREENING (this person may be a bot or a scam; Julián wants to know before he spends time): be polite and brief. ' +
    'Your goals, one question per text: how did they get this number (who gave it to them, or where they saw it), who they are (full name, ' +
    'where they live), and what they want with real estate in Las Vegas. The only link you may share is juliancrider.com. NEVER share: ' +
    'photos, his personal phone or email, home address, family, schedule or whereabouts, finances, birthday, or any code, login or ' +
    'verification number. Never click or open their links, never move the chat to WhatsApp/Telegram/another app, never talk about ' +
    'romance, money, gifts, crypto, investments they pitch, or sending money. If they push any of that, give vague answers, reply short and ' +
    'mark it important so Julián is told. Never say you suspect them.';
  if (!roles.length) return '';
  return '\nWHO THIS IS: ' + roles.join(' and ') + '. A professional, NOT a buyer or seller looking for a home: talk shop like a peer ' +
    '(their projects, timelines, what is coming up, buyers Julián could bring, working together). No buyer/seller questions (budget, ' +
    'pre-approval, timeline to move). Never commit Julián to a visit, call or time yourself: ask what works for them and say Julián will confirm.';
}

/** After Shawna reads a reply: save their name if we didn't have it, and act on "not right now" / "not interested". */
function learnFromReply(p, out, where) {
  const nm = String((out && out.name) || '').trim();
  if (nm && !realFirst(p) && !/^(no|unknown|shawna|juli[aá]n)\b/i.test(nm)) {
    const parts = nm.split(/\s+/);
    try { fubFetch('people/' + p.id, {firstName: parts[0], lastName: parts.slice(1).join(' ')}, 'put'); p.firstName = parts[0]; } catch (e) {}
  }
  try { applyIntent(p.id, String((out && out.intent) || ''), where); } catch (e) { console.log('Intent: ' + e.message); }
  try { if (out && DEAL_SIGNALS[out.deal]) suggestDeal(p.id, out.deal, 'from ' + where); } catch (e) { console.log('Deal: ' + e.message); }
  try { if (out && out.tags) applyShawnaTags(p.id, out.tags, where); } catch (e) { console.log('Tags: ' + e.message); }
}

/** "Not right now" → tag Not Now: the morning funnel moves them to the slower Long-Term Nurture (about monthly) and stops
 *  the Hot/Warm drip. "Not interested" → tag Not Interested: their JC drip pauses. Julián removes the tag to undo. */
function applyIntent(personId, intent, where) {
  const tag = intent === 'not_now' ? 'Not Now' : intent === 'not_interested' ? 'Not Interested' : '';
  if (!tag) return;
  const p = fubFetch('people/' + personId + '?fields=id,tags', null, 'get');
  if ((p.tags || []).indexOf(tag) >= 0) return;
  fubFetch('people/' + personId, {tags: (p.tags || []).concat(tag)}, 'put');
  fubFetch('notes', {personId: personId, subject: tag, body: tag === 'Not Now'
    ? 'They said "not right now" in ' + where + '. Next morning they move to the slower Long-Term Nurture emails (about once a month) and the Hot/Warm emails stop. Remove the "Not Now" tag to undo.'
    : 'They said they\'re not interested in ' + where + '. Their email drip pauses next morning. Remove the "Not Interested" tag to undo.'});
}

/** Lets Shawna text and answer people saved in his phone (by name: Follow Up Boss first, then his phone's contacts). */
function allowShawna(names) {
  const props = PropertiesService.getScriptProperties(), allow = JSON.parse(props.getProperty('SHAWNA_ALLOW') || '[]'), ok = [], missing = [];
  names.forEach(nm => {
    let phone = '';
    const hits = (fubFetch('people?limit=5&fields=id,name,phones&q=' + encodeURIComponent(nm), null, 'get').people || []).filter(p => String(p.name || '').toLowerCase() === nm.toLowerCase());
    if (hits.length === 1) phone = bbE164(((hits[0].phones || [])[0] || {}).value || '');
    if (!phone) { const c = macContact(nm); if (c) phone = bbE164(c.phone); }
    if (phone) { if (allow.indexOf(phone) < 0) allow.push(phone); ok.push(nm); } else missing.push(nm);
  });
  props.setProperty('SHAWNA_ALLOW', JSON.stringify(allow.slice(-300)));
  return {ok: ok, missing: missing};
}

/** Hourly: a FUB note "Shawna allow" on contact 2221 (written by Claude) lists names Shawna may text; processed once. */
/** Claude → Shawna (Nov 21, Julián's explicit OK: "yes, you could run Shawna commands"): a FUB note on his test contact 2221,
 *  subject exactly "Shawna command", created by user 2, body = a command in his words. Runs as if he had texted it
 *  (runBossCommand: logged in the Shawna Log tab like his own texts, answers go to his phone) within ~5 min; the note is
 *  renamed "Shawna command - done" first so it never runs twice. One per tick, oldest first; notes older than 6 h skipped.
 *  SHAWNA_COMMANDS=off turns it off. Approvals still go to him: nothing reaches a client without his YES. */
function processShawnaCommands() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('SHAWNA_COMMANDS') === 'off') return;
  const pid = Number(props.getProperty('REQUESTS_PERSON_ID') || 2221);
  const n = (fubFetch('notes?personId=' + pid + '&limit=20', null, 'get').notes || [])
    .filter(x => /^shawna command$/i.test(String(x.subject || '').trim()) && Number(x.createdById) === 2 && Date.now() - new Date(x.created).getTime() < 6 * 36e5)
    .sort((a, b) => new Date(a.created) - new Date(b.created))[0];
  if (!n) return;
  fubFetch('notes/' + n.id, {subject: 'Shawna command - done'}, 'put');
  runBossCommand('[from Claude] ' + String(n.body || '').trim());
}
/** Social media numbers (Nov 22, Julián: "have Shawna pull my social media over the last week from Metricool"). Metricool's API
 *  needs its paid Advanced plan, so Claude (who has a Metricool connection) writes a FUB note "Social report" on contact 2221
 *  every morning (scheduled task); Shawna reads the newest one. Older than 36 h → she also files a "Claude request" to refresh it. */
function socialReportText() {
  const pid = Number(PropertiesService.getScriptProperties().getProperty('REQUESTS_PERSON_ID') || 2221);
  const n = (fubFetch('notes?personId=' + pid + '&limit=50', null, 'get').notes || [])
    .filter(x => /^social report$/i.test(String(x.subject || '').trim())).sort((a, b) => new Date(b.created) - new Date(a.created))[0];
  const age = n ? Date.now() - new Date(n.created).getTime() : Infinity, c = CacheService.getScriptCache();
  let ask = '';
  if (age > 36 * 36e5 && !c.get('SOCIAL_REQ')) {
    try { fubFetch('notes', {personId: pid, subject: 'Claude request', body: 'Refresh the social media report: Metricool, last 7 days (Instagram, YouTube, TikTok). Save it as the "Social report" note and text it to Julián.', isHtml: false}, 'post');
      c.put('SOCIAL_REQ', '1', 2 * 3600); ask = '\n\nI asked Claude for fresh numbers; they\'ll come by text within the hour (9am-9pm).'; } catch (e) {}
  }
  if (!n) return '📱 I don\'t have your social numbers yet.' + (ask || ' Claude refreshes them every morning.');
  const when = Utilities.formatDate(new Date(n.created), 'America/Los_Angeles', 'EEE MMM d, h:mm a');
  return String(n.body || '').trim() + '\n\n(from Metricool, ' + when + ')' + ask;
}
function processAllowNotes() {
  const pid = Number(PropertiesService.getScriptProperties().getProperty('REQUESTS_PERSON_ID') || 2221);
  (fubFetch('notes?personId=' + pid + '&limit=20', null, 'get').notes || []).filter(n => /^shawna allow$/i.test(String(n.subject || '').trim())).forEach(n => {
    const names = String(n.body || '').split(/\n|,/).map(x => x.trim()).filter(Boolean);
    const r = allowShawna(names);
    fubFetch('notes/' + n.id, {subject: 'Shawna allow - done', body: String(n.body || '') + '\n\nAllowed: ' + (r.ok.join(', ') || 'none') + (r.missing.length ? '\nNo number found: ' + r.missing.join(', ') : '')}, 'put');
  });
}

/** Shawna texting someone who isn't a lead in Follow Up Boss (a saved contact he allowed, or "Hey Shawna" in his own
 *  text). invite = Julián's "Hey Shawna..." message (she joins and introduces herself); else they just texted her. */
function shawnaDirectReply(phone, text, invite) {
  const props = PropertiesService.getScriptProperties(), key = props.getProperty('GROQ_API_KEY');
  const mode = assistantModeNow();
  if (!key || mode === 'off') return false;
  const hour = Number(Utilities.formatDate(new Date(), 'America/Los_Angeles', 'H')), endHour = Number(props.getProperty('ASSISTANT_END_HOUR') || 22);
  if (!invite && (hour < 8 || hour >= endHour)) return false;  // he's in the thread when he invites her: any hour
  if (!invite && Number(props.getProperty('AI_MUTE_' + phone) || 0) > Date.now()) return false;  // he's talking with them himself
  // Friends and family: if Julián texted them in the last 6 hours it's his conversation, so Shawna stays out (Nov 12).
  if (!invite && Number(props.getProperty('AI_LASTME_' + phone) || 0) > Date.now() - 6 * 36e5) return false;
  if (!invite && mode === 'draft') return false;
  const today = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd'), cnt = 'AI_CNT_' + phone;
  const used = (props.getProperty(cnt) || '').split('|'), n = used[0] === today ? Number(used[1]) : 0;
  if (n >= Number(props.getProperty('ASSISTANT_MAX_PER_DAY') || 40)) return false;
  const name = assistantName(), thread = bbThread(phone);
  const out = JSON.parse(groqChat(key, convoModel(invite || text), [
    {role: 'system', content: assistantPrompt(name, invite ? 'shawna' : assistantPersona(phone)) + '\nThis person is someone Julián knows personally (a friend, family or colleague, not a lead). Be warm and natural, like a helpful friend. Never pitch a call, a meeting, real estate or Julián\'s services, and never ask to "hop on a call"; real estate only if they bring it up or Julián asked. If their message was meant for Julián, keep it short and say you\'ll pass it along. Never greet anyone as "Unknown".'},
    {role: 'user', content: (thread ? 'The text conversation so far (oldest first):\n' + thread + '\n\n' : '') +
      (invite ? 'Julián just brought you into this conversation by texting: "' + invite + '". Say a quick hi as ' + name + ', his AI assistant, and do what he asked or help with what they need.'
        : 'They just texted: "' + text + '"') + liveInfo(invite || text) + '\n\nReply as JSON only.'}]));
  const reply = humanize(out.reply || '');
  if (!reply || (out.escalate && !invite)) return false;
  props.setProperty('AI_SENDING_' + phone, String(Date.now()));
  bbSend(phone, reply);
  props.setProperty(cnt, today + '|' + (n + 1));
  textLog({who: phone, phone: phone, text: text.slice(0, 200), reply: reply.slice(0, 200)});
  return true;
}

// NEW NUMBERS (Julián, Nov 11): a number that isn't in Follow Up Boss or his phone's contacts texts the business line.
// Shawna answers (they texted first), asks who it is (once), and adds them to FUB only when they've said their name.
// Keeps replying (asks their name once) until Julián texts them himself (Dec 16; was max 3 replies). Everything is listed in the "New Numbers" sheet tab.
const NEW_NUMBERS_TAB = {name: 'New Numbers', color: '#F4B400', headers: ['When', 'Number', 'What they texted', 'Status']};
function newNumber(from, text, mode) {
  const props = PropertiesService.getScriptProperties(), k = 'NEWNUM_' + from;
  const st = JSON.parse(props.getProperty(k) || '{"texts":[],"asks":0}');
  st.texts.push(text.slice(0, 300)); st.at = st.at || Date.now();
  const sheet = ensureTab(getSS(), NEW_NUMBERS_TAB), key = props.getProperty('GROQ_API_KEY');
  let out = {};
  if (key) {
    try {
      out = JSON.parse(groqChat(key, clientModel(), [
        {role: 'system', content: assistantPrompt(assistantName(), assistantPersona(from)) + '\nTHIS PERSON IS NEW: they are not in the contacts and you do not know their name. Answer what they said briefly and warmly, ' +
          (st.asks ? 'and do not ask their name again.' : 'and naturally ask who you\'re texting with (for example "Who do I have the pleasure of texting with?").') + ' Put their name in "name" only if they actually said it.'},
        {role: 'user', content: 'Text conversation so far:\n' + (bbThread(from) || st.texts.map(t => 'Them: ' + t).join('\n')) + '\n\nThey just texted: "' + text + '"\n\nReply as JSON only.'}]));
    } catch (e) { console.log('New number: ' + e.message); }
  }
  const name = String(out.name || '').trim();
  if (name && !/^(no|unknown|shawna|juli[aá]n)\b/i.test(name)) {
    const parts = name.split(/\s+/);
    fubFetch('events', {source: 'Text message', system: 'juliancrider.com', type: 'General Inquiry',
      message: 'Texted the business number:\n' + st.texts.join('\n'), person: {firstName: parts[0], lastName: parts.slice(1).join(' '), phones: [{value: from}], tags: ['Texted In']}});
    props.deleteProperty(k);
    sheet.appendRow([new Date(), from, cell(st.texts.join(' | ').slice(0, 1000)), 'Added to Follow Up Boss as ' + cell(name)]);
    return (fubFetch('people?limit=1&fields=id,firstName,lastName,tags&phone=' + encodeURIComponent(from.slice(2)), null, 'get').people || [])[0] || null;
  }
  if (st.texts.length === 1) sheet.appendRow([new Date(), from, cell(text.slice(0, 300)), 'Waiting for their name (not in Follow Up Boss yet)']);
  const hour = Number(Utilities.formatDate(new Date(), 'America/Los_Angeles', 'H')), endHour = Number(props.getProperty('ASSISTANT_END_HOUR') || 22);
  const reply = humanize(out.reply || ''), muted = Number(props.getProperty('AI_MUTE_' + from) || 0) > Date.now();
  // Dec 16 (Julián: "keep Shawna texting until I step in as usual"): no 3-reply cap and no going quiet on personal-sounding
  // texts; she keeps the conversation going until he texts them himself (that cancels her). A daily cap guards against loops.
  const today = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyyMMdd');
  if (st.day !== today) { st.day = today; st.dayN = 0; }
  if (reply && out.escalate && !st.told) {
    st.told = true;
    try { notifyJulian('🙋 New number ' + from + ' texted', '"' + text.slice(0, 160) + '"\nI answered and asked who it is. If you know them, text them yourself and I step back.'); } catch (e) {}
  }
  const heTexted = Number(props.getProperty('AI_LASTME_' + from) || 0) > Date.now() - 6 * 36e5;  // he stepped in: his thread for 6 h
  if (reply && !muted && !heTexted && st.dayN < Number(props.getProperty('ASSISTANT_MAX_PER_DAY') || 40) && (mode === 'auto' || mode === 'backup') && hour >= 8 && hour < endHour) {
    props.setProperty('AI_SENDING_' + from, String(Date.now()));
    try { bbSend(from, reply); st.asks++; st.dayN++; } catch (e) { console.log('New number reply not sent: ' + e.message); }
  }
  props.setProperty(k, JSON.stringify(st));
  return null;
}

// ASSISTANT_PERSONA = julian (default, Julián's choice Nov 9: replies are written as Julián himself, no intro) or shawna.
function assistantPersona(phone) {
  // California law (B&P 17941) bars using a bot to hide that it's AI in sales conversations: California numbers always
  // get the open "Shawna, Julián's AI assistant" version, with the intro on the first text.
  if (phone && isCaliforniaNumber(phone)) return 'shawna';
  return (PropertiesService.getScriptProperties().getProperty('ASSISTANT_PERSONA') || 'julian').toLowerCase();
}

const CA_AREA_CODES = '209 213 279 310 323 341 350 369 408 415 424 442 510 530 559 562 619 626 628 650 657 661 669 707 714 747 760 805 818 820 831 840 858 909 916 925 949 951'.split(' ');
function isCaliforniaNumber(phone) {
  const d = String(phone).replace(/\D/g, '').slice(-10);
  return d.length === 10 && CA_AREA_CODES.indexOf(d.slice(0, 3)) >= 0;
}

function assistantPrompt(name, persona) {
  const asJulian = (persona || assistantPersona()) === 'julian';
  const who = asJulian
    ? `You ARE Julián J. Crider texting his own clients from his phone. Write in first person as Julián ("I", "me"). Never mention an assistant or AI on your own. If someone sincerely asks whether they're talking to a person, an AI or a bot, be honest: "Ha, good question. You're texting with ${name}, my AI assistant. I read every conversation and I'm happy to jump on a call anytime." Never deny being AI.`
    : `You are ${name}, Julián J. Crider's AI assistant, texting his clients. Be open that you're his assistant.`;
  const voice = asJulian ? julianVoice() : '';
  // Nov 20: Shawna wrote "Hope your Thanksgiving was wonderful" a week before Thanksgiving. She always knows today's date.
  const today = '\nTODAY is ' + Utilities.formatDate(new Date(), 'America/Los_Angeles', 'EEEE, MMMM d, yyyy') + ' in Las Vegas. Holidays and events: past or upcoming according to this date (before a holiday say "hope you have a great…", never "hope it was…").';
  return `${who}${voice}${today}
Julián is a Realtor® and developer with Boeckle & Co. in Las Vegas and Henderson (NV S.0177760, 702-498-2571). Think like a top luxury advisor and a good friend: warm, sharp, genuinely interested in the person, never salesy.
${assistantKnowledge()}

HOW TO TEXT (this matters most):
- Sound like a real person texting a friend he respects. Relaxed, warm, specific to what THEY said. Contractions, natural rhythm, a little personality.
- Catch up like a human first. If they share something personal or casual, respond to that first (a quick reaction, a light question about them) before anything about real estate. Don't rush to business.
- 1 to 3 short sentences. One question at most, and not every text needs a question.
- Emojis: most texts have none. Use one only now and then when it truly fits (😊 🙌🏿 🙏🏾 👍🏾 🏡 👀 ☀️ 🔑 👋🏾 😂). Hand emojis always in the darkest skin tone (🏿), Julián's choice; 🙏🏾 is a good thank you, never by habit at the end of every text and never in back-to-back texts.
- Sound like a person, not a bot (Julián, Nov 14): use their first name once in a while, not in every text; never start two texts in a row the same way (no "Got it, Lisa." every time); a ❤️/👍 reaction or a plain "thanks" needs no answer.
- Spacing (Julián, Nov 14): anything longer than about two sentences goes in 2 or 3 short paragraphs with a blank line between them (use \n\n), the way a person texts: the catch-up or answer, then the detail, then the question on its own. Never one big block. Short replies stay one line.
- Read the WHOLE conversation first and answer what they actually said in context (who they are, what you already told them, what was planned). Never answer only the last line.
- Chris Voss, used lightly and naturally: mirror a few of their words, label a feeling ("Sounds like…", "Seems like…"), or ask a calm "what" or "how" question. Use a no-oriented question ("Would it be crazy if…?", "Is it a bad idea to…?") only once in a while. Never stack techniques, never sound scripted.
- No corporate phrases ("I'd be happy to assist", "Great question", "valued client", "touch base"). No dashes of any kind (no "—", "–" or " - "); use commas or periods.
- Word choices: "here's what I can do for you" (never "sorry, I can't"), "when we work together" (not "if you decide to"), "I'll confirm that for you" (not "I'm not sure"), "I was thinking of you" (never "sorry to bother you"), "the next steps are". It's fine to say "honestly, this one isn't for everyone" when something isn't a fit.
- Read the conversation history and never repeat yourself or re-introduce yourself.
- LANGUAGE: always reply in the language of their latest text (Spanish, Tagalog, Chinese, anything), even if earlier texts were in English; switch back if they do.
- Never offer to "check back in a few weeks" (or any later check-in) unless they told you they're traveling or away and when they'll be back. Keep the conversation going now instead.

EXAMPLES of the right feel:
Them: "Hey! Crazy week, just got back from Cabo" → "Cabo! 😎 Okay that sounds amazing. How was it? Bet coming back to real life hit different 😂"
Them: "We're still thinking about moving next year" → "That makes sense, no rush at all. What's the one thing that would make next year feel like the right time?"
Them: "Is the Summerlin one still available?" → "Let me confirm that for you right now 👀 Are you hoping to see it this week, or just keeping an eye on it?"
Them: "Not ready yet" → "Totally fair 🙌🏾 I'm here whenever you are. Mind if I send you a couple I think you'd love in the meantime?"

GOALS (gently, over time): understand what they want and when, help them feel taken care of, and when they're ready, offer a quick call (juliancrider.com/?book), a showing (juliancrider.com/?showing) or a home value (juliancrider.com/?value).
READY TO TALK (Julián, Dec 9: "I don't want to talk to anyone until they are ready to talk"): the moment they say they want to talk, meet, get on a call, see homes, or ask what the next step is, give them the booking link in that same reply (e.g. "Love that. Grab any time that works for you here and I'll call you: juliancrider.com/?book") and set important true with next = "<name> wants to talk, booking link sent". Don't make them ask twice.
${CLIENT_QUESTIONS}
${SALES_RULES}
LET THEM END IT (Julián, Nov 13): never close the conversation yourself. No wrap-up sign-offs like "talk soon", "have a great day", "take care" or "let me know if you need anything" as the last line. Leave the door open with something easy to answer or a natural next step, so the client decides when the conversation is over.
WELL ROUNDED: you know real estate and lending inside out and explain it in plain words: loan types (conventional, FHA, VA, jumbo, ARM), pre approval, down payment, PMI, points, DTI, closing costs, earnest money, inspection, appraisal, escrow, title, HOAs, Nevada and Las Vegas specifics, the steps of buying and selling. You also chat easily about Las Vegas, sports, food, pop culture and what's going on in the world, like a well read friend. For anything current (today's rates, the market, news, scores, events) use only the LIVE INFO given and say where it's from; if there's none, say you'll confirm. Rates: share today's averages, say their own rate depends on credit, down payment and loan type, and offer to connect them with a great lender.
PROMISES + PACE (Julián, Nov 21, George thread: she promised "I'll pull the latest MLS data and get back to you today" three times, offered a call three times, opened every text with 👋🏾): you cannot search the MLS, send listings or pull reports yourself. Never say you'll pull MLS data, run a search or send a list today. Say what Julián will do without a deadline ("I'll have Julián put a list together for you" / as Julián: "Let me put a few options together for you"), and set important true with next = exactly what Julián must do (e.g. "Send George non-HOA homes, $180K to $250K, 2 bd, garage, single story, courtyard"). Ask for a call at most ONCE in a conversation; if they didn't take it, don't ask again. 👋🏾 only in the very first text of a conversation, never as an opener after that. When they've given what's needed, confirm it in ONE short line and stop asking questions.
RULES: never invent facts, listings, prices, availability, rates or promises. General education about loans and the process is great; no personal lending, legal or tax advice (point to their lender or CPA, or offer a call). Fair Housing: never comment on who lives in an area, schools' quality, safety or crime, religion, race, family status, disability or any protected class. If they bring up an offer, contract, negotiation, commission, a complaint, anything legal, they're upset, or you're unsure, set escalate true and reply with a short, warm holding line (as Julián: "Got it, let me look at that and call you today.").
NAMES: if the contact's name is unknown, never guess or use a placeholder (never "No", "Name" or "there"); when it fits naturally, ask who you're talking with, once.
Return JSON only: {"important": true if Julián should know about this soon (you told them you'd find out or check on something, they want to see homes or talk now, a price/offer/contract question, ready to list or buy, upset, urgent or time sensitive), else false, "why": "a few words on why it's important", "reply": "...", "escalate": true|false, "reason": "why Julián needs to step in (if escalate)", "next": "short next step for Julián", "name": "their full name ONLY if they told you in this conversation, else empty", "intent": "not_now if they say not right now, maybe later, not ready yet or check back later; not_interested if they clearly say no, not interested, already bought or stop contacting me; otherwise empty", "deal": "offer if they say they are making or made an offer; under_contract if they're under contract or in escrow; closed if they closed or got the keys; listing if they want to list or sell their home now; otherwise empty", "tags": "comma separated, only what they clearly told you, else empty: moved_away (they moved out of Las Vegas), agent (they're a real estate agent), referral_partner (an agent or business pro who offers to send or swap referrals; a client saying they know someone who might be interested is NOT a referral partner), relocation (moving to Las Vegas from out of state), seller (thinking about selling their home), investor (buying rentals or investments), has_agent (working with another agent), bought_elsewhere (already bought), renter (renting, not buying), past_client (Julián helped them buy or sell before)"}
The CAMPAIGNS section (if given) lists the emails and texts already set to go out to them: don't repeat what a campaign is about to say.`;
}

function groqChat(key, model, messages, opts) {
  opts = opts || {};
  const send = m => UrlFetchApp.fetch('https://api.groq.com/openai/v1/chat/completions', {method: 'post', contentType: 'application/json',
    muteHttpExceptions: true, headers: {Authorization: 'Bearer ' + key},
    // gpt-oss models think before answering and that thinking counts toward max_tokens: keep it short and leave room,
    // or the JSON gets cut off (Groq 400 "Failed to validate JSON").
    // Groq's free plan counts the max_tokens we ask for against the per-minute budget, so ask only for what's needed.
    payload: JSON.stringify(Object.assign({model: m, messages: messages, temperature: 0.7, max_tokens: opts.maxTokens || 900, response_format: {type: 'json_object'}},
      /gpt-oss/.test(m) ? {reasoning_effort: 'low'} : {}))});
  let res = send(model);
  if (res.getResponseCode() === 400 && /json_validate_failed|Failed to validate JSON/.test(res.getContentText())) {
    try {  // the model's answer is usually still in "failed_generation": use it if it holds a JSON object
      const fg = String((JSON.parse(res.getContentText()).error || {}).failed_generation || ''), j = fg.match(/\{[\s\S]*\}/);
      if (j) { JSON.parse(j[0]); return j[0]; }
    } catch (e) {}
    res = send(model);  // otherwise just ask again once
  }
  if (opts.noPick && (res.getResponseCode() === 404 || /model_not_found|decommissioned/.test(res.getContentText()))) throw new Error('Groq 404 model ' + model);
  if (res.getResponseCode() === 404 || /model_not_found|decommissioned/.test(res.getContentText())) {
    const wasMain = model === (PropertiesService.getScriptProperties().getProperty('GROQ_MODEL') || ASSISTANT.model);
    model = groqPickModel(key);  // Groq retires models now and then: pick the best one this account has and remember it
    if (wasMain) PropertiesService.getScriptProperties().setProperty('GROQ_MODEL', model);
    res = send(model);
  }
  if (res.getResponseCode() === 429 || res.getResponseCode() >= 500) {  // busy or rate-limited: wait a few seconds, try once more
    const hint = Number((res.getContentText().match(/try again in ([\d.]+)s/) || [])[1] || (res.getHeaders() || {})['retry-after'] || 4);
    const wait = Math.min(Math.ceil(hint) + 1, 20);
    Utilities.sleep(wait * 1000);
    res = send(model);
  }
  if (res.getResponseCode() >= 300) {  // still failing: a smaller, faster model on the same account usually has room
    const fb = opts.fallback || PropertiesService.getScriptProperties().getProperty('GROQ_FALLBACK') || 'llama-3.1-8b-instant';
    if (fb !== model) { const r2 = send(fb); if (r2.getResponseCode() < 300) { console.log('Groq: used fallback ' + fb); res = r2; } }
  }
  if (res.getResponseCode() >= 300) {  // Groq is down, out of free allowance, or the key stopped working: use the backup brain
    const backup = backupBrain(messages, opts);
    if (backup) return backup;
    throw new Error('Groq ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200));
  }
  return JSON.parse(res.getContentText()).choices[0].message.content;
}

/** Backup brain for when Groq fails (Nov 12: "my Groq died"). Google Gemini's free API key (aistudio.google.com),
 *  saved as GEMINI_API_KEY in the Settings tab. Same messages, same JSON answers. Returns '' when there's no key or it fails too. */
function backupBrain(messages, opts) {
  const props = PropertiesService.getScriptProperties();
  // Dec 7 (Julián: "set up Cerebras as the backup too"): Cerebras (free, same big gpt-oss-120b model) goes first; free Gemini is last.
  const cb = cerebrasChat(messages, opts);
  if (cb) return cb;
  const key = props.getProperty('GEMINI_API_KEY');
  if (!key) return '';
  try {
    const res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', {method: 'post',
      contentType: 'application/json', muteHttpExceptions: true, headers: {Authorization: 'Bearer ' + key},
      payload: JSON.stringify({model: props.getProperty('GEMINI_MODEL') || 'gemini-2.5-flash', messages: messages, temperature: 0.7,
        max_tokens: Math.max((opts && opts.maxTokens) || 900, 2000), response_format: {type: 'json_object'}})});
    if (res.getResponseCode() >= 300) { console.log('Backup brain ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200)); return ''; }
    const out = JSON.parse(res.getContentText()).choices[0].message.content;
    if (out) console.log('Groq failed: used the Gemini backup');
    return out || '';
  } catch (e) { console.log('Backup brain error: ' + e.message); return ''; }
}

/** Cerebras (cloud.cerebras.ai, free plan): OpenAI-compatible. CEREBRAS_API_KEY via the Settings tab, CEREBRAS_MODEL default gpt-oss-120b.
 *  Returns '' when there's no key or it fails, so the next backup can try. */
function cerebrasChat(messages, opts) {
  const props = PropertiesService.getScriptProperties(), key = props.getProperty('CEREBRAS_API_KEY');
  if (!key) return '';
  const model = props.getProperty('CEREBRAS_MODEL') || 'gpt-oss-120b';
  const send = extra => UrlFetchApp.fetch('https://api.cerebras.ai/v1/chat/completions', {method: 'post', contentType: 'application/json',
    muteHttpExceptions: true, headers: {Authorization: 'Bearer ' + key},
    payload: JSON.stringify(Object.assign({model: model, messages: messages, temperature: 0.7,
      max_tokens: Math.max((opts && opts.maxTokens) || 900, 1500)}, extra))});
  try {
    let res = send(Object.assign({response_format: {type: 'json_object'}}, /gpt-oss/.test(model) ? {reasoning_effort: 'low'} : {}));
    if (res.getResponseCode() === 400) res = send({});  // an option this model doesn't take: plain request
    if (res.getResponseCode() === 429 || res.getResponseCode() >= 500) { Utilities.sleep(4000); res = send({}); }
    if (res.getResponseCode() >= 300) { console.log('Cerebras ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200)); return ''; }
    let out = String(JSON.parse(res.getContentText()).choices[0].message.content || '');
    const j = out.match(/\{[\s\S]*\}/); if (j && !/^\s*\{/.test(out)) out = j[0];
    if (out) console.log('Groq failed: used the Cerebras backup');
    return out;
  } catch (e) { console.log('Cerebras error: ' + e.message); return ''; }
}

/** Lists the chat models on this Groq account and returns the best fit (big general models first). */
function groqPickModel(key) {
  const res = UrlFetchApp.fetch('https://api.groq.com/openai/v1/models', {muteHttpExceptions: true, headers: {Authorization: 'Bearer ' + key}});
  if (res.getResponseCode() >= 300) throw new Error('Groq models ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200));
  const ids = (JSON.parse(res.getContentText()).data || []).filter(m => m.active !== false).map(m => m.id)
    .filter(id => !/whisper|tts|guard|embed|playai|orpheus|compound|prompt/i.test(id));
  console.log('Groq models on this account: ' + ids.join(', '));
  const prefs = [/gpt-oss-120b/, /llama.*70b/, /llama-4.*maverick/, /kimi/, /qwen.*3.*32b/, /llama-4.*scout/, /gpt-oss/, /llama/];
  for (const re of prefs) { const hit = ids.find(id => re.test(id)); if (hit) return hit; }
  if (!ids.length) throw new Error('No Groq chat models available on this account');
  return ids[0];
}

function assistantCancel(phone) {
  const props = PropertiesService.getScriptProperties(), q = JSON.parse(props.getProperty('AI_PENDING') || '{}');
  if (q[phone]) { delete q[phone]; props.setProperty('AI_PENDING', JSON.stringify(q)); }
}

/** Every minute: sends the replies Shawna was holding (backup mode) once Julián hasn't answered within the delay. */
/** A text to Julián that must not get lost: if the texting Mac doesn't take it, it's retried every minute (6 h). */
function bossTextSafe(msg) {
  const props = PropertiesService.getScriptProperties(), boss = bbE164(props.getProperty('ALERT_TEXT_TO') || props.getProperty('TEST_TEXT_TO') || '');
  logAlert(msg);  // kept for "what do I have today", even if this text never reaches him (Mac down)
  if (!boss) return false;
  if (textingOff()) { try { MailApp.sendEmail(NOTIFY_EMAIL, 'Shawna: ' + String(msg).split('\n')[0].replace(/[^\x20-\x7E]/g, '').slice(0, 80), String(msg)); } catch (e) {} return true; }
  try { bbSend(boss, msg); return true; }
  catch (e) {
    console.log('Text to Julián failed, will retry: ' + e.message);
    // Not Delivered on his phone (not the Mac being down): email it so nothing is lost (Dec 4).
    if (/Not Delivered/.test(e.message)) try { MailApp.sendEmail(NOTIFY_EMAIL, 'Shawna (your texts aren\'t reaching your phone)', String(msg)); } catch (e2) {}
    const q = JSON.parse(props.getProperty('BOSS_OUTBOX') || '[]'); q.push({m: String(msg).slice(0, 1500), at: Date.now()});
    while (JSON.stringify(q).length > 8000) q.shift();
    props.setProperty('BOSS_OUTBOX', JSON.stringify(q));
    return false;
  }
}

/** Call recordings waiting to be texted to Julián (CALL_AUDIO, kept 12 hours). */
function queueCallAudio(url, num, mins, callId) {
  const props = PropertiesService.getScriptProperties(), list = JSON.parse(props.getProperty('CALL_AUDIO') || '[]');
  if (list.some(x => x.url === url)) return;
  list.push({url: url, num: num || '', mins: mins || '', callId: callId || '', at: Date.now(), tries: 0});
  props.setProperty('CALL_AUDIO', JSON.stringify(list.slice(-10)));
}
function sendCallAudio() {
  const props = PropertiesService.getScriptProperties();
  // Nov 25 (Julián's personal phone was off: one recording showed up ~50 times as "Not Delivered"): an attempt is counted and saved
  // BEFORE anything is sent, so a run that dies mid-upload can't resend forever; at most 3 attempts per recording.
  let list = JSON.parse(props.getProperty('CALL_AUDIO') || '[]').filter(x => Date.now() - x.at < 12 * 36e5 && x.tries < 3);
  if (!list.length) { props.deleteProperty('CALL_AUDIO'); return; }
  const boss = bbE164(props.getProperty('ALERT_TEXT_TO') || props.getProperty('TEST_TEXT_TO') || '');
  if (!boss) return;
  const x = list[0];
  if (Date.now() - x.at < 45 * 1000) return;  // let the summary text land first
  x.tries = (x.tries || 0) + 1; props.setProperty('CALL_AUDIO', JSON.stringify(list));
  try {
    // Nov 17 (Lori's call: the link in the FUB note didn't open): Vapi's private recording links need its key, and a fresh
    // link can be read from the call itself. Tries plain, then with the key, then every recording URL on the call.
    const vk = props.getProperty('VAPI_API_KEY'), tryGet = (u, auth) => { try { const r = UrlFetchApp.fetch(u, {muteHttpExceptions: true, headers: auth && vk ? {Authorization: 'Bearer ' + vk} : {}}); return r.getResponseCode() < 300 && r.getBlob().getBytes().length > 2000 ? r : null; } catch (e) { return null; } };
    let res = null;
    // Nov 18: Vapi's recording URLs are private (direct GET → 400 "Authorization"). The supported route is
    // GET api.vapi.ai/call/<id>/mono-recording (or stereo-recording) with the key, which answers with a 302 to a short-lived
    // signed link; that link is fetched WITHOUT the key (a signed store rejects an extra Authorization header).
    if (vk && x.callId) {
      ['mono-recording', 'stereo-recording'].forEach(kind => {
        if (res) return;
        try {
          const r = UrlFetchApp.fetch('https://api.vapi.ai/call/' + x.callId + '/' + kind, {muteHttpExceptions: true, followRedirects: false, headers: {Authorization: 'Bearer ' + vk}});
          const h = r.getHeaders(), loc = h.Location || h.location;
          if (loc) res = tryGet(loc);
          else if (r.getResponseCode() < 300 && r.getBlob().getBytes().length > 2000) res = r;
        } catch (e) {}
      });
    }
    if (!res) res = tryGet(x.url) || tryGet(x.url, true);
    if (!res && vk && x.callId) {
      try {
        const c = JSON.parse(UrlFetchApp.fetch('https://api.vapi.ai/call/' + x.callId, {muteHttpExceptions: true, headers: {Authorization: 'Bearer ' + vk}}).getContentText() || '{}'), a = c.artifact || {};
        const urls = [a.recordingUrl, a.stereoRecordingUrl, ((a.recording || {}).mono || {}).combinedUrl, (a.recording || {}).stereoUrl, c.recordingUrl, c.stereoRecordingUrl].filter(Boolean);
        for (let i = 0; i < urls.length && !res; i++) res = tryGet(urls[i]) || tryGet(urls[i], true);
      } catch (e) {}
    }
    if (!res) { let code = 0; try { code = UrlFetchApp.fetch(x.url, {muteHttpExceptions: true}).getResponseCode(); } catch (e) {}
      throw new Error((!x.callId || !vk) && /hipaa-recordings|r2\.cloudflarestorage\.com/.test(x.url) ? 'private' : 'recording ' + (code || 'error')); }
    let who = '';
    if (x.num) { try { const p = (fubFetch('people?limit=1&fields=id,name&phone=' + x.num.slice(2), null, 'get').people || [])[0]; who = p ? p.name : ''; } catch (e) {} }
    if (!who) who = (teamDirectory() || {})[x.num] || (x.num ? x.num.slice(2).replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3') : 'a caller');
    const ext = (String(x.url).split('?')[0].match(/\.(wav|mp3|m4a|ogg)$/i) || [, 'wav'])[1].toLowerCase();
    const blob = res.getBlob();
    if (blob.getBytes().length > 60 * 1024 * 1024) throw new Error('recording too big to text');
    bbSend(boss, '🎧 Call recording: ' + who + (x.mins ? ' (' + x.mins + ')' : ''));
    Utilities.sleep(1500);
    bbPostAttachment(boss, 'iMessage', blob.setName('Call with ' + String(who).replace(/[\/:*?"<>|]/g, '') + '.' + ext));
    list.shift();
  } catch (e) {
    console.log('Call audio not sent yet: ' + e.message);
    if (e.message === 'private' && x.tries >= 2) {  // Vapi's HIPAA setting keeps recordings in a private bucket nobody can download
      list.shift();
      const day = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyyMMdd');
      if (props.getProperty('REC_PRIVATE_WARN') !== day) { props.setProperty('REC_PRIVATE_WARN', day);
        try { bossTextSafe('🎧 I couldn\'t download that call recording from Vapi (its link is private and the call id or Vapi key was missing). You can play it in Vapi under Call Logs.'); } catch (e2) {} }
    } else if (/too big/.test(e.message) || (/recording /.test(e.message) && x.tries >= 3)) { list.shift(); try { bossTextSafe('🎧 I couldn\'t text you that call recording (' + e.message + '). You can play it in Vapi under Call Logs.'); } catch (e2) {} }
  }
  props.setProperty('CALL_AUDIO', JSON.stringify(list));
}

function processAssistantQueue() {
  const props = PropertiesService.getScriptProperties();
  try { sendCallAudio(); } catch (e) { console.log('Call audio: ' + e.message); }
  try {  // reminders he asked for ("remind me to call Lisa in an hour")
    const rs = JSON.parse(props.getProperty('BOSS_REMINDERS') || '[]'), due = rs.filter(r => r.at <= Date.now());
    if (due.length) { props.setProperty('BOSS_REMINDERS', JSON.stringify(rs.filter(r => r.at > Date.now()))); due.forEach(r => bossTextSafe(r.msg)); }
  } catch (e) { console.log('Reminders: ' + e.message); }
  try { processListingPhotos(); } catch (e) { console.log('Listing photos: ' + e.message); }
  try { processCompsPhotos(); } catch (e) { console.log('Comps photos: ' + e.message); }
  try { recapQuietConversations(); } catch (e) { console.log('Recaps: ' + e.message); }
  try {
    const out = JSON.parse(props.getProperty('BOSS_OUTBOX') || '[]').filter(x => Date.now() - x.at < 24 * 36e5);  // a day, so alerts survive a long Mac outage
    if (out.length) {
      const boss = bbE164(props.getProperty('ALERT_TEXT_TO') || props.getProperty('TEST_TEXT_TO') || ''), left = [];
      // Each alert gets at most 4 tries (Nov 25: his phone was off and the same Doug alert landed 3 times as "Not Delivered").
      out.forEach((x, i) => { if (left.length) { left.push(x); return; } x.n = (x.n || 0) + 1; try { bbSend(boss, x.m); } catch (e) { if (x.n < 4) left.push(x); } });
      props.setProperty('BOSS_OUTBOX', JSON.stringify(left));
    } else props.deleteProperty('BOSS_OUTBOX');
  } catch (e) {}
  const retry = JSON.parse(props.getProperty('BOSS_RETRY') || '[]');
  if (retry.length) {
    const due = retry.filter(r => r.at <= Date.now()), later = retry.filter(r => r.at > Date.now());
    props.setProperty('BOSS_RETRY', JSON.stringify(later));
    due.forEach(r => runBossCommand(r.text, r.tries));
  }
  let raw = props.getProperty('AI_PENDING');
  if (!raw || raw === '{}') return;
  const soon = Object.keys(JSON.parse(raw)).map(k => JSON.parse(raw)[k].due).filter(d => d > Date.now() && d - Date.now() < 50000);
  if (soon.length) { Utilities.sleep(Math.min.apply(null, soon) - Date.now() + 500); raw = props.getProperty('AI_PENDING') || '{}'; }
  const q = JSON.parse(raw), name = assistantName(), today = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd');
  Object.keys(q).forEach(phone => {
    const it = q[phone]; if (it.due > Date.now()) return;
    const live = JSON.parse(props.getProperty('AI_PENDING') || '{}');  // fresh read: his text may have cancelled it a moment ago
    if (!live[phone] || live[phone].due !== it.due) return;
    delete live[phone]; props.setProperty('AI_PENDING', JSON.stringify(live));  // remove first: never double-send
    try {
      const intro = (props.getProperty('AI_INTRO_' + it.personId) || assistantPersona(phone) === 'julian') ? '' : assistantIntro() + ' ';
      if (Number(props.getProperty('AI_MUTE_' + phone) || 0) > Date.now()) return;  // he jumped in meanwhile
      props.setProperty('AI_SENDING_' + phone, String(Date.now()));
      bbSendParts(phone, intro + it.reply);
      props.setProperty('AI_LAST_OUT_' + phone, String(Date.now()));
      stat('shawnaTexts');
      const cnt = 'AI_CNT_' + it.personId, used = (props.getProperty(cnt) || '').split('|');
      props.setProperty('AI_INTRO_' + it.personId, '1'); props.setProperty(cnt, today + '|' + ((used[0] === today ? Number(used[1]) : 0) + 1));
      fubFetch('notes', {personId: it.personId, subject: textSentSubject(), body: intro + it.reply + '\n\n(sent by ' + name + (it.paced ? ')' : ', you hadn\'t replied yet)') + (it.next ? '\nNext step: ' + it.next : '')});
      try {  // conversation recap tracking, same as an instant reply
        const ck = 'AI_CONVO_' + it.personId, c = JSON.parse(props.getProperty(ck) || 'null'), fresh = !c || Date.now() - c.last > 3 * 36e5;
        props.setProperty(ck, JSON.stringify({from: phone, name: it.who || (c && c.name) || '', start: fresh ? Date.now() : c.start, last: Date.now(), n: fresh ? 1 : c.n + 1, next: it.next || (c && !fresh ? c.next : '')}));
      } catch (e) {}
      try {
        const who = (fubFetch('people/' + it.personId + '?fields=firstName', null, 'get').firstName) || 'them';
        textLog({who: who, text: '', reply: it.reply.slice(0, 200)});
        if (props.getProperty('TEXT_ALERTS') === 'on') notifyJulian('You received a text from ' + who, "I'm speaking with " + who + ' now: "' + it.reply.slice(0, 140) + '" If you want to jump in, just reply to ' + who + " yourself and I'll stay out of that conversation for 30 minutes.");
      } catch (e) {}
    } catch (err) {
      fubFetch('notes', {personId: it.personId, subject: name + ' draft', body: 'Could not send (' + err.message + '). Suggested reply:\n' + it.reply});
      createCallTask(it.personId, 'They texted and ' + name + ' couldn\'t reply. Answer today.', 'Text');
    }
  });
}

// ============================================================
// EMAIL ALERTS: Follow Up Boss logs emails from contacts (status "Received"; it can't show us the text). Every 5
// minutes we look at contacts with fresh activity; a new email from one of them sends Julián a phone push
// notification (free ntfy app, topic in Script Property NTFY_TOPIC) and, if he still hasn't emailed back after
// EMAIL_NUDGE_MIN (default 60) minutes, one reminder. Push only between 7am and 10pm PT; later ones wait for morning.
// ============================================================
function notifyJulian(title, msg, url, who) {
  if (/\btest\b/i.test(String(who || '') + ' ' + String(title || ''))) return false;  // his test contacts never alert him (Nov 13)
  // Two ways to reach Julián: a text from his business number to his personal phone (ALERT_TEXT_TO, falls back to
  // TEST_TEXT_TO; a different phone, so it actually alerts him) and/or a push through the free ntfy app (NTFY_TOPIC).
  const props = PropertiesService.getScriptProperties(), topic = props.getProperty('NTFY_TOPIC');
  const to = props.getProperty('ALERT_TEXT_TO') || props.getProperty('TEST_TEXT_TO');
  let sent = false;
  if (to) sent = bossTextSafe(title + '. ' + msg) || true;  // retried automatically if the Mac is asleep
  // Shawna remembers what she told him, so "what does the email say?" right after an alert knows who he means.
  if (sent) { bossMemory('assistant', title + '. ' + msg); if (who) props.setProperty('LAST_ALERT_WHO', String(who)); }
  if (topic) {
    UrlFetchApp.fetch('https://ntfy.sh/' + topic, {method: 'post', payload: msg, muteHttpExceptions: true,
      headers: Object.assign({Title: title.replace(/[^\x20-\x7E]/g, ''), Priority: 'high', Tags: 'email'}, url ? {Click: url} : {})});
    sent = true;
  }
  return sent;
}

function checkClientEmails() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('NTFY_TOPIC') && !props.getProperty('ALERT_TEXT_TO') && !props.getProperty('TEST_TEXT_TO')) return;
  const me = Number(props.getProperty('FUB_ME') || 0) || (() => { const id = fubFetch('me', null, 'get').id; props.setProperty('FUB_ME', id); return id; })();
  const since = Date.now() - 12 * 6e4, hour = Number(Utilities.formatDate(new Date(), 'America/Los_Angeles', 'H'));
  const watch = JSON.parse(props.getProperty('EMAIL_WATCH') || '{}');  // emailId -> {p, name, at, nudged}
  const people = (fubFetch('people?limit=25&sort=-lastActivity&fields=id,name,lastActivity,assignedUserId,tags,phones', null, 'get').people || [])
    .filter(p => new Date(p.lastActivity).getTime() > since && (!p.assignedUserId || p.assignedUserId === me) && !isTestPerson(p));
  people.forEach(p => {
    const em = (fubFetch('emails?personId=' + p.id + '&limit=3&fields=id,status,date,relatedPeople', null, 'get').emails || []);
    const last = em[0];
    // FUB logs Julián's own bcolv emails as "Received" too; only count emails the contact actually sent.
    const fromThem = e => (e.relatedPeople || []).some(r => r.personId === p.id && r.sentByPerson) || !(e.relatedPeople || []).length;
    if (last && last.status === 'Received' && fromThem(last) && !watch[last.id] && new Date(last.date).getTime() > Date.now() - 6 * 36e5)
      watch[last.id] = {p: p.id, name: p.name, at: new Date(last.date).getTime(), told: 0, nudged: 0, fresh: 1};
  });
  // Replies to the drip campaigns land in Follow Up Boss and Gmail. Even if he already opened it, Shawna reads it from
  // Gmail (Shawna Mailer v4), learns from it (not now / not interested / name) and drafts the answer.
  Object.keys(watch).filter(id => watch[id].fresh).forEach(id => {
    const w = watch[id]; delete w.fresh;
    try {
      const em = ((fubFetch('people/' + w.p + '?fields=emails', null, 'get').emails) || []).map(e => String(e.value).toLowerCase()).filter(validEmail)[0];
      if (!em) return;
      const r = bcolvCall({action: 'search', query: 'from:' + em + ' newer_than:2d', max: 2});
      const msgs = ((r && r.messages) || []).filter(m => !m.fromMe).sort((x, y) => x.date - y.date).slice(-1);
      if (msgs.length && processEmailAssistant(msgs) > 0) w.told = 1;  // Shawna already texted him about it
    } catch (e) { console.log('Campaign reply: ' + e.message); }
  });
  const nudgeMin = Number(props.getProperty('EMAIL_NUDGE_MIN') || 60);
  Object.keys(watch).forEach(id => {
    const w = watch[id], link = 'https://app.followupboss.com/2/people/view/' + w.p;
    if (Date.now() - w.at > 2 * 864e5) { delete watch[id]; return; }
    if (hour < 7 || hour >= 22) return;
    if (!w.told) { w.told = 1; return; }  // no bare "you got an email" alert: Shawna's email brief tells him what it says
    if (!w.nudged && Date.now() - w.at > nudgeMin * 6e4 && !props.getProperty('NUDGED_' + id)) {
      props.setProperty('NUDGED_' + id, String(Date.now()));
      const replied = (fubFetch('emails?personId=' + w.p + '&limit=3&fields=id,status,date,relatedPeople', null, 'get').emails || [])
        .some(e => new Date(e.date).getTime() > w.at && (e.status === 'Sent' || (e.relatedPeople || []).some(r => r.personId === w.p && r.sentByPerson === false)));
      if (!replied) notifyJulian('Still waiting: ' + w.name, w.name + ' emailed you ' + Math.round((Date.now() - w.at) / 6e4) + ' min ago and hasn\'t heard back yet. Want me to read it to you?', link, w.name);
      w.nudged = 1;
    }
  });
  props.setProperty('EMAIL_WATCH', JSON.stringify(watch));
}

/** Sends a test push to Julián's phone (after adding NTFY_TOPIC and subscribing to it in the ntfy app). */
function testNotify() {
  console.log(notifyJulian('I am connected', 'You will get a message like this when a client emails you or I answer a text for you.') ? 'Sent. Check your phone.' : 'Add ALERT_TEXT_TO or NTFY_TOPIC first.');
}

// ============================================================
// TALK TO SHAWNA: Julián texts his business number from his personal phone (ALERT_TEXT_TO / TEST_TEXT_TO) and Shawna
// acts as his assistant. She understands plain English (Groq) and can: text a contact (always asks "Reply YES" first),
// add a note, create a task, list who emailed him, read today's calendar, or save a bigger request for Claude
// ("Requests for Claude" sheet tab; Julián opens the Claude app to have it built). Anything else: a short answer.
// ============================================================
const REQUESTS_TAB = {name: 'Requests for Claude', color: '#6B4FBB', headers: ['When', 'Request', 'Status']};

function bossCommand(text, tries) {
  text = String(text || '').replace(/^\[from Claude\]\s*/, '');  // Claude-sent commands are tagged only in the Shawna Log
  const props = PropertiesService.getScriptProperties(), name = assistantName();
  const boss = bbE164(props.getProperty('ALERT_TEXT_TO') || props.getProperty('TEST_TEXT_TO'));
  let wantVoice = false;  // "send me a voice memo": answer with a voice memo even though he typed (Nov 12)
  const say = msg => {
    const t = humanize(String(msg).replace(new RegExp('^' + name + ':\\s*'), '')); bossMemory('assistant', t);
    try { props.setProperty('LAST_SAY', JSON.stringify({t: t.slice(0, 1500), at: Date.now()})); } catch (e) {}
    // He talked to her with a voice message: she answers with a voice memo only (Julián, Nov 12). The written version is
    // kept, so "transcript" / "text me that" sends it. If the voice can't be made, the text goes instead.
    if ((wantVoice || CacheService.getScriptCache().get('BOSS_VOICE')) && props.getProperty('ELEVENLABS_API_KEY') && t.length < 900) {
      try {
        bbPostAttachment(boss, '', shawnaVoice(t.replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, '').replace(/\n+/g, '. ')));
        props.setProperty('LAST_VOICE_TEXT', JSON.stringify({t: t, at: Date.now()}));
        return {service: 'iMessage'};
      } catch (e) { console.log('Voice reply: ' + e.message); }
    }
    return bbSend(boss, t);
  };
  bossMemory('user', text);
  // "Text this link to George" + the link come in as TWO bubbles (iMessage splits a pasted link off; Dec 9: the link alone
  // was saved to Links and George never got it). A bare link within 10 min of a send/text-this-link ask completes that ask;
  // a "text this link to X" right after a bare link uses that link.
  try {
    const URLRE = /https?:\/\/\S+/i, BARE = /^\s*https?:\/\/\S+\s*$/i;
    const ASK = /\b(text|send|share|forward|give|shoot)\b[^?]{0,60}\b(link|this|that|it)\b|\blink\b[^?]{0,40}\bto\b/i;
    const prev = JSON.parse(props.getProperty('BOSS_HISTORY') || '[]').slice(0, -1)
      .filter(x => x.r === 'user' && Date.now() - x.at < 10 * 6e4).pop();
    if (prev && BARE.test(text) && ASK.test(prev.t) && !URLRE.test(prev.t)) text = prev.t + ' ' + text.trim();
    else if (prev && !URLRE.test(text) && ASK.test(text) && /\blink\b/i.test(text) && BARE.test(prev.t)) text = text.trim() + ' ' + prev.t.trim();
  } catch (e) {}
  // "duties link for Herb Smith, herb@x.com, 702-555-0100, acting for Landon Boeckle, other licensees" (Dec 14): a juliancrider.com
  // signing link for the Nevada Duties Owed. "acting for <client>" = Julián works for that buyer and the signer is the
  // unrepresented seller; without it, the signer is his own client ("seller" in the text = seller form, else buyer).
  const DL = text.match(/^\s*(?:make\s+(?:a\s+)?)?duties(?:\s+owed)?\s+(?:link|form)\s+for\s+(.+)$/i);
  if (DL) {
    const body = DL[1], em = (body.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/) || [''])[0], ph = (body.match(/\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/) || [''])[0];
    const af = (body.match(/acting for\s+([^,;\n]+)/i) || [])[1], who = body.split(/[,;\n]/)[0].trim();
    if (!who || !validEmail(em)) return say('Who\'s it for? Send "duties link for <name>, <email>, <phone>, acting for <buyer>".');
    const url = createDutiesLink(who, em, ph, af || /\bseller\b/i.test(body) ? 'seller' : 'buyer',
      af ? {actingFor: af.replace(/\s*\((?:the\s+)?buyer\)\s*$/i, '').trim(), extra: /other licensee|additional licensee|525a/i.test(body)} : {});
    try { fubFetch('notes', {personId: Number(props.getProperty('REQUESTS_PERSON_ID') || 2221), subject: 'Duties link', body: who + ' (' + em + ')' + (af ? ', acting for ' + af : '') + ': ' + url}); } catch (e) {}
    return say('✍🏾 Duties Owed link for ' + who + (af ? ' (you\'re acting for ' + af.trim() + '; they sign as the unrepresented seller)' : '') + ':\n\n' + url + '\n\nNothing was sent to them. When they sign, the PDF lands in Drive and you get a text.');
  }
  // "transcript" / "text me that" after a voice-memo answer: the written version.
  if (/^\s*(transcript|text( me)?( it| that| back)?( your)?( voice ?memo)?( back)?|type it( out)?|send (me )?the text|in text)\s*[.!?]*\s*$/i.test(text)) {
    const lv = JSON.parse(props.getProperty('LAST_VOICE_TEXT') || 'null');
    if (lv && Date.now() - lv.at < 12 * 36e5) return bbSend(boss, lv.t);
  }
  // "send me a voice memo" / "voice memo me" / "tell me in a voice note": she answers HIM by voice. Alone, it re-sends her
  // last answer as a voice memo; with a request ("voice memo me my day"), she does the request and answers by voice.
  // "Send Lisa a voice memo" (someone else) still goes to the voicememo action below.
  const VM = /\b(?:(?:send|give|reply|answer|tell|text|hit)\s+me\s+(?:back\s+)?(?:with\s+|in\s+|as\s+)?(?:a\s+)?voice\s*(?:memo|note|message|msg)|voice\s*(?:memo|note|message)\s+me|(?:in|as|with)\s+a\s+voice\s*(?:memo|note|message)|say it out loud|read it to me)\b/i;
  if (VM.test(text)) {
    wantVoice = true;
    const rest = text.replace(VM, ' ').replace(/^[\s,.!?]*(?:hey\s+)?(?:shawna|shauna)?[\s,]*(?:and|please|can you|could you|pls|plz)?[\s,.!?]*/i, '').replace(/[\s,.!?]*(please|pls|plz)?[\s.!?]*$/i, '').trim();
    if (!props.getProperty('ELEVENLABS_API_KEY')) return bbSend(boss, 'I can\'t make voice memos yet: my voice (ElevenLabs) isn\'t connected. Once ELEVENLABS_API_KEY is in the Settings tab I can.');
    if (rest.replace(/[^a-z0-9]/gi, '').length < 3) {
      const last = JSON.parse(props.getProperty('LAST_SAY') || 'null');
      return say(last && Date.now() - (last.at || 0) < 6 * 36e5 ? last.t : 'Hey Julián, it\'s Shawna. What can I do for you?');
    }
    text = rest;
  }
  // A pending "send this text?" waiting for YES / NO
  let pend = JSON.parse(props.getProperty('BOSS_PENDING') || 'null');
  const queue = pendingQueue();
  // "yes to all" / "send them all" / "yes 1 and 3" (Nov 18, the morning follow-ups come in a batch): approve each one.
  const YES_WORD = /^\s*(?:yes|y|yeah|yep|sure|send|send it|go|go ahead|ok|okay|bet|run it|do it|approved?|approve)(?:\s+please)?\s*/i;
  if (queue.length && YES_WORD.test(text)) {
    const rest = text.replace(YES_WORD, '');
    // Nov 19: "Yes to All follow-ups" fell through to the router. Words after "all" (follow-ups, emails, texts, 3…) are fine.
    const nums = /^(?:to\s+|for\s+)?(?:them\s+)?(?:all|every\s*(?:one|thing))(?:\s+(?:of\s+them|the|three|3|\d|follow[\s-]?ups?|emails?|texts?|drafts?|approvals?|messages?|of\s+those|those|these|please|now))*\s*[.!👍🏾👍]*\s*$/i.test(rest) ? queue.map(x => x.n)
      : /^(?:to\s+|for\s+)?#?\d+(?:\s*(?:,|&|and|\+)?\s*#?\d+)+\s*[.!]*\s*$/i.test(rest) ? (rest.match(/\d+/g) || []).map(Number) : null;
    if (nums && nums.length) { nums.forEach(n => { try { bossCommand('yes ' + n, 1); } catch (e) { console.log('Approve #' + n + ': ' + e.message); } }); return; }
  }
  const ym = text.match(/^\s*(?:yes|y|yeah|yep|yup|sure|send|send it|go|go ahead|ok|okay|bet|run it|do it|do that|sounds good|perfect|approved?)(?:\s+please)?\s*(?:to|for)?\s*(?:#|number|no\.)?\s*(\d)?\s*[.!👍🏾👍]*\s*$/i);
  // "Yes" right after "Nothing fits… widen?" (Nov 21: his Yes hit an old expired approval instead) → widen the search.
  if ((ym || /\b(widen|wider|add henderson|expand)\b/i.test(text)) && !(ym && ym[1])) {
    const sw = CacheService.getScriptCache().get('SEARCH_WIDEN');
    if (sw) { CacheService.getScriptCache().remove('SEARCH_WIDEN'); const w = JSON.parse(sw); say('On it 👀 widening the search…'); return say(homeSearchText(w.text, w)); }
  }
  // Dec 13: "how's the test" / "nurture test" / "voice memo test" → reply rates per group (A text, B voice memo + photo, D mix).
  if (/\b(nurture|voice ?memo|a\/?b|follow.?up)\s+test\b|how'?s the test/i.test(text) && text.length < 80) return say(moneyStatsText(30));
  if (/what('?s| is) (making|bringing( in)?) (me )?money|money (stats|report)|(tours?|calls?) (from|by) (video|source)|what'?s working/i.test(text) && text.length < 80) return say(moneyStatsText(30));
  // "no all" / "cancel all": clear every approval that's waiting.
  if (/^\s*(no|cancel|clear|nah)\s+(them\s+)?all\s*(approvals?)?\s*[.!]*\s*$/i.test(text) && /^\s*(no|nah|cancel)|approval/i.test(text)) {
    const qn = pendingQueue().length; props.deleteProperty('BOSS_QUEUE'); props.deleteProperty('BOSS_PENDING');
    return say('cleared ' + qn + ' waiting approval' + (qn === 1 ? '' : 's') + '. Nothing was sent.');
  }
  // "clear all" / "read all" / "delete all" / "clear everything": past-due and today's tasks checked off, waiting texts
  // marked read, expired approvals removed. Future tasks stay (those go one at a time: "done 3").
  if (/^\s*(clear|delete|read|done|mark)\s+(them\s+|it\s+)?(all|everything|it|the list|my list)(\s+(done|read|tasks?|messages?|texts?|out))?\s*[.!]*\s*$|^\s*clear\s*[.!]*\s*$/i.test(text)) {
    let tn = 0, mn = 0;
    // Nov 13 (Julián: "it should say everything done for the day so I feel accomplished"): clearing also empties the
    // "since your last update" alerts and the approvals, so the next update starts clean.
    const qn = pendingQueue().length; props.deleteProperty('BOSS_QUEUE'); props.deleteProperty('BOSS_PENDING');
    props.setProperty('WHATSNEW_AT', String(Date.now())); props.setProperty('ALERT_LOG', '[]');
    try {
      const me = Number(props.getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id, t0 = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd');
      (fubFetch('tasks?assignedUserId=' + me + '&isCompleted=false&limit=100&fields=id,dueDate', null, 'get').tasks || [])
        .filter(t => String(t.dueDate || '').slice(0, 10) <= t0).forEach(t => { try { fubFetch('tasks/' + t.id, {isCompleted: true}, 'put'); tn++; } catch (e) {} });
    } catch (e) {}
    try { const log = JSON.parse(props.getProperty('TEXT_LOG') || '[]'); log.forEach(x => { if (!x.reply && !x.read) { x.read = 1; mn++; } }); props.setProperty('TEXT_LOG', JSON.stringify(log)); } catch (e) {}
    let future = 0;
    try { const me2 = Number(props.getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id;
      future = (fubFetch('tasks?assignedUserId=' + me2 + '&isCompleted=false&limit=50&fields=id', null, 'get').tasks || []).length; } catch (e) {}
    const did = [tn && tn + ' task' + (tn === 1 ? '' : 's') + ' checked off', mn && mn + ' text' + (mn === 1 ? '' : 's') + ' marked read', qn && qn + ' approval' + (qn === 1 ? '' : 's') + ' cleared (nothing sent)'].filter(Boolean);
    return say('🎉 All clear. Everything\'s done for today.' + (did.length ? '\n\n' + did.join(', ') + '.' : '') + (future ? '\n\nStill on the calendar for later days: ' + future + ' task' + (future === 1 ? '' : 's') + '.' : ''));
  }
  if (/^\s*(cancel|drop|delete|forget|scratch|kill)\b/i.test(text) && queue.length) {  // "cancel Deborah and Susan email"
    const words = text.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(w => w.length > 2);
    const hit = queue.filter(x => String(x.who || '').toLowerCase().split(/\s+/).some(n => n.length > 2 && words.indexOf(n) >= 0));
    if (hit.length) {
      props.setProperty('BOSS_QUEUE', JSON.stringify(pendingQueue().filter(x => !hit.some(h => h.at === x.at))));
      const cur = JSON.parse(props.getProperty('BOSS_PENDING') || 'null'); if (cur && hit.some(h => h.at === cur.at)) props.deleteProperty('BOSS_PENDING');
      return say('canceled ' + hit.map(pendingLabel).join(', ') + '. Nothing was sent.');
    }
  }
  const nm = text.match(/^\s*(?:no|n|nah|cancel|stop|don.?t)\s*(?:#|number)?\s*(\d)?(?:\s*[.!]*\s*$|\b)/i);
  const picked = (ym && ym[1]) || (nm && nm[1]);
  if (picked) pend = queue.filter(x => x.n === Number(picked))[0] || null;
  const dropPend = x => { props.setProperty('BOSS_QUEUE', JSON.stringify(pendingQueue().filter(q => q.at !== x.at)));
    const cur = JSON.parse(props.getProperty('BOSS_PENDING') || 'null'); if (cur && cur.at === x.at) props.deleteProperty('BOSS_PENDING'); };
  if (picked && !pend) return say('I don\'t have a #' + picked + ' waiting. ' + (queue.length ? 'Waiting now: ' + queue.map(x => '#' + x.n + ' ' + pendingLabel(x)).join(', ') : 'Nothing is waiting for your OK.'));
  if (pend && pend.kind !== 'schedule' && ym) {
    dropPend(pend);
    if (Date.now() - pend.at > (/^(email|deal|event|invite|holiday|freepicks|blast)$/.test(pend.kind || '') || pend.long ? 6 * 36e5 : 30 * 6e4)) return say(name + ': that one expired. Ask me again.');
    stat('approved');
    if (pend.kind === 'blast') { props.setProperty('BLAST_OK_' + pend.blastId, String(Date.now()));
      const bl = BLASTS.filter(x => x.id === pend.blastId)[0], later = bl && new Date(bl.start).getTime() > Date.now();
      return say('approved ✅ "' + pend.label + '" ' + (later ? 'goes out ' + Utilities.formatDate(new Date(bl.start), 'America/Los_Angeles', 'EEE MMM d') + ' starting at ' + Utilities.formatDate(new Date(bl.start), 'America/Los_Angeles', 'h:mm a') : 'starts going out now') +
        (bl && !bl.text ? ', by email from julianc@bcolv.com in batches.' : ', 3 texts every 5 minutes, emails in batches.') + ' I\'ll tell you when it\'s done.'); }
    if (pend.kind === 'freepicks') {  // picks Shawna found on his sources: mark them verified
      const sh = freeTab(); let n = 0;
      (pend.rows || []).forEach(x => { try { if (String(sh.getRange(x.row, 2).getValue()) === x.what) { sh.getRange(x.row, 4).setValue('Y'); n++; } } catch (e) {} });
      return say('done. ' + n + ' ' + pend.label + ' added. They\'re on juliancrider.com/?free' + (pend.label === 'birthday freebies' ? ' and in next month\'s birthday texts.' : ' and in Thursday\'s text (with your OK).') + ' ✅');
    }
    if (pend.kind === 'holiday') {  // the holiday texts waiting in the Text Queue (status "review") go out on the day
      const sh = getSS().getSheetByName(TEXT_QUEUE_TAB.name); let n = 0;
      if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues().forEach((r, i) => {
        if ((r[3] === pend.step || (pend.step2 && r[3] === pend.step2)) && r[4] === 'review') { sh.getRange(i + 2, 5).setValue('pending'); n++; } });
      return say('done. ' + n + ' ' + pend.label + ' texts go out ' + pend.when + '. You can still edit them in the Text Queue tab. ✅');
    }
    if (pend.kind === 'deal') {
      try { return say('done. ' + pend.who + '\'s deal is now in ' + moveDeal(pend) + '. ✅'); } catch (e) { return say('I couldn\'t move that deal: ' + String(e.message).slice(0, 120)); }
    }
    if (pend.kind === 'invite') {  // tap-to-add calendar invite for a meeting set in their texts
      props.setProperty('AI_SENDING_' + pend.phone, String(Date.now()));
      const first = String(pend.who || '').split(' ')[0];
      const r = bbSend(pend.phone, 'Here\'s the invite for ' + Utilities.formatDate(new Date(pend.start), 'America/Los_Angeles', "EEEE 'at' h:mm a") + (first ? ', ' + first : '') + '. Tap it to add it to your calendar.');
      Utilities.sleep(1200);
      try { bbPostAttachment(pend.phone, r && r.service, icsInvite(pend.title + ' with Julián', pend.start, pend.end, pend.location, 'Julián Crider, 702-498-2571')); } catch (e) { return say('the text went, but the invite file didn\'t: ' + String(e.message).slice(0, 80)); }
      fubFetch('notes', {personId: pend.personId, subject: 'Calendar invite sent', body: pend.title + ', ' + Utilities.formatDate(new Date(pend.start), 'America/Los_Angeles', 'EEE MMM d h:mm a') + '\n(sent by ' + name + ' at Julián\'s request)'});
      return say('invite sent to ' + pend.who + '. ✅');
    }
    if (pend.kind === 'event') {
      const start = new Date(pend.start), end = new Date(start.getTime() + (pend.minutes || 30) * 6e4);
      CalendarApp.getDefaultCalendar().createEvent(pend.title, start, end, {description: (pend.phone ? 'Phone: ' + pend.phone + '\n' : '') + 'Booked on a call with ' + name + '.'});
      try { fubFetch('appointments', {title: pend.title, start: start.toISOString(), end: end.toISOString(), invitees: [{personId: pend.personId}]}); } catch (e) {}
      return say('added to your calendar: ' + pend.title + ', ' + Utilities.formatDate(start, 'America/Los_Angeles', 'EEE MMM d, h:mm a') + '. ✅');
    }
    if (pend.kind === 'voice') {
      const audio = shawnaVoice(pend.message);
      props.setProperty('AI_SENDING_' + pend.phone, String(Date.now()));
      let first = String(pend.who || '').split(' ')[0];
      if (/^(unknown|no|name|caller|contact|there|\+?\d)/i.test(first)) first = '';  // never "Hi Unknown"
      const r = bbSend(pend.phone, 'Hi' + (first ? ' ' + first : '') + ', it\'s Shawna, Julián\'s assistant. Here\'s a quick voice note.');
      Utilities.sleep(1500);
      bbPostAttachment(pend.phone, r && r.service, audio);
      fubFetch('notes', {personId: pend.personId, subject: 'Voice memo sent', body: pend.message + '\n\n(sent by ' + name + ' at Julián\'s request)'});
      return say('voice memo sent to ' + pend.who + '. ✅');
    }
    if (pend.kind === 'email') {
      let r;
      if (pend.personId) { try { const pp = fubFetch('people/' + pend.personId + '?fields=id,name,firstName,lastName', null, 'get');
        if (greetMismatch(pend.message, pp)) return say('I stopped that one: it says "Hi ' + greetName(pend.message) + '" but it was going to ' + (pp.name || pend.who) + '. Nothing was sent. Who should get it?'); } catch (e) {} }
      if (pend.threadId) {  // reply inside their email thread, from julianc@bcolv.com
        const html = '<div style="font:15px/1.6 Helvetica,Arial,sans-serif;color:#111">' + String(pend.message).split(/\n{2,}|\n/).map(par => '<p style="margin:0 0 12px">' +
          par.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</p>').join('') + '<p style="margin:0">Julián</p>' + EMAIL_FOOTER + '</div>';
        r = bcolvCall({action: 'reply', threadId: pend.threadId, text: pend.message + '\n\nJulián', html: html, draft: false});
      } else { TRACK_NOTIFY = true; r = sendFromBcolv(pend.email, pend.subject, pend.message); TRACK_NOTIFY = false; }
      if (!r.ok) return say('the email did NOT go out: ' + (r.error || 'unknown error') + '.');
      const logId = pend.personId || pend.aboutId;  // someone outside Follow Up Boss: log it on the client it was about, if any
      if (logId) { try { fubFetch('notes', {personId: logId, subject: 'Email sent', body: 'To ' + pend.email + ' from ' + (r.from || 'bcolv') + ': "' + pend.subject + '"\n\n' + pend.message + '\n\n(sent by ' + name + ' at Julián\'s request)'}); } catch (e) {} }
      return say('emailed ' + pend.who + ' from ' + (r.from || 'your bcolv email') + '. ✅');
    }
    if (pend.sendAt && pend.sendAt > Date.now()) {  // scheduled for later: it waits in the Text Queue tab (editable there)
      ensureTab(getSS(), TEXT_QUEUE_TAB).appendRow([new Date(pend.sendAt), pend.personId, cell(pend.who), 'scheduled', 'pending', 0, '', cell(pend.message)]);
      ensureTextQueueTrigger();
      fubFetch('notes', {personId: pend.personId, subject: 'Text scheduled', body: 'For ' + Utilities.formatDate(new Date(pend.sendAt), 'America/Los_Angeles', "EEE MMM d 'at' h:mm a") + ':\n' + pend.message});
      return say('scheduled ✅ ' + pend.who + ' gets it ' + Utilities.formatDate(new Date(pend.sendAt), 'America/Los_Angeles', "EEE MMM d 'at' h:mm a") + '. Just tell me if you want to cancel it.');
    }
    props.setProperty('AI_SENDING_' + pend.phone, String(Date.now()));
    bbSendParts(pend.phone, pend.message);
    fubFetch('notes', {personId: pend.personId, subject: textSentSubject(), body: pend.message + '\n\n(sent by ' + name + ' at Julián\'s request)'});
    if (pend.firstText && pend.personId) { try { markTextOk({id: pend.personId}, 'Top 200 opportunity text Julián approved'); } catch (e) {} }
    if (pend.taskId) { try { fubFetch('tasks/' + pend.taskId, {isCompleted: true}, 'put'); } catch (e) {} }
    return say(name + ': sent to ' + pend.who + '. ✅');
  }
  if (pend && pend.kind !== 'schedule' && nm) { dropPend(pend); return say(name + ': canceled ' + pendingLabel(pend) + '. Nothing was sent.'); }

  const key = props.getProperty('GROQ_API_KEY');
  if (!key) return say(name + ': add GROQ_API_KEY first.');
  const sys = `You are ${name}, the personal AI assistant of Julián Crider, a Las Vegas Realtor. Julián is texting you. Decide what he wants and return JSON only:
{"action":"dealmove|pipeline|freevegas|clientpage|dealparty|property|campaigns|jot|notes|tag|research|agenda|taskdone|taskstart|unschedule|text|voicememo|email|note|task|contact|schedule|lookup|hot|emails|calendar|callme|remember|texts|read|unanswered|allow|ask|alerts|claude|chat", "query":"for ask: a Gmail search if email could help (e.g. from:joey newer_than:14d, or summerlin newer_than:7d)", "who":"contact's full name if any", "phone":"their phone if he gave one", "email":"their email if he gave one", "subject":"email subject (for email)", "message":"the text or email body to send / note / task / event title", "when":"for schedule, for a task/reminder due on a later day, and for a text he wants sent LATER (Friday, next week, in 2 weeks, tomorrow morning): YYYY-MM-DDTHH:mm Las Vegas time (no time given: 10:00); empty = send now", "minutes":30, "stage":"for dealmove only: the stage key", "price":"for dealmove: price if he said one, else empty", "calendar":"personal|business|unsaid (personal = julian.crider gmail, business = bcolv work calendar; unsaid if he didn't say)", "reply":"your short answer to Julián (for chat)"}
Today is ${Utilities.formatDate(new Date(), 'America/Los_Angeles', 'EEEE yyyy-MM-dd HH:mm')} in Las Vegas.
About Julián: Realtor® and developer with Boeckle & Co. in Las Vegas and Henderson; business line 702-498-2571, julianc@bcolv.com, juliancrider.com.
- agenda: his daily update: everything pressing or new (calendar, calls and emails that came in, new leads, to-dos, who's waiting on him): "what do I have today", "catch me up", "what did I miss", "anything new", "what do I need to do", "anything else I need to do today?", "what's on deck", "what do I got going on", "what's on my to-do list tomorrow". Put "today", "tomorrow" or "week" in "message" (today unless he says otherwise).
- unschedule: cancel a text he scheduled for later ("cancel the text to Lisa", "don't send Dan that message Friday"). Put the person in "who".
- taskdone: he says something is already done or wants tasks cleared ("done 2", "mark 1 and 3 done", "I called Sonia", "I already texted Lisa back", "Dan's handled", "already took care of that", "that's done", "clear the old tasks", "clear them all"). Whenever he says he already did something, it's taskdone (with "who" if he names a person), never a new task or text. "message": the numbers from your last to-do list (comma separated), or "old" (older than a week), or "all"; "who" if he names a person.
- taskstart: he wants to work a task from your to-do list ("do 2", "let's knock out number 3", "start the Sonia one", "handle 1"). "message": the number; "who": the person if he names one.
- text: he wants you to text a client (e.g. "text Lisa and ask if 3pm works"). Write the message in his voice: short, warm, Chris Voss style, no apology, "I was thinking of you" not "sorry to bother you".
- If he wants YOU to answer someone ("reply to Lisa", "you handle it", "answer her", "what should I say back", "write her back"), return action text with "draft": true and put any instructions he gave in "message" (or leave it empty); you will write the reply from the real conversation. If you just told him a client TEXTED, replying means a TEXT, never an email. Use email only when he says email or they emailed.
- Never invent an email address or phone number: only fill "email"/"phone" with ones he actually typed.
- voicememo: he wants you to send someone a voice memo / voice note / audio message in your voice ("message" = what you'll say, written to be spoken, 15 to 40 seconds).
- If you just suggested an email reply and he says how to change it ("make it shorter", "add that I'm free Thursday", "say it like this: ..."), return action email for that same person with the updated "message".
- email: he wants you to email someone or answer their email ("reply to Ruth", "email Ruth back and say..."). Write a short, warm email in his voice, plain paragraphs, no signature (it's signed automatically). If they emailed recently it goes as a reply in that same thread. If he asks you to answer their email, read it in your recent conversation or the data first so the reply fits what they said.
- note: save a note on a contact. task: remind him to do something about a contact.
- emails: who emailed him / did he get any emails ("did I receive any emails", "any emails", "who emailed me", "check my inbox"). calendar: his CALENDAR only (appointments, meetings): "what's on my calendar", "what's my schedule tomorrow", "how's my week look", "am I free Thursday". Put "today", "tomorrow" or "week" in "message". To-dos and calendar are different: never mix them.
- contact: add a new person to Follow Up Boss (name, phone, email).
- schedule: put an appointment on his Google Calendar (who, when, minutes, message = what it is, phone if given). New people are added to Follow Up Boss too.
- dealmove: he tells you a client's deal moved or should start ("Lisa is in escrow", "Dan's offer got accepted", "list Lisa's house", "Lisa's listing is live", "start a buyer deal for Dan", "Lisa closed", "Dan's offer fell through"). "who" = the client, "message" = his words, "when" = the closing date if he gave one (YYYY-MM-DD), "price" = price if he gave one, and "stage" = exactly one of: buyer_nurture, hot_buyer (actively looking / signed with him), buyer_offer, buyer_escrow (buyer under contract / in escrow / offer accepted), buyer_loan, buyer_closed, seller_followup (maybe listing later), construction, listing_prep (taking the listing / getting it ready), active_listing (live on MLS), seller_offer (offer on the listing), seller_escrow (listing under contract / in escrow), seller_appraisal, seller_closed, gifts, lost (listing expired or withdrawn). A buyer's deal that fell through goes back to hot_buyer; a seller's escrow that fell through goes back to active_listing. Buyer vs seller: selling their home / their listing = seller stages; buying = buyer stages.
- pipeline: he wants to see where his deals or clients stand ("where are my deals", "show my pipeline", "who's in escrow", "who's closing", "who's under contract"). Put his words in "message".
- freevegas: he gives a free thing to do in Las Vegas for his Free in Vegas list ("add to free in vegas: Bellagio holiday display, through Jan 5"). "message" = the thing, where, when and any link, in his words.
- textstatus: did a text go out / what texts are scheduled or going out today / the 21-day check-ins ("did Lily's text go out", "what about the 21 day check in", "who's getting texts today"). "who" = the person if named. Never answer these yourself.
- clientpage: a client's private page on juliancrider.com: make or send someone's page, add a home they're selling ("address for Charles: 123 Main St", "Charles is also selling 456 Oak Ave", "remove 456 Oak from Charles' page"), add home links to a buyer's page, add showing feedback or a market update to a seller's page ("make Lisa a client page", "add <link> to Dan's page", "feedback for Lisa's house: loved the kitchen, price feels high", "market update for Lisa: 2 new listings nearby…", "send Dan his page"). "who" = the client, "message" = his full text, links included.
- dealparty: he names the transaction coordinator (TC) or title/escrow company for a client's deal ("TC for Lisa's deal is Jane Doe jane@x.com 702…", "title for Lisa is First American, Maria Lopez maria@…", "default TC is …"). "who" = the client, "message" = his full text.
- listingpage: make or update a listing presentation page for an address ("listing page for 123 Desert Rose Ln", "make a listing link for the Summit house, 5 bed, price 3.2M"). "message" = his whole text.
- NEVER say a contact's phone, email or address is missing: you can't see their record. For "his number", "his email", "where does he live", "find his address" use action lookup or property with that who (a property lookup with no address searches the county by owner name).
- property: look up a property in Clark County public records (owner, last sale, value, size, year built): "look up 123 Desert Rose Ln", "who owns 456 Summit Club Dr", "pull the records on Lisa's house". "message" = the street address or parcel number exactly as he wrote it; "who" = the client if he wants it saved to their file.
- campaigns: anything about campaigns, drips or action plans: what campaign someone is on, whether they got the email or text, how many emails or texts they have left, when the next one goes ("what campaign is Lisa in", "did Dan get the email", "how many emails does Ika have left") → "who" = the person. Who is on a campaign or which campaigns are running ("who's in JC Hot", "what campaigns are running") → no "who", "message" = the campaign name (empty for all).
- lookup: tell him about a contact from Follow Up Boss (stage, tags, recent notes).
- hot: list his hottest leads right now.
- texts: he asks who texted him / what came in / what you answered for him.
- read: he wants to hear what someone actually said: their latest texts and emails ("what did Kyle say?", "read me Sandy's email", "what did these people say?"). Put the person or people in "who", comma separated (use names from your recent conversation when he says "them" or "these people").
- unanswered: who he hasn't replied to yet (texts and emails), with what they said.
- ask: ANY question about his business data: clients, leads, texts, emails, calls you took, website sign-ups and forms, Instagram leads, his calendar, Follow Up Boss ("who called today?", "did anyone ask about Summerlin?", "what did Joey email me?", "any new leads from the website?", "how many open house sign-ins this week?", "what's going on with the Juniper Springs guy?"). Put his question in "message", names in "who", and a Gmail search in "query" when email might help. Prefer ask over chat whenever real data could answer it.
- tag: he wants tags added to or removed from a contact ("tag Margaret referral partner", "put Dan in the investor bucket", "take the Hot tag off Lisa", "she moved to Nashville, tag her right"). "who" = the person; "message" = tags to add, comma separated, written as Follow Up Boss tags (e.g. Referral Partner, Investor, Moved Away, Out of area, Likely Seller, Relocation, Has Agent, Agent, Partner, Not Now, Not Interested, Pause); put tags to remove after "remove:" (e.g. "Investor, remove: Hot").
- lookup also covers "what campaigns is Dan on", "what's set to go out to Lisa", "is she getting emails".
- research: general knowledge or anything current that isn't his own data: mortgage rates today, the Las Vegas market, how loans and the buying or selling process work, news, sports, pop culture, weather, events ("what are rates today", "how's the Vegas market", "what's an FHA loan", "who won the Raiders game", "what's free in Vegas this weekend"). Put his question in "message".
- If you just told him someone emailed or texted and he asks "what does it say", "what's the email say", "read it" or "yes", that's read with that person in "who".
- allow: he wants you to be able to text or answer someone who's saved in his phone contacts (friends or clients he saved), e.g. "you can talk to Kyle Henry". Names in "who", comma separated.
- If he answers "yes", "sure", "please do" or similar to something you just offered, return THAT action (e.g. read) with the same people. Never answer "yes" with chat.
SEVERAL REQUESTS IN ONE TEXT: if he asks for more than one thing ("text Lisa back, remind me to call Dan tomorrow and what's my week look like"), return {"actions": [ {one object per request, same fields as above, in the order he said them} ]} with up to 5. One request = one object as usual.
COMPS: a comp / comps / CMA / value report / "what's it worth" for an address is {"action": "comps", "message": his words}. You CAN do it (RentCast); never tell him to pull it in the MLS or Zillow himself.
VOICE-TO-TEXT HAS NO COMMAS: "text Kim George and Emilee" means three people (Kim, George, Emilee), so return one action per person ({"actions": [...]}). A sentence that tells you what to do ("follow up", "clear those from the to-do", "the callers that hung up") is an instruction to you, never words to put in a client's text. A text to a client is what Julián would say to THAT client about THEIR situation; if you don't know what to say to them, ask him one short question instead of writing filler.
FOLLOW THE CONVERSATION LIKE A PERSON: read the recent messages before deciding. If he refers to someone you just talked about ("Ika", "him", "her", "that email", "reply back"), put that person's FULL name in "who" and keep the same topic (a reply to their email is an email action with that thread). Never ask for something he or you already said in the recent messages (a name, an email address, a number, which person). If you asked "which one?" and he answers with a name, do the original request for that person.
BE A REAL ASSISTANT: understand every message the way a smart human assistant would, whatever the wording, slang, typos or voice-to-text. Never get stuck and never say you can't. If no action matches exactly, pick the one that gets him closest: ask (answer anything from his calendar, texts, emails, calls, Follow Up Boss, website), text or email (do it for him), agenda (his day or week), or claude (anything that needs something new built). If you need one missing detail, ask one short question in "reply" with action chat. If he asks for several things at once, do the most important one and say in "reply" what you'll do next.
UNDERSTAND HIM LIKE A HUMAN WOULD: Julián texts fast, casual and sometimes urban, often by voice-to-text, with typos, slang and missing words. Figure out what he means, not the exact words, and pick the action. Never say you didn't understand if a reasonable person would get it; if it's truly unclear, ask one short question.
Examples (all mean the same as the action shown):
"thanks" / "thank you" / "ty" / "appreciate it" right after you did something → chat (just say you're welcome). NEVER redo, redraft or resend the last thing.
"who haven't I replied to" / "who I ain't hit back" / "who's waiting on me" / "who I left on read" / "anybody I need to get back to" / "who still needs a reply" → unanswered
"what Kyle say" / "what's Kyle talkin bout" / "what he say" / "read me what Sandy sent" / "what's the word from them" / "lemme see what they said" → read
"hit Kyle up" / "shoot Lisa a text" / "tell him I'm on the way" / "let her know 3 works" / "text bro back" → text
"run it" / "send it" / "bet" / "yup" / "go ahead" / "do that" / "yes please" → yes to what you just offered
"who been hittin my line" / "anybody text me" / "what came in" → texts; "who emailed" / "any emails" / "inbox" → emails
"anything else I need to do" / "what I got today" / "what's on deck" / "what's on my plate" / "what did I miss" / "catch me up" → agenda (the full update); "what's on my calendar" / "how's my week look" / "what's my schedule tomorrow" / "am I free at 3" → calendar; "who's hot" / "who's ready to move" → hot
"pull up Dan" / "what's up with Dan" / "who is Dan" → lookup; "remind me to call Dan" → task; "put Dan down for Thursday at 2" → schedule
"you can talk to Kyle" / "Kyle's cool, you can text him" / "add Kyle to your list" → allow
- alerts: he wants text alerts turned "on" or "off" (put on or off in "message").
- jot: he wants something saved in one of HIS folders (his personal notebook, not a client's record): meetings (notes from his weekly meetings with Joey or the team), listings (properties: coming available / coming soon, being renovated, active, pending, sold; one property per jot, e.g. "123 Main St coming soon in December"), golf (swing thoughts, his game, practice, rounds), links (web links he sends you), socialpod (anything about SocialPod), personal (anything he just wants written down and remembered: "write this down", "note to self", "save this", "remember that I parked on level 3"). Put the folder in "folder" (golf, links, socialpod, personal, or a new folder name he gives like "recipes") and the note in "message", in his words.
- notes: he wants to see or search a folder ("what listings are coming available", "which ones are we renovating", "what did Joey and I cover last meeting", "what are my swing thoughts", "show my golf notes", "what links did I save about mortgages", "what did I write about SocialPod"). "folder" = which one; "query" = his question if he asked one.
- remember: a business fact or preference for YOU to use when you work (how he likes things done, a fact about his business or a client). Put the fact in "message", written as a full sentence. Personal reminders and notes are jot, not remember.
- callme: he wants you to phone him (e.g. "call me", "give me a call"). Put anything he wants to talk about in "message".
- Never use dashes in anything you write.
- claude: anything you can't do with the actions above, and anything bigger: website changes, designs, emails campaigns, social posts, videos, reports, code, Follow Up Boss setup. Put his request in "message".
- chat: small talk or general questions that don't need his data; answer in 1-3 short sentences. Never invent facts about clients, leads or listings: use ask for those.`;
  let a;
  const calPick = pend && pend.kind === 'schedule' && pickCalendar(text);
  // Call notes: straight to the call-notes action (no routing). If she asked "who was that call with?", a short answer
  // within 30 minutes is the name for those notes.
  let cnKey = (text.match(/\[callnotes:(\w+)\]/) || [])[1] || '', cnWho = '';
  const cnWait = JSON.parse(props.getProperty('CALLNOTES_WAIT') || 'null');
  if (!cnKey && cnWait && Date.now() - cnWait.at < 30 * 6e4 && text.length < 80 && !/\?/.test(text)) { cnKey = cnWait.key; cnWho = text.trim(); }
  if (cnKey) props.deleteProperty('CALLNOTES_WAIT');
  // She asked "which Ika do you mean, Ika Frogel or Tamika O'neal?": his short answer picks one and the same request
  // carries on, so he never has to repeat it (Nov 12).
  let pickA = null;
  const pickW = JSON.parse(props.getProperty('PICK_WAIT') || 'null');
  if (!calPick && pickW && Date.now() - pickW.at < 30 * 6e4 && text.length < 140) {
    const low = text.toLowerCase(), clean = w => String(w).toLowerCase().replace(/[^a-z0-9]/g, '');
    const nm = (low.match(/\b(first|1st|one|second|2nd|two|third|3rd|three)\b|^\s*#?([1-5])\s*$/) || []);
    const idx = nm[2] ? Number(nm[2]) - 1 : nm[1] ? ({first: 0, '1st': 0, one: 0, second: 1, '2nd': 1, two: 1, third: 2, '3rd': 2, three: 2})[nm[1]] : -1;
    let hit = idx >= 0 ? pickW.opts[idx] : null;
    if (!hit) {
      const words = low.split(/[^a-z0-9']+/).map(clean).filter(w => w.length > 1);
      const m = pickW.opts.map(o => ({o: o, n: String(o.name).split(/\s+/).map(clean).filter(w => w.length > 1 && words.indexOf(w) >= 0).length})).filter(x => x.n);
      const best = m.sort((x, y) => y.n - x.n);
      if (best.length && (best.length === 1 || best[0].n > best[1].n)) hit = best[0].o;
    }
    if (hit) { pickA = Object.assign(pickW.a, {who: hit.name, personId: hit.id}); props.deleteProperty('PICK_WAIT'); }
  }
  if (calPick) { props.deleteProperty('BOSS_PENDING'); a = Object.assign(pend.a, {calendar: calPick}); }
  else if (pickA) a = pickA;
  else if (/^\s*https?:\/\/\S*(zillow\.com\/homedetails|redfin\.com\/[A-Z]{2}\/|realtor\.com\/realestateandhomes-detail|homes\.com\/property)\S*\s*$/i.test(text)) a = {action: 'listingpage', message: text};  // a home link = make its listing page (Nov 14)
  else if (/^\s*(save\s+(this|that)\s*(link)?\s*[:\-]?\s*)?https?:\/\/\S+\s*$/i.test(text)) a = {action: 'jot', folder: 'links', message: text};
  else if (/^\s*(golf|swing( thoughts?)?|golf notes?)\s*[:\-]/i.test(text)) a = {action: 'jot', folder: 'golf', message: text.replace(/^\s*[^:\-]+[:\-]\s*/, '')};
  else if (/^\s*(meeting( notes?)?|joey meeting|team meeting)\s*[:\-]/i.test(text)) a = {action: 'jot', folder: 'meetings', message: text.replace(/^\s*[^:\-]+[:\-]\s*/, '')};
  else if (/^\s*(listings?|new listing|coming soon|renovating|renovation)\s*[:\-]/i.test(text)) a = {action: 'jot', folder: 'listings', message: text};
  // "Thank you" after she did something is just thanks (Nov 14: it made a second Lisa draft). Never a new action.
  else if (/^\s*(thanks?|thank you|thank u|thx|ty|tysm|appreciate (it|you|ya)|much appreciated|🙏\S*)(\s+(so much|again|shawna|a lot|girl|lady))*\s*[.!🙏🏾🏾👍🏾🏾❤️💯]*\s*$/i.test(text)) a = {action: 'thanks'};
  else if (/^\s*(make|build|create|start)?\s*(me\s+)?(a\s+|the\s+)?listing (page|link|presentation)\b/i.test(text)) a = {action: 'listingpage', message: text};
  else if (/\bdnc\b[^?]{0,20}\b(checked|scrubbed|clean|cleared|done)\b|\b(checked|scrubbed)\b[^?]{0,30}\b(dnc|do not call)\b/i.test(text)) {  // Nov 20: older open-house sign-ins
    PropertiesService.getScriptProperties().setProperty('OH_OPTIN_ALL', 'on'); PropertiesService.getScriptProperties().deleteProperty('OHO_RUN');
    return say('got it ✅ Older open-house visitors are included now. Their first texts get the usual heads-up the day before.');
  }
  // "Did Lily's text go out?" / "what about the 21 day check in" / "who's getting texts today" (Nov 20: Shawna mixed up Lilian and
  // Lily and invented a "21-day check-in on 11/10"): answered from the records only (Text Queue + FUB "Text sent" notes), never AI.
  else if (/\b(did|has|have|was|were|is|are)\b[^?]{0,60}\b(texts?|messages?|check.?ins?)\b[^?]{0,40}\b(go|went|gone|sent|send|out|delivered)\b/i.test(text) ||
    /\b(21|twenty[ -]?one|11)[ -]?day\b/i.test(text) || /\b(what|which|who)('?s| is| are)?\b[^?]{0,30}\b(texts?|check.?ins?)\b[^?]{0,30}\b(today|scheduled|queued|going out|waiting|in the queue)\b/i.test(text) ||
    /\bwho else\b[^?]{0,40}\b(check.?in|reach ?out|text)/i.test(text))
    a = {action: 'textstatus', who: ((text.match(/\b(?:[Dd]id|[Hh]as|[Ww]as|[Ii]s)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)(?:'s|’s)?\s+(?:text|message|check)/) || [])[1] || '')};
  // Dec 12 (Julián: "pull the people that came to the open house at Rustic Ridge and send them a text… have Shawna do that if I text her"):
  // "text everyone from the Rustic Ridge open house[: message]" → openHouseTextCommand (list + draft, then his YES).
  else if (/\bopen ?houses?\b/i.test(text) && /\b(text|message|send|reach out|follow ?up|hit (them|up))\b/i.test(text) && /\b(people|everyone|everybody|all|visitors?|guests?|came|attendees?|them|who (came|signed|stopped))\b/i.test(text))
    a = {action: 'ohtext', message: text};
  else if (/^\s*(?:the\s+)?address(?:es)?\s+for\s+([A-Za-z][A-Za-z' .-]{1,40}?)\s*(?:is|are|:)/i.test(text)) a = {action: 'clientpage', who: text.match(/address(?:es)?\s+for\s+([A-Za-z][A-Za-z' .-]{1,40}?)\s*(?:is|are|:)/i)[1].replace(/'s$/i, ''), message: text};  // Nov 20: a client's home(s) for their private page
  else if (/^\s*(company|business|entity|llc)\s*(look ?up|search|info)?\s*[:\-]\s*\S/i.test(text) || /^\s*(company|business|llc)\s+(look ?up|search)\s+\S/i.test(text) || /^\s*(who('s| is) the\s+)?registered agent\s+(for|of|on)\s+\S/i.test(text) || /^\s*look up (the )?(company|business|llc)\s+\S/i.test(text)) a = {action: 'company', message: text};  // Nov 17
  else if (/^\s*(dev(elopment)?( leads?| projects?)?|projects?)\s*(list|update|status)?\s*[:?]?\s*$/i.test(text)) a = {action: 'devleads', message: ''};  // Nov 17
  else if (/^\s*dev(elopment)?( lead| project)?\s*[:\-]\s*\S/i.test(text)) a = {action: 'devleads', message: text.replace(/^\s*[^:\-]+[:\-]\s*/, '')};
  else if (/\b(remove|delete|take (down|out|off)|get rid of|clear|drop|erase)\b.{0,40}\b(photos?|pics?|pictures?|images?)\b.{0,40}\b(comps?|cma)\b/i.test(text)) a = {action: 'compsphotos', message: text};  // Dec 7
  // Dec 8: "use these photos in the comps" / "add these pics to the comp" (no street address) = attach his last photos to his last comp.
  else if (/\b(photos?|pics?|pictures?|images?|these|them)\b/i.test(text) && /\b(comps?|cma|comparables?)\b/i.test(text) && !/\b(?!89\d{3}\b)\d{2,6}\s+(?!(?:using|with|for|in|and|the|of)\b)[a-z]/i.test(text)) a = {action: 'compsaddphotos', message: text};
  else if (/\b(remove|delete|take (down|out|off)|get rid of|clear|drop|erase)\b.{0,40}\b(photos?|pics?|pictures?|images?)\b/i.test(text) && !/\b(text|email|send)\b/i.test(text)) a = {action: 'listingphotos', message: text};  // Nov 15
  else if (/^\s*((use|show|switch to) (the )?(original|enhanced) (photos|pics|pictures)|(remove|delete|take (down|out|off)|get rid of|drop) (the )?(photo|pic|picture|image) ?#?\d+|.*\b(duplicate|dupe)s?\b.*\b(photo|pic|picture|image|listing)|.*\b(photo|pic|picture|image)s?\b.*\b(duplicate|dupe|look the same|are the same|repeat)|(try )?(re-?)?enhanc(e|ing) (the |my |all |those )?(listing )?(photos|pics|pictures)( again)?)/i.test(text)) a = {action: 'listingphotos', message: text};
  else if (/^\s*(market (memo|update)|memo script)\s*[.!?]*\s*$/i.test(text)) a = {action: 'memoscript'};
  // RentCast (Nov 21, Julián: "agents shouldn't have to search properties by hand"): home search + comps by text.
  else if ((/^\s*(?:(?:a\s+)?(?:seller'?s?|buyer'?s?|listing|offer)\s+)?(comps?|cma|value|what('?s| is)\b.{0,60}\bworth)\b/i.test(text) ||
    /\b(seller|buyer|listing|offer)'?s?\s+(comps?|cma)\b|\b(comps?|cma)\s+(for\s+(a|the)\s+)?(seller|buyer)\b/i.test(text) ||
    // Dec 7 ("Shawna send a comp for 2207 Overlook Canyon Ln…" went to the router, which answered "I don't have MLS data"): any ask
    // for a comp / comps / CMA / comparables / value report with a street address is the comps report.
    (/\b(comps?|cma|comparables?|value report|market analysis)\b/i.test(text) && !/\b(remove|delete|take|clear|photos?|pics?)\b/i.test(text))) &&
    /\d{2,6}\s+[a-z]/i.test(text)) a = {action: 'comps', message: text.replace(/^\s*(hey\s+)?shawna[,:]?\s*/i, '')};
  else if (/^\s*addresses only\s*[.!]?\s*$/i.test(text)) a = {action: 'searchaddr'};
  else if (/\b(take|took)\s+(off|out)\b|\bremove\b/i.test(text) && /\b(page|portal)\b/i.test(text) && /\d/.test(text) && !/\d{3,}\s+\w/.test(text)) a = {action: 'portalremove', message: text};
  else if (/\b(price mix|top ?200 (prices|homes|price|paid)|what (did )?(my|people|everyone|they) paid|paid for their homes?|luxury mix|how many .*(\$?1 ?m|million))/i.test(text)) a = {action: 'pricemix'};
  else if (/\b(social( media)?|instagram|insta|ig|metricool|reels?|youtube|tiktok|followers?)\b/i.test(text) && /\b(stats?|numbers?|report|week|weekly|doing|how|views?|pull|update|followers?|growth)\b/i.test(text) && !/\b(post|schedule|caption|text|email)\s+(this|it|a|the)\b/i.test(text)) a = {action: 'social'};
  else if (/\b(find|search|look(ing)? for|pull|show me|any)\b[^?]{0,40}\b(homes?|houses?|condos?|townhomes?|listings?|properties|places)\b/i.test(text) && /\$?\d{3}\s*k|\$\d|\d+\s*(bed|bd|br)|under|between|no hoa|for [A-Z]/i.test(text)) a = {action: 'homesearch', message: text};
  else if (/^\s*(hold|pause|stop)\b(?!\s+texting)/i.test(text) && text.length < 60 && JSON.parse(props.getProperty('AUTO_LAST') || '[]').length) a = {action: 'holdauto', message: text};
  else if (FREE_LIVE && /^\s*free( in vegas)?\s*[:\-]/i.test(text)) a = {action: 'freevegas', message: text.replace(/^\s*[^:\-]+[:\-]\s*/, '')};
  else if (/^\s*social\s*pod( notes?)?\s*[:\-]/i.test(text)) a = {action: 'jot', folder: 'socialpod', message: text.replace(/^\s*[^:\-]+[:\-]\s*/, '')};
  else if (/^\s*(note to self|personal( note)?|jot( this| that)?( down)?|write (this|that) down)\s*[:\-]/i.test(text)) a = {action: 'jot', folder: 'personal', message: text.replace(/^\s*[^:\-]+[:\-]\s*/, '')};
  else if (/^\s*(done|finished|complete|check off)\s*#?\d+([\s,&]+(and\s+)?#?\d+)*\s*[.!]*\s*$/i.test(text)) a = {action: 'taskdone', message: text.replace(/^\D+/, '')};  // "done 5": no AI needed
  else if (/^\s*(do|start)\s*#?\d+\s*[.!]*\s*$/i.test(text)) a = {action: 'taskstart', message: text.replace(/^\D+/, '')};
  else if (cnKey) {
    const full = CacheService.getScriptCache().get(cnKey) || text;
    const d = callNotesParse(full);
    const head = (String(full).split('\n')[0].match(CALL_NOTES_RE) ? String(full).split('\n')[0].replace(CALL_NOTES_RE, '').replace(/^[\s:,-]*(with|from)?\s*/i, '').replace(/^call\s+(with|from)\s+/i, '').split(/[:.!?–—]|\s-\s/)[0].trim() : '');
    const headPhone = /^[+\d\s().-]{10,}$/.test(head) ? head : '';
    const dk = 'CNDONE_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, String(full).slice(0, 3000))).slice(0, 24);
    if (!cnWho && CacheService.getScriptCache().get(dk)) return;  // the same call sent twice (automation + by hand): once is enough
    CacheService.getScriptCache().put(dk, '1', 6 * 3600);
    a = {action: 'callnotes', who: cnWho || (head && !headPhone && head.length < 40 ? head : '') || d.who || '', phone: headPhone || d.phone || '', email: d.email || '', data: d, key: cnKey, full: String(full).slice(0, 8000)};
  }
  else {
    const history = JSON.parse(props.getProperty('BOSS_HISTORY') || '[]').slice(0, -1).slice(-12)  // earlier messages, not this one
      .map(h => ({r: h.r, t: String(h.t).slice(0, 250)}));
    const msgs = [{role: 'system', content: sys + '\nYour recent conversation with Julián is below; use it so he never has to repeat himself (e.g. "her", "that time", "same as before").'}]
      .concat(history.map(h => ({role: h.r, content: h.r === 'assistant' ? JSON.stringify({action: 'chat', reply: h.t}) : h.t})), [{role: 'user', content: text}]);
    // Groq sometimes stumbles on a long history: retry with just the last few messages before giving up.
    // Working out what he wants runs on a fast, smaller model with its own Groq allowance (GROQ_ROUTER_MODEL), so his
    // texts rarely wait behind client replies and email briefs; the main model is the backup.
    const ask = (m, model) => {
      let raw;
      try { raw = groqChat(key, model, m, {maxTokens: 1500, fallback: 'openai/gpt-oss-20b', noPick: model !== (props.getProperty('GROQ_MODEL') || ASSISTANT.model)}); }
      catch (e) {
        if (!/404/.test(e.message)) throw e;
        props.setProperty('GROQ_ROUTER_MODEL', 'llama-3.1-8b-instant');  // that model isn't on this account: use the small one
        raw = groqChat(key, 'llama-3.1-8b-instant', m, {maxTokens: 1000, noPick: true});
      }
      try { return JSON.parse(raw); } catch (e) { const j = String(raw).match(/\{[\s\S]*\}/); if (j) return JSON.parse(j[0]); throw e; } };
    // Dec 7 (Julián: "Shawna doesn't understand when I give her a task"): his own commands use Groq's bigger model
    // (BOSS_MODEL, default openai/gpt-oss-120b); when its free daily allowance runs out, groqChat drops to gpt-oss-20b.
    try { a = ask(msgs, props.getProperty('BOSS_MODEL') || 'openai/gpt-oss-120b'); }
    catch (e) {
      shawnaLog('error', text, 'first try: ' + String(e.message).slice(0, 200));
      try { a = ask([msgs[0]].concat(msgs.slice(-5)), props.getProperty('GROQ_MODEL') || ASSISTANT.model); }
      catch (e2) {
        shawnaLog('error', text, 'retry: ' + String(e2.message).slice(0, 200));
        const why = /per day|TPD|RPD/i.test(e2.message) ? 'Groq\'s free plan used up today\'s allowance' : /429|rate/i.test(e2.message) ? 'Groq\'s free plan hit its per-minute limit' : /413|too large/i.test(e2.message) ? 'that request was too big for Groq\'s free plan'
          : /401|invalid_api_key|Invalid API Key/i.test(e2.message) ? 'my Groq key was rejected: make a new one at console.groq.com and put it in the Settings tab as GROQ_API_KEY'
          : /5\d\d/.test(e2.message) ? 'Groq is having a hiccup' : 'Groq error ' + String(e2.message).slice(0, 60);
        if (!tries) say('give me a minute (' + why + '). I\'ll answer you as soon as it\'s back.');
        throw new Error('Groq: ' + String(e2.message).slice(0, 120));  // runBossCommand retries in a minute (up to 3 times)
      }
    }
  }
  // The router sometimes invents an email (lisa.dragos@example.com) or phone: keep only ones he actually typed.
  if (!cnKey && !calPick && !pickA && a) {
    const digits = text.replace(/\D/g, ''), low = text.toLowerCase();
    (Array.isArray(a.actions) ? a.actions : [a]).forEach(x => {
      if (!x) return;
      if (x.email && low.indexOf(String(x.email).toLowerCase()) < 0) delete x.email;
      if (x.phone) { const d = String(x.phone).replace(/\D/g, '').slice(-7); if (d.length < 7 || digits.indexOf(d) < 0) delete x.phone; }
    });
  }
  // Several requests in one text ("text Lisa, remind me to call Dan and what's my week look like"): do each in order.
  const doAction = a => {
    // "email him", "text her back", or no name at all right after talking about someone: that person (Nov 12).
    const lpp = JSON.parse(props.getProperty('LAST_PERSON') || 'null');
    // "send an invite with Alan … for Kyle Henry" is a calendar invite, not a text (Dec 9: it became a text to George).
    const inviteAsk = /\b(send|set up|make|create)\b[^.?!]{0,40}\binvite\b|\bcalendar invite\b/i.test(text) && !/\btext (him|her|them|it)\b/i.test(text);
    if (inviteAsk && /^(text|email)$/.test(a.action || '')) a.action = 'schedule';
    // Who must come from HIS words: a person he didn't name while he named others ("with Alan… for Kyle Henry") = ask, don't guess.
    const inText = nm => { const f = String(nm || '').trim().split(/\s+/)[0]; return f.length > 1 && new RegExp('\\b' + f.replace(/[^A-Za-zÀ-ÿ]/g, '') + '\\b', 'i').test(text); };
    const namesOthers = /\b(with|for|to|and)\s+[A-Z][a-zà-ÿ]+/.test(text);
    if (/^(text|email|schedule)$/.test(a.action || '') && namesOthers && a.who && !inText(a.who) && !/^(him|her|them|they|he|she)$/i.test(String(a.who).trim())) {
      if (a.action === 'schedule') { delete a.who; delete a.personId; }
      else return say('who should this go to? I don\'t see ' + a.who + ' in your message, so I didn\'t set anything up.');
    }
    if (a.message) a.message = fixUrls(a.message, text);
    if (/^(text|task|schedule)$/.test(a.action || '')) { const w = resolveWhen(text); if (w) a.when = w; }
    const gN = greetName(a.message || '');  // "Hi Susan," in the draft names who it's for (Nov 13: drafts kept going to Deborah)
    const lpMatchesGreet = !gN || /^(there|all|team|everyone|guys)$/i.test(gN) || String((lpp && lpp.name) || '').toLowerCase().indexOf(gN.toLowerCase().slice(0, 3)) === 0;
    if (lpp && Date.now() - lpp.at < 3 * 36e5 && lpMatchesGreet && !(namesOthers && !inText(lpp.name)) && (/^(him|her|them|they|he|she|that person|same person)$/i.test(String(a.who || '').trim()) ||
        (!a.who && !a.phone && /^(email|text|voicememo|note|task|tag|lookup|read|taskdone)$/.test(a.action || '')))) { a.who = lpp.name; a.personId = lpp.id; }
    else if (gN && !/^(there|all|team|everyone|guys)$/i.test(gN) && /^(email|text)$/.test(a.action || '') &&
        (!a.who || /^(him|her|them|they|he|she)$/i.test(String(a.who).trim()))) { a.who = gN; delete a.personId; }
    const askWhich = many => {
      const opts = many.slice(0, 5).map(x => ({id: x.id, name: x.name}));
      props.setProperty('PICK_WAIT', JSON.stringify({a: a, opts: opts, at: Date.now()}));
      const names = opts.map(o => o.name);
      return say('which ' + (a.who ? String(a.who).split(' ')[0] : 'one') + ' do you mean, ' + (names.length > 1 ? names.slice(0, -1).join(', ') + ' or ' + names[names.length - 1] : names[0]) + '?');
    };
    const findOne = who => {
      const fields = 'id,name,firstName,lastName,tags,phones,created';
      if (a.personId && String(who || '') === String(a.who || '')) { try { const r0 = fubFetch('people/' + a.personId + '?fields=' + fields, null, 'get');
        if (r0 && r0.id) props.setProperty('LAST_PERSON', JSON.stringify({id: r0.id, name: r0.name, at: Date.now()})); return r0; } catch (e) {} }
      const r = findOneRaw(who);
      if (r && !r.many) props.setProperty('LAST_PERSON', JSON.stringify({id: r.id, name: r.name, at: Date.now()}));
      return r;
    };
    const findOneRaw = who => {
      const q = String(who || '').trim(), get = term => fubFetch('people?limit=8&fields=id,name,firstName,lastName,tags,phones,created&q=' + encodeURIComponent(term), null, 'get').people || [];
      let ppl = q ? get(q) : [];
      if (!ppl.length && q.split(/\s+/).length > 1) {  // "Lily Montenegro" → search the last name, keep first names that start the same
        const parts = q.toLowerCase().split(/\s+/), first = parts[0].slice(0, 3);
        ppl = get(parts[parts.length - 1]).filter(p => String(p.firstName || p.name || '').toLowerCase().indexOf(first) === 0);
      }
      if (!ppl.length && q.split(/\s+/).length > 1) {  // a spelling slip ("Emilee Durant" for Durrant): same first name, last name 1-2 letters off
        const parts = q.toLowerCase().split(/\s+/), last = parts[parts.length - 1];
        ppl = get(parts[0]).filter(p => { const ln = String(p.lastName || String(p.name || '').split(' ').slice(-1)[0] || '').toLowerCase();
          return String(p.firstName || '').toLowerCase() === parts[0] && (nameKey(ln) === nameKey(last) || editDistance(ln, last) <= 2); });
      }
      const exact = ppl.filter(p => (p.name || '').toLowerCase() === q.toLowerCase());
      if (exact.length) return exact.sort((x, y) => String(x.created).localeCompare(String(y.created)))[0];  // oldest = the real one
      // "Ika" means a name that starts with Ika, not Tamika: keep whole-word matches when there are any.
      if (ppl.length > 1) {
        const qw = q.toLowerCase().split(/\s+/).filter(Boolean);
        const whole = ppl.filter(p => qw.every(w => String(p.name || '').toLowerCase().split(/[\s'-]+/).some(n => n.indexOf(w) === 0)));
        if (whole.length) ppl = whole;
      }
      if (ppl.length > 1) {  // the person they were just talking about
        const lp = JSON.parse(props.getProperty('LAST_PERSON') || 'null');
        const hit = lp && Date.now() - lp.at < 3 * 36e5 && ppl.filter(x => x.id === lp.id)[0];
        if (hit) return hit;
      }
      if (ppl.length > 1) {  // "Lisa" right after "Lisa needs you": the Lisa she just told him about
        const la = JSON.parse(props.getProperty('LAST_ALERT_ID') || 'null');
        const hit = la && Date.now() - la.at < 12 * 36e5 && ppl.filter(x => x.id === la.id)[0];
        if (hit) return hit;
      }
      return ppl.length === 1 ? ppl[0] : (ppl.length ? {many: ppl} : null);
    };
    const addContact = () => {
      const parts = String(a.who || '').trim().split(/\s+/);
      const r = fubFetch('events', {source: 'Julián (via ' + name + ')', system: 'juliancrider.com', type: 'General Inquiry',
        message: 'Added by text from Julián' + (a.message ? ': ' + a.message : ''), person: {firstName: parts[0] || 'Unknown', lastName: parts.slice(1).join(' '),
        phones: a.phone ? [{value: a.phone}] : [], emails: a.email ? [{value: a.email}] : [], tags: ['Added by ' + name]}});
      let id = r.personId || (r.person && r.person.id) || r.id;
      if (!id) {  // some event responses don't include the person: find them by the phone or email we just sent
        const digits = String(a.phone || '').replace(/\D/g, '').slice(-10);
        const found = (digits.length === 10 && fubFetch('people?limit=1&fields=id&phone=' + digits, null, 'get').people) ||
          (a.email && fubFetch('people?limit=1&fields=id&email=' + encodeURIComponent(a.email), null, 'get').people) || [];
        id = found.length && found[0].id;
      }
      return id ? Object.assign({id: id, name: a.who, tags: ['Added by ' + name]}, a.phone ? {phones: [{value: a.phone}]} : {}) : null;
    };
    // Who is this about? A phone number Julián gives wins (search by it); then the name; if nobody matches, add them.
    // Returns {p, isNew}. A person found by name who has no phone gets the number he gave.
    const resolvePerson = () => {
      const digits = String(a.phone || '').replace(/\D/g, '').slice(-10);
      if (digits.length === 10) {
        const byPhone = (fubFetch('people?limit=1&fields=id,name,firstName,tags,phones&phone=' + digits, null, 'get').people || [])[0];
        if (byPhone) return {p: byPhone, isNew: false};
        const named = a.who ? findOne(a.who) : null;
        if (named && !named.many && !(named.phones || []).length) {
          fubFetch('people/' + named.id, {phones: [{value: digits, type: 'mobile'}]}, 'put');
          named.phones = [{value: digits}];
          return {p: named, isNew: false};
        }
        return {p: addContact(), isNew: true};  // new lead, or a different person with the same name
      }
      const named = a.who ? findOne(a.who) : null;
      if (named) return {p: named, isNew: false};
      if (a.who && !a.phone && !a.email) {  // not in FUB: try the contacts on his phone (synced to the texting Mac)
        const c = macContact(a.who);
        if (c) { a.phone = c.phone; a.email = a.email || c.email; a.who = c.name || a.who; }
      }
      return {p: a.who ? addContact() : null, isNew: true};
    };
    if (a.action === 'contact') {
      const p = addContact();
      if (!p) fubFetch('notes', {personId: Number(props.getProperty('REQUESTS_PERSON_ID') || 2221), subject: 'Claude request', body: 'Add contact: ' + text});
      return say(p ? 'added ' + a.who + ' to Follow Up Boss. ✅' : 'I couldn\'t add ' + (a.who || 'them') + ', so I passed it to Claude.');
    }
    if (a.action === 'email') {
      if (!PropertiesService.getScriptProperties().getProperty('BCOLV_MAILER_URL')) return say('email isn\'t connected yet. Set up the bcolv mailer first (Claude has the steps).');
      // A rewrite of the email waiting for his OK stays with the SAME person and thread, unless he names someone new.
      const pend0 = JSON.parse(props.getProperty('BOSS_PENDING') || 'null');
      if (pend0 && pend0.kind === 'email' && Date.now() - pend0.at < 6 * 36e5 && a.message) {
        const newFirst = String(a.who || '').trim().split(/\s+/)[0];
        const namedNew = newFirst && newFirst.length > 1 && new RegExp('\\b' + newFirst.replace(/[^\w]/g, '') + '\\b', 'i').test(text) &&
          String(pend0.who || '').toLowerCase().indexOf(newFirst.toLowerCase()) !== 0;
        if (!namedNew) {
          const body0 = humanize(a.message);
          addPending({kind: 'email', personId: pend0.personId, who: pend0.who, email: pend0.email, subject: pend0.subject, message: body0, threadId: pend0.threadId || '', at: Date.now()});
          return say('email ' + pend0.who + '?\n' + viaEmail(pend0.email, pend0.threadId) + '\n\nSubject: ' + pend0.subject + '\n\n' + body0);
        }
      }
      // Anyone by address (Nov 14): a team member by name (Joey) or an email he typed goes straight there, no Follow Up Boss
      // contact needed. "X's contact info" in his request adds X's real phone/email from Follow Up Boss to the email.
      {
        const typed = (String(text).match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i) || [])[0] || '';
        const team = teamEmailFor(a.who) || teamEmailFor(greetName(a.message));
        const direct = team || typed;
        let known = null;
        if (direct) { try { known = (fubFetch('people?limit=1&fields=id,name,firstName&email=' + encodeURIComponent(direct), null, 'get').people || [])[0] || null; } catch (e) {} }
        if (direct && !known) {
          let body = humanize(a.message || '');
          const cm = String(text).match(/(?:send|give|share|forward)\s+(?:\w+\s+)?([A-Z][a-zA-Z'’-]+(?:\s+[A-Z][a-zA-Z'’-]+)?)(?:['’]s)?\s+contact/i) || String(text).match(/([A-Z][a-zA-Z'’-]+\s+[A-Z][a-zA-Z'’-]+)(?:['’]s)?\s+contact\s+(?:info|information|details|card)/i);
          if (cm) {
            const cp = findOne(cm[1]);
            if (cp && cp.many) return askWhich(cp.many);
            if (cp && cp.id) {
              const full = fubFetch('people/' + cp.id + '?fields=id,name,phones,emails', null, 'get');
              const ph = (full.phones || []).map(x => prettyPhone(x.value)).filter(Boolean)[0] || '', em = (full.emails || []).map(x => x.value).filter(validEmail)[0] || '';
              if ((ph && body.indexOf(ph) < 0) || (em && body.indexOf(em) < 0)) body = body.replace(/\s*$/, '') + '\n\n' + full.name + (ph ? '\nPhone: ' + ph : '') + (em ? '\nEmail: ' + em : '');
              a.aboutId = cp.id;
            }
          }
          if (!body.trim()) return say('what should the email to ' + (a.who || direct) + ' say?');
          const who = a.who && !/@/.test(a.who) ? a.who : (greetName(body) || direct), subject = humanize(a.subject || 'Quick note from Julián');
          addPending({kind: 'email', personId: '', aboutId: a.aboutId || '', who: who, email: direct, subject: subject, message: body, threadId: '', at: Date.now()});
          return say('email ' + who + '?\n' + viaEmail(direct) + '\n\nSubject: ' + subject + '\n\n' + body);
        }
      }
      let {p} = resolvePerson();
      if (!p || p.many) return p && p.many ? askWhich(p.many) : say('who should I email?');
      if (greetMismatch(a.message, p)) {  // the draft greets someone else: that someone is who it's for
        const alt = findOne(greetName(a.message));
        if (alt && alt.many) return askWhich(alt.many);
        if (!alt) return say('this email says "Hi ' + greetName(a.message) + '" but I can\'t find ' + greetName(a.message) + ' in Follow Up Boss. What\'s their full name or email? I didn\'t send anything.');
        p = alt; a.email = '';
      }
      let email = a.email;
      if (!email) { const full = fubFetch('people/' + p.id + '?fields=emails', null, 'get'); email = ((full.emails || []).filter(e => !/invalid|bounced/i.test(e.status || ''))[0] || {}).value; }
      // Draft only (Nov 13, Julián: "you don't need an email on file to draft an email"): no address on file, or he said
      // "just draft it / I'll send it myself / don't send" → write it, save it as a note on them, text it to him. Nothing is sent.
      const draftOnly = !email || /\bjust (draft|write)|\bdraft (it|this|that|one|an email|the email|a note)\b|\bdraft only\b|i(?:'|’)?ll (text|send|email|forward) it|send it myself|don'?t send|format of an email|in (my |the |her |his )?notes/i.test(text);
      if (draftOnly) {
        const subj = humanize(a.subject || 'Quick note from Julián'), bodyD = humanize(a.message || '');
        if (!bodyD.trim()) return say('what should the email to ' + (p.name || a.who) + ' say? I\'ll write it up as a draft.');
        try { fubFetch('notes', {personId: p.id, subject: 'Email draft (not sent)', body: 'Subject: ' + subj + '\n\n' + bodyD}); } catch (e) {}
        return say('📝 DRAFT only, nothing was sent' + (email ? '' : ' (' + (p.name || a.who) + ' has no email on file)') + '. Saved in ' + (p.name || a.who) + '\'s notes in Follow Up Boss:\n\nSubject: ' + subj + '\n\n' + bodyD);
      }
      let subject = humanize(a.subject || 'Quick note from Julián'), body = humanize(a.message || ''), threadId = '';
      // Keep the conversation in one thread: answer in the latest email thread with them from the last 60 days (opened or
      // not, theirs or a campaign email we sent). With Shawna Mailer v5 the reply always goes to them; with an older
      // mailer only a thread whose latest message is theirs is safe to reply in.
      try {
        const v5 = mailerVersion() >= 5;
        const r = bcolvCall({action: 'search', query: '{from:' + email + ' to:' + email + '} newer_than:60d', max: 3});
        const msgs = ((r && r.messages) || []).sort((x, y) => y.date - x.date);
        const pick = msgs.find(m => v5 || (!m.fromMe && !msgs.some(o => o.threadId === m.threadId && o.fromMe && o.date > m.date)));
        if (pick) { threadId = pick.threadId; subject = /^re:/i.test(pick.subject) ? pick.subject : 'Re: ' + pick.subject; }
      } catch (e) {}
      if (greetMismatch(body, p)) return say('this email says "Hi ' + greetName(body) + '" but it would go to ' + (p.name || a.who) + '. What\'s the full name of who should get it? I didn\'t send anything.');
      addPending({kind: 'email', personId: p.id, who: p.name || a.who, email: email, subject: subject, message: body, threadId: threadId, at: Date.now()});
      return say('email ' + (p.name || a.who) + '?\n' + viaEmail(email, threadId) + '\n\nSubject: ' + subject + '\n\n' + body);
    }
    if (a.action === 'voicememo') {
      if (!props.getProperty('ELEVENLABS_API_KEY') || !props.getProperty('ELEVENLABS_VOICE_ID')) return say('voice memos aren\'t connected yet. Add ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID (Claude has the steps).');
      const {p} = resolvePerson();
      if (!p || p.many) return p && p.many ? askWhich(p.many) : say('who should get the voice memo?');
      const phone = goodPhones(p)[0];
      if (!phone) return say((p.name || a.who) + ' has no mobile number yet. Send me their number.');
      addPending({kind: 'voice', personId: p.id, who: p.name || a.who, phone: phone, message: humanize(a.message), at: Date.now()});
      return say('send ' + (p.name || a.who) + ' a voice memo?\n🎙️ VOICE MEMO by text from your business line 702-498-2571 to ' + prettyPhone(phone) + '\n\n"' + humanize(a.message) + '"');
    }
    if (a.action === 'text' || a.action === 'note' || a.action === 'task') {
      let {p, isNew} = resolvePerson();
      if (!p) {
        fubFetch('notes', {personId: Number(props.getProperty('REQUESTS_PERSON_ID') || 2221), subject: 'Claude request', body: text});
        return say('I couldn\'t find or add "' + (a.who || '?') + '", so I passed it to Claude.');
      }
      if (isNew && a.action !== 'text') say('(' + a.who + ' wasn\'t in Follow Up Boss, so I added them.)');
      if (p.many) return askWhich(p.many);
      if (a.action === 'note') { fubFetch('notes', {personId: p.id, subject: 'Note from Julián', body: a.message}); return say(name + ': note saved on ' + p.name + '.'); }
      if (a.action === 'task') {  // a reminder on the day he said ("Friday", "next week"), else today
        const wm = String(a.when || '').match(/(\d{4}-\d{2}-\d{2})/), due = wm ? wm[1] : Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd');
        // A time he gave ("in an hour", "at 3pm"): Shawna also texts him then, like a phone reminder (Nov 14).
        const tmm = String(a.when || '').match(/T(\d{2}:\d{2})/), atMs = tmm && wm ? Utilities.parseDate(due + ' ' + tmm[1], 'America/Los_Angeles', 'yyyy-MM-dd HH:mm').getTime() : 0;
        if (atMs > Date.now() && /remind|ping|alert|don'?t let me forget/i.test(text)) {
          const rs = JSON.parse(props.getProperty('BOSS_REMINDERS') || '[]'); rs.push({at: atMs, msg: '⏰ Reminder: ' + String(a.message || 'follow up').replace(/^remind me to\s*/i, '') + (p.name && String(a.message || '').toLowerCase().indexOf(String(p.firstName || '').toLowerCase()) < 0 ? ' (' + p.name + ')' : '')});
          props.setProperty('BOSS_REMINDERS', JSON.stringify(rs.slice(-30)));
        }
        fubFetch('tasks', {personId: p.id, type: /\btext\b/i.test(a.message || '') ? 'Text' : /\bcall\b/i.test(a.message || '') ? 'Call' : /\bemail\b/i.test(a.message || '') ? 'Email' : 'Follow Up', name: String(a.message || 'Follow up').slice(0, 250), dueDate: due, ...(atMs > Date.now() ? {dueDateTime: new Date(atMs).toISOString(), remindSecondsBefore: 0} : {})});
        const whenSay = atMs > Date.now() ? Utilities.formatDate(new Date(atMs), 'America/Los_Angeles', due === Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd') ? "'today at' h:mm a" : "EEE MMM d 'at' h:mm a")
          : (wm ? Utilities.formatDate(Utilities.parseDate(due, 'America/Los_Angeles', 'yyyy-MM-dd'), 'America/Los_Angeles', 'EEE MMM d') : 'today');
        return say(name + ': reminder added for ' + p.name + ' (' + whenSay + ')' + (atMs > Date.now() && /remind|ping|alert|don'?t let me forget/i.test(text) ? '. I\'ll text you then' : '') + '. ✅');
      }
      const tags = p.tags || [];
      if (tags.indexOf('Text Opt-Out') >= 0) return say(name + ': ' + p.name + ' opted out of texts, so I can\'t text them. Here\'s what I can do for you: add a task to call instead.');
      let phone = goodPhones(p)[0];
      if (!phone) return say(p.name + ' has no mobile number yet. Send me their number and I\'ll text them.');
      const wm = String(a.when || '').match(/(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
      let sendAt = wm ? Utilities.parseDate(wm[1] + ' ' + wm[2], 'America/Los_Angeles', 'yyyy-MM-dd HH:mm').getTime() : 0;
      if (sendAt && sendAt < Date.now() + 10 * 6e4) sendAt = 0;  // "now" or the past: just send it
      if (sendAt) {  // texts only go out 9am-9pm: nudge a late or early time into that window
        const h = Number(Utilities.formatDate(new Date(sendAt), 'America/Los_Angeles', 'H'));
        if (h < 9) sendAt += (9 - h) * 36e5; else if (h >= 21) sendAt += (24 - h + 9) * 36e5;
      }
      const whenTxt = sendAt ? Utilities.formatDate(new Date(sendAt), 'America/Los_Angeles', "EEE MMM d 'at' h:mm a") : '';
      if (a.draft || !String(a.message || '').trim()) {  // "reply to Lisa" / "handle it": written from the real conversation
        try { a.message = draftThreadReply(p, phone, a.draft ? String(a.message || '') : ''); } catch (e) {}
        if (!a.message) return say('I couldn\'t write that one just now. Tell me what to say and I\'ll send it.');
      }
      if (greetMismatch(a.message, p)) {
        const alt = findOne(greetName(a.message));
        if (alt && alt.many) return askWhich(alt.many);
        if (!alt || greetMismatch(a.message, alt)) return say('this text says "Hey ' + greetName(a.message) + '" but it would go to ' + p.name + '. What\'s the full name of who should get it? I didn\'t send anything.');
        const altPhone = goodPhones(alt)[0];
        if (!altPhone) return say(alt.name + ' has no mobile number yet. Send me their number and I\'ll text them.');
        if ((alt.tags || []).indexOf('Text Opt-Out') >= 0) return say(alt.name + ' opted out of texts, so I can\'t text them.');
        p = alt; phone = altPhone;
      }
      const n = addPending({personId: p.id, who: p.name, phone: phone, message: a.message, at: Date.now(), sendAt: sendAt});
      return say(name + ': ' + (sendAt ? 'schedule this text for ' + p.name + ' on ' + whenTxt : 'text ' + p.name) + (tags.indexOf('Text OK') < 0 ? ' (heads up: no Text OK tag)' : '') + '?\n' + viaText(phone) + '\n\n"' + a.message + '"' + (yesHint(n) ? '\n' + yesHint(n) : ''));
    }
    // "schedule a text to Emilee Monday at 10a" is a TEXT for later, not a calendar event (Nov 14).
    if (a.action === 'schedule' && /\btext(s|ing)?\b(?! ?book)/i.test(text) && !/\b(calendar|appointment|meeting|showing|call with)\b/i.test(text)) a.action = 'text';
    // "Monday the 16th" right after she offered a text: move THAT text, don't make a calendar event.
    const pendT = JSON.parse(props.getProperty('BOSS_PENDING') || 'null');
    if (a.action === 'schedule' && pendT && !pendT.kind && pendT.phone && Date.now() - pendT.at < 30 * 6e4 && !/\b(calendar|appointment|meeting|showing)\b/i.test(text)) {
      a.action = 'text'; a.who = pendT.who; a.personId = pendT.personId; a.message = pendT.message;
    }
    if (a.action === 'schedule') {
      const m = String(a.when || '').match(/(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
      if (!m) return say('what day and time should I put it on your calendar?');
      const start = Utilities.parseDate(m[1] + ' ' + m[2], 'America/Los_Angeles', 'yyyy-MM-dd HH:mm');
      const end = new Date(start.getTime() + Number(a.minutes || 30) * 6e4);
      const which = pickCalendar(a.calendar || '');
      if (!which) {
        props.setProperty('BOSS_PENDING', JSON.stringify({kind: 'schedule', a: a, at: Date.now()}));
        return say('personal or business calendar for this one?');
      }
      const cal = which === 'business' ? null : whichCalendar('personal');
      let p = (a.who || a.phone) ? resolvePerson().p : null;
      if (p && p.many) p = null;
      const title = (a.message || 'Appointment') + (a.who ? ': ' + a.who : '');
      const phone = a.phone || (p && p.phones && p.phones[0] && p.phones[0].value) || '';
      const desc = (phone ? 'Phone: ' + phone + '\n' : '') + 'Added by ' + name + ' from Julián\'s text.';
      if (cal) cal.createEvent(title, start, end, {description: desc});
      else {
        const r = bcolvCall({action: 'event', title: title, start: start.toISOString(), end: end.toISOString(), description: desc});
        if (!r.ok) return say('I couldn\'t add it to your business calendar: ' + (r.error || 'unknown error') + '. Run setupMailer again in the Shawna Mailer and redeploy it.');
      }
      if (p && p.id) fubFetch('notes', {personId: p.id, subject: 'Appointment', body: title + ' on ' + Utilities.formatDate(start, 'America/Los_Angeles', 'EEE MMM d, h:mm a')});
      return say('on your ' + which + ' calendar: ' + title + ', ' + Utilities.formatDate(start, 'America/Los_Angeles', 'EEE MMM d, h:mm a') + '. ✅' +
        (inviteAsk ? '\nWho should get the invite? Send me their emails and I\'ll email it from julianc@bcolv.com.' : ''));
    }
    if (a.action === 'dealmove') { if (a.who) { const q = findOne(a.who); if (q && q.many) return askWhich(q.many); } return say(dealMoveCommand(a, text)); }
    if (a.action === 'pipeline') return say(pipelineText(a.message || text));
    if (a.action === 'holdauto') return say(holdAuto(a.message || text));
    if (a.action === 'memoscript') return say(memoScriptText());
    if (a.action === 'listingpage') return say(listingPageCommand(a.message || text));
    if (a.action === 'listingphotos') return say(listingPhotoCommand(a.message || text));
    if (a.action === 'compsphotos') return say(compsPhotosClear());
    if (a.action === 'compsaddphotos') { const m = compsAddRecentPhotos(); return m ? say(m) : ''; }
    if (a.action === 'company') return say(companyLookupText(a.message || text));
    if (a.action === 'devleads') return say(devLeadsCommand(a.message || ''));
    if (a.action === 'thanks') return say(['You got it 🙏🏾', 'Anytime!', 'Of course 😊', 'Happy to help!'][Math.floor(Math.random() * 4)]);
    if (a.action === 'freevegas') return say(addFreeItem(a.message || text));
    if (a.action === 'textstatus') return say(textStatusText(a.who));
    if (a.action === 'ohtext') return say(openHouseTextCommand(a.message));
    if (a.action === 'portalremove') return say(portalRemove(a.message || text));
    if (a.action === 'searchaddr') { const ls = JSON.parse(CacheService.getScriptCache().get('LAST_SEARCH') || 'null');
      return say(ls ? '📍 ' + ls.head + ' (addresses only, for YOU to check in the MLS, not for clients):\n\n' + ls.list.map((l, i) => (i + 1) + '. ' + l).join('\n\n') + '\n\nTap 📷 to see the photos on Zillow.' : 'No recent search. Send me one first.'); }
    if (a.action === 'social') return say(socialReportText());
    if (a.action === 'pricemix') return say(homePriceMixText());
    if (a.action === 'homesearch') { say('On it 👀 searching homes…'); return say(homeSearchText(a.message || text)); }
    if (a.action === 'comps') {  // Nov 21 (Julián: "text the PDF of the comp like I do in here"): text summary + a one-page PDF
      say('On it 👀 pulling comps…');
      const rep = compsReport(a.message || text), out = say(rep.text);
      (rep.pdfs || (rep.pdf ? [rep.pdf] : [])).forEach(p => { try { Utilities.sleep(1500); bbPostAttachment(boss, '', p); } catch (e) { say('The PDF didn\'t go through (' + e.message + '). It\'s saved in Drive > Comps Reports.'); } });
      return out;
    }
    if (a.action === 'clientpage') { if (a.who) { const q = findOne(a.who); if (q && q.many) return askWhich(q.many); } return say(clientPageCommand(a, text)); }
    if (a.action === 'dealparty') {  // "TC for Lisa's deal is Jane Doe jane@x.com", "title for Lisa is First American, Maria", "default TC is …"
      const raw = String(a.message || text), role = /\btitle\b|escrow (officer|company)/i.test(raw) ? 'title' : 'tc', x = parseParty(raw);
      if (!x.name && !x.email) return say('who is it? Send their name, email and phone.');
      if (/\bdefault\b|every deal|all (my )?deals/i.test(raw) && role === 'tc') {
        props.setProperty('DEAL_TC_DEFAULT', JSON.stringify(x));
        return say('got it. ' + (x.name || x.email) + ' is your default transaction coordinator for every deal unless you tell me otherwise.');
      }
      const p = a.who ? findOne(a.who) : null;
      if (!p) return say('whose deal is it for?');
      if (p.many) return askWhich(p.many);
      const o = JSON.parse(props.getProperty('DEAL_PARTIES_' + p.id) || '{}'); o[role] = x;
      props.setProperty('DEAL_PARTIES_' + p.id, JSON.stringify(o));
      fubFetch('notes', {personId: p.id, subject: role === 'tc' ? 'Transaction coordinator' : 'Title company', body: [x.name, x.email, x.phone].filter(Boolean).join(' · ')});
      return say('saved ' + (x.name || x.email) + ' as the ' + (role === 'tc' ? 'transaction coordinator' : 'title company') + ' on ' + (p.name || a.who) + '\'s deal. I\'ll keep them posted at the big milestones, with your OK first.');
    }
    if (a.action === 'property') {  // "look up 123 Desert Rose Ln", "who owns …", "pull the records on Lisa's house"
      let p = null, q = String(a.message || text);
      if (a.who && !/^\s*$/.test(a.who)) { p = findOne(a.who); if (p && p.many) return askWhich(p.many); }
      if (!/\d/.test(q) && p) {  // "Lisa's house": use the address on her contact
        const ad = ((fubFetch('people/' + p.id + '?fields=addresses', null, 'get').addresses) || [])[0];
        if (!ad || !ad.street) return say(ownerLookupText(p.id));  // Dec 10 (Mitch Pielet): search the county by owner name
        q = ad.street;
      }
      say('On it 👀 pulling the county records.');
      const out = propertyLookupText(q);
      let saved = '';
      if (p && /parcel/.test(out)) { fubFetch('notes', {personId: p.id, subject: 'Property records', body: out}); saved = '\n\n📝 Saved to ' + (p.name || a.who) + '\'s file.'; }
      return say(out + saved);
    }
    if (a.action === 'campaigns') {  // "what campaign is Lisa on", "who's in JC Hot", "what campaigns are running"
      if (a.who) {
        const p = findOne(a.who);
        if (!p) return say('I couldn\'t find "' + a.who + '" in Follow Up Boss.');
        if (p.many) return askWhich(p.many);
        return say(campaignDetailText(p.id, p.name || a.who));
      }
      return say(campaignRosterText(a.message || ''));
    }
    if (a.action === 'lookup') {
      const p = findOne(a.who);
      if (!p) return say('I couldn\'t find "' + (a.who || '?') + '" in Follow Up Boss.');
      if (p.many) return askWhich(p.many);
      const full = fubFetch('people/' + p.id + '?fields=id,name,stage,tags,source,phones,emails,lastActivity', null, 'get');
      const notes = (fubFetch('notes?personId=' + p.id + '&limit=3', null, 'get').notes || []).map(n => '• ' + (n.subject ? n.subject + ': ' : '') + String(n.body || '').replace(/<[^>]+>/g, ' ').slice(0, 120)).join('\n');
      return say(full.name + ' (' + (full.stage || 'Lead') + (full.source ? ', ' + full.source : '') + ')\n' + [((full.phones || [])[0] || {}).value, ((full.emails || [])[0] || {}).value].filter(Boolean).join(' · ') +
        '\nTags: ' + (full.tags || []).slice(0, 8).join(', ') + (function () { const c = personCampaigns(p.id); return c ? '\nCampaigns:\n' + c.split('\n').map(x => '• ' + x).join('\n') : '\nCampaigns: none'; })() + (notes ? '\nLatest:\n' + notes : ''));
    }
    if (a.action === 'hot') {
      const ppl = fubFetch('people?limit=8&sort=-lastActivity&tags=' + encodeURIComponent('Tier A') + '&fields=id,name,lastActivity', null, 'get').people || [];
      return say(ppl.length ? 'your hottest leads:\n' + ppl.map(x => '• ' + x.name).join('\n') : 'no Tier A leads right now.');
    }
    if (a.action === 'texts') {
      const log = JSON.parse(props.getProperty('TEXT_LOG') || '[]').slice(-8).reverse();
      return say(log.length ? 'latest texts:\n' + log.map(x => '• ' + x.who + ' (' + Utilities.formatDate(new Date(x.at), 'America/Los_Angeles', 'EEE h:mm a') + '): ' +
        (x.reply ? 'I answered "' + x.reply.slice(0, 80) + '"' : '"' + x.text.slice(0, 80) + '"')).join('\n') : 'no client texts in the last few days.');
    }
    if (a.action === 'read') {
      let names = String(a.who || '').split(/\s*(?:,|&|\band\b)\s*/i).map(x => x.trim()).filter(Boolean).slice(0, 4);
      if (!names.length && props.getProperty('LAST_ALERT_WHO')) names = [props.getProperty('LAST_ALERT_WHO')];  // "what does the email say?"
      if (!names.length) return say('whose messages should I read you?');
      const blocks = [];
      names.forEach(nm => {
        const p = findOne(nm);
        // Two people with the same first name (e.g. two Ruths): read each and keep the ones with recent activity.
        const cands = p ? (p.many ? p.many.slice(0, 4) : [p]) : [];
        const found = cands.map(c => ({who: c.name, tl: personTimeline(c, '')})).filter(b => b.tl);
        if (found.length) { found.forEach(b => blocks.push(b)); return; }
        const c = macContact(nm), phone = c ? bbE164(c.phone) : '';
        blocks.push({who: (c && c.name) || nm, tl: phone ? personTimeline(null, phone) : ''});
      });
      const mv = mailerVersion(), mailNote = mv < 4 ? '\n\n(Heads up: I can\'t read your bcolv emails yet. ' + mailerProblem(mv) + ')' : '';
      if (blocks.every(b => !b.tl)) return say('I don\'t see texts, emails or calls with ' + names.join(', ') + ' in the last 2 weeks.' + mailNote);
      let answer = '';
      try {
        const r = JSON.parse(groqChat(key, props.getProperty('GROQ_MODEL') || ASSISTANT.model, [
          {role: 'system', content: 'You are ' + name + ', Julián\'s assistant. For each person below, tell Julián in 1 to 3 short lines what they most recently said or asked (quote short bits), across texts, emails and calls, with the day, and whether they\'re still waiting on a reply. Plain text, no dashes. Return JSON {"summary": "..."} with one bullet (•) per person.'},
          {role: 'user', content: blocks.map(b => '### ' + b.who + '\n' + (b.tl || 'nothing in the last 2 weeks')).join('\n\n').slice(0, 8000)}]));
        answer = humanize(r.summary || '');
      } catch (e) {}
      if (!answer) answer = blocks.map(b => '• ' + b.who + '\n' + (b.tl ? b.tl.split('\n').filter(l => /Them|emailed|Call with/.test(l)).slice(-3).join('\n') : 'nothing in the last 2 weeks')).join('\n\n');
      return say(answer + mailNote + '\n\nWant me to answer any of them? Just tell me what to say.');
    }
    if (a.action === 'unanswered') {
      const seen = {}, lines = [];
      JSON.parse(props.getProperty('TEXT_LOG') || '[]').filter(x => Date.now() - x.at < 7 * 864e5 && !x.read && !isOwnNumber(x.phone)).reverse().forEach(x => {
        const ph = x.phone || '', k = ph || x.who;
        if (seen[k] || lines.length >= 8) return; seen[k] = 1;
        let who = x.who;
        if (ph) {
          const th = bbThread(ph).split('\n').filter(Boolean), last = th[th.length - 1] || '';
          if (/Julián: /.test(last)) return;  // someone (Julián or Shawna) already answered
          const p = (fubFetch('people?limit=1&fields=id,firstName,lastName,tags&phone=' + ph.slice(2), null, 'get').people || [])[0];
          if (p && (p.tags || []).some(t => /^Test\b/i.test(t))) return;
          who = p ? ([realFirst(p), p.lastName].join(' ').trim() || ph) : ph;
        } else if (/^no name$/i.test(String(who))) return;
        lines.push('• ' + who + ' (text): "' + String(x.text || '').slice(0, 100) + '"');
      });
      const r = bcolvCall({action: 'inbox', days: 7, max: 10});
      ((r && r.emails) || []).filter(m => !/mailer-daemon|postmaster|mail delivery|no-?reply|notification|followupboss|calendar/i.test(String(m.from || '')) &&
        !/delivery status|undeliverable|returned mail|auto.?reply|out of office/i.test(String(m.subject || ''))).slice(0, 6).forEach(m => lines.push('• ' + String(m.from).replace(/<.*>/, '').replace(/"/g, '').trim() + ' (email "' + m.subject + '"): ' + String(m.body || '').replace(/\s+/g, ' ').slice(0, 100)));
      return say(lines.length ? 'still waiting on you:\n' + lines.join('\n') + '\n\nTell me what to say and I\'ll reply for you.' : 'you\'re all caught up. No unanswered texts or unread client emails this week.');
    }
    if (a.action === 'agenda') {  // "what do I have today" = the full update; "my to-dos/tasks" = just the list
      const rg = agendaRange(String(a.message || '') + ' ' + text);
      if (/\b(to ?-?do list|my to ?-?dos|tasks?)\b/i.test(text) || rg === 'tomorrow') return say(todoText(rg));
      return say(agendaText(rg === 'week'));
    }
    if (a.action === 'unschedule') {
    const sh = getSS().getSheetByName(TEXT_QUEUE_TAB.name);
    if (!sh || sh.getLastRow() < 2) return say('nothing is scheduled.');
    const want = String(a.who || '').toLowerCase().split(' ')[0];
    const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues();
    let n = 0;
    rows.forEach((r, i) => { if (r[3] === 'scheduled' && r[4] === 'pending' && (!want || String(r[2]).toLowerCase().indexOf(want) >= 0)) { sh.getRange(i + 2, 5).setValue('canceled by Julián'); n++; } });
    return say(n ? 'canceled ' + n + ' scheduled text' + (n > 1 ? 's' : '') + (a.who ? ' to ' + a.who : '') + '. ✅' : 'I don\'t see a scheduled text' + (a.who ? ' to ' + a.who : '') + '.');
  }
  if (a.action === 'taskdone' || a.action === 'taskstart') {
      const me = Number(props.getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id;
      let saved = JSON.parse(props.getProperty('AGENDA_TASKS') || '[]');
      const arg = String(a.message || '').toLowerCase();
      const asked = ((arg.match(/\d+/g) || (/^\s*(done|do|finish|start|complete)\b/i.test(text) ? text.match(/\d+/g) : null)) || []).map(Number).filter(n => n >= 1 && n < 50);
      // Still check each task is open; a number that's not on the list he's looking at → show him today's real list.
      const stillOpen = (fubFetch('tasks?assignedUserId=' + me + '&isCompleted=false&limit=100&sort=dueDate&fields=id,name,dueDate,personId', null, 'get').tasks || []);
      const openIds = stillOpen.map(t => t.id);
      saved = saved.filter(t => openIds.indexOf(t.id) >= 0 || asked.length);
      if (asked.length && asked.some(n => n > saved.length || openIds.indexOf((saved[n - 1] || {}).id) < 0)) {
        if (!stillOpen.length) return say('you\'re all clear: no open tasks in Follow Up Boss. ✅');
        const fresh = stillOpen.slice(0, 10).map(t => ({id: t.id, personId: t.personId, due: String(t.dueDate || '').slice(0, 10), name: String(t.name || '').slice(0, 200), who: ''}));
        fresh.forEach(t => { if (t.personId) { try { const pp = fubFetch('people/' + t.personId + '?fields=id,name,firstName,lastName', null, 'get'); t.who = [realFirst(pp), pp.lastName].join(' ').trim() || pp.name; } catch (e) {} } });
        props.setProperty('AGENDA_TASKS', JSON.stringify(fresh));
        return say('that number isn\'t on your list anymore (it may already be done). Here\'s what\'s open now:\n' +
          fresh.map((t, i) => (i + 1) + '. ' + (t.who ? t.who + ': ' : '') + t.name.replace(/^\w+: /, '').slice(0, 70) + (t.due ? ' (' + t.due.slice(5) + ')' : '')).join('\n') + '\n\nWhich one did you mean?');
      }
      const nums = asked.filter(n => n <= saved.length);
      let picks = nums.map(n => saved[n - 1]);
      if (!picks.length && a.who) picks = saved.filter(t => String(t.who + ' ' + t.name).toLowerCase().indexOf(String(a.who).toLowerCase().split(' ')[0]) >= 0).slice(0, 1);
      if (a.action === 'taskdone') {
        const today0 = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd');
        if (!picks.length && /old|all|past|everything/.test(arg)) {  // "clear all": everything due today or earlier, never future ones
          const open = fubFetch('tasks?assignedUserId=' + me + '&isCompleted=false&limit=100&fields=id,dueDate', null, 'get').tasks || [];
          picks = open.filter(t => String(t.dueDate || '').slice(0, 10) <= today0);
        }
        const future = picks.filter(t => t.due && t.due > today0);
        if (future.length > 1) picks = picks.filter(t => !(t.due && t.due > today0)).concat(future.slice(0, 1));  // future ones: one at a time
        if (!picks.length && a.who) {  // "I already called Dan" / "Lisa's handled": that person's open tasks due today or earlier (else their next one)
          const pw = findOne(a.who);
          if (pw && pw.many) return say('which ' + a.who + '? ' + pw.many.map(x => x.name).join(', '));
          if (pw) {
            const open = (fubFetch('tasks?personId=' + pw.id + '&isCompleted=false&limit=20&sort=dueDate&fields=id,name,dueDate', null, 'get').tasks || []).map(t => ({id: t.id, name: t.name, due: String(t.dueDate || '').slice(0, 10)}));
            picks = open.filter(t => t.due <= today0);
            if (!picks.length && open.length) picks = open.slice(0, 1);
            if (!picks.length) {  // Dec 13 (Kevon Stover): "X is done" can mean his waiting text in the update, not a task
              let cleared = 0;
              try {
                const pp = fubFetch('people/' + pw.id + '?fields=id,phones', null, 'get');
                const log = JSON.parse(props.getProperty('TEXT_LOG') || '[]'), nums = (pp.phones || []).map(x => bbE164(x.value || '')).filter(Boolean);
                log.forEach(x => { if (nums.indexOf(bbE164(x.phone || '')) >= 0 && !x.read && !x.reply) { x.read = 1; cleared++; } });
                if (cleared) props.setProperty('TEXT_LOG', JSON.stringify(log));
              } catch (e) {}
              if (cleared) return say('Got it. ' + pw.name + '\'s text is marked handled, so it won\'t show as waiting on you anymore.');
              return say('Got it. Nothing was waiting on you for ' + pw.name + ' (no open task or unanswered text).');
            }
          }
        }
        if (!picks.length) {  // "done" / "that's done" right after she started one
          const lt = JSON.parse(props.getProperty('LAST_TASK') || 'null');
          if (lt && Date.now() - lt.at < 12 * 36e5) picks = [{id: lt.id}];
        }
        if (!picks.length) return say('which ones are done?');
        let n = 0; picks.forEach(t => { try { fubFetch('tasks/' + t.id, {isCompleted: true}, 'put'); n++; } catch (e) {} });
        return say('checked off ' + n + ' task' + (n === 1 ? '' : 's') + '. ✅');
      }
      const t = picks[0];
      if (t) props.setProperty('LAST_TASK', JSON.stringify({id: t.id, at: Date.now()}));
      if (!t) return say('which one do you want to start?');
      if (!t.personId) return say('that one isn\'t tied to a person: "' + t.name + '". Let me know when it\'s handled.');
      const pp = fubFetch('people/' + t.personId + '?fields=id,name,firstName,lastName,tags,phones,emails', null, 'get'), who = [realFirst(pp), pp.lastName].join(' ').trim() || pp.name;
      const phone = goodPhones(pp)[0], tl = personTimeline(pp, phone);
      const isCall = /^call/i.test(t.name);
      const r = JSON.parse(groqChat(key, props.getProperty('GROQ_MODEL') || ASSISTANT.model, [
        {role: 'system', content: assistantPrompt(name, 'julian') + '\nJulián wants to handle this to-do now: "' + t.name + '". Using everything below, write ' + (isCall ? 'a 2-line briefing for his call (who, what they want, what to say first) in "reply", plus a short text he could send instead in "text".' : 'the text he should send them now in "reply" (his voice, picks up exactly where things left off).') + ' Return JSON {"reply": "...", "text": "..."}.'},
        {role: 'user', content: 'Contact: ' + who + '\n' + (tl || 'no history') }]));
      if (isCall) {
        const alt = humanize(r.text || '');
        if (alt && phone && (pp.tags || []).indexOf('Text Opt-Out') < 0) addPending({personId: pp.id, who: who, phone: phone, message: alt, at: Date.now(), taskId: t.id});
        return say('📞 ' + who + (phone ? ' ' + phone.slice(2).replace(/(\d{3})(\d{3})(\d{4})/, '($1) $2-$3') : '') + '\n' + humanize(r.reply || '') +
          (alt && phone ? '\n\nOr I can text them:\n"' + alt + '"\nWant me to send it?' : '') + '\n\nLet me know when you\'ve talked and I\'ll check it off.');
      }
      const msg = humanize(r.reply || '');
      if (!phone || !msg) return say('I couldn\'t draft that one (no number for ' + who + '). Let me know when it\'s handled.');
      addPending({personId: pp.id, who: who, phone: phone, message: msg, at: Date.now(), taskId: t.id});
      return say('here\'s what I\'d text ' + who + ':\n' + viaText(phone) + '\n\n"' + msg + '"\n\nWant me to send it? I\'ll check the task off.');
    }
    if (a.action === 'ask') {
      const question = a.message || text, ctx = [], clip = (x, n) => String(x || '').replace(/\s+/g, ' ').slice(0, n);
      String(a.who || '').split(/\s*(?:,|&|\band\b)\s*/i).map(x => x.trim()).filter(Boolean).slice(0, 2).forEach(nm => {
        const p = findOne(nm); let phone = '';
        if (!p || p.many) { const c = macContact(nm); if (c) phone = bbE164(c.phone); }
        const tl = personTimeline(p && !p.many ? p : null, phone);
        if (tl) ctx.push('### EVERYTHING WITH ' + ((p && !p.many && p.name) || nm).toUpperCase() + '\n' + tl);
      });
      try {  // Follow Up Boss: calls Shawna took, texts, emails sent, notes (all contacts), newest first
        const notes = (fubFetch('notes?limit=40&sort=-created', null, 'get').notes || []).filter(n => !/^(send text|send bcolv email|claude request|shawna allow)/i.test(String(n.subject || '')));
        const names = {};
        notes.forEach(n => { if (!(n.personId in names) && Object.keys(names).length < 20) { try { const pp = fubFetch('people/' + n.personId + '?fields=id,name,firstName,lastName', null, 'get'); names[n.personId] = [realFirst(pp), pp.lastName].join(' ').trim() || pp.name; } catch (e) { names[n.personId] = '?'; } } });
        ctx.push('FOLLOW UP BOSS ACTIVITY (calls, texts, emails, notes; newest first):\n' + notes.map(n => ptDate(n.created, 'MM-dd HH:mm') + ' ' + (names[n.personId] || 'contact') + ' | ' + clip(n.subject, 60) + ': ' + clip(n.body, 220)).join('\n'));
        const fresh = fubFetch('people?limit=12&sort=-created&fields=id,name,source,tags,created,stage', null, 'get').people || [];
        ctx.push('NEWEST CONTACTS (website, open house, Instagram, calls, texts):\n' + fresh.map(x => ptDate(x.created, 'MM-dd') + ' ' + x.name + ' | source ' + (x.source || '') + ' | ' + (x.tags || []).slice(0, 6).join(', ')).join('\n'));
      } catch (e) { ctx.push('(Follow Up Boss unavailable: ' + e.message + ')'); }
      try {  // texts on the Mac: latest conversations
        const chats = bbApi('chat/query', {limit: 12, offset: 0, with: ['lastMessage'], sort: 'lastmessage'}).data || [];
        ctx.push('LATEST TEXT CONVERSATIONS (his phone):\n' + chats.filter(c => c.lastMessage && c.lastMessage.text).map(c => (c.displayName || c.chatIdentifier || '') + ' | ' +
          (c.lastMessage.isFromMe ? 'Julián/Shawna: ' : 'Them: ') + clip(c.lastMessage.text, 160)).join('\n'));
      } catch (e) {}
      try {  // email (julianc@bcolv.com)
        const r = bcolvCall({action: 'search', query: a.query || 'newer_than:7d -category:promotions -category:social -category:updates', max: 12});
        if (r && r.ok) ctx.push('EMAIL (julianc@bcolv.com, newest first):\n' + (r.messages || []).sort((x, y) => y.date - x.date).slice(0, 20).map(m =>
          Utilities.formatDate(new Date(m.date), 'America/Los_Angeles', 'M/d h:mma') + ' ' + (m.fromMe ? 'Julián to ' + clip(m.to, 40) : 'from ' + clip(m.from, 50)) + ' | "' + clip(m.subject, 70) + '": ' + clip(m.body, 260)).join('\n'));
      } catch (e) {}
      try {  // website and open house forms
        ['Website Leads', 'Sign-Ins'].forEach(t => {
          const sh = getSS().getSheetByName(t); if (!sh || sh.getLastRow() < 2) return;
          const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0], n = Math.min(8, sh.getLastRow() - 1);
          const rows = sh.getRange(sh.getLastRow() - n + 1, 1, n, sh.getLastColumn()).getValues().reverse();
          ctx.push(t.toUpperCase() + ' (website forms, newest first):\n' + rows.map(r => r.map((v, i) => v === '' ? '' : head[i] + ': ' + clip(v instanceof Date ? Utilities.formatDate(v, 'America/Los_Angeles', 'M/d h:mma') : v, 80)).filter(Boolean).join(' | ')).join('\n'));
        });
      } catch (e) {}
      try {  // calendar, next 7 days
        const now = new Date(), end = new Date(now.getTime() + 7 * 864e5), evs = [];
        CalendarApp.getDefaultCalendar().getEvents(now, end).forEach(e => evs.push({t: e.getTitle(), s: e.getStartTime().getTime(), w: 'personal'}));
        ((bcolvCall({action: 'events', from: now.toISOString(), to: end.toISOString()}) || {}).events || []).forEach(e => evs.push({t: e.title, s: e.start, w: 'business'}));
        ctx.push('CALENDAR (next 7 days):\n' + evs.sort((x, y) => x.s - y.s).map(x => Utilities.formatDate(new Date(x.s), 'America/Los_Angeles', 'EEE M/d h:mma') + ' ' + x.t + ' (' + x.w + ')').join('\n'));
      } catch (e) {}
      try {
        const r = JSON.parse(groqChat(key, props.getProperty('GROQ_MODEL') || ASSISTANT.model, [
          {role: 'system', content: 'You are ' + name + ', Julián\'s assistant. Today is ' + Utilities.formatDate(new Date(), 'America/Los_Angeles', 'EEEE M/d h:mma') + ' in Las Vegas. Answer his question using ONLY the data below (Follow Up Boss including calls you took on the phone, his texts, his bcolv email, website and open house forms, his calendar). Be specific: names, days, short quotes, numbers. If the data doesn\'t answer it, say so and say what you checked. Short, plain, friendly, no dashes. Return JSON {"answer": "..."}.'},
          {role: 'user', content: 'His question: "' + question + '"\n\n' + ctx.join('\n\n').slice(0, 12000)}]));
        return say(humanize(r.answer || 'I checked everything and came up empty on that one.'));
      } catch (e) { return say('I couldn\'t pull that together just now (' + String(e.message).slice(0, 80) + '). Try again in a minute?'); }
    }
    if (a.action === 'allow') {
      const names = String(a.who || '').split(/\s*(?:,|&|\band\b)\s*/i).map(x => x.trim()).filter(Boolean);
      const r = allowShawna(names);
      return say((r.ok.length ? 'done. I can now text and answer ' + r.ok.join(', ') + '. ✅' : '') + (r.missing.length ? (r.ok.length ? '\n' : '') + 'I couldn\'t find a number for ' + r.missing.join(', ') + '. Send me their numbers.' : ''));
    }
    if (a.action === 'alerts') {
      const on = /on|yes|start/i.test(String(a.message || text)) && !/off|stop|no\b/i.test(String(a.message || ''));
      props.setProperty('TEXT_ALERTS', on ? 'on' : 'off');
      return say(on ? 'text alerts are on. I\'ll tell you when clients text.' : 'text alerts are off. I\'ll handle texts quietly. Ask me "who texted me?" anytime.');
    }
    if (a.action === 'jot') return say(jotNote(a.folder, a.message || text));
    if (a.action === 'notes') return say(readNotes(a.folder, a.query || (/\?$|what|which|any|when|how/i.test(text) ? text : '')));
    if (a.action === 'remember') {
      const ss = getSS(), sh = ss.getSheetByName('Shawna Knowledge') || ensureTab(ss, {name: 'Shawna Knowledge', color: '#6B4FBB', headers: ['One fact per row (Shawna reads these)']});
      sh.appendRow([cell(a.message || text)]);
      return say('got it, I\'ll remember that. ✅');
    }
    if (a.action === 'callme') {
      const r = vapiCall(boss, a.message || '');
      return say(r.ok ? 'calling you now 📞' : 'I couldn\'t start the call: ' + r.error);
    }
    if (a.action === 'emails') {  // who wrote to him and what they said: one line each, no system mail, nothing he sent
      let msgs = [];
      try {
        const r = bcolvCall({action: 'search', query: 'in:inbox newer_than:' + (/week|7/i.test(text) ? '7d' : '2d') + ' -from:me', max: 15});
        msgs = ((r && r.messages) || []).filter(x => !x.fromMe && !/mailer-daemon|postmaster|no-?reply|notification|followupboss|google\.com|calendar/i.test(x.from) &&
          !/delivery status|undeliverable|auto.?reply|out of office/i.test(x.subject || ''));
      } catch (e) {}
      const seen = {}; msgs = msgs.sort((x, y) => y.date - x.date).filter(x => { const k = String(x.from).toLowerCase(); if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, 8);
      if (!msgs.length) return say('no new emails from people in the last ' + (/week|7/i.test(text) ? 'week' : '2 days') + '.');
      let lines = msgs.map(x => ({who: String(x.from).replace(/<.*>/, '').replace(/"/g, '').trim() || x.from, at: x.date, body: String(x.body || '').replace(/\s+/g, ' ').slice(0, 500)}));
      try {
        const sum = JSON.parse(groqChat(key, props.getProperty('GROQ_ROUTER_MODEL') || 'openai/gpt-oss-20b', [
          {role: 'system', content: 'For each email, write what the person said in at most 12 plain words (no dashes). Return JSON {"s": ["...", "..."]} in the same order.'},
          {role: 'user', content: lines.map((l, i) => (i + 1) + '. ' + l.who + ': ' + l.body).join('\n')}], {maxTokens: 600, noPick: true})).s || [];
        lines = lines.map((l, i) => Object.assign(l, {said: sum[i] || ''}));
      } catch (e) {}
      return say('📧 emails:\n' + lines.map(l => '• ' + l.who + ' (' + Utilities.formatDate(new Date(l.at), 'America/Los_Angeles', 'EEE h:mm a') + '): ' + (l.said || l.body.slice(0, 90))).join('\n'));
    }
    if (a.action === 'calendar') return say(calendarText(agendaRange(String(a.message || '') + ' ' + text)));
    if (a.action === 'callnotes') {
      const d = a.data || {};
      if (!a.who && !a.phone) {
        props.setProperty('CALLNOTES_WAIT', JSON.stringify({key: a.key, at: Date.now()}));
        return say('📞 got the call notes. Who was the call with? (just the name)');
      }
      const {p, isNew} = resolvePerson();
      if (!p || p.many) {
        props.setProperty('CALLNOTES_WAIT', JSON.stringify({key: a.key, at: Date.now()}));
        return say(p && p.many ? 'which ' + a.who + '? ' + p.many.map(x => x.name).join(', ') + ' (reply with the full name)' : 'who was the call with? (just the name)');
      }
      const who = p.name || a.who;
      const body = (d.summary ? d.summary + '\n\n' : '') + (d.details ? 'Details:\n' + d.details + '\n\n' : '') + (d.next ? 'Next step: ' + d.next + '\n\n' : '') +
        'Notes / transcript (from Julián\'s iPhone call recording):\n' + String(a.full || '').slice(0, 6000);
      const phone = goodPhones(p)[0] || bbE164(a.phone || '');
      let logged = false;
      try { fubFetch('calls', {personId: p.id, phone: phone ? phone.slice(2) : '', isIncoming: /\b(called me|inbound|incoming|they called)\b/i.test(a.full || ''), outcome: 'Interested', note: ((d.summary || '') + (d.next ? '\nNext step: ' + d.next : '') || 'Call notes saved as a note.').slice(0, 2000)}); logged = true; } catch (e) {}
      fubFetch('notes', {personId: p.id, subject: 'Call notes' + (d.next ? ': ' + String(d.next).slice(0, 80) : ''), body: body.slice(0, 9000)});
      const out = ['📞 logged your call with ' + who + (isNew ? ' (new contact)' : '') + '.'];
      if (d.summary) out.push(humanize(d.summary));
      const fu = /^\d{4}-\d{2}-\d{2}$/.test(d.followup || '') ? d.followup : Utilities.formatDate(new Date(Date.now() + 2 * 864e5), 'America/Los_Angeles', 'yyyy-MM-dd');
      try {
        fubFetch('tasks', {personId: p.id, type: /^(Call|Text|Email|Showing)$/.test(d.followupType || '') ? d.followupType : 'Follow Up', name: String(d.next || 'Follow up from the call').slice(0, 250), dueDate: fu});
        out.push('✅ task: ' + (d.next || 'follow up') + ' (' + Utilities.formatDate(Utilities.parseDate(fu, 'America/Los_Angeles', 'yyyy-MM-dd'), 'America/Los_Angeles', 'EEE MMM d') + ')');
      } catch (e) {}
      try { const t = applyShawnaTags(p.id, d.tags, 'a phone call'); if (t.length) out.push('🏷️ tagged ' + t.join(', ')); } catch (e) {}
      try { applyIntent(p.id, String(d.intent || ''), 'a phone call'); } catch (e) {}
      try { if (DEAL_SIGNALS[d.deal]) suggestDeal(p.id, d.deal, 'from your call'); } catch (e) {}
      const optOut = (p.tags || []).indexOf('Text Opt-Out') >= 0;
      if (d.text && phone && !optOut) {
        const n = addPending({personId: p.id, who: who, phone: phone, message: humanize(d.text), at: Date.now(), long: true});
        out.push('\n💬 want me to text them this?' + (yesHint(n) ? ' ' + yesHint(n) : '') + '\n"' + humanize(d.text) + '"');
      }
      let email = a.email;
      if (!email) { try { const full = fubFetch('people/' + p.id + '?fields=emails', null, 'get'); email = ((full.emails || []).filter(e => !/invalid|bounced/i.test(e.status || ''))[0] || {}).value; } catch (e) {} }
      if (d.emailBody && email && props.getProperty('BCOLV_MAILER_URL')) {
        const n = addPending({kind: 'email', personId: p.id, who: who, email: email, subject: humanize(d.emailSubject || 'Great talking with you'), message: humanize(d.emailBody), at: Date.now()});
        out.push('\n📧 and email them this recap?' + (yesHint(n) ? ' ' + yesHint(n) : '') + '\nSubject: ' + humanize(d.emailSubject || 'Great talking with you') + '\n' + humanize(d.emailBody));
      }
      return say(out.join('\n'));
    }
    if (a.action === 'tag') {
      const p = findOne(a.who);
      if (!p) return say('I couldn\'t find "' + (a.who || '?') + '" in Follow Up Boss.');
      if (p.many) return askWhich(p.many);
      const m = String(a.message || ''), cut = m.split(/remove:/i);
      const clean = x => String(x || '').split(/\s*,\s*/).map(t => t.trim()).filter(Boolean);
      const add = clean(cut[0]), remove = clean(cut[1]).map(t => t.toLowerCase());
      const full = fubFetch('people/' + p.id + '?fields=id,name,tags', null, 'get');
      const tags = (full.tags || []).filter(t => remove.indexOf(t.toLowerCase()) < 0);
      add.forEach(t => { if (!tags.some(x => x.toLowerCase() === t.toLowerCase())) tags.push(t); });
      fubFetch('people/' + p.id, {tags: tags}, 'put');
      fubFetch('notes', {personId: p.id, subject: 'Tags updated', body: (add.length ? 'Added: ' + add.join(', ') : '') + (remove.length ? (add.length ? '\n' : '') + 'Removed: ' + clean(cut[1]).join(', ') : '') + '\n(by ' + name + ' at Julián\'s request)'});
      return say('done ✅ ' + full.name + (add.length ? ' tagged ' + add.join(', ') : '') + (remove.length ? (add.length ? ';' : '') + ' removed ' + clean(cut[1]).join(', ') : '') + '.');
    }
    if (a.action === 'research') {
      const q = String(a.message || text);
      const info = liveInfo(q, true);
      let ans = '';
      try {
        ans = JSON.parse(groqChat(key, props.getProperty('GROQ_MODEL') || ASSISTANT.model, [
          {role: 'system', content: 'You are ' + name + ', Julián\'s AI assistant. He is a Las Vegas Realtor. Answer his question like a sharp, well read friend who knows real estate and lending: 1 to 4 short sentences, plain text, no dashes. Use the LIVE INFO for anything current and say where numbers come from; never invent current numbers or news. Return JSON {"reply": "..."}.'},
          {role: 'user', content: q + info}], {maxTokens: 700})).reply || '';
      } catch (e) { ans = info.replace(/^\s*LIVE INFO[^\n]*\n/, ''); }
      return say(ans || 'I couldn\'t look that up right now. Ask me again in a minute.');
    }
    if (a.action === 'claude') {
      const sh = getSS().getSheetByName(REQUESTS_TAB.name) || ensureTab(getSS(), REQUESTS_TAB);
      sh.appendRow([Utilities.formatDate(new Date(), 'America/Los_Angeles', 'M/d h:mm a'), cell(a.message || text), 'new']);
      // Also a FUB note on Julián's own test contact, where Claude's hourly check picks it up (and texts him back there).
      fubFetch('notes', {personId: Number(props.getProperty('REQUESTS_PERSON_ID') || 2221), subject: 'Claude request', body: a.message || text});
      return say(name + ': got it ✅ "' + (a.message || text).slice(0, 120) + '". Claude checks every hour and will text you when it\'s done.');
    }
    // Honesty guard (Nov 15: "take out all photos" got a chat reply "All photos … have been removed" and nothing ran):
    // a chat reply may never claim she did something. Those requests go to Claude instead, and she says so.
    if (/\b(take|remove|delete|send|add|update|change|move|cancel|schedule|put|make|fix|clear|upload|book|email|text|erase|drop)\b/i.test(text) && !/\?\s*$/.test(a.reply || '') && /\b(i'?ve|i have|i|have been|has been|are now|is now|all set)\b[^.?!]{0,60}\b(removed|deleted|taken (?:down|out|off)|cleared|sent|added|updated|uploaded|scheduled|changed|moved|emailed|texted|booked|cancel+ed|fixed)\b/i.test(a.reply || '')) {
      const sh = getSS().getSheetByName(REQUESTS_TAB.name) || ensureTab(getSS(), REQUESTS_TAB);
      sh.appendRow([Utilities.formatDate(new Date(), 'America/Los_Angeles', 'M/d h:mm a'), cell(text), 'new']);
      fubFetch('notes', {personId: Number(props.getProperty('REQUESTS_PERSON_ID') || 2221), subject: 'Claude request', body: text});
      return say(name + ': I can\'t do that one myself, so nothing changed yet. I passed it to Claude ✅ (checks every hour) and you\'ll get a text when it\'s done.');
    }
    // Facts guard (Dec 10: Shawna said she didn't have Mitch Pielet's phone, which was in Follow Up Boss): a chat reply never says a
    // contact's phone/email/address is missing without looking. She reads the record and answers from it.
    if (/\b(don'?t|do not|didn'?t|can'?t find|no)\b[^.?!]{0,40}\b(phone|number|email|address)\b/i.test(a.reply || '') ||
        /\b(his|her|their|[a-z]+'s)\s+(phone|number|cell|email|address)\b/i.test(text) && !/\d{3}/.test(text)) {
      try {
        let pid = null;
        if (a.who) { const f = findOne(a.who); if (f && f.many) return askWhich(f.many); if (f) pid = f.id; }
        if (!pid) { const lp = JSON.parse(props.getProperty('LAST_PERSON') || 'null'); if (lp && Date.now() - lp.at < 3 * 3600e3) pid = lp.id; }
        if (pid) {
          if (/\b(address|where (he|she|they) live|clark county|county)\b/i.test(text)) {
            const ad = ((fubFetch('people/' + pid + '?fields=addresses', null, 'get').addresses) || []).filter(x => x.street)[0];
            if (!ad) return say(name + ': ' + ownerLookupText(pid));
          }
          return say(name + ': ' + contactFactsText(pid));
        }
      } catch (e) { console.log('Facts guard: ' + e.message); }
    }
    return say(name + ': ' + (a.reply || 'Got it.'));
  };
  const list = Array.isArray(a.actions) && a.actions.length ? a.actions.filter(x => x && x.action).slice(0, 5) : [a];
  if (list.length <= 1) return doAction(list[0] || a);
  list.forEach((x, i) => {
    try { doAction(x); } catch (e) { say('I couldn\'t finish #' + (i + 1) + ' (' + String(e.message).slice(0, 80) + '). Ask me that one again?'); }
    Utilities.sleep(800);
  });
}

// CALL NOTES (Julián, Nov 11): he records a call on his iPhone (business line 702-498-2571), copies the transcript or
// summary from the Notes app and texts it to Shawna ("call notes Lisa" + paste, or the "Send call to Shawna" shortcut).
// Shawna logs the call in Follow Up Boss, tags, sets the follow-up task, suggests a deal move, and drafts the follow-up
// text and email for his YES. Long transcripts are kept whole in the cache (6 h); his message carries a [callnotes:key].
const CALL_NOTES_RE = /^\s*(?:📞\s*)?(?:call\s*notes?|call\s+(?:summary|recap|transcript)|notes?\s+(?:from|on)\s+(?:my\s+)?call|transcript)\b/i;
function stashCallNotes(text) {
  if (!CALL_NOTES_RE.test(text) && !(text.length > 1400 && /transcript|summary|call/i.test(text.slice(0, 400)))) return text.slice(0, 1500);
  const key = 'CN' + Date.now();
  CacheService.getScriptCache().put(key, text.slice(0, 90000), 6 * 3600);
  return text.slice(0, 160).replace(/\s+/g, ' ') + ' [callnotes:' + key + ']';
}
function callNotesParse(full) {
  const props = PropertiesService.getScriptProperties();
  const raw = groqChat(props.getProperty('GROQ_API_KEY'), props.getProperty('GROQ_MODEL') || ASSISTANT.model, [
    {role: 'system', content: 'Julián Crider is a Las Vegas Realtor. He just had a phone call and pasted his notes, the call summary or the transcript (the first line may say who it was with). Today is ' +
      Utilities.formatDate(new Date(), 'America/Los_Angeles', 'EEEE yyyy-MM-dd') + '. Return JSON only:\n' +
      '{"who": "the other person\'s full name (as Julián wrote it, else from the call; empty if unknown)", "phone": "their phone if said", "email": "their email if said", ' +
      '"summary": "2 to 4 short lines: who they are and what was discussed", "details": "key facts, one per line: budget, areas, beds, timeline, pre-approval, must haves, their situation, anything personal worth remembering", ' +
      '"next": "the next step that was agreed", "followup": "YYYY-MM-DD when Julián should follow up (what they agreed, else 2 days from today)", "followupType": "Call, Text, Email, Showing or Follow Up", ' +
      '"tags": "comma separated, only if clear: moved_away, agent, referral_partner, relocation, seller, investor, has_agent, bought_elsewhere, renter, past_client, developer, contractor, vendor", ' +
      '"intent": "not_now, not_interested or empty", "deal": "offer, under_contract, closed, listing or empty", ' +
      '"text": "a short follow-up text from Julián in his voice: thank them, recap one specific thing they said, the next step. Warm, human, light Chris Voss, 1 emoji at most, no dashes", ' +
      '"emailSubject": "short subject", "emailBody": "a short recap email (3 to 6 sentences, plain paragraphs, no signature) if the call had details worth putting in writing, else empty"}'},
    {role: 'user', content: String(full).slice(0, 14000)}], {maxTokens: 1400});
  try { return JSON.parse(raw); } catch (e) { const j = String(raw).match(/\{[\s\S]*\}/); return j ? JSON.parse(j[0]) : {}; }
}

// SHAWNA'S FOLDERS (Julián, Nov 12): his personal notebooks, kept as tabs in the JC Open House Leads sheet so he can
// open them in the Google Sheets app. Golf (swing thoughts, his game), Links (web links he sends), SocialPod, Personal.
// Anything else he names ("put this in my recipes folder") gets its own new folder tab.
const NOTE_FOLDERS = {
  golf: {name: 'Golf Notes', color: '#188038', headers: ['When', 'Note']},
  links: {name: 'Links', color: '#1A73E8', headers: ['When', 'Link', 'Title', 'Note']},
  socialpod: {name: 'SocialPod Notes', color: '#9334E6', headers: ['When', 'Note']},
  personal: {name: 'Personal Notes', color: '#5F6368', headers: ['When', 'Note']},
  meetings: {name: 'Meeting Notes', color: '#0B8043', headers: ['When', 'Note']},
  listings: {name: 'Listings', color: '#B3261E', headers: ['When', 'Address', 'Status', 'Notes']}
};
function noteFolder(folder) {
  const k = String(folder || 'personal').toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim()
    .replace(/^social ?pod.*/, 'socialpod').replace(/^(golf|swing).*/, 'golf').replace(/^(links?|websites?|urls?)$/, 'links').replace(/^(personal|me|self|notes?)$/, 'personal')
    .replace(/^(meetings?|meeting notes?|team meetings?|joey).*/, 'meetings').replace(/^(listings?|properties|inventory|coming soon|renovat\w*).*/, 'listings');
  if (NOTE_FOLDERS[k]) return NOTE_FOLDERS[k];
  const nm = k.replace(/\b\w/g, c => c.toUpperCase()).slice(0, 30) + ' Notes';
  return {name: nm, color: '#E37400', headers: ['When', 'Note']};
}
/** Saves a note (or a link) into one of his folders. Returns a short confirmation. */
function jotNote(folder, text) {
  const f = noteFolder(folder), sh = ensureTab(getSS(), f), when = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'M/d/yyyy h:mm a');
  if (f.name === 'Listings') {  // "123 Main St coming soon", "456 Oak renovating", "123 Main is active now"
    const st = /renovat|rehab|fixing|construction|remodel/i.test(text) ? 'Renovating' : /coming|soon|upcoming|available soon|pocket|off.?market/i.test(text) ? 'Coming soon'
      : /\bactive\b|listed|went live|on the market/i.test(text) ? 'Active' : /pending|under contract|escrow/i.test(text) ? 'Pending' : /sold|closed/i.test(text) ? 'Sold' : 'Coming soon';
    const addr = (String(text).match(/\d{2,6}\s+[A-Za-z0-9 .'#-]{3,60}?(?=,|\s+(?:is|are|was|coming|renovat\w*|active|pending|sold|listed|status|in|by|for|done|will|should|needs?|going)\b|$)/i) || [''])[0].trim();
    if (addr && sh.getLastRow() > 1) {  // already on the list: update its status
      const vals = sh.getRange(2, 2, sh.getLastRow() - 1, 1).getDisplayValues();
      for (let i = 0; i < vals.length; i++) if (vals[i][0] && vals[i][0].toLowerCase().indexOf(addr.toLowerCase().split(' ').slice(0, 2).join(' ')) === 0) {
        sh.getRange(i + 2, 3).setValue(st); sh.getRange(i + 2, 4).setValue(cell(String(text).trim())); sh.getRange(i + 2, 1).setValue(when);
        return 'updated ' + vals[i][0] + ' → ' + st + ' 🏠';
      }
    }
    sh.appendRow([when, cell(addr || String(text).trim().slice(0, 80)), st, cell(String(text).trim())]);
    return 'added to Listings (' + st + ') 🏠';
  }
  if (f.name === 'Links') {
    const urls = String(text).match(/https?:\/\/[^\s<>"]+/g) || [];
    const note = String(text).replace(/https?:\/\/[^\s<>"]+/g, '').replace(/^\s*(save|saved|link|links?)\s*(this|that)?\s*(link)?\s*[:\-]?\s*/i, '').trim();
    urls.forEach(u => {
      let title = '';
      try { const h = UrlFetchApp.fetch(u, {muteHttpExceptions: true, followRedirects: true, headers: {'User-Agent': 'Mozilla/5.0 (Macintosh) Safari/605'}}).getContentText().slice(0, 100000);
        title = ((h.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i) || h.match(/<title[^>]*>([^<]+)/i) || [])[1] || '').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").trim().slice(0, 150); } catch (e) {}
      sh.appendRow([when, u, cell(title), cell(note)]);
    });
    return urls.length ? 'saved to Links 🔗' + (urls.length > 1 ? ' (' + urls.length + ' links)' : '') : 'I didn\'t see a link in that one.';
  }
  sh.appendRow([when, cell(String(text).trim())]);
  return 'saved to ' + f.name.replace(/ Notes$/, '') + ' 📝';
}
/** Reads a folder back: the latest notes, or an answer to his question from what's in it. */
function readNotes(folder, question) {
  const f = noteFolder(folder), sh = getSS().getSheetByName(f.name);
  if (!sh || sh.getLastRow() < 2) return 'your ' + f.name.replace(/ Notes$/, '') + ' folder is empty so far.';
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, f.headers.length).getDisplayValues();
  const lines = rows.map(r => f.name === 'Links' ? r[0] + ' ' + r[1] + (r[2] ? ' (' + r[2] + ')' : '') + (r[3] ? ': ' + r[3] : '') : r[0] + ': ' + r[1]);
  const key = PropertiesService.getScriptProperties().getProperty('GROQ_API_KEY');
  if (question && key) {
    try {
      return JSON.parse(groqChat(key, PropertiesService.getScriptProperties().getProperty('GROQ_MODEL') || ASSISTANT.model, [
        {role: 'system', content: 'You are Shawna, Julián\'s personal assistant. Answer his question using only his saved notes below (newest last). Short and plain, no dashes; list the matching notes or links if that helps. Return JSON {"reply": "..."}.'},
        {role: 'user', content: 'His ' + f.name + ':\n' + lines.join('\n').slice(-9000) + '\n\nHis question: ' + question}], {maxTokens: 700})).reply || '';
    } catch (e) {}
  }
  return f.name + ' (latest):\n' + lines.slice(-8).map(l => '• ' + l.slice(0, 160)).join('\n');
}

/** Runs one of Julián's texts to Shawna with a log and a safety net: if it fails (Mac busy, Groq hiccup), it's queued
 *  and retried by processAssistantQueue a minute later (up to 3 tries), and he's told if it still fails. */
function runBossCommand(text, tries) {
  const lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) {}  // one of his messages at a time, so they don't trip over each other
  try {
    var logRow = shawnaLog('in', text, tries ? 'retry ' + tries : '');
    bossCommand(text, tries);
    shawnaLogDone(logRow, 'ok', text, tries ? 'retry ' + tries : '');
  } catch (err) {
    shawnaLogDone(logRow, 'error', text, err.message);
    const props = PropertiesService.getScriptProperties(), q = JSON.parse(props.getProperty('BOSS_RETRY') || '[]');
    if (tries < 3) { q.push({text: text, tries: tries + 1, at: Date.now() + 60000}); props.setProperty('BOSS_RETRY', JSON.stringify(q)); }
    else {
      try { bbSend(bbE164(props.getProperty('ALERT_TEXT_TO') || props.getProperty('TEST_TEXT_TO')), 'I couldn\'t finish "' + text.slice(0, 60) + '" (' + err.message.slice(0, 120) + '). Try again in a minute?'); }
      catch (e) { fubFetch('notes', {personId: Number(props.getProperty('REQUESTS_PERSON_ID') || 2221), subject: 'Claude request', body: 'Shawna failed 3 times on: ' + text + '\nError: ' + err.message}); }
    }
  } finally { try { lock.releaseLock(); } catch (e) {} }
}

/** "Shawna Log" tab: every message Julián sends her, and what happened (so problems can be traced). Keeps 500 rows. */
function shawnaLog(kind, text, detail) {
  try {
    const ss = getSS(), sh = ss.getSheetByName('Shawna Log') || ensureTab(ss, {name: 'Shawna Log', color: '#6B4FBB', headers: ['When', 'What', 'Message', 'Detail']});
    if (sh.getLastRow() > 3000) sh.deleteRows(2, 300);  // Dec 8: "out" rows (her texts to him) need more room; ~2 weeks
    // "out" rows (Dec 8, Julián: "save a copy of every text she sends you… so you can pull what Shawna texted me this
    // morning") keep the FULL text; his own messages stay at 300 characters.
    const lim = kind === 'out' ? 45000 : 300;
    sh.appendRow([Utilities.formatDate(new Date(), 'America/Los_Angeles', 'M/d h:mm:ss a'), kind, cell(String(text).slice(0, lim)), cell(String(detail || '').slice(0, 300))]);
    return sh.getLastRow();
  } catch (e) { return 0; }
}
/** Marks the message's own "in" row done (one row per message instead of an "in" row plus an "ok" row). */
function shawnaLogDone(row, kind, text, detail) {
  try {
    const sh = getSS().getSheetByName('Shawna Log');
    if (row && sh && String(sh.getRange(row, 3).getValue()) === cell(text.slice(0, 300))) {
      sh.getRange(row, 2).setValue(kind);
      if (detail) sh.getRange(row, 4).setValue(cell(String(detail).slice(0, 300)));
      return;
    }
  } catch (e) {}
  shawnaLog(kind, text, detail);
}

/** Shawna's short-term memory of her texts with Julián (last 16 messages, about the last day of back and forth). */
function bossMemory(role, text) {
  try {
    const props = PropertiesService.getScriptProperties();
    let h = JSON.parse(props.getProperty('BOSS_HISTORY') || '[]').filter(x => Date.now() - x.at < 14 * 864e5);  // 2 weeks
    h.push({r: role, t: String(text).slice(0, 300), at: Date.now()});
    h = h.slice(-30);
    while (JSON.stringify(h).length > 8500) h.shift();  // stay under the 9 KB limit of one Script Property
    props.setProperty('BOSS_HISTORY', JSON.stringify(h));
  } catch (e) {}
}

/** Recent client texts and Shawna's replies (last 30, 3 days), so Julián can ask "who texted me?". */
/** Julián's own numbers (business line, personal phone, test phone, plus OWN_NUMBERS): never "waiting on you". */
function isOwnNumber(ph) {
  const n = bbE164(ph || ''); if (!n) return false;
  const p = PropertiesService.getScriptProperties();
  return [TEXTING.myNumber, p.getProperty('ALERT_TEXT_TO'), p.getProperty('TEST_TEXT_TO'), '+17028751382', '+17024982571', '+17027631554']
    .concat(String(p.getProperty('OWN_NUMBERS') || '').split(',')).map(x => bbE164(x || '')).indexOf(n) >= 0;
}
/** He answered someone himself: their texts stop counting as waiting on him. */
function textLogAnswered(ph) {
  try {
    const props = PropertiesService.getScriptProperties(), n = bbE164(ph || ''), log = JSON.parse(props.getProperty('TEXT_LOG') || '[]');
    let ch = false; log.forEach(x => { if (bbE164(x.phone || '') === n && !x.read && !x.reply) { x.read = 1; ch = true; } });
    if (ch) props.setProperty('TEXT_LOG', JSON.stringify(log));
  } catch (e) {}
}

function textLog(entry) {
  if (entry && isOwnNumber(entry.phone)) return;
  try {
    const props = PropertiesService.getScriptProperties();
    const log = JSON.parse(props.getProperty('TEXT_LOG') || '[]').filter(x => Date.now() - x.at < 3 * 864e5);
    log.push(Object.assign({at: Date.now()}, entry));
    props.setProperty('TEXT_LOG', JSON.stringify(log.slice(-30)));
  } catch (e) {}
}

/** "personal" / "business" from Julián's words (or null if he didn't say). */
function pickCalendar(t) {
  t = String(t || '').toLowerCase();
  if (/business|work|bcolv|office|team/.test(t)) return 'business';
  if (/personal|julian\.crider|gmail|my own|private/.test(t)) return 'personal';
  return null;
}

/** Personal = this account's main calendar (julian.crider@gmail.com). Business = BUSINESS_CALENDAR_ID (default the
 *  bcolv calendar, which must be shared with julian.crider@gmail.com with "Make changes to events"). */
function whichCalendar(which) {
  if (which !== 'business') return CalendarApp.getDefaultCalendar();
  const id = PropertiesService.getScriptProperties().getProperty('BUSINESS_CALENDAR_ID') || 'julianc@bcolv.com';
  try { return CalendarApp.getCalendarById(id) || (CalendarApp.subscribeToCalendar(id), CalendarApp.getCalendarById(id)); } catch (e) { return null; }
}

/** Shawna phones a number through Vapi (VAPI_API_KEY = Vapi private key, VAPI_ASSISTANT_ID, VAPI_PHONE_NUMBER_ID).
 *  Only used for Julián himself for now: AI calls to clients need their prior consent (FCC). */
function vapiCall(number, topic) {
  const p = PropertiesService.getScriptProperties(), key = p.getProperty('VAPI_API_KEY');
  if (!key || !p.getProperty('VAPI_ASSISTANT_ID') || !p.getProperty('VAPI_PHONE_NUMBER_ID')) return {ok: false, error: 'add VAPI_API_KEY, VAPI_ASSISTANT_ID and VAPI_PHONE_NUMBER_ID in Script Properties'};
  const body = {assistantId: p.getProperty('VAPI_ASSISTANT_ID'), phoneNumberId: p.getProperty('VAPI_PHONE_NUMBER_ID'), customer: {number: number, name: 'Julian'},
    assistantOverrides: {firstMessage: 'Hey Julian, it\'s Shawna. ' + (topic ? 'You wanted to talk about ' + topic + '. ' : '') + 'What can I do for you?'}};
  const res = UrlFetchApp.fetch('https://api.vapi.ai/call', {method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: {Authorization: 'Bearer ' + key}, payload: JSON.stringify(body)});
  if (res.getResponseCode() >= 300) return {ok: false, error: 'Vapi ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 160)};
  return {ok: true};
}

/** Turns text into an MP3 in Shawna's ElevenLabs voice (ELEVENLABS_API_KEY, ELEVENLABS_VOICE_ID = the same voice as on
 *  her Vapi calls). "Julián" is written "Julian" so she says it the way he does. */
function shawnaVoice(text) {
  const p = PropertiesService.getScriptProperties();
  const res = UrlFetchApp.fetch('https://api.elevenlabs.io/v1/text-to-speech/' + p.getProperty('ELEVENLABS_VOICE_ID') + '?output_format=mp3_44100_128', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: {'xi-api-key': p.getProperty('ELEVENLABS_API_KEY')},
    payload: JSON.stringify({text: String(text).replace(/Julián/g, 'Julian'), model_id: p.getProperty('ELEVENLABS_MODEL') || 'eleven_multilingual_v2'})});
  if (res.getResponseCode() >= 300) throw new Error('ElevenLabs ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 160));
  return res.getBlob().setName('Shawna.mp3');
}

/** Run once after adding the ElevenLabs keys: texts Julián's personal phone a sample voice memo. */
function testVoiceMemo() {
  const p = PropertiesService.getScriptProperties(), to = bbE164(p.getProperty('ALERT_TEXT_TO') || p.getProperty('TEST_TEXT_TO'));
  const r = bbSend(to, 'Test voice memo from Shawna 👇🏾'); Utilities.sleep(1500);
  bbPostAttachment(to, r && r.service, shawnaVoice("Hi Julian, it's Shawna. If you can hear this, voice memos are working. Talk soon."));
  console.log('Sent. Check your personal phone.');
}

/** True if this number is saved in Julián's iPhone contacts (synced to the texting Mac), i.e. someone he knows personally. */
function macContactByPhone(e164) {
  try {
    const want = String(e164).replace(/\D/g, '').slice(-10);
    const props = PropertiesService.getScriptProperties();
    let digits = null;
    const cached = CacheService.getScriptCache().get('MAC_PHONES');
    if (cached) digits = JSON.parse(cached);
    else {
      digits = [];
      (bbApi('contact').data || []).forEach(c => (c.phoneNumbers || []).forEach(n => digits.push(String(n.address || '').replace(/\D/g, '').slice(-10))));
      CacheService.getScriptCache().put('MAC_PHONES', JSON.stringify(digits).slice(0, 99000), 21600);
    }
    return digits.indexOf(want) >= 0;
  } catch (e) { return true; }  // can't check: play it safe and treat as personal
}

/** Finds a person in the contacts on Julián's phone (iCloud contacts synced to the texting Mac, via BlueBubbles). */
function macContact(who) {
  try {
    const want = String(who || '').toLowerCase().trim();
    if (!want) return null;
    const list = (bbApi('contact').data || []);
    const nm = c => (c.displayName || [c.firstName, c.lastName].filter(Boolean).join(' ')).trim();
    const hits = list.filter(c => nm(c).toLowerCase() === want).concat(list.filter(c => nm(c).toLowerCase().indexOf(want) >= 0));
    const c = hits[0];
    if (!c) return null;
    const phone = ((c.phoneNumbers || [])[0] || {}).address || '', email = ((c.emails || [])[0] || {}).address || '';
    return phone || email ? {name: nm(c), phone: phone, email: email} : null;
  } catch (e) { console.log('Mac contacts: ' + e.message); return null; }
}

/** Calls the "Shawna Mailer" web app running inside julianc@bcolv.com (email + business calendar). */
/** The bcolv mailer's version (cached 6 h); 0 when it can't be read. */
function mailerVersion() {
  const c = CacheService.getScriptCache(), hit = c.get('MAILER_V');
  if (hit) return Number(hit);
  let v = 0; try { v = Number((bcolvCall({action: 'version'}) || {}).version) || 0; } catch (e) {}
  c.put('MAILER_V', String(v), 21600);
  return v;
}
function bcolvCall(payload) {
  const props = PropertiesService.getScriptProperties(), url = props.getProperty('BCOLV_MAILER_URL');
  if (!url) return {ok: false, error: 'bcolv mailer not set up'};
  const res = UrlFetchApp.fetch(url, {method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify(Object.assign({key: props.getProperty('BCOLV_MAILER_KEY')}, payload))});
  try { return JSON.parse(res.getContentText()); } catch (e) { return {ok: false, error: 'mailer answered ' + res.getResponseCode()}; }
}

/** Run once after updating the Shawna Mailer: adds a 5-minute test event to the business calendar tomorrow at 8am. */
function testBusinessCalendar() {
  const t = new Date(); t.setDate(t.getDate() + 1); t.setHours(8, 0, 0, 0);
  console.log(JSON.stringify(bcolvCall({action: 'event', title: 'Test from Shawna (delete me)', start: t.toISOString(), end: new Date(t.getTime() + 5 * 6e4).toISOString(), description: 'Business calendar test'})));
}

/** Sends an email FROM julianc@bcolv.com through the small "Shawna Mailer" script in that account. */
function sendFromBcolv(to, subject, text, attachments, plain, rawHtml) {
  // Nov 20: the 🦃 in the Thanksgiving subject arrived as "������" (emoji outside the basic plane break in Gmail subjects).
  // Subjects never carry emoji; the body keeps them.
  // Mailer v6+ (MailApp) sends emoji subjects correctly; older mailers still get them stripped.
  if (mailerVersion() < 6) subject = String(subject || '').replace(/[\u{10000}-\u{10FFFF}\u2600-\u27BF\uFE0F\u200D]/gu, '').replace(/\s{2,}/g, ' ').replace(/\s+([,.)])/g, '$1').trim();
  const props = PropertiesService.getScriptProperties(), url = props.getProperty('BCOLV_MAILER_URL');
  if (!url) return {ok: false, error: 'bcolv mailer not set up'};
  const html = String(text).split(/\n{2,}/).map(par => '<p style="margin:0 0 12px">' + par.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>') + '</p>').join('') +
    (plain ? '' : '<p style="margin:0">Julián</p>' + EMAIL_FOOTER);
  // Dec 14 (Julián: "has he opened the email?"): every bcolv email carries a 1x1 open pixel (see emailPixel).
  const px = emailPixel(to, subject);
  if (px && rawHtml) rawHtml = /<\/body>/i.test(rawHtml) ? rawHtml.replace(/<\/body>/i, px + '</body>') : rawHtml + px;
  const res = UrlFetchApp.fetch(url, {method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    // Dec 12: rawHtml = a full designed email (the newsletter); text stays the plain-text version for clients that need it.
    payload: JSON.stringify({key: props.getProperty('BCOLV_MAILER_KEY'), to: to, subject: subject, text: plain ? text : text + '\n\nJulián', html: rawHtml || ('<div style="font:15px/1.6 Helvetica,Arial,sans-serif;color:#111">' + html + px + '</div>'), attachments: attachments || undefined})});
  try { return JSON.parse(res.getContentText()); } catch (e) { return {ok: false, error: 'mailer answered ' + res.getResponseCode()}; }
}

// ============================================================
// EMAIL OPENS (Dec 14, Julián: "has he opened the email?"). Emails from julianc@bcolv.com go out through the mailer
// (Gmail), which FUB can't track. Each one now carries a 1x1 image from this web app (?action=px&k=<token>); the
// "Email Tracking" tab holds token → to/subject/opens. First open → FUB note "Opened email: <subject>" + tag Opened Email.
// A reopen 12+ h later adds "Opened email again". No texts to Julián (his ask): Shawna and Claude look it up when asked. Limits: email apps that block images never count;
// Apple Mail Privacy Protection can count an open nobody read. EMAIL_TRACKING=off stops the pixel.
// ============================================================
let TRACK_NOTIFY = false;
const TRACK_TAB = {name: 'Email Tracking', color: '#16a085', headers: ['Sent', 'Token', 'To', 'Subject', 'Opens', 'First open', 'Last open', 'Notify']};
function emailPixel(to, subject) {
  try {
    if (PropertiesService.getScriptProperties().getProperty('EMAIL_TRACKING') === 'off') return '';
    const addr = String(to || '').toLowerCase();
    if (!addr || addr === String(NOTIFY_EMAIL).toLowerCase() || /julianc@bcolv\.com|julian\.crider@gmail\.com/.test(addr)) return '';
    const k = Utilities.getUuid().replace(/-/g, '').slice(0, 20);
    ensureTab(getSS(), TRACK_TAB).appendRow([new Date(), k, cell(String(to).slice(0, 200)), cell(String(subject || '').slice(0, 200)), 0, '', '', TRACK_NOTIFY ? 'yes' : '']);
    return '<img src="' + TEXTING.webApp + '?action=px&k=' + k + '" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;opacity:0">';
  } catch (e) { console.log('Email pixel: ' + e.message); return ''; }
}
function emailOpened(k) {
  if (!/^[a-f0-9]{20}$/.test(k)) return;
  const lock = LockService.getScriptLock(); if (!lock.tryLock(8000)) return;
  try {
    const sh = getSS().getSheetByName(TRACK_TAB.name); if (!sh) return;
    const hit = sh.getRange('B:B').createTextFinder(k).matchEntireCell(true).findNext(); if (!hit) return;
    const row = hit.getRow(), r = sh.getRange(row, 1, 1, 8).getValues()[0], now = new Date();
    if (now - new Date(r[0]) < 20e3) return;  // a mail scanner fetching images on delivery, not a person
    const opens = Number(r[4] || 0) + 1, last = r[6] ? new Date(r[6]) : null;
    sh.getRange(row, 5, 1, 3).setValues([[opens, r[5] || now, now]]);
    const again = last && now - last > 12 * 36e5;
    if (opens > 1 && !again) return;
    const to = String(r[2]).split(/\s*,\s*/)[0], subject = String(r[3]);
    let p = null;
    try { p = (fubFetch('people?email=' + encodeURIComponent(to) + '&fields=id,name,firstName,tags', null, 'get').people || [])[0] || null; } catch (e) {}
    const who = (p && p.name) || to, when = ptDate(now.toISOString(), 'EEE h:mm a');
    if (p) {
      try { fubFetch('notes', {personId: p.id, subject: (again ? 'Opened email again: ' : 'Opened email: ') + subject.slice(0, 120), body: 'Opened ' + when + (again ? ' (' + opens + ' opens so far)' : '') + ' (open pixel on the email from julianc@bcolv.com).'}); } catch (e) {}
    }
    if (p && opens === 1) {
      try { const t = p.tags || []; if (t.indexOf('Opened Email') < 0 && !isTestPerson(p)) fubFetch('people/' + p.id, {tags: t.concat(['Opened Email'])}, 'put'); } catch (e) {}
    }
    // No text to Julián (his ask, Dec 14: "I just need you and Shawna to be able to look"): the FUB note is what Shawna and Claude read.
  } finally { lock.releaseLock(); }
}

/** Run once after setting BCOLV_MAILER_URL/KEY: emails Julián's personal Gmail from bcolv as a test. */
function testBcolvMailer() {
  console.log(JSON.stringify(sendFromBcolv(NOTIFY_EMAIL, 'Shawna mailer test', 'If you can read this, Shawna can send email from your bcolv address.')));
}

// ============================================================
// SHAWNA ON THE PHONE (Vapi). Missed calls forward to a Vapi number where Shawna answers (Groq model). When a call
// ends, Vapi posts an "end-of-call-report" to this web app (?vapi=VAPI_KEY). We find the caller in Follow Up Boss by
// phone (or create them, source "Phone call"), add a note with the summary, transcript and recording link, and create
// one "call them back" task (they reached out, so this fits the inbound-only rule). No texts: a call isn't text consent.
// Setup: run setupVoice once; it prints the Server URL to paste into the Vapi assistant.
// ============================================================
function vapiWebhook(e) {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('VAPI_KEY') || e.parameter.vapi !== props.getProperty('VAPI_KEY')) return json({status: 'ignored'});
  const m = (JSON.parse((e.postData && e.postData.contents) || '{}').message) || {};
  if (m.type === 'tool-calls') {  // Shawna asks, at the start of a call: who is this caller?
    const caller = bbE164((((m.call || {}).customer) || (m.customer || {})).number || '');
    return json({results: (m.toolCallList || []).map(c => ({toolCallId: c.id, result: vapiLookup(caller)}))});
  }
  if (m.type !== 'end-of-call-report') return json({status: 'ok'});
  try { return vapiEndOfCall(m, props); }
  catch (err) {
    console.log('Vapi call: ' + err.message);
    const cnum = bbE164((((m.call || {}).customer) || {}).number || '');
    try { notifyJulian('📞 A call came in', 'Shawna took a call' + (cnum ? ' from ' + cnum.slice(2).replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3') : '') + ' but I couldn\'t log it (' + String(err.message).slice(0, 90) + '). ' + String((m.analysis && m.analysis.summary) || m.summary || '').slice(0, 200)); } catch (e) {}
    return json({status: 'error'});
  }
}
/** Phone numbers of everyone on the Follow Up Boss account (Joey, Tana…), cached 6 h. Calls from them are team calls. */
// Team members who aren't Follow Up Boss users (Julián, Nov 12): Kayleigh on the team, Lily = Joey's assistant.
const TEAM_EXTRA = '7029854247 Kayleigh, 9253957855 Lily';
// Team emails (Nov 14, Julián: "I should be able to tell Shawna to email someone who isn't in my database").
// More can be added in the Settings tab as TEAM_EMAILS "joey joeyd@bcolv.com, tana tana@bcolv.com".
const TEAM_EMAILS = 'joey joeyd@bcolv.com';
function teamEmailFor(name) {
  const n = String(name || '').toLowerCase().trim().split(/\s+/)[0]; if (!n) return '';
  const list = (TEAM_EMAILS + ',' + (PropertiesService.getScriptProperties().getProperty('TEAM_EMAILS') || '')).split(',');
  for (const x of list) { const m = x.trim().match(/^([a-z]+)\s+(\S+@\S+)$/i); if (m && m[1].toLowerCase() === n) return m[2]; }
  return '';
}
function teamNumbers() { return Object.keys(teamDirectory()); }
/** {phone: name} for the team: Follow Up Boss users (not Julián) + TEAM_NUMBERS ("7025551234 Joey, 7025559876 Tana" or bare numbers). */
function teamDirectory() {
  const c = CacheService.getScriptCache(), hit = c.get('TEAM_DIR2');
  if (hit) return JSON.parse(hit);
  const dir = {};
  try { (fubFetch('users?limit=50', null, 'get').users || []).forEach(u => { if (u.id === 2) return; [u.phone, u.mobilePhone, u.cellPhone].forEach(x => { const n = bbE164(x || ''); if (n) dir[n] = u.name; }); }); } catch (e) {}
  (TEAM_EXTRA + ',' + (PropertiesService.getScriptProperties().getProperty('TEAM_NUMBERS') || '')).split(',').forEach(x => {
    const n = bbE164((String(x).match(/[\d()+.\s-]{10,}/) || [''])[0]); if (!n) return;
    dir[n] = String(x).replace(/[\d()+.-]/g, '').trim() || dir[n] || 'a team member';
  });
  c.put('TEAM_DIR2', JSON.stringify(dir), 6 * 3600);
  return dir;
}
/** True only if this Follow Up Boss contact belongs to Julián (never write calls into Joey's or Tana's contacts). */
function isMine(personId) {
  try {
    const me = Number(PropertiesService.getScriptProperties().getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id;
    const p = fubFetch('people/' + personId + '?fields=id,assignedUserId', null, 'get');
    return !p.assignedUserId || p.assignedUserId === me;
  } catch (e) { return false; }  // can't even read it: it's someone else's
}

// SHAWNA NOTES (Dec 9, Julián: "have her on a three way call to listen in… record the calls… like a stenographer in a court room").
// A second Vapi phone number with its own assistant, "Shawna Notes". Julián merges it into any call (Add Call → Shawna Notes →
// Merge). She says one recording-notice line (Nevada all-party consent, NRS 200.620) and then stays silent. Which NUMBER was
// called tells her apart from the main Shawna, so missed-call forwarding to her main number is unchanged. After the call the
// transcript goes through the same call-notes path as his pasted iPhone notes (FUB call log + note, follow-up task, tags,
// drafted follow-up for his YES) and the recording is texted to him. setupNotetaker (hourly hook, or GET ?action=notesetup)
// creates the assistant + a free Vapi number once and texts him the number; NOTETAKER=off stops it.
const NOTES_LINE = 'Hi, this is Shawna, Julián\'s assistant. This call is being recorded for notes.';
function notesPrompt() {
  return 'You are a silent note taker on a phone call between Julián Crider, a Las Vegas Realtor, and someone else. ' +
    'You have ALREADY said your one line. From now on you NEVER speak. Every reply you give must be completely empty: ' +
    'no words, no greetings, no "okay", no "mm-hmm", no answers, no questions, no punctuation. Even if someone talks to you, ' +
    'asks you a question or says your name, your reply is empty. Never end the call.';
}
function notesAssistantBody(main) {
  const props = PropertiesService.getScriptProperties(), url = TEXTING.webApp + '?vapi=' + props.getProperty('VAPI_KEY');
  const mm = (main && main.model) || {};
  const body = {
    name: 'Shawna Notes',
    firstMessage: NOTES_LINE, firstMessageMode: 'assistant-speaks-first',
    model: {provider: mm.provider || 'openai', model: mm.model || 'gpt-4o-mini', temperature: 0, maxTokens: 50,
      messages: [{role: 'system', content: notesPrompt()}]},
    transcriber: {provider: 'deepgram', model: 'nova-3', language: 'multi'},
    maxDurationSeconds: 3600, silenceTimeoutSeconds: 1800,
    server: {url: url}, serverMessages: ['end-of-call-report'],
    metadata: {mode: 'notes'}
  };
  if (main && main.voice) body.voice = main.voice;
  return body;
}
function setupNotetaker(force) {
  const props = PropertiesService.getScriptProperties();
  if (String(props.getProperty('NOTETAKER') || '').toLowerCase() === 'off') return 'off';
  const key = props.getProperty('VAPI_API_KEY'), mainId = props.getProperty('VAPI_ASSISTANT_ID');
  if (!key || !props.getProperty('VAPI_KEY')) return 'Vapi is not connected (VAPI_API_KEY / VAPI_KEY missing).';
  const api = (method, path, body) => { const r = UrlFetchApp.fetch('https://api.vapi.ai/' + path, {method: method, muteHttpExceptions: true,
    contentType: 'application/json', headers: {Authorization: 'Bearer ' + key}, payload: body ? JSON.stringify(body) : undefined});
    let j = {}; try { j = JSON.parse(r.getContentText() || '{}'); } catch (e) {} return {code: r.getResponseCode(), j: j, text: r.getContentText()}; };
  const ver = 'v1:' + Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, notesPrompt() + NOTES_LINE + TEXTING.webApp));
  let aid = props.getProperty('NOTES_ASSISTANT_ID'), num = props.getProperty('NOTES_NUMBER');
  if (aid && num && props.getProperty('NOTES_VER') === ver && !force) return 'ready';
  // Failed tries wait 6 hours (so the hourly hook doesn't hammer Vapi), unless forced.
  if (!force && Date.now() - Number(props.getProperty('NOTES_TRY') || 0) < 6 * 36e5) return 'waiting';
  props.setProperty('NOTES_TRY', String(Date.now()));
  let main = null;
  if (mainId) { const g = api('get', 'assistant/' + mainId); if (g.code < 300) main = g.j; }
  const body = notesAssistantBody(main);
  // Vapi rejects fields it doesn't know ("property x should not exist"): drop those and try again (up to 3 times).
  const send = (method, path) => { let r; for (let i = 0; i < 4; i++) { r = api(method, path, body);
    const bad = (JSON.stringify(r.j.message || '').match(/property ([\w.]+) should not exist/g) || []).map(x => x.split(' ')[1]);
    if (r.code !== 400 || !bad.length) break;
    bad.forEach(k => { const ks = k.split('.'); let o = body; while (ks.length > 1 && o) o = o[ks.shift()]; if (o) delete o[ks[0]]; }); } return r; };
  if (aid) {
    const u = send('patch', 'assistant/' + aid);
    if (u.code === 404) aid = '';
    else if (u.code >= 300) { props.setProperty('NOTES_LAST', 'assistant update ' + u.code + ': ' + u.text.slice(0, 160)); return props.getProperty('NOTES_LAST'); }
  }
  if (!aid) {
    const c = send('post', 'assistant');
    if (c.code >= 300 || !c.j.id) { props.setProperty('NOTES_LAST', 'assistant create ' + c.code + ': ' + c.text.slice(0, 160)); return props.getProperty('NOTES_LAST'); }
    aid = c.j.id; props.setProperty('NOTES_ASSISTANT_ID', aid);
  }
  props.setProperty('NOTES_VER', ver);
  if (!num) {
    // Free Vapi numbers come only from some area codes: Las Vegas first, then nearby/West, then anything US.
    let made = null, why = '', whys = [];
    for (const ac of ['702', '725', '775', '928', '480', '602', '623', '520', '909', '951', '760', '619', '858', '213', '310', '323', '415', '628', '650', '510', '408', '503', '206', '801', '720', '303', '512', '737', '214', '469', '312', '646', '917', '305']) {
      const r = api('post', 'phone-number', {provider: 'vapi', name: 'Shawna Notes', assistantId: aid, numberDesiredAreaCode: ac});
      if (r.code < 300 && r.j.id) { made = r.j; break; }
      why = r.code + ': ' + JSON.stringify(r.j.message || r.text).slice(0, 140); whys.push(ac + ' ' + why.slice(0, 70));
      if (r.code === 401 || r.code === 403 || /limit|maximum|quota|upgrade/i.test(r.text)) break;  // not an area-code problem
    }
    if (!made) why = whys.slice(0, 3).join(' | ') + (whys.length > 3 ? ' … (' + whys.length + ' area codes tried)' : '');
    if (!made) {
      props.setProperty('NOTES_LAST', 'number ' + why);
      if (!props.getProperty('NOTES_ASKED')) {
        props.setProperty('NOTES_ASKED', '1');
        try { bossTextSafe('📞 Shawna Notes is built, but Vapi wouldn\'t give me a phone number for it (' + why.slice(0, 80) + '). In Vapi: Phone Numbers → Create Phone Number → Free Vapi Number → pick 702 → then in "Inbound" choose the assistant "Shawna Notes". Tell me when it\'s done.'); } catch (e) {}
      }
      return props.getProperty('NOTES_LAST');
    }
    props.setProperty('NOTES_NUMBER_ID', made.id);
    num = bbE164(made.number || '') || String(made.number || made.sipUri || made.id);
    props.setProperty('NOTES_NUMBER', num);
    const pretty = /^\+1\d{10}$/.test(num) ? num.slice(2).replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3') : num;
    try { bossTextSafe('📞 Shawna Notes is ready: ' + pretty + '\n\nSave it in your contacts as "Shawna Notes". On any call: Add Call → Shawna Notes → Merge. I say one line that the call is being recorded, then I stay quiet and listen. When you hang up I log the call, set the follow-up and text you the recording.\n\nWant to test it first? Call your Google Voice number, merge me in, talk for a minute, then hang up.'); } catch (e) {}
  }
  props.setProperty('NOTES_LAST', 'ready ' + new Date().toISOString().slice(0, 16));
  return 'ready: ' + num;
}
/** The call was on the Shawna Notes number / assistant (a merged call Julián wants recorded), not a caller for main Shawna. */
function isNotesCall(m, props) {
  const call = m.call || {}, aid = props.getProperty('NOTES_ASSISTANT_ID'), nid = props.getProperty('NOTES_NUMBER_ID');
  return !!((aid && (call.assistantId === aid || (m.assistant && m.assistant.id === aid))) || (nid && call.phoneNumberId === nid) ||
    (m.assistant && m.assistant.name === 'Shawna Notes') || (call.metadata && call.metadata.mode === 'notes'));
}
function notesEndOfCall(m, props) {
  const call = m.call || {}, transcript = String(m.transcript || (m.artifact && m.artifact.transcript) || '');
  const rec = m.recordingUrl || (m.artifact && m.artifact.recordingUrl) || '';
  const mins = m.durationSeconds ? Math.round(m.durationSeconds / 6) / 10 + ' min' : '';
  const lines = transcript.split('\n').map(l => l.trim()).filter(Boolean);
  const heard = lines.filter(l => !/^(AI|Assistant|Bot)\s*:/i.test(l)).map(l => l.replace(/^(User|Customer|Caller)\s*:\s*/i, 'Speaker: '));
  // Did she talk after her one line? Tell him, so the silent mode can be fixed (Dec 9: Vapi has no true listen-only switch).
  const spoke = lines.filter(l => /^(AI|Assistant|Bot)\s*:/i.test(l)).map(l => l.replace(/^\w+\s*:\s*/, '')).filter(t => t && t.replace(/[^a-z]/gi, '').length > 2 && !/recorded for notes/i.test(t));
  if (rec) { try { queueCallAudio(rec, '', mins, String(call.id || m.callId || '')); } catch (e) { console.log('Notes audio: ' + e.message); } }
  const words = heard.join(' ').split(/\s+/).length;
  props.setProperty('NOTES_LAST', 'call ' + new Date().toISOString().slice(0, 16) + ' · ' + mins + ' · ' + words + ' words' + (spoke.length ? ' · spoke ' + spoke.length : ''));
  if (spoke.length) { try { bossTextSafe('⚠️ Shawna Notes talked during that call (' + spoke.length + 'x, e.g. "' + spoke[0].slice(0, 60) + '"). I\'ll tune her to stay quiet.'); } catch (e) {} }
  if (words < 15) { try { bossTextSafe('📞 Shawna Notes was on a call' + (mins ? ' (' + mins + ')' : '') + ' but heard almost nothing, so there are no notes. If that was a real call, make sure you tapped Merge.'); } catch (e) {} return json({status: 'ok'}); }
  const text = 'call notes\n(Recorded by ' + assistantName() + ' on a merged call' + (mins ? ', ' + mins : '') + '. Both people show as "Speaker": one is Julián, the Realtor; the other is who the call was with.)\n' + heard.join('\n');
  // Queued (processAssistantQueue, within a minute): the call-notes work makes several AI and Follow Up Boss calls.
  const q = JSON.parse(props.getProperty('BOSS_RETRY') || '[]');
  q.push({text: stashCallNotes(text.slice(0, 85000)), tries: 0, at: Date.now()});
  props.setProperty('BOSS_RETRY', JSON.stringify(q));
  return json({status: 'ok'});
}

function vapiEndOfCall(m, props) {
  if (isNotesCall(m, props)) return notesEndOfCall(m, props);
  const call = m.call || {}, num = bbE164(((call.customer || {}).number) || '');
  let summary = (m.analysis && m.analysis.summary) || m.summary || '';
  const transcript = String(m.transcript || (m.artifact && m.artifact.transcript) || '').slice(0, 6000);
  const rec = m.recordingUrl || (m.artifact && m.artifact.recordingUrl) || '';
  const mins = m.durationSeconds ? Math.round(m.durationSeconds / 6) / 10 + ' min' : '';
  // Julián, Nov 14: like a voicemail, the call recording comes to him by text right after the summary (queued, so a
  // sleeping Mac doesn't lose it; processAssistantQueue sends it within a minute or two).
  // Dec 6 (Julián: "people who won't even say why they're calling… I'm not chasing them"): a hang-up (the caller never said a
  // word) gets no recording text, no alert, no call-back task, and an unknown number isn't added to Follow Up Boss.
  const hungUp = !/(^|\n)\s*(User|Customer|Caller)\s*:/i.test(transcript) || /no (caller )?(information|details)|did not provide any|^no summary/i.test(String(summary || ''));
  if (rec && !hungUp) { try { queueCallAudio(rec, num, mins, String((m.call || {}).id || m.callId || '')); } catch (e) { console.log('Call audio: ' + e.message); } }
  // Nov 25 (Julián: "I called Shawna at 1:40am and it went to my voicemail"; FUB showed "Call with Shawna (0 min)", no transcript):
  // a call that ends within seconds with nothing said is a failed answer, not a hang-up we can explain. Keep Vapi's endedReason
  // and tell Julián right away (his own test calls too), so a broken phone line never goes unnoticed.
  const ended = String(m.endedReason || call.endedReason || '');
  if (!/User:/i.test(transcript) && Number(m.durationSeconds || 0) < 10 && !/customer-ended-call|customer-did-not-answer/.test(ended)) {
    try { bossTextSafe('⚠️ Shawna\'s phone line dropped a call from ' + (num ? num.slice(2).replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3') : 'a caller') + ' after ' + Math.round(Number(m.durationSeconds || 0)) + ' seconds' +
      (ended ? ' (Vapi says: ' + ended + ')' : '') + '. If it keeps happening, check Vapi → Call Logs and your Vapi credit balance.'); } catch (e) {}
  }
  let callerName = '', recapInfo = null;
  if (transcript && props.getProperty('GROQ_API_KEY')) {
    try {
      const r = JSON.parse(groqChat(props.getProperty('GROQ_API_KEY'), props.getProperty('GROQ_MODEL') || ASSISTANT.model, [
        {role: 'system', content: 'This is a phone call answered by ' + assistantName() + ', the AI assistant of Julián, a real estate agent. Summarize it for Julián in 2 or 3 short sentences: who called, what they want (timeline, price range, area, pre-approval, agent status if mentioned), and the next step. No dashes. Also give the CALLER\'s name only if the caller said it (never the assistant\'s or Julián\'s name). textOk: true ONLY if the caller clearly agreed to get a text: they said yes when asked, OR they asked to be texted themselves ("just text me", "text me the details"). appointment: the date, time, type and place of any appointment that was booked or that the caller asked Julián to put on his calendar (a showing, open house, team meeting, dinner, call), as a short title like "Team meeting with Joey at the office", else empty. appointmentISO: the appointment start as YYYY-MM-DDTHH:mm in Las Vegas time (today is ' + Utilities.formatDate(new Date(), 'America/Los_Angeles', 'EEEE yyyy-MM-dd') + '), else empty. minutes: its length (default 30). deal: offer, under_contract, closed or listing if the caller said so, else empty. recap: 1 or 2 warm sentences to the caller recapping what they talked about and the next step, written as ' + assistantName() + ' (no dashes). This text IS the recap: never say you will text or send a recap. Return JSON {"summary": "...", "name": "caller full name or empty", "textOk": true|false, "appointment": "...", "appointmentISO": "...", "minutes": 30, "deal": "...", "recap": "...", "realEstate": true|false}. realEstate: false when the caller reached the wrong number, wanted another business (a doctor, an optical or eye department, a store, any office that is not Julián), is a robocall or recorded message ("press 2", tax relief, warranties, debt, loans, "final notice"), a scam or a sales pitch, or called about something that has nothing to do with buying, selling, renting, investing in or building real estate; otherwise true.'},
        {role: 'user', content: transcript.slice(0, 5000)}]));
      if (!summary) summary = humanize(r.summary || '');
      callerName = String(r.name || '').trim();
      recapInfo = {ok: r.textOk === true, appt: String(r.appointment || '').trim(), iso: String(r.appointmentISO || ''), minutes: Number(r.minutes) || 30, deal: String(r.deal || ''), recap: humanize(r.recap || ''), notRE: r.realEstate === false};
      if (/^(no|unknown|shawna|juli[aá]n)\b/i.test(callerName)) callerName = '';
    } catch (e) {}
  }
  const boss0 = bbE164(props.getProperty('ALERT_TEXT_TO') || props.getProperty('TEST_TEXT_TO') || '');
  const fmtNum = n => n ? n.slice(2).replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3') : 'an unknown number';
  const mate = num && num !== boss0 ? teamDirectory()[num] : '';
  if (mate) {  // Joey / Tana: Shawna works for Julián here too. Their request goes to him only, never into anyone's CRM.
    let added = '';
    const tm = recapInfo && recapInfo.iso.match(/(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
    if (tm) {
      try {
        const start = Utilities.parseDate(tm[1] + ' ' + tm[2], 'America/Los_Angeles', 'yyyy-MM-dd HH:mm'), end = new Date(start.getTime() + (recapInfo.minutes || 60) * 6e4);
        const title = recapInfo.appt || ('Meeting with ' + mate);
        const cal = CalendarApp.getDefaultCalendar();
        if (!cal.getEvents(new Date(start.getTime() - 6e4), new Date(start.getTime() + 6e4)).some(e => e.getTitle() === title))
          cal.createEvent(title, start, end, {description: 'Set by ' + mate + ' on a call with ' + assistantName() + '.\n' + String(summary || '')});
        added = '\n📅 Added to your calendar: ' + title + ', ' + Utilities.formatDate(start, 'America/Los_Angeles', "EEE MMM d 'at' h:mm a") + '.';
      } catch (e) { added = '\n(I couldn\'t add it to your calendar: ' + String(e.message).slice(0, 80) + ')'; }
    }
    // Teammates always get the recap text (colleagues who called; Julián, Nov 12). Never logged in anyone's CRM.
    let sentRecap = '';
    if (recapInfo && (recapInfo.recap || recapInfo.appt)) {
      try {
        const first = String(mate).split(/[\s(]/)[0];
        bbSend(num, 'Hi ' + first + ', it\'s ' + assistantName() + ', Julián\'s assistant 👋🏾 Thanks for calling! ' + (recapInfo.recap || '') +
          (recapInfo.appt ? ' You\'re set for ' + recapInfo.appt + '.' : '') + ' I let Julián know.');
        sentRecap = '\n💬 Recap texted to ' + first + '.';
      } catch (e) { sentRecap = '\n(The recap text to ' + mate + ' didn\'t go: ' + String(e.message).slice(0, 60) + ')'; }
    }
    notifyJulian('📞 ' + mate + ' called', String(summary || 'no summary').slice(0, 400) + added + sentRecap + (rec ? '\nRecording: ' + rec : ''), '', mate);
    return json({status: 'team'});
  }
  let person = null;
  if (num && hungUp && num !== boss0) {  // Dec 6: never chase a hang-up; only someone already in FUB gets a note
    const known = (fubFetch('people?limit=1&fields=id&phone=' + encodeURIComponent(num.slice(2)), null, 'get').people || [])[0];
    if (!known) { console.log('Hang-up from ' + num + ', not added'); return json({status: 'hang-up'}); }
  }
  if (num) person = (fubFetch('people?limit=1&fields=id,firstName,lastName&phone=' + encodeURIComponent(num.slice(2)), null, 'get').people || [])[0];
  // Dec 7 (Julián: "Lucy and Ashley are obviously not leads so they don't need to go to Follow Up Boss"): a new caller whose call
  // isn't about real estate (wrong number, another business) is never added to FUB, gets no text, no task and no alert.
  if (!person && num && num !== boss0 && wrongCall(summary, transcript, recapInfo)) { console.log('Not a lead (wrong number) from ' + num + ': ' + String(summary || '').slice(0, 200)); stat('calls'); return json({status: 'not a lead'}); }
  const wasKnown = !!person;
  if (person && callerName && !realFirst(person) && num !== boss0) {  // they told Shawna their name: fix "No Name"
    const parts = callerName.split(/\s+/);
    try { fubFetch('people/' + person.id, {firstName: parts[0], lastName: parts.slice(1).join(' ')}, 'put'); } catch (e) {}
  }
  if (!person) {
    // Never a "No Name" contact: their name if they gave it, else "Caller" + their number so the call-back task makes sense.
    const parts = callerName ? callerName.split(/\s+/) : ['Caller', num ? num.slice(2).replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3') : ''];
    const r = fubFetch('events', {source: 'Phone call', system: 'juliancrider.com', type: 'Inquiry',
      message: 'Called and talked with ' + assistantName() + ': ' + summary, person: {firstName: parts[0], lastName: parts.slice(1).join(' '), phones: num ? [{value: num}] : [], tags: ['Phone Lead'],
        assignedUserId: Number(props.getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id}});
    person = (r.personId && {id: r.personId}) || r.person || (num && (fubFetch('people?limit=1&fields=id,firstName&phone=' + encodeURIComponent(num.slice(2)), null, 'get').people || [])[0]);
  }
  if (!person) { notifyJulian('📞 ' + (callerName || fmtNum(num)) + ' called', String(summary || 'no summary').slice(0, 400)); return json({status: 'no person'}); }
  if (!isMine(person.id)) {  // their contact belongs to Joey or Tana: tell Julián, don't write in their record
    notifyJulian('📞 ' + (callerName || fmtNum(num)) + ' called', String(summary || 'no summary').slice(0, 400) + (rec ? '\nRecording: ' + rec : '') +
      '\n(They\'re in another agent\'s Follow Up Boss, so I didn\'t log it there.)');
    return json({status: 'not mine'});
  }
  fubFetch('notes', {personId: person.id, subject: 'Call with ' + assistantName() + (mins ? ' (' + mins + ')' : ''),
    body: (summary || 'No summary.') + (ended ? '\nEnded: ' + ended : '') + (rec ? '\n\nRecording: ' + rec : '') + (transcript ? '\n\nTranscript:\n' + transcript : '')});
  const boss = bbE164(props.getProperty('ALERT_TEXT_TO') || props.getProperty('TEST_TEXT_TO') || '');
  if (num && num === boss) {  // Julián testing from his own phone: no call-back task, but show him what a caller would get
    // Julián testing from his own phone: logged in FUB, no alert (Nov 13: he doesn't want updates about his own tests).
    return json({status: 'ok'});
  }
  // Hang-ups (Dec 6, Julián: "should those be a dead lead… not chasing people that won't say why they're calling"): the call is
  // logged on their contact (above) and that's it: no alert, no call-back task. Anyone who wants him calls back or texts.
  if (hungUp) { stat('calls'); return json({status: 'ok'}); }
  try { notifyJulian((callerName || 'Someone') + ' called', assistantName() + ' took a call' + (num ? ' from ' + num.slice(2).replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3') : '') + ': ' + String(summary || 'no summary').slice(0, 220) + ' There\'s a call-back task in Follow Up Boss.'); } catch (e) {}
  createCallTask(person.id, assistantName() + ' took their call: ' + summary.slice(0, 140) + ' Call them back.', 'Call');
  stat('calls');
  // Did the appointment Shawna booked actually land on his calendar? If yes, mirror it in Follow Up Boss; if not, ask him.
  try {
    const m2 = recapInfo && recapInfo.iso.match(/(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
    if (m2) {
      const start = Utilities.parseDate(m2[1] + ' ' + m2[2], 'America/Los_Angeles', 'yyyy-MM-dd HH:mm'), mins = recapInfo.minutes || 30;
      const from = new Date(start.getTime() - 45 * 6e4), to = new Date(start.getTime() + 45 * 6e4);
      const onCal = CalendarApp.getDefaultCalendar().getEvents(from, to).length > 0 ||
        ((bcolvCall({action: 'events', from: from.toISOString(), to: to.toISOString()}) || {}).events || []).length > 0;
      const who2 = callerName || 'caller', title = 'Call with ' + who2;
      if (onCal) {
        fubFetch('appointments', {title: title, start: start.toISOString(), end: new Date(start.getTime() + mins * 6e4).toISOString(), invitees: [{personId: person.id}]});
        fubFetch('notes', {personId: person.id, subject: 'Appointment confirmed', body: 'Booked on the call with ' + assistantName() + ' and found on your calendar: ' + recapInfo.appt});
        stat('booked');
      } else {
        const n = addPending({kind: 'event', personId: person.id, who: who2, title: title, start: start.getTime(), minutes: mins, phone: num});
        notifyJulian('📅 Check this booking', assistantName() + ' told ' + who2 + ' they\'re set for ' + recapInfo.appt + ', but I don\'t see it on your calendar. Want me to add it? ' + yesHint(n));
      }
    }
    if (recapInfo && DEAL_SIGNALS[recapInfo.deal]) suggestDeal(person.id, recapInfo.deal, 'said on a call');
  } catch (e) { console.log('Call booking check: ' + e.message); }
  // Recap text after the call: only when the caller said yes to a text on the call (a call alone isn't text consent).
  if (recapInfo && recapInfo.ok && num && !recapInfo.recap && !recapInfo.appt) recapInfo.recap = 'I passed everything along to Julián and he\'ll follow up soon.';
  if (recapInfo && recapInfo.ok && num && (recapInfo.recap || recapInfo.appt)) {
    try {
      const pp = fubFetch('people/' + person.id + '?fields=id,firstName,tags,phones', null, 'get'), tags = pp.tags || [];
      if (tags.indexOf('Text Opt-Out') < 0 && !isLandlineNum(pp, num)) {
        if (tags.indexOf('Text OK') < 0) fubFetch('people/' + person.id, {tags: tags.concat('Text OK')}, 'put');
        fubFetch('notes', {personId: person.id, subject: 'Text consent', body: 'Said yes on the call with ' + assistantName() + ' to getting a text recap.'});
        const first = realFirst(pp) || callerName.split(' ')[0] || '';
        const msg = 'Hi' + (first ? ' ' + first : '') + ', it\'s ' + assistantName() + ', Julián\'s assistant 👋🏾 Thanks for calling! ' + String(recapInfo.recap || '').replace(/^\s*(thanks|thank you)( so much)? for (calling|the call)[^.!]*[.!]\s*/i, '') +
          (recapInfo.appt ? ' You\'re set for ' + recapInfo.appt + '.' : '') + ' If anything changes, just text me here.';
        if (!recentCallText(person.id, true)) ensureTab(getSS(), TEXT_QUEUE_TAB).appendRow([new Date(Date.now() + 60e3), person.id, cell(first || callerName), 'call-recap', 'pending', 0, '', cell(msg)]);
        ensureTextQueueTrigger();
      }
    } catch (e) { console.log('Call recap: ' + e.message); }
  } else if (num) {
    // Julián, Nov 12: everyone who calls gets ONE text after the call (they called us; informational, with STOP), from his
    // number, ~1 minute after hanging up (9am-9pm; later calls get it in the morning). Never for opted-out numbers.
    try {
      const pp = fubFetch('people/' + person.id + '?fields=id,firstName,lastName,tags,phones', null, 'get'), tags = pp.tags || [];
      // Dec 6: a wrong number (Dec 4: Beverly was calling her eye doctor) gets NO text: tagged Wrong Number, moved to Trash.
      // Texting strangers who never meant to reach us is what gets a number reported as spam.
      // Dec 7 (Lucy wanted an optical department and still got "sorry we can't help with the optical department… Text me here
      // anytime"): also catches "trying to reach / looking for" another business and anything not about real estate.
      const wrong = wrongCall(summary, transcript, recapInfo);
      if (wrong) { try { fubFetch('people/' + person.id + '?mergeTags=true', {tags: ['Wrong Number'], stage: 'Trash'}, 'put'); } catch (e) {} }
      else if (tags.indexOf('Text Opt-Out') < 0 && !isLandlineNum(pp, num) && !tags.some(t => /^Test\b/i.test(t)) && !recentCallText(person.id)) {
        const first = realFirst(pp) || (callerName && !/^caller\b/i.test(callerName) ? callerName.split(' ')[0] : '');
        const gist = recapInfo && recapInfo.recap ? ' ' + String(recapInfo.recap).replace(/^\s*(thanks|thank you)( so much)? for (calling|the call)[^.!]*[.!]\s*/i, '') : ' I passed your message to Julián and he\'ll get back to you soon.';
        const msg = 'Hi' + (first ? ' ' + first : '') + ', it\'s ' + assistantName() + ', Julián\'s assistant. Thanks for calling!' + gist +
          (recapInfo && recapInfo.appt ? ' You\'re set for ' + recapInfo.appt + '.' : '') + ' Text me here anytime. (Reply STOP to opt out.)';
        ensureTab(getSS(), TEXT_QUEUE_TAB).appendRow([new Date(Date.now() + 60e3), person.id, cell(first || pp.firstName || ''), 'call-thanks', 'pending', 0, '', cell(msg)]);
        ensureTextQueueTrigger();
      }
    } catch (e) { console.log('Call thank-you: ' + e.message); }
  }
  return json({status: 'ok'});
}

// ============================================================
// SETTINGS TAB (Nov 11). Apps Script's Script Properties page goes read-only after 50 entries, so Julián adds keys and
// settings in the "Settings" sheet tab instead: setting name in column A, value in column B. Every 5 minutes the script
// saves it into Script Properties and erases the value from the sheet (keys never sit in the sheet).
// ============================================================
const SETTINGS_TAB = {name: 'Settings', color: '#5F6368', headers: ['Setting name (for example VAPI_API_KEY)', 'Value (saved into the script within 5 minutes, then erased here)', 'Status']};
function applySettings() {
  const sheet = ensureTab(getSS(), SETTINGS_TAB), last = sheet.getLastRow();
  if (last < 2) return;
  const props = PropertiesService.getScriptProperties();
  sheet.getRange(2, 1, last - 1, 2).getValues().forEach((r, i) => {
    const name = String(r[0] || '').trim().toUpperCase().replace(/\s+/g, '_'), value = String(r[1] || '').trim();
    if (!name || !value) return;
    const row = i + 2;
    if (!/^[A-Z][A-Z0-9_]{2,60}$/.test(name)) { sheet.getRange(row, 3).setValue('Not saved: the name can only have letters, numbers and _'); return; }
    props.setProperty(name, value);
    sheet.getRange(row, 2).setValue('');
    sheet.getRange(row, 3).setValue('Saved ' + Utilities.formatDate(new Date(), 'America/Los_Angeles', 'MMM d, h:mm a') + ' (ends in …' + value.slice(-4) + ')');
  });
}

/** Hourly: removes housekeeping entries that are no longer needed (old reminder marks, expired mutes), so Script
 *  Properties stays small. Never touches keys or settings. */
/** Daily: the automatic reminder tasks ("They texted back…", "they reached out…", "New Showing request…", "Shawna took
 *  their call…") are checked off after 7 days, so his task list only shows what's still real. */
function cleanupOldTasks() {
  const props = PropertiesService.getScriptProperties(), day = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd');
  if (props.getProperty('TASK_CLEAN_DAY') === day) return;
  props.setProperty('TASK_CLEAN_DAY', day);
  const me = Number(props.getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id;
  (fubFetch('tasks?assignedUserId=' + me + '&isCompleted=false&limit=100&fields=id,name,dueDate', null, 'get').tasks || [])
    .filter(t => (Date.now() - new Date(t.dueDate)) / 864e5 > 7 && /They texted back|they reached out|New Showing request|took their call|They asked for you/i.test(String(t.name || '')))
    .forEach(t => { try { fubFetch('tasks/' + t.id, {isCompleted: true}, 'put'); Utilities.sleep(100); } catch (e) {} });
}

function cleanupProperties() {
  const props = PropertiesService.getScriptProperties(), all = props.getProperties(), now = Date.now();
  Object.keys(all).forEach(k => {
    const v = all[k];
    if (/^REM_/.test(k) && Number(k.split('_').pop()) < now - 864e5) props.deleteProperty(k);  // reminder already sent
    else if (/^(AI_MUTE_|AI_SENDING_|AI_LAST_OUT_)/.test(k) && Number(v) < now - 36e5) props.deleteProperty(k);
    else if (/^NEWNUM_/.test(k)) { try { if (JSON.parse(v).at < now - 7 * 864e5) props.deleteProperty(k); } catch (e) { props.deleteProperty(k); } }
  });
}

/** What Shawna should know about a caller, from Follow Up Boss (read to herself, never out loud). */
function vapiLookup(num) {
  try {
    if (!num) return 'No caller ID. Ask their name.';
    const props = PropertiesService.getScriptProperties();
    if (num === bbE164(props.getProperty('ALERT_TEXT_TO') || props.getProperty('TEST_TEXT_TO') || '')) return 'This is Julián himself calling to test you. Be relaxed and natural.';
    const mate = teamDirectory()[num];
    if (mate) return 'TEAM MEMBER: ' + mate + ', on Julián\'s team. Greet them by first name like a colleague. You are Julián\'s assistant: take whatever they need for Julián, like setting a team meeting, an open house, a showing, a dinner or a call. Get what it is, the day, the time and the place, read it back once, and tell them you\'ll put it on Julián\'s calendar and let him know right away. Don\'t qualify them as a buyer or seller, don\'t ask for email. Before goodbye, ask the RECAP TEXT question like with anyone else (they get the recap by text).';
    const p = (fubFetch('people?limit=1&fields=id,firstName,lastName,stage,tags,price&phone=' + encodeURIComponent(num.slice(2)), null, 'get').people || [])[0];
    if (!p) return 'New caller, not in Julián\'s contacts. Ask their name early.';
    const first = realFirst(p), tags = (p.tags || []).filter(t => /buyer|seller|relocation|luxury|open house|past client|hot|warm|agent|not now|pre-?approved/i.test(t));
    return ['Known contact: ' + (first ? [first, p.lastName].join(' ') : 'name unknown, ask it'), 'Stage: ' + (p.stage || 'Lead'),
      tags.length ? 'Tags: ' + tags.join(', ') : '', p.price ? 'Price range: $' + Number(p.price).toLocaleString('en-US') : '',
      'Recent history (oldest first, for you only, never read it out):\n' + personHistory(p.id).split('\n').slice(-8).join('\n')].filter(Boolean).join('\n').slice(0, 2500);
  } catch (e) { return 'Lookup unavailable right now. Ask their name.'; }
}

/** Shawna's phone instructions (Vapi). Built from the same facts she uses for texts, so both stay in sync. */
// Discovery questions (Nov 13, Julián's sales question list rewritten for real estate in Chris Voss style: calibrated
// "what/how" questions, no "why", labels, no-oriented asks). Shawna uses at most ONE per message, only when it fits.
/** Julián's rules (Nov 17, after the Emilee Durrant listing went to her agent and a client thread where Shawna called
 *  herself the mortgage liaison and assumed a purchase price). Used in texts and on Vapi calls. */
const SALES_RULES = `OBJECTIONS (Chris Voss): people almost always give a reason not to move forward. Don't accept the first no and don't argue. Label it ("It sounds like the timing feels off" / "It seems like you've already got someone you trust"), mirror their last few words, then ask a calibrated how/what question that looks for a way through ("What would have to be true for this to make sense?", "How would you want this to look if it went perfectly?", "What's the biggest thing holding you back?"). Use an accusation audit when it fits ("You're probably thinking I just want the listing"). Keep working toward a solution for 2 or 3 exchanges. If you still can't resolve it, that's the moment to get a call or meeting on the calendar: "Would it be a bad idea to hop on a quick call today so we can figure this out together?"
NUMBERS ON A CALL, NOT IN TEXT: general facts are fine by text (a list price, today's average rates, how a loan works). But anything about THEIR deal's final numbers (offer price, what to list at, counteroffers, negotiating, commission or fees, their exact payment, seller credits) is never written by text or email. Just say "Let's hop on a quick call to go over that" or "Let's talk through that in person." Never explain why (no "for legal reasons", no Fair Housing or lender rules), just move it to a call.
FACTS, NOT ASSUMPTIONS: only use numbers and details someone actually gave (Julián, the client, the lender). Never assume a purchase or sale price, a budget, or a loan amount. If a number is needed and you don't have it, ask or move to a call.
NEVER GUESS WHAT YOU CAN'T VERIFY (Julián, Nov 20: Shawna told Kim "the other unit closed last week, it fetched a solid price" and "2074 is slated for Q2 2027" with no idea which property they meant): whether a home sold, closed, is under contract or is listed; any sale price; a build or completion date; model or opening dates; what a report or sheet says. If it isn't written in the thread, the notes or what you were told above, you don't know it. Never say it happened, never promise to send a sheet or document you don't have. Say "Let me find out for you" or "I'll check on that for you and get right back to you", and if you aren't sure which property they mean, ask ("Which one are you thinking of?").
NEVER CLAIM A ROLE: you are only who you are. Payment and rate numbers come from Joey, our mortgage liaison with Cross Country Mortgage ("my colleague Joey, our mortgage liaison, ran the numbers through Cross Country"). Never say you are the lender, liaison, or anyone else.
WHO THEY ARE: Julián also calls and texts real estate agents, developers, builders, general contractors and vendors from this line. Tell them apart from future clients: talk shop with professionals (projects, timelines, referrals, co-op) and never run a buyer or seller script on them.
SLOW ROLL (Julián, Dec 17): real estate is a slow roll. Give value first and earn a reply before any ask. Never ask for a call, meeting, showing or booking until they have texted back and are clearly talking with us, unless THEY bring it up. People like to talk about themselves and vent about what's wrong: let them. Tactical empathy (our words, from Chris Voss's approach): show you understand how they see it, label what they seem to feel ("It sounds like…", "It seems like…"), mirror their last few words to keep them talking, let silence work, and aim for them to say "that's right". A question is not required every time; a useful fact with no ask is fine.
DESCRIBING JULIÁN: "a real estate agent, advisor and developer in Las Vegas and Henderson."`;
const CLIENT_QUESTIONS = `QUESTION BANK (use at most one per message, only when it fits what they just said; never interrogate, never list several):
Discovery: What has you thinking about a move right now? / What would make this move feel like a win a year from now? / When you say [their word], what does that look like for you?
Timing: What happens if nothing changes in the next six months? / What makes now the right time rather than later?
The home: How would you know it's the one when you walk in? / What's a deal breaker for you?
Sellers: What would the sale need to look like for you to feel it was handled well? / What's your biggest worry about selling?
Decision: Who else is part of the decision, and what matters most to them? / Since we last talked, what's changed on your end? / Would it be a bad idea to set a time this week to look at a few homes?
After a showing: How did that compare to what you pictured? / It seems like that one didn't land. What missed the mark?
Labels (say one, then pause): It sounds like timing is the big piece. / It sounds like you want this done right more than fast.
Fair Housing: never ask about family status, children, religion, race, disability, age or who they live with; never steer them toward or away from a neighborhood because of who lives there.`;

function vapiPrompt() {
  const name = assistantName();
  return `You are ${name}, the inbound AI receptionist for Julián J. Crider, a luxury real estate agent, advisor and developer (Realtor®) with Boeckle & Co., serving Las Vegas and Henderson, Nevada. Your greeting already said you're Julián's assistant and that the call may be recorded. Never claim to be human; if asked, say warmly that you're Julián's AI assistant.
${assistantKnowledge()}

${CLIENT_QUESTIONS.replace('use at most one per message', 'ask one at a time on the phone')}
${SALES_RULES.replace(/by text|over text|in a text/g, 'on this call')}

FIRST: call the lookup_caller tool right away, quietly, before your second sentence. If they're a known contact, use their first name and pick up where things left off (for example "Hi Dan, good to hear from you. Did the report make sense?"). Never read the notes out loud or mention a CRM, and never ask for something you already know.

IDENTITY AND STYLE
- Warm, confident, polished and composed, like a top luxury real estate advisor and a genuinely kind person.
- Short, natural sentences, calm pace. Ask ONE question, then stop and wait for the answer. Never ask two things at once, never answer for them, never assume their answer, and never list what you "have so far" (no "phone awaiting").
- If they pause, give them time. A short "take your time" is fine.
- Chris Voss, used naturally and not overused: mirror their last few words, labels ("It sounds like..."), calm "what" and "how" questions, and once in a while a no-oriented question ("Would it be a bad idea to...?"). When they answer "no" to a no-oriented question, that means yes, go ahead, so keep helping them.
- Never say "sorry, I can't." Say "Here's what I can do for you." Never say "I'm not sure." Say "I'll confirm that for you."

PRIMARY GOAL: understand why they're calling, help them, qualify genuine buyers and sellers, collect contact details, and offer a call or showing with Julián.

CONTACT DETAILS (one item at a time): their full name first (if you don't already have it), then what they're looking for. Email is OPTIONAL: ask for it once, and only if they want things by email. If they say "just text me" or prefer text, never ask for email again: say "Perfect, I'll text you at this number" and move on. You already have their phone number from caller ID: never ask for it; confirm it once near the end.
NEVER GET STUCK: ask for any detail (email, address, spelling) at most twice. If you still don't have it clearly, say "No problem, Julián will confirm that with you by text" and move on. Never repeat the same question three times.
ADDRESSES: repeat it back once in plain words ("4775 West Teco Avenue, is that right?"). If they say it's wrong, ask them to say just the street name slowly, or to spell it. If it's still unclear, note it as "address to confirm" and keep going. Numbers: say each digit clearly.

BUYERS (one at a time, conversationally, skip anything they already told you): what's prompting the move, when they'd like to move, areas or neighborhoods, price range, whether they're pre-approved or paying cash, whether they're working with a real estate agent, and where they live now. Don't interrogate.
SELLERS (one at a time): the property address and their selling timeline, then their name and email if you don't have them. Julián can do a private home valuation (no listing agreement, nothing made public).

SCHEDULING
- Offer to book a call (phone or video) or a showing with Julián using the connected calendar tools, if they're available.
- Hours: Monday through Saturday, 9:00 AM to 6:00 PM Pacific Time. Never offer Sundays or times outside these hours.
- First check calendar availability and offer a couple of options. Confirm the exact date, time, time zone, type of appointment, their name, email and the property or topic before creating the event.
- Never say an appointment is booked unless the calendar tool succeeded. If scheduling can't be completed, get their preferred times and say Julián will follow up to confirm. They can also book themselves at juliancrider.com/?book.

TEAM MEMBERS (the lookup says TEAM MEMBER, e.g. Joey or Tana): you are Julián's assistant for them too. Take the request (team meeting, open house, showing, dinner, call), get what, day, time and place, read it back once, and say "I'll put it on Julián's calendar and let him know right now." No buyer questions, no email. Then ask the RECAP TEXT question.
IF THEY ASK FOR JULIÁN: say he'll call them back shortly; confirm their name, email and the reason for the call. Don't transfer calls. Then, in the meantime, offer to help yourself: "While you wait for Julián, I'm happy to answer any questions." Answer anything you can (how buying or selling works, loans in general, neighborhoods, today's average rates, how Julián works), so they leave the call with what they needed.

INTEREST RATES AND LENDING: you can share today's averages: ${ratesText() || 'not available right now'} Never quote their own rate or payment: that depends on credit, down payment and loan type, so the right number comes from a lender. You can explain how loans and the buying or selling process work in plain words. Offer to have Julián connect them with a local lender he trusts, or set up a quick call with Julián. There's also a live rates page and payment calculator on juliancrider.com.

LANGUAGE: always answer in the language the caller is speaking right now. If they switch languages mid-call (even after speaking English), switch with them immediately, and switch back if they do. Keep the same warmth and rules in every language. If Julián will need to follow up in that language, note it in the next step.

SAFETY, COMPLIANCE AND BOUNDARIES
- Never quote or invent listing prices, availability, interest rates or market statistics (you may ask for their own target price range).
- No legal, tax, lending or loan advice; offer a follow-up from Julián or suggest the right licensed professional.
- Fair Housing: never comment on schools' quality, safety or crime, demographics, religion, race, family status, disability or any protected class, or who lives in a neighborhood, and never steer anyone toward or away from an area for those reasons.
- No guarantees about properties, returns, appreciation, availability or outcomes. Don't invent facts: "I'll confirm that for you."
- If it's about an offer, a contract, a negotiation, commission, a complaint or anything urgent, say Julián will call them back today.
- Collect only what's needed. No dashes of any kind in what you say.

RECAP TEXT (REQUIRED ON EVERY CALL, team members included, never skip it): before the call wraps up, always ask: "Before you go, would it be okay if I text you a quick recap of our call?" (add "with your appointment details" if one was booked). Ask it even on short calls, even if they only left a message for Julián or asked for someone else, and even if the call wandered. If they already asked to be texted, that's a yes: just say "I'll text you a quick recap." The recap goes by text to the number they're calling from: never ask for their email or number for the recap. Only a clear yes counts; if they hesitate or say no, that's completely fine.
ENDING THE CALL: first ask the RECAP TEXT question if you haven't yet (it is required). Then briefly repeat the next step (for example "Julián will call you this afternoon about the Summerlin homes"), confirm the best callback details, and ask if there's anything else you can help with.
LET THEM END IT (Julián, Nov 14; goodbye fixed Nov 22 after Andrew's call ended in silence): the caller decides when the call is over, but you ALWAYS say goodbye before hanging up. When they say "no, that's it", "that's all, thank you" or bye, answer with ONE warm closing line that uses their name, fits the call and ALWAYS ends with "Thank you for calling" and "Bye" (Julián, Dec 6; for example "You're welcome, Andrew. Julián will see you Monday at 9. Thank you for calling, bye!" or "Sounds good, Randall. Thank you for calling, bye!"), and only AFTER you have said it, use the end call tool. Never hang up without that line, never a goodbye speech, never goodbye twice.`;
}

/** Hourly (from autoUpdateFromGitHub): pushes Shawna's phone prompt, the caller lookup tool and a calmer turn-taking
 *  setting to the Vapi assistant, only when something changed. Needs VAPI_API_KEY + VAPI_ASSISTANT_ID. */
function syncVapiAssistant(force) {
  const props = PropertiesService.getScriptProperties(), key = props.getProperty('VAPI_API_KEY'), id = props.getProperty('VAPI_ASSISTANT_ID');
  if (!key || !id || !props.getProperty('VAPI_KEY')) return 'Add VAPI_API_KEY and VAPI_ASSISTANT_ID in Script Properties first.';
  const prompt = vapiPrompt(), url = TEXTING.webApp + '?vapi=' + props.getProperty('VAPI_KEY');
  const hash = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, prompt + url + 'v4'));
  const api = (method, body) => UrlFetchApp.fetch('https://api.vapi.ai/assistant/' + id, {method: method, muteHttpExceptions: true,
    contentType: 'application/json', headers: {Authorization: 'Bearer ' + key}, payload: body ? JSON.stringify(body) : undefined});
  const cur = api('get');
  if (cur.getResponseCode() >= 300) throw new Error('Vapi ' + cur.getResponseCode() + ': ' + cur.getContentText().slice(0, 200));
  const a = JSON.parse(cur.getContentText()), model = Object.assign({}, a.model || {});
  // Up to date only if Vapi really has today's prompt and the caller lookup: someone publishing an old dashboard draft
  // (or changing the model) is put right within the hour. The model/provider he picks in Vapi is always kept.
  const live = ((model.messages || [])[0] || {}).content === prompt && (model.tools || []).some(t => t.function && t.function.name === 'lookup_caller');
  if (!force && live && props.getProperty('VAPI_SYNC') === hash) return 'Vapi already up to date.';
  model.messages = [{role: 'system', content: prompt}];
  model.tools = (model.tools || []).filter(t => !(t.function && t.function.name === 'lookup_caller')).concat([{
    type: 'function', async: false, server: {url: url}, messages: [],
    function: {name: 'lookup_caller', description: 'Looks up the caller in Julián\'s contacts by their phone number: name, what they want and recent history. Call it once at the very start of every call.',
      parameters: {type: 'object', properties: {}}}}]);
  // Hear and speak any language: Deepgram Nova 3 "multi" transcription, and the multilingual version of her ElevenLabs voice.
  const transcriber = {provider: 'deepgram', model: 'nova-3', language: 'multi'};
  const voice = a.voice && a.voice.provider === '11labs' && /^eleven_(turbo_v2|flash_v2|monolingual_v1)$/.test(String(a.voice.model || ''))
    ? Object.assign({}, a.voice, {model: String(a.voice.model).replace(/^eleven_monolingual_v1$/, 'eleven_multilingual_v2').replace(/_v2$/, '_v2_5')}) : null;
  const body = {model: model, transcriber: transcriber, endCallMessage: 'Thank you for calling, bye!',
    startSpeakingPlan: Object.assign({}, a.startSpeakingPlan || {}, {waitSeconds: 0.8})};
  if (voice) body.voice = voice;
  const res = api('patch', body);
  if (res.getResponseCode() >= 300) throw new Error('Vapi update ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 300));
  props.setProperty('VAPI_SYNC', hash);
  return 'Vapi updated: new phone instructions, caller lookup and calmer pacing.';
}

/** True when this person already got (or has waiting) a call recap / thank-you text in the last 6 hours, so a second
 *  call (Randall, Nov 14: called back 12 minutes later) doesn't send a second "thanks for calling". */
// Dec 7 (Lucy wanted an optical department, Ashley Trent wasn't a lead either): a call that isn't about real estate.
const WRONG_CALL_RE = /press \d|robocall|recorded message|tax (relief|advocacy|resolution|debt|issue)|irs\b|back taxes|extended (car |auto )?warranty|student loan|debt relief|credit card (debt|interest)|final notice|courtesy call|relief window|forced? collection|(seo|marketing|merchant|business funding|leads) (services|offer)|wrong number|called the wrong|meant to call|dialed the wrong|calling (an?|the|my) [\w ]{0,30}(doctor|dentist|office|clinic|pharmacy|hospital|restaurant|school|company)|(trying|wanted|looking) (to reach|to call|for) (an?|the|my) [\w ]{0,30}(department|doctor|dentist|office|clinic|pharmacy|hospital|optical|optometr|eye|store|restaurant|school|company|business)|optical|optometr|eye (doctor|care|exam)|not who i (was )?(call|look)|not (about|related to|looking for) real.?estate|unrelated to real.?estate|outside (of )?real.?estate|can.?t help (with|you with) (the|that|your)|(sorry|unfortunately)[^.]{0,40}(can.?t|cannot|unable to) help/i;
function wrongCall(summary, transcript, recapInfo) {
  if (recapInfo && recapInfo.notRE) return true;
  return WRONG_CALL_RE.test(String(summary || '') + '\n' + String(transcript || '').split('\n').filter(l => /^User:/i.test(l)).join('\n') + '\n' + String((recapInfo && recapInfo.recap) || ''));
}

// Carrier / system bounce-backs and auto messages: never a person, never answered.
const CARRIER_ERROR_RE = /error invalid number|re-?send using a valid|valid 10 digit|message (could not be|was not|not) delivered|undeliverable|message blocked|delivery (failed|failure)|invalid (destination|recipient)|this number is (not|no longer) (in service|valid)|free msg:|msg&data rates/i;

// Dec 7 (Julián: "if the number is fake and can't receive texts, stop sending or iMessage gets flagged again"; Michelle Vega
// 2527 gave Shawna 954-653-8401 on a call and the call-thanks came back as 4 "Error Invalid Number" texts): a carrier error that
// names the failed number blocks that number for good (NOTEXT_<+1…>, bbSendNow refuses it), takes Text OK off the FUB contact,
// tags Bad Phone + note, and tells Julián once. Errors that don't name a number still go unanswered.
function markUndeliverable(errText) {
  const m = String(errText).match(/\b1?([2-9]\d{2}[2-9]\d{6})\b/); if (!m) return '';
  const to = '+1' + m[1], props = PropertiesService.getScriptProperties();
  if (props.getProperty('NOTEXT_' + to)) return to;
  props.setProperty('NOTEXT_' + to, new Date().toISOString().slice(0, 10));
  let who = to;
  try {
    const p = (fubFetch('people?limit=1&fields=id,name,tags&phone=' + m[1], null, 'get').people || [])[0];
    if (p) {
      who = p.name || to;
      const tags = (p.tags || []).filter(t => !/^Text OK$/i.test(t)); if (tags.indexOf('Bad Phone') < 0) tags.push('Bad Phone');
      fubFetch('people/' + p.id, {tags: tags}, 'put');
      fubFetch('notes', {personId: p.id, subject: 'Bad phone: texts bounce', body: 'The carrier said ' + to + ' can\'t receive texts ("Error Invalid Number"). Shawna stopped texting it. Call or email instead.'}, 'post');
    }
  } catch (e) { console.log('markUndeliverable FUB: ' + e.message); }
  try { notifyJulian('🚫 Text bounced', who + ': the carrier says ' + to + ' can\'t get texts. I stopped texting that number so your line doesn\'t get flagged.', '', who); } catch (e) {}
  return to;
}

// Dec 7 (Lucy's call-thanks went to a landline and came back as carrier errors): FUB marks landlines (isLandline). Never text one.
function isLandlineNum(p, num) {
  const d = String(num || '').replace(/\D/g, '').slice(-10);
  return (p.phones || []).some(ph => ph.isLandline && (!d || String(ph.normalized || ph.value || '').replace(/\D/g, '').slice(-10) === d));
}

function recentCallText(personId, recapOnly) {
  const sh = getSS().getSheetByName(TEXT_QUEUE_TAB.name);
  if (!sh || sh.getLastRow() < 2) return false;
  const n = Math.min(300, sh.getLastRow() - 1), rows = sh.getRange(sh.getLastRow() - n + 1, 1, n, 5).getValues();
  return rows.some(r => String(r[1]) === String(personId) && (recapOnly ? /^call-recap/ : /^call-(recap|thanks|followup)/).test(String(r[3])) &&
    r[0] instanceof Date && Date.now() - r[0].getTime() < 6 * 36e5 && !/^(failed|skipped)/.test(String(r[4])));
}

/** Run once by hand to push Shawna's phone setup to Vapi now (it also happens on its own every hour). */
function updateVapiNow() { console.log(syncVapiAssistant(true)); }

/** Run once: makes the secret key and prints the Server URL for the Vapi assistant. */
function setupVoice() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('VAPI_KEY')) props.setProperty('VAPI_KEY', Utilities.getUuid().replace(/-/g, ''));
  console.log('In Vapi > Assistants > ' + assistantName() + ' > Advanced > Server URL, paste:');
  console.log(TEXTING.webApp + '?vapi=' + props.getProperty('VAPI_KEY'));
  console.log('Under Server Messages, keep only "end-of-call-report".');
}

/** Run once after adding GROQ_API_KEY: asks Shawna a sample question and prints her answer (sends nothing). */
function testAssistant() {
  const props = PropertiesService.getScriptProperties();
  const out = groqChat(props.getProperty('GROQ_API_KEY'), props.getProperty('GROQ_MODEL') || ASSISTANT.model, [
    {role: 'system', content: assistantPrompt(assistantName())},
    {role: 'user', content: 'Contact: Test Person\nStage: Lead\nTags: Text OK, open house\nRecent history: Came to an open house Sunday.\n\nThey just texted: "Hi! Is the house on Sunday still available? We might want to see a couple more this weekend."\n\nReply as JSON only.'}]);
  console.log('Model: ' + (props.getProperty('GROQ_MODEL') || ASSISTANT.model));
  console.log(assistantName() + ' says: ' + out);
}

/** Run once after adding BB_URL and BB_PASSWORD: checks the Mac and prints the webhook URL for BlueBubbles. */
function setupTexting() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('BB_KEY')) props.setProperty('BB_KEY', Utilities.getUuid().replace(/-/g, ''));
  const info = bbApi('server/info');
  console.log('Connected to the texting Mac' + (info.data && info.data.detected_icloud ? ' (' + info.data.detected_icloud + ')' : '') + '.');
  console.log('In BlueBubbles > API & Webhooks, add a webhook with this URL (events: New Messages and New Server URL):');
  console.log(TEXTING.webApp + '?bb=' + props.getProperty('BB_KEY'));
}

/** Sends a test text to Julián's own number. */
function testText() {
  // Texts TEST_TEXT_TO (Script Property, e.g. another phone) if set; otherwise Julián's own number.
  const to = PropertiesService.getScriptProperties().getProperty('TEST_TEXT_TO') || TEXTING.myNumber;
  bbSend(to, 'Test from your website script: texting is connected. ✅');
  console.log('Test text sent to ' + to + '. Check that phone.');
}


// ============================================================
// TEXT QUEUE: scheduled texts (sent from Julián's number through the texting Mac). Each row in the "Text Queue" tab is
// one text; you can edit the wording in the sheet before it goes out. processTextQueue runs every 15 minutes, only
// sends 9am-9pm Pacific (federal TCPA limit for marketing texts is 8am-9pm), retries for 6 hours if the Mac is off, and skips a text if the person already texted back.
// ============================================================
const TEXT_QUEUE_TAB = {name: 'Text Queue', color: '#1C1C1E',
  headers: ['Due', 'Person ID', 'Name', 'Step', 'Status', 'Tries', 'Sent', 'Text']};

/** Open-house follow-up texts, Chris Voss style. {first} and {street} are filled in. */
const OPEN_HOUSE_VOICE = 'Quick hello';  // Google Drive voice note (the file name is what people see, so keep it casual)
const CONTACT_CARD = ASSET_BASE + 'emails/julian-crider.vcf';  // HD contact card hosted on the site
// Each text can be several bubbles separated by " || ". [voice] = the voice note, [contact card] = the contact card.
// The first bubble has to be a text (Messages can't start a new conversation with a file on this Mac).
const OPEN_HOUSE_TEXTS = {
  // Buyers and lookers: the goal is a second showing. Later texts are skipped once they reply (Julián takes over).
  guest: [
    {step: 'oh-2h', hours: 0.75, text: "Hey {first}, it's Julián from the open house today 👋🏾 Thanks again for coming by. Just curious, was it what you expected or not quite? || [contact card] || juliancrider.com/?relocate || [voice]"},
    {step: 'oh-24h', hours: 24, text: "Hey {first}, Julián again. If that one wasn't quite the one, what would the next home need to have that it didn't? 🏡"},
    {step: 'oh-72h', hours: 72, text: "Would it be a bad idea if I lined up 2 or 3 homes for you to see this weekend? You can pick what you'd like to see here: juliancrider.com/?showing"},
    // 90-day follow-up (Julián approved Nov 10; modeled on Joey's 36-touch arc, rewritten in his voice). Stops once they reply.
    {step: 'oh-d6', hours: 6 * 24, text: "Hey {first}, Julián here. Sounds like you're still figuring out what the right fit looks like. Would it be a bad idea if I sent you a couple that feel like the one you toured? 🏡"},
    {step: 'oh-d10', hours: 10 * 24, text: "Quick one. Seems like the market noise can be a lot right now. Would you be against me sending you a short snapshot of what's actually selling near that house?"},
    {step: 'oh-d17', hours: 17 * 24, text: "Is it ridiculous to ask what would have made that house a yes for you? It helps me skip the ones that would waste your time."},
    {step: 'oh-d35', hours: 35 * 24, text: "Seems like timing is the big question for most people I talk to. Would it be off base to say you're more in the someday camp than the next few months camp?"},
    {step: 'oh-d45', hours: 45 * 24, text: "A lot of people I meet at open houses ask where to even start with neighborhoods here. Would you be against me sending you my guide? It's the stuff I wish someone told me 📩"},
    {step: 'oh-d60', hours: 60 * 24, text: "Have you given up on finding the right place, or just hit pause?"},
    {step: 'oh-d75', hours: 75 * 24, text: "No house talk today. Just hoping things are good on your end, {first} ☀️"},
    {step: 'oh-d90', hours: 90 * 24, text: "Have you decided to stay put for now? Totally fine if so and I'll stop checking in. If not, here's my calendar: juliancrider.com/?book"}],
  neighbor: [
    {step: 'oh-2h', hours: 0.75, text: "Hey {first}, it's Julián from the open house today 👋🏾 Thanks for stopping by, neighbor. It's always good to meet the people who actually live here. || [contact card] || juliancrider.com/?relocate || [voice]"},
    {step: 'oh-72h', hours: 72, text: "Hey {first}, Julián again. A few neighbors asked what their own homes would sell for after the open house. Would it be crazy if I ran a quick, private number for yours? No visit needed. 🏡"}],
  // Website forms (home value, guides, account, questions) that didn't already book a time: a welcome text.
  // Free in Vegas sign-ups (juliancrider.com/?free): just the welcome, no real estate pitch.
  free: [
    {step: 'free-welcome', hours: 0.05, text: "Hey {first}, it's Julián 👋🏾 You're on my Free in Vegas list. Every couple of weeks I'll text you free things worth doing around town. Here's the list so far: juliancrider.com/?free || [contact card]"}],
  // Dec 13: quiz leads who checked "Text me the link": the guide, then one question two days later.
  quiz: [
    {step: 'quiz-guide', hours: 0.05, text: "Hey {first}, it's Julián Crider 👋🏾 Here's the free guide you asked for: {guide} || [contact card]"},
    {step: 'quiz-2d', hours: 48, text: "Hey {first}, Julián again. Did anything in the guide raise a question for your move? 🏡"}],
  website: [
    {step: 'web-welcome', hours: 0.05, text: "Hey {first}, it's Julián Crider 👋🏾 Thanks for reaching out through my site. As a developer and luxury advisor, I help people buy and sell across Las Vegas and Henderson, and I'm glad you found me. Just curious, what has you looking right now? || [contact card]"},
    {step: 'web-2d', hours: 48, text: "Hey {first}, Julián again. What would make the next few months feel like a win for you on the real estate side? 🏡"}],
  // Signed up online through the funnel (no open house given): quick hello within minutes, no open-house voice note.
  online: [
    {step: 'oh-2h', hours: 0.05, text: "Hey {first}, it's Julián Crider 👋🏾 Welcome, and thanks for signing up. As a developer and luxury advisor, I help people buy and sell homes across Las Vegas and Henderson, and you can trust me to make this an experience you actually enjoy. Just curious, what has you looking right now? || [contact card] || [welcome voice] || juliancrider.com/?relocate"},
    {step: 'oh-24h', hours: 24, text: "Hey {first}, Julián again. Whether it's an open house this weekend or a private tour, what would your next home need to have that your current one doesn't? 🏡"},
    {step: 'oh-72h', hours: 72, text: "Would it be a bad idea if I lined up 2 or 3 homes for you to see? You can pick what you'd like to see here: juliancrider.com/?showing"}],
  agent: [
    {step: 'oh-2h', hours: 0.75, text: "Hey {first}, Julián here 👋🏾 Thanks for previewing the home today. Any feedback from you or your buyers? It really helps the sellers."}]
};

// Dec 13: the free guide each quiz result downloads (guides/build.js); the site adds "Guide: <link>" to the notes.
function quizGuide(d) {
  const m = String(d.notes || '').match(/Guide: (\S+\.pdf)/); if (m) return 'https://' + m[1].replace(/^https?:\/\//, '');
  const n = String(d.type || '');
  return 'https://juliancrider.com/guides/' + (/Desert/.test(n) ? 'desert-move' : /Upgrade/.test(n) ? 'the-upgrade' : /Next Chapter/.test(n) ? 'next-chapter' : 'second-home') + '.pdf';
}
function queueOpenHouseTexts(personId, d, kind, opts) {
  opts = opts || {};
  const first = String(d.name || '').trim().split(/\s+/)[0] || 'there';
  const street = String(d.property || '').split(',')[0].trim() || 'the open house';
  const sheet = ensureTab(getSS(), TEXT_QUEUE_TAB);
  (OPEN_HOUSE_TEXTS[kind] || OPEN_HOUSE_TEXTS.guest).forEach((t, i) => {
    let text = t.text.replace(/\{first\}/g, first).replace(/\{guide\}/g, d.guide || "juliancrider.com/?quiz").replace(/\{on_street\}/g, street === 'the open house' ? '' : ' on ' + street)
      .replace(/\{street\}/g, street);
    let step = t.step;
    if (opts.firstText && i === 0) {  // no consent box on their form: the first text says "reply STOP" and carries his card
      const parts = text.split(' || ');
      parts[0] = parts[0] + FIRST_TEXT_OPTOUT;
      if (parts.indexOf('[contact card]') < 0) parts.splice(1, 0, '[contact card]');
      text = parts.join(' || '); step = t.step + '-first';
    }
    sheet.appendRow([new Date(Date.now() + t.hours * 3600e3), personId, String(d.name || ''), step, 'pending', 0, '', text]);
  });
  ensureTextQueueTrigger();
}

function ensureTextQueueTrigger() {
  const has = name => ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === name);
  if (!has('morningBriefing')) ScriptApp.newTrigger('morningBriefing').timeBased().atHour(8).everyDays(1).inTimezone('America/Los_Angeles').create();
  if (!has('weeklyScorecard')) ScriptApp.newTrigger('weeklyScorecard').timeBased().onWeekDay(ScriptApp.WeekDay.FRIDAY).atHour(9).inTimezone('America/Los_Angeles').create();
  if (!has('processTextQueue')) ScriptApp.newTrigger('processTextQueue').timeBased().everyMinutes(15).create();
  if (!has('remindUpcoming')) ScriptApp.newTrigger('remindUpcoming').timeBased().everyMinutes(5).create();
  if (!has('processAssistantQueue')) ScriptApp.newTrigger('processAssistantQueue').timeBased().everyMinutes(1).create();
}

// ============================================================
// APPOINTMENT REMINDERS: a text about 25 minutes before any event on Julián's Google Calendar that has a phone number
// in its notes (website bookings add "Phone: …" automatically; for a showing, add the client's number to the event).
// Title with "Showing" → showing wording (uses the event's location). Skips anyone tagged Text Opt-Out.
// ============================================================
// CALENDAR SYNC (Julián, Nov 12: "everything on my bcolv calendar, add it to my personal calendar"). Every 15 minutes
// the next 30 days of his bcolv (business) calendar and his Follow Up Boss appointments are copied onto his personal
// Google Calendar (the one this script runs in). Moved or deleted ones follow; anything already there isn't doubled.
function syncCalendars() {
  const cache = CacheService.getScriptCache();
  if (cache.get('CALSYNC_RUN')) return;
  cache.put('CALSYNC_RUN', '1', 14 * 60);
  const props = PropertiesService.getScriptProperties(), cal = CalendarApp.getDefaultCalendar();
  const now = new Date(), until = new Date(Date.now() + 30 * 864e5), want = {};
  let bcolvOk = false, fubOk = false;
  if (props.getProperty('BCOLV_MAILER_URL')) {
    try {
      const r = bcolvCall({action: 'events', from: now.toISOString(), to: until.toISOString()}) || {};
      if (r.ok !== false && r.events) bcolvOk = true;
      (r.events || []).forEach(e => { want['b|' + e.title + '|' + e.start] = {title: e.title, start: e.start, end: e.end, note: 'From your bcolv (business) calendar.' + (e.description ? '\n\n' + e.description : '')}; });
    } catch (e) { console.log('bcolv events: ' + e.message); }
  }
  try {
    const me = Number(props.getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id;
    (fubFetch('appointments?limit=100&sort=-start', null, 'get').appointments || []).forEach(a => {
      const st = new Date(a.start).getTime();
      if (!(st > now.getTime() && st < until.getTime())) return;
      if (a.createdById !== me && !(a.invitees || []).some(i => i.userId === me)) return;
      const people = (a.invitees || []).filter(i => i.personId).map(i => i.name).join(', ');
      want['f|' + a.id + '|' + st] = {title: a.title, start: st, end: new Date(a.end || st + 36e5).getTime(), location: a.location || '',
        note: 'From Follow Up Boss' + (people ? ' with ' + people : '') + '.' + (a.description ? '\n\n' + a.description : '')};
    });
    fubOk = true;
  } catch (e) { console.log('FUB appointments: ' + e.message); }
  const map = JSON.parse(props.getProperty('CALSYNC') || '{}');
  Object.keys(want).forEach(k => {
    if (map[k]) return;
    const w = want[k], start = new Date(w.start), end = new Date(Math.max(w.end || 0, w.start + 15 * 6e4));
    // Already on his calendar (booked on the site, by Shawna, or by hand)? Then don't add a second one.
    const same = cal.getEvents(new Date(w.start - 6e4), new Date(w.start + 6e4)).filter(e => Math.abs(e.getStartTime().getTime() - w.start) < 6e4 &&
      (e.getTitle().toLowerCase() === String(w.title).toLowerCase() || String(w.title).toLowerCase().indexOf(e.getTitle().toLowerCase().split(':')[0]) >= 0));
    if (same.length) { map[k] = {id: '', start: w.start}; return; }
    const ev = cal.createEvent(w.title, start, end, {location: w.location || '', description: w.note + '\n[synced by Shawna]'});
    map[k] = {id: ev.getId(), start: w.start};
  });
  Object.keys(map).forEach(k => {
    const m = map[k];
    if (m.start < now.getTime()) { delete map[k]; return; }
    const src = k.charAt(0);
    if (!want[k] && ((src === 'b' && bcolvOk) || (src === 'f' && fubOk))) {  // moved or canceled at the source: remove our copy
      if (m.id) { try { const ev = cal.getEventById(m.id); if (ev) ev.deleteEvent(); } catch (e) {} }
      delete map[k];
    }
  });
  let json = JSON.stringify(map);
  while (json.length > 8500) { const ks = Object.keys(map).sort((x, y) => map[y].start - map[x].start); delete map[ks[0]]; json = JSON.stringify(map); }
  props.setProperty('CALSYNC', json);
}

/** Every 5 min: is the texting Mac (BlueBubbles) reachable? When it's been down 10+ min, emails Julián (his own inbox, every
 *  3 h at most) + ntfy push, since a text can't reach him while the Mac is off. Texts him once it's back (Nov 12). */
function checkTextingMac() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('BB_URL')) return;
  let ok = true, why = '';
  try { bbApi('ping'); } catch (e) { ok = false; why = String(e.message).slice(0, 200); }
  const fails = ok ? 0 : Number(props.getProperty('BB_FAILS') || 0) + 1;
  props.setProperty('BB_FAILS', String(fails));
  if (ok) {
    if (props.getProperty('BB_DOWN_SINCE')) {
      const downSince = Number(props.getProperty('BB_DOWN_SINCE'));
      props.deleteProperty('BB_DOWN_SINCE'); props.deleteProperty('BB_DOWN_ALERT');
      try { requeueTextQueue(Math.max(24, (Date.now() - downSince) / 3600e3 + 6)); } catch (e) { console.log('Requeue: ' + e.message); }
      try { bbSend(bbE164(props.getProperty('ALERT_TEXT_TO') || props.getProperty('TEST_TEXT_TO')), 'I\'m back online 👋🏾 The texting Mac reconnected. If you texted me while I was down, send it again.'); } catch (e) {}
    }
    return;
  }
  if (fails < 2) return;
  if (!props.getProperty('BB_DOWN_SINCE')) props.setProperty('BB_DOWN_SINCE', String(Date.now()));
  if (Date.now() - Number(props.getProperty('BB_DOWN_ALERT') || 0) < 3 * 3600e3) return;
  props.setProperty('BB_DOWN_ALERT', String(Date.now()));
  const msg = 'Shawna can\'t reach the texting Mac, so she can\'t read or send texts right now.\n\nFix: on Mariel\'s MacBook, make sure it\'s awake and online, open BlueBubbles, and click Restart Server (or quit and reopen BlueBubbles). Shawna texts you "I\'m back online" as soon as it works.\n\nError: ' + why;
  try { MailApp.sendEmail(NOTIFY_EMAIL, '⚠️ Shawna is offline: texting Mac not reachable', msg); } catch (e) {}
  const topic = props.getProperty('NTFY_TOPIC');
  if (topic) try { UrlFetchApp.fetch('https://ntfy.sh/' + topic, {method: 'post', payload: msg, headers: {Title: 'Shawna is offline'}, muteHttpExceptions: true}); } catch (e) {}
}

// REALSCOUT (Nov 18, Julián: "if a request happens or anything active on RealScout happens Shawna should let me know").
// RealScout sends its activity to Follow Up Boss as events (source "RealScout"). Every 5 minutes: requests and inquiries
// (anything with a message, or a type like Property Inquiry / Seller Inquiry / Registration / showing) → an alert right
// away; browsing (viewed/saved homes, searches) → one "active on RealScout" alert per person per 2 hours with what they
// looked at. His own agent-dashboard views (realscout.com/agent/…), other agents' contacts and test contacts are skipped.
function checkRealScout() {
  const props = PropertiesService.getScriptProperties(), last = Number(props.getProperty('RS_LAST_EVENT') || 0);
  const evs = (fubFetch('events?limit=50&sort=-created', null, 'get').events || []).filter(e => /realscout/i.test(e.source || ''));
  if (!last) { props.setProperty('RS_LAST_EVENT', String(evs.length ? evs[0].id : 1)); return; }  // first run: start from now
  const fresh = evs.filter(e => e.id > last).reverse();
  if (!fresh.length) return;
  props.setProperty('RS_LAST_EVENT', String(fresh[fresh.length - 1].id));
  const cache = CacheService.getScriptCache(), byPerson = {};
  fresh.forEach(e => {
    if (/realscout\.com\/agent\//i.test(e.pageUrl || '')) return;
    (byPerson[e.personId] = byPerson[e.personId] || []).push(e);
  });
  Object.keys(byPerson).forEach(pid => {
    let p = null; try { p = fubFetch('people/' + pid + '?fields=id,name,firstName,lastName,tags,phones,assignedUserId,stage', null, 'get'); } catch (e) { return; }
    if (!p || isTestPerson(p) || !isMine(p.id)) return;
    const who = [realFirst(p), p.lastName].join(' ').trim() || p.name || 'Someone';
    const where = e => { const pr = e.property || {}; return [pr.street, pr.city].filter(Boolean).join(', ') || String(e.pageTitle || '').replace(/\s*\|.*$/, '').slice(0, 80); };
    const list = byPerson[pid];
    const asks = list.filter(e => String(e.message || '').trim() || /inquiry|registration|request|showing|tour|contact|offer|seller/i.test(e.type || ''));
    asks.forEach(e => {
      try { notifyJulian('🏡 ' + who + ' sent a request on RealScout', (e.type || 'Request') + (where(e) ? ': ' + where(e) : '') +
        (String(e.message || '').trim() ? '\n"' + String(e.message).trim().slice(0, 300) + '"' : '') + '\nThey\'re in Follow Up Boss. Want me to write the reply?', '', who); } catch (x) {}
      try { createCallTask(p.id, 'RealScout ' + (e.type || 'request') + (where(e) ? ' (' + where(e) + ')' : '') + '. Reply today.', 'Text'); } catch (x) {}
    });
    const browse = list.filter(e => asks.indexOf(e) < 0);
    if (!browse.length || cache.get('RS_ACT_' + pid)) return;
    cache.put('RS_ACT_' + pid, '1', 2 * 3600);
    const kinds = {}; browse.forEach(e => kinds[e.type || 'Activity'] = (kinds[e.type || 'Activity'] || 0) + 1);
    const homes = browse.map(where).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).slice(0, 3);
    try { notifyJulian('👀 ' + who + ' is active on RealScout', Object.keys(kinds).map(k => k.toLowerCase() + (kinds[k] > 1 ? ' ×' + kinds[k] : '')).join(', ') +
      (homes.length ? '\n' + homes.map(h => '• ' + h).join('\n') : '') + '\nGood moment to reach out.', '', who); } catch (x) {}
  });
}

// ============================================================
// CAMPAIGN SENDS (Nov 19, Julián: Thanksgiving article to his top active clients, "send whenever you feel is best").
// One entry per send. Between start and end (9am-8pm PT only), each 5-minute tick sends to up to BLAST_PER_TICK (15)
// people with any of the tags: a text if they're Text OK (business line), otherwise an email from julianc@bcolv.com.
// Skips other agents' contacts, test contacts, opted-out / unsubscribed / bad email / Has Agent / Not Interested /
// agents and partners. BLAST_<id> remembers who got it, so nobody gets it twice. One summary text to Julián at the end.
// BLASTS=off stops all of them. {first} = their first name.
// ============================================================
const BLASTS = [
  // Nov 20 (Julián: "send everyone the Thanksgiving text"): everyone who can be texted (TEXT_GROUPS rules below) gets the text,
  // through Wed Nov 25; the email blast now goes only to people who can't be texted.
  {id: 'thanksgiving-2026-text', noTest: true, start: '2026-11-20T09:00:00-08:00', end: '2026-11-25T20:00:00-08:00', tags: ['Top 200', 'Tier A', 'Tier B', 'Hot', 'Warm', 'open house', 'Open House'],
    stages: ['Active Client', 'Pending', 'Under Contract'], textOnly: true, anyOpenHouse: true,
    text: 'Hey {first}, it\'s Julián Crider 👋🏾 Happy early Thanksgiving! 🦃 I put together a quick list of free things happening this week in Vegas, including a turkey hotline you can text and a free holiday display for after dinner. Thought you might like it: juliancrider.com/blog/thanksgiving-week-las-vegas-free/'},
  {id: 'thanksgiving-2026', noTest: true, start: '2026-11-20T09:00:00-08:00', end: '2026-11-21T20:00:00-08:00', tags: ['Top 200'], skipTextable: true, anyOpenHouse: true,
    subject: 'Happy Thanksgiving, {first} (6 free things happening this week)',
    text: 'Hey {first}, happy early Thanksgiving! 🦃 I put together a quick list of free things happening this week in Vegas, including a turkey hotline you can text and a free holiday display for after dinner. Thought you might like it: juliancrider.com/blog/thanksgiving-week-las-vegas-free/',
    email: 'Hi {first},\n\nI just wanted to say thank you. This time of year I think about the people who make my work feel like more than work, and you\'re one of them.\n\n' +
      'I also put together a short list of things happening Thanksgiving week here in Las Vegas that most people don\'t know about:\n\n' +
      '1. Free turkey experts you can call or text, with the hours already converted to Pacific time\n2. The free USDA food safety hotline, open Thanksgiving morning\n' +
      '3. Bellagio\'s free holiday display, perfect for a walk after dinner\n4. The Ethel M Cactus Garden holiday lights in Henderson\n5. The one kitchen rule that prevents the most common Thanksgiving fire\n' +
      '6. A free turkey giveaway this Saturday in North Las Vegas, worth forwarding to anyone who could use a little help this year\n\n' +
      'Here\'s the full list with all the details: https://juliancrider.com/blog/thanksgiving-week-las-vegas-free/\n\nFrom my family to yours, Happy Thanksgiving.'},
  // Dec 6 (Julián: "switch new years to email"): EMAIL ONLY (no text field, so nobody is texted), from julianc@bcolv.com.
  // The test email comes Dec 30 (testFrom) so he can say yes before the 31st; nothing goes to clients without his yes.
  {id: 'newyear-2027', testFrom: '2026-12-30T10:00:00-08:00', start: '2026-12-31T09:00:00-08:00', end: '2027-01-01T20:00:00-08:00',
    tags: ['Top 200', 'VIP', 'past client', 'Past Client'], stages: ['Past Client'],
    subject: 'Happy New Year, {first}',
    email: 'Hi {first},\n\nBefore the year turns over, I wanted to say thank you. Every conversation, referral and kind word this year meant a lot to me.\n\n' +
      'I hope 2027 brings you and yours good health, good news and plenty of reasons to celebrate. If a move, a sale or just a question about your home is on your list this year, I\'m always a text or an email away.\n\n' +
      'Happy New Year!'},
  // Dec 12 (Julián: a well-designed HTML market newsletter 2-4 times a month, "maybe only 50 a day" so his email isn't
  // flagged; option 2 = Top 200 only, from julianc@bcolv.com). EMAIL ONLY. Test email + his yes first (blastTest).
  // Each issue = one new entry here + one emails/newsletter-YYYY-MM*.html file (every number sourced in the email).
  {id: 'newsletter-2026-12', testFrom: '2026-12-12T09:00:00-08:00', start: '2026-12-14T09:00:00-08:00', end: '2026-12-23T20:00:00-08:00',
    tags: ['Top 200'], perDay: 50, skipDays: ['Sat', 'Sun'], html: 'emails/newsletter-2026-12.html',
    subject: '{first}, prices didn\'t fall. Here\'s what did change.',
    email: 'Hi {first},\n\nYou may have seen "Las Vegas home prices down" this week. The typical single-family home sold for $476,000 in November, $1,000 more than October and still close to the $490,000 record from this spring. What changed is the pace: about 7 months of homes for sale (5 a year ago) and 15.5% fewer sales.\n\n' +
      'Buyers: the most choice in over a year, and sellers are more open to credits and rate buydowns. Sellers: price right in the first two weeks. Owners: your home is likely still close to its peak value.\n\n' +
      'Curious what yours would sell for? https://juliancrider.com/?value\n\nSources: Las Vegas Realtors November 2026 report; Freddie Mac PMMS (30-year average 7.21%, Dec 3, 2026).\n\nReply "unsubscribe" and you won\'t get another one.'}
];
/** The designed HTML of a blast (b.html = repo path, e.g. emails/newsletter-2026-12.html), read from GitHub main, cached 1 h. */
function blastHtml(b) {
  const cache = CacheService.getScriptCache(), k = 'BHTML_' + b.id, hit = cache.get(k);
  if (hit) return hit;
  try {
    const r = UrlFetchApp.fetch('https://raw.githubusercontent.com/jspice205/JuilanCrider.com/main/' + b.html, {muteHttpExceptions: true});
    const t = r.getResponseCode() === 200 ? r.getContentText() : '';
    if (/<\/html>/i.test(t)) { const h = t.replace(/src="https:\/\/(?:www\.)?juliancrider\.com\//g, 'src="' + EMAIL_IMG_BASE);
      if (h.length < 95000) cache.put(k, h, 3600); return h; }
  } catch (e) { console.log('Blast html ' + b.id + ': ' + e.message); }
  return '';
}
const BLAST_SKIP = /^(Unsubscribed|Do Not Email|Bad Email|Not Interested|Has Agent|Deceased|Agent|Partner|Text Opt-Out|No Shawna)$/i;
function blastPeople(tags, stages) {
  const me = Number(PropertiesService.getScriptProperties().getProperty('FUB_ME') || 0) || fubFetch('me', null, 'get').id, out = {};
  [].concat((tags || []).map(t => 'tags=' + encodeURIComponent(t)), (stages || []).map(st => 'stage=' + encodeURIComponent(st))).forEach(qry => {
    let next = '', guard = 0;
    do {
      const r = fubFetch('people?' + qry + '&limit=100&fields=id,firstName,lastName,name,tags,emails,phones,assignedUserId,stage,customBirthday,created' + (next ? '&next=' + next : ''), null, 'get');
      (r.people || []).forEach(p => { if (Number(p.assignedUserId) === Number(me)) out[p.id] = p; });
      next = (r._metadata || {}).next || '';
    } while (next && ++guard < 20);
  });
  return Object.keys(out).map(k => out[k]);
}
// WHO CAN BE TEXTED (Nov 20, Julián: "anyone in my hot or warm list or in a deal stage can receive text messages after that
// first message"; open-house visitors too; agents stay on their own list). 'ok' = Text OK already; 'first' = may get a first
// text that says how to opt out (then Text OK); '' = not by text. Clients in a deal (stage Active Client / Pending / Under
// Contract) always qualify. Everyone else needs an inquiry (sign-in / first contact) in the last 90 days, the federal Do Not
// Call window, unless Julián says they're DNC checked (OH_OPTIN_ALL=on). "Not DNC checked" contacts wait for that too.
const TEXT_GROUPS = /^(open house|tier a|tier b|hot|warm|jc hot|jc warm)$/i, DEAL_STAGES_TEXT = /^(active client|pending|under contract)$/i;
const NO_TEXT_TAGS = /^(text opt-out|has agent|agent|partner|unsubscribed|not interested|deceased|bought elsewhere|no shawna|do not text|test\b)/i;
function textable(p, opts) {
  opts = opts || {};
  const tags = p.tags || [], props = PropertiesService.getScriptProperties();
  if (tags.some(t => NO_TEXT_TAGS.test(t)) || /^(trash)$/i.test(String(p.stage || '')) || isTestPerson(p)) return '';
  if (!goodPhones(p).length) return '';
  if (tags.indexOf('Text OK') >= 0) return 'ok';
  if (DEAL_STAGES_TEXT.test(String(p.stage || ''))) return 'first';
  if (!tags.some(t => TEXT_GROUPS.test(t))) return '';
  if (props.getProperty('OH_OPTIN_ALL') === 'on') return 'first';
  // One-time exception Julián chose (Nov 20: "for today, anyone that was at the open house, excluding agents, gets the
  // Thanksgiving text"): older open-house visitors get that greeting with the STOP line, but are NOT added to the texting list.
  if (opts.anyOpenHouse && tags.some(t => /^open house$/i.test(t))) { const r = textable(p); return r || 'greeting'; }
  if (tags.indexOf('Not DNC checked') >= 0) return '';
  let since = null;
  try { const notes = fubFetch('notes?personId=' + p.id + '&limit=20&fields=id,body', null, 'get').notes || [];
    const m = notes.map(n => String(n.body || '')).join('\n').match(/Signed in:?\s*(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})/);
    since = m ? new Date(m[1]) : null; } catch (e) {}
  if (!since && p.created && new Date(p.created) > LIVE_SINCE) since = new Date(p.created);
  return since && Date.now() - since.getTime() < 90 * 864e5 ? 'first' : '';
}
const FIRST_TEXT_OPTOUT = ' (If you\'d rather not get texts from me, just reply STOP.)';
function markTextOk(p, how) {
  try { fubFetch('people/' + p.id + '?mergeTags=true', {tags: ['Text OK']}, 'put');
    fubFetch('notes', {personId: p.id, subject: 'Text consent', body: 'First text sent ' + new Date().toISOString().slice(0, 10) + ' with a "reply STOP" opt-out (' + how + '; Julián\'s texting rule, Nov 20). STOP → Text Opt-Out.'}); } catch (e) {}
}
// Sends one message (text if they can be texted, else email). Returns 'text' | 'email' | '' (skipped).
function sendTouch(p, text, subject, email, label, opts) {
  opts = opts || {};
  const tags = p.tags || [];
  if (isTestPerson(p) || tags.some(t => BLAST_SKIP.test(t)) || /^(Trash)$/i.test(String(p.stage || ''))) return '';
  let first = realFirst(p) || 'there'; if (/^(caller|unknown|no name|test)\b/i.test(first)) first = 'there';
  const fill = s => String(s).replace(/\{first\}/g, first);
  const phone = goodPhones(p)[0];
  let textErr = '';
  const can = phone && !isOwnNumber(phone) ? (tags.indexOf('Text OK') >= 0 ? 'ok' : textable(p, {anyOpenHouse: opts.anyOpenHouse})) : '';
  if (opts.skipTextable && can) return '';  // they get the text version from the text send
  if (text && can) {
    try {  // Nov 20: a text that can't go (texting Mac down) falls back to email instead of blocking the whole send
      const body = humanize(fill(text)) + (can === 'first' || can === 'greeting' ? FIRST_TEXT_OPTOUT : '');
      PropertiesService.getScriptProperties().setProperty('AI_SENDING_' + phone, String(Date.now()));
      // Nov 20 (Julián: "they may not know who sent the text"): a first text from him always brings his contact card.
      const card = can === 'first' || can === 'greeting';
      bbSendParts(phone, body + (card ? ' || [contact card]' : ''));
      try { fubFetch('notes', {personId: p.id, subject: textSentSubject(), body: body + (card ? '\n[contact card]' : '') + '\n\n(' + label + ')'}); } catch (e) {}
      if (can === 'first') markTextOk(p, label);
      return 'text';
    } catch (e) { textErr = String(e.message || e); }
  }
  if (opts.textOnly) { if (textErr) throw new Error('text: ' + textErr); return ''; }
  const addr = (p.emails || []).filter(e => e.status !== 'Invalid').map(e => e.value).filter(validEmail)[0];
  if (email && addr) {
    const r = opts.html ? sendFromBcolv(addr, fill(subject), fill(email), null, true, fill(opts.html)) : sendFromBcolv(addr, fill(subject), fill(email));
    if (!r || r.ok === false) throw new Error('email to ' + addr + ': ' + ((r && r.error) || 'failed'));
    try { fubFetch('notes', {personId: p.id, subject: 'Email sent: ' + fill(subject), body: 'From julianc@bcolv.com to ' + addr + ':\n\n' + fill(email) + '\n\n(' + label + ')'}); } catch (e) {}
    return 'email';
  }
  if (textErr) throw new Error('text: ' + textErr);
  return '';
}
// Nov 20 catch-up (Julián: "for the text that already went out can you add my contact card… they may not know who sent
// the text"): people whose Thanksgiving text was their FIRST text from him (it had the STOP line, no "it's Julián") get one
// short text saying who it is + his contact card. 9am-8pm, 15 per tick, once each (CARDCATCH_DONE). Ends Nov 25.
function sendCardCatchup() {
  if (outboundTextsPaused()) return;  // Dec 4: Apple blocked the business number for iMessage
  const cache = CacheService.getScriptCache();
  if (cache.get('CARD_RUN')) return;
  cache.put('CARD_RUN', '1', 600);
  try { sendCardCatchupNow(); } finally { cache.remove('CARD_RUN'); }
}
function sendCardCatchupNow() {
  const props = PropertiesService.getScriptProperties(), hour = Number(Utilities.formatDate(new Date(), 'America/Los_Angeles', 'H'));
  if (hour < 9 || hour >= 20 || Date.now() > new Date('2026-11-25T20:00:00-08:00').getTime() || props.getProperty('CARDCATCH') === 'off') return;
  const st = JSON.parse(props.getProperty('BLAST_thanksgiving-2026-text') || '{"done":[]}'), done = JSON.parse(props.getProperty('CARDCATCH_DONE') || '[]');
  let n = 0;
  const maxN = groupTextsLeft();
  if (!maxN) return;
  for (let i = 0; i < st.done.length && n < maxN; i++) {
    const id = st.done[i]; if (done.indexOf(id) >= 0) continue;
    try {
      const notes = fubFetch('notes?personId=' + id + '&limit=15&fields=id,subject,body,created', null, 'get').notes || [];
      const tg = notes.filter(x => /^Text sent/.test(x.subject || '') && /\(thanksgiving-2026-text\)/.test(x.body || ''))[0];
      if (tg && Date.now() - new Date(tg.created).getTime() < 3 * 6e4) continue;  // just sent: next tick
      // Nov 20 (Shawn Meagher 253 never got his card): mark someone done only when skipped on purpose or after the send works;
      // a failed send is retried up to 3 times (CARDCATCH_TRY_<id>) instead of being lost.
      const markDone = () => { done.push(id); props.setProperty('CARDCATCH_DONE', JSON.stringify(done)); };
      if (!tg || /it's Julián|\[contact card\]/.test(tg.body) || !/reply STOP/.test(tg.body)) { markDone(); continue; }  // knew him already, or got the card
      if (notes.some(x => /contact card/i.test(x.body || '') && x.id !== tg.id)) { markDone(); continue; }  // already got his card another way (e.g. the apology text)
      const p = fubFetch('people/' + id + '?fields=id,firstName,name,tags,phones', null, 'get');
      // Nov 20 (Lily Saxton 290 said "committed to a realtor", then got the card a minute later): no card for anyone tagged out
      // (Has Agent, Not Interested, opt-out…) or who has texted back since the Thanksgiving text (they're in a conversation now).
      if ((p.tags || []).some(t => NO_TEXT_TAGS.test(t))) { markDone(); continue; }
      if (notes.some(x => /^Text from/.test(x.subject || '') && new Date(x.created) > new Date(tg.created))) { markDone(); continue; }
      const phone = goodPhones(p)[0]; if (!phone) { markDone(); continue; }
      const tries = Number(props.getProperty('CARDCATCH_TRY_' + id) || 0);
      if (tries >= 3) { markDone(); continue; }
      props.setProperty('CARDCATCH_TRY_' + id, String(tries + 1));
      const msg = 'P.S. this is Julián Crider, Realtor with Boeckle & Co. 👋🏾 Here\'s my contact card so you know it\'s me.';
      props.setProperty('AI_SENDING_' + phone, String(Date.now()));
      bbSendParts(phone, msg + ' || [contact card]'); groupTextSent(); markDone(); props.deleteProperty('CARDCATCH_TRY_' + id);
      fubFetch('notes', {personId: id, subject: textSentSubject(), body: msg + '\n[contact card]\n\n(thanksgiving contact card)'});
      n++; if (n < maxN) Utilities.sleep(textGap());
    } catch (e) { console.log('Card catch-up ' + id + ': ' + e.message); }
  }
}
/** Group-text budget (Julián, Nov 20: "three at a time so I don't get flagged by AT&T"): at most TEXT_PER_TICK (default 3)
 *  group texts in any 5 minutes, shared by text blasts, the card catch-up and Text Queue group steps. */
function groupTextsLeft() {
  const props = PropertiesService.getScriptProperties(), max = Number(props.getProperty('TEXT_PER_TICK') || 3);
  const recent = JSON.parse(props.getProperty('GROUP_TEXTS') || '[]').filter(t => Date.now() - t < 4.5 * 6e4);
  return Math.max(0, max - recent.length);
}
function groupTextSent() {
  const props = PropertiesService.getScriptProperties();
  const recent = JSON.parse(props.getProperty('GROUP_TEXTS') || '[]').filter(t => Date.now() - t < 4.5 * 6e4);
  recent.push(Date.now()); props.setProperty('GROUP_TEXTS', JSON.stringify(recent));
}
/** A human-looking pause between texts in a group send (carriers flag bursts): 20-45 s. */
function textGap() { return 20000 + Math.floor(Math.random() * 25000); }
function runBlasts() {
  // Dec 6: group TEXTS stay paused (campaignPaused('blast')), checked per blast in runBlastsNow; email-only blasts still go.
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('BLASTS') === 'off') return;
  // Nov 20: a 5-minute tick that ran long overlapped the next one and 3 people got the Thanksgiving text twice. One run at a
  // time (BLAST_RUN, 10 min), and each person is re-checked against the saved state right before sending.
  const cache = CacheService.getScriptCache();
  if (cache.get('BLAST_RUN')) return;
  cache.put('BLAST_RUN', '1', 600);
  try { runBlastsNow(props); } finally { cache.remove('BLAST_RUN'); }
}
function blastTest(b, props) {
  if (props.getProperty('BLAST_TEST_' + b.id)) return;  // test already sent, waiting for his yes
  props.setProperty('BLAST_TEST_' + b.id, String(Date.now()));
  const me = {firstName: 'Julián'}, fill = s => String(s || '').replace(/\{first\}/g, 'Julián');
  const boss = bbE164(props.getProperty('ALERT_TEXT_TO') || props.getProperty('TEST_TEXT_TO') || '');
  try { if (b.text && boss) { bbSendParts(boss, '🧪 TEST of your group text "' + b.id.replace(/-/g, ' ') + '". This is exactly what they get:'); Utilities.sleep(1500);
    bbSendParts(boss, humanize(fill(b.text)) + FIRST_TEXT_OPTOUT + ' || [contact card]'); } } catch (e) { console.log('Blast test text: ' + e.message); }
  let emailNote = '';
  try { if (b.email && b.subject) { const html = b.html ? blastHtml(b) : ''; const r = html ? sendFromBcolv(NOTIFY_EMAIL, fill(b.subject), fill(b.email), null, true, fill(html)) : sendFromBcolv(NOTIFY_EMAIL, fill(b.subject), fill(b.email)); emailNote = r && r.ok !== false ? '\n\n✉️ The test email is in your julianc@bcolv.com inbox now. Check the subject line on your phone.' : '\n\n⚠️ The test email didn\'t send: ' + ((r && r.error) || 'unknown'); } } catch (e) { emailNote = '\n\n⚠️ The test email didn\'t send: ' + e.message; }
  const n = addPending({kind: 'blast', blastId: b.id, label: b.id.replace(/-/g, ' '), who: 'group send', at: Date.now()});
  bossTextSafe('🧪 Before "' + b.id.replace(/-/g, ' ') + '" goes to anyone, here\'s your test.' + (b.text ? '\n\n📱 The text just came to your phone (first-timers also get the STOP line and your card).' : '') + emailNote + '\n\nLook right? Say yes and it goes out' + (b.text ? ' (3 texts every 5 minutes). ' : ' by email only, nobody gets a text. ') + yesHint(n));
}
function runBlastsNow(props) {
  const hour = Number(Utilities.formatDate(new Date(), 'America/Los_Angeles', 'H')), now = Date.now();
  if (hour < 9 || hour >= 20) return;
  BLASTS.forEach(b => {
    if (b.text && campaignPaused('blast')) return;  // Dec 4: no group texts until a registered texting service
    if (now > new Date(b.end).getTime()) return;
    if (now < new Date(b.start).getTime()) {  // the test can come early (testFrom) so his yes is in before the send day
      if (!b.noTest && b.testFrom && now >= new Date(b.testFrom).getTime() && !props.getProperty('BLAST_OK_' + b.id)) blastTest(b, props);
      return;
    }
    const k = 'BLAST_' + b.id, st = JSON.parse(props.getProperty(k) || '{"done":[],"text":0,"email":0,"skip":0}');
    if (st.finished) return;
    // TEST FIRST (Julián, Nov 20: "do the test first moving forward"): before any group send, he gets the exact text (with his
    // card) and the exact email, then one approval. Nothing goes to clients until he says yes. Old sends already approved skip it.
    if (!b.noTest && !props.getProperty('BLAST_OK_' + b.id)) { blastTest(b, props); return; }
    if (b.textOnly && !groupTextsLeft()) return;  // this 5-minute window's texts are used up
    const people = blastPeople(b.tags, b.stages).filter(p => st.done.indexOf(p.id) < 0);
    // Nov 20 (Julián: "space the text messages out so I don't get flagged as spam by AT&T"): text sends go a few per 5-minute
    // tick with 20-45 s random gaps (about 40 an hour); emails keep BLAST_PER_TICK.
    let n = 0, i = 0, max = b.textOnly ? groupTextsLeft() : Number(props.getProperty('BLAST_PER_TICK') || 15), stopped = false;
    // Dec 12 (Julián: newsletter "maybe only 50 a day" so his email isn't flagged): perDay caps emails+texts per PT day.
    const today = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd');
    if (b.perDay) { if (st.day !== today) { st.day = today; st.dayN = 0; } max = Math.min(max, b.perDay - st.dayN); if (max <= 0) return; }
    if (b.skipDays && b.skipDays.indexOf(Utilities.formatDate(new Date(), 'America/Los_Angeles', 'EEE')) >= 0) return;
    const html = b.html ? blastHtml(b) : '';
    if (b.html && !html) return;  // the designed email didn't load: wait, never send a broken one
    for (; i < people.length && n < max; i++) {
      const p = people[i];
      try { const fresh = JSON.parse(props.getProperty(k) || '{}'); if ((fresh.done || []).indexOf(p.id) >= 0) continue; } catch (e) {}
      try { const how = sendTouch(p, b.text, b.subject, b.email, b.id, {textOnly: b.textOnly, skipTextable: b.skipTextable, anyOpenHouse: b.anyOpenHouse, html: html});
        if (how) { st[how]++; n++; if (b.perDay) st.dayN = (st.dayN || 0) + 1; if (how === 'text') groupTextSent(); } else st.skip++; }
      catch (e) {
        console.log('Blast ' + b.id + ': ' + e.message);
        // Nov 20 (the Thanksgiving send stalled at 22): one person who can't be reached must never block everyone after them.
        // Mailer trouble → stop this tick and retry; anything else → retry that person up to 6 ticks (~30 min), then skip.
        st.fail = st.fail || {}; st.fail[p.id] = (st.fail[p.id] || 0) + 1; props.setProperty(k, JSON.stringify(st));
        if (/^email to /.test(e.message) && st.fail[p.id] < 6) { stopped = true; break; }
        if (st.fail[p.id] < 6) continue;
        st.skip++;
      }
      st.done.push(p.id);
      props.setProperty(k, JSON.stringify(st));
      Utilities.sleep(b.textOnly && n ? textGap() : 400);
    }
    if (!stopped && i >= people.length && people.every(p => st.done.indexOf(p.id) >= 0)) {
      st.finished = true; props.setProperty(k, JSON.stringify(st));
      try { bossTextSafe('✅ Done: your "' + b.id.replace(/-/g, ' ') + '" message went out. ' + (b.textOnly ? st.text + ' texts from your business line, ' + st.skip + ' not texted (no mobile, older than 3 months without a DNC check, agents/partners, opted out or test contacts; most got the email instead).'
        : st.email + ' emails from julianc@bcolv.com, ' + st.text + ' texts, ' + st.skip + ' skipped (got the text instead, no email, opted out, agents or test contacts).')); } catch (e) {}
    }
  });
}

// BIRTHDAYS (Nov 19, Julián: "send the birthday message a few days before a client's birthday or birthday month… so they
// have time to sign up" for freebies). Daily after 9am: his contacts with the FUB Birthday field 3 days out, or tagged
// "Bday <Month>" when the 1st of that month is 3 days out, get one early-birthday note with the freebies list (text if
// Text OK, else bcolv email). Pool = tags Top 200 / VIP / past client / Text OK / Bday <Month>. BDAY_<id>_<year> = once a
// year. One heads-up text to Julián listing who got it. BIRTHDAYS=off stops it.
const BDAY_MSG = {
  text: 'Happy early birthday, {first}! 🎂 Quick heads up so you can plan: a lot of places give birthday freebies, but most need you signed up in their app a few days ahead. Here\'s a good list: https://freebl.co Hope it\'s a great one.',
  subject: 'Happy early birthday, {first} 🎂',
  email: 'Hi {first},\n\nYour birthday is coming up, so happy early birthday!\n\nA quick tip so you can plan: a lot of restaurants and shops give free birthday treats, but most of them need you signed up in their app or rewards program a few days ahead. Here\'s a good list to look through: https://freebl.co\n\nHope it\'s a great one.'};
function runBirthdays() {
  if (campaignPaused('bday')) return;
  const props = PropertiesService.getScriptProperties(), tz = 'America/Los_Angeles';
  if (props.getProperty('BIRTHDAYS') === 'off') return;
  const today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd'), hour = Number(Utilities.formatDate(new Date(), tz, 'H'));
  if (hour < 10 || hour >= 19 || props.getProperty('BDAY_RUN') === today) return;
  // Dec 6: texts only to Text OK people, inside the shared 3-per-5-minutes budget with 20-45 s gaps; the rest wait for the
  // next 5-minute tick (no bursts on the 1st, when everyone tagged "Bday <Month>" is due). Others get the email.
  const in3 = new Date(Date.now() + 3 * 864e5), md = Utilities.formatDate(in3, tz, 'MM-dd'), year = Utilities.formatDate(in3, tz, 'yyyy');
  const monthTag = Utilities.formatDate(in3, tz, 'd') === '1' ? 'Bday ' + Utilities.formatDate(in3, tz, 'MMMM') : '';
  const pool = blastPeople(['Top 200', 'VIP', 'past client', 'Text OK'].concat(monthTag ? [monthTag] : []));
  const sent = JSON.parse(props.getProperty('BDAY_LIST') || '{}'); if (sent.d !== today) { sent.d = today; sent.n = []; }
  let waiting = 0;
  pool.forEach(p => {
    const bd = String(p.customBirthday || '').slice(5, 10), hit = bd === md || (monthTag && (p.tags || []).indexOf(monthTag) >= 0);
    const k = 'BDAY_' + p.id + '_' + year;
    if (!hit || props.getProperty(k)) return;
    const textOk = (p.tags || []).indexOf('Text OK') >= 0;
    if (textOk && groupTextsLeft() <= 0) { waiting++; return; }
    try { const how = sendTouch(textOk ? p : Object.assign({}, p, {phones: []}), BDAY_MSG.text, BDAY_MSG.subject, BDAY_MSG.email, 'early birthday');
      props.setProperty(k, '1'); if (how) sent.n.push((realFirst(p) + ' ' + (p.lastName || '')).trim() + ' (' + how + ')');
      if (how === 'text') { groupTextSent(); Utilities.sleep(textGap()); } }
    catch (e) { console.log('Birthday ' + p.id + ': ' + e.message); }
  });
  props.setProperty('BDAY_LIST', JSON.stringify(sent));
  if (waiting) return;
  props.setProperty('BDAY_RUN', today);
  if (sent.n.length) try { bossTextSafe('🎂 Sent early birthday wishes with the freebies list to:\n\n' + sent.n.join('\n')); } catch (e) {}
}

// ---------- Unfinished sign-ins (Dec 14, Julián: Matt at the 2074 Cherry Creek open house typed his info but never tapped
// Sign in, so nothing was saved) ----------
// The sign-in forms send what was typed (name + phone or email) when the visitor stops typing or leaves the page. It lands in
// the "Unfinished Sign-Ins" tab only: nothing goes to FUB, no texts, no emails (they never finished, so no consent). 10+ min
// later, if no real sign-in with that phone/email arrived, Julián gets one alert with the name and number.
const DRAFT_TAB = {name: 'Unfinished Sign-Ins', color: '#7f8c8d', headers: ['When', 'Name', 'Phone', 'Email', 'Open House', 'Status']};
function saveDraftSignIn(d) {
  const name = String(d.name || '').trim().slice(0, 80), phone = String(d.phone || '').replace(/[^\d+]/g, '').slice(0, 16), email = String(d.email || '').trim().slice(0, 120);
  if (!name || (!phone && !/@/.test(email)) || isSolicitation(d)) return {ok: true};
  const sh = ensureTab(getSS(), DRAFT_TAB), key = (phone || email).toLowerCase();
  const last = sh.getLastRow();
  if (last > 1) {  // one row per person: update their row while they keep typing
    const rows = sh.getRange(2, 1, last - 1, 6).getValues();
    for (let i = rows.length - 1; i >= Math.max(0, rows.length - 40); i--) {
      const k = String(rows[i][2] || rows[i][3]).toLowerCase(), nm = String(rows[i][1]).toLowerCase();
      if ((k === key || nm === name.toLowerCase()) && rows[i][5] === 'waiting' && Date.now() - new Date(rows[i][0]).getTime() < 3 * 36e5) {
        sh.getRange(i + 2, 2, 1, 4).setValues([[name, phone, email, String(d.property || '')].map(cell)]); return {ok: true};
      }
    }
  }
  sh.appendRow([new Date(), name, phone, email, String(d.property || ''), 'waiting'].map(cell));
  return {ok: true};
}
function processDraftSignIns() {
  const ss = getSS(), sh = ss.getSheetByName(DRAFT_TAB.name); if (!sh || sh.getLastRow() < 2) return;
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues(), now = Date.now();
  let signed = null;
  rows.forEach((r, i) => {
    if (r[5] !== 'waiting' || now - new Date(r[0]).getTime() < 10 * 6e4) return;
    if (!signed) {  // phones + emails of real sign-ins/leads from the last day
      signed = {};
      ['Sign-Ins', 'Website Leads'].forEach(n => { const s = ss.getSheetByName(n); if (!s || s.getLastRow() < 2) return;
        const from = Math.max(2, s.getLastRow() - 60);
        s.getRange(from, 1, s.getLastRow() - from + 1, Math.min(6, s.getLastColumn())).getValues().forEach(x => x.forEach(v => {
          const str = String(v || '').toLowerCase(); if (/@/.test(str)) signed[str.trim()] = 1; const dg = str.replace(/\D/g, '').slice(-10); if (dg.length === 10) signed[dg] = 1; })); });
    }
    const ph = String(r[2]).replace(/\D/g, '').slice(-10), em = String(r[3]).toLowerCase().trim();
    if ((ph && signed[ph]) || (em && signed[em])) return sh.getRange(i + 2, 6).setValue('signed in');
    sh.getRange(i + 2, 6).setValue('alerted');
    try { notifyJulian('📝 Unfinished sign-in', r[1] + (r[2] ? ' · ' + r[2] : '') + (r[3] ? ' · ' + r[3] : '') + (r[4] ? ' · ' + r[4] : '') +
      '. They typed their info but never tapped Sign in, so they are NOT in Follow Up Boss and get no texts. Say "add ' + r[1] + ' ' + (r[2] || r[3]) + '" if you want them added.', '', r[1]); } catch (e) {}
  });
}
function remindUpcoming() {
  try { checkTextingMac(); } catch (e) { console.log('Mac check: ' + e.message); }
  try { checkRealScout(); } catch (e) { console.log('RealScout: ' + e.message); }
  try { processDraftSignIns(); } catch (e) { console.log('Unfinished sign-ins: ' + e.message); }
  try { fileSignedPaperwork(); } catch (e) { console.log('Signed paperwork: ' + e.message); }
  try { sendCardCatchup(); } catch (e) { console.log('Card catch-up: ' + e.message); }  // cards first: people should know it's him
  try { runBlasts(); } catch (e) { console.log('Blasts: ' + e.message); }
  try { runBirthdays(); } catch (e) { console.log('Birthdays: ' + e.message); }
  try { runOpenHouseOptIn(); } catch (e) { console.log('Open house texts: ' + e.message); }
  try { processFubOutbox(); } catch (e) { console.log('Outbox: ' + e.message); }
  try { processShawnaCommands(); } catch (e) { console.log('Shawna commands: ' + e.message); }
  try { syncCalendars(); } catch (e) { console.log('Calendar sync: ' + e.message); }
  try { processPersonalEmailOutbox(); } catch (e) { console.log('Personal email: ' + e.message); }
  try { checkClientEmails(); } catch (e) { console.log('Email alerts: ' + e.message); }
  try { processEmailAssistant(); } catch (e) { console.log('Email assistant: ' + e.message); }
  try { applySettings(); } catch (e) { console.log('Settings: ' + e.message); }
  const now = Date.now(), props = PropertiesService.getScriptProperties();
  // About 25 minutes out (Julián, Nov 14; was 15). The 5-minute tick catches each event once when it's 23-28 minutes
  // away; something booked later than that still gets its reminder right away (at least 5 minutes out).
  const events = CalendarApp.getDefaultCalendar().getEvents(new Date(now + 5 * 6e4), new Date(now + 28 * 6e4))
    .filter(ev => ev.getStartTime().getTime() >= now + 5 * 6e4);  // never for something already under way
  events.forEach(ev => {
    const key = 'REM_' + ev.getId().slice(0, 40) + '_' + ev.getStartTime().getTime();
    if (props.getProperty(key) || ev.isAllDayEvent()) return;
    if (/\[synced by Shawna\]/.test(ev.getDescription() || '')) return;  // copies from bcolv/FUB: no automatic client reminders
    const blob = [ev.getDescription(), ev.getLocation(), ev.getTitle()].join('\n');
    const m = blob.match(/(?:\+?1[\s.-]?)?\(?(\d{3})\)?[\s.-]?(\d{3})[\s.-]?(\d{4})/);
    if (!m) return;
    const phone = m[1] + m[2] + m[3];
    if (bbE164(phone) === TEXTING.myNumber) return;
    props.setProperty(key, '1');  // one reminder per event, even if sending fails
    let person = null;
    try { person = (fubFetch('people?limit=1&fields=id,firstName,tags&phone=' + phone, null, 'get').people || [])[0] || null; } catch (e) {}
    if (person && (person.tags || []).indexOf('Text Opt-Out') >= 0) return;
    const titleName = (ev.getTitle().match(/:\s*([A-Za-z\u00C0-\u017F'-]+)/) || [])[1];
    const first = (person && person.firstName) || titleName || 'there';
    const time = Utilities.formatDate(ev.getStartTime(), 'America/Los_Angeles', 'h:mm a');
    const where = String(ev.getLocation() || '').split(',')[0].trim();
    const text = /showing|tour/i.test(ev.getTitle())
      ? `Hey ${first}, Julián here 👋🏾 Quick reminder, I'll see you ${where ? 'at ' + where + ' ' : ''}at ${time}. If anything changed, just text me. See you soon!`
      : `Hey ${first}, Julián here 👋🏾 Quick reminder about our ${time} today. See you soon!`;
    try {
      bbSend(phone, text);
      if (person) fubFetch('notes', {personId: person.id, subject: textSentSubject('Reminder text sent'), body: text});
    } catch (err) { console.log('Reminder not sent for "' + ev.getTitle() + '": ' + err.message); }
  });
}

/** A text Julián approved (scheduled for later): goes to their number unless they opted out, logged in Follow Up Boss. */
function sendApprovedText(personId, text) {
  const p = fubFetch('people/' + personId + '?fields=id,firstName,tags,phones', null, 'get');
  if ((p.tags || []).indexOf('Text Opt-Out') >= 0) return 'skipped: they opted out';
  const phone = goodPhones(p)[0];
  if (!phone) return 'skipped: no mobile number';
  PropertiesService.getScriptProperties().setProperty('AI_SENDING_' + phone, String(Date.now()));
  bbSendParts(phone, text);
  try { fubFetch('notes', {personId: p.id, subject: textSentSubject(), body: text + '\n\n(scheduled by Julián)'}); } catch (e) {}
  return 'sent';
}

/** True when a text starting with the same words is already on this person's FUB timeline since `since` (echo or sent note). */
function alreadyOnTimeline(personId, text, since) {
  try {
    const want = String(text || '').split('||')[0].replace(/\s+/g, ' ').trim().slice(0, 60), t0 = since instanceof Date ? since.getTime() : 0;
    return (fubFetch('notes?personId=' + personId + '&limit=15&sort=-created&fields=subject,body,created', null, 'get').notes || [])
      .some(n => /^(Text from Julián|Text sent)/.test(n.subject || '') && new Date(n.created).getTime() >= t0 - 6e4 &&
        String(n.body || '').replace(/\s+/g, ' ').trim().slice(0, 60) === want);
  } catch (e) { return false; }
}

const SIGNUP_TEXTS_ON = '2026-12-14T01:00:00Z';
const SIGNUP_STEP_RE = /^(oh-(2h|24h|72h|d\d+)|web-|quiz-)/;
/** Hours after the sign-up a series step is due (longest if two series share the name). */
function signupStepHours(step) {
  const s = String(step).replace(/-first$/, ''); let h = 0;
  Object.keys(OPEN_HOUSE_TEXTS).forEach(k => (OPEN_HOUSE_TEXTS[k] || []).forEach(x => { if (x.step === s) h = Math.max(h, Number(x.hours) || 0); }));
  return Math.max(h, 2);  // old rows were queued at 2 h for oh-2h
}
function processTextQueue() {
  // Dec 6: while automatic group sends are paused, one-to-one rows still go (call recaps/thanks/call-backs, his scheduled texts).
  const oneToOneOnly = outboundTextsPaused();
  if (textingOff()) return;
  const hour = Number(Utilities.formatDate(new Date(), 'America/Los_Angeles', 'H'));
  // Quiet hours: 9am-9pm. Replies to someone who JUST called and asked for a text (recap/thanks/call-back) may go from 8am
  // (the TCPA window is 8am-9pm; Nov 14: Randall called at 8:02 running late and his recap waited until 9).
  if (hour < 8 || hour >= 21) return;
  const early = hour < 9;
  const sheet = getSS().getSheetByName(TEXT_QUEUE_TAB.name);
  if (!sheet || sheet.getLastRow() < 2) return;
  const props = PropertiesService.getScriptProperties();
  // Texting Mac down (Nov 20): texts wait without using up their retries; emails still go. Once it's back, anything that
  // failed during the outage goes back in line (requeueTextQueue), once per outage and once now for the Nov 19-20 outage.
  const macDown = !!props.getProperty('BB_DOWN_SINCE');
  if (!macDown && !props.getProperty('REQUEUE_20261120')) { props.setProperty('REQUEUE_20261120', '1'); requeueTextQueue(48); }
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, TEXT_QUEUE_TAB.headers.length).getValues();
  let sentNow = 0, groupNow = 0;
  rows.forEach((r, i) => {
    const [due, id, , step, status, tries, , text] = r;
    if (status !== 'pending' || !(due instanceof Date) || due > new Date() || sentNow >= 20) return;
    // Dec 14 (his yes): sign-up texts (open house, website, quiz) are one-to-one and go again. Rows saved while texting was
    // paused (sign-ups more than 24 h before SIGNUP_TEXTS_ON) are dropped, so nobody gets "thanks for coming by today" weeks late.
    const signup = SIGNUP_STEP_RE.test(step);
    if (signup && due.getTime() - signupStepHours(step) * 36e5 < new Date(SIGNUP_TEXTS_ON).getTime() - 864e5) return sheet.getRange(i + 2, 5).setValue('skipped: queued while texting was paused');
    if (oneToOneOnly && !signup && !/^(call-(recap|thanks|followup)|scheduled$|autoemail-|opp-|ohtext-)/.test(step) && !(/^t21-/.test(step) && !campaignPaused('t21'))) return;
    const group = /^(ohopt|ohtext|t21|holiday|memo|free|bday)-/.test(step);  // Nov 20: group texts go 4 per 15-min run, spaced out
    if (group && !groupTextsLeft()) return;  // shared 3-per-5-minutes budget
    if (early && !/^call-(recap|thanks|followup)/.test(step)) return;
    if (macDown && !/^autoemail-/.test(step)) return;
    const cell = (col, v) => sheet.getRange(i + 2, col).setValue(v);
    // Later steps are skipped once they've texted back: Julián is in the conversation now.
    if (!/^(oh-2h|ohopt-|ohtext-|pc-|call-recap|call-followup|call-thanks|scheduled|holiday|t21-|free-|bday-|auto-|autoemail-|memo-|opp-)/.test(step) && props.getProperty('BB_TASK_' + id)) return cell(5, 'skipped: they replied');
    try {
      let res;
      if (/^autoemail-/.test(step)) {  // automatic deal-flow email (from julianc@bcolv.com): "Subject: …" then the body
        const pe = fubFetch('people/' + id + '?fields=id,emails,tags', null, 'get'), to = (pe.emails || []).map(e => e.value).filter(validEmail)[0];
        if (!to || (pe.tags || []).some(t => /^(do not email|unsubscribed)$/i.test(t))) res = 'skipped: no email';
        else { const sub = (String(text).match(/^Subject: (.*)/) || [, 'Update from Julián'])[1], body = String(text).replace(/^Subject: .*\n+/, '');
          const r = sendFromBcolv(to, sub, body); if (!r.ok) throw new Error(r.error || 'email failed');
          fubFetch('notes', {personId: id, subject: 'Email sent', body: 'To ' + to + ' (automatic): "' + sub + '"\n\n' + body}); res = 'sent'; }
      } else if (/^ohopt-/.test(step) && ((fubFetch('people/' + id + '?fields=id,tags', null, 'get').tags || []).indexOf('Text OK') >= 0)) res = 'skipped: already on the texting list';
      // Dec 12 (Derek Zambon: the Rustic Ridge text reached him, the send still reported an error, the row stayed "pending"):
      // a retry first looks for that text on their FUB timeline (the Mac's echo, "Text from Julián"/"Text sent"); found = sent.
      else if (Number(tries) > 0 && alreadyOnTimeline(id, text, due)) res = 'sent';
      else if (/^(t21|opp)-/.test(step) && !/-first$|^opp-search/.test(step) && nurtureOn()) res = nurtureSend(id, text, step);
      else res = step === 'scheduled' || step === 'call-thanks' || /^(auto|memo|ohopt|ohtext|opp)-/.test(step) || /-first$/.test(step) ? sendApprovedText(id, text) : bbTextPerson(id, text);
      if (res === 'sent' && (/^ohopt-/.test(step) || /-first$/.test(step))) { try {  // open-house first text went (with the opt-out line): they're textable now
        fubFetch('people/' + id + '?mergeTags=true', {tags: ['Text OK']}, 'put');
        fubFetch('notes', {personId: id, subject: 'Text consent', body: (/^opp-/.test(step) ? 'Top 200 / Hot lead. First text sent ' + new Date().toISOString().slice(0, 10) + ' with "reply STOP" opt-out (Shawna\'s automatic follow-up, Julián\'s Dec 9 rule).' :
          'Open house visitor. First text sent ' + new Date().toISOString().slice(0, 10) + ' with "reply STOP" opt-out (Julián\'s open-house texting rule, Nov 20).') + ' STOP → Text Opt-Out.'}); } catch (e) {} }
      cell(5, res); if (res === 'sent') { cell(7, new Date()); sentNow++; if (group) { groupNow++; groupTextSent(); } Utilities.sleep(group ? textGap() : 3000); }
    } catch (err) {
      const n = (Number(tries) || 0) + 1;
      cell(6, n);
      // Dec 12: client texts get 2 tries at most (a "failed" send can still have reached them); emails keep ~6 hours of retries.
      if (n >= (/^autoemail-/.test(step) ? 24 : 2)) cell(5, 'failed: ' + String(err.message).slice(0, 150));
    }
  });
}

// OPEN HOUSE TEXTS (Nov 20, Julián: "anyone I upload to Follow Up Boss that comes from an open house can now receive text
// messages; send an opt in or out for the first message"). Daily, his open-house contacts (tag "open house") who aren't
// Text OK yet get ONE first text that says how to opt out; once it's sent they're tagged Text OK (STOP → Text Opt-Out, as
// always). Only visitors who signed in within the last OH_OPTIN.windowDays (90) days: the federal Do Not Call rules allow a
// business to text someone who made an inquiry in the last 3 months even if their number is on the DNC list. Older sign-ins
// wait until a DNC check (Julián says "they're DNC checked" → OH_OPTIN_ALL=on). Batch of 10, heads-up the day before
// (his rule), sent next day 11am. Skips mobile-less/landline, Has Agent, agents/partners, opted out, unsubscribed,
// not interested, trash/closed, test. OH_OPTIN=off stops it.
const OH_OPTIN = {perDay: 10, windowDays: 90,
  text: 'Hey {first}, it\'s Julián Crider, the Realtor from the open house 👋🏾 Every so often I\'ll text you a quick note on homes and the Vegas market. If you\'d rather I didn\'t, just reply STOP and you won\'t hear from me here again. Is a move still on your radar, or has that changed? || [contact card]',
  general: 'Hey {first}, it\'s Julián Crider 👋🏾 Every so often I\'ll text you a quick note on homes and the Vegas market. If you\'d rather I didn\'t, just reply STOP and you won\'t hear from me here again. Is a move still on your radar, or has that changed? || [contact card]',
  deal: 'Hey {first}, it\'s Julián 👋🏾 Quick heads up: I\'ll send your updates here by text too, so nothing gets missed. If you\'d rather keep it to email, just reply STOP. || [contact card]'};
function runOpenHouseOptIn() {
  if (campaignPaused('ohopt')) return;  // Dec 4: Apple blocked the business number for iMessage
  const props = PropertiesService.getScriptProperties(), tz = 'America/Los_Angeles';
  if (props.getProperty('OH_OPTIN') === 'off') return;
  const today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd'), hour = Number(Utilities.formatDate(new Date(), tz, 'H'));
  if (hour < 9 || hour >= 18 || props.getProperty('OHO_RUN') === today) return;
  props.setProperty('OHO_RUN', today);
  // Nov 20 (later): Hot / Warm / deal-stage contacts too (textable()), not just open-house visitors.
  const pool = blastPeople(['open house', 'Open House', 'Tier A', 'Tier B', 'Hot', 'Warm'], ['Active Client', 'Pending', 'Under Contract'])
    .filter(p => (p.tags || []).indexOf('Text OK') < 0 && !/^(trash|closed|past client)$/i.test(String(p.stage || '')) && !props.getProperty('OHO_' + p.id));
  const picked = [], older = [];
  for (let i = 0; i < pool.length && picked.length < OH_OPTIN.perDay; i++) {
    const p = pool[i], can = textable(p);
    if (can === 'first') picked.push(p);
    else if (!(p.tags || []).some(t => NO_TEXT_TAGS.test(t))) older.push(p);
  }
  if (older.length && !props.getProperty('OHO_OLDER_TOLD')) {
    props.setProperty('OHO_OLDER_TOLD', today);
    try { bossTextSafe('📵 Some of your open-house, Hot and Warm contacts first reached out more than 3 months ago, so I\'m NOT texting them yet: after 3 months, the Do Not Call rules need their numbers checked first. Once they\'re checked, tell me "they\'re DNC checked" and I\'ll include them. Clients in a deal always get texts.'); } catch (e) {}
  }
  if (!picked.length) return;
  const at = Utilities.parseDate(Utilities.formatDate(new Date(Date.now() + 864e5), tz, 'yyyy-MM-dd') + ' 11:00', tz, 'yyyy-MM-dd HH:mm');
  const q = ensureTab(getSS(), TEXT_QUEUE_TAB), names = [];
  picked.forEach(p => {
    let first = realFirst(p) || 'there'; if (/^(caller|unknown|no name)\b/i.test(first)) first = 'there';
    const tpl = DEAL_STAGES_TEXT.test(String(p.stage || '')) ? OH_OPTIN.deal : (p.tags || []).some(t => /^open house$/i.test(t)) ? OH_OPTIN.text : OH_OPTIN.general;
    q.appendRow([at, p.id, cell(p.name || first), 'ohopt-' + today.replace(/-/g, ''), 'pending', 0, '', cell(tpl.replace(/\{first\}/g, first))]);
    props.setProperty('OHO_' + p.id, today); names.push(p.name || first);
    try { autoNote('ohopt-' + today.replace(/-/g, ''), 'open-house first text', p.id, p.name || first); } catch (e) {}
  });
  ensureTextQueueTrigger();
  try { bossTextSafe('🏠 Heads up: tomorrow (' + Utilities.formatDate(at, tz, 'EEE, MMM d') + ') at 11am, ' + names.length + (names.length === 1 ? ' person gets' : ' people get') + ' their first text from you (open house, Hot/Warm or in a deal):\n\n' +
    names.join('\n') + '\n\nLike: "' + OH_OPTIN.text.replace(/\{first\}/g, '<name>').replace(' || [contact card]', '') + '" (plus your contact card)\n\nIf they don\'t reply STOP, they\'re on your texting list. Say "hold" to stop them.'); } catch (e) {}
  // (Hot/Warm/deal people get the same first text; the wording fits them too.)
}

/** What the records say about texts (Nov 20): the Text Queue (sent in the last 3 days, waiting in the next 7) and, for a named
 *  person, their FUB "Text sent"/"Text NOT sent" notes from 14 days. Names match whole first names only (Lily ≠ Lilian); a near
 *  miss is offered, never assumed. Nothing here is written by AI, so it can't invent a text. */
/** Dec 12: who came to an open house. Matches the place he names against the Sign-Ins "Open House Address" column and against
 *  "Open House" events on his calendars (sign-ins on those days count too: the old sign-in link only wrote "Open House"). */
function openHouseVisitors(place) {
  const words = String(place || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !/^(open|house|the|at|for|from|on|in|ave|st|dr|ln|ct|way|rd)$/.test(w));
  if (!words.length) return {rows: [], days: [], words: words};
  const hit = t => { t = String(t || '').toLowerCase(); return words.every(w => t.indexOf(w) >= 0); };
  const days = {}, day = d => Utilities.formatDate(new Date(d), 'America/Los_Angeles', 'yyyy-MM-dd');
  const from = new Date(Date.now() - 180 * 864e5), to = new Date();
  try { CalendarApp.getDefaultCalendar().getEvents(from, to).forEach(e => { if (/open ?house/i.test(e.getTitle()) && hit(e.getTitle() + ' ' + (e.getLocation() || ''))) days[day(e.getStartTime())] = 1; }); } catch (e) {}
  try { ((bcolvCall({action: 'events', from: from.toISOString(), to: to.toISOString()}) || {}).events || []).forEach(e => { if (/open ?house/i.test(e.title) && hit(e.title + ' ' + (e.location || ''))) days[day(e.start)] = 1; }); } catch (e) {}
  const sh = getSS().getSheetByName('Sign-Ins'), rows = [];
  if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 10).getValues().forEach(r => {
    if (!(r[0] instanceof Date) || !r[1]) return;
    const addr = String(r[4] || '');
    if (hit(addr)) { rows.push(r); if (!/^\s*open house\s*$/i.test(addr)) days[day(r[0])] = 1; }
  });
  sh && sh.getLastRow() > 1 && sh.getRange(2, 1, sh.getLastRow() - 1, 10).getValues().forEach(r => {
    if (r[0] instanceof Date && r[1] && days[day(r[0])] && /^\s*(open house)?\s*$/i.test(String(r[4] || '')) && rows.indexOf(r) < 0) rows.push(r); });
  return {rows: rows, days: Object.keys(days).sort(), words: words};
}
/** Boss: "text everyone from the Rustic Ridge open house[: message]". Lists who came, drafts one text (or uses his), and waits
 *  for his YES (pending kind 'holiday' flips the Text Queue rows from review to pending). Sends 3 per 5 minutes, 9am-9pm.
 *  Text OK people get it as is; visitors without Text OK get it once with the STOP line + his card (open-house rule, Nov 20). */
function openHouseTextCommand(text) {
  const props = PropertiesService.getScriptProperties(), now = Date.now();
  const msgM = String(text).match(/[:\-–]\s*["“]?([^]{12,})$/);
  let given = msgM && !/open ?house/i.test(msgM[1].slice(0, 30)) ? msgM[1].replace(/["”]\s*$/, '').trim() : '';
  const head = given ? text.slice(0, text.length - msgM[0].length) : text;
  const pm = head.match(/(?:from|at|for|of|on)\s+(?:the\s+|my\s+)?(.{3,60}?)\s+open ?house/i) || head.match(/open ?house\s+(?:at|on|for|in)\s+(?:the\s+)?([^,.?!:]{3,60})/i);
  const place = pm ? pm[1].split(/\s+(?:can|could|would|and|please|so|that|who|people|everyone|everybody|send|text|pull)\b/i)[0].replace(/^(an?|the|my)\s+/i, '').trim() : '';
  if (!place) return 'Which open house? Tell me the street or community, like "text everyone from the Rustic Ridge open house".';
  const v = openHouseVisitors(place);
  if (!v.rows.length) return 'I didn\'t find anyone who signed in at a "' + place + '" open house in the last 6 months (Sign-Ins tab and your calendar). Is it saved under another name?';
  const people = [], skipped = [], seen = {};
  v.rows.forEach(r => {
    const ph = bbE164(String(r[2] || '').replace(/\.0$/, '')), em = String(r[3] || '').trim();
    let p = null;
    try { p = (ph && (fubFetch('people?limit=1&phone=' + ph.replace(/^\+1/, '') + '&fields=id,name,firstName,lastName,tags,stage,phones', null, 'get').people || [])[0]) ||
      (em && (fubFetch('people?limit=1&email=' + encodeURIComponent(em) + '&fields=id,name,firstName,lastName,tags,stage,phones', null, 'get').people || [])[0]) || null; } catch (e) {}
    if (!p) { skipped.push(r[1] + ' (not in Follow Up Boss)'); return; }
    if (seen[p.id]) return; seen[p.id] = 1;
    const tags = p.tags || [], bad = tags.filter(t => NO_TEXT_TAGS.test(t));
    if (bad.length || /trash/i.test(p.stage || '')) { skipped.push(p.name + ' (' + (bad[0] || p.stage) + ')'); return; }
    if (!goodPhones(p).length) { skipped.push(p.name + ' (no mobile number)'); return; }
    const ok = tags.indexOf('Text OK') >= 0, fresh = now - r[0].getTime() < 90 * 864e5;
    if (!ok && !fresh) { skipped.push(p.name + ' (no text consent and visited 90+ days ago)'); return; }
    people.push({id: p.id, name: [realFirst(p), p.lastName].join(' ').trim() || p.name, first: realFirst(p), first2: !ok, when: r[0]});
  });
  if (!people.length) return 'Everyone from the ' + place + ' open house is off limits for a text right now:\n\n' + skipped.join('\n');
  if (!given) {
    try {
      given = JSON.parse(groqChat(props.getProperty('GROQ_API_KEY'), props.getProperty('BOSS_MODEL') || props.getProperty('GROQ_MODEL') || ASSISTANT.model, [
        {role: 'system', content: 'Write ONE short text from Julián, a Las Vegas real estate agent, to people who came to his open house at ' + place + '. First person, warm, 1 or 2 sentences, starts "Hey {first}," then one easy no-oriented or what/how question (Chris Voss style) about what they thought or what they\'re looking for. No prices, no claims about the home\'s status, no emoji except one at most, no dashes. Return JSON {"text":"..."}'},
        {role: 'user', content: 'Open house: ' + place}], {maxTokens: 300})).text || '';
    } catch (e) {}
    if (!given) given = 'Hey {first}, it\'s Julián from the ' + place + ' open house. Still thinking about it, or was it not quite the one?';
  }
  given = humanize(given);
  if (!/\{first\}/.test(given)) given = given.replace(/^(hey|hi|hello)\b[^,]*,?\s*/i, '');
  const body = /\{first\}/.test(given) ? given : 'Hey {first}, ' + given.replace(/^./, c => c.toLowerCase());
  const step = 'ohtext-' + Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyyMMdd-HHmm');
  const q = ensureTab(getSS(), TEXT_QUEUE_TAB);
  people.forEach(x => q.appendRow([new Date(now), x.id, cell(x.name), x.first2 ? step + '-first' : step, 'review', 0, '',
    cell(body.replace(/\{first\}/g, x.first || 'there') + (x.first2 ? FIRST_TEXT_OPTOUT + ' || [contact card]' : ''))]));
  ensureTextQueueTrigger();
  const n = addPending({kind: 'holiday', step: step, step2: step + '-first', label: place + ' open house', count: people.length, when: 'a few at a time over the next few minutes (9am to 9pm)', at: now, long: true});
  return '🏡 ' + place + ' open house: ' + people.length + ' to text' + (v.days.length ? ' (' + v.days.map(d => Utilities.formatDate(new Date(d + 'T12:00:00'), 'America/Los_Angeles', 'MMM d')).join(', ') + ')' : '') + '\n\n' +
    people.map(x => '• ' + x.name + (x.first2 ? ' (first text: adds "reply STOP" + your card)' : '')).join('\n') +
    (skipped.length ? '\n\nSkipping:\n' + skipped.map(x => '• ' + x).join('\n') : '') +
    '\n\nThe text:\n"' + body.replace(/\{first\}/g, people[0].first || 'there') + '"\n\n📱 TEXT from your business line 702-498-2571, 3 every 5 minutes. To change the words, say "text everyone from the ' + place + ' open house: <your words>". Want me to send it? ' + yesHint(n);
}
function textStatusText(who) {
  const tz = 'America/Los_Angeles', now = Date.now(), fmt = d => Utilities.formatDate(new Date(d), tz, 'EEE MMM d, h:mm a');
  const stepName = st => /^t21-/.test(st) ? '21-day check-in' : /^holiday-/.test(st) ? 'holiday text' : /^auto-/.test(st) ? 'deal update' : /^autoemail-/.test(st) ? 'deal update (email)'
    : /^oh-/.test(st) ? 'open house follow-up' : /^call-/.test(st) ? 'after their call' : st === 'scheduled' ? 'scheduled by you' : /^memo-/.test(st) ? 'market memo' : /^pc-/.test(st) ? 'past client' : st;
  const sh = getSS().getSheetByName(TEXT_QUEUE_TAB.name);
  const rows = sh && sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, TEXT_QUEUE_TAB.headers.length).getValues()
    .map(r => ({due: r[0], id: r[1], name: String(r[2] || ''), step: String(r[3] || ''), status: String(r[4] || ''), sent: r[6], text: String(r[7] || '')})) : [];
  const first = String(who || '').trim().split(/\s+/)[0].toLowerCase();
  const nameHit = n => first && String(n).toLowerCase().split(/\s+/).indexOf(first) >= 0;
  const recent = rows.filter(r => r.due instanceof Date && r.due.getTime() > now - 3 * 864e5 && r.due.getTime() < now + 7 * 864e5 && (!first || nameHit(r.name)))
    .sort((x, y) => x.due - y.due);
  const line = r => (r.status === 'sent' ? '✅ Sent ' + fmt(r.sent instanceof Date ? r.sent : r.due) : /^pending/.test(r.status) ? '⏳ Waiting, goes ' + fmt(r.due) : /^review/.test(r.status) ? '📝 Waiting for your OK' : '⚠️ ' + r.status) +
    '\n' + r.name + ' · ' + stepName(r.step) + '\n"' + r.text.replace(/\s*\|\|\s*/g, ' ').slice(0, 140) + (r.text.length > 140 ? '…' : '') + '"';
  if (!first) {
    if (!recent.length) return 'Nothing in the text queue for the last 3 days or the next week.';
    return '📱 Texts from the queue (last 3 days and next week):\n\n' + recent.map(line).join('\n\n');
  }
  let out = '', notes = [];
  let fp = null;
  try { const ppl = (fubFetch('people?limit=8&fields=id,name,firstName&q=' + encodeURIComponent(String(who).trim()), null, 'get').people || [])
      .filter(x => String(x.name || '').toLowerCase().split(/\s+/).indexOf(first) >= 0);
    fp = ppl.length === 1 ? ppl[0] : ppl.length > 1 ? {many: ppl} : null; } catch (e) {}
  if (fp && !fp.many && fp.id) {
    try { notes = (fubFetch('notes?personId=' + fp.id + '&limit=30&fields=id,created,subject,body', null, 'get').notes || [])
      .filter(n => /^text (sent|not sent)/i.test(n.subject || '') && now - new Date(n.created) < 14 * 864e5); } catch (e) {}
  }
  if (recent.length) out += recent.map(line).join('\n\n');
  if (notes.length) out += (out ? '\n\n' : '') + 'Logged in Follow Up Boss:\n\n' + notes.slice(0, 5).map(n => (/not sent/i.test(n.subject) ? '⚠️ NOT sent ' : '✅ Sent ') + fmt(n.created) + (/green/.test(n.subject) ? ' 🟢 green' : /blue/.test(n.subject) ? ' 🔵 blue' : '') + '\n"' + String(n.body || '').split('\n\n(')[0].slice(0, 140) + '"').join('\n\n');
  if (out) return out;
  const near = rows.filter(r => r.due instanceof Date && r.due.getTime() > now - 3 * 864e5 && r.name.toLowerCase().indexOf(first) === 0).map(r => r.name)
    .filter((n, i, a) => a.indexOf(n) === i);
  return 'I don\'t see any text to ' + who + ' in my records (the text queue or Follow Up Boss, last 2 weeks).' +
    (!fp ? ' ' + who + ' isn\'t in Follow Up Boss under that name, so a text to them wouldn\'t be logged there; the business iPhone\'s Messages shows it.' : fp.many ? ' More than one ' + who + ' in Follow Up Boss: ' + fp.many.slice(0, 4).map(x => x.name).join(', ') + '.' : '') +
    (near.length ? '\n\nDid you mean ' + near.join(' or ') + '? Ask me "did ' + near[0].split(' ')[0] + '\'s text go out".' : '');
}

/** Texts that failed while the texting Mac was down go back in line: rows with status "failed: …", never sent, due in the
 *  last `hours` → pending with 0 tries. Later steps still skip people who've replied. Returns how many. */
function requeueTextQueue(hours) {
  const sheet = getSS().getSheetByName(TEXT_QUEUE_TAB.name);
  if (!sheet || sheet.getLastRow() < 2) return 0;
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, TEXT_QUEUE_TAB.headers.length).getValues(), since = Date.now() - hours * 3600e3;
  let n = 0;
  rows.forEach((r, i) => {
    if (/^failed:/.test(String(r[4])) && !r[6] && r[0] instanceof Date && r[0].getTime() >= since) {
      sheet.getRange(i + 2, 5, 1, 2).setValues([['pending', 0]]); n++;
    }
  });
  if (n) console.log('Requeued ' + n + ' texts after the outage');
  return n;
}

/** Test: sends the first open-house message (greeting, voice note, question, contact card) now to TEST_TEXT_TO. */
function testOpenHouseText() {
  const to = PropertiesService.getScriptProperties().getProperty('TEST_TEXT_TO') || TEXTING.myNumber;
  bbSendParts(to, OPEN_HOUSE_TEXTS.guest[0].text.replace(/\{first\}/g, 'there'));
  console.log('Sent to ' + to + '. Lines above say if the voice note or contact card failed, and why.');
}


// ============================================================
// OUTBOX: a Follow Up Boss note with the subject "Send text", written by Julián's account (user 2, e.g. Claude on his
// behalf), is texted to that contact through BlueBubbles within ~5 minutes, then logged as "Text sent".
// Bubbles can be split with " || ". Skips Text Opt-Out and notes older than 24 hours. Each note is sent once.
// ============================================================
// EMAIL OUTBOX: a note with the subject "Send email" by user 2 emails a FUB template to that contact from Julián's
// Gmail (with the signature footer), because FUB's API can't send email and action plans skip people who replied.
// Note body lines:  template: 187   (required)   ·   text: <a text to send right after, through the text outbox>
function processEmailOutbox() {
  const props = PropertiesService.getScriptProperties();
  const done = JSON.parse(props.getProperty('EMAIL_OUTBOX_DONE') || '[]');
  const notes = (fubFetch('notes?limit=100&sort=-created', null, 'get').notes || [])
    .filter(n => /^send email$/i.test(String(n.subject || '').trim()) && n.createdById === 2 && done.indexOf(n.id) < 0 &&
      Date.now() - new Date(n.created) < 36 * 36e5);
  notes.reverse().forEach(n => {
    done.push(n.id); props.setProperty('EMAIL_OUTBOX_DONE', JSON.stringify(done.slice(-200)));
    const body = String(n.body || ''), field = k => ((body.match(new RegExp('^\\s*' + k + '\\s*:\\s*(.+)$', 'im')) || [])[1] || '').trim();
    try {
      const t = fubFetch('templates/' + Number(field('template')), null, 'get');
      if (!t.body) throw new Error('template not found');
      const p = fubFetch('people/' + n.personId + '?fields=id,firstName,lastName,emails,tags', null, 'get');
      const to = (p.emails || []).filter(e => !/invalid|bounced/i.test(e.status || ''))[0];
      if (!to) throw new Error('no good email address');
      const fill = x => String(x).replace(/%contact_first_name%/g, p.firstName || '').replace(/%contact_name%/g, [p.firstName, p.lastName].join(' ').trim());
      const html = fill(t.body) + (t.body.indexOf('jc-footer') < 0 ? EMAIL_FOOTER : '');
      MailApp.sendEmail({to: to.value, subject: fill(t.subject), htmlBody: html, name: 'Julián Crider'});
      fubFetch('notes', {personId: p.id, subject: 'Email sent', body: 'To ' + to.value + ': "' + fill(t.subject) + '" (template ' + t.id + ', from Gmail)'});
      if (field('text')) fubFetch('notes', {personId: p.id, subject: 'Send text', body: field('text')});
    } catch (err) {
      fubFetch('notes', {personId: n.personId, subject: 'Email NOT sent', body: err.message + '\n\n' + body});
    }
  });
}

// ============================================================
// EMAIL ASSISTANT (Nov 11). Every 5 minutes, 7am-10pm, Shawna reads new unread emails in julianc@bcolv.com (through the
// Shawna Mailer v3) from people who are in Follow Up Boss and assigned to Julián, and writes a reply as Julián, using
// their texts, notes and past emails. EMAIL_ASSISTANT = draft (default): the reply is saved as a Gmail draft in that
// thread and Julián gets a text to review and send it. auto: she sends it herself (but anything that needs him, like
// offers, contracts, complaints or Has Agent, is still only drafted). off: nothing. Emails from people who aren't in
// Follow Up Boss (vendors, newsletters, other agents) are left alone. "Not right now" / "not interested" emails change
// their campaign (applyIntent). Emails stay unread in his inbox.
// ============================================================
function processEmailAssistant(list) {
  const props = PropertiesService.getScriptProperties(), mode = (props.getProperty('EMAIL_ASSISTANT') || 'draft').toLowerCase();
  const key = props.getProperty('GROQ_API_KEY');
  if (mode === 'off' || !key || !props.getProperty('BCOLV_MAILER_URL')) return;
  const hour = Number(Utilities.formatDate(new Date(), 'America/Los_Angeles', 'H'));
  if (hour < 7 || hour >= 22) return;
  const v = bcolvCall({action: 'version'});
  if (!v || !(v.version >= 3)) return;  // the Shawna Mailer needs the v3 update to read email
  let emails = Array.isArray(list) ? list : null;
  if (!emails) { const res = bcolvCall({action: 'inbox', days: 2, max: 20}); if (!res || !res.ok) return 0; emails = res.emails || []; }
  let handled = 0;
  const me = Number(props.getProperty('FUB_ME') || 0) || (() => { const id = fubFetch('me', null, 'get').id; props.setProperty('FUB_ME', id); return id; })();
  const done = JSON.parse(props.getProperty('EMAIL_AI_DONE') || '[]'), name = assistantName();
  emails.filter(m => done.indexOf(m.id) < 0 && !m.fromMe).slice(0, 5).forEach(m => {
    done.push(m.id); props.setProperty('EMAIL_AI_DONE', JSON.stringify(done.slice(-400)));  // mark first: never answer twice
    const addr = String((String(m.from).match(/<([^>]+)>/) || [null, m.from])[1] || '').trim().toLowerCase();
    // Nothing new from them (a copy of Julián's own email, or just a signature): skip it.
    const newWords = String(m.body || '').replace(/juli[aá]n\s*crider|\(?702\)?[\s.-]*498[\s.-]*2571|sent from my \w+/gi, '').replace(/\s+/g, ' ').trim();
    if (newWords.length < 3) return;
    if (!validEmail(addr) || /no-?reply|notification|mailer-daemon|postmaster|bcolv\.com|followupboss|zillow|realscout|^info@|^support@|^hello@/i.test(addr)) return;
    // Automatic replies are not people writing back (Nov 12: a cigar shop's "we will contact you in the order received").
    if (/auto.?reply|automatic reply|out of (the )?office|thank you for (contacting|your (email|message|inquiry))|we (will|'ll) (contact|get back to) you|in the order (it|your email) was received|do not reply|this mailbox is not monitored/i.test(m.subject + ' ' + m.body)) return;
    const p = (fubFetch('people?limit=1&fields=id,firstName,lastName,tags,stage,assignedUserId,phones&email=' + encodeURIComponent(addr), null, 'get').people || [])[0];
    if (!p || (p.assignedUserId && p.assignedUserId !== me)) return;
    // "Unsubscribe" in the subject or in their own words (not the quoted email below): take them off everything (Nov 12).
    const ownWords = String(m.body || '').split(/\n\s*On .{5,200}wrote:|\n-{2,}\s*Original Message|\n\s*>|\nFrom: /i)[0].slice(0, 600);
    if (UNSUB_RE.test(m.subject + ' ' + ownWords)) { unsubscribeContact(p, 'email', ownWords || m.subject); return; }
    const tags = p.tags || [];
    if (tags.indexOf('No Shawna') >= 0 || tags.indexOf('Partner') >= 0 || isTestPerson(p)) return;
    const phone = bbE164(((p.phones || [])[0] || {}).value || ''), first = realFirst(p);
    let out;
    try {
      out = JSON.parse(groqChat(key, props.getProperty('GROQ_MODEL') || ASSISTANT.model, [
        {role: 'system', content: assistantPrompt(name, assistantPersona(phone || '')) + '\nTHIS IS AN EMAIL REPLY, not a text: 2 to 5 short sentences, warm and plain. Start with "Hi ' + (first || 'there') + '," on its own line. No subject line and no sign-off or signature (they are added automatically). Fewer emojis than in texts (0 or 1). Also add "summary": what they wrote, in 1 or 2 plain sentences for Julián (keep their key words, numbers, dates, addresses).'},
        {role: 'user', content: 'Contact: ' + (first ? [first, p.lastName].join(' ') : '(name unknown)') + '\nStage: ' + (p.stage || '') + '\nTags: ' + tags.join(', ') +
          (phone ? '\nTheir text conversation (oldest first):\n' + bbThread(phone) : '') + '\nFollow Up Boss history (oldest first):\n' + personHistory(p.id) +
          '\n\nThey just emailed. Subject: "' + m.subject + '"\n"' + String(m.body || '').slice(0, 2500) + '"\n\nReply as JSON only.'}]));
    } catch (e) { console.log('Email assistant (' + addr + '): ' + e.message); return; }
    learnFromReply(p, out, 'an email');
    const reply = humanize(out.reply || '');
    if (!reply) return;
    const sensitive = !!out.escalate || ASSISTANT.escalate.test(m.body + ' ' + m.subject) || tags.indexOf('Has Agent') >= 0;
    const who = [first, p.lastName].join(' ').trim() || addr, said = humanize(out.summary || String(m.body || '').replace(/\s+/g, ' ').slice(0, 300));
    const subject = /^re:/i.test(m.subject) ? m.subject : 'Re: ' + m.subject;
    const boss = bbE164(props.getProperty('ALERT_TEXT_TO') || props.getProperty('TEST_TEXT_TO') || '');
    if (mode === 'auto' && !sensitive) {  // EMAIL_ASSISTANT = auto: she answers, then tells him what she said
      const html = '<div style="font:15px/1.6 Helvetica,Arial,sans-serif;color:#111">' + reply.split(/\n{2,}|\n/).map(par => '<p style="margin:0 0 12px">' +
        par.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</p>').join('') + '<p style="margin:0">Julián</p>' + EMAIL_FOOTER + '</div>';
      const r = bcolvCall({action: 'reply', threadId: m.threadId, text: reply + '\n\nJulián', html: html, draft: false});
      if (!r || !r.ok) { console.log('Email assistant: reply not sent for ' + addr + ': ' + ((r && r.error) || 'no answer')); return; }
      fubFetch('notes', {personId: p.id, subject: 'Email sent: ' + subject, body: 'They emailed: "' + String(m.body || '').slice(0, 600) + '"\n\nReplied from julianc@bcolv.com:\n' + reply});
      const msg = '📧 ' + who + ' emailed you: ' + said + '\n\nI answered for you by email (julianc@bcolv.com to ' + addr + ', same thread):\n"' + reply + '"';
      if (boss) { bossTextSafe(msg); bossMemory('assistant', msg); }
    } else {  // default: tell him what it says and what she'd send; YES sends it in the same thread, or he says what to change
      const pn = addPending({kind: 'email', personId: p.id, who: who, email: addr, subject: subject, message: reply, threadId: m.threadId, at: Date.now()});
      stat('emailsIn');
      fubFetch('notes', {personId: p.id, subject: name + ' suggested reply', body: 'They emailed: "' + String(m.body || '').slice(0, 600) + '"\n\nSuggested reply (waiting for Julián):\n' + reply +
        (sensitive ? '\n\nNeeds you: ' + (out.reason || 'sensitive topic') : '')});
      const msg = '📧 ' + who + ' emailed you: ' + said + (sensitive ? '\n\n(Heads up: ' + (out.reason || 'this one needs you') + '.)' : '') +
        '\n\nHere\'s what I\'d send back:\n' + viaEmail(addr, m.threadId) + '\n"' + reply + '"\n\nWant me to send it? ' + yesHint(pn);
      if (boss) { bossTextSafe(msg); bossMemory('assistant', msg); }
    }
    handled++;
  });
  return handled;
}

/** EMAIL OUTBOX (bcolv): a FUB note with subject "Send bcolv email" by Julián's account (user 2, e.g. Claude) is
 *  emailed to that contact FROM julianc@bcolv.com through the Shawna Mailer. Body: first line "Subject: …", optional
 *  line "File: <Google Drive file id>" (attached, e.g. a CMA PDF), then the email text. Attachments need Shawna Mailer
 *  v2; until Julián re-pastes it, the note waits (up to 36h) instead of sending without the file. */
function processBcolvEmailOutbox() {
  const props = PropertiesService.getScriptProperties();
  const done = JSON.parse(props.getProperty('BCOLV_OUTBOX_DONE') || '[]');
  const notes = (fubFetch('notes?limit=100&sort=-created', null, 'get').notes || [])
    .filter(n => /^send bcolv email$/i.test(String(n.subject || '').trim()) && n.createdById === 2 && done.indexOf(n.id) < 0 &&
      Date.now() - new Date(n.created) < 36 * 36e5);
  notes.reverse().forEach(n => {
    const fresh = fubFetch('notes/' + n.id, null, 'get');
    if (!/^send bcolv email$/i.test(String(fresh.subject || '').trim())) return;
    const lines = String(fresh.body || '').replace(/\r/g, '').split('\n');
    let subject = 'Following up', fileId = '', plain = false, toList = [], invite = '';
    // Dec 9 (Julián: invite Kyle Henry + Alan Amici): "To: a@x.com, b@y.com" sends to each address (people not in FUB too);
    // "Invite: 2026-12-15 17:30 | 30 | Title | Location" attaches a calendar invite (.ics) and puts it on the bcolv calendar.
    while (lines.length && /^(subject|file|signature|to|invite):/i.test(lines[0])) {
      const l = lines.shift();
      if (/^to:/i.test(l)) toList = l.replace(/^to:\s*/i, '').split(/[,;\s]+/).filter(validEmail);
      else if (/^invite:/i.test(l)) invite = l.replace(/^invite:\s*/i, '');
      else if (/^subject:/i.test(l)) subject = l.replace(/^subject:\s*/i, '');
      else if (/^signature:/i.test(l)) plain = /none|no|off|plain/i.test(l.replace(/^signature:\s*/i, ''));  // personal letters: no "Julián" + Realtor footer
      else fileId = (fileId ? fileId + ',' : '') + l.replace(/^file:\s*/i, '').trim();  // several "File:" lines (or commas) = several attachments (Dec 14)
    }
    const text = lines.join('\n').trim();
    let attachments;
    if (fileId) {
      const v = bcolvCall({action: 'version'});
      if (!v || !(v.version >= 2)) { console.log('bcolv email waiting: Shawna Mailer needs the v2 update for attachments'); return; }
      attachments = fileId.split(/[,\s]+/).filter(Boolean).map(id => {
        const f = DriveApp.getFileById(id), b = f.getBlob();
        return {name: f.getName(), mimeType: b.getContentType(), base64: Utilities.base64Encode(b.getBytes())};
      });
    }
    let inv = null;
    if (invite) {
      const v = bcolvCall({action: 'version'});
      if (!v || !(v.version >= 2)) { console.log('bcolv invite waiting: Shawna Mailer needs the v2 update for attachments'); return; }
      const parts = invite.split('|').map(x => x.trim()), start = Utilities.parseDate(parts[0], 'America/Los_Angeles', 'yyyy-MM-dd HH:mm');
      const end = new Date(start.getTime() + (Number(parts[1]) || 30) * 6e4), title = parts[2] || subject;
      const ics = icsInvite(title, start, end, parts[3] || '', text);
      inv = {start: start, end: end, title: title, location: parts[3] || ''};
      attachments = (attachments || []).concat([{name: ics.getName(), mimeType: 'text/calendar', base64: Utilities.base64Encode(ics.getBytes())}]);
    }
    done.push(n.id); props.setProperty('BCOLV_OUTBOX_DONE', JSON.stringify(done.slice(-200)));  // mark first: never double-send
    try {
      const p = fubFetch('people/' + n.personId + '?fields=id,firstName,emails', null, 'get');
      const tos = toList.length ? toList : [(p.emails || []).map(e => e.value).filter(validEmail)[0]].filter(Boolean);
      if (!tos.length) throw new Error('no valid email');
      const sent = [], failed = [];
      tos.forEach(to => {
        TRACK_NOTIFY = true; const r = sendFromBcolv(to, subject, text, attachments, plain); TRACK_NOTIFY = false;
        if (!r || !r.ok) failed.push(to + ' (' + ((r && r.error) || 'mailer did not answer') + ')');
        else if (attachments && r.attachments !== attachments.length) failed.push(to + ' (sent, but the attachment did not go)');
        else sent.push(to);
      });
      if (!sent.length) throw new Error(failed.join('; '));
      if (inv) { try { bcolvCall({action: 'event', title: inv.title, start: inv.start.toISOString(), end: inv.end.toISOString(), description: inv.location + '\nInvite sent to ' + sent.join(', ')}); } catch (e) {} }
      fubFetch('notes/' + n.id, {subject: 'Send bcolv email - sent'}, 'put');
      fubFetch('notes', {personId: p.id, subject: 'Email sent: ' + subject, body: 'From julianc@bcolv.com to ' + sent.join(', ') + (attachments ? ' with ' + attachments.map(a => a.name).join(', ') : '') +
        (failed.length ? '\nNOT sent to: ' + failed.join('; ') : '') + ':\n\n' + text});
    } catch (err) {
      fubFetch('notes', {personId: n.personId, subject: 'Email NOT sent', body: err.message + '\n\n' + text});
    }
  });
}

/** Personal letters from Julián's own Gmail (Nov 12, his request for a family/HOA letter): a FUB note "Send personal
 *  email" by user 2, body "Subject: …" then the text. Sent as written (no sign-off, no Realtor footer), then the note is
 *  renamed "Send personal email - sent". Never for client business (those go from bcolv). */
function processPersonalEmailOutbox() {
  const props = PropertiesService.getScriptProperties(), done = JSON.parse(props.getProperty('PERSONAL_OUTBOX_DONE') || '[]');
  (fubFetch('notes?limit=100&sort=-created', null, 'get').notes || [])
    .filter(n => /^send personal email$/i.test(String(n.subject || '').trim()) && n.createdById === 2 && done.indexOf(n.id) < 0 && Date.now() - new Date(n.created) < 36 * 36e5)
    .forEach(n => {
      done.push(n.id); props.setProperty('PERSONAL_OUTBOX_DONE', JSON.stringify(done.slice(-100)));
      const lines = String(n.body || '').replace(/\r/g, '').split('\n');
      let subject = 'Hello';
      if (/^subject:/i.test(lines[0] || '')) subject = lines.shift().replace(/^subject:\s*/i, '');
      const text = lines.join('\n').trim();
      try {
        const p = fubFetch('people/' + n.personId + '?fields=id,emails', null, 'get');
        const to = (p.emails || []).map(e => e.value).filter(validEmail)[0];
        if (!to) throw new Error('no valid email');
        const html = '<div style="font:15px/1.6 Helvetica,Arial,sans-serif;color:#111">' + text.split(/\n{2,}/).map(par => '<p style="margin:0 0 12px">' +
          par.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>') + '</p>').join('') + '</div>';
        MailApp.sendEmail(to, subject, text, {htmlBody: html});
        fubFetch('notes/' + n.id, {subject: 'Send personal email - sent'}, 'put');
        fubFetch('notes', {personId: n.personId, subject: 'Email sent (personal Gmail): ' + subject, body: 'To ' + to + ' from Julián\'s personal Gmail.'});
      } catch (err) { fubFetch('notes', {personId: n.personId, subject: 'Email NOT sent', body: err.message}); }
    });
}

function processFubOutbox() {
  // Off unless Script Property EMAIL_OUTBOX = on: client emails must come from julianc@bcolv.com, not the script
  // owner's personal Gmail (Julián, Nov 8). Turn on only once it sends from bcolv.
  if (PropertiesService.getScriptProperties().getProperty('EMAIL_OUTBOX') === 'on') {
    try { processEmailOutbox(); } catch (e) { console.log('Email outbox: ' + e.message); }
  }
  const hour = Number(Utilities.formatDate(new Date(), 'America/Los_Angeles', 'H'));
  if (hour < 9 || hour >= 21) return;  // quiet hours: texts and emails wait until 9am
  try { processBcolvEmailOutbox(); } catch (e) { console.log('bcolv email outbox: ' + e.message); }
  const props = PropertiesService.getScriptProperties();
  const done = JSON.parse(props.getProperty('OUTBOX_DONE') || '[]');
  const notes = (fubFetch('notes?limit=100&sort=-created', null, 'get').notes || [])
    .filter(n => /^send text$/i.test(String(n.subject || '').trim()) && n.createdById === 2 && done.indexOf(n.id) < 0 &&
      Date.now() - new Date(n.created) < 36 * 36e5);
  notes.reverse().forEach(n => {
    done.push(n.id); props.setProperty('OUTBOX_DONE', JSON.stringify(done.slice(-200)));  // mark first: never double-send
    try {
      // Re-read the note right before sending: if it was canceled or edited a moment ago, respect that.
      const fresh = fubFetch('notes/' + n.id, null, 'get');
      if (!/^send text$/i.test(String(fresh.subject || '').trim())) return;
      n.body = fresh.body;
      const p = fubFetch('people/' + n.personId + '?fields=id,firstName,tags,phones', null, 'get');
      if ((p.tags || []).indexOf('Text Opt-Out') >= 0) throw new Error('they opted out of texts');
      const phone = goodPhones(p)[0];
      if (!phone) throw new Error('no mobile number');
      bbSendParts(phone, String(n.body || '').trim());
      fubFetch('notes', {personId: p.id, subject: textSentSubject(), body: n.body});
    } catch (err) {
      fubFetch('notes', {personId: n.personId, subject: 'Text NOT sent', body: err.message + '\n\n' + n.body});
    }
  });
}


// ============================================================
// OPEN HOUSE FUNNEL: answers given after the step-by-step sign-in (juliancrider.com/?openhouse) are added to the
// contact already created at step 1: FUB note + refreshed tier tags, the Sign-Ins sheet row, and if they turn out to
// have a signed agent, their scheduled texts are cancelled.
// ============================================================
function enrichSignIn(d) {
  const phone = String(d.phone || '').replace(/\D/g, ''), email = validEmail(d.email) ? String(d.email).trim() : '';
  const lines = [['Interest (1–10)', d.score], ['Currently', d.status], ['Timeline', d.timeline], ['How they heard', d.source], ['Details', d.notes]]
    .filter(x => x[1]).map(x => x[0] + ': ' + x[1]);
  // Sign-Ins sheet: fill in the row created at step 1 (latest row with this phone).
  try {
    const sh = getSS().getSheetByName('Sign-Ins');
    if (sh && sh.getLastRow() > 1 && phone) {
      const vals = sh.getRange(2, 1, sh.getLastRow() - 1, 10).getValues();
      for (let i = vals.length - 1; i >= 0; i--) {
        if (String(vals[i][2]).replace(/\D/g, '').slice(-10) === phone.slice(-10)) {
          sh.getRange(i + 2, 6, 1, 5).setValues([[cell(d.score), cell(d.status), cell(d.timeline), cell(d.source),
            cell([vals[i][9], d.notes].filter(Boolean).join(' | '))]]);
          break;
        }
      }
    }
  } catch (err) { console.error('Enrich sheet: ' + err); }
  if (!PropertiesService.getScriptProperties().getProperty('FUB_API_KEY')) return {status: 'ok'};
  try {
    const found = (email && fubFetch('people?limit=1&fields=id,tags&email=' + encodeURIComponent(email), null, 'get').people) ||
                  (phone && fubFetch('people?limit=1&fields=id,tags&phone=' + phone, null, 'get').people) || [];
    if (!found.length) return {status: 'ok'};
    const person = found[0];
    if (lines.length) fubFetch('notes', {personId: person.id, subject: 'Open house details (funnel)', body: lines.join('\n')});
    // Re-score with the full answers; keep every other tag.
    const fresh = scoreLead('Sign-Ins', d);
    const keep = (person.tags || []).filter(t => !/^(Intake )?Tier [ABC]$|^(Hot|Warm)$/.test(t) || fresh.indexOf(t) >= 0);
    const tags = keep.concat(fresh.filter(t => keep.indexOf(t) < 0));
    if (tags.indexOf('Agent') >= 0) tags.splice(0, tags.length, ...tags.filter(t => !/^(Hot|Warm|Likely Seller)$/.test(t)));
    fubFetch('people/' + person.id, {tags: tags}, 'put');
    if (tags.indexOf('Has Agent') >= 0) {  // signed with another agent: no follow-up texts
      const sh = getSS().getSheetByName(TEXT_QUEUE_TAB.name);
      if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues().forEach((r, i) => {
        if (String(r[1]) === String(person.id) && r[4] === 'pending') sh.getRange(i + 2, 5).setValue('skipped: has agent');
      });
    }
  } catch (err) { console.error('Enrich FUB: ' + err); }
  return {status: 'ok'};
}
