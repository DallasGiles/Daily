// Daymark personal WHOOP bridge. Deploy as a Cloudflare Worker, not on GitHub Pages.
const APP = 'https://dallasgiles.github.io/Daily/';
const ORIGIN = new URL(APP).origin;
const API = 'https://api.prod.whoop.com/developer/v2';
const OAUTH = 'https://api.prod.whoop.com/oauth/oauth2';
const SCOPES = 'offline read:recovery read:cycles read:sleep';
const headers = {'Cache-Control':'no-store','Referrer-Policy':'no-referrer','Access-Control-Allow-Origin':ORIGIN,'Vary':'Origin','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
const json = (data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json'}});
const redirect = (url)=>new Response(null,{status:303,headers:{...headers,Location:url}});
const digest = async s=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
async function authorized(req,env){
  const key = req.headers.get('Authorization')||'';
  if(!env.DAYMARK_KEY || env.DAYMARK_KEY.length<32 || !key.startsWith('Bearer '))return false;
  const a=await digest(key.slice(7)),b=await digest(env.DAYMARK_KEY);
  let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;
}
async function init(db){
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS oauth_state (id TEXT PRIMARY KEY, expires INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS whoop_token (id INTEGER PRIMARY KEY, access TEXT NOT NULL, refresh TEXT NOT NULL, expires INTEGER NOT NULL, lease INTEGER NOT NULL DEFAULT 0)')
  ]);
}
async function token(env,params){
  const body = new URLSearchParams({...params,client_id:env.WHOOP_CLIENT_ID,client_secret:env.WHOOP_CLIENT_SECRET});
  const r=await fetch(OAUTH+'/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body});
  if(!r.ok)throw new Error('WHOOP token exchange failed ('+r.status+')');
  const t=await r.json();
  if(!t.access_token||!t.refresh_token||!Number.isFinite(Number(t.expires_in)))throw new Error('Incomplete WHOOP token response');
  return {access:t.access_token,refresh:t.refresh_token,expires:Date.now()+Number(t.expires_in)*1000};
}
async function getAccess(env){
  const db=env.DB, now=Date.now();
  let row=await db.prepare('SELECT * FROM whoop_token WHERE id=1').first();
  if(!row)return null;
  if(row.expires>now+60000)return row.access;
  const lock=now+90000;
  const claimed=await db.prepare('UPDATE whoop_token SET lease=? WHERE id=1 AND lease<? AND expires<=?').bind(lock,now,now+60000).run();
  if(!claimed.meta.changes){
    row=await db.prepare('SELECT * FROM whoop_token WHERE id=1').first();
    if(row&&row.expires>now+60000)return row.access;
    return null;
  }
  try{
    row=await db.prepare('SELECT * FROM whoop_token WHERE id=1 AND lease=?').bind(lock).first();
    if(!row)return null;
    const t=await token(env,{grant_type:'refresh_token',refresh_token:row.refresh,scope:'offline'});
    const saved=await db.prepare('UPDATE whoop_token SET access=?, refresh=?, expires=?, lease=0 WHERE id=1 AND lease=?').bind(t.access,t.refresh,t.expires,lock).run();
    return saved.meta.changes?t.access:null;
  }catch(e){
    await db.prepare('UPDATE whoop_token SET lease=0 WHERE id=1 AND lease=?').bind(lock).run();
    throw e;
  }
}
async function read(access,path,optional=false){
  const r=await fetch(API+path,{headers:{Authorization:'Bearer '+access,Accept:'application/json'}});
  if(optional&&r.status===404)return null;
  if(!r.ok)throw new Error('WHOOP data request failed ('+r.status+')');
  return r.json();
}
const scored=x=>x?.score_state==='SCORED'?x.score:null;
const num=x=>typeof x==='number'&&Number.isFinite(x)?x:null;
export default {async fetch(req,env){
  const url=new URL(req.url), path=url.pathname;
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(path==='/'&&req.method==='GET')return json({service:'Daymark WHOOP',ready:Boolean(env.DB&&env.WHOOP_CLIENT_ID&&env.WHOOP_CLIENT_SECRET&&env.DAYMARK_KEY?.length>=32)});
  try{
    if(!env.DB||!env.WHOOP_CLIENT_ID||!env.WHOOP_CLIENT_SECRET||!env.WHOOP_REDIRECT_URI||!env.DAYMARK_KEY||env.DAYMARK_KEY.length<32)return json({error:'Worker configuration incomplete'},503);
    if(path==='/callback'&&req.method==='GET'){
      await init(env.DB);
      const state=url.searchParams.get('state')||'',code=url.searchParams.get('code');
      const claimed=await env.DB.prepare('DELETE FROM oauth_state WHERE id=? AND expires>?').bind(state,Date.now()).run();
      if(!claimed.meta.changes)return json({error:'Expired or invalid authorization state. Reconnect from Daymark.'},400);
      if(!code)return redirect(APP+'?whoop=denied');
      const t=await token(env,{grant_type:'authorization_code',code,redirect_uri:env.WHOOP_REDIRECT_URI});
      await env.DB.prepare('INSERT OR REPLACE INTO whoop_token (id,access,refresh,expires,lease) VALUES (1,?,?,?,0)').bind(t.access,t.refresh,t.expires).run();
      return redirect(APP+'?whoop=connected');
    }
    if(!await authorized(req,env))return json({error:'Invalid Daymark access key'},401);
    await init(env.DB);
    if(path==='/connect'&&req.method==='POST'){
      const state=Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[v%62]).join('');
      await env.DB.batch([env.DB.prepare('DELETE FROM oauth_state'),env.DB.prepare('INSERT INTO oauth_state VALUES (?,?)').bind(state,Date.now()+600000)]);
      const auth=new URL(OAUTH+'/auth');
      auth.search=new URLSearchParams({response_type:'code',client_id:env.WHOOP_CLIENT_ID,redirect_uri:env.WHOOP_REDIRECT_URI,scope:SCOPES,state}).toString();
      return json({url:auth.toString()});
    }
    if(path==='/disconnect'&&req.method==='POST'){
      const access=await getAccess(env).catch(()=>null);
      if(access){
        const r=await fetch(API+'/user/access',{method:'DELETE',headers:{Authorization:'Bearer '+access}}).catch(()=>null);
        if(!r||!r.ok)return json({error:'Could not revoke WHOOP authorization. Disconnect from WHOOP settings, then retry.'},502);
      }
      await env.DB.batch([env.DB.prepare('DELETE FROM whoop_token'),env.DB.prepare('DELETE FROM oauth_state')]);
      return json({ok:true});
    }
    if(path==='/metrics'&&req.method==='GET'){
      const access=await getAccess(env);
      if(!access)return json({error:'Not connected or refresh in progress. Connect WHOOP or retry.'},409);
      const cycles=await read(access,'/cycle?limit=1'),cycle=cycles.records?.[0];
      if(!cycle)return json({error:'No WHOOP cycles available yet'},404);
      const id=encodeURIComponent(cycle.id);
      const [rec,sleep]=await Promise.all([read(access,'/cycle/'+id+'/recovery',true),read(access,'/cycle/'+id+'/sleep',true)]);
      const a=scored(cycle),b=scored(rec),c=scored(sleep),s=c?.stage_summary;
      return json({cycleStart:cycle.start,sleepEnd:sleep?.end||null,updated:new Date().toISOString(),strain:num(a?.strain),calories:num(a?.kilojoule)==null?null:a.kilojoule/4.184,recovery:num(b?.recovery_score),hrv:num(b?.hrv_rmssd_milli),restingHR:num(b?.resting_heart_rate),sleepPerformance:num(c?.sleep_performance_percentage),sleepMinutes:s&&[s.total_light_sleep_time_milli,s.total_slow_wave_sleep_time_milli,s.total_rem_sleep_time_milli].every(x=>num(x)!==null)?(s.total_light_sleep_time_milli+s.total_slow_wave_sleep_time_milli+s.total_rem_sleep_time_milli)/60000:null});
    }
    return json({error:'Not found'},404);
  }catch(e){return json({error:path==='/callback'?'Authorization failed; reconnect from Daymark.':'WHOOP sync failed. Check configuration or retry.'},502);}
}};
