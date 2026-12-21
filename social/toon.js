// Cartoon-host explainers with an AI narrator (Dec 13 2026, Julián: "anime it with a cartoon character and add an AI voice").
// Usage: KOKORO_DIR=<model dir> node social/toon.js ep1 [voice]  ->  social/reels/estate-ep1-toon.mp4 (1080x1920, 30 fps, voice track)
// Host = an original cartoon drawn here (short fade, beard, black bomber jacket), lip-synced to the voice loudness.
// Voice = Kokoro (social/tts.py, Apache-2.0, free, not a clone of anyone's voice). Scripts: social/explainers/estate-series.md.
const {chromium} = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os'), {execFileSync} = require('child_process');
const ROOT = path.join(__dirname, '..'), FONTS = path.join(__dirname, 'fonts'), REELS = path.join(__dirname, 'reels');
const FPS = 30, LEAD = 0.25, GAP = 0.18, TAIL = 0.4;
const data = (f, t) => `data:${t};base64,` + fs.readFileSync(f).toString('base64');
const font = (n, f) => `@font-face{font-family:${n};src:url(${data(path.join(FONTS, f), 'font/ttf')});font-weight:100 900}`;
const SIGN = 'Julián J. Crider, Realtor® · Boeckle &amp; Co. · NV S.0177760';

// ---------- the host (SVG). Parts with ids are moved per frame by setFrame(). ----------
const SKIN = '#7b4a32', SKIN2 = '#5f3824', HAIR = '#151010', JACKET = '#1f1f23';
const HOST = `<svg id="host" viewBox="0 0 640 720" width="640" height="720" xmlns="http://www.w3.org/2000/svg">
 <defs><radialGradient id="fg" cx="45%" cy="38%" r="65%"><stop offset="0" stop-color="#8a5640"/><stop offset="1" stop-color="${SKIN}"/></radialGradient></defs>
 <g id="body">
  <path d="M70 720 C70 560 130 492 215 470 L280 500 L345 470 C430 492 490 560 490 720Z" fill="${JACKET}"/>
  <path d="M215 470 L280 500 L345 470 L332 720 L228 720Z" fill="#0d0d0e"/>
  <path d="M228 488 L236 720 M332 488 L324 720" stroke="#6b6b70" stroke-width="4"/>
  <path d="M205 466 C230 452 330 452 355 466 L345 478 C320 466 240 466 215 478Z" fill="#2c2c31"/>
  <rect x="236" y="395" width="88" height="82" rx="30" fill="${SKIN2}"/>
  <g id="arm">
   <path d="M440 520 C470 470 500 410 520 352" stroke="${JACKET}" stroke-width="74" stroke-linecap="round" fill="none"/>
   <path d="M521 352 L527 330" stroke="#2c2c31" stroke-width="80" stroke-linecap="butt"/>
   <g transform="translate(530 300)"><ellipse rx="40" ry="42" fill="${SKIN}"/>
    <rect x="-38" y="-86" width="19" height="58" rx="9.5" fill="${SKIN}" transform="rotate(-14 -28 -30)"/><rect x="-17" y="-96" width="19" height="64" rx="9.5" fill="${SKIN}" transform="rotate(-4 -8 -30)"/>
    <rect x="4" y="-94" width="19" height="62" rx="9.5" fill="${SKIN}" transform="rotate(6 13 -30)"/><rect x="24" y="-80" width="18" height="52" rx="9" fill="${SKIN}" transform="rotate(16 33 -30)"/>
    <rect x="-70" y="-14" width="44" height="20" rx="10" fill="${SKIN}" transform="rotate(-30 -30 -4)"/>
    <path d="M-20 10 C-6 20 12 20 24 10" stroke="${SKIN2}" stroke-width="5" fill="none" stroke-linecap="round"/></g>
  </g>
  <g id="head">
   <ellipse cx="160" cy="262" rx="26" ry="38" fill="${SKIN}"/><ellipse cx="400" cy="262" rx="26" ry="38" fill="${SKIN}"/>
   <circle cx="156" cy="298" r="6" fill="#e9e9ee"/><circle cx="404" cy="298" r="6" fill="#e9e9ee"/>
   <ellipse cx="280" cy="250" rx="122" ry="150" fill="url(#fg)"/>
   <path d="M156 244 C146 58 414 58 404 244 C396 204 376 172 280 168 C184 172 164 204 156 244Z" fill="#2b1e18"/>
   <path d="M168 196 C176 80 384 80 392 196 C370 170 330 158 280 157 C230 158 190 170 168 196Z" fill="${HAIR}"/>
   <path d="M164 262 C164 352 214 402 280 404 C346 402 396 352 396 262 C384 330 352 356 318 352 C300 378 260 378 242 352 C208 356 176 330 164 262Z" fill="#1d1411"/>
   <path d="M228 326 C252 312 308 312 332 326 C306 336 254 336 228 326Z" fill="#1d1411"/>
   <path d="M272 262 C266 290 262 298 280 302 C298 298 294 290 288 262" stroke="${SKIN2}" stroke-width="6" fill="none" stroke-linecap="round"/>
   <path d="M204 206 C220 196 246 196 258 204 M302 204 C314 196 340 196 356 206" stroke="#120c0a" stroke-width="11" fill="none" stroke-linecap="round" id="brows"/>
   <g id="eyes"><g id="eyeL" transform="translate(232 238)"><ellipse rx="22" ry="14" fill="#fff"/><circle r="10" fill="#1a0f0a"/><circle cx="4" cy="-4" r="3.5" fill="#fff"/></g>
    <g id="eyeR" transform="translate(328 238)"><ellipse rx="22" ry="14" fill="#fff"/><circle r="10" fill="#1a0f0a"/><circle cx="4" cy="-4" r="3.5" fill="#fff"/></g></g>
   <g id="mouth" transform="translate(280 342)"><ellipse id="mo" rx="28" ry="4" fill="#3b1512"/><rect id="teeth" x="-18" y="-6" width="36" height="7" rx="3" fill="#f4f1ea"/>
    <ellipse id="tongue" cx="0" cy="6" rx="14" ry="0" fill="#a8423b"/></g>
  </g>
 </g>
</svg>`;

