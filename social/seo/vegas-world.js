// Cartoon Vegas (Julián, Dec 21: "make it more of a cartoon of Vegas"). Original drawings only: no casino logos,
// no copy of the real "Welcome to Las Vegas" sign, no Metro badge. world(kind) -> full-frame 1080x1920 SVG backdrop.
// The landmark band sits between y 1100 and 1600 (text above, captions below on the dark ground).
const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(7);
const SKY = {
  night: ['#120a3a', '#3a1a78', '#ff5fa2'], dusk: ['#2b1b6b', '#ff5e7e', '#ffb86b'],
  day: ['#3fb6ff', '#9be3ff', '#fff3c4'], sunset: ['#ff6a3d', '#ff9f5a', '#ffe08a'],
};
const css = `<style>
.tw{animation:tw 1.6s ease-in-out infinite alternate}@keyframes tw{0%{opacity:.25}100%{opacity:1}}
.cl{animation:cl 14s linear infinite}@keyframes cl{0%{transform:translateX(-120px)}100%{transform:translateX(160px)}}
.sw{transform-box:fill-box;transform-origin:50% 100%;animation:sw 2.4s ease-in-out infinite alternate}@keyframes sw{0%{transform:rotate(-4deg)}100%{transform:rotate(4deg)}}
.wh{transform-box:fill-box;transform-origin:center;animation:wh 20s linear infinite}@keyframes wh{to{transform:rotate(360deg)}}
.beam{transform-box:fill-box;transform-origin:50% 100%;animation:bm 3s ease-in-out infinite alternate}@keyframes bm{0%{transform:rotate(-14deg)}100%{transform:rotate(14deg)}}
.carR{animation:carR 5s linear infinite}@keyframes carR{0%{transform:translateX(-260px)}100%{transform:translateX(1180px)}}
.carL{animation:carL 6.5s linear infinite}@keyframes carL{0%{transform:translateX(1180px)}100%{transform:translateX(-260px)}}
.dash{animation:dash 1s linear infinite}@keyframes dash{to{stroke-dashoffset:-120}}
.bob{transform-box:fill-box;transform-origin:center;animation:bob 2.2s ease-in-out infinite alternate}@keyframes bob{0%{transform:translateY(-8px) rotate(-3deg)}100%{transform:translateY(8px) rotate(3deg)}}
.blink{animation:bl .5s steps(1) infinite}@keyframes bl{50%{opacity:.15}}
.flag{transform-box:fill-box;transform-origin:0 50%;animation:fl 1.1s ease-in-out infinite alternate}@keyframes fl{0%{transform:skewY(-6deg) scaleX(.94)}100%{transform:skewY(5deg)}}
.rays{transform-box:fill-box;transform-origin:center;animation:wh 30s linear infinite}
.pulse{transform-box:fill-box;transform-origin:center;animation:pu 1.4s ease-in-out infinite alternate}@keyframes pu{0%{transform:scale(.9)}100%{transform:scale(1.08)}}
</style>`;
const sky = (k, id) => { const c = SKY[k]; return `<defs><linearGradient id="sk${id}" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="${c[0]}"/><stop offset=".55" stop-color="${c[1]}"/><stop offset=".78" stop-color="${c[2]}"/></linearGradient></defs>
  <rect width="1080" height="1920" fill="url(#sk${id})"/>`; };
const stars = n => Array.from({length: n}, (_, i) => `<circle class="tw" style="animation-delay:-${(rnd() * 2).toFixed(2)}s" cx="${(rnd() * 1080) | 0}" cy="${(rnd() * 900) | 0}" r="${(1.5 + rnd() * 3).toFixed(1)}" fill="#fff"/>`).join('');
const clouds = () => [[120, 300, 1], [640, 180, .8], [380, 560, .7]].map(([x, y, s], i) => `<g class="cl" style="animation-delay:-${i * 4}s"><g transform="translate(${x} ${y}) scale(${s})" fill="#fff" opacity=".92">
  <ellipse cx="0" cy="0" rx="110" ry="46"/><ellipse cx="70" cy="-30" rx="80" ry="60"/><ellipse cx="150" cy="0" rx="100" ry="42"/></g></g>`).join('');
