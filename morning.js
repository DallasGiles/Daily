(()=>{
'use strict';
const LOC='daymark.weather.location.v1', WX='daymark.weather.cache.v1', MET='daymark.whoop.metrics.v1';
const get=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}};
const put=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const n=v=>typeof v==='number'&&Number.isFinite(v);
const round=(v,s='')=>n(v)?Math.round(v)+s:'—';
const defaultLoc={name:'Salt Lake City, Utah',latitude:40.76,longitude:-111.89};
const validLoc=l=>l&&typeof l.name==='string'&&n(l.latitude)&&Math.abs(l.latitude)<=90&&n(l.longitude)&&Math.abs(l.longitude)<=180;
let place=get(LOC);if(!validLoc(place))place=defaultLoc;
let wx=get(WX),loading=false,wxError='',editing=false,searching=false,searchError='',results=[],query='',generation=0;
function same(a,b){return a&&b&&a.latitude===b.latitude&&a.longitude===b.longitude}
if(!same(wx?.place,place))wx=null;
const E=esc, $id=id=>document.getElementById(id);
const dateLocal=()=>dateKey();
const maxAge=60*60*1000;
const freshWeather=()=>wx&&same(wx.place,place)&&Date.now()-wx.saved<maxAge;
function weatherLabel(c){if(!n(c))return 'Unavailable';if(c===0)return 'Clear';if(c<=2)return 'Partly cloudy';if(c===3)return 'Overcast';if(c<=48)return 'Fog';if(c<=57)return 'Drizzle';if(c<=67)return 'Rain';if(c<=77)return 'Snow';if(c<=82)return 'Rain showers';if(c<=86)return 'Snow showers';return 'Thunderstorms'}
function weatherIcon(c){return !n(c)?'◌':c===0?'☀':c<=2?'⛅':c===3?'☁':c<=48?'≋':c<=67?'☂':c<=77?'❄':c<=82?'☂':c<=86?'❄':'⚡'}
function direction(d){return n(d)?['N','NE','E','SE','S','SW','W','NW'][Math.round(d/45)%8]:'—'}
function hourLabel(s){if(typeof s!=='string')return '—';const a=s.slice(11,16).split(':');if(a.length!==2)return '—';let h=Number(a[0]);return (h%12||12)+':'+a[1]+' '+(h>=12?'PM':'AM')}
function aqLabel(v){return !n(v)?'Unavailable':v<=50?'Good':v<=100?'Moderate':v<=150?'Unhealthy for sensitive groups':v<=200?'Unhealthy':v<=300?'Very unhealthy':'Hazardous'}
function climate(){return wx&&same(wx.place,place)?wx.forecast:null}
function weatherView(){
 const node=$id('dm-weather');if(!node)return;
 const f=climate(),c=f?.current,d=f?.daily,h=f?.hourly,aq=wx?.air;
if(tab==='today'){node.innerHTML=c?'<section class="card home-compact"><div style="display:flex;align-items:center;gap:10px"><span class="dm-weather-icon">'+weatherIcon(c.weather_code)+'</span><div><div class="dm-big">'+round(c.temperature_2m,'°')+'</div><small>'+E(place.name)+' · '+E(weatherLabel(c.weather_code))+'</small></div></div><div style="text-align:right"><b>H '+round(d?.temperature_2m_max?.[0],'°')+' / L '+round(d?.temperature_2m_min?.[0],'°')+'</b><br><small>Wind '+round(c.wind_speed_10m,' mph')+'</small><br><button class="btn secondary dm-small" data-tab="weather-settings">Details</button>'+(!freshWeather()?'<br><small>Cached forecast</small>':'')+'</div></section>':'';return;}
 const hrs=h?.time?.map((t,i)=>({t,i})).filter(x=>x.t>=String(c?.time||'').slice(0,13)+':00').slice(0,8)||[];
 let body=c?'<div class="dm-weather-head"><span class="dm-weather-icon">'+weatherIcon(c.weather_code)+'</span><div><div class="dm-big">'+round(c.temperature_2m,'°')+'</div><b>'+E(weatherLabel(c.weather_code))+'</b><br><small>Feels like '+round(c.apparent_temperature,'°')+' · H '+round(d?.temperature_2m_max?.[0],'°')+' / L '+round(d?.temperature_2m_min?.[0],'°')+'</small></div></div>'+
 '<div class="dm-grid">'+[
 ['Wind',round(c.wind_speed_10m,' mph')+' '+direction(c.wind_direction_10m)],['Gusts',round(c.wind_gusts_10m,' mph')],['Precipitation',round(d?.precipitation_probability_max?.[0],'%')+' today'],['UV max',round(d?.uv_index_max?.[0])],['Air quality',round(aq?.us_aqi)+' · '+aqLabel(aq?.us_aqi)],['Sunset',hourLabel(d?.sunset?.[0])]].map(([k,v])=>'<div><small>'+E(k)+'</small><b>'+E(v)+'</b></div>').join('')+'</div>'+
 (hrs.length?'<div class="dm-hours" aria-label="Hourly forecast">'+hrs.map(({t,i})=>'<div><small>'+E(hourLabel(t))+'</small><span>'+weatherIcon(h.weather_code?.[i])+'</span><b>'+round(h.temperature_2m?.[i],'°')+'</b><small>'+round(h.precipitation_probability?.[i],'%')+'</small></div>').join('')+'</div>':'')+
 '<p class="notice">'+(freshWeather()?'Updated ':'Cached · updated ')+E(new Date(wx.saved).toLocaleString())+' · Model forecast, not road conditions.</p>':'<p class="muted">'+(loading?'Loading forecast…':'Weather is not available yet.')+'</p>';
 node.innerHTML='<section class="card"><div class="row"><div><h2>Weather</h2><small>'+E(place.name)+'</small></div><button class="btn secondary dm-small" data-dm="location">'+(editing?'Close':'Change city')+'</button></div>'+body+
 (wxError?'<p class="notice" role="status">'+E(wxError)+'</p>':'')+
 '<button class="btn secondary full" data-dm="weather" '+(loading?'disabled':'')+'>'+(loading?'Updating…':'Refresh weather')+'</button>'+
 (editing?'<form id="dm-city-form"><label class="field">City<input name="city" required maxlength="100" value="'+E(query)+'" placeholder="Search city name"></label><button class="btn full" '+(searching?'disabled':'')+'>'+(searching?'Searching…':'Find city')+'</button></form>'+(searchError?'<p class="notice">'+E(searchError)+'</p>':'')+results.map((l,i)=>'<button class="task" data-dm-city="'+i+'">'+E(l.name)+'</button>').join('')+'<p class="notice">Uses your chosen city, not GPS. City coordinates are sent to Open-Meteo for forecasts.</p>':'')+
 '<p class="notice">Weather: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> · Air quality: CAMS / Open-Meteo.</p></section>';
}
async function request(url,params){const u=new URL(url);u.search=new URLSearchParams(params);const ctl=new AbortController(),timeout=setTimeout(()=>ctl.abort(),15000);try{const r=await fetch(u,{signal:ctl.signal,credentials:'omit',cache:'no-store'});if(!r.ok)throw Error('Request failed');return await r.json()}finally{clearTimeout(timeout)}}
async function refreshWeather(force=false){
 if(loading||(!force&&freshWeather()))return;
 const p={...place},gen=++generation;loading=true;wxError='';weatherView();
 const common={latitude:p.latitude,longitude:p.longitude,timezone:'auto'};
 try{
 const [f,a]=await Promise.allSettled([
 request('https://api.open-meteo.com/v1/forecast',{...common,temperature_unit:'fahrenheit',wind_speed_unit:'mph',forecast_days:'2',current:'temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m',hourly:'temperature_2m,weather_code,precipitation_probability',daily:'temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunset,sunrise'}),
 request('https://air-quality-api.open-meteo.com/v1/air-quality',{...common,current:'us_aqi',forecast_days:'1'})]);
 if(gen!==generation)return;
 if(f.status!=='fulfilled'||!f.value.current)throw Error('Forecast unavailable. Showing last saved data if available.');
 wx={place:p,forecast:f.value,air:a.status==='fulfilled'?a.value.current:null,saved:Date.now()};put(WX,wx);
 if(a.status!=='fulfilled')wxError='Air quality forecast unavailable.';
 }catch(e){if(gen===generation)wxError='Could not update forecast. Check your connection and try again.'}
 finally{if(gen===generation){loading=false;weatherView();briefView();window.DaymarkOrbit?.mount()}}
}
async function citySearch(q){if(searching)return;query=q;searching=true;searchError='';results=[];weatherView();try{
 const r=await request('https://geocoding-api.open-meteo.com/v1/search',{name:q,count:8,language:'en',format:'json'});
 results=(r.results||[]).map(x=>({name:[x.name,x.admin1,x.country].filter(Boolean).join(', '),latitude:x.latitude,longitude:x.longitude})).filter(validLoc);
 if(!results.length)searchError='No cities found. Try a larger nearby city.';
 }catch{searchError='City search unavailable.'}finally{searching=false;weatherView()}}
