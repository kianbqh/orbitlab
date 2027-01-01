/* Live mode tracks server events. The archived demonstration always remains available. */
let lpConfirm=false,lpWanted=false,lpRunError='';
const lpSupported=()=>local&&S.connected&&S.server?.loop_support;
const lpHasEvents=()=>!!S.server?.result?.loop_events?.length;
function lpSession(){
 const el=$('#lpSession');if(!el)return;
 const active=S.server?.status==='running'&&S.server?.mode?.startsWith('loop_');
 const label=LP.feed?(S.server?.mode==='loop_verify'?L('离线复核','Verification'):L('新试跑','New trial')):L('实验回放','Replay');
 const run=LP.feed?LP.run:'001';
 el.innerHTML=`<span class="lp-led ${active?'is-working':''}"></span><b>${label}</b><span class="lp-run-id">${esc(run)}</span>`+
 (LP.feed?bb('lr:archive',L('返回存档','Back to 001'),'lp-live-link'):'')+
 (active&&!LP.following?bb('lr:follow',L('跟随执行','Follow run'),'lp-live-link'):'');
}
function lpFollow(set=false){
 if(!lpHasEvents())return;
 const server=S.server,ev=server.result.loop_events,tail=ev.at(-1);
 if(!set&&(!LP.following||LP.scope!==server.mode+'-'+server.run))return;
 const stamp=`${server.run}-${server.mode}-${server.status}-${ev.length}`;if(!set&&LP.seen===stamp)return;
 LP.seen=stamp;LP.feed={events:ev,summary:server.result.loop_summary||null,traces:server.mode==='loop_verify'?D.loop.traces:{}};
 LP.scope=server.mode+'-'+server.run;LP.run=server.run;
 if(LP.following||set){
  LP.id=tail.case;lpLoad(false);LP.preview=false;LP.clock=0;LP.ix=LP.slides.length-1;LP.tab='summary';
 }else lpLoad(false);
 if(server.status!=='running')LP.following=false;
 lpRedrawTrack();lpPaint()
}
function loopStatusHTML(s){
 if(!s||s.status==='idle')return '';
 const running=s.status==='running',events=s.result.loop_events||[],last=events.at(-1);
 const job=s.mode==='loop_live'?L('新试跑','New trial'):L('离线复核','Verification');
 const title=running?L('执行中','Running'):s.status==='done'?L('已完成','Complete'):L('已中断','Interrupted');
 const current=last?`${last.case} · ${lmark(last.round)} · `+esc(last.step):'';
 return `<div class="lp-run-status"><div class="row space wrap"><strong>${job} ${esc(s.run)}</strong>${status(title,running?'idle':s.status==='done'?'ok':'warn')}</div>
 <p>${current}${events.length?` · ${events.length} ${L('条事件','events')}`:''}</p>
 ${s.error?`<p class="lp-caution">${esc(s.error)}</p>`:''}
 ${events.length?`<div class="row wrap">${bb('lr:follow',I('flow',16)+L('查看过程','Open run'),'btn outline sm')}${bb('run:save',I('export',15)+L('导出记录','Save record'),'btn outline sm')}</div>`:''}</div>`
}
function loopRunPanel(update=false){
 if(!update){lpConfirm=false;lpRunError=''}
 const s=S.server, busy=s?.status==='running'||postPending;
 let body='';
 if(!lpSupported()){
  body=`<p>${L('当前可以查看三组完整回放。要复核文件或另跑一轮，请在项目根目录双击「打开研究工作台.cmd」，使用支持闭环的新服务。','The three recorded trials are available offline. For verification or a fresh run, start the updated local server with 打开研究工作台.cmd from the project folder.')}</p>
  ${local?bb('lr:reconnect',I('reset',16)+L('重新连接','Reconnect'),'btn outline'):''}`
 }else if(!busy){
  body=`<div class="lp-run-choice"><h3>${I('shield',19)}${L('复核已存的三组实验','Verify the three archived cases')}</h3>
  <p>${L('重建公开材料、预测、提交和修订记录，逐一比对文件。只使用已保存的模型回复，不消耗订阅额度。','Reconstruct materials, predictions, reviews and edits using archived replies only. No model calls.')}</p>
  ${bb('lr:verify',L('开始离线复核','Verify locally'),'btn primary')}</div>
  <div class="lp-run-choice"><h3>${I('cpu',19)}${L('重新运行三个场景','Run the three conditions again')}</h3>
  <p>${L('使用已登录的 Codex 和同一份初始题目，按真实审核决定后续动作。每组最多 3 轮，总计最多 23 个新会话，消耗订阅额度。原始 001 不变。','Run the same seed with signed-in Codex, using actual reviewer decisions. Up to 3 rounds per condition and 23 new sessions on your plan. Run 001 stays intact.')}</p>
  ${lpConfirm?`<p class="lp-caution">${L('本次会调用 gpt-6.3-astra medium。上次 10 个会话共记录 179,571 token，本次用量可能不同。','This will use gpt-6.3-astra medium. The recorded ten sessions used 179,571 tokens. Actual usage varies.')}</p>`:''}
  <div class="row wrap">${lpConfirm?bb('lr:cancel',L('取消','Cancel'),'btn outline'):''}${bb(lpConfirm?'lr:confirm':'lr:arm',lpConfirm?L('确认使用订阅额度','Confirm Codex usage'):L('查看用量确认','Review usage'),lpConfirm?'btn primary':'btn outline')}</div></div>`
 }else if(!s?.mode?.startsWith('loop_'))body=`<p>${L('正在等待本机任务完成。','Waiting for the running local job.')}</p>`;
 const prev=s?.mode?.startsWith('loop_')?loopStatusHTML(s):'';
 dialog(L('运行闭环实验','Run the workflow'),`<div class="lp-modal">${body}${lpRunError?`<p class="lp-caution">${esc(lpRunError)}</p>`:''}<div id="lpRunState">${prev}</div></div>`,'lp-dialog lp-run-dialog','terminal')
}
function loopSync(){
 lpSession();
 if($('#modal').open&&$('#modal').classList.contains('lp-run-dialog')){
  if(S.server?.status!=='running'||!lpSupported())loopRunPanel(true);
  else if($('#lpRunState')&&S.server?.mode?.startsWith('loop_'))$('#lpRunState').innerHTML=loopStatusHTML(S.server)
 }
 if(lpWanted&&lpHasEvents()&&S.connected){
  lpWanted=false;LP.following=true;lpFollow(true)
 }else if(lpHasEvents()&&LP.scope===S.server.mode+'-'+S.server.run&&S.connected){
  if(LP.following)lpFollow();
  else if(LP.feed){
   const data=S.server.result;
   if(data.loop_events.length!==LP.feed.events.length||data.loop_summary&&!LP.feed.summary){
    LP.feed.events=data.loop_events;LP.feed.summary=data.loop_summary;lpLoad(false);lpRedrawTrack();lpPaint()
   }
  }
 }
}
async function loopRequest(k){
 if(k==='reconnect'){await syncServer();return loopRunPanel()}
 if(k==='archive'){
  loopPause();LP.feed=null;LP.following=false;LP.scope='archive';LP.first=true;lpWanted=false;loopMount();return
 }
 if(k==='follow'){
  if(!lpHasEvents())return;
  $('#modal').close();if(S.page!=='loop')navigate('loop');loopPause();LP.following=true;lpWanted=false;return lpFollow(true)
 }
 if(k==='arm'||k==='cancel'){lpConfirm=k==='arm';return loopRunPanel(true)}
 if(k!=='verify'&&k!=='confirm')return;
 if(!lpSupported()||postPending||S.server.status==='running'||(k==='confirm'&&!lpConfirm))return;
 lpConfirm=false;lpRunError='';postPending=true;lpWanted=false;
 const req={mode:k==='verify'?'loop_verify':'loop_live',nonce:S.server.nonce};
 if(req.mode==='loop_live')req.confirm='START_BLIND_LOOP';
 loopRunPanel(true);
 try{
  const res=await fetch('/api/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(req),signal:AbortSignal.timeout(7000)});
  const body=await res.json();
  if(!res.ok){lpRunError=body.error||L('未能启动。','Unable to start.');return}
  S.server=body;lpWanted=true;LP.following=false;loopPause();$('#modal').close();
  toast(L('已启动，首个事件到达后自动跟随。','Started. The first event will open the live view.'));
  serverBadge();clearTimeout(poll);poll=setTimeout(syncServer,180)
 }catch{
  lpRunError=L('未收到启动回执。请先重新连接检查运行状态。','No response. Reconnect before trying again.');S.connected=false
 }finally{postPending=false;if($('#modal').open&&$('#modal').classList.contains('lp-run-dialog'))loopRunPanel(true)}
}
