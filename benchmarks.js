/* Real-world reference thresholds. These are metric-specific, not a person's worth. */
(()=>{
'use strict';
const male=[[5,2.39],[10,2.71],[20,3.11],[30,3.38],[40,3.60],[50,3.80],[60,3.99],[70,4.23],[80,4.50],[90,4.86],[95,5.13],[98,5.41],[99,5.80]];
const female=[[5,2.31],[10,2.70],[20,2.95],[30,3.26],[40,3.61],[50,3.80],[60,3.94],[70,4.07],[80,4.33],[90,4.61],[95,4.84]];
const ages={18:[6000,86400],19:[14005,107000],20:[20000,100000],21:[21000,124999],22:[24410,120238],23:[30305,128002],24:[36540,150500],25:[45000,206800]};
const urls={physical:'https://www.cyclinganalytics.com/blog/2018/06/how-does-your-cycling-power-output-compare',intellectual:'https://www.pewresearch.org/short-reads/2026/04/09/americans-still-opt-for-print-books-over-digital-or-audio-versions-few-are-in-book-clubs/',financial:'https://dqydj.com/average-median-top-income-by-age-percentiles/'};
function band(value,table){
 let achieved=null;for(const row of table){if(value>=row[1])achieved=row;else break}
 return achieved?{percentile:achieved[0],label:'Top '+(100-achieved[0])+'% or better',next:table.find(x=>x[0]>achieved[0])||null}:{percentile:0,label:'Below '+table[0][0]+'th percentile',next:table[0]};
}
function valid(b){return b===undefined||!!(b&&typeof b==='object'&&!Array.isArray(b)&&Object.keys(b).every(k=>['kg','cohort','books','age','income'].includes(k))&&(b.kg===undefined||Number.isFinite(b.kg)&&b.kg>=25&&b.kg<=350)&&(b.cohort===undefined||['male','female'].includes(b.cohort))&&(b.books===undefined||Number.isInteger(b.books)&&b.books>=0&&b.books<=10000)&&(b.age===undefined||Object.hasOwn(ages,b.age))&&(b.income===undefined||Number.isFinite(b.income)&&b.income>=0&&b.income<=1e9))}
function values(b,rides,day,connected){
 const out={},floor=shift(day,-30);
 const candidates=connected?rides.filter(x=>x.apiSynced===true&&x.deviceWatts===true&&['Ride','VirtualRide','MountainBikeRide','GravelRide'].includes(x.sportType)&&Number.isFinite(x.power20)&&x.power20>0&&x.date>=floor&&x.date<=day):[];
 const best=candidates.slice().sort((a,c)=>c.power20-a.power20)[0];
 if(best&&Number.isFinite(b.kg)&&b.kg>0&&b.cohort){
  const value=best.power20/b.kg,table=b.cohort==='female'?female:male;
  out.physical={...band(value,table),value:value.toFixed(2)+' W/kg',detail:Math.round(best.power20)+' W · 20 min · '+best.date,source:'Cycling Analytics, 2018; '+b.cohort+' power-meter user cohort, not all cyclists. Uses up to 3 selected rides in the last 30 days, so it is a lower bound on recent best power. Not FTP.'}
 }
 if(Number.isInteger(b.books)&&b.books>=0){const n=b.books,top=n>=21?14:n>=11?24:n>=6?37:n>=1?75:100;out.intellectual={percentile:100-top,label:'Top '+top+'% reading group',value:n+' books',detail:'All or part of a book in the past 12 months · self-reported',source:'Pew Research Center survey of U.S. adults, October 2025. Published grouped counts only; no finer ranking within each group.'}}
 if(Number.isFinite(b.income)&&ages[b.age]){const t=ages[b.age];out.financial={...band(b.income,[[50,t[0]],[99,t[1]]]),value:'$'+b.income.toLocaleString(),detail:'2025 individual gross income · age '+b.age+' · self-reported',source:'DQYDJ analysis of 2026 CPS ASEC, workers and job seekers. Only published median and 99th-percentile thresholds are used for the selected age; no interpolation.'}}
 return out;
}
const current=()=>state.ascension?.benchmarks||{};
function read(){let cfg={};try{cfg=JSON.parse(localStorage.getItem('daymark.life.integration.v1'))||{}}catch{}return values(current(),state.life?.rides||[],dateKey(),cfg.enabled?.strava===true)}
function label(id){return read()[id]?.label||'Not ranked'}
function field(name,caption,attrs,v){return '<label class="field">'+caption+'<input name="'+name+'" '+attrs+' value="'+esc(v??'')+'" required></label>'}
function panel(id){
 const b=current(),v=read()[id];let form='';
 if(id==='physical')form=field('kg','Body weight (kg; self-reported)','type="number" min="25" max="350" step=".1"',b.kg)+'<label class="field">Reference power cohort<select name="cohort" required><option value="">Choose cohort</option>'+['male','female'].map(x=>'<option '+(b.cohort===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label>';
 if(id==='intellectual')form=field('books','Books read all or part of in last 12 months','type="number" min="0" max="10000" step="1"',b.books);
 if(id==='financial')form='<label class="field">Reference age (18–25)<select name="age" required><option value="">Choose age</option>'+Object.keys(ages).map(x=>'<option '+(String(b.age)===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label>'+field('income','2025 gross individual income (USD)','type="number" min="0" max="1000000000" step="1"',b.income);
 return '<section class="card"><div class="asc-eyebrow">REAL-WORLD BENCHMARK</div>'+(v?'<h2 style="margin-top:8px">'+esc(v.label)+'</h2><p class="muted">'+esc(v.value)+' · '+esc(v.detail)+'</p><div class="asc-meter" role="meter" aria-label="Attained reference percentile threshold" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+v.percentile+'"><i style="width:'+v.percentile+'%;background:#e8c58e"></i></div><div class="asc-scale"><small>TOP 100%</small><small>TOP 0.1%</small></div><p class="notice">'+esc(v.source)+' <a href="'+urls[id]+'" target="_blank" rel="noopener">Source</a></p>':'<h2 style="margin-top:8px">Not ranked</h2><p class="notice">'+(form?'Add benchmark inputs and sync if applicable. Missing data is not a low rank.':'No defensible reference distribution selected. Personal goals are still available.')+'</p>')+(form?'<form id="asc-benchmark">'+form+'<button class="btn secondary full">Save benchmark inputs</button></form>':'')+(id==='physical'?'<button class="btn secondary full" data-life-sync="strava">Sync Strava power</button><p class="notice">Only synced, recorded power-meter data qualifies. Estimated watts, manual imports and e-bike rides are excluded. Updated Worker required. Top 0.1% is not supported by this dataset.</p>':'')+'</section>';
}
document.addEventListener('submit',e=>{
 if(e.target.id!=='asc-benchmark')return;e.preventDefault();
 const inputs=Object.fromEntries(new FormData(e.target)),next={...current()};for(const [k,v] of Object.entries(inputs))next[k]=k==='cohort'?v:Number(v);
 if(!valid(next)){message('Check your benchmark inputs.');return}
 const old=state.ascension;state.ascension={...(old||{days:{},milestones:{}}),benchmarks:next};
 if(!save()){state.ascension=old;return}window.DaymarkAscension?.mount();window.DaymarkOrbit?.mount();message('Benchmark saved.');
});
window.DaymarkBenchmarks={valid,read,label,panel};
})();