// Per-frame motion: idle bob, head tilt, blinks, lip sync from the voice loudness, arm gesture at each phrase start.
const ANIM = `window.setFrame = (t, amp, cue) => {
  const q = s => document.getElementById(s);
  const bob = Math.sin(t * 2.1) * 5, tilt = Math.sin(t * 1.3) * 2.2 + amp * 2;
  q('body').setAttribute('transform', 'translate(0 ' + bob.toFixed(2) + ')');
  q('head').setAttribute('transform', 'rotate(' + tilt.toFixed(2) + ' 280 400)');
  const ph = (t % 3.7), blink = ph > 3.55 ? Math.max(.1, Math.abs(ph - 3.625) / .075) : 1;
  ['eyeL', 'eyeR'].forEach((e, i) => q(e).setAttribute('transform', 'translate(' + (i ? 328 : 232) + ' 238) scale(1 ' + blink.toFixed(2) + ')'));
  const o = Math.min(1, amp);
  q('mo').setAttribute('ry', (3 + o * 24).toFixed(1)); q('mo').setAttribute('rx', (28 - o * 6).toFixed(1));
  q('teeth').setAttribute('opacity', o > .15 ? 1 : 0); q('teeth').setAttribute('y', (-3 - o * 20).toFixed(1));
  q('tongue').setAttribute('ry', (o * 9).toFixed(1));
  q('brows').setAttribute('transform', 'translate(0 ' + (-o * 6).toFixed(1) + ')');
  const g = Math.max(0, 1 - cue / .6), wave = Math.sin(t * 3) * 3;
  q('arm').setAttribute('transform', 'rotate(' + (wave - 14 * g + 6).toFixed(2) + ' 440 520)');
};`;

const CSS = font('Anton', 'Anton-Regular.ttf') + font('Osw', 'Oswald.ttf') + font('Inter', 'Inter.ttf') + `
*{margin:0;padding:0;box-sizing:border-box}
body{width:1080px;height:1920px;background:radial-gradient(120% 70% at 30% 85%,#1d1d22 0,#0b0b0c 60%);color:#fff;overflow:hidden;font-family:Inter}
.sc{position:absolute;inset:0;animation:fade var(--d) linear both}
@keyframes fade{0%{opacity:0}4%{opacity:1}95%{opacity:1}100%{opacity:0}}
.kick{position:absolute;top:210px;left:80px;right:80px;display:flex;justify-content:space-between;font:500 26px Osw;letter-spacing:.3em;color:#8e8e93;text-transform:uppercase}
.kick b{color:#fff;font-weight:500}.kick i{font-style:normal;background:#b3262b;color:#fff;padding:6px 14px;letter-spacing:.2em}
.wrap{position:absolute;left:80px;right:100px;top:330px}
.up{opacity:0;animation:up .5s cubic-bezier(.2,.8,.2,1) both}
@keyframes up{from{opacity:0;transform:translateY(36px)}to{opacity:1;transform:none}}
.pop{opacity:0;animation:pop .45s cubic-bezier(.3,1.6,.5,1) both}
@keyframes pop{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:none}}
.h{font:400 124px/.95 Anton;text-transform:uppercase}.h2{font:400 96px/.98 Anton;text-transform:uppercase}
.red{color:#e0484d}.p{font:400 46px/1.34 Inter;color:#d1d1d6}.p b{color:#fff;font-weight:600}
.lab{font:500 28px Osw;letter-spacing:.28em;color:#8e8e93;text-transform:uppercase}
.bar{height:10px;background:#b3262b;width:0;animation:bar .6s ease-out both}@keyframes bar{to{width:240px}}
.photo{width:100%;height:290px;border-radius:28px;background-size:cover;background-position:center;margin-bottom:32px}
.strike{position:relative;display:inline-block}
.strike:after{content:'';position:absolute;left:-6px;top:52%;height:12px;background:#b3262b;width:0;animation:st .4s ease-out both;animation-delay:inherit}
@keyframes st{to{width:calc(100% + 12px)}}
.num{font:400 190px/1 Anton;color:#b3262b}
.row{display:flex;gap:30px;align-items:baseline;margin-bottom:56px}.row .k{font:400 74px/1 Anton;text-transform:uppercase;min-width:360px}
.foot{position:absolute;left:80px;right:100px;top:960px;font:500 22px/1.6 Osw;letter-spacing:.16em;color:#8e8e93;text-transform:uppercase}
.prog{position:absolute;top:170px;left:80px;right:80px;height:4px;background:#2c2c2e}.prog span{display:block;height:4px;background:#fff;width:0;animation:pg var(--T) linear both;animation-delay:var(--off)}
@keyframes pg{to{width:100%}}
#hostbox{position:absolute;left:10px;top:1070px;width:640px;height:720px}
.nohost #hostbox,.nohost .cap{display:none}
.falhost #hostbox{visibility:hidden}
.pfull{position:absolute;inset:0;background-size:cover;background-position:center;animation:kb var(--d) linear both}
@keyframes kb{from{transform:scale(1.02)}to{transform:scale(1.14)}}
.pshade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.55) 0,rgba(0,0,0,0) 22%,rgba(0,0,0,0) 48%,rgba(0,0,0,.88) 100%)}
.pwrap{position:absolute;left:80px;right:90px;bottom:330px}.pwrap .h{font-size:112px;text-shadow:0 4px 30px rgba(0,0,0,.5)}.pwrap .h2{font-size:72px;color:#f2f2f7}
.legal{position:absolute;left:80px;right:80px;bottom:150px;font:500 24px/1.5 Osw;letter-spacing:.14em;color:#d1d1d6;text-transform:uppercase}
.cap{position:absolute;left:600px;right:70px;top:1180px;font:600 34px/1.3 Inter;color:#fff;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);border-radius:26px;padding:22px 26px}
.cap:before{content:'';position:absolute;left:-16px;top:40px;border:16px solid transparent;border-right-color:rgba(255,255,255,.14);border-left:0}
`;

