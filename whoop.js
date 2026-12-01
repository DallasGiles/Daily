(()=>{
'use strict';
const K='daymark.whoop.config.v1', M='daymark.whoop.metrics.v1';
const readStore=(k)=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}};
const store=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const remove=k=>{try{localStorage.removeItem(k)}catch{}};
let config=readStore(K), metrics=readStore(M), busy=false, error='', settingsOpen=false;
const safe=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=(v,suffix='',digits=0)=>typeof v==='number'&&Number.isFinite(v)?v.toFixed(digits)+suffix:'—';
function draw(){
 const target=document.getElementById('whoop-panel');
 if(!target)return;
 const cells=metrics?[
 ['Recovery',num(metrics.recovery,'%')],['Sleep score',num(metrics.sleepPerformance,'%')],['Strain',num(metrics.strain,'',1)],
 ['HRV',num(metrics.hrv,' ms')],['Resting HR',num(metrics.restingHR,' bpm')],['Sleep',typeof metrics.sleepMinutes==='number'?Math.floor(metrics.sleepMinutes/60)+'h '+Math.floor(metrics.sleepMinutes%60)+'m':'—'],
 ['Calories',num(metrics.calories,' kcal')]
 ]:[];
 const timestamp=metrics?.updated?new Date(metrics.updated).toLocaleString():'';
 target.innerHTML='<div class="row"><h2>WHOOP / Health</h2><button type="button" class="btn secondary" data-whoop="settings" style="padding:7px 10px;font-size:12px">Settings</button></div>'+
 (cells.length?'<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:18px 0">'+cells.map(([label,val])=>'<div><small>'+safe(label)+'</small><div style="font-size:20px;font-weight:700">'+safe(val)+'</div></div>').join('')+'</div><small>Latest cycle: '+safe(new Date(metrics.cycleStart).toLocaleDateString())+' · Updated '+safe(timestamp)+'</small>':'<p class="muted">Connect WHOOP to see recovery, sleep and strain alongside your routines.</p>')+
 (config?'<button class="btn secondary full" type="button" data-whoop="refresh" '+(busy?'disabled':'')+'>'+(busy?'Syncing…':'Refresh WHOOP data')+'</button>':'')+
 (error?'<p class="notice" role="status">'+safe(error)+'</p>':'')+
 ((!config||settingsOpen)?'<form id="whoop-form"><label class="field">Worker URL<input type="url" name="url" required placeholder="https://daymark-whoop.example.workers.dev" value="'+safe(config?.url||'')+'"></label><label class="field">Private Daymark access key<input type="password" name="key" required minlength="32" autocomplete="off" placeholder="Your private key" value=""></label><p class="notice">Stored on this device only, separate from backups. Never use your WHOOP password or client secret here.</p><button class="btn full" type="submit" '+(busy?'disabled':'')+'>Save connection settings</button></form>':'')+
 (config?'<button class="btn secondary full" type="button" data-whoop="connect" '+(busy?'disabled':'')+'>Authorize WHOOP</button><button class="btn danger full" type="button" data-whoop="disconnect" '+(busy?'disabled':'')+'>Disconnect WHOOP</button><button class="btn secondary full" type="button" data-whoop="forget" '+(busy?'disabled':'')+'>Clear this device’s connection</button>':'');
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
 if(action==='forget'){if(confirm('Clear WHOOP connection and readings from this device? This does not revoke access in WHOOP.')){config=null;metrics=null;remove(K);remove(M);error='';draw()}return}
 if(action==='disconnect'&&!confirm('Revoke WHOOP access and remove locally cached readings?'))return;
 busy=true;error='';draw();
 try{
  if(action==='refresh'){metrics=await request('/metrics');store(M,metrics)}
  if(action==='connect'){const r=await request('/connect','POST');const u=new URL(r.url);if(u.origin!=='https://api.prod.whoop.com'||u.pathname!=='/oauth/oauth2/auth')throw Error('Unexpected authorization URL');location.assign(u.href)}
  if(action==='disconnect'){await request('/disconnect','POST');metrics=null;config=null;remove(K);remove(M)}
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
 config={url:u.origin,key};store(K,config);metrics=null;remove(M);settingsOpen=false;error='';draw();
 }catch(e){error=e.message;draw()}
});
const app=document.querySelector('#app');
if(!app)return;
function mount(){if(document.querySelector('[data-tab="today"]')?.getAttribute('aria-current')!=='page')return;
 if(document.getElementById('whoop-panel'))return;
 const panel=document.createElement('section');panel.id='whoop-panel';panel.className='card';
 const hero=app.querySelector('.hero');if(hero)hero.after(panel);else app.append(panel);draw();
}
new MutationObserver(mount).observe(app,{childList:true});mount();
const result=new URL(location.href).searchParams.get('whoop');
if(result){const u=new URL(location.href);u.searchParams.delete('whoop');history.replaceState(null,'',u.href);if(result==='denied'){error='WHOOP authorization was declined.';draw()}}
if(config&&result!=='denied')act('refresh');
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&config&&(!metrics||Date.now()-Date.parse(metrics.updated)>900000))act('refresh')});
setInterval(()=>{if(!document.hidden&&config)act('refresh')},900000);
})();