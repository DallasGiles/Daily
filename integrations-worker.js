// Optional Daymark integration bridge. Separate from the working WHOOP Worker.
const APP='https://dallasgiles.github.io/Daily/', ORIGIN=new URL(APP).origin;
const hdr={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','Access-Control-Allow-Origin':ORIGIN,'Vary':'Origin','Access-Control-Allow-Headers':'Authorization,Content-Type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
const json=(d,status=200)=>new Response(JSON.stringify(d),{status,headers:{...hdr,'Content-Type':'application/json'}});
const redir=v=>new Response(null,{status:303,headers:{...hdr,Location:APP+'?integration='+encodeURIComponent(v)}});
const digest=async s=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
async function auth(req,e){const a=req.headers.get('Authorization')||'';if(!e.INTEGRATION_KEY||e.INTEGRATION_KEY.length<32||!a.startsWith('Bearer '))return false;const x=await digest(a.slice(7)),y=await digest(e.INTEGRATION_KEY);let z=0;for(let i=0;i<x.length;i++)z|=x[i]^y[i];return z===0}
const providers={
 google:{auth:'https://accounts.google.com/o/oauth2/v2/auth',token:'https://oauth2.googleapis.com/token',scope:'https://www.googleapis.com/auth/calendar.events.readonly',id:'GOOGLE_CLIENT_ID',secret:'GOOGLE_CLIENT_SECRET'},
 strava:{auth:'https://www.strava.com/oauth/authorize',token:'https://www.strava.com/oauth/token',scope:'activity:read_all',id:'STRAVA_CLIENT_ID',secret:'STRAVA_CLIENT_SECRET'}
};
async function init(db){await db.batch([db.prepare('CREATE TABLE IF NOT EXISTS life_state (id TEXT PRIMARY KEY, provider TEXT NOT NULL, expiry INTEGER NOT NULL)'),db.prepare('CREATE TABLE IF NOT EXISTS life_tokens (provider TEXT PRIMARY KEY, access TEXT NOT NULL, refresh TEXT NOT NULL, expiry INTEGER NOT NULL, athlete TEXT, lease INTEGER NOT NULL DEFAULT 0)')])}
function callback(e,p){const u=new URL(e.WORKER_ORIGIN.trim());if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Invalid Worker origin');return new URL('/'+p+'/callback',u).href}
async function token(e,p,fields,old){const cfg=providers[p],r=await fetch(cfg.token,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:e[cfg.id],client_secret:e[cfg.secret],...fields})});if(!r.ok)throw Error('Token exchange failed ('+r.status+')');const t=await r.json();const refresh=t.refresh_token||old?.refresh;if(!t.access_token||!refresh||!Number.isFinite(Number(t.expires_in)))throw Error('Token response incomplete');return {access:t.access_token,refresh,expiry:Date.now()+Number(t.expires_in)*1000,athlete:t.athlete?.id!=null?String(t.athlete.id):old?.athlete||null}}
async function access(e,p){let row=await e.DB.prepare('SELECT * FROM life_tokens WHERE provider=?').bind(p).first(),now=Date.now();if(!row)return null;if(row.expiry>now+60000)return row.access;const lease=now+90000;const lock=await e.DB.prepare('UPDATE life_tokens SET lease=? WHERE provider=? AND lease<? AND expiry<=?').bind(lease,p,now,now+60000).run();if(!lock.meta.changes)throw Error('Sync in progress; retry shortly');try{row=await e.DB.prepare('SELECT * FROM life_tokens WHERE provider=? AND lease=?').bind(p,lease).first();if(!row)return null;const t=await token(e,p,{grant_type:'refresh_token',refresh_token:row.refresh},row);const save=await e.DB.prepare('UPDATE life_tokens SET access=?,refresh=?,expiry=?,athlete=?,lease=0 WHERE provider=? AND lease=?').bind(t.access,t.refresh,t.expiry,t.athlete,p,lease).run();return save.meta.changes?t.access:null}catch(err){await e.DB.prepare('UPDATE life_tokens SET lease=0 WHERE provider=? AND lease=?').bind(p,lease).run();throw err}}
async function api(url,a){const r=await fetch(url,{headers:{Authorization:'Bearer '+a,Accept:'application/json'}});if(!r.ok)throw Error('Provider request failed ('+r.status+')');return r.json()}
function dayShift(s,n){const d=new Date(s+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
function zoned(iso,tz){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(iso));const o=Object.fromEntries(parts.map(x=>[x.type,x.value]));return {date:o.year+'-'+o.month+'-'+o.day,time:o.hour+':'+o.minute}}
async function calendar(a,day,tz){
 const lo=dayShift(day,-1)+'T00:00:00Z',hi=dayShift(day,16)+'T00:00:00Z',last=dayShift(day,14);let events=[],page='',complete=true;
 for(let i=0;i<5;i++){let u=new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events');u.search=new URLSearchParams({timeMin:lo,timeMax:hi,singleEvents:'true',orderBy:'startTime',maxResults:'250',timeZone:tz,...(page?{pageToken:page}:{})});const r=await api(u,a);
 for(const x of r.items||[]){if(x.status==='cancelled'||!x.start||!x.end)continue;
 const start=x.start.date?{date:x.start.date,time:''}:zoned(x.start.dateTime,tz),end=x.end.date?{date:dayShift(x.end.date,-1),time:''}:zoned(x.end.dateTime,tz);
 const from=start.date<day?day:start.date,to=end.date>last?last:end.date;
 for(let d=from;d<=to;d=dayShift(d,1)){if(d!==start.date&&d===end.date&&end.time==='00:00')continue;events.push({id:'google:'+String(x.id).slice(0,125)+':'+d,title:String(x.summary||'Busy').slice(0,120),date:d,start:d===start.date?start.time:'',end:d===end.date?end.time:''})}
 }page=r.nextPageToken||'';if(!page)break;if(i===4)complete=false}
 return {events,complete};
}
const good=x=>typeof x==='number'&&Number.isFinite(x);
// Best contiguous elapsed-time 20-minute mean; zeros count, long gaps invalidate a window.
function best20(t,w){
 if(!Array.isArray(t)||!Array.isArray(w)||t.length!==w.length||t.length<2||t.length>100000)return null;
 let best=null,buf=new Float64Array(1200),head=0,count=0,total=0;
 for(let j=0;j<t.length-1;j++){const dt=t[j+1]-t[j],v=w[j];if(!Number.isInteger(t[j])||!Number.isInteger(t[j+1])||dt<1||dt>5||!good(v)||v<0||v>2500){head=0;count=0;total=0;continue}
 for(let k=0;k<dt;k++){if(count===1200)total-=buf[head];else count++;buf[head]=v;total+=v;head=(head+1)%1200;if(count===1200)best=Math.max(best??0,total/1200)}}
 return best===null?null:Math.round(best*10)/10;
}
async function recordedPower(a,id){
 try{const u=new URL('https://www.strava.com/api/v3/activities/'+id+'/streams');u.search=new URLSearchParams({keys:'time,watts',key_by_type:'true'});const r=await fetch(u,{headers:{Authorization:'Bearer '+a,Accept:'application/json'},signal:AbortSignal.timeout(6500)});if(!r.ok)return null;const s=await r.json();return best20(s.time?.data,s.watts?.data)}catch{return null}
}
async function rides(a,day){const after=Math.floor(new Date(dayShift(day,-30)+'T00:00:00Z').getTime()/1000);let out=[],complete=true;
 for(let page=1;page<=3;page++){const u=new URL('https://www.strava.com/api/v3/athlete/activities');u.search=new URLSearchParams({after:String(after),per_page:'100',page:String(page)});let rows=await api(u,a);if(!Array.isArray(rows))throw Error('Unexpected activities response');for(const x of rows){if(!['Ride','VirtualRide','MountainBikeRide','GravelRide','EBikeRide','EMountainBikeRide','Velomobile','Handcycle'].includes(x.sport_type||x.type))continue;const date=String(x.start_date_local||x.start_date||'').slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!good(x.distance)||!good(x.moving_time))continue;out.push({id:'strava:'+String(x.id_str||x.id),name:String(x.name||'Ride').slice(0,120),date,miles:x.distance/1609.344,minutes:x.moving_time/60,watts:good(x.average_watts)?x.average_watts:null,deviceWatts:x.device_watts===true,sportType:String(x.sport_type||x.type),apiSynced:true})}if(rows.length<100)break;if(page===3)complete=false}const candidates=out.filter(x=>x.deviceWatts&&['Ride','VirtualRide','MountainBikeRide','GravelRide'].includes(x.sportType)&&x.minutes>=20&&good(x.watts)&&/^strava:\d+$/.test(x.id)).sort((a,b)=>b.watts-a.watts).slice(0,3);await Promise.all(candidates.map(async x=>{const v=await recordedPower(a,x.id.slice(7));if(v!==null)x.power20=v}));return {rides:out,complete}}

