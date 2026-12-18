// Healthcare recruiter letters (Dec 18). One letter per hospital / medical school, each with its own tracking link
// juliancrider.com/?healthcare&ref=<slug> (leads from it get tags Via Partner + Partner: <Name>).
// Recipient = the department, never a named person here (public repo). Lob prints the mailing address in the window.
// Run: node marketing/letterhead/healthcare/build.js   (writes <slug>.html + <slug>.pdf next to this file)
const fs = require('fs'), path = require('path');
const dir = __dirname, base = fs.readFileSync(path.join(dir, '..', 'athletics-badain.html'), 'utf8');
const DATE = process.env.LETTER_DATE || 'December 18, 2026';

// Addresses: Southern Nevada Health District hospital directory, UNLV, AMA FREIDA (Touro, Valley). Verify the ZIP before mailing.
const H = [
  ['umc', 'UMC', 'Physician Recruitment', '1800 W. Charleston Blvd, Las Vegas, NV'],
  ['sunrise', 'Sunrise Hospital', 'Physician Recruitment', '3186 S. Maryland Pkwy, Las Vegas, NV'],
  ['mountainview', 'MountainView Hospital', 'Physician Recruitment', '3100 N. Tenaya Way, Las Vegas, NV'],
  ['southern-hills', 'Southern Hills Hospital', 'Physician Recruitment', '9300 W. Sunset Rd, Las Vegas, NV'],
  ['valley', 'Valley Hospital', 'Physician Recruitment', '620 Shadow Lane, Las Vegas, NV 89106'],
  ['summerlin', 'Summerlin Hospital', 'Physician Recruitment', '657 Town Center Dr, Las Vegas, NV'],
  ['spring-valley', 'Spring Valley Hospital', 'Physician Recruitment', '5400 S. Rainbow Blvd, Las Vegas, NV'],
  ['centennial-hills', 'Centennial Hills Hospital', 'Physician Recruitment', '6900 N. Durango Dr, Las Vegas, NV'],
  ['henderson-hospital', 'Henderson Hospital', 'Physician Recruitment', '1050 W. Galleria Dr, Henderson, NV'],
  ['dignity-siena', 'St. Rose Dominican, Siena', 'Physician Recruitment', '3001 St. Rose Pkwy, Henderson, NV'],
  ['unlv-med', 'the Kirk Kerkorian School of Medicine', 'Graduate Medical Education', '625 Shadow Lane, Las Vegas, NV', 'school'],
  ['touro', 'Touro University Nevada', 'Student Services', '874 American Pacific Dr, Henderson, NV 89014', 'school'],
];

const hospitalBody = (name, dept, link) => `<p>${DATE}</p>
<p>Dear ${name} ${dept} team,</p>
<p>When a physician or nurse says yes to ${name}, the next conversation at home is about where they're going to live. That's usually the part that decides whether a start date holds.</p>
<p>I'm a Realtor in Las Vegas and Henderson, and I help people who are moving here pick the right area and the right home before they arrive. For your candidates that means:</p>
<p style="margin-left:.18in">· a neighborhood plan built around their commute to ${name} at their real shift hours<br>· live video walkthroughs, so they fly in only for homes worth seeing<br>· links to the Nevada license boards and a plain-language look at physician loans<br>· a short status update you can plan around, if they'd like you kept in the loop</p>
<p>It all starts on one page made for healthcare moves:<br><b style="white-space:nowrap">${link}</b></p>
<p>Would it be a bad idea to include that link in what you send candidates?</p>`;

const schoolBody = (name, dept, link) => `<p>${DATE}</p>
<p>Dear ${dept} team,</p>
<p>Every year, new residents and fellows come to ${name} with a start date, a license to sort out and a city they may have seen only once. Finding a place to live usually lands in the same few weeks.</p>
<p>I'm a Realtor in Las Vegas and Henderson, and I help people moving here choose an area by their real commute at the hours they'll drive it, rent first or buy, with live video walkthroughs so they don't need extra trips.</p>
<p>I put together one page for healthcare moves, with hospital locations, links to the Nevada license boards and a plain-language look at physician loans:<br><b style="white-space:nowrap">${link}</b></p>
<p>Would it be a bad idea to share that page with your incoming residents, or with students matching here?</p>`;

const sigFor = who => `<div class="sig"><p style="margin:0 0 2px">Respectfully,</p><div class="script">Julián Crider</div><p style="margin:0">Julián J. Crider</p></div>
<p style="margin-top:.2in;font-size:8.5pt;color:#6e6e73">This is a free resource for your ${who}. I don't offer or accept anything for referrals.</p>`;

(async () => {
  const { chromium } = require('playwright');
  const browser = await chromium.launch(), page = await browser.newPage();
  fs.copyFileSync(path.join(dir, '..', 'jc-mark.png'), path.join(dir, 'jc-mark.png')); // the HTML files need it beside them
  const list = ['Slug | To | Address (verify ZIP before mailing) | Link'];
  for (const [slug, name, dept, addr, kind] of H) {
    const link = `juliancrider.com/?healthcare&amp;ref=${slug}`;
    const body = (kind === 'school' ? schoolBody : hospitalBody)(name, dept, link) + sigFor(kind === 'school' ? 'residents and students' : 'candidates');
    const html = base.replace(/<div class="body">[\s\S]*?<\/div>\s*<div class="foot">/, `<div class="body">${body}</div>\n  <div class="foot">`)
      .replace(/<title>[^<]*<\/title>/, `<title>Letter: ${name.replace(/^the /, '')}</title>`);
    const file = path.join(dir, slug + '.html');
    fs.writeFileSync(file, html);
    await page.goto('file://' + file);
    const over = await page.evaluate(() => { const b = document.querySelector('.body'); return b.scrollHeight - b.clientHeight; });
    if (over > 0) console.warn(slug, 'overflows by', over, 'px');
    await page.pdf({ path: path.join(dir, slug + '.pdf'), width: '8.5in', height: '11in', printBackground: true });
    list.push(`${slug} | ${dept}, ${name.replace(/^the /, '')} | ${addr} | juliancrider.com/?healthcare&ref=${slug}`);
  }
  fs.writeFileSync(path.join(dir, 'mailing-list.txt'), list.join('\n') + '\n');
  await browser.close();
  console.log('built', H.length);
})();
