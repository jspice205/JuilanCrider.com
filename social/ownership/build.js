const { chromium } = require('playwright');
const R = '/home/user/JuilanCrider.com';
const F = `@font-face{font-family:C;src:url(file://${R}/social/fonts/Cormorant.ttf)}
@font-face{font-family:CI;src:url(file://${R}/social/fonts/Cormorant-Italic.ttf)}
@font-face{font-family:I;src:url(file://${R}/social/fonts/Inter.ttf)}
@font-face{font-family:O;src:url(file://${R}/social/fonts/Oswald.ttf)}
*{margin:0;box-sizing:border-box}body{width:1080px;height:1350px;position:relative;overflow:hidden;display:flow-root;background:#ebe7e1;font-family:I;color:#111}
.foot{position:absolute;left:70px;right:72px;bottom:62px;display:flex;justify-content:space-between;font-family:O;letter-spacing:6px;color:#777;font-size:26px}
.num{font-family:CI;font-size:150px;line-height:1;margin:130px 70px 0}
h2{font-family:C;font-weight:600;font-size:74px;line-height:1.05;margin:30px 70px 0}
.bar{width:90px;height:4px;background:#c0392b;margin:40px 70px}
p{font-size:38px;line-height:1.45;color:#333;margin:0 70px 22px}
.tag{display:inline-block;font-family:O;letter-spacing:5px;font-size:26px;color:#c0392b}.src{position:absolute;left:0;bottom:130px;font-size:22px!important;color:#888!important}`;
const total = 7, foot = n => `<div class="foot"><span>JULIÁN J. CRIDER</span><span>0${n} / 0${total}</span></div>`;
const item = (n, k, tag, title, lines, src) => `<div class="num">0${k}</div><h2>${title}</h2><div class="bar"></div><p><span class="tag">${tag}</span></p>${lines.map(l=>`<p>${l}</p>`).join('')}
<p class="src">Source: ${src}</p>${foot(n)}`;
const slides = [
`<img src="file://${R}/img/p/estate-5dfdd2.jpg" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:62% 50%">
<div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.35) 0%,rgba(0,0,0,.05) 32%,rgba(0,0,0,.85) 100%)"></div>
<div style="position:absolute;left:70px;top:66px;border:2px solid #fff;color:#fff;font-family:O;letter-spacing:7px;font-size:26px;padding:14px 18px">OWNERSHIP · PART 1</div>
<div style="position:absolute;left:70px;bottom:385px;width:90px;height:4px;background:#c0392b"></div>
<div style="position:absolute;left:70px;right:70px;bottom:150px;color:#fff;font-family:C;font-weight:600;font-size:104px;line-height:.98">A $2.4M home.<br><span style="font-family:CI;font-weight:400">Who should own it?</span></div>
<div style="position:absolute;left:70px;bottom:70px;color:#eee;font-family:O;letter-spacing:6px;font-size:26px">5 PIECES WEALTHY FAMILIES LINE UP</div>
<div style="position:absolute;right:30px;top:30px;color:#ddd;font-size:18px">Illustration</div>`,
item(2,1,'THE DEED','A living trust', ['A revocable living trust can keep the home out of probate. You stay in control while you’re alive.','Federal law says the lender can’t call your loan just because you move the home you live in into a living trust you benefit from.'],'12 U.S.C. §1701j-3(d)(8) (Garn-St Germain Act)'),
item(3,2,'THE RENTALS','An LLC, not usually the home you live in', ['That federal protection covers living trusts, not LLCs. Deeding a mortgaged home to an LLC can let the lender call the loan.','It can also change your title insurance and homeowners coverage. Ask before the deed is recorded.'],'12 U.S.C. §1701j-3(d)(8)'),
item(4,3,'THE SHIELD','Nevada homestead', ['Nevada protects up to $605,000 of equity in your primary home from most creditors.','It only works once a Declaration of Homestead is recorded with the county.'],'NRS 115.010'),
item(5,4,'THE MONEY','A trust that owns the life insurance', ['An irrevocable life insurance trust (ILIT) owns the policy. When you pass, the payout goes to the trust, and the trustee can use it to pay off the mortgage if the trust says so.','If you keep control of the policy, the payout can count in your taxable estate. That’s why the trust owns it, not you.'],'26 U.S.C. §2042'),
item(6,5,'THE CUSHION','Umbrella insurance', ['Extra liability coverage that sits on top of your home and auto policies.','Coverage follows the paperwork: if a rental is in an LLC, ask whether your umbrella still covers it.'],'NAIC, umbrella insurance'),
`<div class="num">✦</div><h2>One plan, not five pieces</h2><div class="bar"></div>
<p>Every family is different. The order matters, and some pieces don’t fit some homes.</p>
<p>Your team: an estate attorney, a tax attorney, an insurance broker, and me for the home.</p>
<p>Save this for your next purchase. Questions? <span style="white-space:nowrap">juliancrider.com/?book</span></p>
<p class="src">Not legal, tax or insurance advice. Julián J. Crider, Realtor · Boeckle &amp; Co. · S.0177760</p>${foot(7)}`];
(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1080,height:1350}});
for(let i=0;i<slides.length;i++){require('fs').writeFileSync(`s${i}.html`,`<html><head><meta charset=utf-8><style>${F}</style></head><body>${slides[i]}</body></html>`);await pg.goto('file://'+process.cwd()+`/s${i}.html`,{waitUntil:'load'});await pg.evaluate(()=>document.fonts.ready);await pg.waitForTimeout(300);
await pg.screenshot({path:`own-${i+1}.jpg`,type:'jpeg',quality:90});}await b.close();})();