// Scenes: say = narrator lines (one per reveal); html(P) where P(k, extra) = style that reveals with line k.
// cap = short words in the host's speech bubble (optional, per line).
const EPISODES = {
  ep1: {
    kicker: 'Buy an estate · Ep 1', out: 'estate-ep1-toon',
    scenes: [
      {say: ['Stop buying houses.', 'Buy an estate.'], cap: ['Hey! 👋🏾', 'Trust me.'], html: P => `<div class="wrap">
        <div class="photo pop" ${P(0, 'background-image:url(PHOTO)', -.2)}></div>
        <div class="h up" ${P(0, '', .1)}>Stop buying houses.</div><div class="h up red" ${P(1, 'margin-top:16px')}>Buy an estate.</div></div>`},
      {say: ['A house is a property.', 'An estate is an asset in your long-term plan.'], html: P => `<div class="wrap" style="top:420px">
        <div class="row up" ${P(0)}><div class="k">A house</div><div class="p">is a property.</div></div>
        <div class="row up" ${P(1)}><div class="k red">An estate</div><div class="p"><b>is an asset</b> in your long-term plan.</div></div></div>`},
      {say: ["Most buyers ask, what's the price?", 'Ask a second question. Who should own it?'], cap: ['', 'Big one. 👀'], html: P => `<div class="wrap" style="top:400px">
        <div class="lab up" ${P(0)}>Most buyers ask one question</div>
        <div class="h2 up" ${P(0, 'margin-top:26px', .9)}><span class="strike" ${P(1, '', -.3)}>What's the price?</span></div>
        <div class="lab up" ${P(1, 'margin-top:90px')}>Ask a second one</div><div class="h2 up red" ${P(1, 'margin-top:26px', .8)}>Who should own it?</div></div>`},
      {say: ['Before you shop. Your name, a trust, or an L L C?', 'Decide that with your attorney and C P A, not at closing.'], html: P => `<div class="wrap">
        <div class="num pop" ${P(0)}>01</div><div class="h2 up" ${P(0, '', .2)}>Before you shop</div><div class="bar" ${P(0, 'margin:34px 0', .5)}></div>
        <div class="p up" ${P(0, '', 1.0)}>Your name, a <b>trust</b> or an <b>LLC</b>?</div>
        <div class="p up" ${P(1, 'margin-top:26px')}>Decide it with your attorney and CPA, <b>not at closing.</b></div></div>`},
      {say: ['In escrow, title the deed the way your plan says.', 'Your lender and insurance have to agree.'], html: P => `<div class="wrap">
        <div class="num pop" ${P(0)}>02</div><div class="h2 up" ${P(0, '', .2)}>During escrow</div><div class="bar" ${P(0, 'margin:34px 0', .5)}></div>
        <div class="p up" ${P(0, '', 1.0)}>The deed is titled <b>the way your plan says.</b></div>
        <div class="p up" ${P(1, 'margin-top:26px')}>Your lender and insurance <b>have to agree.</b></div></div>`},
      {say: ["After closing, move the home into the trust, if that's the plan.", 'Update your insurance. Review it every year.'], cap: ['', 'Every year. 📅'], html: P => `<div class="wrap">
        <div class="num pop" ${P(0)}>03</div><div class="h2 up" ${P(0, '', .2)}>After closing</div><div class="bar" ${P(0, 'margin:34px 0', .5)}></div>
        <div class="p up" ${P(0, '', 1.0)}>Move the home into the trust <b>if that's the plan.</b></div>
        <div class="p up" ${P(1, 'margin-top:26px')}>Update your insurance. <b>Review it every year.</b></div></div>`},
      {say: ['The price gets you the keys.', 'The plan decides what it becomes.'], html: P => `<div class="wrap" style="top:440px">
        <div class="h2 up" ${P(0)}>The price gets you the keys.</div>
        <div class="h2 up red" ${P(1, 'margin-top:56px')}>The plan decides what it becomes.</div></div>`},
      {say: ['Send this to someone buying their next home.', 'Next time: your name, a trust, or an L L C?'], cap: ['Send it! 📲', 'See you next time.'], end: 1.2, html: P => `<div class="wrap">
        <div class="lab up" ${P(0)}>Save this · send it to someone</div><div class="h2 up" ${P(0, 'margin-top:26px', .3)}>buying their next home.</div>
        <div class="bar" ${P(1, 'margin:44px 0', -.2)}></div><div class="p up" ${P(1)}>Next episode: <b>your name, a trust or an LLC?</b></div></div>
        <div class="foot up" ${P(1, '', 1.0)}>Not legal or tax advice. I bring in the attorney and CPA.<br>${SIGN}</div>`},
    ],
  },
  ep2: {
    kicker: 'Buy an estate · Ep 2', out: 'estate-ep2-toon',
    scenes: [
      {say: ['Putting your home in an L L C?', 'Watch this first.'], cap: ['Hold up. ✋🏾', ''], html: P => `<div class="wrap" style="top:420px">
        <div class="h up" ${P(0)}>Your home in an LLC?</div><div class="h up red" ${P(1, 'margin-top:30px')}>Watch this first.</div></div>`},
      {say: ['Three ways to hold the home you live in.', 'Your own name. A living trust. Or an L L C.'], html: P => `<div class="wrap" style="top:400px">
        <div class="lab up" ${P(0)}>Three ways to hold the home you live in</div>
        <div class="row up" ${P(1, 'margin-top:50px')}><div class="k red">01</div><div class="h2" style="font-size:80px">Your name</div></div>
        <div class="row up" ${P(1, '', .9)}><div class="k red">02</div><div class="h2" style="font-size:80px">Living trust</div></div>
        <div class="row up" ${P(1, '', 1.9)}><div class="k red">03</div><div class="h2" style="font-size:80px">LLC</div></div></div>`},
      {say: ['Myth: an L L C saves you taxes.', 'A single member L L C is usually ignored for federal income tax. By itself, no new deductions.'], cap: ['', 'Per the IRS. 📄'], html: P => `<div class="wrap">
        <div class="lab up" ${P(0)}>Myth</div><div class="h2 up" ${P(0, 'margin-top:24px', .3)}><span class="strike" ${P(1, '', -.2)}>An LLC saves you taxes.</span></div>
        <div class="bar" ${P(1, 'margin:40px 0', .2)}></div>
        <div class="p up" ${P(1, '', .4)}>A single-member LLC is usually <b>"disregarded" for federal income tax.</b> No new deductions by itself.</div>
        <div class="lab up" ${P(1, 'margin-top:30px;font-size:22px', 1.2)}>Source: IRS, single-member LLCs</div></div>`},
      {say: ['Most home loans are made to people, not companies.', 'Move a financed home into an L L C, and the lender can call the loan due.'], html: P => `<div class="wrap">
        <div class="num pop" ${P(0)}>!</div><div class="h2 up" ${P(0, '', .2)}>Your lender has a say</div><div class="bar" ${P(0, 'margin:34px 0', .5)}></div>
        <div class="p up" ${P(0, '', .9)}>Most home loans are made to <b>people, not companies.</b></div>
        <div class="p up" ${P(1, 'margin-top:26px')}>Move a financed home into an LLC and the lender <b>can call the loan due.</b></div></div>`},
      {say: ['A living trust is different.', 'Federal law protects that move from the due on sale clause, when you stay a beneficiary.'], cap: ['', 'Big difference.'], html: P => `<div class="wrap">
        <div class="h2 up red" ${P(0)}>A living trust is different.</div><div class="bar" ${P(0, 'margin:40px 0', .5)}></div>
        <div class="p up" ${P(1)}>Federal law protects that move from the <b>due-on-sale clause</b>, when you stay a beneficiary.</div>
        <div class="lab up" ${P(1, 'margin-top:30px;font-size:22px', 1.2)}>Source: 12 U.S.C. §1701j-3(d)(8)</div></div>`},
      {say: ['And your insurance has to match whoever owns it on paper.'], html: P => `<div class="wrap" style="top:440px">
        <div class="h2 up" ${P(0)}>Insurance follows</div><div class="h2 up red" ${P(0, '', .6)}>the owner on paper.</div></div>`},
      {say: ['For the home you live in, the real question is trust or not.', "And that's your attorney's call."], html: P => `<div class="wrap" style="top:420px">
        <div class="lab up" ${P(0)}>For the home you live in</div><div class="h2 up" ${P(0, 'margin-top:26px', .6)}>The real question:</div>
        <div class="h2 up red" ${P(0, '', 1.4)}>trust or not?</div><div class="p up" ${P(1, 'margin-top:40px')}>That's <b>your attorney's call.</b></div></div>`},
      {say: ['Send this to someone buying soon.', 'Next time: living trust versus land trust.'], cap: ['Send it! 📲', 'See you next time.'], end: 1.2, html: P => `<div class="wrap">
        <div class="lab up" ${P(0)}>Save this · send it to someone</div><div class="h2 up" ${P(0, 'margin-top:26px', .3)}>buying soon.</div>
        <div class="bar" ${P(1, 'margin:44px 0', -.2)}></div><div class="p up" ${P(1)}>Next episode: <b>living trust vs. land trust.</b></div></div>
        <div class="foot up" ${P(1, '', 1.0)}>Not legal or tax advice. I bring in the attorney and CPA.<br>${SIGN}</div>`},
    ],
  },
};
// Episodes 3-12 (Dec 13 2026, Julián: "make episode 3-12 now so they are ready to fire"). Built from 5 scene shapes.
// Each line is [spoken, on screen]. Facts: see social/explainers/estate-series.md (sources listed per episode).
const L = x => Array.isArray(x) ? x : [x, x];
const HOOK = (a, b, cap) => ({say: [L(a)[0], L(b)[0]], cap: cap || ['Hey! 👋🏾', ''], html: P => `<div class="wrap" style="top:270px">
  <div class="photo pop" ${P(0, 'background-image:url(PHOTO)', -.2)}></div>
  <div class="h up" ${P(0, '', .1)}>${L(a)[1]}</div><div class="h2 up red" ${P(1, 'margin-top:16px;font-size:86px')}>${L(b)[1]}</div></div>`});
