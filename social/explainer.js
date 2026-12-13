// "Buy an estate, not a house" animated explainers (Dec 13 2026, Julián's phase-three series).
// Usage: node social/explainer.js ep1  ->  social/reels/estate-ep1.mp4 (1080x1920, 30 fps, no audio;
//   Instagram music is picked in Metricool; TikTok/YouTube versions get a licensed song mixed in, see VIDEO_CHECKLIST.md).
// Scripts for every episode: social/explainers/estate-series.md. Facts only; every legal/tax/insurance point
// sends the viewer to their attorney, CPA or insurance broker (Julián is a Realtor, not their advisor).
const {chromium} = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os'), {execFileSync} = require('child_process');
const ROOT = path.join(__dirname, '..'), FONTS = path.join(__dirname, 'fonts'), REELS = path.join(__dirname, 'reels');
const FPS = 30;
const data = (f, t) => `data:${t};base64,` + fs.readFileSync(f).toString('base64');
const font = (n, f) => `@font-face{font-family:${n};src:url(${data(path.join(FONTS, f), 'font/ttf')});font-weight:100 900}`;
const SIGN = 'Julián J. Crider, Realtor® · Boeckle &amp; Co. · NV S.0177760';

const CSS = font('Anton', 'Anton-Regular.ttf') + font('Osw', 'Oswald.ttf') + font('Inter', 'Inter.ttf') + `
*{margin:0;padding:0;box-sizing:border-box}
body{width:1080px;height:1920px;background:#0b0b0c;color:#fff;overflow:hidden;font-family:Inter}
.sc{position:absolute;inset:0;animation:fade var(--d) linear both}
@keyframes fade{0%{opacity:0}5%{opacity:1}94%{opacity:1}100%{opacity:0}}
.kick{position:absolute;top:210px;left:80px;right:80px;display:flex;justify-content:space-between;font:500 26px Osw;letter-spacing:.3em;color:#8e8e93;text-transform:uppercase}
.kick b{color:#fff;font-weight:500}.kick i{font-style:normal;background:#b3262b;color:#fff;padding:6px 14px;letter-spacing:.2em}
.wrap{position:absolute;left:80px;right:110px;top:470px}
.up{opacity:0;animation:up .55s cubic-bezier(.2,.8,.2,1) both}
@keyframes up{from{opacity:0;transform:translateY(40px)}to{opacity:1;transform:none}}
.h{font:400 132px/.95 Anton;text-transform:uppercase;letter-spacing:.005em}
.h2{font:400 104px/.98 Anton;text-transform:uppercase}
.red{color:#e0484d}
.p{font:400 52px/1.36 Inter;color:#d1d1d6}
.p b{color:#fff;font-weight:600}
.lab{font:500 30px Osw;letter-spacing:.28em;color:#8e8e93;text-transform:uppercase}
.bar{height:10px;background:#b3262b;width:0;animation:bar .6s ease-out both}
@keyframes bar{to{width:260px}}
.photo{position:absolute;top:300px;left:60px;right:60px;height:640px;border-radius:28px;background-size:cover;background-position:center;animation:kb var(--d) linear both}
@keyframes kb{from{transform:scale(1.0)}to{transform:scale(1.06)}}
.photo:after{content:'';position:absolute;inset:0;border-radius:28px;background:linear-gradient(180deg,rgba(0,0,0,0) 45%,rgba(11,11,12,.85))}
.strike{position:relative;display:inline-block}
.strike:after{content:'';position:absolute;left:-6px;top:52%;height:12px;background:#b3262b;width:0;animation:st .4s ease-out both;animation-delay:inherit}
@keyframes st{to{width:calc(100% + 12px)}}
.num{font:400 230px/1 Anton;color:#b3262b}
.row{display:flex;gap:34px;align-items:baseline;margin-bottom:70px}
.row .k{font:400 78px/1 Anton;text-transform:uppercase;min-width:380px}
.foot{position:absolute;left:80px;right:110px;bottom:330px;font:500 24px/1.6 Osw;letter-spacing:.16em;color:#8e8e93;text-transform:uppercase}
.prog{position:absolute;top:170px;left:80px;right:80px;height:4px;background:#2c2c2e}
.prog span{display:block;height:4px;background:#fff;width:0;animation:pg var(--T) linear both;animation-delay:var(--off)}
@keyframes pg{to{width:100%}}
`;

