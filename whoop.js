(()=>{
'use strict';
const K='daymark.whoop.config.v1', M='daymark.whoop.metrics.v1', H='daymark.whoop.history.v1';
const readStore=(k)=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}};
const store=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const remove=k=>{try{localStorage.removeItem(k)}catch{}};
let config=readStore(K), metrics=readStore(M), busy=false, error='', settingsOpen=false;
const safe=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=(v,suffix='',digits=0)=>typeof v==='number'&&Number.isFinite(v)?v.toFixed(digits)+suffix:'—';
const isNum=v=>typeof v==='number'&&Number.isFinite(v);
let history=readStore(H)||{};
function day(m){
 const d=new Date(m?.sleepEnd||m?.cycleStart||'');
 if(!Number.isFinite(d.getTime()))return null;
 return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function record(m){
 const k=day(m);if(!k)return;
 const prev=history[k]||{};
 const next={...prev};
 for(const field of ['hrv','restingHR','recovery','sleepPerformance','sleepMinutes','strain','calories'])if(isNum(m[field])&&m[field]>=0)next[field]=m[field];
 if(!Object.keys(next).length)return;
 history[k]=next;
 const keys=Object.keys(history).sort();
 for(const old of keys.slice(0,-90))delete history[old];
 store(H,history);
}
function baseline(m,field){
 const k=day(m);if(!k)return null;
 const cutoff=new Date(k+'T12:00:00');cutoff.setDate(cutoff.getDate()-30);
 const floor=day({cycleStart:cutoff});
 const vals=Object.keys(history).filter(d=>d<k&&d>=floor).map(d=>history[d][field]).filter(v=>isNum(v)&&v>0).sort((a,b)=>a-b);
 if(vals.length<7)return null;
 const mid=Math.floor(vals.length/2);
 return vals.length%2?vals[mid]:(vals[mid-1]+vals[mid])/2;
}
function recoveryZone(v){return !isNum(v)?['neutral','Not scored']:v>=67?['good','High recovery']:v>=34?['warn','Moderate recovery']:['low','Low recovery']}
function sleepZone(v){return !isNum(v)?['neutral','Not scored']:v>=85?['good','Optimal']:v>=70?['warn','Sufficient']:['low','Poor']}
function strainZone(v,r){
 if(!isNum(v))return ['neutral','Not scored'];
 const level=v<10?'Light':v<14?'Moderate':v<18?'High':'All out';
 if(!isNum(r))return ['info',level];
 const cap=r<34?10:r<67?14:22;
 const floor=r<34?0:r<67?10:14;
 return v>=cap?['warn',level+' · above zone']:v<floor?['info',level+' · below zone']:['good',level+' · within zone'];
}
function personalZone(v,b,field){
 if(!isNum(v))return ['neutral','Not scored'];
 if(!isNum(b))return ['neutral','Building baseline'];
 if(field==='hrv'){
  const delta=(v-b)/b;
  return delta<=-.20?['low','Well below baseline']:delta<=-.10?['warn','Below baseline']:['good',delta>=.10?'Above baseline':'Near baseline'];
 }
 const delta=v-b;
 return delta>=5?['low','Well above baseline']:delta>=3?['warn','Above baseline']:['good',delta<=-3?'Below baseline':'Near baseline'];
}
const style=document.createElement('style');
style.textContent='#whoop-panel{--wg:#177746;--ww:#916400;--wl:#bd343d;--wi:#2966a0;--wn:var(--muted)}#whoop-panel .wm-good{color:var(--wg)}#whoop-panel .wm-warn{color:var(--ww)}#whoop-panel .wm-low{color:var(--wl)}#whoop-panel .wm-info{color:var(--wi)}#whoop-panel .wm-neutral{color:var(--ink)}#whoop-panel .wm-note{font-size:11px;line-height:1.3;display:block;overflow-wrap:anywhere;margin-top:3px}#whoop-panel .wm-value{font-size:20px;font-weight:750;letter-spacing:-.5px;overflow-wrap:anywhere}@media(prefers-color-scheme:dark){#whoop-panel{--wg:#63d899;--ww:#f2ca58;--wl:#ff8585;--wi:#8cbdf2}}';
document.head.append(style);
if(metrics)record(metrics);
function draw(){
 document.dispatchEvent(new Event('daymark:whoop'));
 const target=document.getElementById('whoop-panel');
 if(!target)return;const managing=tab==='whoop-settings';if(!managing&&!metrics){target.innerHTML='';target.hidden=true;return}target.hidden=false;
 const cells=metrics?[
 ['Recovery',num(metrics.recovery,'%'),recoveryZone(metrics.recovery)],['Sleep score',num(metrics.sleepPerformance,'%'),sleepZone(metrics.sleepPerformance)],['Strain',num(metrics.strain,'',1),strainZone(metrics.strain,metrics.recovery)],
 ['HRV',num(metrics.hrv,' ms'),personalZone(metrics.hrv,baseline(metrics,'hrv'),'hrv')],['Resting HR',num(metrics.restingHR,' bpm'),personalZone(metrics.restingHR,baseline(metrics,'restingHR'),'restingHR')],['Sleep',isNum(metrics.sleepMinutes)?Math.floor(metrics.sleepMinutes/60)+'h '+Math.floor(metrics.sleepMinutes%60)+'m':'—',['info','Duration']],
 ['Calories',num(metrics.calories,' kcal'),['neutral','Energy expenditure']]
 ]:[];
 const timestamp=metrics?.updated?new Date(metrics.updated).toLocaleString():'';
 target.innerHTML='<div class="row"><h2>WHOOP / Health</h2>'+(managing?'<button type="button" class="btn secondary" data-whoop="settings" style="padding:7px 10px;font-size:12px">Edit connection</button>':'')+'</div>'+
 (cells.length?'<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:18px 0">'+cells.map(([label,val,[tone,note]])=>'<div><small>'+safe(label)+'</small><div class="wm-value wm-'+tone+'">'+safe(val)+'</div><small class="wm-note">'+safe(note)+'</small></div>').join('')+'</div><small>Latest cycle: '+safe(new Date(metrics.cycleStart).toLocaleDateString())+' · Updated '+safe(timestamp)+'</small><p class="notice">HRV and resting HR use your prior 30 days of saved readings (7 days minimum). Strain zones are estimates based on recovery, not a live WHOOP target.</p>':'<p class="muted">Connect WHOOP to see recovery, sleep and strain alongside your routines.</p>')+
 (config?'<button class="btn secondary full" type="button" data-whoop="refresh" '+(busy?'disabled':'')+'>'+(busy?'Syncing…':'Refresh WHOOP data')+'</button>':'')+
 (error?'<p class="notice" role="status">'+safe(error)+'</p>':'')+
 ((managing&&(!config||settingsOpen))?'<form id="whoop-form"><label class="field">Worker URL<input type="url" name="url" required placeholder="https://daymark-whoop.example.workers.dev" value="'+safe(config?.url||'')+'"></label><label class="field">Private Daymark access key<input type="password" name="key" required minlength="32" autocomplete="off" placeholder="Your private key" value=""></label><p class="notice">Stored on this device only, separate from backups. Never use your WHOOP password or client secret here.</p><button class="btn full" type="submit" '+(busy?'disabled':'')+'>Save connection settings</button></form>':'')+
 (managing&&config?'<button class="btn secondary full" type="button" data-whoop="connect" '+(busy?'disabled':'')+'>Authorize WHOOP</button><button class="btn danger full" type="button" data-whoop="disconnect" '+(busy?'disabled':'')+'>Disconnect WHOOP</button><button class="btn secondary full" type="button" data-whoop="forget" '+(busy?'disabled':'')+'>Clear this device’s connection</button>':'');
}
async function request(path,method='GET'){
 if(!config)throw Error('Save connection settings first.');
 const response=await fetch(config.url+path,{method,headers:{Authorization:'Bearer '+config.key},cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(25000)});
 const value=await response.json();
 if(!response.ok)throw Error(value.error||'WHOOP request failed');
 return value;
}
async function act(action){
 if(busy)return;
 if(action==='settings'){settingsOpen=!settingsOpen;draw();return}
 if(action==='forget'){if(confirm('Clear WHOOP connection and readings from this device? This does not revoke access in WHOOP.')){config=null;metrics=null;remove(K);remove(M);remove(H);history={};error='';draw()}return}
 if(action==='disconnect'&&!confirm('Revoke WHOOP access and remove locally cached readings?'))return;
 busy=true;error='';draw();
 try{
  if(action==='refresh'){metrics=await request('/metrics');record(metrics);store(M,metrics)}
  if(action==='connect'){const r=await request('/connect','POST');const u=new URL(r.url);if(u.origin!=='https://api.prod.whoop.com'||u.pathname!=='/oauth/oauth2/auth')throw Error('Unexpected authorization URL');location.assign(u.href)}
  if(action==='disconnect'){await request('/disconnect','POST');metrics=null;config=null;remove(K);remove(M);remove(H);history={}}
 }catch(e){error=e.message||'Connection unavailable. Try again.'}
 finally{busy=false;draw()}
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-whoop]');if(b)act(b.dataset.whoop)});
document.addEventListener('submit',e=>{
 if(e.target.id!=='whoop-form')return;e.preventDefault();
 const fd=new FormData(e.target);
 try{
 const u=new URL(String(fd.get('url')).trim()),key=String(fd.get('key'));
 if(u.protocol!=='https:'||!u.hostname.endsWith('.workers.dev')||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Enter the HTTPS workers.dev address without any path.');
 if(key.length<32)throw Error('Use a private key at least 32 characters long.');
 if(config&&(config.url!==u.origin||config.key!==key)){remove(H);history={}}config={url:u.origin,key};store(K,config);metrics=null;remove(M);settingsOpen=false;error='';draw();
 }catch(e){error=e.message;draw()}
});
const app=document.querySelector('#app');
if(!app)return;
function mount(){if(!['health','whoop-settings'].includes(tab))return;
 if(document.getElementById('whoop-panel'))return;
 const panel=document.createElement('section');panel.id='whoop-panel';panel.className='card';
 const detail=document.getElementById(tab==='whoop-settings'?'dm-whoop-settings':'dm-health-detail');if(detail)detail.before(panel);else app.append(panel);draw();
}
new MutationObserver(mount).observe(app,{childList:true});mount();
const result=new URL(location.href).searchParams.get('whoop');
if(result){const u=new URL(location.href);u.searchParams.delete('whoop');window.history.replaceState(null,'',u.href);if(result==='connected'){remove(H);history={};remove(M);metrics=null;draw()}if(result==='denied'){error='WHOOP authorization was declined.';draw()}}
if(config&&result!=='denied')act('refresh');
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&config&&(!metrics||Date.now()-Date.parse(metrics.updated)>900000))act('refresh')});
setInterval(()=>{if(!document.hidden&&config)act('refresh')},900000);
})();