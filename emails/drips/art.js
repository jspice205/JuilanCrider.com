// Original banner artwork for the redesigned drip emails (drawn in code; run: node emails/drips/art.js).
const {chromium}=require('playwright');
const W=1200,H=420;
const sky=(a,b)=>`<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/>`;
const mountains=c=>`<path d="M0 300 L160 210 L300 270 L470 170 L640 260 L800 190 L980 265 L1200 200 L1200 420 L0 420Z" fill="${c}"/>`;
const sun=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const house=(x,y,s,wall,roof)=>`<g transform="translate(${x},${y}) scale(${s})"><rect x="0" y="60" width="200" height="120" rx="4" fill="${wall}"/><path d="M-14 66 L100 0 L214 66Z" fill="${roof}"/><rect x="84" y="112" width="34" height="68" rx="3" fill="#2b2f3a"/><rect x="24" y="92" width="40" height="34" rx="3" fill="#f6c453"/><rect x="140" y="92" width="40" height="34" rx="3" fill="#f6c453"/></g>`;
const palm=(x,y)=>`<g transform="translate(${x},${y})"><path d="M0 0 Q6 -80 2 -150" stroke="#2f3b2a" stroke-width="10" fill="none" stroke-linecap="round"/>${[-70,-35,0,35,70,110,-110].map(a=>`<path d="M2 -150 q${Math.cos(a*Math.PI/180)*50} ${-30+Math.abs(a)/3} ${Math.cos(a*Math.PI/180)*95} ${20+Math.abs(a)/2}" stroke="#2f5d3a" stroke-width="9" fill="none" stroke-linecap="round"/>`).join('')}</g>`;
const title=(t,c)=>`<text x="600" y="${H-40}" text-anchor="middle" font-family="Georgia, serif" font-size="40" font-weight="700" fill="${c}">${t}</text>`;
const arts={
  keys: sky('#f7e3c8','#efc9a3')+sun(930,120,70,'#f6c453')+mountains('#d9a37a')+
    `<g transform="translate(470,190) rotate(-20)"><circle cx="0" cy="0" r="58" fill="none" stroke="#1f2430" stroke-width="22"/><rect x="50" y="-11" width="220" height="22" rx="6" fill="#1f2430"/><rect x="220" y="11" width="18" height="36" fill="#1f2430"/><rect x="250" y="11" width="18" height="26" fill="#1f2430"/></g>`+
    `<g transform="translate(560,240) rotate(15)"><circle cx="0" cy="0" r="46" fill="none" stroke="#c0392b" stroke-width="18"/><rect x="40" y="-9" width="180" height="18" rx="5" fill="#c0392b"/><rect x="180" y="9" width="16" height="30" fill="#c0392b"/></g>`+palm(150,380)+palm(1070,390),
  dusk: sky('#2a2f5a','#e98d63')+sun(600,300,110,'#f6c453')+mountains('#3b2f4a')+house(380,220,1.0,'#f1e4d0','#8c4a3a')+house(640,250,0.8,'#e9dcc6','#6b3b33')+palm(250,400)+palm(980,400),
  chart: sky('#eef2f7','#dfe7f1')+`<g stroke="#c9d3e0" stroke-width="2">${[120,180,240,300].map(y=>`<line x1="120" y1="${y}" x2="1080" y2="${y}"/>`).join('')}</g>`+
    `<polyline points="120,300 240,270 360,285 480,230 600,245 720,190 840,205 960,150 1080,165" fill="none" stroke="#c0392b" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/>`+
    [[240,270],[480,230],[720,190],[960,150]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="10" fill="#fff" stroke="#c0392b" stroke-width="5"/>`).join('')+house(150,60,0.45,'#1f2430','#1f2430'),
  value: sky('#e8f1ea','#cfe3d4')+sun(1000,110,60,'#f6c453')+mountains('#a9c7b0')+house(470,150,1.25,'#ffffff','#1f2430')+
    `<g transform="translate(820,250)"><circle r="62" fill="#c0392b"/><text y="22" text-anchor="middle" font-family="Georgia,serif" font-size="68" font-weight="700" fill="#fff">$</text></g>`+palm(250,400),
};
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:W,height:H}});
for(const [k,v] of Object.entries(arts)){await p.setContent(`<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${v}</svg></body>`);
 await p.screenshot({path:`emails/img/drip-${k}.jpg`,type:'jpeg',quality:84});}
await b.close();})();