const d = (s, x = '') => `style="animation-delay:${s}s;${x}"`;
const EPISODES = {
  ep1: {
    kicker: 'Buy an estate · Ep 1',
    scenes: [
      [3.6, `<div class="photo" style="background-image:url(${data(path.join(ROOT, 'img/p/estate-5dfdd2.jpg'), 'image/jpeg')})"></div>
        <div class="wrap" style="top:1000px"><div class="h up" ${d(.1)}>Stop buying</div><div class="h up" ${d(.35)}>houses.</div>
        <div class="h up red" ${d(1.3, 'margin-top:20px')}>Buy an estate.</div></div>`],
      [4.2, `<div class="wrap"><div class="row up" ${d(.1)}><div class="k">A house</div><div class="p">is a property.</div></div>
        <div class="row up" ${d(1.4)}><div class="k red">An estate</div><div class="p"><b>is an asset</b> in your long-term plan.</div></div>
        <div class="bar" style="animation-delay:2.2s"></div>
        <div class="p up" ${d(2.4, 'margin-top:50px')}>Same front door. Very different questions.</div></div>`],
      [4.2, `<div class="wrap"><div class="lab up" ${d(.1)}>Most buyers ask one question</div>
        <div class="h2 up" ${d(.4, 'margin-top:30px')}><span class="strike" style="animation-delay:1.5s">What's the price?</span></div>
        <div class="lab up" ${d(2.0, 'margin-top:110px')}>Ask a second one</div>
        <div class="h2 up red" ${d(2.3, 'margin-top:30px')}>Who should own it?</div></div>`],
      [4.6, `<div class="wrap"><div class="num up" ${d(.05)}>01</div><div class="h2 up" ${d(.3)}>Before you shop</div><div class="bar" style="animation-delay:.6s;margin:40px 0"></div>
        <div class="p up" ${d(.9)}>Your name, a <b>trust</b> or an <b>LLC</b>?</div>
        <div class="p up" ${d(1.9, 'margin-top:30px')}>Decide it with your attorney and CPA, <b>not at the closing table.</b></div></div>`],
      [4.6, `<div class="wrap"><div class="num up" ${d(.05)}>02</div><div class="h2 up" ${d(.3)}>During escrow</div><div class="bar" style="animation-delay:.6s;margin:40px 0"></div>
        <div class="p up" ${d(.9)}>Make sure the deed is titled <b>the way your plan says.</b></div>
        <div class="p up" ${d(2.0, 'margin-top:30px')}>Your lender and your insurance <b>have to agree with it too.</b></div></div>`],
      [4.4, `<div class="wrap"><div class="num up" ${d(.05)}>03</div><div class="h2 up" ${d(.3)}>After closing</div><div class="bar" style="animation-delay:.6s;margin:40px 0"></div>
        <div class="p up" ${d(.9)}>Move the home into the trust <b>if that's the plan.</b></div>
        <div class="p up" ${d(1.8, 'margin-top:30px')}>Update your insurance. <b>Review it every year.</b></div></div>`],
      [4.0, `<div class="wrap" style="top:620px"><div class="h2 up" ${d(.1)}>The price gets you</div><div class="h2 up" ${d(.35)}>the keys.</div>
        <div class="h2 up red" ${d(1.5, 'margin-top:60px')}>The plan decides</div><div class="h2 up red" ${d(1.75)}>what it becomes.</div></div>`],
      [4.6, `<div class="wrap"><div class="lab up" ${d(.1)}>Save this · send it to someone</div><div class="h2 up" ${d(.3, 'margin-top:30px')}>buying their next home.</div>
        <div class="bar" style="animation-delay:.9s;margin:50px 0"></div>
        <div class="p up" ${d(1.2)}>Next episode: <b>your name, a trust or an LLC?</b></div></div>
        <div class="foot up" ${d(1.6)}>Not legal or tax advice. I bring in the attorney and CPA.<br>${SIGN}</div>`],
    ],
  },
};

(async () => {
  const key = process.argv[2] || 'ep1', ep = EPISODES[key];
  if (!ep) throw new Error('no episode ' + key);
  const T = ep.scenes.reduce((s, x) => s + x[0], 0);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'expl-'));
  const b = await chromium.launch(), p = await b.newPage({viewport: {width: 1080, height: 1920}});
  let n = 0, off = 0;
  for (const [dur, html] of ep.scenes) {
    await p.setContent(`<html><head><style>${CSS}</style></head><body><div class="prog" style="--T:${T}s;--off:-${off}s"><span></span></div>
      <div class="kick"><b>${ep.kicker}</b><i>Save this</i></div><div class="sc" style="--d:${dur}s">${html}</div></body></html>`);
    await p.evaluate(() => document.fonts.ready);
    const frames = Math.round(dur * FPS);
    for (let f = 0; f < frames; f++) {
      const ms = f * 1000 / FPS;
      await p.evaluate(ms => document.getAnimations().forEach(a => { a.pause(); a.currentTime = ms; }), ms);
      await p.screenshot({path: path.join(tmp, String(n++).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 94});
    }
    off += dur;
  }
  await b.close();
  const out = path.join(REELS, `estate-${key}.mp4`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(tmp, '%05d.jpg'),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out]);
  fs.rmSync(tmp, {recursive: true});
  console.log(`${out}: ${n} frames, ${T.toFixed(1)} s`);
})();