const STEP = (n, title, a, b, cap) => ({say: [L(a)[0], L(b)[0]], cap: cap ? ['', cap] : undefined, html: P => `<div class="wrap">
  <div class="num pop" ${P(0)}>${n}</div><div class="h2 up" ${P(0, '', .2)}>${title}</div><div class="bar" ${P(0, 'margin:34px 0', .5)}></div>
  <div class="p up" ${P(0, '', 1.0)}>${L(a)[1]}</div><div class="p up" ${P(1, 'margin-top:26px')}>${L(b)[1]}</div></div>`});
const SRC = (scene, src) => Object.assign(scene, {html: (h => P => h(P).replace(/<\/div>$/, `<div class="lab up" ${P(1, 'margin-top:30px;font-size:22px', 1.2)}>Source: ${src}</div></div>`))(scene.html)});
const BIG = (a, b, cap) => ({say: [L(a)[0], L(b)[0]], cap: cap ? ['', cap] : undefined, html: P => `<div class="wrap" style="top:440px">
  <div class="h2 up" ${P(0)}>${L(a)[1]}</div><div class="h2 up red" ${P(1, 'margin-top:56px')}>${L(b)[1]}</div></div>`});
const END = (who, next, foot) => ({say: [`Send this to ${L(who)[0]}.`, L(next)[0]], cap: ['Send it! 📲', 'See you next time.'], end: 1.2, html: P => `<div class="wrap">
  <div class="lab up" ${P(0)}>Save this · send it to</div><div class="h2 up" ${P(0, 'margin-top:26px', .3)}>${L(who)[1]}</div>
  <div class="bar" ${P(1, 'margin:44px 0', -.2)}></div><div class="p up" ${P(1)}>${L(next)[1]}</div></div>
  <div class="foot up" ${P(1, '', 1.0)}>${foot || 'Not legal or tax advice. I bring in the attorney and CPA.'}<br>${SIGN}</div>`});
