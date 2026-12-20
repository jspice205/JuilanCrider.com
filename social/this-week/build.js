const { chromium } = require('playwright');
const R = '/home/user/JuilanCrider.com';
const F = `@font-face{font-family:C;src:url(file://${R}/social/fonts/Cormorant.ttf)}
@font-face{font-family:CI;src:url(file://${R}/social/fonts/Cormorant-Italic.ttf)}
@font-face{font-family:I;src:url(file://${R}/social/fonts/Inter.ttf)}
@font-face{font-family:O;src:url(file://${R}/social/fonts/Oswald.ttf)}
*{margin:0;box-sizing:border-box}body{width:1080px;height:1350px;position:relative;overflow:hidden;display:flow-root;background:#ebe7e1;font-family:I;color:#111}
.foot{position:absolute;left:70px;right:72px;bottom:62px;display:flex;justify-content:space-between;font-family:O;letter-spacing:6px;color:#777;font-size:26px}
.num{font-family:CI;font-size:150px;line-height:1;margin:150px 70px 0}
h2{font-family:C;font-weight:600;font-size:76px;line-height:1.05;margin:40px 70px 0}
.bar{width:90px;height:4px;background:#c0392b;margin:46px 70px}
p{font-size:34px;line-height:1.5;color:#333;margin:0 70px 22px}
.tag{display:inline-block;font-family:O;letter-spacing:5px;font-size:26px;color:#c0392b}.src{position:absolute;left:0;bottom:130px;font-size:22px!important;color:#888!important}`;
const total = 5, foot = n => `<div class="foot"><span>JULIÁN J. CRIDER</span><span>0${n} / 0${total}</span></div>`;
const item = (n, k, title, lines, src) => `<div class="num">0${k}</div><h2>${title}</h2><div class="bar"></div>${lines.map(l=>`<p>${l}</p>`).join('')}
<p class="src">Source: ${src}. Hours can change; check before you go.</p>${foot(n)}`;
const slides = [
`<img src="file://${R}/img/escrow-strip-night.jpg" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:28% 50%">
<div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.35) 0%,rgba(0,0,0,.05) 35%,rgba(0,0,0,.8) 100%)"></div>
<div style="position:absolute;left:70px;top:66px;border:2px solid #fff;color:#fff;font-family:O;letter-spacing:7px;font-size:26px;padding:14px 18px">LOCAL · DEC 21–27</div>
<div style="position:absolute;left:70px;bottom:250px;width:90px;height:4px;background:#c0392b"></div>
<div style="position:absolute;left:70px;bottom:120px;color:#fff;font-family:C;font-weight:600;font-size:118px;line-height:.95">This week<br><span style="font-family:CI;font-weight:400">in Vegas</span></div>
<div style="position:absolute;left:70px;bottom:62px;color:#eee;font-family:O;letter-spacing:6px;font-size:28px">3 FREE-OR-CLOSE HOLIDAY STOPS</div>`,
item(2,1,'Bellagio Conservatory', ['<span class="tag">FREE · OPEN 24/7</span>','“Postcards From Christmas” runs through Jan 2.','Go early morning or late night to skip the crowds.'],'Bellagio via News 3 LV and FOX5, Nov 2026'),
item(3,2,'Ethel M Cactus Garden Lights', ['<span class="tag">HENDERSON · FROM 5 PM</span>','Thousands of lights on the cactus garden, nightly through Jan 3. Closed Christmas Day.','2 Cactus Garden Dr. Small entry fee may apply; check ethelm.com.'],'ethelm.com'),
item(4,3,'Snow indoors at Sam’s Town', ['<span class="tag">FREE · BOULDER HWY</span>','Mystic Falls Park: a 9-minute holiday laser show every hour, 4–10 PM.','Indoor snowfall nightly through New Year’s Day.'],'Sam’s Town via FOX5, Nov 2026'),
`<div class="num">✦</div><h2>Want next week’s list?</h2><div class="bar"></div>
<p>Follow for a new local list every Thursday: events, food spots and things worth doing.</p>
<p>Thinking about a move to Las Vegas or Henderson? juliancrider.com/?relocate</p>
<p class="src">Julián J. Crider, Realtor · Boeckle &amp; Co. · S.0177760</p>${foot(5)}`];
(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1080,height:1350}});
for(let i=0;i<slides.length;i++){require('fs').writeFileSync(`s${i}.html`,`<html><head><meta charset=utf-8><style>${F}</style></head><body>${slides[i]}</body></html>`);await pg.goto('file://'+process.cwd()+`/s${i}.html`,{waitUntil:'load'});await pg.evaluate(()=>document.fonts.ready);await pg.waitForTimeout(300);
await pg.screenshot({path:`twiv-1221-${i+1}.jpg`,type:'jpeg',quality:90});}await b.close();})();
