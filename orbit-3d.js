/* Daymark's dependency-free perspective renderer. All scene positions are XYZ. */
(()=>{
'use strict';
const TAU=Math.PI*2, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const camera={yaw:0,pitch:0,zoom:1};
function transform(v,yaw=camera.yaw,pitch=camera.pitch){
 const [x,y,z]=v,cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
 const xx=cy*x+sy*z,zz=-sy*x+cy*z;
 return [xx,cp*y-sp*zz,sp*y+cp*zz];
}
function project(v,w,h,view=camera){
 const [x,y,z]=transform(v,view.yaw,view.pitch),distance=5.5,depth=distance-z,focal=Math.min(w,h)*1.30*view.zoom;
 return {x:w/2+x*focal/depth,y:h/2+y*focal/depth,z,scale:distance/depth};
}
function nodeWorld(n){
 return Array.from({length:n},(_,j)=>{const a=-Math.PI/2+j*TAU/n,z=.54*Math.sin(j*2.399+.55),r=Math.sqrt(1.48**2-z*z);return [r*Math.cos(a),r*Math.sin(a),z]});
}
function rng(seed){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
const rand=rng(2468);
const sphere=Array.from({length:380},(_,j)=>{const z=1-2*(j+.5)/380,a=j*2.39996323,r=1.49*(.93+rand()*.10),s=Math.sqrt(1-z*z);return {v:[r*s*Math.cos(a),r*s*Math.sin(a),r*z],size:.42+rand()*.8,glow:rand()>.94}});
const far=Array.from({length:155},()=>({x:rand(),y:rand(),r:.28+rand()*.75,o:.12+rand()*.48}));
function circle(radius,ax,az,n=96){
 return Array.from({length:n+1},(_,j)=>{const a=j*TAU/n,x=radius*Math.cos(a),y=radius*Math.sin(a),yy=y*Math.cos(ax),z=y*Math.sin(ax);return [x*Math.cos(az)-yy*Math.sin(az),x*Math.sin(az)+yy*Math.cos(az),z]});
}
const rings=[circle(1.57,.54,.1),circle(1.68,1.02,1.0),circle(1.74,1.20,-.92)];
const disk=[circle(.51,1.18,-.30),circle(.61,1.18,-.30),circle(.74,1.18,-.30),circle(.88,1.18,-.30)];
const mesh=[];for(let j=0;j<sphere.length;j+=3){let a=sphere[j].v;for(let k=j+1;k<Math.min(j+15,sphere.length);k++){const b=sphere[k].v;if(Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])<.41)mesh.push([j,k])}}
const refs=new WeakMap();
function labelLayout(anchors,w,h,coreR){
 const halfW=Math.min(38,w*.115),halfH=21,pad=5;
 const result=anchors.map(p=>({x:clamp(p.x,halfW+pad,w-halfW-pad),y:clamp(p.y,halfH+32,h-halfH-22)}));
 // Keep text legible without changing the underlying 3D anchors.
 for(let iter=0;iter<28;iter++){
  for(let j=0;j<result.length;j++){
   const a=result[j],dx=a.x-w/2,dy=a.y-h/2,dist=Math.hypot(dx,dy),minR=coreR+28;
   if(dist<minR){const phi=dist>.01?Math.atan2(dy,dx):j*2.399; a.x=w/2+Math.cos(phi)*minR;a.y=h/2+Math.sin(phi)*minR}
   for(let k=j+1;k<result.length;k++){
    const b=result[k],dx=b.x-a.x,dy=b.y-a.y,ox=halfW*2+5-Math.abs(dx),oy=halfH*2+5-Math.abs(dy);
    if(ox>0&&oy>0){if(ox<oy){const m=(dx>=0?1:-1)*ox/2;a.x-=m;b.x+=m}else{const m=(dy>=0?1:-1)*oy/2;a.y-=m;b.y+=m}}
   }
   a.x=clamp(a.x,halfW+pad,w-halfW-pad);a.y=clamp(a.y,halfH+32,h-halfH-22);
  }
 }
 return result.map(a=>({x:clamp(a.x,halfW+pad,w-halfW-pad),y:clamp(a.y,halfH+32,h-halfH-22)}));
}
function line(ctx,a,b,stroke,width=1){ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
function dot(ctx,x,y,r,color){ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle=color;ctx.fill()}
function hexAlpha(hex,a){const s=hex.replace('#','');if(!/^[0-9a-f]{6}$/i.test(s))return 'rgba(210,210,240,'+a+')';return 'rgba('+parseInt(s.slice(0,2),16)+','+parseInt(s.slice(2,4),16)+','+parseInt(s.slice(4,6),16)+','+clamp(a,0,1)+')'}
function render(stage,nodes,selected){
 const canvas=stage.querySelector('.orb-space3d');if(!canvas)return;
 const w=stage.clientWidth,h=stage.clientHeight;if(w<10||h<10)return;
 const dpr=Math.min(2,window.devicePixelRatio||1);if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
 const ctx=canvas.getContext('2d');if(!ctx)return;
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 const center={x:w/2,y:h/2},focal=Math.min(w,h)*1.30*camera.zoom,coreR=focal*.40/5.5;
 let bg=ctx.createRadialGradient(center.x,center.y,0,center.x,center.y,Math.max(w,h)*.68);
 bg.addColorStop(0,'#28222c');bg.addColorStop(.40,'#11121d');bg.addColorStop(1,'#07080d');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 for(const s of far){let x=((s.x*w+Math.sin(camera.yaw)*9+w)%w),y=((s.y*h+Math.sin(camera.pitch)*7+h)%h);dot(ctx,x,y,s.r,'rgba(225,228,255,'+s.o+')')}
 const pp=sphere.map(s=>project(s.v,w,h)),rr=rings.map(r=>r.map(v=>project(v,w,h))),dd=disk.map(r=>r.map(v=>project(v,w,h))),anchors=nodeWorld(nodes.length).map(v=>project(v,w,h));
 function pathPass(points,front,color,width){for(let j=1;j<points.length;j++){const a=points[j-1],b=points[j],z=(a.z+b.z)/2;if((z>=0)!==front)continue;line(ctx,a,b,color,width)}}
 function spherePass(front){
  for(const [j,k] of mesh){const a=pp[j],b=pp[k],z=(a.z+b.z)/2;if((z>=0)!==front)continue;line(ctx,a,b,front?'rgba(177,170,218,.15)':'rgba(140,137,185,.065)',.55)}
  for(let j=0;j<pp.length;j++){const a=pp[j],s=sphere[j];if((a.z>=0)!==front)continue;const f=clamp((a.z+1.65)/3.3,0,1);if(s.glow&&front)dot(ctx,a.x,a.y,s.size*a.scale*3,'rgba(195,181,245,.075)');dot(ctx,a.x,a.y,s.size*a.scale,hexAlpha('#ddd8fa',.10+f*.65))}
 }
 spherePass(false);rr.forEach(r=>pathPass(r,false,'rgba(181,176,210,.12)',.7));
 for(let j=0;j<anchors.length;j++){const a=anchors[j];if(a.z<0)line(ctx,center,a,hexAlpha(nodes[j].color,.13),.7)}
 const glow=ctx.createRadialGradient(center.x,center.y,coreR*.45,center.x,center.y,coreR*2.6);glow.addColorStop(0,'rgba(250,210,153,.16)');glow.addColorStop(.32,'rgba(229,155,78,.17)');glow.addColorStop(1,'rgba(224,146,65,0)');ctx.fillStyle=glow;ctx.fillRect(center.x-coreR*3,center.y-coreR*3,coreR*6,coreR*6);
 dd.forEach((r,j)=>pathPass(r,false,['#fff0cf','#e9b878','#a56c45','#754a32'][j],j===0?2:1.1));
 dot(ctx,center.x,center.y,coreR+2,'#c2915d');dot(ctx,center.x,center.y,coreR,'#05060a');
 ctx.beginPath();ctx.arc(center.x,center.y,coreR+1.5,0,TAU);ctx.strokeStyle='#ffe1ad';ctx.lineWidth=1.2;ctx.stroke();
 dd.forEach((r,j)=>pathPass(r,true,['#fff1d2','#f6c68b','#d08c52','#916040'][j],j===0?2.2:1.15));
 spherePass(true);rr.forEach(r=>pathPass(r,true,'rgba(207,193,234,.24)',.8));
 const labels=labelLayout(anchors,w,h,coreR),buttons=stage.querySelectorAll('.orbit-node');
 anchors.map((a,j)=>({a,j})).sort((a,b)=>a.a.z-b.a.z).forEach(({a,j})=>{
  const n=nodes[j],isSelected=n.action===selected,l=labels[j],front=a.z>=0;
  const dx=a.x-center.x,dy=a.y-center.y,dist=Math.hypot(dx,dy),occluded=!front&&dist<coreR+2;
  if(!occluded&&dist>coreR+3){const edge={x:center.x+dx*(coreR+3)/dist,y:center.y+dy*(coreR+3)/dist};line(ctx,edge,a,hexAlpha(n.color,isSelected?.8:front?.29:.13),isSelected?1.6:.7)}
  if(!occluded){dot(ctx,a.x,a.y,isSelected?7:5,hexAlpha(n.color,.16));dot(ctx,a.x,a.y,isSelected?3.1:2.1,n.color);if(Math.hypot(l.x-a.x,l.y-a.y)>8)line(ctx,a,l,hexAlpha(n.color,isSelected?.75:.38),.8)}
  const b=buttons[j];if(b){b.style.left=l.x+'px';b.style.top=l.y+'px';b.style.setProperty('--depth',String(clamp(.80+a.scale*.18,.90,1.06)));b.style.setProperty('--light',String(front?1:.78));b.style.zIndex=String(5+Math.round((a.z+2)*4)+(isSelected?20:0));b.classList.toggle('orb-behind',!front)}
 });
 stage.style.setProperty('--core-size',Math.max(62,coreR*2.15)+'px');
}
function attach(stage,onResize){
 if(refs.has(stage))return;let observer=null;
 if(typeof ResizeObserver==='function'){observer=new ResizeObserver(()=>{if(stage.isConnected)onResize();else observer.disconnect()});observer.observe(stage)}
 refs.set(stage,observer);
}
window.DaymarkSpace3D={camera,project,transform,nodeWorld,labelLayout,render,attach};
})();