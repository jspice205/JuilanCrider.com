// Weekly "Vegas question" explainer (Julián, Dec 21): colorful motion-graphics Reel answering a top local search, $0.
// Usage: node social/seo/render.js social/seo/<ep>.js <voiceDir> <out.mp4>
//   <ep>.js exports {slug, scenes: [{bg, html}]}  (one scene per narration line, same order as the ep's lines)
//   <voiceDir> has voice.wav, timing.json {starts, durs, total} and words.json [[start, end, word], ...]
// Voice: Kokoro am_onyx (social/tts.py), words from faster-whisper. Elements animate with CSS classes
// (pop, up, slam, spin, wipe, bounce, type) and the delay in style="--d:.4" (seconds after the line starts).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const R = path.resolve(__dirname, '..', '..');
const [epFile, vdir, out] = process.argv.slice(2);
const ep = require(path.resolve(epFile));
const T = JSON.parse(fs.readFileSync(path.join(vdir, 'timing.json')));
const W = JSON.parse(fs.readFileSync(path.join(vdir, 'words.json')));
const FPS = 30, total = T.total, N = Math.ceil(total * FPS);

const css = `
@font-face{font-family:A;src:url(file://${R}/social/fonts/Anton-Regular.ttf)}
@font-face{font-family:I;src:url(file://${R}/social/fonts/Inter.ttf)}
*{margin:0;box-sizing:border-box}html,body{width:1080px;height:1920px;overflow:hidden;font-family:I;color:#fff;background:#111}
.sc{position:absolute;inset:0;display:none;overflow:hidden}
.bgz{position:absolute;inset:-12%;animation:drift 8s linear both}
.blob{position:absolute;border-radius:50%;filter:blur(60px);opacity:.55;animation:float 6s ease-in-out infinite alternate both}
.grid{position:absolute;inset:0;background-image:radial-gradient(rgba(255,255,255,.18) 2px,transparent 2px);background-size:54px 54px;animation:gridmove 6s linear both}
.c{position:absolute;left:0;right:0;top:200px;bottom:430px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:40px;padding:0 70px;text-align:center}
.h{font-family:A;font-size:140px;line-height:1.02;text-transform:uppercase;letter-spacing:1px;text-shadow:0 8px 0 rgba(0,0,0,.18)}
.m{font-family:A;font-size:96px;line-height:1.05;text-transform:uppercase}
.s{font-size:50px;font-weight:700;line-height:1.3}
.card{background:#fff;color:#111;border-radius:40px;padding:40px 46px;box-shadow:0 30px 60px rgba(0,0,0,.25)}
.chip{display:inline-block;background:#fff;color:#111;border-radius:999px;padding:26px 44px;font:800 56px I;box-shadow:0 16px 30px rgba(0,0,0,.2)}
.emo{font-size:230px;line-height:1}
.src{position:absolute;left:60px;right:60px;top:1500px;font:600 26px I;opacity:.85;text-align:center}
.cap{position:absolute;left:60px;right:60px;top:1610px;text-align:center;font:900 58px/1.18 I;text-transform:uppercase;letter-spacing:.5px;text-shadow:0 5px 0 rgba(0,0,0,.45)}
.cap b{display:inline-block;margin:0 8px}.cap b.on{color:#111;background:#ffe14d;border-radius:14px;padding:0 12px;transform:scale(1.08)}
.brand{position:absolute;left:0;right:0;top:110px;text-align:center;font:800 30px I;letter-spacing:8px;opacity:.9}
.flash{position:absolute;inset:0;background:#fff;opacity:0;animation:flash .28s ease-out both;pointer-events:none}
.pop{animation:pop .5s cubic-bezier(.2,1.6,.4,1) both;animation-delay:calc(var(--d,0)*1s)}
.up{animation:up .55s cubic-bezier(.2,.9,.3,1) both;animation-delay:calc(var(--d,0)*1s)}
.slam{animation:slam .45s cubic-bezier(.2,1.4,.4,1) both;animation-delay:calc(var(--d,0)*1s)}
.spin{animation:spin .8s cubic-bezier(.2,1.3,.4,1) both;animation-delay:calc(var(--d,0)*1s)}
.wipe{animation:wipe .6s ease-out both;animation-delay:calc(var(--d,0)*1s)}
.bounce{animation:bounce 1.2s ease-in-out infinite both;animation-delay:calc(var(--d,0)*1s)}
.shake{animation:shake .5s ease-in-out both;animation-delay:calc(var(--d,0)*1s)}
.xout{position:relative}.xout:after{content:'';position:absolute;left:-4%;top:48%;width:108%;height:14px;background:#ff2d55;border-radius:8px;transform:rotate(-8deg) scaleX(0);transform-origin:left;animation:strike .35s ease-out both;animation-delay:calc(var(--x,0)*1s)}
@keyframes pop{0%{opacity:0;transform:scale(.2) rotate(-8deg)}100%{opacity:1;transform:none}}
@keyframes up{0%{opacity:0;transform:translateY(90px)}100%{opacity:1;transform:none}}
@keyframes slam{0%{opacity:0;transform:scale(3)}100%{opacity:1;transform:scale(1)}}
@keyframes spin{0%{opacity:0;transform:rotate(-200deg) scale(.3)}100%{opacity:1;transform:none}}
@keyframes wipe{0%{clip-path:inset(0 100% 0 0)}100%{clip-path:inset(0 0 0 0)}}
@keyframes bounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-28px)}}
@keyframes shake{0%,100%{transform:none}20%{transform:translateX(-18px) rotate(-3deg)}60%{transform:translateX(18px) rotate(3deg)}}
@keyframes strike{to{transform:rotate(-8deg) scaleX(1)}}
@keyframes drift{0%{transform:scale(1) rotate(0)}100%{transform:scale(1.12) rotate(3deg)}}
@keyframes float{0%{transform:translate(0,0)}100%{transform:translate(60px,-80px)}}
@keyframes gridmove{0%{background-position:0 0}100%{background-position:0 160px}}
@keyframes flash{0%{opacity:.85}100%{opacity:0}}
@keyframes count{from{--n:0}to{--n:var(--to)}}
`;
const caps = ep.lines.map((_, i) => W.filter(w => w[0] >= T.starts[i] - 0.15 && w[0] < (T.starts[i + 1] || 1e9) - 0.15));
const scenes = ep.scenes.map((s, i) => `<div class="sc" id="s${i}" style="background:${s.bg[0]}">
  <div class="bgz" style="background:linear-gradient(160deg,${s.bg[0]},${s.bg[1]})"></div>
  <div class="blob" style="width:700px;height:700px;left:-200px;top:200px;background:${s.bg[2] || '#fff'}"></div>
  <div class="blob" style="width:600px;height:600px;right:-180px;top:1000px;background:${s.bg[1]};animation-delay:-2s"></div>
  <div class="grid"></div><div class="brand">JULIÁN J. CRIDER · LAS VEGAS</div>
  ${s.html}${s.src ? `<div class="src">Source: ${s.src}</div>` : ''}<div class="cap" id="c${i}"></div><div class="flash"></div></div>`).join('');
