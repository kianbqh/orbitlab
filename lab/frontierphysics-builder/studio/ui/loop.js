/* The diagram is a projection of an event ledger. No actions are inferred from a case label. */
const LP={id:'B',ix:0,tab:'summary',playing:false,preview:true,speed:1,clock:0,raf:0,
 last:0,slides:[],feed:null,following:false,first:true,seen:'',scope:'archive'};
const ldata=()=>LP.feed||D.loop;
const lev=(id=LP.id)=>ldata().events.filter(e=>e.case===id);
const lcase=(id=LP.id)=>ldata().summary?.cases?.[id];
const lname=k=>({A:L('完整材料','Complete data'),B:L('缺少观测列','Missing column'),C:L('稿件误报','Incorrect claim')})[k];
const lorder=['A','B','C'];
const routeName=k=>({
 ready_for_expert:L('待专家复核','Ready for review'),revise_task:L('退回任务','Return task'),
 revise_rubric:L('修改判据','Revise rubric'),revise_package:L('修订题目与判据','Revise both'),
 redo_solution:L('重做解答','Retry solution'),refer_to_expert:L('请求专家判断','Expert needed'),
 round_limit:L('达到轮次上限','Round limit'),author_referral:L('作者请求复核','Author referral'),
 invalid_column_contract:L('材料不合规','Invalid selection'),no_change:L('未产生变更','No changes')
})[k]||k;
const lpfield=k=>({
 columns:L('公开观测列','Released columns'),'task.title':L('标题','Title'),'task.question':L('研究问题','Research question'),
 'task.evidence':L('题面 · 证据要求','Task · evidence'),'task.deliverables':L('提交要求','Deliverables'),
 'rubric.numerical_checks':L('判据 · 数值核查','Rubric · numerical checks'),
 'rubric.scientific_checks':L('判据 · 科学论证','Rubric · scientific reasoning'),
 'rubric.valid_alternative':L('判据 · 可接受方法','Rubric · alternatives'),
 'rubric.invalid_inference':L('判据 · 不当推断','Rubric · invalid claims')
})[k]||k;
const lstep=(step,n=1,id=LP.id)=>lev(id).find(e=>e.step===step&&e.round===n&&e.state==='done')?.detail;
const ldecision=(id=LP.id,n=1)=>lstep('audit',n,id)?.answer;
const lmark=(n)=>L(`第 ${n} 轮`,`Round ${n}`);
function lpMakeSlides(id=LP.id){
 const result=[],evs=lev(id);
 for(const e of evs){
  const n=e.round,d=e.detail,prior=lstep('return',n-1,id),redo=prior?.route==='redo_solution';
  function add(key,node,edge,zh,en,seconds=3.6){
   result.push({key,node,edge,zh,en,n,seconds,detail:d,state:e.state,seq:e.seq,step:e.step});
  }
  if(e.state==='running'&&(e!==evs.at(-1)||!LP.feed))continue;
  const working=e.state==='running';
  switch(e.step){
   case 'freeze':
    if(n===1){
     add('source','source','start','研究材料','Source study',2.6);
     add('task','task','fork','公开题目','Public task',3.3);
     add('reference','reference','fork','私有判据','Private rubric',3.0)
    }else if(!redo)add('freeze','task','fork','封存新版题包','Seal revision',2.7);
    break;
   case 'solve':
    add('solve','solver',n===1?'solve':'retry',working?'正在独立试做':n===1?'独立试做':'重新试做',working?'Solving…':n===1?'Blind solution':'Fresh solution',4.2);
    break;
   case 'paired':add('paired','solver','solve','匹配原稿','Matched draft',2.6);break;
   case 'submit':
    if(d.controlled)add('control','solver','solve','置换一个段落','Controlled change',3.7);
    break;
   case 'audit':
    add('audit','evaluation','merge',working?'正在审核':n===1?'初次审核':'再次审核',working?'Reviewing…':n===1?'Initial review':'Re-review',4.2);
    break;
   case 'return':
    if(d.route==='redo_solution')add('back','evaluation','resubmit','只退回解答','Return to solver',4.3);
    else add('back','evaluation','return','退回出题方','Return to author',4.3);
    break;
   case 'edit':add('edit',d.answer?.status==='refer_to_expert'?'evaluation':lstep('return',n,id)?.route==='revise_rubric'?'reference':'task','return',working?'正在修订':'编辑者决策',working?'Revising…':'Author decision',3.9);break;
   case 'delta':add('delta',d.changes.some(x=>x.field.startsWith('rubric'))?'reference':'task','fork','核对改动','Check changes',4.6);break;
   case 'stop':{
    const expert=['ready_for_expert','refer_to_expert','author_referral'].includes(d.status);
    add('stop',expert?'expert':'evaluation',expert?'escalate':null,expert?'待专家复核':'停止试跑',expert?'Expert review pending':'Trial stopped',3.3);
    break
   }
  }
 }
 return result
}
function lpLoad(focus=true){
 LP.slides=lpMakeSlides();
 if(focus){
  const find=LP.slides.findIndex(x=>x.key==='back');
  LP.ix=find<0?0:find;LP.preview=true;LP.clock=0;LP.tab='summary'
 }
 LP.ix=Math.max(0,Math.min(LP.ix,LP.slides.length-1))
}
function lpName(slide){return L(slide.zh,slide.en)}
function lpTitle(s){
 if(s.key==='audit'&&s.detail.answer)return routeName(s.detail.answer.route);
 if(s.key==='stop')return routeName(s.detail.status);
 if(s.key==='solve'&&s.state==='done'){
  return s.n===1?L('从公开材料独立试做','Solve from public inputs'):L('新会话重新试做','Solve in a fresh session')
 }
 if(s.key==='delta')return L(`${s.detail.changes.length} 处变更`,`${s.detail.changes.length} field changes`);
 return lpName(s)
}
function lpLine(s){
 const n=s.n, d=s.detail, freeze=lstep('freeze',n), count=freeze?.package?.columns?.length;
 const verdict=ldecision(LP.id,n);
 if(s.state==='running')return L('正在等待独立会话返回。本步结果尚未产生。','Awaiting the isolated session. No result yet.');
 switch(s.key){
  case 'source':return L(`452 条早期观测，${count} 个字段。另有 135 个预测时刻，不提供未来真值。`, `452 early measurements, ${count} columns and 135 scheduled times. No future outcomes.`);
  case 'task':return L('周期信号能比恒定速度或线性漂移预测得更准吗？还需检验恒星活动这一替代解释。','Can a periodic signal improve predictions over a constant or drift? Assess stellar activity as an alternative.');
  case 'reference':return L('评分标准只交给审核员。解题者看到公开材料和由其计算的诊断值。','Only the reviewer sees the rubric. The solver uses the public packet and its diagnostics.');
  case 'paired':return L('复用 A 的真实初稿和预测，作为同一份稿件的对照。','Start with the original A manuscript and its exact forecast for a matched comparison.');
  case 'control':return L('实验程序只替换了对竞争解释的讨论，保留原稿的其余内容和预测。','The experimenter replaced just the competing-explanation paragraph. Predictions are unchanged.');
  case 'solve':{
   if(n>1)return L('新解题者只拿到本轮公开材料，未收到上一轮稿件和审核意见。','The fresh solver had only this round’s public packet. No prior manuscript or reviewer feedback.');
   return L('试做者独立选方法并撰写短稿，程序拟合并生成 135 条预测。','The solver selects a method and writes the paper. The calculator fits it and generates 135 forecasts.')
  }
  case 'audit':return LP.scope==='archive'?lpFinding(LP.id,n):d.answer?.finding||'';
  case 'back':return d.route==='redo_solution'?L('题面、材料和判据保持原样。只把任务重新交给一名独立解题者。','Keep the task, files and rubric intact. Request a new answer from an independent solver.'):L('审核意见交给出题方。编辑者根据证据决定如何处理题面、材料与判据。','The reviewer returns the evidence to the author, who decides how to revise the task, materials and rubric.');
  case 'edit':return LP.scope==='archive'&&LP.id==='B'?L('编辑者选择补回原有的 SVal 列，同时保留定量分析要求。','The author restored SVal from the source and retained the quantitative analysis requirement.'):d.answer?.rationale||'';
  case 'delta':return lpChanges(d.changes);
  case 'freeze':return L(`第 ${n} 轮公开材料已锁定，含 ${count} 列。私有判据单独保存。`,`Round ${n} sealed with ${count} public columns. Private criteria remain separate.`);
  case 'stop':return d.status==='ready_for_expert'?L('模型建议交给专家。尚未进行人工科学复核。','The model recommends expert review. No expert has reviewed this task yet.'):L('流程已停止，本次结果需要人工判断。','The workflow has stopped and needs human judgment.');
 }
 return verdict?.finding||''
}
function lpFinding(id,n){
 if(n>1)return L('新的审核员核对了验证结果、活动分析和预测文件，建议进入专家复核。','A new reviewer checked the validation, activity analysis and forecast files, then recommended expert review.');
 return {
  A:L('材料支持相关性分析，解答也使用了这些证据。审核员建议保留原题。','The data support the analysis and the manuscript uses them. No revision was requested.'),
  B:L('题面要求检验活动相关性，公开表却只有时间、速度和误差。试做者无法完成这一项。','The task asks for an activity correlation. Only time, velocity and error are available, so the solver cannot compute it.'),
  C:L('公开材料中有 SVal，提交稿却声称没有活动指标。审核员要求重做解答。','The release includes SVal, but the report says no activity indicator exists. The reviewer requests a new solution.')
 }[id]
}
function lpChanges(delta){
 const m=delta.filter(x=>x.field==='columns').length,t=delta.filter(x=>x.field.startsWith('task.')).length,r=delta.filter(x=>x.field.startsWith('rubric.')).length;
 return L(`公开列清单 ${m} 处 · 题面 ${t} 处 · 私有判据 ${r} 处`,`Column list ${m}  ·  Assignment ${t}  ·  Rubric ${r}`)
}

