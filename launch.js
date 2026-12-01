/* Daymark 3.8: short cinematic launch, independent of network and data sync. */
(()=>{
'use strict';
const KEY='daymark.intro.disabled.v1',TAU=Math.PI*2,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t;
const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const disabled=()=>{try{return localStorage.getItem(KEY)==='1'}catch{return false}};
let running=null;
function settings(){const b=document.querySelector('[data-intro-toggle]');if(b)b.textContent='Startup animation: '+(disabled()?'Off':'On')+(reduced()?' · reduced motion':'')}
function timeline(ms){
 const t=clamp(ms/2350,0,1),ignite=ease(t/.22),unfold=ease((t-.19)/.56),reveal=ease((t-.69)/.31);
 return {t,ignite,unfold,reveal,spin:TAU*1.15*(1-Math.pow(1-t,2.5)),scale:lerp(.62,1,ignite),rings:lerp(.43,1.65,unfold),stars:ease((t-.12)/.60)};
}
function rng(seed){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
const random=rng(361),stars=Array.from({length:210},()=>({a:random()*TAU,r:Math.sqrt(random()),z:random(),size:.3+random()*.9}));
const bands=Array.from({length:125},(_,j)=>({lat:Math.asin(1-2*(j+.5)/125),lon:j*2.39996323,size:.4+random()*.7}));
function dot(ctx,x,y,r,c){if(r<=0)return;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle=c;ctx.fill()}
function rgba(r,g,b,a){return 'rgba('+r+','+g+','+b+','+clamp(a,0,1)+')'}
function paint(ctx,w,h,s,target){
 const center={x:lerp(w*.5,target.x,s.unfold),y:lerp(h*.43,target.y,s.unfold)};
 const base=Math.min(w,h)*.22,r=lerp(base*s.scale,target.r,s.unfold);
 ctx.clearRect(0,0,w,h);ctx.fillStyle='#07080d';ctx.fillRect(0,0,w,h);
 const neb=ctx.createRadialGradient(center.x,center.y,r*.5,center.x,center.y,Math.max(w,h)*.58);neb.addColorStop(0,rgba(79,45,32,.57*s.ignite));neb.addColorStop(.3,rgba(38,29,51,.48));neb.addColorStop(1,'#07080d');ctx.fillStyle=neb;ctx.fillRect(0,0,w,h);
 for(const star of stars){const angle=star.a+s.spin*.08,rad=(.13+star.r*.77)*Math.max(w,h)*lerp(.35,1,s.unfold);const x=center.x+Math.cos(angle)*rad,y=center.y+Math.sin(angle)*rad*.82;dot(ctx,x,y,star.size,rgba(220,217,249,s.stars*(.14+star.z*.56)))}
 const glow=ctx.createRadialGradient(center.x,center.y,r*.68,center.x,center.y,r*3.5);glow.addColorStop(0,rgba(255,208,133,.36*s.ignite));glow.addColorStop(.27,rgba(225,139,66,.22*s.ignite));glow.addColorStop(1,'rgba(226,132,66,0)');ctx.fillStyle=glow;ctx.fillRect(center.x-r*3.6,center.y-r*3.6,r*7.2,r*7.2);
 // Rotating, tilted rings. Rear halves render before the core; front halves render after.
 const yaw=s.spin*.72,tilt=lerp(1.25,.78,s.unfold),spin=-.28+s.spin*.12;
 function rings(front){
  for(let j=0;j<4;j++){const radius=r*(1.35+j*.26)*lerp(.72,1.22,s.unfold);ctx.lineWidth=j===0?1.8:.9;ctx.strokeStyle=rgba(255-j*22,219-j*30,156-j*27,(.78-j*.12)*s.ignite);
   ctx.beginPath();let open=false;
   for(let k=0;k<=120;k++){const a=k*TAU/120+yaw,px=radius*Math.cos(a),py=radius*Math.sin(a)*Math.cos(tilt),z=radius*Math.sin(a)*Math.sin(tilt),x=center.x+px*Math.cos(spin)-py*Math.sin(spin),y=center.y+px*Math.sin(spin)+py*Math.cos(spin);if((z>=0)===front){if(open)ctx.lineTo(x,y);else{ctx.moveTo(x,y);open=true}}else open=false}ctx.stroke();
  }
 }
 rings(false);
 const g=ctx.createRadialGradient(center.x-r*.34,center.y-r*.42,r*.04,center.x,center.y,r);g.addColorStop(0,'#302537');g.addColorStop(.42,'#181822');g.addColorStop(.83,'#0a0b10');g.addColorStop(1,'#030409');dot(ctx,center.x,center.y,r,g);
 ctx.save();ctx.beginPath();ctx.arc(center.x,center.y,r-.7,0,TAU);ctx.clip();
 for(const b of bands){const lon=b.lon+s.spin,x=Math.cos(b.lat)*Math.sin(lon),y=Math.sin(b.lat),z=Math.cos(b.lat)*Math.cos(lon);if(z>0)dot(ctx,center.x+r*x,center.y+r*y,b.size,rgba(237,185,121,z*.28*s.ignite*(1-s.unfold*.7)))}
 ctx.restore();
 ctx.beginPath();ctx.arc(center.x,center.y,r,0,TAU);ctx.strokeStyle=rgba(255,221,169,.84*s.ignite);ctx.lineWidth=1.4;ctx.stroke();rings(true);
 for(let j=0;j<3;j++){const radius=r*(2.1+j*.48)*s.rings,rotation=s.spin*.22+j*1.06;ctx.save();ctx.translate(center.x,center.y);ctx.rotate(rotation);ctx.beginPath();ctx.ellipse(0,0,radius,radius*.72,0,0,TAU);ctx.strokeStyle=rgba(180,169,220,s.unfold*(.24-j*.045));ctx.lineWidth=.65;ctx.stroke();const a=s.spin*.6+j*2.1;dot(ctx,Math.cos(a)*radius,Math.sin(a)*radius*.72,1.7,rgba(245,213,159,s.unfold*.9));ctx.restore()}
}
function play(manual=false){
 if(running||document.hidden||reduced()||(!manual&&disabled()))return;
 const stage=document.querySelector('.orbit-stage'),core=stage?.querySelector('.orbit-core');if(!stage||!core)return;
 const rect=core.getBoundingClientRect(),initialFocus=document.activeElement,app=document.getElementById('app'),nav=document.querySelector('.nav');
 const overlay=document.createElement('div');overlay.className='daymark-launch';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','Daymark startup animation');
 overlay.innerHTML='<canvas aria-hidden="true"></canvas><div class="launch-wordmark" aria-hidden="true"><span>DAYMARK</span><small>YOUR DAY IN ORBIT</small></div><button class="launch-skip" type="button">Skip <span>›</span></button>';
 document.body.append(overlay);
 const c=overlay.querySelector('canvas'),ctx=c.getContext('2d'),brand=overlay.querySelector('.launch-wordmark'),skip=overlay.querySelector('.launch-skip');
 if(!ctx){overlay.remove();return}
 const previousInert=[app?.inert,nav?.inert],priorOverflow=document.body.style.overflow;document.body.style.overflow='hidden';if(app)app.inert=true;if(nav)nav.inert=true;
 let frame=0,timeout=0,done=false,w=0,h=0,dpr=1;
 const finish=()=>{if(done)return;done=true;cancelAnimationFrame(frame);clearTimeout(timeout);document.removeEventListener('visibilitychange',hide);document.removeEventListener('keydown',escape);window.removeEventListener('pagehide',finish);overlay.remove();if(app)app.inert=previousInert[0];if(nav)nav.inert=previousInert[1];document.body.style.overflow=priorOverflow;running=null;if(initialFocus?.isConnected&&initialFocus!==document.body)initialFocus.focus({preventScroll:true})};
 const hide=()=>{if(document.hidden)finish()},escape=e=>{if(e.key==='Escape'){e.preventDefault();finish()}};
 running=finish;skip.addEventListener('click',finish);document.addEventListener('visibilitychange',hide);document.addEventListener('keydown',escape);window.addEventListener('pagehide',finish,{once:true});timeout=setTimeout(finish,2900);
 const start=performance.now();
 function draw(now){
  try{
   const s=timeline(now-start),cw=overlay.clientWidth,ch=overlay.clientHeight,ratio=Math.min(2,devicePixelRatio||1);
   if(w!==cw||h!==ch||dpr!==ratio){w=cw;h=ch;dpr=ratio;c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0)}
   const current=core.isConnected?core.getBoundingClientRect():rect,target={x:clamp(current.left+current.width/2,0,w),y:clamp(current.top+current.height/2,0,h),r:Math.max(22,current.width*.46)};
   paint(ctx,w,h,s,target);brand.style.opacity=String(s.ignite*(1-ease((s.t-.42)/.27)));brand.style.transform='translateY('+lerp(8,0,s.ignite)+'px)';overlay.style.opacity=String(1-s.reveal);
   if(s.t>=1){finish();return}frame=requestAnimationFrame(draw);
  }catch{finish()}
 }
 frame=requestAnimationFrame(draw);
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-intro-replay],[data-intro-toggle]');if(!b)return;if(b.hasAttribute('data-intro-toggle')){try{localStorage.setItem(KEY,disabled()?'0':'1')}catch{}settings();return}
 if(reduced()){message('Launch animation is disabled by Reduce Motion.');return}tab='today';render();window.scrollTo(0,0);requestAnimationFrame(()=>play(true));
});
window.DaymarkLaunch={settings,play};settings();
// Once per document launch, never on tab switches or data refresh. Skip OAuth callback loads.
const params=new URLSearchParams(location.search);if(!daymarkLaunchReturn&&!params.has('appupdate'))play();
})();