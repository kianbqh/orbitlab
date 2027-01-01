let poll=0,requestPending=false,postPending=false,runError='',armed=false;
const runKeys=['source','designer','reference','solver','audit','score','blind','repair'];
const runOpen=()=>$('#modal').open&&$('#modal').classList.contains('run-dialog');
function serverBadge(){
 updateNetwork();
 if(S.page==='loop')loopSync();
 const state=S.server;
 if($('#diagram')){
  const verifying=state?.status==='running'&&state.mode==='verify';
  for(let [i,meta] of nodeMeta.entries()){
   const key=i===6?'blind':meta[1], el=$('#node-'+i);
   const evt=state?.events?.findLast(v=>v.step===key);
   el.classList.toggle('computing',verifying&&evt?.state==='running');
   el.classList.toggle('unverified',verifying&&!evt);
  }
 }
}
async function syncServer(){
 if(!local||requestPending||postPending)return;
 requestPending=true;
 try{
  const res=await fetch('/api/state',{cache:'no-store',signal:AbortSignal.timeout(4000)});
  if(!res.ok)throw Error('unavailable');
  const payload=await res.json();
  if(!payload.nonce||!payload.status)throw Error('bad response');
  const wasRunning=S.server?.status==='running',changed=S.server?.status!==payload.status||!S.connected;
  if(postPending)return;
  S.server=payload;S.connected=true;runError='';
  if(runOpen()){
    if(changed)runPanel(true);
    else $('#runProgress').innerHTML=progressHTML(payload)
  }else if(wasRunning&&payload.status!=='running'){
    toast(payload.status==='done'?L('运行结束，可点击「运行实验」查看结果','Run finished. Open Run for the results.'):L('运行中断，请查看记录','Run interrupted. Open Run for details.'))
  }
 }catch{
  S.connected=false;runError=L('未连接到本地服务。','Local server is unavailable.');
  if(runOpen())runPanel(true)
 }finally{
  requestPending=false;serverBadge();clearTimeout(poll);
  if(S.connected&&S.server?.status==='running')poll=setTimeout(syncServer,550)
 }
}
function progressHTML(s){
 if(!s||s.status==='idle')return '';
 if(s.mode?.startsWith('loop_'))return loopStatusHTML(s);
 const r=s.result||{},busy=s.status==='running',check=s.mode==='verify';
 const sub=check?L('离线复核','Local verification'):L('新试跑','Fresh trial');
 const final=busy?L('进行中','In progress'):s.status==='done'?L('执行结束','Finished'):L('已中断','Interrupted');
 const english=['Source & split','Assignment','Reference and rubric','Solver submission','Scientific audit','Holdout score','Paired reviews','Revision and window sweep'];
 const labels=headings();labels.splice(6,2,L('配对与盲评','Paired reviews'));
 const completed=new Set(s.events.filter(e=>e.state==='done').map(v=>v.step));
 const steps=runKeys.map((k,i)=>{
   let e=s.events.findLast(v=>v.step===k),style=e?.state||'waiting';
   return `<div class="ev ${style}"><span class="state-icon">${I(({done:'ok',error:'warn',running:'reset',skipped:'minus'})[style]||'clock',16)}</span>
   <span>${S.en?english[i]:labels[i]}</span><small>${S.en?({done:'Complete',error:'Stopped',running:'Running',skipped:'Skipped'})[style]||'Waiting':esc(e?.message||'等待执行')}</small>
   <span class="time">${e?metric(e.elapsed_s,1)+' s':'—'}</span></div>`
 }).join('');
 const outputs=[['assignment',L('新题面','New assignment')],['reference',L('参考判据','Rubric')],['answer',L('试做稿','Solution')],['checks',L('文件检查','File checks')],['audit',L('审核意见','Review')],['usage',L('用量','Usage')]].filter(([k])=>r[k]);
 return `<section class="run-status"><div class="row space wrap"><h3>Run ${esc(s.run)} · ${sub}</h3>${status(final,busy?'idle':s.status==='done'?'ok':'warn')}</div>
 <div class="events">${steps}</div>
 ${s.error?note(esc(s.error),'warn','warn'):''}
 ${check&&s.status==='done'?note(L('原始留出 RMSE ','Original holdout RMSE ')+metric(r.score?.rmse_mps,7)+' m/s · '+(Object.keys(r.blind||{}).length+Object.keys(r.blind2||{}).length)+L(' 份盲评',' reviews')+' · '+(r.sweep_points||0)+L(' 个复算点',' sweep values'),'green','shield'):''}
 ${!check&&r.assignment?`<h4 class="newtitle">${esc(r.assignment.title)}</h4><p>${esc(r.assignment.question)}</p>`:''}
 ${!check&&r.route?`<p>${L('审核路由','Routing')} <code>${esc(r.route)}</code> ${esc(r.reason||'')}</p>`:''}
 ${!check&&!busy?outputs.map(([k,name])=>`<details class="rawdata"><summary>${name}</summary><pre>${esc(JSON.stringify(r[k],null,2))}</pre></details>`).join(''):''}
 ${busy?`<p class="small-text">${L('可关闭这个窗口，任务将继续。顶部状态可重新打开记录。','Close this dialog without stopping the run. The status button returns to it.')}</p>`:
 `<div class="row space wrap"><p class="small-text">${L('阶段右侧显示自启动起累计秒数。','Times are cumulative since the start.')}</p>${bb('run:save',I('export',16)+L('下载执行记录','Save run record'),'btn outline sm')}</div>`}</section>`
}
function runPanel(keep=false){
 if(!keep){armed=false;S.runner='verify';if(S.connected)runError=''}
 const state=S.server, busy=state?.status==='running';
 const content=(!local||!S.connected)?
  `<div class="readable"><h3>${L('当前是独立回放页','Standalone replay')}</h3><p>${L('回放、盲评对照、交互分析和文件下载都可离线使用。重新运行计算需要本机项目。','Replay, blind comparison, the interactive sweep and downloads work offline. Recalculation needs the project on this computer.')}</p>
  ${note(L('在项目根目录双击「打开研究工作台.cmd」，然后在本地服务页面选择运行。','On the project computer, double-click 打开研究工作台.cmd in the project folder. Open Run on that page.'),'info','terminal')}
  <div class="row wrap">${local?bb('run:retry',I('reset',16)+L('重新连接','Reconnect'),'btn primary'):
  `<a class="btn primary inlinebtn" href="http://127.0.0.1:18765/" rel="noreferrer" target="_blank">${L('打开本机服务','Open local service')} ${I('open',16)}</a>`}${bb('closeModal',L('继续回放','Continue replay'),'btn outline')}</div></div>`:
  `<div class="runContent">${busy?'':`<div class="run-options">
   ${['verify','live'].map(k=>bb('run:'+k,`${I(k==='verify'?'shield':'cpu',21)}<span><b>${k==='verify'?L('复核 Run 001','Verify Run 001'):L('新建试跑','New trial')}</b>
    <small>${k==='verify'?L('本地计算 · 不使用模型','Offline · no model calls'):L('最多 4 次 Codex 调用','Up to 4 Codex calls')}</small></span>`,S.runner===k?'active':'','aria-pressed="'+(S.runner===k)+'"')).join('')}</div>
    ${S.runner==='verify'?`<p>${L('用原始数据重建 001，核对题面、预测、留出成绩与两组盲评，再重算修订结果和选期曲线。历史判断保持原样。','Recompute Run 001 from source data. Check the task, predictions, score and both review pairs. Recompute the revisions and period sweep. All saved judgments remain frozen.')}</p>`:
    note(L('用 ChatGPT 登录的 Codex 重新出题、制定判据、试做和审核。沿用当前研究材料和 gpt-6.3-astra medium，最多 4 次调用，消耗订阅额度。新编号单独保存，首页仍展示 001。不会查询新留出成绩、追加盲评或调用 API Key。','Uses your ChatGPT Codex plan for up to four new roles on the same study, with gpt-6.3-astra medium. Results are saved under a new number. The canvas stays on 001. No new holdout score, blind tests or API billing.'),'warn','warn')}
    <div class="run-controls">${armed?bb('run:cancel',L('取消','Cancel'),'btn outline'):''}${bb(S.runner==='verify'?'run:start':armed?'run:confirm':'run:arm',I(S.runner==='verify'?'play':armed?'check':'right',15)+(S.runner==='verify'?L('开始离线复核','Verify locally'):armed?L('确认使用 Codex 额度','Confirm Codex usage'):L('查看用量确认','Continue to confirmation')),'btn primary',postPending?'disabled':'')}</div>
    ${armed?`<p class="small-text">${L('上次四个角色共记录 70,118 token。实际用量随输出而变。只有点击确认才会启动。','The four archived roles used 70,118 tokens. Actual usage varies. Starting a new run requires confirmation.')}</p>`:''}`}
   ${runError?note(esc(runError),'warn','warn'):''}
   <div id="runProgress" aria-live="polite">${progressHTML(state)}</div></div>`;
 dialog(L('运行实验','Run experiment'),content,'run-dialog','terminal');
 if(!keep&&local)syncServer()
}
async function startRun(mode){
 if(postPending||!local||!S.connected||S.server?.status==='running')return;
 if(mode==='live'&&(!armed||S.runner!=='live'))return;
 if(mode==='verify'&&S.runner!=='verify')return;
 armed=false;postPending=true;runError='';
 const request={mode,nonce:S.server.nonce};
 if(mode==='live')request.confirm='USE_CODEX_PLAN';
 runPanel(true);
 try{
  const response=await fetch('/api/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),signal:AbortSignal.timeout(7000)});
  const body=await response.json();
  if(!response.ok){runError=body.error||L('未启动','Did not start');return}
  S.server=body;serverBadge();clearTimeout(poll);poll=setTimeout(syncServer,260)
 }catch{runError=L('未收到响应。请重新连接后查看状态，避免重复启动。','No response. Reconnect to check the current state before starting again.');S.connected=false}
 finally{postPending=false;if(runOpen())runPanel(true)}
}
function onRun(k){
 if(k==='save'){
  const {nonce,...data}=S.server;
  return saveBlob('OrbitLab-'+data.run+'-'+data.mode+'.json',new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
 }
 if(k==='retry')return syncServer();
 if(k==='verify'||k==='live'){S.runner=k;armed=false}
 if(k==='arm'&&S.runner==='live')armed=true;
 if(k==='cancel')armed=false;
 if(k==='start')return startRun('verify');
 if(k==='confirm')return startRun('live');
 runPanel(true)
}
