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
 if(wx?.forecast?.current&&finite(wx.forecast.current.temperature_2m))nodes.push({label:'Weather',value:Math.round(wx.forecast.current.temperature_2m)+'°F',action:'weather-settings',color:colors.weather,fresh:Date.now()-wx.saved<3600000});
 if(cfg.enabled?.strava===true){const days=new Set(Array.from({length:7},(_,i)=>shift(k,-i)));const rides=(state.life?.rides||[]).filter(x=>days.has(x.date));nodes.push({label:'Training',value:Math.round(rides.reduce((a,x)=>a+(finite(x.miles)?x.miles:0),0))+' mi',action:'training',color:colors.training,fresh:cfg.lastSync?.strava===k});}
 if(cfg.enabled?.google===true)nodes.push({label:'Schedule',value:String((state.life?.events||[]).filter(x=>x.date===k).length)+' events',action:'planner',color:colors.calendar});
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
function positions(count){const rx=count>5?35:34,ry=34;return Array.from({length:count},(_,i)=>{const a=-Math.PI/2+i*2*Math.PI/count;return [50+rx*Math.cos(a),50+ry*Math.sin(a)]})}
function kpi(n,description,bars){return '<button class="orbit-kpi" data-orbit="'+esc(n.action)+'" style="--accent:'+n.color+'"><label>'+esc(n.label)+'</label><strong>'+esc(n.value)+'</strong><small>'+esc(description)+'</small>'+(bars?'<span class="orbit-kpi-bars" aria-hidden="true">'+bars.map(v=>'<i style="height:'+Math.max(1,Math.min(100,v))+'%"></i>').join('')+'</span>':'')+'</button>'}
function mount(){
 const el=document.getElementById('orbit-dashboard');if(!el)return;
 const {st,nodes}=snapshot(),points=positions(nodes.length);
 const key=JSON.stringify({st,nodes});if(el.dataset.snapshot===key)return;el.dataset.snapshot=key;
 const buttons=nodes.map((n,i)=>'<button class="orbit-node" data-orbit="'+esc(n.action)+'" style="left:'+points[i][0].toFixed(2)+'%;top:'+points[i][1].toFixed(2)+'%;--node:'+n.color+'" aria-label="'+esc(n.label+' '+n.value+(n.fresh===false?' cached':''))+'"><b>'+esc(n.label)+'</b><small>'+esc(n.value+(n.fresh===false?'*':''))+'</small></button>').join('');
 const habitBars=Array.from({length:7},(_,i)=>stats(shift(dateKey(),i-6)).pct);
 const cards=nodes.filter(n=>['health','training','habits','planner','fuel'].includes(n.action)&&n.label!=='Schedule').map(n=>kpi(n,n.action==='health'?(n.fresh?'Recovery today':'Cached recovery'):n.action==='training'?(n.fresh?'Last 7 days':'Last 7 days · cached'):n.action==='habits'?'Today’s completion':n.action==='fuel'?(n.fresh?'Today’s nutrition':'Latest available totals'):'Today’s priorities',n.action==='habits'?habitBars:null)).join('');
 el.innerHTML='<section class="card orbit-shell" aria-label="Your daily constellation"><div class="orbit-head"><span>DAYMARK / ORBIT</span><span class="orbit-live">TODAY</span></div><div class="orbit-stage">'+sky()+'<button class="orbit-core" data-orbit="habits" aria-label="Daily habits '+st.pct+' percent completed"><span class="orbit-disk"></span><span class="orbit-halo"></span><strong>'+st.pct+'%</strong><small>DAY COMPLETE</small></button>'+buttons+'<div class="orbit-footer">SELECT A NODE TO EXPLORE'+(nodes.some(n=>n.fresh===false)?' · * CACHED':'')+'</div></div></section><div class="orbit-kpis">'+cards+'</div>';
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-orbit]');if(!b)return;const action=b.dataset.orbit;if(action==='habits'){document.getElementById('daily-habits')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});return}if(['planner','health','weather-settings','training','history','fuel'].includes(action)){tab=action;render();window.scrollTo(0,0)}});
document.addEventListener('daymark:whoop',mount);
window.DaymarkOrbit={mount};mount();
})();