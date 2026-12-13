// Quiz guides (Dec 13, Julián: "the pdf … of information people that fill it out can download").
// node guides/build.js → guides/<slug>.html + guides/<slug>.pdf. Facts only from the sources listed in each guide.
const fs = require('fs'), path = require('path');
const S = {
  incomeTax: ['Nevada Constitution, Article 10, Section 1 (no personal income tax)', 'https://www.leg.state.nv.us/const/nvconst.html'],
  dmv: ['Nevada DMV: New Resident Guide', 'https://dmv.nv.gov/newresident.htm'],
  dmvReg: ['Nevada DMV: Registering a vehicle', 'https://dmv.nv.gov/registervehicle.htm'],
  taxCap: ['Clark County: Tax abatement (3% and up-to-8% caps)', 'https://www.clarkcountynv.gov/government/general_information/tax-abatement'],
  nrs361: ['NRS Chapter 361 (property tax)', 'https://www.leg.state.nv.us/nrs/nrs-361.html'],
  homestead: ['Clark County Assessor: Homestead', 'https://www.clarkcountynv.gov/government/assessor/home-stead'],
  nrs115: ['NRS Chapter 115: Homesteads', 'https://www.leg.state.nv.us/nrs/nrs-115.html'],
  nve: ['NV Energy: start, stop or move service', 'https://www.nvenergy.com/help/faqs'],
  swg: ['Southwest Gas: FAQs', 'https://www.swgas.com/en/faqs'],
  lvvwd: ['Las Vegas Valley Water District: start service', 'https://www.lvvwd.com/customer-service/water-service/start-stop-service.html'],
  hend: ['City of Henderson: water and sewer service', 'https://www.cityofhenderson.com/government/departments/utility-services/customer-care-center/water-and-sewer-services'],
  nrs116: ['NRS Chapter 116: Common-interest communities (HOAs)', 'https://www.leg.state.nv.us/nrs/nrs-116.html'],
  f525: ['Nevada Real Estate Division: Form 525, Duties Owed', 'https://red.nv.gov/uploadedfiles/rednvgov/Content/Forms/525.pdf'],
  nrs645: ['NRS 645.252: duties of a licensee', 'https://www.leg.state.nv.us/nrs/nrs-645.html#NRS645Sec252'],
  nrs645d: ['NRS Chapter 645D: Inspectors of structures', 'https://www.leg.state.nv.us/nrs/nrs-645d.html'],
  nac645d: ['NAC Chapter 645D: inspection standards of practice', 'https://www.leg.state.nv.us/nac/nac-645d.html'],
  f547: ['Nevada Real Estate Division: Seller’s Real Property Disclosure (Form 547)', 'https://www.red.nv.gov/siteassets/forms/547.pdf'],
  nrs113: ['NRS Chapter 113: Sales of real property (disclosure)', 'https://www.leg.state.nv.us/nrs/nrs-113.html'],
  nrs375: ['NRS Chapter 375: Real property transfer tax', 'https://www.leg.state.nv.us/nrs/nrs-375.html'],
  zest: ['Zillow: “The Zestimate is not an appraisal”', 'https://www.zillow.com/z/zestimate/'],
  ab356: ['City of Henderson: Nonfunctional grass law (AB 356)', 'https://www.cityofhenderson.com/government/departments/utility-services/water-conservation/useless-grass-removal-ab356'],
};
const G = {
 'desert-move': {name:'The Desert Move', sub:'Your guide to moving to Las Vegas or Henderson from another state',
  intro:'Most of the people I help are moving here from another state. This is the list I wish every one of them had before the first trip: what changes when you become a Nevada resident, what to line up before closing, and the few things people miss.',
  sec:[
   ['Nevada has no personal income tax','The Nevada Constitution prohibits a state personal income tax. Your federal taxes and how your old state treats your move are separate questions, so ask your CPA about the year you move.',['incomeTax']],
   ['Buy from where you live now','Get pre-approved before touring, so you shop in the right range and sellers take your offer seriously. Offers and disclosures are signed electronically. Ask the title company early how closing documents will be signed from your state.',[]],
   ['Hire a certified inspector','Nevada certifies home inspectors (“inspectors of structures”) and writes down what they must check. Ask for the certificate number and read the full report during your due diligence period.',['nrs645d','nac645d']],
   ['Wire money safely','Before you send earnest money or your down payment, call the title company at a number you already know and confirm the wiring instructions out loud. Never trust wiring instructions from an email alone.',[]],
   ['The 30-day clock','The Nevada DMV says new residents get a Nevada driver’s license within 30 days of becoming a resident, and register their car within 30 days. You will need a Nevada insurance policy, a VIN inspection for an out-of-state car, and in the Las Vegas Valley most gas cars need a smog check.',['dmv','dmvReg']],
   ['Utilities before move-in day','NV Energy asks for at least a week of notice. Southwest Gas (if the home has gas) recommends about two weeks. Water comes from the Las Vegas Valley Water District or, in Henderson, the City of Henderson.',['nve','swg','lvvwd','hend']],
   ['Claim the 3% property tax cap','The yearly increase on a primary residence’s tax bill is capped at 3%; other property gets up to 8%. The Assessor mails a postcard to confirm your primary residence. Sign it and send it back.',['taxCap','nrs361']],
   ['Record a homestead','After closing, a recorded homestead declaration protects equity in the home you live in from general creditors, up to $605,000 per Clark County. It does not stop mortgage, tax or IRS liens.',['homestead','nrs115']],
  ],
  check:['Pre-approval letter in hand','Decide: guard-gated, gated or open streets','Book a certified inspector the day the offer is accepted','Confirm wiring instructions by phone','Two weeks before closing: NV Energy, gas, water','After closing: Assessor postcard, homestead, DMV within 30 days']},
 'the-upgrade': {name:'The Upgrade', sub:'Your guide to moving up to more home in Las Vegas or Henderson',
  intro:'You already know the valley. This guide is about the parts of a move-up that cost people money when they skip them: the gate, the HOA documents, the timing between two homes, and the property tax cap.',
  sec:[
   ['Three kinds of “gated”','Guard-gated means a staffed gatehouse. Gated means a gate with a code or remote. Non-gated means open public streets. Ask which one, and whether the guard is there all day.',[]],
   ['Read the HOA package before due diligence ends','Guards, gates and private streets are paid for by the association. Nevada’s HOA law is NRS Chapter 116, and on a resale you receive a package with the governing documents and finances. Look at the budget, the dues, and the reserves for future repairs.',['nrs116']],
   ['Drive it at 8am and 5pm','The line at the gate, how guests and deliveries get in, and the noise at rush hour tell you more than a quiet Sunday visit.',[]],
   ['Buying before you sell','The common paths are an offer contingent on your sale, financing that uses your current equity, or selling first and renting back for a short time. Each changes your offer’s strength and your risk. Talk through them with your lender before you write an offer.',[]],
   ['The tax cap follows the owner','Only one home can be your primary residence for the 3% cap. Your new home needs its own primary-residence claim with the Assessor, and a home you keep and rent out moves to the up-to-8% cap.',['taxCap','nrs361']],
   ['Selling your current home','You fill out the Seller’s Real Property Disclosure yourself; Nevada requires it at least 10 days before closing. Clark County’s transfer tax is $2.55 per $500 of value, customarily paid by the seller.',['f547','nrs113','nrs375']],
   ['Know what your agent owes you','Every Nevada agent gives you Form 525, Duties Owed. One agent for both sides of a deal needs each party’s written consent.',['f525','nrs645']],
  ],
  check:['Pick the gate type you actually want','Ask for the HOA budget and reserve study','Talk to your lender about the buy-before-you-sell path','Start your seller disclosure early','After closing: Assessor postcard and homestead on the new home']},
 'next-chapter': {name:'The Next Chapter', sub:'Your guide to selling a home in Las Vegas or Henderson',
  intro:'Selling well comes down to three things: a price that holds up, a launch that gets attention in the first weeks, and no surprises in escrow. Here is what Nevada requires and what it costs.',
  sec:[
   ['Two numbers, not one','There is the price buyers will pay and the value an appraiser will support for a financed buyer. Online estimates come from a computer model; Zillow itself says the Zestimate is not an appraisal. A pricing plan should show both numbers and what happens if the two don’t match.',['zest']],
   ['The disclosure is yours','Nevada’s Seller’s Real Property Disclosure (Form 547) must reach the buyer at least 10 days before closing, and your agent may not fill it out for you. Disclose what you know. If something changes before closing, the buyer must be told in writing.',['f547','nrs113']],
   ['Why it matters','If the form is never served, the buyer can cancel before closing without penalty. A seller who knowingly hides a defect can face up to three times the repair cost under NRS 113.150.',['nrs113']],
   ['What it costs to sell','Agent compensation is negotiable and agreed in writing. Clark County’s transfer tax is $2.55 per $500 of value (about 0.51%), customarily paid by the seller. Sellers usually pay the buyer’s owner’s title policy and split escrow. Also: your loan payoff, HOA resale package fees, any repairs or credits, and prorated property taxes.',['nrs375']],
   ['Know what your agent owes you','Form 525, Duties Owed, lists what every Nevada agent owes you, including confidentiality and disclosure of material facts.',['f525','nrs645']],
   ['Before photo day','Clear counters, open blinds, turn on every light, fix what a buyer would notice first, and park cars out of the driveway. The first two weeks on the market get the most attention.',[]],
   ['If you’re buying next','Your next home needs its own primary-residence claim for the 3% property tax cap.',['taxCap']],
  ],
  check:['Gather HOA contact, loan payoff info and recent repairs','Start the disclosure form','Ask for both numbers: likely sale price and likely appraisal','Plan the first two weeks of the launch','Line up your next home’s timing']},
 'second-home': {name:'The Second Home', sub:'Your guide to a second home or investment in Las Vegas or Henderson',
  intro:'A second home here can be easy to own from far away, if you check a few rules before you fall for a place. These are the ones that matter most.',
  sec:[
   ['The tax cap is different','Only one property can be your primary residence for the 3% cap. A second home or rental gets the cap of up to 8% a year on the tax bill’s increase.',['taxCap','nrs361']],
   ['Rental rules live in the HOA documents','Many communities limit or regulate rentals in their CC&Rs and rules. Read the resale package (NRS Chapter 116) before your due diligence ends, and check local rules before counting on short-term rental income.',['nrs116']],
   ['Lock-and-leave questions','Who checks on the home while you’re away? How do guests and deliveries get through the gate? What do the dues cover: landscaping, exterior, trash? Ask before you buy.',[]],
   ['Inspection and closing from out of state','Use a Nevada-certified inspector and read the whole report. Ask the title company early how you’ll sign. Confirm wiring instructions by phone at a number you already know.',['nrs645d','nac645d']],
   ['The grass law','Nevada’s AB 356 does not apply to single-family yards, but HOA common-area grass may need to be converted, which can show up in the association’s budget.',['ab356']],
   ['No state income tax','Nevada has no personal income tax. How rental income is taxed federally, and by the state you live in, is a question for your CPA.',['incomeTax']],
  ],
  check:['Read the CC&Rs for rental rules','Ask what the dues cover','Plan who watches the home','Confirm wiring by phone','Talk to your CPA about rental income']},
};
const esc = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;');
const page = (slug, g) => {
  const used = [...new Set(g.sec.flatMap(s => s[2]))];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${g.name}: free guide | Julián J. Crider</title><meta name="description" content="${esc(g.sub)}"><link rel="canonical" href="https://juliancrider.com/guides/${slug}.html">
<style>@page{size:Letter;margin:.55in .6in}*{box-sizing:border-box}body{font-family:-apple-system,"Helvetica Neue",Arial,sans-serif;color:#151515;margin:0 auto;max-width:760px;padding:24px;line-height:1.5;font-size:13.5px;background:#fff}
.k{color:#c0392b;font-weight:700;letter-spacing:1.5px;font-size:11px;text-transform:uppercase}h1{font-size:34px;margin:6px 0 4px;line-height:1.1}.sub{color:#555;margin:0 0 16px;font-size:15px}
.intro{border-left:3px solid #c0392b;padding:2px 0 2px 14px;margin:0 0 18px}h2{font-size:16px;margin:16px 0 3px}.s p{margin:0}.n{color:#c0392b;font-weight:800;margin-right:6px}sup{color:#888;font-size:9px}
.box{background:#f5f3ef;border-radius:12px;padding:14px 18px;margin:20px 0;break-inside:avoid}.box h2{margin-top:0}.box li{margin:3px 0}ul{padding-left:18px}
.src{font-size:10.5px;color:#555}.src li{margin:2px 0;word-break:break-all}.foot{border-top:1px solid #ddd;margin-top:18px;padding-top:10px;font-size:11px;color:#555}
.top{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #ddd;padding-bottom:10px;margin-bottom:18px;font-size:12px}.top b{font-size:14px}
.dl{display:inline-block;background:#c0392b;color:#fff;text-decoration:none;border-radius:999px;padding:10px 18px;font-weight:700;margin:0 0 16px}@media print{.dl{display:none}}</style></head><body>
<div class="top"><div><b>Julián J. Crider</b><br>Realtor · Boeckle &amp; Co.</div><div style="text-align:right">juliancrider.com<br>702-498-2571</div></div>
<div class="k">Your free guide</div><h1>${g.name}</h1><p class="sub">${esc(g.sub)}</p>
<a class="dl" href="/guides/${slug}.pdf" download>Download the PDF</a>
<p class="intro">${esc(g.intro)}</p>
${g.sec.map((s,i) => `<div class="s"><h2><span class="n">${i+1}</span>${esc(s[0])}</h2><p>${esc(s[1])}${s[2].map(k => `<sup>[${used.indexOf(k)+1}]</sup>`).join('')}</p></div>`).join('\n')}
<div class="box"><h2>Your checklist</h2><ul>${g.check.map(c => `<li>☐ ${esc(c)}</li>`).join('')}</ul></div>
<div class="box"><h2>Want help with any of this?</h2><p style="margin:0">Book a free call at <b>juliancrider.com/?book</b> or text <b>702-498-2571</b>. No pressure: reach out when you’re ready.</p></div>
${used.length ? `<h2 style="font-size:13px">Sources</h2><ol class="src">${used.map(k => `<li>${esc(S[k][0])}: ${S[k][1]}</li>`).join('')}</ol>` : ''}
<div class="foot">General information, not legal, tax or lending advice. Rules change; confirm with the source, your attorney, CPA or lender. Julián J. Crider, Realtor®, Boeckle &amp; Co., 4775 W Teco Ave #220, Las Vegas NV 89118 · NV License S.0177760 · Equal Housing Opportunity.</div>
</body></html>`;
};
(async () => {
  const dir = __dirname;
  for (const [slug, g] of Object.entries(G)) fs.writeFileSync(path.join(dir, slug + '.html'), page(slug, g));
  if (process.argv.includes('--no-pdf')) return;
  const { chromium } = require('playwright'); const b = await chromium.launch(); const p = await b.newPage();
  for (const slug of Object.keys(G)) { await p.goto('file://' + path.join(dir, slug + '.html')); await p.pdf({path: path.join(dir, slug + '.pdf'), format:'Letter', printBackground:true}); console.log(slug); }
  await b.close();
})();
