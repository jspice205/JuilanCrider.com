// Vegas question #1: "Is Henderson part of Las Vegas?" (search: Henderson vs Las Vegas). Facts checked Dec 21, 2026:
// Strip in unincorporated Clark County (Paradise/Winchester): Nevada Independent fact brief, Clark County Winchester-Paradise page.
// Henderson 2nd largest city: cityofhenderson.com. Metro covers City of LV + unincorporated county; Henderson PD covers Henderson.
// Property tax cap 3% on a primary home: NRS 361.4723. No state income tax: Nevada Constitution Art. 10 Sec. 1(9).
const lines = require('./hvl.json').lines;
const P = [['#ff4d6d', '#ff9e00', '#ffd166'], ['#7b2ff7', '#f107a3', '#ff7af5'], ['#00b4d8', '#0077b6', '#90e0ef'],
  ['#06d6a0', '#118ab2', '#b8f2e6'], ['#ff7b00', '#ff006e', '#ffd000'], ['#3a0ca3', '#4cc9f0', '#f72585']];
const bg = i => P[i % P.length];
module.exports = {slug: 'henderson-vs-las-vegas', lines, scenes: [
  {bg: bg(0), html: `<div class="c" style="top:360px"><div class="emo bounce">📍</div>
    <div class="h up" style="--d:.15">Is Henderson</div><div class="h up" style="--d:.45;color:#111">part of Las Vegas?</div></div>`},
  {bg: bg(1), html: `<div class="c" style="top:420px"><div class="h slam" style="font-size:300px">NO.</div>
    <div class="emo spin" style="--d:.7">🔄</div><div class="m up" style="--d:.9">Here's the twist</div></div>`},
  {bg: bg(2), html: `<div class="c"><div class="card pop" style="--d:.1;transform:rotate(-3deg)"><div class="m" style="color:#0077b6">The Las Vegas Strip</div><div class="s">🎰 🎡 🏨</div></div>
    <div class="chip up xout" style="--d:.9;--x:1.9;font-size:56px">City of Las Vegas</div><div class="emo pop" style="--d:2.2">🤯</div></div>`},
  {bg: bg(3), src: 'Clark County · The Nevada Independent', html: `<div class="c"><div class="card wipe" style="--d:.1;width:900px"><div class="s" style="color:#118ab2">📍 MOST OF THE STRIP IS IN</div><div class="m" style="color:#111">Unincorporated Clark County</div></div>
    <div style="display:flex;gap:26px;flex-wrap:wrap;justify-content:center"><div class="chip pop" style="--d:1.6">🌴 Paradise</div><div class="chip pop" style="--d:2.4">🎲 Winchester</div></div></div>`},
  {bg: bg(4), html: `<div class="c" style="top:420px"><div class="card pop" style="--d:.1;width:860px;text-align:left;transform:rotate(2deg)">
    <div class="s">✉️ To: You</div><div class="m" style="margin-top:20px">1234 Any St</div><div class="m" style="color:#ff006e">Las Vegas, NV</div>
    <div class="chip slam" style="--d:1.0;position:absolute;right:-30px;top:-40px;background:#ffd000;font-size:38px">📬 STILL "LAS VEGAS"</div></div></div>`},
  {bg: bg(5), src: 'City of Henderson', html: `<div class="c"><div class="emo pop">🏙️</div><div class="h up" style="--d:.3">Henderson</div>
    <div class="chip slam" style="--d:1.5;font-size:64px;background:#f72585;color:#fff">#2 CITY IN NEVADA</div></div>`},
  {bg: bg(0), html: `<div class="c"><div style="display:flex;gap:40px"><div class="card pop" style="--d:.2;width:440px"><div class="emo" style="font-size:150px">🏛️</div><div class="s">Its own city council</div></div>
    <div class="card pop" style="--d:1.4;width:440px"><div class="emo" style="font-size:150px">🚓</div><div class="s">Its own police</div></div></div></div>`},
  {bg: bg(1), html: `<div class="c"><div class="chip slam" style="--d:.1;font-size:90px;padding:30px 60px">🚔 METRO</div>
    <div class="m up" style="--d:.9">City of Las Vegas</div><div class="m up" style="--d:1.6;color:#ffd166">+ unincorporated county</div></div>`},
  {bg: bg(2), html: `<div class="c"><div class="m up">All Henderson:</div><div style="display:flex;flex-direction:column;gap:26px;align-items:center">
    <div class="chip pop" style="--d:.2">🌳 Green Valley</div><div class="chip pop" style="--d:.6">⛰️ Anthem</div><div class="chip pop" style="--d:1.0">🏡 Inspirada</div><div class="chip pop" style="--d:1.5">⛵ Lake Las Vegas</div></div></div>`},
  {bg: bg(3), src: 'Nevada Constitution, Art. 10 §1', html: `<div class="c"><div class="m up">What's the same?</div>
    <div class="card pop" style="--d:1.0"><div class="h" style="color:#06d6a0;font-size:200px" data-count="0" data-suf="%">0%</div><div class="s">state income tax</div></div></div>`},
  {bg: bg(4), src: 'NRS 361.4723', html: `<div class="c"><div class="emo bounce">🏠</div>
    <div class="h" style="font-size:280px" data-count="3" data-suf="%" data-d=".4">3%</div><div class="m up" style="--d:.6">yearly property tax cap</div><div class="chip pop" style="--d:1.6">on your primary home</div></div>`},
  {bg: bg(5), html: `<div class="c"><div class="card up" style="--d:.1;width:900px;text-align:left"><div class="s" style="color:#888">🔍 Search</div>
    <div class="m wipe" style="--d:.6;font-size:64px">Clark County jurisdiction map</div></div><div class="emo pop shake" style="--d:1.6">🗺️</div>
    <div class="s up" style="--d:2.2">Check the address before you fall for the house</div></div>`},
  {bg: bg(0), html: `<div class="c" style="top:380px"><div class="emo bounce">🙋🏾‍♂️</div><div class="m up" style="--d:.2">One Vegas question.</div><div class="m up" style="--d:.7;color:#111">Answered every week.</div>
    <div class="chip slam" style="--d:1.4;font-size:60px;background:#111;color:#fff">FOLLOW</div><div class="s up" style="--d:2">juliancrider.com</div>
    <div class="s" style="font-size:24px;opacity:.8;margin-top:40px">Julián J. Crider, Realtor® · Boeckle & Co. · S.0177760</div></div>`},
]};
