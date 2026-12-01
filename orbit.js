(()=>{
'use strict';
const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}};
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const localDate=v=>{const d=new Date(v||'');return Number.isFinite(d.getTime())?dateKey(d):null};
const recoverColor=v=>!finite(v)?'#a1a3ae':v>=67?'#73dfab':v>=34?'#f1c46e':'#ff858e';
const colors={habits:'#e8c58e',planner:'#bc9afa',health:'#73dfab',weather:'#82baff',training:'#f6a273',history:'#a2a4d0',calendar:'#bc9afa'};
function snapshot(){
 const k=dateKey(),st=stats(k),p=state.priorities?.[k]||[],m=read('daymark.whoop.metrics.v1'),cfg=read('daymark.life.integration.v1')||{},wx=read('daymark.weather.cache.v1');
 const nodes=[{label:'Habits',value:st.done+'/'+st.total,action:'habits',color:colors.habits},{label:'Planner',value:p.filter(x=>x.done).length+'/'+p.length,action:'planner',color:colors.planner}];
 if(m&&finite(m.recovery))nodes.push({label:'WHOOP',value:Math.round(m.recovery)+'%',action:'health',color:recoverColor(m.recovery),fresh:localDate(m.sleepEnd||m.cycleStart)===k&&Date.now()-Date.parse(m.updated)<12*3600000});
 const loc=read('daymark.weather.location.v1');if(wx?.forecast?.current&&finite(wx.forecast.current.temperature_2m)&&(!loc||(wx.place?.latitude===loc.latitude&&wx.place?.longitude===loc.longitude)))nodes.push({label:'Weather',value:Math.round(wx.forecast.current.temperature_2m)+'°F',action:'weather',color:colors.weather,fresh:Date.now()-wx.saved<3600000});
 if(cfg.enabled?.strava===true){const days=new Set(Array.from({length:7},(_,i)=>shift(k,-i)));const rides=(state.life?.rides||[]).filter(x=>days.has(x.date));nodes.push({label:'Training',value:Math.round(rides.reduce((a,x)=>a+(finite(x.miles)?x.miles:0),0))+' mi',action:'training',color:colors.training,fresh:cfg.lastSync?.strava===k});}
 if(cfg.enabled?.google===true)nodes.push({label:'Schedule',value:String((state.life?.events||[]).filter(x=>x.date===k).length)+' events',action:'schedule',color:colors.calendar});
 const health=window.DaymarkAppleHealth?.snapshot();if(health)nodes.push({label:'Nutrition',value:health.value,action:'fuel',color:'#f5b6c9',fresh:health.fresh});
 nodes.push({label:'History',value:streaks().current+'d streak',action:'history',color:colors.history});
 return {st,nodes};
}
function random(seed){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296}}
function sky(){
 const r=random(621),pts=Array.from({length:156},()=>{const angle=r()*Math.PI*2,rad=34+Math.pow(r(),.7)*154;return {x:200+Math.cos(angle)*rad,y:185+Math.sin(angle)*rad*.87,o:.13+r()*.66,s:r()<.12?1.4:.45+r()*.45}});
 const lines=[];for(let i=0;i<pts.length;i++)for(let j=i+1;j<pts.length;j++){const a=pts[i],b=pts[j],d=Math.hypot(a.x-b.x,a.y-b.y);if(d<19&&r()<.34)lines.push('<path d="M'+a.x.toFixed(1)+' '+a.y.toFixed(1)+'L'+b.x.toFixed(1)+' '+b.y.toFixed(1)+'" stroke="#d3d3e0" stroke-width=".45" opacity=".19"/>')}
 const stars=pts.map(p=>'<circle cx="'+p.x.toFixed(1)+'" cy="'+p.y.toFixed(1)+'" r="'+p.s.toFixed(2)+'" fill="#e9e7f2" opacity="'+p.o.toFixed(2)+'"/>').join('');
 return '<svg class="orbit-sky" viewBox="0 0 400 370" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs><radialGradient id="orbit-glow"><stop stop-color="#e4b989" stop-opacity=".13"/><stop offset="1" stop-color="#111018" stop-opacity="0"/></radialGradient></defs><ellipse cx="200" cy="185" rx="155" ry="125" fill="url(#orbit-glow)"/><g class="orbit-stars">'+lines.join('')+stars+'</g><g fill="none" stroke="#b6a8c2" opacity=".23"><ellipse cx="200" cy="185" rx="88" ry="75" stroke-dasharray="2 7"/><ellipse cx="200" cy="185" rx="137" ry="112"/><ellipse cx="200" cy="185" rx="180" ry="148" stroke-dasharray="80 23 42 60"/></g><g class="orbit-track" fill="none" stroke="#e5d7bf" opacity=".65"><path d="M29 185A171 145 0 0 1 134 51" stroke-width=".7"/><circle cx="134" cy="51" r="2" fill="#fff4d9"/></g><g class="orbit-track back" fill="none" stroke="#aaa6c2" opacity=".55"><path d="M370 185A171 145 0 0 1 249 324" stroke-width=".7"/><circle cx="249" cy="324" r="1.9" fill="#f3edff"/></g></svg>';
}
function positions(count,angle=0){const rx=count>5?36:34,ry=35;return Array.from({length:count},(_,i)=>{const a=-Math.PI/2+i*2*Math.PI/count+angle;const depth=(Math.sin(a)+1)/2;return [50+rx*Math.cos(a),50+ry*Math.sin(a),depth]})}