const HEALTH_LIMITS={calories:20000,protein:1000,carbs:2000,fat:1000,water:20000,weight:1500};
function validHealthDate(d){return typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d}
function healthPayload(v,now=Date.now()){if(!v||typeof v!=='object'||Array.isArray(v)||!validHealthDate(v.date))return null;const day=Date.parse(v.date),today=Date.parse(new Date(now).toISOString().slice(0,10));if(day<today-30*86400000||day>today+86400000)return null;const result={};for(const [k,x] of Object.entries(v)){if(k==='date')continue;if(!Object.hasOwn(HEALTH_LIMITS,k)||typeof x!=='number'||!Number.isFinite(x)||x<0||x>HEALTH_LIMITS[k]||(k==='weight'&&x===0))return null;result[k]=x}return Object.keys(result).length?result:null}
async function healthRoute(req,e,action){
 if(!e.DB)return json({error:'Database unavailable'},503);
 if(action==='upload'&&req.method==='POST'){
  if(!e.HEALTH_UPLOAD_KEY||e.HEALTH_UPLOAD_KEY.length<32)return json({error:'Health upload not configured'},503);
  if(!await auth(req,{INTEGRATION_KEY:e.HEALTH_UPLOAD_KEY}))return json({error:'Invalid health upload key'},401);
  if(!req.headers.get('Content-Type')?.toLowerCase().startsWith('application/json'))return json({error:'Expected JSON'},415);
  const reader=req.body?.getReader();if(!reader)return json({error:'Missing JSON'},400);
  let chunks=[],length=0;while(true){const r=await reader.read();if(r.done)break;length+=r.value.length;if(length>4096){await reader.cancel();return json({error:'Payload too large'},413)}chunks.push(r.value)}
  const bytes=new Uint8Array(length);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}
  let v;try{v=JSON.parse(new TextDecoder().decode(bytes))}catch{return json({error:'Invalid JSON'},400)}
  const fields=healthPayload(v);if(!fields)return json({error:'Invalid date or totals; use numeric values and documented units'},400);
  await e.DB.prepare('CREATE TABLE IF NOT EXISTS health_daily (day TEXT PRIMARY KEY, payload TEXT NOT NULL, updated INTEGER NOT NULL)').run();
  await e.DB.batch([e.DB.prepare('INSERT INTO health_daily (day,payload,updated) VALUES (?,?,?) ON CONFLICT(day) DO UPDATE SET payload=excluded.payload,updated=excluded.updated').bind(v.date,JSON.stringify(fields),Date.now()),e.DB.prepare('DELETE FROM health_daily WHERE day < ?').bind(dayShift(new Date().toISOString().slice(0,10),-30))]);
  return json({ok:true,date:v.date});
 }
 if(!await auth(req,e))return json({error:'Invalid integration key'},401);
 if(!['data','clear'].includes(action))return json({error:'Not found'},404);
 await e.DB.prepare('CREATE TABLE IF NOT EXISTS health_daily (day TEXT PRIMARY KEY, payload TEXT NOT NULL, updated INTEGER NOT NULL)').run();
 if(action==='clear'&&req.method==='POST'){await e.DB.prepare('DELETE FROM health_daily').run();return json({ok:true})}
 if(action==='data'&&req.method==='GET'){
  await e.DB.prepare('DELETE FROM health_daily WHERE day < ?').bind(dayShift(new Date().toISOString().slice(0,10),-30)).run();
  const rows=await e.DB.prepare('SELECT day,payload,updated FROM health_daily ORDER BY day DESC LIMIT 32').all();return json({days:rows.results.map(x=>({date:x.day,...JSON.parse(x.payload),updated:x.updated})),uploadConfigured:Boolean(e.HEALTH_UPLOAD_KEY?.length>=32)});
 }
 return json({error:'Not found'},404);
}

