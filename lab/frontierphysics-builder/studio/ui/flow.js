function header(){
 $('#header').innerHTML=`<div class="brandrow"><button class="brand" data-act="go:loop" aria-label="OrbitLab">${logo}<span>Orbit<span>Lab</span></span></button><i class="divider"></i></div>
 <nav class="nav" aria-label="${L('页面','Navigation')}">${ROUTES.map((p,i)=>bb('go:'+p,I(['flow','layers','columns','folder'][i],18)+[L('试做闭环','Revision loop'),L('初始试跑','Pilot 001'),L('盲评对照','Blind reviews'),L('实验档案','Evidence')][i],S.page===p?'active':'',S.page===p?'aria-current="page"':'')).join('')}</nav>
 <div class="hdr-actions">
  ${bb("runner",`<i class="dot"></i><span></span>`,"network",'id="network"')}
  <span class="divider"></span>${bb('lang',I('globe',17)+L('EN','中文'),'lang','aria-label="'+L('Switch to English','切换中文')+'"')}
  ${ib('help','question',L('使用说明','Guide'),'help',20)}
  ${bb('download:all',I('export',17)+`<span>${L('导出实验','Export')}</span>`,'btn outline exportBtn','aria-label="'+L('导出实验 ZIP','Download experiment ZIP')+'"')}
 </div>`;
 updateNetwork()
}
function updateNetwork(){
 const el=$('#network');if(!el)return;
 const busy=S.server?.status==='running';
 el.className='network '+(busy?'busy':S.connected?'connected':'');
 const label=busy?L('执行中','Running'):S.connected?L('本地已连接','Connected'):L('离线版','Offline');
 el.title=label+' · '+L('运行设置','Run options');el.ariaLabel=el.title;$('span',el).textContent=label
}
const duration=36;
function graphCard(i){
 const [icon,key,color,role]=nodeMeta[i],idx=(i>=3&&i<6)?8-i:i;
 const link=i===0?'out-r':i===1?'in-l out-r':i===2?'in-l out-b':i===3?'in-t out-l':i===4?'in-r out-l':i===5?'in-r out-b':i===6?'in-t out-r':i===7?'in-l out-r':'in-l';
 const iconset=`<span class="symbol">${I(icon,23)}</span>`;
 return bb('node:'+i,`<span class="n-head">${iconset}<span class="n-main"><strong>${headings()[i]}</strong><span>${captions()[i]}</span></span></span>
 <span class="n-foot"><span class="n-role"><b>${seq(i)}</b>${role}</span><span class="n-check">${I('ok',16)}</span></span>`,'node '+link,`id="node-${i}" style="--accent:${color};--col:${idx%3+1};--row:${Math.floor(idx/3)+1}" aria-label="${seq(i)} ${headings()[i]} · ${captions()[i]}"`)
}
function commentary(){
 return [
  L('保留前 452 条观测，把最后 135 条留给独立评分。','Keep 452 early observations and hold back the last 135 for scoring.'),
  L('周期信号能比恒定速度或线性漂移预测得更准吗？','Can a periodic signal beat constant velocity or linear drift?'),
  L('用早期观测检查四种模型，给合理的替代方法留出空间。','Check four models and allow defensible alternatives.'),
  L('解题者选了单正弦模型，拟合周期约 39.85 天。','The solver selects a sinusoid with a period near 39.85 days.'),
  L('初审建议交给专家，并提出一项检验判据的对照实验。','The review recommends an expert check and a stress test.'),
  L('留出 RMSE 从均值基线的 47.01 降到 5.11 m/s。','Holdout RMSE falls from 47.01 to 5.11 m/s against the constant baseline.'),
  L('只改变选周期的数据范围，保持两份最终预测完全相同。','Change the search window while keeping both final forecasts identical.'),
  L('有计算步骤能定位错误，只有数值时，审核员保留疑问。','The reviewer identifies a faulty step with code and flags a concern without it.'),
  L('修订后 B 段误差升至 5.4191 m/s，验证数据不再参与选周期。','After repair, B rises to 5.4191 m/s. Selection now excludes validation data.')
 ][S.step]
}
function flowHTML(){
 return `<div class="stage ${S.focus?'focus':''}"><section class="board" aria-labelledby="flow-name">
  <div class="stage-top">
   <div><div class="breadcrumb"><span>FrontierPhysics</span>${I('right',14)}<span>Run 001</span></div>
   <h1 id="flow-name">${L('恒星径向速度预测','Predicting stellar velocities')} ${status(L('已完成','Complete'))}</h1></div>
   <div class="stage-actions">${bb('runner',I('terminal',17)+'<span>'+L('运行实验','Run')+'</span>','btn outline runBtn','aria-label="'+L('运行实验','Run experiment')+'"')}
   ${bb('play','','btn primary playBtn','id="play"')}</div>
  </div>
  <div class="viewport" id="viewport"><div id="pan"><div class="diagram" id="diagram">
   <svg class="links" id="links" aria-hidden="true"></svg>${nodeMeta.map((_,i)=>graphCard(i)).join('')}
   </div></div></div>
  <div class="board-tools"><div class="playing-note"></div><div class="zoomtools">${ib('zoomOut','minus',L('缩小','Zoom out'))}${bb('resetZoom','100%','zoomscale','title="'+L('复位','Reset')+'"')}${ib('zoomIn','plus',L('放大','Zoom in'))}<span class="divider"></span>${ib('resetZoom','screen',L('适应画布','Fit to canvas'))}${ib('focus',S.focus?'collapse':'expand',L('切换专注视图','Toggle focus view'))}</div>
   <span class="board-note">${I('route',15)}${L('连线表示执行顺序','Arrows show execution order')}</span></div>
  <div class="playerbox">
    <div class="player">
     ${ib("restart","reset",L("回到起点","Reset"),"restart",17)}
     ${ib("prev","prev",L("上一步","Previous"),"p-prev",15)}
     ${ib("play","play",L("播放","Play"),"p-play",17)}
     ${ib("next","next",L("下一步","Next"),"p-next",15)}
     <span class="timer" id="current">00:00</span>
     <div class="scrub"><div class="tracks">${nodeMeta.map((m,i)=>`<span><i></i></span>`).join('')}</div><input type="range" aria-label="${L('回放进度','Seek in replay')}" min="0" max="${duration}" step="0.01" value="0" id="seek"></div>
     <span class="timer end">00:36</span>
     ${bb("speed","1×","speed","title='"+L("切换播放速度","Playback speed")+"'")}
    </div>
  </div>
 </section>
 <div class="drawer-backdrop" data-act="closeDetails"></div>
 <aside id="details" aria-label="${L('节点详情','Node details')}"></aside>
 </div>`
}
function layoutGraph(){
 const graph=$('#diagram');if(!graph)return;
 const el=$('#links'),v=$('#viewport'),mobile=mq.matches&&window.innerWidth<=680;
 const w=graph.clientWidth,h=graph.clientHeight;
 if(!w||!h)return;
 const nodes=$$('.node').map(n=>({x:n.offsetLeft,y:n.offsetTop,w:n.offsetWidth,h:n.offsetHeight}));
 el.setAttribute('viewBox',`0 0 ${w} ${h}`);
 el.innerHTML=nodes.slice(0,-1).map((a,i)=>{
  const b=nodes[i+1],vert=mobile||[2,5].includes(i);
  let dir=vert?1:a.x<b.x?1:-1;
  const start=vert?[a.x+a.w/2,a.y+a.h]:[a.x+(dir>0?a.w:0),a.y+a.h/2];
  const end=vert?[b.x+b.w/2,b.y]:[b.x+(dir>0?0:b.w),b.y+b.h/2];
  const delta=vert?[0,1]:[dir,0];
  const px=start[0],py=start[1],tx=end[0]-delta[0]*7,ty=end[1]-delta[1]*7;
  const d=`M ${px} ${py} L ${tx} ${ty}`;
  const rot=vert?90:dir===1?0:180;
  return `<g id="edge-${i}" class="edge"><path d="${d}" class="wire"/><path d="${d}" class="active-wire"/><circle cx="${px}" cy="${py}" r="3.2" class="port"/><path transform="translate(${tx} ${ty}) rotate(${rot})" d="M-5 -4 L0 0 -5 4" class="arrowhead"/><circle class="pulse" r="3.2"><animateMotion path="${d}" dur="1.65s" repeatCount="indefinite"/></circle></g>`
 }).join('');
 drawStep();applyZoom()
}
function drawStep(){
 const graph=$('#diagram');if(!graph)return;
 $('.board').inert=mq.matches&&S.open;
 if(mq.matches&&S.open){$('#details').setAttribute('role','dialog');$('#details').setAttribute('aria-modal','true')}
 else{$('#details').removeAttribute('role');$('#details').removeAttribute('aria-modal')}
 graph.classList.toggle('playing',S.playing);
 const tools=$('.board-tools');
 tools.classList.toggle('playing',S.playing);
 $('.playing-note',tools).innerHTML=`<b>${seq(S.step)} / 09</b><span>${commentary()}</span>`;
 if(S.server?.status==='running')serverBadge();
 $$('.node').forEach((el,i)=>{
  el.classList.toggle('current',i===S.step);
  el.classList.toggle('visited',i<S.step||S.ended);
  el.classList.toggle('pending',S.playing&&i>S.step);
  el.setAttribute('aria-pressed',String(i===S.step));
 });
 $$('.edge').forEach((el,i)=>{el.classList.toggle('hot',S.step===i&&!S.ended);el.classList.toggle('passed',i<S.step||S.ended)});
 $('.stage').classList.toggle('open',S.open);$('.stage').classList.toggle('focus',S.focus);
}
function applyZoom(){
 const v=$('#viewport'),p=$('#pan');if(!p)return;
 const limX=Math.max(0,(p.clientWidth*S.zoom-v.clientWidth)/2+24),limY=Math.max(0,(p.clientHeight*S.zoom-v.clientHeight)/2+24);
 S.dx=Math.max(-limX,Math.min(limX,S.dx)); S.dy=Math.max(-limY,Math.min(limY,S.dy));
 p.style.transform=`translate(${S.dx}px,${S.dy}px) scale(${S.zoom})`;
 v.classList.toggle('pannable',S.zoom>1);
 $('.zoomscale').textContent=Math.round(S.zoom*100)+'%';
 $('[data-act="zoomOut"]').disabled=S.zoom<.75;
 $('[data-act="zoomIn"]').disabled=S.zoom>1.55;
}
function resetZoom(){S.zoom=1;S.dx=S.dy=0;applyZoom()}
let observer,frame=0,last=0;
function flowMount(){
 const view=$('#viewport');
 if(S.server?.status==='running')serverBadge();
 observer=new ResizeObserver(layoutGraph);observer.observe($('#diagram'));
 $$('.node').forEach(n=>observer.observe(n));
 let origin=null;
 view.addEventListener('pointerdown',e=>{
  if(S.zoom<=1||e.button!==0||e.target.closest('button'))return;
  origin={x:e.clientX-S.dx,y:e.clientY-S.dy};view.setPointerCapture(e.pointerId);view.classList.add('grabbing')
 });
 view.addEventListener('pointermove',e=>{if(origin){S.dx=e.clientX-origin.x;S.dy=e.clientY-origin.y;applyZoom()}});
 view.addEventListener('lostpointercapture',()=>{origin=null;view.classList.remove('grabbing')});
 $('#seek').oninput=e=>{pause();seek(+e.target.value)};
 layoutGraph();showDetails();updatePlay();renderSeek()
}
function updatePlay(){
 if(!$('#play'))return;
 const action=S.playing?'pause':S.ended?'reset':'play',label=S.playing?L('暂停回放','Pause'):S.ended?L('重新播放','Replay'):S.progress===0?L('播放流程','Play'):L('继续播放','Resume');
 $('#play').innerHTML=I(action,16)+'<span>'+label+'</span>';$('#play').ariaLabel=label;
 $('.p-play').innerHTML=I(action,16);$('.p-play').title=label;$('.p-play').ariaLabel=label;
 $('.speed').textContent=S.speed+'×';$('.p-prev').disabled=S.step===0;$('.p-next').disabled=S.step===8;
 drawStep()
}
function renderSeek(){
 if(!$('#seek'))return;
 $('#current').textContent='00:'+String(Math.floor(S.progress)).padStart(2,'0');
 $('#seek').value=S.progress;
 $$('.tracks i').forEach((el,i)=>el.style.transform='scaleX('+Math.max(0,Math.min(1,S.progress/4-i))+')')
}
function pick(n,{manual=true,open=false,move=false}={}){
 n=Math.max(0,Math.min(8,n));
 if(manual){pause();S.ended=false;S.progress=n*4;S.focus=S.focus&&!open}
 if(open)S.open=true;
 const changed=S.step!==n;
 S.step=n;
 if(manual||changed){
  S.pane='overview';
  showDetails();drawStep();renderSeek();updatePlay();
  $('#announcer').textContent=seq(n)+' '+headings()[n];
  if(move||S.playing&&(window.innerWidth<=680||window.innerHeight<=595)){
   const node=$('#node-'+n);
   if(move)node.focus({preventScroll:true});
   node.scrollIntoView({behavior:reduce.matches?'instant':'smooth',block:'nearest',inline:'nearest'})
  }
  if(S.zoom>1&&S.playing)resetZoom();
  if(open&&mq.matches)$('#details .close').focus({preventScroll:true})
 }
}
function seek(sec){
 S.progress=Math.max(0,Math.min(duration,sec));S.ended=S.progress>=duration;
 pick(Math.min(8,Math.floor(S.progress/4)),{manual:false});
 renderSeek();if(S.ended){pause();updatePlay()}
}
function pause(){S.playing=false;cancelAnimationFrame(frame);last=0;updatePlay()}
function animate(now){
 if(!S.playing||S.page!=='flow')return;
 let delta=last?Math.min(.25,(now-last)/1000):0;last=now;
 seek(S.progress+delta*S.speed);
 if(S.playing)frame=requestAnimationFrame(animate)
}
function togglePlay(){
 if(S.playing){pause();return}
 if(S.ended)seek(0);
 S.playing=true;S.open=false;S.pane='overview';last=0;resetZoom();showDetails();updatePlay();
 if(window.innerWidth<=680)$('#node-'+S.step).scrollIntoView({block:'nearest'});
 frame=requestAnimationFrame(animate)
}