let selected='overview',rotation=0,gesture=null,motion=0,suppressUntil=0,orbitNodes=[];
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const norm=a=>Math.atan2(Math.sin(a),Math.cos(a));
const fmtNum=(v,s='',d=0)=>finite(v)?v.toFixed(d)+s:'—';
const time=v=>finite(v)?Math.floor(Math.round(v)/60)+'h '+Math.round(v)%60+'m':'—';
const week=()=>Array.from({length:7},(_,j)=>shift(dateKey(),j-6));
const sum=(arr,key)=>arr.reduce((s,x)=>s+(finite(x[key])?x[key]:0),0);
const mean=arr=>{const a=arr.filter(finite);return a.length?a.reduce((s,x)=>s+x,0)/a.length:null};
function metric(label,value,color='#f1eee8'){return '<div class="orb-metric"><small>'+esc(label)+'</small><strong style="color:'+color+'">'+esc(value)+'</strong></div>'}
function grid(items){return '<div class="orb-metrics">'+items.map(x=>metric(...x)).join('')+'</div>'}
function bars(vals,label,unit,max,accent){
 const observed=vals.filter(finite),scale=max||Math.max(1,...observed),days=week();
 return '<div class="orb-chart" style="--accent:'+accent+'"><div class="row"><small>'+esc(label)+'</small><small>'+observed.length+'/7 days</small></div><div class="orb-bars" role="img" aria-label="'+esc(label+': '+vals.map((v,j)=>days[j]+': '+fmtNum(v,unit)).join(', '))+'">'+vals.map((v,j)=>'<div><span>'+esc(fmtNum(v,unit))+'</span><div class="orb-bar-track">'+(finite(v)?'<i style="height:'+Math.min(100,Math.max(0,v/scale*100))+'%"></i>':'<em>—</em>')+'</div><small>'+esc(new Date(days[j]+'T12:00:00').toLocaleDateString(undefined,{weekday:'short'}))+'</small></div>').join('')+'</div></div>';
}
function full(label,target){return '<button class="orb-link" data-tab="'+esc(target)+'">'+esc(label)+' <span>↗</span></button>'}
function jump(label,id){return '<button class="orb-link" data-orbit-jump="'+esc(id)+'">'+esc(label)+' <span>↓</span></button>'}
function details(action,st,nodes){
 const k=dateKey(),ds=week(),d=state.life||{},m=read('daymark.whoop.metrics.v1')||{},h=read('daymark.whoop.history.v1')||{},wx=read('daymark.weather.cache.v1')||{},cfg=read('daymark.life.integration.v1')||{},p=state.priorities?.[k]||[],r=(d.rides||[]).filter(x=>ds.includes(x.date)),hh=streaks(),node=nodes.find(n=>n.action===action);
 if(action==='health')return grid([['Recovery',fmtNum(m.recovery,'%'),recoverColor(m.recovery)],['Sleep',fmtNum(m.sleepPerformance,'%'),'#82baff'],['Strain',fmtNum(m.strain,'',1),'#e8c58e'],['HRV',fmtNum(m.hrv,' ms')],['Resting HR',fmtNum(m.restingHR,' bpm')],['Sleep time',time(m.sleepMinutes)]])+bars(ds.map(day=>h[day]?.recovery),'Recovery · 7 days','%',100,'#73dfab')+full('Open health dashboard','health');
 if(action==='training'){const latest=r.slice().sort((a,b)=>b.date.localeCompare(a.date)).find(x=>finite(x.watts));return grid([['Distance',fmtNum(sum(r,'miles'),' mi',1),'#f6a273'],['Moving time',time(sum(r,'minutes'))],['Rides',String(r.length)],['Latest avg power',fmtNum(latest?.watts,' W')]])+bars(ds.map(day=>sum(r.filter(x=>x.date===day),'miles')),'Daily cycling distance',' mi',null,'#f6a273')+(r.length?'<small class="orb-sub">Latest: '+esc(r.slice().sort((a,b)=>b.date.localeCompare(a.date))[0].name)+'</small>':'')+full('Open training dashboard','training')}
 if(action==='weather'){const c=wx.forecast?.current||{},v=wx.forecast?.daily||{};return '<small class="orb-sub">'+esc(wx.place?.name||'Selected city')+'</small>'+grid([['Temperature',fmtNum(c.temperature_2m,'°F'),'#82baff'],['Feels like',fmtNum(c.apparent_temperature,'°F')],['High / low',fmtNum(v.temperature_2m_max?.[0],'°')+' / '+fmtNum(v.temperature_2m_min?.[0],'°')],['Wind',fmtNum(c.wind_speed_10m,' mph')],['Precipitation',fmtNum(v.precipitation_probability_max?.[0],'%')],['Air quality',fmtNum(wx.air?.us_aqi)]])+full('Full forecast & city','weather-settings')}
 if(action==='habits'||action==='history'){const vals=ds.map(day=>{const x=stats(day);return x.total?x.pct:null});return grid([['Today',st.done+' / '+st.total,'#e8c58e'],['Current streak',String(hh.current)+' days'],['Best streak',String(hh.best)+' days'],['7-day average',fmtNum(mean(vals),'%')]])+bars(vals,'Habit completion','%',100,'#e8c58e')+(action==='habits'?jump('Go to daily checklist','rituals-start')+full('Customize habits','routine'):full('Open history','history'))}
 if(action==='planner'){return grid([['Done',String(p.filter(x=>x.done).length),'#bc9afa'],['Remaining',String(p.filter(x=>!x.done).length)]])+(p.length?p.map(x=>'<div class="orb-list"><span>'+ (x.done?'✓':'○')+'</span><span>'+esc(x.name||x.title||'Priority')+'</span></div>').join(''):'<p class="muted">No priorities set for today.</p>')+jump('Manage today’s priorities','dm-priorities')+full('Open planner','planner')}
 if(action==='schedule'){const e=(d.events||[]).filter(x=>x.date===k).sort((a,b)=>a.start.localeCompare(b.start));return grid([['Events today',String(e.length),'#bc9afa']])+e.slice(0,5).map(x=>'<div class="orb-list"><span>'+esc(x.start||'All day')+'</span><span>'+esc(x.title)+'</span></div>').join('')+full('Open calendar','planner')}
 if(action==='fuel'){return grid([['Latest totals',node?.value||'—','#f5b6c9']])+full('Open nutrition dashboard','fuel')}
 const highlights=nodes.filter(n=>['health','training','weather','planner','fuel','schedule'].includes(n.action));
 return '<div class="orb-overview">'+highlights.map(n=>'<button class="orb-overview-row" data-orbit="'+esc(n.action)+'" style="--accent:'+n.color+'"><span class="orb-dot"></span><span>'+esc(n.label)+'</span><strong>'+esc(n.value+(n.fresh===false?' *':''))+'</strong><span>›</span></button>').join('')+'</div>'+jump('Start your daily checklist','rituals-start');
}
let skyMarkup=null;
function drawOrbit(stage){
 if(!stage?.isConnected)return;
 const points=positions(orbitNodes.length,rotation);
 const buttons=stage.querySelectorAll('.orbit-node'),lines=stage.querySelectorAll('.orb-links line'),dots=stage.querySelectorAll('.orb-links circle');
 points.forEach(([x,y,z],j)=>{
  const b=buttons[j],l=lines[j],d=dots[j];
  if(b){b.style.left=x+'%';b.style.top=y+'%';b.style.setProperty('--depth',String(.9+.13*z));b.style.setProperty('--light',String(.82+.18*z));b.style.zIndex=String(4+Math.round(z*8)+(orbitNodes[j].action===selected?12:0))}
  if(l){l.setAttribute('x2',x);l.setAttribute('y2',y)}
  if(d){d.setAttribute('cx',x);d.setAttribute('cy',y)}
 });
 stage.style.setProperty('--orbit-angle',rotation+'rad');
 stage.style.setProperty('--parallax-x',Math.sin(rotation)*7+'px');
 stage.style.setProperty('--parallax-y',Math.cos(rotation)*3+'px');
}
function stopMotion(){if(motion){cancelAnimationFrame(motion);motion=0}}
function rotateTo(target,stage,duration=420){
 stopMotion();const start=rotation,delta=norm(target-start);
 if(reduced()||Math.abs(delta)<.001){rotation=norm(target);drawOrbit(stage);return}
 const t0=performance.now();
 const frame=t=>{if(!stage.isConnected){motion=0;return}const f=Math.min(1,(t-t0)/duration);rotation=norm(start+delta*(1-Math.pow(1-f,3)));drawOrbit(stage);if(f<1)motion=requestAnimationFrame(frame);else motion=0};
 motion=requestAnimationFrame(frame);
}
function bindStage(stage){
 stage.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||e.target.closest('.orb-controls'))return;
  stopMotion();gesture={id:e.pointerId,stage,x:e.clientX,y:e.clientY,angle:rotation,lastX:e.clientX,lastTime:performance.now(),velocity:0,dragging:false};
 });
 stage.addEventListener('pointermove',e=>{
  const g=gesture;if(!g||g.id!==e.pointerId||g.stage!==stage)return;
  const dx=e.clientX-g.x,dy=e.clientY-g.y;
  if(!g.dragging){if(Math.abs(dy)>9&&Math.abs(dy)>Math.abs(dx)){gesture=null;return}if(Math.abs(dx)<9||Math.abs(dx)<Math.abs(dy))return;g.dragging=true;stage.classList.add('orb-dragging');try{stage.setPointerCapture(e.pointerId)}catch{}}
  const scale=2*Math.PI/Math.max(stage.clientWidth,250),now=performance.now();
  const velocity=(e.clientX-g.lastX)*scale/Math.max(10,now-g.lastTime);g.velocity=.55*g.velocity+.45*velocity;g.lastX=e.clientX;g.lastTime=now;
  rotation=norm(g.angle+dx*scale);drawOrbit(stage);
 });
 const finish=(e,cancel=false)=>{
  const g=gesture;if(!g||g.id!==e.pointerId||g.stage!==stage)return;gesture=null;
  if(!g.dragging)return;stage.classList.remove('orb-dragging');suppressUntil=performance.now()+300;
  try{if(stage.hasPointerCapture(e.pointerId))stage.releasePointerCapture(e.pointerId)}catch{}
  if(!cancel&&!reduced()&&performance.now()-g.lastTime<100){const coast=Math.max(-1.1,Math.min(1.1,g.velocity*150));rotateTo(rotation+coast,stage,480)}
 };
 stage.addEventListener('pointerup',e=>finish(e));
 stage.addEventListener('pointercancel',e=>finish(e,true));
 stage.addEventListener('lostpointercapture',e=>finish(e,true));
 stage.addEventListener('pointerleave',e=>{if(gesture?.id===e.pointerId&&!gesture.dragging)gesture=null});
}
function mount(force=false){
 const el=document.getElementById('orbit-dashboard');if(!el)return;
 const {st,nodes}=snapshot();orbitNodes=nodes;const points=positions(nodes.length,rotation);
 if(selected!=='overview'&&!nodes.some(n=>n.action===selected))selected='overview';
 const active=nodes.find(n=>n.action===selected),accent=active?.color||'#e8c58e',detail=details(selected,st,nodes);
 const key=JSON.stringify({st,nodes,selected,detail});if(!force&&el.dataset.snapshot===key)return;el.dataset.snapshot=key;
 const focus=document.activeElement?.closest('[data-orbit]')?.dataset.orbit;
 if(!el.querySelector('.orbit-shell')){
 el.innerHTML='<section class="card orbit-shell" aria-label="Your daily constellation"><div class="orbit-head"><span>DAYMARK / ORBIT</span><span class="orbit-live">TODAY</span></div><div class="orbit-stage">'+(skyMarkup||(skyMarkup=sky()))+'<svg class="orb-links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg><button class="orbit-core" data-orbit="overview"><span class="orbit-disk"></span><span class="orbit-halo"></span><strong></strong><small>DAY COMPLETE</small></button><div class="orb-nodes"></div><div class="orbit-footer"></div></div><div class="orb-controls" aria-label="Orbit rotation"><button data-orbit-turn="left" aria-label="Rotate left">‹</button><button data-orbit-turn="reset" aria-label="Reset rotation">↺</button><button data-orbit-turn="right" aria-label="Rotate right">›</button></div></section><div class="orb-selector" aria-label="Select analytics"></div><section class="card orb-panel" id="orb-panel"></section>';bindStage(el.querySelector('.orbit-stage'));
 }
 el.closest('main')?.classList.add('orbit-enhanced');
 const core=el.querySelector('.orbit-core');core.querySelector('strong').textContent=st.pct+'%';core.setAttribute('aria-label','Overview, '+st.pct+' percent completed');core.setAttribute('aria-pressed',String(selected==='overview'));
 el.querySelector('.orb-links').innerHTML=nodes.map((n,j)=>'<line x1="50" y1="50" x2="'+points[j][0]+'" y2="'+points[j][1]+'" stroke="'+n.color+'" opacity="'+(selected===n.action?'.72':'.13')+'" stroke-width="'+(selected===n.action?'.34':'.16')+'" stroke-dasharray="1 .6"/><circle cx="'+points[j][0]+'" cy="'+points[j][1]+'" r=".65" fill="'+n.color+'" opacity=".5"/>').join('');
 el.querySelector('.orb-nodes').innerHTML=nodes.map((n,j)=>'<button class="orbit-node" data-orbit="'+esc(n.action)+'" style="left:'+points[j][0].toFixed(2)+'%;top:'+points[j][1].toFixed(2)+'%;--node:'+n.color+'" aria-pressed="'+(selected===n.action)+'" aria-label="'+esc(n.label+' '+n.value+(n.fresh===false?' cached':''))+'"><b>'+esc(n.label)+'</b><small>'+esc(n.value+(n.fresh===false?'*':''))+'</small></button>').join('');
 drawOrbit(el.querySelector('.orbit-stage'));
 el.querySelector('.orbit-footer').textContent=selected==='overview'?'DRAG TO ROTATE · TAP TO EXPLORE'+(nodes.some(n=>n.fresh===false)?' · * CACHED':''):active.label.toUpperCase()+' · TAP CORE FOR OVERVIEW';
 el.querySelector('.orb-selector').innerHTML=[{label:'Overview',action:'overview',color:'#e8c58e'},...nodes].map(n=>'<button data-orbit="'+n.action+'" aria-pressed="'+(selected===n.action)+'" style="--node:'+n.color+'">'+esc(n.label)+'</button>').join('');
 const panel=el.querySelector('.orb-panel');panel.style.setProperty('--accent',accent);panel.innerHTML='<div class="orb-panel-heading"><div><small>'+ (selected==='overview'?'TODAY AT A GLANCE':'SIGNAL / '+esc(active.label.toUpperCase()))+'</small><h2>'+esc(selected==='overview'?'Your daily signals':active.label)+'</h2></div>'+(selected!=='overview'?'<button class="orb-back" data-orbit="overview" aria-label="Return to overview">×</button>':'')+'</div>'+(active?.fresh===false?'<small class="orb-sub">Last available data · not confirmed current</small>':'')+detail;
 if(force&&!reduced())panel.animate?.([{opacity:.45,transform:'translateY(9px) scale(.985)'},{opacity:1,transform:'translateY(0) scale(1)'}],{duration:260,easing:'cubic-bezier(.2,.75,.25,1)'});
 if(focus&&force){const target=[...el.querySelectorAll('[data-orbit]')].find(x=>x.dataset.orbit===focus);target?.focus({preventScroll:true})}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-orbit],[data-orbit-jump],[data-orbit-turn]');if(!b)return;
 const stage=document.querySelector('#orbit-dashboard .orbit-stage');
 if(b.dataset.orbitTurn){if(!stage)return;const v=b.dataset.orbitTurn;rotateTo(v==='reset'?0:rotation+(v==='left'?-1:1)*Math.PI/3,stage);return}
 if(b.closest('.orbit-stage')&&performance.now()<suppressUntil&&e.detail!==0)return;
 if(b.dataset.orbitJump){document.getElementById(b.dataset.orbitJump)?.scrollIntoView({behavior:reduced()?'auto':'smooth',block:'start'});return}
 const action=b.dataset.orbit;selected=selected===action&&action!=='overview'?'overview':action;mount(true);
});
document.addEventListener('daymark:whoop',()=>mount());
window.DaymarkOrbit={mount:()=>mount()};mount();
})();