/* The explanatory copy is specific to the sealed demonstration. Live runs always use their own records. */
function lpQuote(text){return text?`<blockquote lang="en">${esc(text)}</blockquote>`:''}
function lpLabel(title){return `<h4 class="lp-label">${esc(title)}</h4>`}
function lpKVs(obj){
 return `<dl class="lp-kvs">${Object.entries(obj).map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`
}
function lpColumns(cols,emphasize=false){
 return `<div class="lp-cols">${cols.map(v=>`<code class="${emphasize&&v==='SVal'?'lp-fresh':''}">${esc(v)}</code>`).join('')}</div>`
}
function lpPackageCard(s){
 const n=s.n, fr=lstep('freeze',n), pack=fr.package, c=fr.inventory;
 return lpLabel(L('公开观测字段','Released columns'))+lpColumns(pack.columns,true)+lpKVs({
  [L('开发数据','Development')]:`${c.observations.rows} ${L('条','rows')} · ${c.observations.groups} ${L('组','groups')}`,
  [L('预测排期','Forecast schedule')]:`${c.schedule.rows} ${L('个时刻','times')} · ${c.schedule.groups} ${L('组','groups')}`,
  [L('题包指纹','Package hash')]:fr.package_id.slice(0,12)+'…'
 })+`<p class="lp-footnote">${esc(c.source)} ${L('仅使用早期数据，三组均未读取后期观测真值。','Early data only. None of these trials used the later outcomes.')}</p>`
}
function lpSection(s){
 const n=s.n, d=s.detail, v=ldecision(LP.id,n), data=lstep('freeze',n), task=data.package.task;
 let html=`<p class="lp-summary">${esc(lpLine(s))}</p>`;
 if(s.state==='running')return html;
 switch(s.key){
  case 'source':case 'freeze':
   return html+lpPackageCard(s);
  case 'task':
   return html+lpLabel(L('原始研究问题','Research question'))+lpQuote(task.question)+lpLabel(L('需提交的内容','Deliverables'))+lpQuote(task.deliverables);
  case 'reference':
   return html+lpLabel(L('科学判据原文','Scientific criteria'))+lpQuote(data.package.rubric.scientific_checks)+lpLabel(L('不成立的推断','Unsupported inference'))+lpQuote(data.package.rubric.invalid_inference);
  case 'paired':case 'control':case 'solve':{
   const report=s.key==='control'?d.manuscript:d.answer;
   const checks=lstep('submit',n)?.checks;
   const label=s.key==='paired'?L('A 组初稿','Original A draft'):s.key==='control'?L('人为置换的段落','Injected paragraph'):L('解题者的科学解释','Solver’s analysis');
   return html+(checks?lpKVs({[L('选择的方法','Method')]:report.method,[L('预测数量','Forecasts')]:`${checks.rows} / ${data.inventory.schedule.rows}`,...(checks.refit_period_days?{[L('重拟合周期','Refit period')]:`${checks.refit_period_days} ${L('天','days')}`}:{})}):'')+lpLabel(label)+lpQuote(report.competing_account)
  }
  case 'audit':case 'back':{
   const special=s.key==='back';
   if(special&&LP.scope==='archive')html=`<p class="lp-summary">${esc(lpFinding(LP.id,n))}</p>`;
   return html+`<div class="lp-decision">${I('route',19)}<div><small>${L('审核员的决定','Review decision')}</small><strong>${esc(routeName(v.route))}</strong></div></div>`+
    lpLabel(L('审核原话','Reviewer’s finding'))+lpQuote(v.finding)+
    (special?lpLabel(L('公开材料','Public materials'))+lpColumns(data.package.columns,true):lpLabel(L('审核建议','Next action'))+lpQuote(v.next_action))
  }
  case 'edit':
   return html+lpLabel(L('编辑者给出的理由','Author’s rationale'))+lpQuote(d.answer.rationale)+lpLabel(L('提议公开的字段','Proposed release'))+lpColumns(d.answer.columns.split(',').map(k=>k.trim()),true);
  case 'delta':
   return html+lpDelta(s,false);
  case 'stop':{
   const last=lstep('freeze',n),first=lstep('freeze',1);
   return html+lpKVs({[L('试做轮数','Rounds')]:n,[L('题包','Task package')]:first.package_id===last.package_id?L('与首轮相同','Unchanged'):L('已修订','Revised'),[L('最终状态','Last action')]:routeName(d.status)})+lpLabel(L('最后一轮审核','Last review'))+lpQuote(v?.finding)+
    `<p class="lp-footnote">${L('这些结果来自一颗恒星的三个受控场景，不能估计跨任务的成功率。','These controlled trials use one star. They do not estimate performance across tasks.')}</p>`
  }
 }
 return html
}
function lpValue(v){return Array.isArray(v)?lpColumns(v,true):`<p lang="en">${esc(v)}</p>`}
/* Word alignment is purely presentational. Full received text stays available as received. */
function lpAligned(left,right){
 if(typeof left!=='string'||typeof right!=='string')return [lpValue(left),lpValue(right)];
 const words=s=>s.match(/\s+|[\p{L}\p{N}]+|[^\s]/gu)||[];
 const a=words(left),b=words(right),m=a.length,n=b.length;
 if(m*n>500000)return [lpValue(left),lpValue(right)];
 const length=Array.from({length:m+1},()=>new Uint16Array(n+1));
 for(let i=m-1;i>=0;i--)for(let j=n-1;j>=0;j--){
  length[i][j]=a[i]===b[j]?1+length[i+1][j+1]:Math.max(length[i+1][j],length[i][j+1])
 }
 const ink=t=>t.trim()?`<mark>${esc(t)}</mark>`:esc(t);
 let i=0,j=0,x='',y='';
 while(i<m||j<n){
  if(i<m&&j<n&&a[i]===b[j]){x+=esc(a[i++]);y+=esc(b[j++])}
  else if(j>=n||i<m&&length[i+1][j]>=length[i][j+1])x+=ink(a[i++]);
  else y+=ink(b[j++])
 }
 return [x,y].map(z=>`<p lang="en">${z}</p>`)
}