const EP = (n, scenes, kicker) => { EPISODES['ep' + n] = {kicker: kicker || 'Buy an estate · Ep ' + n, out: 'estate-ep' + n + '-toon', scenes}; };
EP(3, [
  HOOK('Two trusts. Same word.', 'Completely different jobs.'),
  STEP('01', 'Living trust', 'A revocable living trust says who manages your home, and who gets it later.', ['Set up and funded right, it can help your family skip probate.', 'Set up and funded right, it can help your family <b>skip probate.</b>']),
  STEP('02', 'Land trust', ['A land trust is mostly a way to hold title, often for privacy.', 'Mostly a way to <b>hold title</b>, often for privacy.'], ['The rules depend on the state, so ask a Nevada attorney if it fits.', 'Rules depend on the state. <b>Ask a Nevada attorney.</b>']),
  STEP('03', 'What it won\'t do', ["A revocable trust doesn't shield your home from your own creditors.", "A revocable trust <b>doesn't shield your home</b> from your own creditors."], ['You still control it, so it still counts as yours.', 'You still control it, so <b>it still counts as yours.</b>'], 'Good to know. 💡'),
  BIG('Know which job you\'re hiring the trust for.', 'Before you sign at closing.'),
  END(['the friend who said, just put it in a trust', 'the friend who said "just put it in a trust."'], ['Next time: does your umbrella policy cover your rental?', 'Next episode: <b>your umbrella policy.</b>']),
]);
EP(4, [
  HOOK('You have an umbrella policy.', 'It might not cover your rental.', ['Hey! 👋🏾', 'Hmm. 🤔']),
  STEP('01', 'What it does', ['An umbrella sits on top of your home and auto policies.', 'It sits <b>on top of</b> your home and auto policies.'], ['It adds liability coverage above their limits.', 'It adds <b>liability coverage</b> above their limits.']),
  STEP('02', 'Who\'s named', ['If an L L C owns the rental, a personal umbrella may not reach it.', 'If an <b>LLC owns the rental</b>, a personal umbrella may not reach it.'], ['The named insured on paper matters.', 'The <b>named insured</b> on paper matters.'], 'Paper matters. 📄'),
  SRC(STEP('03', 'The floor', ['Most umbrellas require certain limits on the policies underneath.', 'Umbrellas usually <b>require limits</b> on the policies underneath.'], ['Set them too low, and you can have a gap.', 'Too low, and <b>you can have a gap.</b>']), 'NAIC, umbrella insurance'),
  BIG('Coverage follows the paperwork.', 'Not the address.'),
  END(['your insurance broker before you buy', 'your insurance broker before you buy.'], ['Next time: rate buydown or price cut?', 'Next episode: <b>rate buydown or price cut?</b>'], 'Not insurance advice. Ask a licensed broker.'),
]);
EP(5, [
  HOOK(['The seller offers you twenty thousand dollars.', 'The seller offers you $20,000.'], 'Price cut or rate buydown?'),
  STEP('01', 'Price cut', ['A price cut lowers your loan amount.', 'It lowers your <b>loan amount.</b>'], ['Your payment drops a little, for the life of the loan.', 'Your payment drops a little, <b>for the life of the loan.</b>']),
  STEP('02', '2-1 buydown', ['A two one buydown lowers your rate for the first two years.', 'Lower rate for the <b>first two years.</b>'], ['Then the payment steps up to the full rate.', 'Then it <b>steps up</b> to the full rate.']),
  SRC(STEP('03', 'Points', ['Points lower your rate for the life of the loan.', 'Lower rate <b>for the life of the loan.</b>'], ['One point costs one percent of the loan amount.', 'One point = <b>1% of the loan amount.</b>']), 'CFPB, discount points'),
  STEP('04', 'Break-even', ['Break even is the cost, divided by your monthly savings.', 'Cost <b>÷ monthly savings</b> = months to break even.'], ['Keep the loan longer than that, and points can win.', 'Keep the loan longer than that, <b>points can win.</b>'], 'Math time. 🧮'),
  BIG(['Same twenty thousand dollars.', 'Same $20,000.'], 'Three different results.'),
  END(['someone writing an offer soon', 'someone writing an offer soon.'], ['Next time: the estate checklist.', 'Next episode: <b>the estate checklist.</b>'], 'Not a loan offer. Your lender runs your numbers.'),
]);
EP(6, [
  HOOK('Screenshot this.', 'Before you buy your next home.', ['Hey! 👋🏾', '📸']),
  STEP('01', 'Before you shop', ['Decide how it will be owned, with your attorney and C P A.', 'Decide <b>how it will be owned</b>, with your attorney and CPA.'], ['Get a pre-approval and insurance quote that fit that plan.', 'Pre-approval and insurance quote <b>that fit that plan.</b>']),
  STEP('02', 'During escrow', ['Confirm the vesting with title and your attorney.', 'Confirm the <b>vesting</b> with title and your attorney.'], ['The lender approves it, and insurance is in the right name.', 'Lender approves it. <b>Insurance in the right name.</b>']),
  STEP('03', 'After closing', ["Check the deed recorded right, and fund the trust if that's the plan.", "Deed recorded right. <b>Fund the trust</b> if that's the plan."], ['Save your records. Review insurance every year.', 'Save your records. <b>Review every year.</b>'], 'Every year. 📅'),
  BIG('One purchase. One plan.', 'A lifetime of owning it right.'),
  END(['someone buying this year', 'someone buying this year.'], ["Next time: Nevada's homestead protection.", "Next episode: <b>Nevada's homestead protection.</b>"]),
]);
EP(7, [
  HOOK('Nevada protects your home equity.', 'But only if you file one form.', ['Hey! 👋🏾', 'One form. 📄']),
  SRC(STEP('01', 'Homestead', ["Nevada's homestead exemption protects up to six hundred five thousand dollars of equity.", 'Protects up to <b>$605,000 of equity</b> in your home.'], ['That protection is from most general creditors.', 'From most <b>general creditors.</b>']), 'NRS 115.010'),
  STEP('02', 'The catch', ['It only helps once you record a declaration of homestead.', 'Only after you <b>record a Declaration of Homestead.</b>'], ["It's filed with the county recorder.", 'Filed with the <b>county recorder.</b>']),
  STEP('03', 'What it won\'t stop', ["It doesn't stop your mortgage, property taxes, or I R S liens.", "Not your <b>mortgage, property taxes or IRS liens.</b>"], ['Ask your attorney how it fits your plan.', 'Ask your attorney <b>how it fits your plan.</b>']),
  BIG('Closing gets you the keys.', 'One form protects the equity.'),
  END(['a Nevada homeowner', 'a Nevada homeowner.'], ["Next time: Nevada's property tax cap.", "Next episode: <b>Nevada's property tax cap.</b>"]),
]);
EP(8, [
  HOOK('Nevada caps your property tax.', 'But you have to claim it.'),
  STEP('01', 'What it caps', ['The cap limits how fast your tax bill can rise each year.', 'How fast your <b>tax bill</b> can rise each year.'], ["It doesn't freeze your taxes, or cap your home's value.", "It <b>doesn't freeze</b> your taxes or cap the value."]),
  SRC(STEP('02', '3% vs. 8%', ['For the home you live in, the cap is three percent.', 'Home you live in: <b>3% cap.</b>'], ['Rentals and second homes can rise up to eight percent.', 'Rentals and second homes: <b>up to 8%.</b>'], 'Big gap. 👀'), 'Clark County, tax abatement'),
  STEP('03', 'Claim it', ['After you close, make sure the county has it as your primary residence.', 'Make sure the county has it as your <b>primary residence.</b>'], ["Check your first tax bill. Don't assume.", "Check your first bill. <b>Don't assume.</b>"]),
  BIG('Same home.', 'Different cap.'),
  END(['someone moving to Vegas', 'someone moving to Vegas.'], ['Next time: no state income tax, and the catch.', 'Next episode: <b>no state income tax.</b>'], 'Not tax advice. Ask your CPA or the Clark County Assessor.'),
]);
EP(9, [
  HOOK('Moving to Nevada?', 'No state income tax.', ['Hey! 👋🏾', '🙌🏾']),
  SRC(STEP('01', 'The rule', ["Nevada's constitution doesn't allow a personal income tax.", "Nevada's constitution <b>doesn't allow</b> a personal income tax."], ["Your wages aren't taxed by the state.", "Your wages <b>aren't taxed by the state.</b>"]), 'Nevada Constitution, Art. 10 §1'),
  STEP('02', 'The catch', ['Your old state may still tax you, until you have really moved.', 'Your <b>old state</b> may still tax you until you really move.'], ['Ask your C P A how your old state decides you left.', 'Ask your CPA <b>how your old state decides</b> you left.'], 'Ask first. ☝🏾'.replace('☝🏾', '📋')),
  STEP('03', 'Your home here', ['Buying your home here can be part of showing you moved.', 'Your home here can be <b>part of showing you moved.</b>'], ['Your C P A can tell you what else counts.', 'Your CPA can tell you <b>what else counts.</b>']),
  BIG("Nevada doesn't tax your income.", 'Make sure you really left.'),
  END(['someone thinking about Nevada', 'someone thinking about Nevada.'], ["Next time: the title policy that protects you.", 'Next episode: <b>owner\'s title insurance.</b>'], 'Not tax advice. I bring in the CPA.'),
]);
EP(10, [
  HOOK(["Your lender's title policy", "Your lender's title policy"], "doesn't protect you.", ['Hey! 👋🏾', 'Wait, what? 😳']),
  SRC(STEP('01', "Lender's policy", ["Most lenders require a lender's title policy.", "Most lenders <b>require</b> a lender's policy."], ['It protects the amount they lend.', 'It protects <b>the amount they lend.</b>']), 'CFPB, title insurance'),
  STEP('02', "Owner's policy", ["An owner's policy is the one that protects you.", "An <b>owner's policy</b> is the one that protects you."], ['On your closing papers, it may say optional.', 'Your papers may say <b>"optional."</b>']),
  STEP('03', 'Before you skip it', ['Ask the title company what the owner\'s policy covers.', 'Ask title <b>what the owner\'s policy covers.</b>'], ['Then decide, before closing day.', 'Then decide, <b>before closing day.</b>']),
  BIG("The lender's policy protects their loan.", "The owner's policy protects you."),
  END(['someone in escrow', 'someone in escrow.'], ['Next time: one deed that can skip probate.', 'Next episode: <b>the deed upon death.</b>']),
]);
EP(11, [
  HOOK('One deed', 'can help your home skip probate.'),
  SRC(STEP('01', 'Deed upon death', ['Nevada lets you record a deed upon death.', 'Nevada lets you record a <b>deed upon death.</b>'], ['It passes your home to who you name, when you die.', 'It passes your home <b>to who you name</b>, at death.']), 'NRS 111.671–111.699'),
  STEP('02', 'You keep control', ['You still own the home, and you can revoke the deed.', 'You still own it. <b>You can revoke it.</b>'], ['A revocation has to be recorded before death.', 'A revocation must be <b>recorded before death.</b>']),
  STEP('03', 'The catch', ['Sell or transfer the home while you are alive, and that deed is void.', 'Sell or transfer it while alive: <b>the deed is void.</b>'], ['Ask your attorney if this, or a trust, fits better.', 'Ask your attorney: <b>this or a trust?</b>'], 'Ask first. 📋'),
  BIG('One recorded page.', 'Big difference for your family.'),
  END(['someone who owns a home in Nevada', 'a Nevada homeowner.'], ['Next time: the six papers every homeowner should keep.', 'Next episode: <b>your estate file.</b>']),
]);
EP(12, [
  HOOK('Six papers', 'every homeowner should keep.', ['Hey! 👋🏾', '📂']),
  STEP('1-2', 'Who owns it', ['Your recorded deed, and your owner\'s title policy.', 'Your <b>recorded deed</b> and <b>owner\'s title policy.</b>'], ['Proof of who owns it, and what title covers.', 'Proof of who owns it, and what\'s covered.']),
  STEP('3-4', 'What you did', ['Your closing disclosure, and your trust papers, if you have one.', 'Your <b>closing disclosure</b> and <b>trust papers.</b>'], ['What you paid, and who manages it later.', 'What you paid, and who manages it later.']),
  STEP('5-6', 'What\'s protected', ['Your homestead declaration, and your insurance declarations page.', 'Your <b>homestead declaration</b> and <b>insurance page.</b>'], ["What's protected, and what's covered.", "What's protected, and what's covered."], 'Keep these. 🗂️'),
  BIG('Keep them in one place.', 'Tell one person where they are.'),
  END(['someone buying soon. That\'s the series', 'someone buying soon.'], ['Questions? Book a call at julian crider dot com.', 'Questions? <b>juliancrider.com/?book</b>']),
]);