function pickCity(i){const p=results[i];if(!validLoc(p))return;place=p;put(LOC,place);generation++;loading=false;wx=null;editing=false;results=[];query='';weatherView();briefView();refreshWeather(true)}
function getPriorities(k=dateLocal()){const a=state.priorities?.[k];return Array.isArray(a)?a:[]}
function updatePriorities(list,k=dateLocal()){const old=state.priorities;state.priorities={...(old||{}),[k]:list};if(!save()){state.priorities=old;return false}return true}
function prioritiesView(){const node=$id('dm-priorities');if(!node)return;const k=dateLocal(),list=getPriorities(k),complete=list.filter(x=>x.done).length;
 node.innerHTML='<section class="card"><div class="row"><h2>Top three priorities</h2><span class="pill">'+complete+'/'+list.length+'</span></div>'+
 (list.length?list.map(x=>'<div class="dm-priority"><button class="task" data-dm-priority="'+E(x.id)+'" aria-pressed="'+x.done+'"><span class="tick">'+(x.done?'✓':'')+'</span><span class="taskname">'+E(x.name)+'</span></button><button class="btn danger dm-small" aria-label="Remove '+E(x.name)+'" data-dm-remove="'+E(x.id)+'">×</button></div>').join(''):'<p class="muted">What would make today a success?</p>')+
 (list.length<3?'<form id="dm-priority-form" class="dm-add"><label class="field"><span class="dm-sr">Add priority</span><input name="priority" required maxlength="120" placeholder="Add a priority"></label><button class="btn" type="submit">Add</button></form>':'')+
 (tab==='planner'?'<p class="notice">Priorities reset each day. Previous days remain below and are included in the routine backup.</p>':'<button class="btn secondary full" data-tab="planner">Open planner →</button>')+'</section>'+
 (tab==='planner'?'<section class="card"><h2>Previous priorities</h2>'+Object.entries(state.priorities||{}).filter(([d,a])=>d<k&&a.length).sort((a,b)=>b[0].localeCompare(a[0])).slice(0,14).map(([d,a])=>'<div class="historyrow"><b>'+E(fmt(d,{weekday:'short',month:'short',day:'numeric'}))+'</b>'+a.map(x=>'<div class="muted">'+(x.done?'✓ ':'○ ')+E(x.name)+'</div>').join('')+'</div>').join('')+(Object.entries(state.priorities||{}).some(([d,a])=>d<k&&a.length)?'':'<p class="muted">No previous priorities yet.</p>')+'</section>':'');
}
function metricDay(m){let d=new Date(m?.sleepEnd||m?.cycleStart||'');return Number.isFinite(d.getTime())?dateKey(d):null}
function metricFresh(m,k){return m&&metricDay(m)===k&&Number.isFinite(Date.parse(m.updated))&&Date.now()-Date.parse(m.updated)<12*60*60*1000}
function tone(v,hi,mid){return !n(v)?'neutral':v>=hi?'good':v>=mid?'warn':'low'}
function healthView(){const el=$id('dm-health-summary');if(!el)return;const m=get(MET);const k=dateLocal();const fresh=metricFresh(m,k);
 if(!m){el.innerHTML='';return;}const cells=m?[
 ['Recovery',round(m.recovery,'%'),tone(m.recovery,67,34)],
 ['Sleep',round(m.sleepPerformance,'%'),tone(m.sleepPerformance,85,70)],
 ['Strain',n(m.strain)?m.strain.toFixed(1):'—','info']]:[];
 el.innerHTML='<section class="card"><div class="row"><h2>Readiness</h2><button class="btn secondary dm-small" data-tab="health">Details →</button></div>'+
 (cells.length?'<div class="dm-grid dm-readiness">'+cells.map(([k,v,t])=>'<div><small>'+E(k)+'</small><b class="dm-'+(fresh?t:'neutral')+'">'+E(v)+'</b></div>').join('')+'</div><small>'+(fresh?'Today’s WHOOP readings':'Older or unconfirmed readings · not used for today’s advice')+'</small>':'<p class="muted">Connect WHOOP or refresh your health data.</p>')+'</section>';
}
function briefing(m,w,k,open,now){
 const out=[];if(metricFresh(m,k)&&n(m.recovery)){
  if(m.recovery>=67)out.push('Recovery is green. If you feel well, follow your planned workout; there is no need to chase extra strain.');
  else if(m.recovery>=34)out.push('Recovery is moderate. Keep an eye on how you feel and adjust planned intensity if needed.');
  else out.push('Recovery is low. Consider an easy day or rest, especially if you feel unusually fatigued.');
  if(n(m.sleepPerformance)&&m.sleepPerformance<70)out.push('Sleep performance is low; prioritize a consistent bedtime tonight.');
 }else if(m)out.push('Today’s WHOOP recovery is not available yet. Check Health after syncing.');
 if(w&&now-w.saved<maxAge&&w.forecast?.current){
 const c=w.forecast.current,d=w.forecast.daily,aq=w.air?.us_aqi;
 const wind=c.wind_gusts_10m,precip=d?.precipitation_probability_max?.[0];
 const cautions=[];
 if(n(aq)&&aq>100)cautions.push('elevated modeled air pollution');
 if(n(c.apparent_temperature)&&c.apparent_temperature<=32)cautions.push('freezing or colder feels-like temperatures');
 if(n(wind)&&wind>=25)cautions.push('strong gusts');
 if(n(precip)&&precip>=60)cautions.push('a high chance of precipitation');
 if(cautions.length)out.push('For an outdoor ride, watch for '+cautions.join(', ')+'. Check actual road conditions before deciding.');
 else out.push('No major weather flags in these selected metrics; check local roads and the hourly forecast before riding.');
 if(n(d?.uv_index_max?.[0])&&d.uv_index_max[0]>=3)out.push('UV index is forecast to reach '+Math.round(d.uv_index_max[0])+'. Remember sun protection.');
 }
 if(open>0)out.push('You have '+open+' unfinished '+(open===1?'priority':'priorities')+' today.');

 return out;
}
function briefView(){const el=$id('dm-brief');if(!el)return;const k=dateLocal(),p=getPriorities(k),m=get(MET);
 const notes=briefing(m,same(wx?.place,place)?wx:null,k,p.filter(x=>!x.done).length,Date.now());
 if(!notes.length){el.innerHTML='';return;}el.innerHTML='<section class="card dm-brief"><div class="eyebrow">YOUR DAILY BRIEFING</div><h2>Make today count.</h2>'+notes.map(x=>'<p>'+E(x)+'</p>').join('')+'<small>Rule-based guidance, not a medical assessment.</small></section>';
}
const style=document.createElement('style');style.textContent='.dm-brief{background:var(--soft);border-color:var(--line)}.dm-brief h2{margin:5px 0 12px;font-size:23px}.dm-brief p{font-size:15px;line-height:1.45}.dm-small{font-size:12px;padding:8px 10px;white-space:nowrap}.dm-weather-head{display:flex;align-items:center;gap:15px;margin:20px 0}.dm-weather-icon{font-size:47px;color:#b88620}.dm-big{font-weight:750;font-size:44px;line-height:1;letter-spacing:-2px}.dm-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:15px 10px;margin:16px 0}.dm-grid b{display:block;overflow-wrap:anywhere;font-size:14px}.dm-readiness b{font-size:25px;letter-spacing:-.7px}.dm-good{color:#177746}.dm-warn{color:#916400}.dm-low{color:#bd343d}.dm-info{color:#2966a0}.dm-neutral{color:var(--muted)}.dm-hours{display:flex;gap:9px;overflow-x:auto;padding:10px 0;scrollbar-width:thin}.dm-hours>div{flex:0 0 61px;text-align:center;display:grid;gap:4px;padding:9px 4px;border-radius:12px;background:var(--bg)}.dm-hours span{font-size:22px}.dm-hours small{font-size:10px}.dm-priority{display:flex;align-items:center;gap:8px;border-top:1px solid var(--line)}.dm-priority .task{border:0;margin:0;min-width:0}.dm-priority .taskname{overflow-wrap:anywhere}.dm-add{display:flex;align-items:center;gap:8px}.dm-add .field{flex:1;min-width:0}.dm-add input{margin:0}.dm-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}#dm-weather a{color:var(--green)}@media(prefers-color-scheme:dark){.dm-good{color:#63d899}.dm-warn{color:#f2ca58}.dm-low{color:#ff8585}.dm-info{color:#8cbdf2}}';
document.head.append(style);
function mount(){briefView();weatherView();healthView();prioritiesView();if($id('dm-weather')&&!freshWeather())refreshWeather()}
window.DaymarkMorning={mount};
document.addEventListener('daymark:whoop',()=>{briefView();healthView()});
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.dm==='location'){editing=!editing;weatherView()}
 if(b.dataset.dm==='weather')refreshWeather(true);
 if(b.dataset.dmCity!==undefined)pickCity(Number(b.dataset.dmCity));
 if(b.dataset.dmPriority!==undefined||b.dataset.dmRemove!==undefined){
  if(today!==dateLocal()){render();return}
  const a=getPriorities(),id=b.dataset.dmPriority??b.dataset.dmRemove;
  if(b.dataset.dmRemove!==undefined&&!confirm('Remove this priority?'))return;
  const next=b.dataset.dmRemove!==undefined?a.filter(x=>x.id!==id):a.map(x=>x.id===id?{...x,done:!x.done}:x);
  if(updatePriorities(next)){prioritiesView();briefView();window.DaymarkOrbit?.mount()}
 }
});
document.addEventListener('submit',e=>{
 if(e.target.id==='dm-city-form'){e.preventDefault();citySearch(String(new FormData(e.target).get('city')).trim())}
 if(e.target.id==='dm-priority-form'){e.preventDefault();if(today!==dateLocal()){render();return}const list=getPriorities(),name=String(new FormData(e.target).get('priority')).trim();if(name&&list.length<3&&updatePriorities([...list,{id:uid(),name:name.slice(0,120),done:false}])){prioritiesView();briefView();window.DaymarkOrbit?.mount()}}
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&$id('dm-weather')){briefView();healthView();refreshWeather()}});
setInterval(()=>{if(!document.hidden&&$id('dm-weather')){briefView();healthView();refreshWeather()}},15*60*1000);
mount();
})();