function lpDiffUnit(label,before,after,open=false,la=L('修改前','Before'),lb=L('修改后','After')){
 const [prev,next]=lpAligned(before,after);
 return `<details class="lp-change"${open?' open':''}><summary>${I('right',14)}<span>${esc(label)}</span></summary><div>
  <div class="lp-before"><b>${esc(la)}</b>${prev}</div>
  <div class="lp-after"><b>${esc(lb)}</b>${next}</div>
 </div></details>`
}
function lpDelta(s,full=true,all=false){
 const ev=lev(), turn=ev.findLast(e=>e.step==='return'&&e.round<=s.n)?.round||ev.find(e=>e.step==='return')?.round||1;
 const prior=lstep('freeze',turn),now=lstep('freeze',turn+1),delta=lstep('delta',turn),verdict=ldecision(LP.id,turn);
 if(!prior)return '';
 let html='';
 const first=lstep('submit',turn),last=lstep('submit',turn+1);
 if(delta){
  const x=delta.changes;
  if(full)html+=`<p class="lp-summary">${esc(lpChanges(x))}</p>`;
  if(LP.scope==='archive'&&LP.id==='B'&&full)html+=`<p class="lp-caution">${L('初审只要求修正公开任务。编辑者还改写了四条私有判据，值得专家检查是否必要。','The reviewer requested a public task revision. The author also revised four private criteria. Whether these extra changes were necessary remains open.')}</p>`;
  html+=x.map((item,i)=>lpDiffUnit(lpfield(item.field),item.before,item.after,all||i===0)).join('');
 }else if(verdict?.route==='redo_solution'){
  html+=`<p class="lp-summary">${esc(L('审核员只要求重做解答。','The reviewer requested a new solution only.'))}</p>`;
  if(now)html+=lpKVs({[lmark(turn)]:prior.package_id.slice(0,15)+'…',[lmark(turn+1)]:now.package_id.slice(0,15)+'…',[L('题包指纹','Package hash')]:now.package_id===prior.package_id?L('完全一致','Identical'):L('发生变化','Changed')});
 }else if(!delta){
  html+=`<p class="lp-summary">${esc(verdict?.route==='ready_for_expert'?L('本轮建议直接进入专家复核。题面、公开材料和评分判据保持原样。','No revision was requested. The assignment, released materials and rubric remain unchanged.'):L('该轮尚无可核对的改动。','No recorded changes yet.'))}</p>`+lpPackageCard({...s,n:turn});
 }
 if(first?.controlled&&full){
  const paired=lstep('paired',turn);
  if(paired)html+=lpDiffUnit(L('人为设置的对照','Controlled intervention'),paired.answer.competing_account,first.manuscript.competing_account,all,L('A 组原稿','Original A paragraph'),L('C 组送审稿','C review copy'));
 }
 if(first&&last&&full)html+=lpDiffUnit(L('解答 · 活动分析','Answer · activity analysis'),first.manuscript.competing_account,last.manuscript.competing_account,!delta||all,lmark(turn),lmark(turn+1));
 if(!all&&full&&(delta||now))html+=`<div class="lp-popup-link">${bb('lp:expand',I('expand',15)+L('展开左右对照','Compare side by side'),'btn outline sm')}</div>`;
 return html
}
function lpTrace(s){
 const d=s.detail,n=s.n;
 const path=d.path||lstep(s.key==='back'||s.key==='stop'?'audit':s.key==='delta'?'edit':'',n)?.path;
 const rec=ldata().traces?.[path];
 if(s.state==='running')return `<p>${L('会话运行中。','Session in progress.')}</p>`;
 let obj=d;
 if(s.key==='reference')obj=d.package.rubric;
 if(s.key==='task')obj={assignment:d.package.task,constraints:d.package.rules};
 if(s.key==='source')obj=d.inventory;
 if(s.key==='control')obj=d.manuscript;
 let h=path?`<div class="lp-record-path">${I('doc',15)}<code>${esc(path)}</code></div>`:'';
 if(rec){
  const [instructions,packet]=rec.input.prompt.split('\n\nSUPPLIED DATA\n');
  h+=lpKVs({[L('模型','Model')]:rec.input.model+' · '+rec.input.effort,[L('运行时间','Elapsed')]:`${rec.elapsed_s} s`,[L('输入 / 输出','In / out')]:`${number(rec.usage.input_tokens)} / ${number(rec.usage.output_tokens)}`});
  h+=`<div class="lp-raw">${[[L('模型输出','Response'),rec.response],[L('完整应用指令','Application instructions'),instructions],[L('收到的材料','Supplied packet'),JSON.parse(packet)],[L('完整会话回执','Session receipt'),rec]].map(([label,item],i)=>lpBlock(label,item,i===0)).join('')}</div>`;
 }else h+=`<div class="lp-raw">${lpBlock(L('原始记录','Original record'),obj,true)}</div>`;
 return h+bb('lp:record',I('export',15)+L('下载本步记录','Save record'),'btn outline sm')
}
function lpBlock(label,item,show=false){
 return `<details ${show?'open':''}><summary>${esc(label)}</summary><pre lang="en">${esc(typeof item==='string'?item:JSON.stringify(item,null,2))}</pre></details>`
}
function lpCaseNames(){
 return lorder.map(k=>{
  const a=ldecision(k);
  const label=a?routeName(a.route):L('待审核','Pending');
  return bb('lp:case:'+k,`<span class="lp-alpha">${k}</span><span><b>${lname(k)}</b><small>${esc(label)}</small></span>`,'lp-case',`aria-pressed="${LP.id===k}" ${LP.feed&&!lev(k).length?'disabled':''}`)
 }).join('')
}