// Home videos (Dec 13, Julián: "I'm not the product, the home is the product"). Public = his/the team's own listings + new construction
// only. Input = social/homes/<slug>.json (photos the team owns, facts from the listing, 3 hooks); no cartoon host, full-bleed photos.
//   node social/toon.js home social/homes/<slug>.json A|B|C  → social/reels/home-<slug>-<a|b|c>.mp4
const PHOTO = (img, a, b) => ({say: [L(a)[0], L(b)[0]], html: P => `<div class="pfull" style="background-image:url(IMG{${img}})"></div><div class="pshade"></div>
  <div class="pwrap"><div class="h up" ${P(0)}>${L(a)[1]}</div><div class="h2 up" ${P(1, 'margin-top:22px')}>${L(b)[1]}</div></div>`});
function HOMEEP(file, variant) {
  const h = JSON.parse(fs.readFileSync(file, 'utf8')), dir = path.dirname(path.resolve(file)), v = String(variant || 'A').toUpperCase();
  const ph = i => path.resolve(dir, h.photos[i % h.photos.length]), hook = h.hooks[v] || h.hooks.A;
  const scenes = [PHOTO(ph(0), hook[0], hook[1]), PHOTO(ph(1), h.price, h.meta)]
    .concat((h.points || []).map((pt, i) => PHOTO(ph(i + 2), pt[0], pt[1])))
    .concat([PHOTO(ph((h.points || []).length + 2), ['Want to see it in person?', 'Want to see it?'], h.cta || ['Tap the link and book a tour.', 'juliancrider.com/?showing'])]);
  scenes[scenes.length - 1].end = 1.2;
  return {kicker: h.kicker || 'For sale', badge: h.badge || 'New', out: 'home-' + h.slug + '-' + v.toLowerCase(), scenes, noHost: true, legal: h.legal};
}

// Interest videos (Dec 13): matched to what each person is looking at (nurtureVideoFor in Code.gs). No names in these files.
EP(13, [
  HOOK("That online number", "isn't an appraisal.", ['Hey! 👋🏾', 'Hmm 🤔']),
  SRC(STEP('01', 'Online estimates', ['Online estimates come from a computer model.', 'Online estimates come from <b>a computer model.</b>'], ["Nobody walked through your home.", "Nobody <b>walked through your home.</b>"]), 'Zillow, "The Zestimate is not an appraisal"'),
  STEP('02', 'Your equity', ['Your equity is what the home is worth, minus what you still owe.', 'Equity = <b>what it is worth</b> minus <b>what you owe.</b>'], ['So the worth part matters.', 'So the <b>worth part</b> matters.']),
  STEP('03', 'The real number', ['Recent sales of homes like yours, nearby, tell the real story.', '<b>Recent sales</b> of homes like yours tell the real story.'], ['Ask for those. They are called comps.', 'Ask for those. They are called <b>comps.</b>'], 'Ask for comps. 📊'),
  BIG('Worth minus what you owe is your equity.', 'Comps beat the online guess.'),
  END(['someone who owns a home', 'someone who owns a home.'], ['Want your comps? Just reply to my text.', 'Want your comps? <b>Just reply.</b>']),
], 'Your home · Equity');
EP(14, [
  HOOK('The highest list price', "isn't always the best one.", ['Hey! 👋🏾', 'Wait, what? 😳']),
  SRC(STEP('01', 'The appraisal', ['If your buyer gets a loan, the lender usually orders an appraisal.', 'Buyer has a loan? The lender <b>orders an appraisal.</b>'], ['The loan is based on that number.', 'The loan is based on <b>that number.</b>']), 'CFPB, home appraisals'),
  STEP('02', 'The gap', ['If the appraisal comes in under the price, the buyer may need more cash.', 'Appraisal under the price? Buyer may need <b>more cash.</b>'], ['Or they ask you to lower the price.', 'Or they ask you to <b>lower the price.</b>']),
  STEP('03', 'The plan', ['Price it from recent sales nearby.', 'Price it from <b>recent sales nearby.</b>'], ['And pick a date to review if showings are slow.', 'Pick a <b>review date</b> if showings are slow.'], 'Have a plan. 📋'),
  BIG('Buyers agree to the price.', 'Lenders lend on the appraisal.'),
  END(['someone thinking about selling', 'someone thinking about selling.'], ['Want the two numbers for your home? Reply to my text.', 'Want <b>your two numbers?</b> Just reply.']),
], 'Selling · Pricing');
EP(15, [
  HOOK('Touring a new build?', 'Bring your agent the first time.', ['Hey! 👋🏾', '🏗️']),
  STEP('01', 'The first visit', ['Many builders only work with your agent if the agent comes on your first visit.', 'Many builders want your agent <b>on your first visit.</b>'], ["Check each builder's rule before you go.", "Check <b>each builder's rule</b> before you go."], 'Check first. ☎️'),
  STEP('02', 'Who works for who', ['The sales office works for the builder.', 'The sales office works <b>for the builder.</b>'], ['Your agent works for you.', 'Your agent works <b>for you.</b>']),
  STEP('03', 'The contract', ['Builder contracts are written by the builder.', 'Builder contracts are <b>written by the builder.</b>'], ['Have someone on your side read it with you.', 'Have someone <b>on your side</b> read it.']),
  BIG("The model home is the builder's.", 'Your agent is yours.'),
  END(['someone looking at new homes', 'someone looking at new homes.'], ['Want me there on your first visit? Reply to my text.', 'Want me there? <b>Just reply.</b>']),
], 'New construction');
EP(16, [
  HOOK('Just moved to Nevada?', 'You have 30 days.', ['Hey! 👋🏾', '⏰']),
  SRC(STEP('01', "Driver's license", ["New residents have 30 days to get a Nevada driver's license.", "<b>30 days</b> to get a Nevada driver's license."], ['It starts when you become a resident.', 'It starts when you <b>become a resident.</b>']), 'Nevada DMV, new residents'),
  STEP('02', 'Your car', ['Your car needs Nevada registration within 30 days too.', 'Your car: <b>Nevada registration</b> in 30 days too.'], ['Bring your title or registration from home.', 'Bring your <b>title or registration.</b>']),
  STEP('03', 'Your home', ['If you buy, ask about the homestead filing and the property tax cap.', 'Buying? Ask about <b>homestead</b> and the <b>tax cap.</b>'], ['I made short videos on both.', 'I made <b>short videos</b> on both.']),
  BIG('Thirty days for your license and your car.', 'Put it on the calendar.'),
  END(['someone moving to Nevada', 'someone moving to Nevada.'], ['Questions about the move? Reply to my text.', 'Questions about the move? <b>Just reply.</b>']),
], 'Moving to Nevada');