const sun = (x, y, c = '#ffd23f') => `<g transform="translate(${x} ${y})"><g class="rays">${Array.from({length: 12}, (_, i) => `<rect x="-8" y="-170" width="16" height="60" rx="8" fill="${c}" opacity=".7" transform="rotate(${i * 30})"/>`).join('')}</g>
  <circle r="95" fill="${c}"/><circle r="95" fill="#fff" opacity=".18"/></g>`;
const moon = (x, y) => `<g transform="translate(${x} ${y})"><circle r="70" fill="#fff6d6"/><circle cx="28" cy="-14" r="62" fill="#3a1a78" opacity=".9"/></g>`;
const mountains = (c1, c2, y = 1150) => `<path d="M0 ${y + 80} L140 ${y - 60} L260 ${y + 20} L420 ${y - 130} L560 ${y + 10} L700 ${y - 90} L860 ${y + 30} L1000 ${y - 70} L1080 ${y - 10} L1080 ${y + 300} L0 ${y + 300}Z" fill="${c1}"/>
  <path d="M0 ${y + 150} L200 ${y + 20} L380 ${y + 120} L600 ${y - 10} L820 ${y + 110} L1080 ${y + 30} L1080 ${y + 300} L0 ${y + 300}Z" fill="${c2}"/>`;
const ground = (c = '#2a1640', y = 1450) => `<rect y="${y}" width="1080" height="${1920 - y}" fill="${c}"/>`;
const road = (y = 1520, night = true) => `<rect y="${y}" width="1080" height="120" fill="${night ? '#1b1230' : '#4a4a55'}"/>
  <line class="dash" x1="0" y1="${y + 60}" x2="1080" y2="${y + 60}" stroke="#ffd23f" stroke-width="10" stroke-dasharray="60 60"/>`;
const car = (y, color, dir = 'R', delay = 0, lights = false) => `<g class="car${dir}" style="animation-delay:-${delay}s"><g transform="translate(0 ${y})${dir === 'L' ? ' scale(-1 1) translate(-200 0)' : ''}">
  <rect x="0" y="-46" width="200" height="50" rx="18" fill="${color}"/><path d="M40 -46 L70 -90 L140 -90 L170 -46Z" fill="${color}"/>
  <path d="M60 -50 L80 -82 L104 -82 L104 -50Z M112 -50 L112 -82 L134 -82 L156 -50Z" fill="#bfe8ff"/>
  <circle cx="48" cy="6" r="22" fill="#111"/><circle cx="152" cy="6" r="22" fill="#111"/><circle cx="48" cy="6" r="9" fill="#999"/><circle cx="152" cy="6" r="9" fill="#999"/>
  ${lights ? `<path d="M200 -30 L420 -70 L420 20Z" fill="#fff6b0" opacity=".25"/><circle cx="194" cy="-28" r="9" fill="#fff6b0"/>` : ''}</g></g>`;
const palm = (x, y, s = 1, delay = 0) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-10 0 C-4 -120 8 -220 4 -330 L22 -330 C24 -220 14 -120 14 0Z" fill="#7a4a24"/>
  <g class="sw" style="animation-delay:-${delay}s"><g transform="translate(12 -330)" fill="#1fae5b">${[-150, -110, -60, -20, 20, 60].map(a => `<path d="M0 0 C60 -40 140 -20 190 40 C130 10 60 10 0 0Z" transform="rotate(${a + 60})"/>`).join('')}</g></g></g>`;
const cactus = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#2e9b57"><rect x="-22" y="-200" width="44" height="200" rx="22"/>
  <path d="M-22 -90 L-60 -90 C-74 -90 -78 -100 -78 -112 L-78 -150 C-78 -170 -50 -170 -50 -150 L-50 -118 L-22 -118Z"/><path d="M22 -120 L60 -120 C74 -120 78 -130 78 -142 L78 -170 C78 -190 50 -190 50 -170 L50 -148 L22 -148Z"/></g>`;