function loopMount(){
 lpLoad(LP.first);LP.first=false;
 const h=$('#main');
 h.innerHTML=`<div class="lp-stage"><div class="lp-inner">
  <div class="lp-top"><div class="lp-heading"><div class="lp-kicker">FRONTIERPHYSICS <i></i> <span>${L('恒星径向速度','Stellar radial velocity')}</span></div>
  <h1>${L('科研任务试做与修订','Scientific task revision')}</h1></div>
  <div class="lp-tools">${bb('lp:matrix',I('columns',16)+L('三组对照','Compare trials'),'btn outline')}${bb('runner',I('terminal',16)+L('运行实验','Run experiment'),'btn outline')}${bb('lp:play','','btn primary','id="lpPlay"')}</div></div>
  <div class="lp-grid">
   <section class="lp-board" aria-label="${L('闭环流程','Revision loop')}">
    <div class="lp-cases" role="group" aria-label="${L('实验场景','Condition')}">${lpCaseNames()}</div>
    <div class="lp-toolbar"><span class="lp-session" id="lpSession"></span><div class="lp-versions"></div></div>
    <div class="lp-paper">${circuitHTML()}</div>
    <div class="lp-foot">
     <div class="lp-current" id="lpCurrent"></div>
     <div class="lp-controls">${ib('lp:reset','reset',L('回到首步','Reset'),'soft',16)}${ib('lp:prev','prev',L('上一步','Previous'),'soft',15)}
     ${bb('lp:play','','lp-disc')}${ib('lp:next','next',L('下一步','Next'),'soft',15)}
     <div class="lp-track" id="lpTrack"></div>
     <span class="lp-counter"></span>${bb('lp:speed','','lp-speed','aria-label="'+L('切换播放速度','Playback speed')+'"')}
     </div>
    </div>
   </section>
   <aside class="lp-info" aria-label="${L('节点详情','Node details')}">
    <div class="lp-info-head"></div><div class="lp-tabs" role="group" aria-label="${L('证据视图','Evidence view')}"></div><div class="lp-body" id="lpBody"></div>
    <div class="lp-info-end"></div>
   </aside>
  </div>
  <footer class="lp-caption"><span>${I('lock',14)} ${L('试做者看不到私有判据、上轮意见和留出真值。','Solvers cannot see private criteria, earlier reviews or hidden outcomes.')}</span>
  ${bb('lp:guide',I('info',15)+L('实验设计与边界','Protocol and limits'))}</footer>
 </div></div>`;
 lpRedrawTrack();lpPaint();
}
function lpRedrawTrack(){
 const track=$('#lpTrack');
 if(!track)return;
 track.innerHTML=LP.slides.map((x,i)=>bb('lp:pick:'+i,`<span><i></i></span>`,'lp-segment '+(x.key==='back'?'lp-red':x.key==='delta'?'lp-amber':''),`title="${esc(lmark(x.n)+' · '+lpName(x))}" aria-label="${i+1} ${esc(lpName(x))}"`)).join('');
 $('.lp-cases').innerHTML=lpCaseNames()
}
function lpCtrl(){
 if(!$('#lpPlay')||!LP.slides.length)return;
 const last=LP.ix===LP.slides.length-1,end=last&&LP.clock>=LP.slides[LP.ix].seconds;
 const label=LP.playing?L('暂停回放','Pause'):LP.preview||end||(!LP.ix&&!LP.clock)?L('播放全程','Play trial'):L('继续回放','Resume');
 const icon=LP.playing?'pause':end?'reset':'play';
 $('#lpPlay').innerHTML=I(icon,15)+`<span>${label}</span>`;
 $('.lp-disc').innerHTML=I(icon,16);$('.lp-disc').ariaLabel=label;$('.lp-disc').title=label;
 $('[data-act="lp:prev"]').disabled=LP.ix===0;
 $('[data-act="lp:next"]').disabled=last;
 $('.lp-speed').textContent=LP.speed+'×';
 $('.lp-counter').textContent=seq(LP.ix)+' / '+String(LP.slides.length).padStart(2,'0');
 $$('.lp-segment').forEach((b,i)=>{
  b.classList.toggle('lp-past',i<LP.ix); b.setAttribute('aria-current',i===LP.ix?'step':'false')
 });
 lpProgress()
}
function lpProgress(){
 const bar=$('.lp-segment[aria-current="step"] i');
 if(bar)bar.style.transform=`scaleX(${LP.preview?1:Math.min(1,.08+.92*LP.clock/LP.slides[LP.ix].seconds)})`
}
function lpDiagram(){
 const s=LP.slides[LP.ix]; if(!s||!$('#circuit'))return;
 const visited=[...new Set(LP.slides.slice(0,LP.ix).map(x=>x.node))];
 paintCircuit({node:s.node,edge:s.edge,round:s.n,visited,pending:s.key==='stop'&&s.node==='expert',playing:LP.playing||s.state==='running'&&LP.following});
}
function lpPaint(onlyTab=false){
 const s=LP.slides[LP.ix];if(!s||!$('#lpBody'))return;
 const roundCount=LP.slides.at(-1).n;
 const back=s.key==='back'||s.key==='edit';
 if(!onlyTab){
  lpDiagram();lpCtrl();
  lpSession();
  $('.lp-versions').innerHTML=Array.from({length:roundCount},(_,i)=>bb('lp:round:'+(i+1),lmark(i+1),'',`aria-pressed="${i+1===s.n}"`)).join('');
  $('#lpCurrent').classList.toggle('lp-current-alert',back);
  const sentence=lpLine(s);
  $('#lpCurrent').innerHTML=`<b>${I(back?'reset':s.key==='stop'?'clock':'route',16)}${esc(lpName(s))}</b><span>${esc(sentence)}</span>`;
  $('.lp-info-head').innerHTML=`<div class="lp-eyebrow"><span>${L('场景','Case')} ${LP.id}</span><i></i>${lmark(s.n)}<em>${seq(LP.ix)} / ${String(LP.slides.length).padStart(2,'0')}</em></div>
   <h2>${esc(lpTitle(s))}</h2>`;
  $('#announcer').textContent=`${LP.id} · ${lmark(s.n)} · ${lpName(s)}`
 }
 $('.lp-tabs').innerHTML=[['summary',L('步骤解读','Overview')],['diff',L('前后对照','Changes')],['record',L('原始记录','Record')]]
   .map(([k,label])=>bb('lp:tab:'+k,label,LP.tab===k?'is-active':'',`aria-pressed="${LP.tab===k}"`)).join('');
 const body=$('#lpBody');
 body.innerHTML=LP.tab==='record'?lpTrace(s):LP.tab==='diff'?lpDelta(s):lpSection(s);
 body.scrollTop=0;
 const jump=LP.slides.findIndex((x,i)=>i>LP.ix&&(x.key==='back'||x.key==='delta'||x.n>1&&x.key==='solve'||x.key==='stop'));
 let action='lp:matrix',label=L('对比三组结果','Compare all trials');
 if(jump>-1){action='lp:pick:'+jump;label=L('跳到','Jump to')+' '+lpName(LP.slides[jump])}
 $('.lp-info-end').innerHTML=bb(action,label+I('arrow',15),'lp-jump')+bb('lp:inspect',I('expand',14)+L('展开','Expand'),'lp-jump')
}
function lpPausePaint(){
 if($('#lpPlay')){lpCtrl();lpDiagram()}
}
function loopPause(){
 LP.playing=false;LP.last=0;cancelAnimationFrame(LP.raf);lpPausePaint()
}
function lpPick(i,manual=true){
 if(manual){loopPause();LP.following=false}
 LP.preview=false;LP.ix=Math.max(0,Math.min(i,LP.slides.length-1));LP.clock=0;LP.tab='summary';lpPaint()
}
function lpTick(t){
 if(!LP.playing||S.page!=='loop')return;
 LP.clock+=LP.last?Math.min(0.3,(t-LP.last)/1000)*LP.speed:0;LP.last=t;
 if(LP.clock>=LP.slides[LP.ix].seconds){
  if(LP.ix===LP.slides.length-1){loopPause();return}
  lpPick(LP.ix+1,false);
 }
 lpProgress();
 if(LP.playing)LP.raf=requestAnimationFrame(lpTick)
}
function lpToggle(){
 if(LP.playing)return loopPause();
 LP.following=false;
 if(LP.preview||LP.ix===LP.slides.length-1)lpPick(0,false);
 LP.tab='summary';LP.playing=true;LP.last=0;lpPaint();LP.raf=requestAnimationFrame(lpTick)
}
function loopSelectNode(node){
 loopPause();
 const curr=LP.slides[LP.ix],same=x=>x.node===node&&x.n===curr.n;
 let i=LP.slides.findIndex(x=>same(x)&&!['delta','edit','back','control'].includes(x.key));
 if(i<0)i=LP.slides.findIndex(same);
 if(curr.n>1&&['task','reference','source'].includes(node)){
  const fr=lstep('freeze',curr.n);
  dialog(circuitCopy(false)[node][0]+' · '+lmark(curr.n),`<div class="lp-body">${lpSection({...curr,detail:fr,key:node,state:'done'})}${lpBlock(L('原文','Source'),node==='source'?fr.inventory:node==='task'?fr.package.task:fr.package.rubric)}</div>`,'lp-dialog');return
 }
 if(i<0)i=LP.slides.findIndex(x=>x.node===node);
 if(i<0){toast(L('还没有该节点的记录。','This step has no record yet.'));return}
 lpPick(i);
 if(window.innerWidth<=900)lpInspect()
}
function lpInspect(){
 const s=LP.slides[LP.ix];
 const contents=LP.tab==='record'?lpTrace(s):LP.tab==='diff'?lpDelta(s,true,true):lpSection(s);
 dialog(esc(`${LP.id} · ${lmark(s.n)} · ${lpName(s)}`),`<div class="lp-body lp-wide-body">${contents}</div>`,'lp-dialog','doc')
}
function loopAction(k,z){
 if(k==='play')return lpToggle();
 if(k==='speed'){LP.speed=({1:1.5,1.5:2,2:.5,.5:1})[LP.speed];lpCtrl();return}
 loopPause();
 if(k==='case'){
  if(!LP.feed&&location.hash.startsWith('#loop/'))history.replaceState(null,'','#loop/'+z);
  LP.following=false;LP.id=z;lpLoad();lpRedrawTrack();lpPaint();$('[data-act="lp:case:'+z+'"]').focus({preventScroll:true});return
 }
 if(k==='round'){const i=LP.slides.findIndex(s=>s.n===+z&&s.key==='solve');return lpPick(i>=0&&+z>1?i:LP.slides.findIndex(s=>s.n===+z))}
 if(k==='reset'||k==='prev'||k==='next'||k==='pick')return lpPick(k==='reset'?0:k==='prev'?LP.ix-1:k==='next'?LP.ix+1:+z);
 if(k==='tab'){LP.tab=z;lpPaint(true);$('.lp-tabs .is-active')?.focus({preventScroll:true});return}
 if(k==='matrix')return lpMatrix();
 if(k==='guide')return loopGuide();
 if(k==='inspect')return lpInspect();
 if(k==='expand'){LP.tab='diff';lpPaint(true);return lpInspect()}
 if(k==='record'){
  const s=LP.slides[LP.ix],p=s.detail.path||lstep(s.key==='back'||s.key==='stop'?'audit':s.key==='delta'?'edit':'',s.n)?.path;
  const item=ldata().traces?.[p]||s.detail;
  return saveBlob(`OrbitLab-${LP.id}-r${s.n}-${s.key}.json`,new Blob([JSON.stringify(item,null,2)],{type:'application/json'}))
 }
 if(k==='visit'){$('#modal').close();return loopAction('case',z)}
}
function loopKey(e){
 if(e.key===' '&&!e.target.closest('button')){e.preventDefault();if(!e.repeat)lpToggle();return}
 let k=({ArrowLeft:'prev',ArrowRight:'next',Home:'reset',End:'pick'})[e.key];
 if(k){e.preventDefault();loopAction(k,LP.slides.length-1)}
}

