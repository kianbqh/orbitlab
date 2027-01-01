// Illustrative orbital artwork. Scientific values below come from the archived rows.
function sky(canvas,idx){
 if(!canvas)return;
 const ctx=canvas.getContext('2d'), w=canvas.width=960,h=canvas.height=372;
 let seed=137+idx*321;
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 const grad=ctx.createLinearGradient(0,0,w,h);
 grad.addColorStop(0,'#0a1738');grad.addColorStop(.57,'#112957');grad.addColorStop(1,'#3256ad');
 ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
 function halo(x,y,r,cs){let g=ctx.createRadialGradient(x,y,0,x,y,r);cs.forEach(([t,c])=>g.addColorStop(t,c));ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r)}
 halo(810,235,473,[[0,'#4979ff'],[.56,'#3559e042'],[1,'#2945c500']]);
 for(let i=0;i<900;i++){
  const x=rand()*w,y=rand()*h,r=rand()**4*2.2+.3;
  ctx.fillStyle=`rgba(210,234,255,${rand()**2*.93})`;
  ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();
  if(r>2.3)halo(x,y,8,[[0,'#efffffcd'],[.2,'#adcbff6b'],[1,'#94cbff00']]);
 }
 const x=745,y=203,r=108;
 ctx.save();ctx.translate(x,y);ctx.rotate(-.43);
 function orbit(a,b,lo=0,hi=Math.PI*2,alpha=.27,dash=false) {
    ctx.setLineDash(dash?[6,8]:[]);ctx.beginPath();ctx.ellipse(0,0,a,b,0,lo,hi);
    ctx.lineWidth=1.6;ctx.strokeStyle=`rgba(174,211,255,${alpha})`;ctx.stroke();ctx.setLineDash([]);
 }
 orbit(451,157,0,Math.PI*2,.28,true);orbit(355,129);orbit(243,88,0,Math.PI*2,.59);orbit(255,95,0,Math.PI*2,.3,true);orbit(164,59);
 ctx.restore();
 halo(x,y,178,[[0,'#fff'],[.52,'#9ed4ffd9'],[.65,'#578cff9e'],[1,'#559bff00']]);
 const mask=ctx.createImageData(2*r+2,2*r+2), v=mask.data;
 for(let b=0;b<mask.height;b++)for(let a=0;a<mask.width;a++){
   let u=(a-r-1)/r,t=(b-r-1)/r,q=1-u*u-t*t;
   if(q<0)continue;
   const z=Math.sqrt(q),li=Math.max(0,(-.72*u-.73*t+.03*z)),
   haze=1-z, rim=haze**3*(.35+.65*li), band=t+.24*u+Math.cos(u*3)*.06,
   layers=Math.sin(band*42+Math.sin(band*8)*3+Math.sin(7*u)*.38+Math.cos(27*t)*.28)*.036+Math.sin(94*band+.9*Math.cos(8*u))*.022+rand()*.04;
   const lit=li**1.24*(.94+layers);
   let i=4*(b*mask.width+a);
   v[i]=6+109*lit+138*rim+6*haze;
   v[i+1]=18+149*lit+129*rim+17*haze;
   v[i+2]=57+226*lit+97*rim+67*haze;v[i+3]=255;
 }
 let tmp=document.createElement('canvas');tmp.width=mask.width;tmp.height=mask.height;
 tmp.getContext('2d').putImageData(mask,0,0);ctx.drawImage(tmp,x-r-1,y-r-1);
 ctx.save();ctx.translate(x,y);ctx.rotate(-.43);
 orbit(164,59,.26,Math.PI-.26,.38);orbit(243,88,.13,Math.PI-.13,.89);orbit(255,95,.13,Math.PI-.13,.47,true);
 [[243,88,2.26+.08*idx,8],[355,129,3.9-.075*idx,6],[164,59,.72-.17*idx,5]].forEach(([a,b,t,r])=>{
  const px=a*Math.cos(t),py=b*Math.sin(t);
  halo(px,py,r*3,[[0,'#ffffff'],[.29,'#b6ecffb9'],[1,'#a6ccff00']]);
  ctx.fillStyle='#eaffff';ctx.beginPath();ctx.arc(px,py,r,0,2*Math.PI);ctx.fill();
 });
 ctx.restore();
 const veil=ctx.createLinearGradient(0,0,650,0);
 veil.addColorStop(0,'#091939bd');veil.addColorStop(.5,'#10234e8e');veil.addColorStop(1,'#122a6200');ctx.fillStyle=veil;ctx.fillRect(0,0,680,h);
}
const obs=FILE('public/observations.csv').trim().split('\n').slice(1).map(l=>l.split(',').map(Number));
const schedule=FILE('public/schedule.csv').trim().split('\n').slice(1).map(l=>Number(l.split(',')[1]));
const forecasts=FILE('submission/predictions.csv').trim().split('\n').slice(1).map(l=>Number(l.split(',')[1]));
const points=()=>obs.map(([t,v],i)=>({x:S.chart==='phase'?(t/D.period%1):t,y:v,i,t}));
function scatter(){
 const phase=S.chart==='phase',pts=points(), W=360,H=148,x0=34,x1=349,y0=9,y1=122;
 const xx=x=>x0+(x1-x0)*x/(phase?1:2520),yy=y=>y1-(y1-y0)*(y+90)/180;
 const path=D.curve.map((v,i)=>(i?'L':'M')+xx(i/(D.curve.length-1)).toFixed(2)+' '+yy(v).toFixed(2)).join('');
 const vals=phase?[0,.25,.5,.75,1]:[0,600,1200,1800,2400];
 return `<div class="chart" aria-label="${L('开发集观测分布','Early observations')}">
 <div class="row space"><h4>${L('径向速度','Radial velocity')} <small>m/s</small></h4>
 <div class="seg small">${bb('time',L('时间','Time'),phase?'':'active')}${bb('phase',L('相位','Phase'),phase?'active':'')}</div></div>
 <div class="plot"><svg viewBox="0 0 ${W} ${H}" aria-label="${phase?L('按拟合周期折叠的测量值','Measurements folded at the fitted period'):L('按相对天数分布的测量值','Measurements by relative day')}" role="img">
 ${[-80,-40,0,40,80].map(v=>`<path d="M${x0} ${yy(v)}H${x1}" stroke="#e3e8f1" stroke-dasharray="${v===0?'none':'3 3'}"/><text text-anchor="end" x="26" y="${yy(v)+4}">${v}</text>`).join('')}
 ${vals.map(v=>`<text y="141" text-anchor="middle" x="${xx(v)}">${v}</text>`).join('')}
 ${phase?`<path class="fitline" d="${path}" fill="none" stroke="#4372ed" stroke-width="2.2"/>`:''}
 ${pts.map(p=>`<circle cx="${xx(p.x).toFixed(2)}" cy="${yy(p.y).toFixed(2)}" r="2.05" fill="${phase?'#335def':'#287fc9'}" opacity=".54"/>`).join('')}
 <circle id="hovermark" cx="-12" cy="-12" r="4.6" stroke="white" stroke-width="1.6" fill="#173b9a"/></svg>
 <div class="plot-tip" hidden></div></div>
 <p class="chart-foot">${phase?L('开发集 452 条观测 · 按 39.8521 天折叠','452 early observations · folded at 39.8521 d'):L('开发集 452 条观测 · 横轴为相对天数','452 early observations · relative days')}</p></div>`
}
function hookPlot(){
 const plot=$('.plot');if(!plot)return;
 const svg=$('svg',plot),mark=$('#hovermark',plot),tip=$('.plot-tip',plot),all=$$('circle:not(#hovermark)',svg).map((el,i)=>({x:el.cx.baseVal.value,y:el.cy.baseVal.value,i}));
 const hide=()=>{mark.setAttribute('cx','-12');tip.hidden=true};
 plot.onpointerleave=hide;
 plot.onpointermove=e=>{
  const rect=svg.getBoundingClientRect();if(!rect.width)return;
  const x=(e.clientX-rect.left)*360/rect.width,y=(e.clientY-rect.top)*148/rect.height;
  let best=1e8,p;for(let val of all){const d=(x-val.x)**2+(y-val.y)**2;if(d<best){best=d;p=val}}
  if(best>600){hide();return}
  const [t,v]=obs[p.i];
  mark.setAttribute('cx',p.x);mark.setAttribute('cy',p.y);
  tip.textContent=metric(t,2)+' d · '+metric(v,2)+' m/s';tip.hidden=false;
  tip.style.left=Math.max(0,Math.min(rect.width-tip.offsetWidth,p.x/360*rect.width-tip.offsetWidth/2))+'px';
  tip.style.top=(p.y<50?p.y/148*rect.height+10:p.y/148*rect.height-36)+'px';
 }
}
function scoreBars(items){
 let max=Math.max(...items.map(a=>a[1]));
 return `<div class="bars">${items.map(([key,val,highlight])=>`<div class="bar-item ${highlight?'best':''}"><div class="row space"><span>${key}</span><b>${metric(val,4)}</b></div><div class="bar"><i style="--percent:${val/max*100}%"></i></div></div>`).join('')}</div>`
}
function splitInfo(before=false){
 return `<div class="splitinfo ${before?'overlap':''}">${REPAIR.cases['157'].blocks.map((b,i)=>`<div><div class="row space"><b>${b.block}</b><span>${L('训练','Train')} 1–${b.train_groups}</span><span>${L('验证','Test')} ${b.validation_first}–${b.validation_last}</span></div>
 <div class="foldtrack"><i style="width:${b.train_groups/167*100}%"></i><i style="width:${b.overlap_before/167*100}%"></i></div></div>`).join('')}</div>`
}