const house = (x, y, wall, roof, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="0" y="-150" width="260" height="150" fill="${wall}"/>
  <path d="M-20 -150 L130 -250 L280 -150Z" fill="${roof}"/><path d="M-20 -150 L130 -250 L280 -150" stroke="#00000022" stroke-width="6" fill="none"/>
  <rect x="104" y="-90" width="52" height="90" rx="6" fill="#6b3b1f"/><rect x="24" y="-120" width="56" height="50" rx="6" fill="#ffe9a8"/><rect x="180" y="-120" width="56" height="50" rx="6" fill="#ffe9a8"/>
  <rect x="270" y="-100" width="150" height="100" fill="${wall}" opacity=".9"/><rect x="284" y="-80" width="122" height="80" fill="#d9d9d9"/>${[0, 1, 2, 3].map(k => `<line x1="284" y1="${-62 + k * 18}" x2="406" y2="${-62 + k * 18}" stroke="#bbb" stroke-width="4"/>`).join('')}</g>`;
const tower = (x, w, h, c, base = 1450, cols = 3) => { let win = ''; const rows = Math.floor((h - 40) / 46);
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) if (rnd() > .25) win += `<rect class="tw" style="animation-delay:-${(rnd() * 3).toFixed(1)}s" x="${x + 14 + k * ((w - 28) / cols)}" y="${base - h + 24 + r * 46}" width="${(w - 28) / cols - 10}" height="26" rx="4" fill="${rnd() > .5 ? '#ffe36e' : '#ff9ad5'}"/>`;
  return `<rect x="${x}" y="${base - h}" width="${w}" height="${h}" rx="10" fill="${c}"/>${win}`; };
const strip = (base = 1450) => `<g>
  <g transform="translate(150 ${base})"><path class="beam" d="M-10 0 L10 0 L120 -1300 L-120 -1300Z" fill="#fff" opacity=".12"/></g>
  <g transform="translate(870 ${base})"><path class="beam" style="animation-delay:-1.5s" d="M-10 0 L10 0 L120 -1300 L-120 -1300Z" fill="#9ff" opacity=".12"/></g>
  ${tower(40, 150, 360, '#4a2a8a')}
  <path d="M230 ${base} L340 ${base - 220} L450 ${base}Z" fill="#1d1238"/><path d="M340 ${base - 220} L340 ${base - 900}" stroke="#fff" stroke-width="6" opacity=".35"/>
  <rect x="470" y="${base - 620}" width="26" height="620" fill="#5a3aa0"/><ellipse cx="483" cy="${base - 640}" rx="64" ry="34" fill="#7a5ad0"/><rect x="479" y="${base - 760}" width="8" height="120" fill="#ccc"/><circle class="blink" cx="483" cy="${base - 762}" r="9" fill="#ff3b5c"/>
  ${tower(540, 170, 470, '#3a2370')}
  <g transform="translate(860 ${base - 250})"><g class="wh"><circle r="200" fill="none" stroke="#ff5fa2" stroke-width="12"/>${Array.from({length: 12}, (_, i) => `<line x1="0" y1="0" x2="${(200 * Math.cos(i * Math.PI / 6)).toFixed(0)}" y2="${(200 * Math.sin(i * Math.PI / 6)).toFixed(0)}" stroke="#ff9ad5" stroke-width="5"/><circle cx="${(200 * Math.cos(i * Math.PI / 6)).toFixed(0)}" cy="${(200 * Math.sin(i * Math.PI / 6)).toFixed(0)}" r="18" fill="#ffe36e"/>`).join('')}</g>
   <path d="M-90 250 L0 0 L90 250" stroke="#ccc" stroke-width="14" fill="none"/></g>
  ${tower(730, 120, 300, '#2b1b5e', base, 2)}</g>`;
const civic = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-260" y="-230" width="520" height="230" fill="#f2e6cf"/><path d="M-300 -230 L0 -340 L300 -230Z" fill="#d9c49e"/>
  ${[-200, -100, 0, 100, 200].map(c => `<rect x="${c - 18}" y="-210" width="36" height="210" fill="#fff"/>`).join('')}<rect x="-300" y="-10" width="600" height="24" fill="#cbb58c"/>
  <rect x="320" y="-460" width="10" height="470" fill="#999"/><g class="flag" transform="translate(330 -455)"><rect width="150" height="90" fill="#ff5e7e"/><rect y="30" width="150" height="30" fill="#fff"/><circle cx="40" cy="45" r="14" fill="#3a1a78"/></g></g>`;
const cruiser = (x, y) => `<g transform="translate(${x} ${y})"><rect x="0" y="-70" width="380" height="80" rx="26" fill="#f4f4f4"/><path d="M80 -70 L130 -140 L270 -140 L320 -70Z" fill="#1b1b1b"/>
  <path d="M110 -76 L144 -130 L196 -130 L196 -76Z M206 -76 L206 -130 L258 -130 L292 -76Z" fill="#9fd3ff"/><rect x="0" y="-40" width="380" height="26" fill="#1b1b1b"/>
  <rect class="blink" x="160" y="-166" width="40" height="22" rx="6" fill="#ff2d55"/><rect class="blink" style="animation-delay:-.25s" x="200" y="-166" width="40" height="22" rx="6" fill="#2d7bff"/>
  <circle cx="80" cy="12" r="36" fill="#111"/><circle cx="300" cy="12" r="36" fill="#111"/><circle cx="80" cy="12" r="14" fill="#aaa"/><circle cx="300" cy="12" r="14" fill="#aaa"/></g>`;
const lake = (y = 1380) => `<path d="M0 ${y} C200 ${y - 30} 400 ${y + 20} 600 ${y - 10} C800 ${y - 40} 950 ${y + 10} 1080 ${y - 20} L1080 1600 L0 1600Z" fill="#1aa3d6"/>
  ${[0, 1, 2].map(k => `<path class="dash" d="M${80 + k * 330} ${y + 70 + k * 30} q30 -16 60 0 q30 16 60 0" stroke="#bff0ff" stroke-width="6" fill="none" stroke-dasharray="20 20"/>`).join('')}
  <g class="bob" transform="translate(620 ${y + 40})"><path d="M-90 0 L90 0 L60 40 L-60 40Z" fill="#fff"/><rect x="-4" y="-150" width="8" height="150" fill="#555"/><path d="M4 -146 L80 -10 L4 -10Z" fill="#ff5e7e"/><path d="M-4 -130 L-60 -10 L-4 -10Z" fill="#ffd23f"/></g>`;
const mapW = () => `<g transform="translate(90 1000)"><rect width="900" height="560" rx="36" fill="#fff8e7" stroke="#2b1b6b" stroke-width="10"/>
  <path d="M40 40 L520 40 L470 260 L40 300Z" fill="#7ee0b8"/><path d="M520 40 L860 40 L860 300 L470 260Z" fill="#ffd36e"/><path d="M40 300 L470 260 L560 520 L40 520Z" fill="#ff9ad5"/><path d="M470 260 L860 300 L860 520 L560 520Z" fill="#9ad0ff"/>
  <path d="M470 260 L520 40 M470 260 L560 520 M40 300 L470 260 L860 300" stroke="#2b1b6b" stroke-width="8" stroke-dasharray="22 14" fill="none"/>
  <g class="pulse" transform="translate(500 250)"><path d="M0 0 C-30 -40 -50 -60 -50 -90 A50 50 0 0 1 50 -90 C50 -60 30 -40 0 0Z" fill="#ff2d55"/><circle cy="-90" r="18" fill="#fff"/></g>
  <text x="450" y="600" text-anchor="middle" font-family="I" font-weight="700" font-size="24" fill="#fff" opacity=".8">Illustration, not to scale</text></g>`;
const mailbox = () => `<g transform="translate(540 1470)"><rect x="-14" y="-200" width="28" height="200" fill="#6b3b1f"/><path d="M-130 -200 L130 -200 L130 -330 A130 70 0 0 0 -130 -330Z" fill="#2d7bff"/>
  <rect x="-130" y="-330" width="260" height="130" fill="#2d7bff"/><path d="M-130 -330 A130 70 0 0 1 130 -330" fill="#4f95ff"/><g class="flag" transform="translate(130 -330)"><rect width="16" height="110" fill="#ff2d55" transform="rotate(-90)"/></g>
  <g class="bob" transform="translate(-40 -270)"><rect x="-80" y="-50" width="160" height="100" rx="8" fill="#fff"/><path d="M-80 -50 L0 10 L80 -50" stroke="#ccc" stroke-width="6" fill="none"/></g></g>`;

let n = 0;
function world(kind) {
  const id = kind.replace(/\W/g, '') + (++n); // unique per scene: a gradient id in a hidden scene would not paint
  const W = {
    night: () => sky('night', id) + stars(70) + moon(860, 330) + mountains('#2b1660', '#1e1048') + strip() + ground('#1a0f30') + road() + car(1590, '#ff5e7e', 'R', 0, true) + car(1590, '#3fd0ff', 'L', 2, true) + palm(60, 1500, .9, 0) + palm(1010, 1500, .8, 1),
    desert: () => sky('day', id) + sun(820, 360) + clouds() + mountains('#d9704a', '#b9543a') + ground('#e8b06b') + cactus(150, 1460, 1) + cactus(930, 1480, .8) + road(1520, false) + car(1590, '#ff5e7e', 'R', 1),
    suburb: () => sky('dusk', id) + sun(540, 900, '#ffd36e') + clouds() + mountains('#7a3e8a', '#5a2a70', 1200) + ground('#2f7a4a', 1440) + house(90, 1450, '#f5d7b0', '#c8553d', .9) + house(560, 1450, '#ffe2c4', '#a8442f', .9) + palm(480, 1460, .75, .5) + palm(1030, 1460, .7, 1.2) + road(1520, false) + car(1590, '#3fd0ff', 'L', 1),
    civic: () => sky('day', id) + sun(160, 330) + clouds() + mountains('#c96a4a', '#a8543a', 1220) + ground('#3a8a55', 1440) + civic(540, 1450) + palm(120, 1470, .8) + palm(960, 1470, .8, 1) + road(1520, false),
    police: () => sky('night', id) + stars(50) + moon(200, 300) + mountains('#2b1660', '#1e1048', 1220) + ground('#1a0f30') + road() + cruiser(350, 1600) + palm(80, 1500, .9) + palm(1000, 1500, .8, 1),
    lake: () => sky('sunset', id) + sun(540, 1050, '#ffe08a') + mountains('#a8443f', '#7a2f4a', 1180) + lake() + ground('#e0a96b', 1600) + palm(90, 1620, .8) + palm(990, 1620, .7, 1),
    map: () => sky('dusk', id) + stars(25) + mapW() + ground('#1e1048', 1600),
    mail: () => sky('dusk', id) + clouds() + mountains('#7a3e8a', '#5a2a70', 1200) + ground('#2f7a4a', 1440) + house(620, 1440, '#ffe2c4', '#a8442f', .7) + mailbox() + palm(110, 1460, .75) + road(1520, false),
    sunset: () => sky('sunset', id) + sun(540, 950) + mountains('#a8443f', '#7a2f4a', 1180) + strip() + ground('#3a1a40') + road() + car(1590, '#ffd23f', 'R', 2, true) + palm(60, 1500, .9) + palm(1010, 1500, .8, 1),
  };
  if (!W[kind]) throw new Error('no world ' + kind);
  return `<svg class="world" viewBox="0 0 1080 1920" width="1080" height="1920" xmlns="http://www.w3.org/2000/svg">${css}${W[kind]()}</svg>`;
}
module.exports = {world};