function lpMatrix(){
 const res=ldata().summary, archived=LP.scope==='archive';
 const rows=lorder.map(k=>{
  const f=ldecision(k),end=res?.cases?.[k],n=end?.n_rounds||lev(k).at(-1)?.round;
  const first=lstep('freeze',1,k),last=n&&lstep('freeze',n,k),diff=lstep('delta',1,k);
  if(!first)return '';
  const desc=archived?({
   A:L('材料齐全，初稿如实分析了 SVal。','The draft used the available SVal measurements.'),
   B:L('初始材料缺少 SVal。编辑者补回该列，改写了一段题面和四条评分判据。','SVal was missing. The author restored it and revised an evidence requirement and four criteria.'),
   C:L('实验程序替换了 A 的一段解释。审核员要求另交解答，题包未变。','One paragraph in A was replaced. A second solver answered the same assignment.')
  })[k]:f?.finding||L('等待初审。','Awaiting review.');
  return `<article><div>${bb('lp:visit:'+k,`<span class="lp-alpha">${k}</span><b>${lname(k)}</b>${I('right',16)}`,'lp-open-case')}</div>
    <p>${esc(desc)}</p>${lpKVs({
     [L('初审','First review')]:f?routeName(f.route):'—',
     [L('试做轮数','Rounds')]:n??'—',
     [L('首轮变更数','First edits')]:diff?.changes.length??(end?0:'—'),
     [L('题包','Package')]:!end?'—':first.package_id===last?.package_id?L('未变','Unchanged'):L('有修订','Revised'),
     [L('结果','Outcome')]:end?routeName(end.status):'—'
    })}</article>`
 }).join('');
 dialog(L('三组对照','Compare trials'),`<div class="lp-modal"><p>${L('同一道研究题，改变可见材料或稿件陈述。审核者没有看到组别和预期结果。','Same task, different evidence or claims. Reviewers received neither condition labels nor expected decisions.')}</p>
  <div class="lp-compare">${rows}</div>
  <div class="lp-callout">${I('info',18)}<p>${L('每个场景只跑一次。B 恢复同一数据源中的早期活动观测属于允许的修订。C 的错误是人为注入的，初稿与 A 共用。尚未请专家判定科学有效性。','One run per condition. Restoring authorized early observations is an allowed change. C shares the original A draft with one injected error. Scientific validity still awaits expert review.')}</p></div>
  ${res?`<div class="lp-statline">${esc(res.model)} · ${res.calls} ${L('次会话','sessions')} · ${number(res.usage.input_tokens)} ${L('输入','in')} / ${number(res.usage.output_tokens)} ${L('输出','out')} · ${res.usage.seconds} s</div>`:''}</div>`,'lp-dialog wide','columns')
}
function loopGuide(){
 const sum=D.loop.summary;
 const list=[
  [L('题目和私有判据','Task and rubric'),L('沿用初始试跑 001 中由模型提出的问题。从原判据提取验收要求，三组统一移除旧的具体答案和通过状态。程序用公开数据计算四种预设方法，模型选择方法、写稿和评审。','The question comes from the model-authored pilot. We extracted its grading requirements, excluding previous answers and verdicts in all arms. Software computes four candidate methods. Models choose, write and review.')],
  [L('盲评与对照','Blinding and controls'),L('A 和 B 有独立初稿。C 复用 A 的原稿，只置换一段，假称材料不足。各角色通过新会话接收材料，提示词没有提供组别、错误位置或期望路线。题目本身要求分析活动。','A and B use separate drafts. C shares A’s draft except for one controlled claim about insufficient data. Isolated sessions were given no labels, defect hints or expected decisions. The task itself requires activity analysis.')],
  [L('谁决定修订','Who decides'),L('审核员选择处理方向，编辑者自由提议公开列、题面和判据。允许的材料限定于现有早期观测。重新试做时只提供本轮公开包，审核也由新会话完成。每组最多三轮。','The reviewer routes the next step. The author chooses public columns from the authorized source and proposes full text and criteria. Retries receive only the new public packet. Each review is fresh. Three rounds at most.')],
  [L('如何查看','Explore the evidence'),L('点击节点或进度条查看细节。左右方向键逐步移动，空格播放或暂停。「前后对照」查看具体改动，「原始记录」核对实际输入输出。回放时间已压缩，背景服务可用时可以单独发起复核。','Click a node or a segment. Use left and right arrows to step, space to play or pause. Changes shows the revisions. Record shows original inputs and outputs. Playback is time-compressed. Local verification is available with the project server.')],
  [L('证据边界','Scope'),L('三个受控案例，不能证明这套方法普遍可靠，也没有比较直接审题。最终留出未重新评分，待专家复核不表示专家已批准。','Three controlled cases do not establish general reliability or an advantage over direct review. No new holdout scoring. A recommendation is not expert approval.')]
 ];
 dialog(L('实验设计与边界','Protocol and limits'),`<div class="lp-modal">${list.map(([t,p])=>`<h3>${t}</h3><p>${p}</p>`).join('')}
 <div class="lp-statline">001 · ${esc(sum.model)} · ${sum.calls} ${L('次会话','sessions')} · ${sum.usage.seconds} s</div>
 ${lpBlock(L('事先锁定的实验设计','Committed study plan'),D.loop.plan)}
 </div>`,'lp-dialog','info')
}