EP(17, [
  HOOK(['A two point four million dollar home.', 'A $2.4M home.'], 'Who should own it?', ['Hey! 👋🏾', '🤔']),
  SRC(STEP('01', 'Living trust', ['A living trust can keep the home out of probate.', 'It can keep the home <b>out of probate.</b>'], ["And the lender can't call your loan just for moving it in.", "The lender <b>can't call the loan</b> just for moving it in."]), 'Garn-St Germain, 12 U.S.C. 1701j-3(d)(8)'),
  STEP('02', 'LLC', ['An L L C is for rentals, not usually the home you live in.', 'For <b>rentals</b>, not usually the home you live in.'], ["That loan protection doesn't cover L L Cs.", "That loan protection <b>doesn't cover LLCs.</b>"]),
  SRC(STEP('03', 'Homestead', ['Nevada protects up to six hundred five thousand dollars of equity in your home.', 'Up to <b>$605,000</b> of equity in your home.'], ['Once you record a Declaration of Homestead.', 'Once you <b>record the Declaration.</b>']), 'NRS 115.010'),
  SRC(STEP('04', 'Insurance trust', ['A trust can own your life insurance.', 'A trust can <b>own your life insurance.</b>'], ['The payout can pay off the mortgage, if the trust says so.', 'The payout can <b>pay off the mortgage.</b>'], 'Big one. 👀'), '26 U.S.C. 2042'),
  BIG('Four pieces.', 'One plan.'),
  END(['the friend buying their forever home', 'the friend buying their forever home.'], ['Your estate attorney, tax attorney and insurance broker build it. I find the home.', 'Your attorneys and broker build it. <b>I find the home.</b>'], 'Not legal, tax or insurance advice.'),
], 'Who should own it');

// Trial-test versions of Ep 1 (3 trials at once): same video, a different opening hook.
EPISODES.ep1b = Object.assign({}, EPISODES.ep1, {out: 'estate-ep1-toon-b', scenes: [
  {say: ['Your house is not your estate.', "Here's the difference."], cap: ['Hey! 👋🏾', ''], html: P => `<div class="wrap">
    <div class="photo pop" ${P(0, 'background-image:url(PHOTO)', -.2)}></div>
    <div class="h up" ${P(0, '', .1)}>Your house is not your estate.</div><div class="h2 up red" ${P(1, 'margin-top:20px')}>Here's the difference.</div></div>`},
].concat(EPISODES.ep1.scenes.slice(1))});
EPISODES.ep1c = Object.assign({}, EPISODES.ep1, {out: 'estate-ep1-toon-c', scenes: [
  {say: ['Who should own your next home?', 'Most buyers never ask.'], cap: ['Hey! 👋🏾', '🤔'], html: P => `<div class="wrap">
    <div class="photo pop" ${P(0, 'background-image:url(PHOTO)', -.2)}></div>
    <div class="h up" ${P(0, '', .1)}>Who should own your next home?</div><div class="h2 up red" ${P(1, 'margin-top:20px')}>Most buyers never ask.</div></div>`},
].concat(EPISODES.ep1.scenes.slice(1))});

