// Vegas question #1, cartoon Vegas version (Julián, Dec 21: "make it more of a cartoon of Vegas").
// Same script and facts as henderson-vs-las-vegas.js (sources there); drawn worlds from vegas-world.js + the drawn host.
const lines = require('./hvl.json').lines;
const Y = 'color:#ffe14d';
module.exports = {slug: 'henderson-vs-las-vegas-toon', lines, host: true, scenes: [
  {world: 'night', html: `<div class="c"><div class="h up" style="--d:.15">Is Henderson</div><div class="h up" style="--d:.45;${Y}">part of Las Vegas?</div></div>`},
  {world: 'suburb', html: `<div class="c"><div class="h slam" style="font-size:320px">NO.</div><div class="chip pop" style="--d:.9;background:#ffe14d">🔄 Here's the twist</div></div>`},
  {world: 'night', html: `<div class="c"><div class="card pop" style="--d:.1;transform:rotate(-3deg)"><div class="m" style="color:#6a2ad8">The Las Vegas Strip</div></div>
    <div class="chip up xout" style="--d:.9;--x:1.9">City of Las Vegas</div><div class="emo pop" style="--d:2.2;font-size:160px">🤯</div></div>`},
  {world: 'map', src: 'Clark County · The Nevada Independent', html: `<div class="c"><div class="card wipe" style="--d:.1;width:900px"><div class="s" style="color:#7a3e8a">📍 MOST OF THE STRIP IS IN</div><div class="m" style="color:#111">Unincorporated Clark County</div></div>
    <div style="display:flex;gap:26px;flex-wrap:wrap;justify-content:center"><div class="chip pop" style="--d:1.6">🌴 Paradise</div><div class="chip pop" style="--d:2.4">🎲 Winchester</div></div></div>`},
  {world: 'mail', html: `<div class="c"><div class="card pop" style="--d:.1;width:820px;text-align:left;transform:rotate(2deg);position:relative">
    <div class="s">✉️ To: You</div><div class="m" style="margin-top:16px">1234 Any St</div><div class="m" style="color:#ff006e">Las Vegas, NV</div>
    <div class="chip slam" style="--d:1.0;position:absolute;right:-30px;top:-46px;background:#ffd000;font-size:38px">📬 STILL "LAS VEGAS"</div></div></div>`},
  {world: 'suburb', src: 'City of Henderson', html: `<div class="c"><div class="h up" style="--d:.2">Henderson</div>
    <div class="chip slam" style="--d:1.3;font-size:64px;background:#f72585;color:#fff">#2 CITY IN NEVADA</div></div>`},
  {world: 'civic', html: `<div class="c"><div style="display:flex;gap:36px"><div class="card pop" style="--d:.2;width:430px"><div class="emo" style="font-size:120px">🏛️</div><div class="s">Its own city council</div></div>
    <div class="card pop" style="--d:1.4;width:430px"><div class="emo" style="font-size:120px">🚓</div><div class="s">Its own police</div></div></div></div>`},
  {world: 'police', html: `<div class="c"><div class="chip slam" style="--d:.1;font-size:90px;padding:30px 60px">🚔 METRO</div>
    <div class="m up" style="--d:.9">City of Las Vegas</div><div class="m up" style="--d:1.6;${Y}">+ unincorporated county</div></div>`},
  {world: 'lake', html: `<div class="c"><div class="m up">All Henderson:</div><div style="display:flex;flex-wrap:wrap;gap:22px;justify-content:center">
    <div class="chip pop" style="--d:.2">🌳 Green Valley</div><div class="chip pop" style="--d:.6">⛰️ Anthem</div><div class="chip pop" style="--d:1.0">🏡 Inspirada</div><div class="chip pop" style="--d:1.5">⛵ Lake Las Vegas</div></div></div>`},
  {world: 'desert', src: 'Nevada Constitution, Art. 10 §1', html: `<div class="c"><div class="m up" style="color:#111;text-shadow:none">What's the same?</div>
    <div class="card pop" style="--d:1.0"><div class="h" style="color:#06a77d;font-size:200px" data-count="0" data-suf="%">0%</div><div class="s">state income tax</div></div></div>`},
  {world: 'suburb', src: 'NRS 361.4723', html: `<div class="c"><div class="h" style="font-size:280px" data-count="3" data-suf="%" data-d=".4">3%</div>
    <div class="m up" style="--d:.6">yearly property tax cap</div><div class="chip pop" style="--d:1.6">on your primary home</div></div>`},
  {world: 'map', html: `<div class="c"><div class="card up" style="--d:.1;width:900px;text-align:left"><div class="s" style="color:#888">🔍 Search</div>
    <div class="m wipe" style="--d:.6;font-size:64px">Clark County jurisdiction map</div></div>
    <div class="chip pop" style="--d:2.2;font-size:44px">Check the address first</div></div>`},
  {world: 'sunset', html: `<div class="c"><div class="m up" style="--d:.2">One Vegas question.</div><div class="m up" style="--d:.7;${Y}">Answered every week.</div>
    <div class="chip slam" style="--d:1.4;font-size:60px;background:#111;color:#fff">FOLLOW</div><div class="s up" style="--d:2">juliancrider.com</div>
    <div class="s" style="font-size:24px;opacity:.9">Julián J. Crider, Realtor® · Boeckle & Co. · S.0177760</div></div>`},
]};