const page = `<html><head><meta charset=utf-8><style>${css}</style></head><body>${scenes}
<script>
const ST=${JSON.stringify(T.starts)},TOT=${total},CAPS=${JSON.stringify(caps)};
window.render=t=>{let k=0;for(let i=0;i<ST.length;i++)if(t>=ST[i]-0.12)k=i;
 document.querySelectorAll('.sc').forEach((el,i)=>el.style.display=i===k?'block':'none');
 const sc=document.getElementById('s'+k),lt=Math.max(0,t-(ST[k]-0.12));
 sc.getAnimations({subtree:true}).forEach(a=>{a.pause();a.currentTime=lt*1000});
 const ws=CAPS[k]||[];let on=-1;ws.forEach((w,j)=>{if(t>=w[0])on=j});
 const lo=Math.max(0,Math.floor(Math.max(on,0)/4)*4),chunk=ws.slice(lo,lo+4);
 document.getElementById('c'+k).innerHTML=chunk.map((w,j)=>'<b class="'+(lo+j===on?'on':'')+'">'+w[2].replace(/[.,?!]$/,'')+'</b>').join(' ');
 document.querySelectorAll('[data-count]').forEach(el=>{const to=+el.dataset.count,d=+(el.dataset.d||0),p=Math.min(1,Math.max(0,(lt-d)/1.0));el.textContent=(el.dataset.pre||'')+Math.round(to*p*(2-p)).toLocaleString()+(el.dataset.suf||'')});
};</script></body></html>`;
(async () => {
  const tmp = fs.mkdtempSync('/tmp/seo-');
  fs.writeFileSync(path.join(tmp, 'p.html'), page);
  const b = await chromium.launch(), pg = await b.newPage({viewport: {width: 1080, height: 1920}});
  await pg.goto('file://' + path.join(tmp, 'p.html')); await pg.evaluate(() => document.fonts.ready);
  for (let f = 0; f < N; f++) {
    await pg.evaluate(t => window.render(t), f / FPS);
    await pg.screenshot({path: path.join(tmp, `f${String(f).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 88});
  }
  await b.close();
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(tmp, 'f%05d.jpg'), '-i', path.join(vdir, 'voice.wav'),
    '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', out]);
  fs.rmSync(tmp, {recursive: true});
  console.log(out, N / FPS + 's');
})();