module.exports = {HOST, ANIM};
if (require.main === module) (async () => {
  const key = process.argv[2] || 'ep1', home = key === 'home';
  const voice = home ? (process.argv[5] || 'am_michael') : (process.argv[3] || 'am_michael'), ep = home ? HOMEEP(process.argv[3], process.argv[4]) : EPISODES[key];
  if (!ep) throw new Error('no episode ' + key);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'toon-'));
  // 1) voice: one wav per line
  const lines = ep.scenes.flatMap(s => s.say);
  fs.writeFileSync(path.join(tmp, 'lines.json'), JSON.stringify(lines));
  execFileSync('python3', [path.join(__dirname, 'tts.py'), path.join(tmp, 'lines.json'), path.join(tmp, 'v'), voice, '1.12'], {stdio: 'inherit'});
  const {durations} = JSON.parse(fs.readFileSync(path.join(tmp, 'v', 'durations.json')));
  // 2) timeline: each line starts after the previous one + a short pause
  let li = 0, t0 = 0; const place = [];
  for (const s of ep.scenes) {
    s.start = t0; s.at = []; let c = LEAD;
    for (let k = 0; k < s.say.length; k++) { s.at.push(c); place.push([li, t0 + c]); c += durations[li++] + GAP; }
    s.dur = c - GAP + TAIL + (s.end || 0); t0 += s.dur;
  }
  const T = t0, N = Math.round(T * FPS);
  // 3) mix the voice track + loudness per frame (drives the mouth)
  fs.writeFileSync(path.join(tmp, 'place.json'), JSON.stringify({place, T, fps: FPS}));
  execFileSync('python3', ['-c', `
import json,sys,numpy as np,soundfile as sf
d=sys.argv[1];p=json.load(open(d+'/place.json'));sr=24000;out=np.zeros(int((p['T']+.5)*sr),dtype=np.float32)
for i,t in p['place']:
  a,sr=sf.read(d+'/v/%03d.wav'%i,dtype='float32');s=int(t*sr);out[s:s+len(a)]+=a[:len(out)-s]
sf.write(d+'/voice.wav',out,sr)
hop=sr//p['fps'];env=[float(np.sqrt(np.mean(out[i*hop:(i+1)*hop]**2))) for i in range(int(p['T']*p['fps'])+2)]
m=np.percentile([e for e in env if e>0] or [1],95) or 1;env=[min(1,e/m) for e in env]
sm=[];v=0
for e in env: v=v*.35+e*.65 if e>v else v*.55+e*.45; sm.append(round(v,3))
json.dump(sm,open(d+'/env.json','w'))`, tmp]);
  const env = JSON.parse(fs.readFileSync(path.join(tmp, 'env.json')));
  // 3b) FAL_HOST=<pose png>: his character-sheet host, lip-synced on fal.ai (social/falhost.py), replaces the drawn host
  const falPose = process.env.FAL_HOST && !ep.noHost ? path.resolve(process.env.FAL_HOST) : '';
  // EXPORT_VOICE=<wav>: save this episode's narration and stop (to lip-sync it for free on Kaggle with InfiniteTalk, social/kaggle/)
  if (process.env.EXPORT_VOICE) { fs.copyFileSync(path.join(tmp, 'voice.wav'), path.resolve(process.env.EXPORT_VOICE)); console.log('voice saved: ' + process.env.EXPORT_VOICE); fs.rmSync(tmp, {recursive: true, force: true}); return; }
  if (falPose && process.env.HOST_CLIP) {
    // HOST_CLIP=<mp4>: a host video already made elsewhere (Kaggle/InfiniteTalk, $0) for this exact narration
    fs.copyFileSync(path.resolve(process.env.HOST_CLIP), path.join(tmp, 'host.mp4'));
    execFileSync('python3', ['-c', `
from PIL import Image, ImageDraw, ImageFilter
m=Image.new('L',(640,720),0);ImageDraw.Draw(m).rounded_rectangle((40,30,600,720+80),radius=60,fill=255)
m.filter(ImageFilter.GaussianBlur(28)).save(__import__('sys').argv[1])`, path.join(tmp, 'mask.png')]);
  } else if (falPose) {
    // FREE_HOST=1: free local Wav2Lip (social/lipsync_free.py, $0, mouth only) instead of paid Kling on fal
    execFileSync('python3', process.env.FREE_HOST ? [path.join(__dirname, 'lipsync_free.py'), falPose, path.join(tmp, 'voice.wav'), path.join(tmp, 'host.mp4')]
      : [path.join(__dirname, 'falhost.py'), 'avatar', falPose, path.join(tmp, 'voice.wav'), path.join(tmp, 'host.mp4')], {stdio: 'inherit'});
    execFileSync('python3', ['-c', `
from PIL import Image, ImageDraw, ImageFilter
m=Image.new('L',(640,720),0);ImageDraw.Draw(m).rounded_rectangle((40,30,600,720+80),radius=60,fill=255)
m.filter(ImageFilter.GaussianBlur(28)).save(__import__('sys').argv[1])`, path.join(tmp, 'mask.png')]);
  }
  // FAL_ONLY=1: stop after the fal clip is cached, so many episodes can wait on Kling at once (then render them one by one, instantly from cache)
  if (process.env.FAL_ONLY) { console.log('fal cached: ' + ep.out); fs.rmSync(tmp, {recursive: true, force: true}); return; }
  // 4) frames
  const b = await chromium.launch(), pg = await b.newPage({viewport: {width: 1080, height: 1920}});
  let n = 0;
  for (const s of ep.scenes) {
    const P = (k, extra = '', dt = 0) => `style="animation-delay:${Math.max(0, s.at[k] + dt).toFixed(2)}s;${extra}"`;
    let html = s.html(P);
    html = html.replace('PHOTO', () => data(path.join(ROOT, 'img/p/estate-5dfdd2.jpg'), 'image/jpeg'))
      .replace(/IMG\{([^}]+)\}/g, (m, f) => data(f, /\.png$/i.test(f) ? 'image/png' : 'image/jpeg'));
    const caps = (s.cap || []).map((c, k) => c ? `<div class="cap pop" style="animation-delay:${s.at[k].toFixed(2)}s;--k:${k}" data-k="${k}">${c}</div>` : '').join('');
    await pg.setContent(`<html><head><style>${CSS}</style></head><body class="${ep.noHost ? 'nohost' : falPose ? 'falhost' : ''}"><div class="sc" style="--d:${s.dur}s">${html}${caps}</div>
      <div class="prog" style="--T:${T}s;--off:-${s.start}s"><span></span></div>
      <div class="kick"><b>${ep.kicker}</b><i>${ep.badge || 'Save this'}</i></div><div id="hostbox">${HOST}</div>${ep.legal ? `<div class="legal">${ep.legal}</div>` : ''}
      <script>${ANIM}</script></body></html>`);
    await pg.evaluate(() => document.fonts.ready);
    const frames = Math.round(s.dur * FPS);
    for (let f = 0; f < frames; f++) {
      const t = f / FPS, gt = s.start + t, amp = env[Math.min(env.length - 1, Math.round(gt * FPS))] || 0;
      const cue = Math.min(...s.at.map(a => t >= a ? t - a : 99));
      await pg.evaluate(([ms, gt, amp, cue, at]) => {
        document.getAnimations().forEach(a => { a.pause(); a.currentTime = ms; });
        // only the newest speech bubble shows
        const caps = [...document.querySelectorAll('.cap')]; let last = -1;
        caps.forEach(c => { if (ms / 1000 >= at[+c.dataset.k]) last = Math.max(last, +c.dataset.k); });
        caps.forEach(c => c.style.visibility = +c.dataset.k === last ? 'visible' : 'hidden');
        window.setFrame(gt, amp, cue);
      }, [t * 1000, gt, amp, cue, s.at]);
      await pg.screenshot({path: path.join(tmp, 'f' + String(n++).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 93});
    }
  }
  await b.close();
  const out = path.join(REELS, ep.out + '.mp4');
  const hostIn = falPose ? ['-i', path.join(tmp, 'host.mp4'), '-loop', '1', '-i', path.join(tmp, 'mask.png'), '-filter_complex',
    `[2:v]scale=640:720:force_original_aspect_ratio=increase,crop=640:720,fps=${FPS},format=rgba[h];[3:v]format=gray[m];[h][m]alphamerge[hm];[0:v][hm]overlay=10:1070:eof_action=pass:shortest=0[v]`,
    '-map', '[v]', '-map', '1:a'] : [];
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(tmp, 'f%05d.jpg'), '-i', path.join(tmp, 'voice.wav'), ...hostIn,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-af', 'loudnorm=I=-14:TP=-1.5', '-shortest', '-movflags', '+faststart', out]);
  fs.rmSync(tmp, {recursive: true});
  console.log(`${out}: ${n} frames, ${T.toFixed(1)} s, voice ${voice}${falPose ? ', fal host ' + path.basename(falPose) : ''}`);
})();