export default {async fetch(req,e){const url=new URL(req.url),parts=url.pathname.split('/').filter(Boolean),[p,action]=parts;
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:hdr});
 if(url.pathname==='/')return json({service:'Daymark integrations',version:'3.12-benchmarks',ready:Boolean(e.DB&&e.INTEGRATION_KEY?.length>=32&&e.WORKER_ORIGIN)});
 if(p==='health'&&parts.length===2){try{return await healthRoute(req,e,action)}catch{return json({error:'Health sync unavailable'},502)}}
 if(!e.DB||!e.INTEGRATION_KEY||e.INTEGRATION_KEY.length<32||!e.WORKER_ORIGIN)return json({error:'Integration Worker configuration incomplete'},503);
 let stage='routing';
 try{
 if(p==='strava'&&action==='webhook'){
 if(req.method==='GET'&&e.STRAVA_VERIFY_TOKEN&&url.searchParams.get('hub.verify_token')===e.STRAVA_VERIFY_TOKEN&&url.searchParams.get('hub.mode')==='subscribe')return json({'hub.challenge':url.searchParams.get('hub.challenge')});
 if(req.method==='POST'&&e.STRAVA_SUBSCRIPTION_ID){const v=await req.json();if(String(v.subscription_id)!==String(e.STRAVA_SUBSCRIPTION_ID))return json({error:'Unknown subscription'},403);if(v.object_type==='athlete'&&v.aspect_type==='update'&&v.updates?.authorized==='false'){await init(e.DB);await e.DB.prepare('DELETE FROM life_tokens WHERE provider=? AND athlete=?').bind('strava',String(v.owner_id)).run()}return json({ok:true})}
 return json({error:'Invalid webhook'},403)}
 if(!Object.hasOwn(providers,p)||parts.length!==2)return json({error:'Not found'},404);
 const cfg=providers[p];if(!e[cfg.id]||!e[cfg.secret])return json({error:p+' credentials not configured'},503);
 if(action==='callback'&&req.method==='GET'){
 stage='database initialization';await init(e.DB);stage='OAuth state validation';const state=url.searchParams.get('state')||'',code=url.searchParams.get('code');
 const result=await e.DB.prepare('DELETE FROM life_state WHERE id=? AND provider=? AND expiry>?').bind(state,p,Date.now()).run();if(!result.meta.changes||!code){console.warn('Daymark OAuth state expired, invalid or consent denied');return json({error:'Authorization expired or declined. Return to Daymark and authorize again.'},400)}
 if(p==='strava'&&!String(url.searchParams.get('scope')||'').split(',').includes('activity:read_all'))return json({error:'Strava activity permission missing. Authorize again and allow access to private activities.'},400);
 stage='OAuth token exchange';const t=await token(e,p,{grant_type:'authorization_code',code,redirect_uri:callback(e,p)});stage='saving authorization';
 await e.DB.prepare('INSERT OR REPLACE INTO life_tokens (provider,access,refresh,expiry,athlete,lease) VALUES (?,?,?,?,?,0)').bind(p,t.access,t.refresh,t.expiry,t.athlete).run();return redir(p)}
 stage='access key validation';if(!await auth(req,e))return json({error:'Invalid integration key'},401);
 stage='database initialization';await init(e.DB);
 if(action==='connect'&&req.method==='POST'){
 stage='creating OAuth state';const state=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
 await e.DB.batch([e.DB.prepare('DELETE FROM life_state WHERE provider=? OR expiry<?').bind(p,Date.now()),e.DB.prepare('INSERT INTO life_state VALUES (?,?,?)').bind(state,p,Date.now()+600000)]);
 stage='building authorization URL';const u=new URL(cfg.auth);u.search=new URLSearchParams({client_id:e[cfg.id],redirect_uri:callback(e,p),response_type:'code',scope:cfg.scope,state,...(p==='google'?{access_type:'offline',prompt:'consent'}:{approval_prompt:'force'})});return json({url:u.href})}
 if(action==='disconnect'&&req.method==='POST'){
 const row=await e.DB.prepare('SELECT * FROM life_tokens WHERE provider=?').bind(p).first();
 if(row){if(p==='google'){const r=await fetch('https://oauth2.googleapis.com/revoke',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({token:row.refresh})});if(!r.ok&&r.status!==400)return json({error:'Provider revocation failed'},502)}else{const a=await access(e,p);if(a){const r=await fetch('https://www.strava.com/oauth/deauthorize',{method:'POST',headers:{Authorization:'Bearer '+a}});if(!r.ok&&r.status!==401)return json({error:'Provider revocation failed'},502)}}}
 await e.DB.batch([e.DB.prepare('DELETE FROM life_tokens WHERE provider=?').bind(p),e.DB.prepare('DELETE FROM life_state WHERE provider=?').bind(p)]);return json({ok:true})}
 if(action==='data'&&req.method==='GET'){const day=url.searchParams.get('date'),tz=url.searchParams.get('tz')||'America/Denver';if(!/^\d{4}-\d{2}-\d{2}$/.test(day||'')||!Number.isFinite(Date.parse(day)))return json({error:'Invalid date'},400);try{new Intl.DateTimeFormat('en',{timeZone:tz})}catch{return json({error:'Invalid time zone'},400)}
 stage='loading or refreshing access token';const a=await access(e,p);if(!a)return json({error:'Provider not connected. Authorize first.',disconnected:true},409);
 stage='retrieving provider data';return json(p==='google'?await calendar(a,day,tz):await rides(a,day))}
 return json({error:'Not found'},404);
 }catch(err){const msg=String(err?.message||'');const safe=/^(?:Token exchange failed \(\d{3}\)|Provider request failed \(\d{3}\)|Token response incomplete|Invalid Worker origin|Sync in progress; retry shortly|Unexpected activities response)$/.test(msg)?msg:'';const label='Integration failed at '+stage+(safe?': '+safe:'');console.error('Daymark integration:',stage,safe||'internal error');return json({error:label,stage},502)}
}};
