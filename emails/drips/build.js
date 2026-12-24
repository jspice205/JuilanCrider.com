// Redesigned Hot/Warm drip emails (Dec 24, Julián: "if the emails are just text and there's an ask with no value they probably
// aren't responding"). Each = original artwork + one useful tip (facts only from his sourced articles) + a soft "text me".
// node emails/drips/build.js → emails/drips/<id>.html (the FUB template body, without the footer) + bodies.json.
const fs=require('fs');
const IMG='https://raw.githubusercontent.com/jspice205/JuilanCrider.com/main/emails/img/';
const B='https://juliancrider.com/blog/';
const P='margin:0 0 14px 0;font:16px/1.65 Helvetica,Arial,sans-serif;color:#333;';
const card=(kicker,h,items)=>`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f5f1;border-radius:14px;margin:6px 0 18px 0;"><tr><td style="padding:20px 22px;">
<p style="margin:0 0 6px 0;font:700 12px/1 Helvetica,Arial,sans-serif;letter-spacing:1.5px;color:#c0392b;">${kicker}</p>
<p style="margin:0 0 12px 0;font:700 20px/1.35 Georgia,serif;color:#111;">${h}</p>
${items.map((t,i)=>`<p style="margin:0 0 10px 0;font:15px/1.6 Helvetica,Arial,sans-serif;color:#333;"><b style="color:#111;">${i+1}.</b> ${t}</p>`).join('')}
</td></tr></table>`;
const btn=(href,t)=>`<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 18px 0;"><tr><td style="background:#111;border-radius:999px;"><a href="${href}" style="display:inline-block;padding:13px 24px;font:700 15px/1 Helvetica,Arial,sans-serif;color:#fff;text-decoration:none;">${t}</a></td></tr></table>`;
const textMe=`<p style="${P}">Easiest way to reach me is a text: <a href="sms:+17024982571" style="color:#111;font-weight:700;">702-498-2571</a>. I answer those myself.</p>`;
const wrap=(art,alt,inner)=>`<div style="max-width:600px;"><img src="${IMG}drip-${art}.jpg" width="600" alt="${alt}" style="display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:14px;margin:0 0 20px 0;">
<p style="${P}">Hi %contact_first_name%,</p>${inner}</div>`;
const a=(slug,t)=>`<a href="${B}${slug}/" style="color:#111;font-weight:700;">${t}</a>`;
const E={
141:{art:'keys',alt:'Two house keys over the desert',inner:`<p style="${P}">Thanks for reaching out. Before you see a single home, here's what makes the difference when the right one shows up:</p>`+
 card('BEFORE YOU TOUR','3 things that make your offer the strong one',[
  `<b>A full pre-approval, not a pre-qualification.</b> A pre-approval means a lender has looked at your documents, and sellers take it more seriously.`,
  `<b>Know the HOA before you fall in love.</b> Dues, rules and what's coming up can change the whole picture. ${a('hoa-questions','The questions I ask')}.`,
  `<b>Know who works for you.</b> In Nevada, every agent gives you a Duties Owed form that spells it out. ${a('nevada-duties-owed-form','Here\'s what it says')}.`])+
 `<p style="${P}">One question for you: what would have to be true for the next home to feel like the right one?</p>`+textMe},
142:{art:'dusk',alt:'Two homes at sunset',inner:`<p style="${P}">Some of the best homes I see never get much attention online: coming soon, quiet listings, owners who'd sell for the right offer.</p>`+
 card('HOW I FIND THEM','Where the less-crowded homes come from',[
  `<b>Coming soon and new listings</b> I see before the weekend crowds do.`,
  `<b>Off-market homes</b>, through owners and other agents. ${a('off-market-homes-las-vegas','How off-market buying works')}.`,
  `<b>New construction</b>, where having your agent with you on the very first visit matters.`])+
 `<p style="${P}">Text me your price range and your top 3 must-haves, and I'll send you a short private list. If the timing's off, just say "not now". No hard feelings.</p>`+textMe},
143:{art:'chart',alt:'A rising line chart',inner:`<p style="${P}">A lot of people I talk to worry about buying at the wrong time. Here's one tool that changes the math more than most people expect:</p>`+
 card('MONEY TIP','Price cut or rate buydown?',[
  `When a seller offers money, you can usually take it as a lower price, a credit toward closing costs, or a buydown of your interest rate.`,
  `Same dollars, very different monthly payments. A buydown often lowers the payment more than the same amount off the price.`,
  `Have your lender run all three side by side before you write the offer. ${a('buydowns-seller-credits','How buydowns work')}.`])+
 `<p style="${P}">How would you know it's the right time for you? If it helps, I'll walk you through what's happening in your price range. Ten minutes, no pressure.</p>`+textMe},
144:{art:'keys',alt:'Two house keys',inner:`<p style="${P}">I haven't heard back, which usually means you found a home, the timing changed, or my emails are landing in the wrong inbox.</p>`+
 card('BEFORE I GO QUIET','The 3 guides my clients read most',[
  `${a('out-of-state-home-buyer-mistakes-las-vegas','3 mistakes out-of-state buyers make')}`,
  `${a('guard-gated-vs-gated-las-vegas','Guard-gated or just gated? What the dues really buy')}`,
  `${a('nevada-property-tax-cap','Nevada\'s property tax cap, and the form that keeps it')}`])+
 `<p style="${P}">Is it a bad idea for me to keep sending homes your way? Just reply "keep" or "stop". Either is fine.</p>`+textMe},
145:{art:'keys',alt:'House keys in the desert',inner:`<p style="${P}">It sounds like the timing isn't quite right yet, and that's completely okay. Most of my clients took months between "just looking" and "let's go." Here's how to be ready without committing to anything:</p>`+
 card('GET READY, NO RUSH','A 3-step plan for when the time comes',[
  `<b>Talk to a lender once.</b> Knowing your real budget early takes the guesswork out of every listing you see.`,
  `<b>Shortlist 2 or 3 areas.</b> ${a('best-neighborhoods-las-vegas','Where people are moving in Las Vegas')}.`,
  `<b>Save a few homes you like</b>, even if you're not ready. Your favorites tell me more than any form.`])+
 `<p style="${P}">What would you want to know now so you're ready when the time comes?</p>`+textMe},
146:{art:'chart',alt:'A market line chart',inner:`<p style="${P}">The Las Vegas market changes month to month, and what's true for one price range often isn't true for another. Here's how to read it like I do:</p>`+
 card('READ THE MARKET IN 60 SECONDS','3 numbers that tell you who has the upper hand',[
  `<b>Months of supply.</b> How long the homes for sale would last at today's pace. More months, more room for buyers to negotiate.`,
  `<b>Days on market.</b> When homes sit longer, sellers get more flexible on price and credits.`,
  `<b>Sale price vs. list price.</b> Over list means competition. Under list means there's room to ask.`])+
 `<p style="${P}">Tell me the area and price range you have in mind and I'll send you those three numbers for it, honestly. How would that change your plans, if at all?</p>`+textMe},
147:{art:'value',alt:'A home with a dollar sign',inner:`<p style="${P}">If you own now, you've probably seen an online estimate for your home. Here's what it can't see:</p>`+
 card('BEFORE YOU TRUST A ZESTIMATE','What an online number misses',[
  `<b>Your home's condition and upgrades.</b> A remodeled kitchen and an original one look the same to an algorithm.`,
  `<b>The exact comparable sales</b> on your street and in your community, not just the zip code.`,
  `<b>Your property tax cap.</b> Nevada limits how fast the tax on your primary home can rise each year. ${a('nevada-property-tax-cap','Check your bill shows it')}.`])+
 `<p style="${P}">Would it be a bad idea for me to put together a real number for you? It takes me a day, and there's no obligation.</p>`+btn('https://juliancrider.com/?value','Get my home\'s real value')+textMe},
148:{art:'dusk',alt:'Homes at sunset',inner:`<p style="${P}">Most of the people I help were "just looking" for months. What finally made the difference was usually one thing: the right home that never hit Zillow, a payment that finally worked, or a life change that made the timing obvious.</p>`+
 card('IF YOU\'RE COMING FROM OUT OF STATE','3 mistakes I help people avoid',[
  `Picking a neighborhood from photos alone, before seeing the drive, the noise and the HOA rules.`,
  `Shopping before a full pre-approval, and losing the home to a stronger offer.`,
  `Trying to do it all in one weekend trip. ${a('out-of-state-home-buyer-mistakes-las-vegas','The full list')}.`])+
 `<p style="${P}">How close are you to your version of that moment?</p>`+textMe},
};
const out={};
for(const [id,e] of Object.entries(E)){const html=wrap(e.art,e.alt,e.inner);fs.writeFileSync(`emails/drips/${id}.html`,html);out[id]=html;}
fs.writeFileSync('emails/drips/bodies.json',JSON.stringify(out));
console.log('built',Object.keys(out).join(','));

// Legacy 1-4 (149-152) + Nurture 01-24 (153-176): same design around Julián's own approved words (emails/drips/source.json):
// artwork, first paragraph as the intro, the middle as a tip card, his closing question, a related article and the text-me line.
const SRC=JSON.parse(fs.readFileSync('emails/drips/source.json','utf8'));
const M={ // id: [art, kicker, article slug or '', button [href,label] or '']
149:['dusk','IT\'S BEEN A WHILE','',['https://juliancrider.com','See what\'s new']],150:['value','EQUITY CHECK','nevada-property-tax-cap',['https://juliancrider.com/?value','Check my home\'s value']],
151:['chart','WHERE I SHARE THE GOOD STUFF','',['https://juliancrider.com','Visit juliancrider.com']],152:['keys','A SMALL FAVOR','',''],
153:['value','EQUITY CHECK','nevada-property-tax-cap',['https://juliancrider.com/?value','Get a real number']],154:['keys','BUYING POWER','out-of-state-home-buyer-mistakes-las-vegas',''],
155:['redrock','SUMMERLIN','summerlin-village',''],156:['dusk','NO PRESSURE','',''],157:['calc','MONEY TOOL','buydowns-seller-credits',['https://juliancrider.com/?value','Open the calculator']],
158:['dusk','HENDERSON','henderson-nv-homes-for-sale',''],159:['keys','NEW BUILD OR RESALE','agent-registration-new-construction',''],160:['value','BEFORE YOU SELL','how-to-sell-your-house-in-las-vegas',''],
161:['golf','GOLF & PICKLEBALL','buying-a-home-on-a-golf-course-las-vegas',''],162:['calc','MONEY TIP','buydowns-seller-credits',''],163:['value','EQUITY CHECK','',['https://juliancrider.com/?value','Get a real number']],
164:['keys','A SMALL FAVOR','',''],165:['calc','RENT VS. OWN','',''],166:['redrock','THE NORTHWEST','best-neighborhoods-las-vegas',''],167:['keys','HOA QUESTIONS','hoa-questions',''],
168:['dusk','30 MINUTES','',['https://juliancrider.com/?book','Book a time']],169:['lake','LAKE LAS VEGAS','lake-las-vegas-living',''],170:['dusk','MOVING UP OR DOWNSIZING','',''],
171:['value','EQUITY CHECK','nevada-homestead-declaration',['https://juliancrider.com/?value','Get an updated number']],172:['redrock','THE HILLSIDE LUXURY POCKETS','macdonald-highlands-vs-the-ridges',''],
173:['calc','WHAT YOU\'D WALK AWAY WITH','cost-to-sell-a-house-in-nevada',''],174:['redrock','THE SOUTHWEST','best-neighborhoods-las-vegas',''],175:['keys','THANK YOU','',''],
176:['dusk','STILL IN YOUR CORNER','',['https://juliancrider.com/?book','Book a time']]};
const link=s=>s.replace(/juliancrider\.com(?![\/\w])/g,'<a href="https://juliancrider.com" style="color:#111;font-weight:700;">juliancrider.com</a>');
for(const [id,[art,kicker,slug,button]] of Object.entries(M)){
  const ps=SRC[id].paras.map(link), name=SRC[id].name.replace(/^.*? - /,'');
  const q=ps.length>2&&/\?$/.test(SRC[id].paras.at(-1))?ps.pop():'';
  const intro=ps.shift(), rest=ps;
  const inner=`<p style="${P}">${intro}</p>`+
   `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f5f1;border-radius:14px;margin:6px 0 18px 0;"><tr><td style="padding:20px 22px;">
<p style="margin:0 0 6px 0;font:700 12px/1 Helvetica,Arial,sans-serif;letter-spacing:1.5px;color:#c0392b;">${kicker}</p>
<p style="margin:0 0 12px 0;font:700 20px/1.35 Georgia,serif;color:#111;">${name}</p>
${rest.map(t=>`<p style="margin:0 0 10px 0;font:15px/1.6 Helvetica,Arial,sans-serif;color:#333;">${t}</p>`).join('')}
${slug?`<p style="margin:6px 0 0 0;font:15px/1.6 Helvetica,Arial,sans-serif;"><a href="${B}${slug}/" style="color:#c0392b;font-weight:700;text-decoration:none;">Read more →</a></p>`:''}
</td></tr></table>`+(button?btn(button[0],button[1]):'')+(q?`<p style="${P}">${q}</p>`:'')+textMe;
  out[id]=wrap(art,name,inner);
}
fs.writeFileSync('emails/drips/bodies.json',JSON.stringify(out));
console.log('total',Object.keys(out).length);
