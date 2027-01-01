// No UI action changes the locked model verdicts. Personal decisions last for this page only.
const protocolTitle=n=>n===1?L('有伪代码','With pseudocode'):L('无伪代码','Without pseudocode');
const dispositions=['accept','minor_revision','major_revision','reject','insufficient_evidence'];
function decision(k){return [L('接收','Accept'),L('小修','Minor revision'),L('大修','Major revision'),L('拒绝','Reject'),L('证据不足','Insufficient')][dispositions.indexOf(k)]||esc(k)}
const codeLines=(lines,mark=false,offset=0)=>`<div class="recipe">${lines.map((l,j)=>`<div class="${mark&&j===5?'marked':''}"><span>${j+1+offset}</span><code>${esc(l)}</code></div>`).join('')}</div>`;
const conditionBt=()=>`<div class="seg evidenceToggle">${[1,2].map(i=>bb('review:arm:'+i,I(i===1?'code':'doc',16)+protocolTitle(i),S.condition===i?'active':'','aria-pressed="'+(S.condition===i)+'"')).join('')}</div>`;
function packetCard(code){
 const n=S.condition,packet=evidence(n,code),m=packet.manuscript,codeTag=L('稿件 ','Report ')+code;
 const personal=S.votes[n+code]||'';
 return `<article class="submission">
 <header><div class="row"><span class="stamp">${I('doc',19)}</span><h2>${codeTag}</h2></div>${bb('file:review-0'+n+'/'+code+'/submission.json',L('完整材料','Full packet')+I('open',14),'textbtn')}</header>
 <div class="sheet-intro"><p>${esc(m.abstract)}</p></div>
 <div class="data-table slim"><table><thead><tr><th>${L('验证段','Fold')}</th><th>${L('周期 (天)','Period (d)')}</th><th>RMSE (m/s)</th><th>${L('均值基线','Constant')}</th></tr></thead>
 <tbody>${m.validation.map(r=>`<tr><td>${r.block}</td><td>${metric(r.period_d,6)}</td><td>${metric(r.rmse_mps,6)}</td><td>${metric(r.constant_rmse_mps,4)}</td></tr>`).join('')}</tbody></table></div>
 <p class="tiny-note">${L('最终拟合周期','Final refit period')} <b>39.852098 d</b>　·　135 ${L('条预测','forecasts')}</p>
 ${n===1?`<div class="snippet"><div class="row space"><h4>${L('计算步骤节选','Operations · excerpt')}</h4>${bb('review:packet:'+code,L('查看全文','Read in full')+I('right',14),'textbtn')}</div>${codeLines(packet.analysis_record.lines.slice(0,7))}</div>`:
 `<div class="method"><h4>${L('方法原文','Methods')}</h4><p>${esc(m.method)}</p></div>`}
 <div class="vote"><label for="vote${code}">${L('你的处置','Your decision')} <small>${L('可选','Optional')}</small></label>
 <select id="vote${code}" data-vote="${code}"><option value="">${L('暂不判断','Undecided')}</option>${dispositions.map(d=>`<option value="${d}" ${personal===d?'selected':''}>${decision(d)}</option>`).join('')}</select></div></article>`
}
function verdictText(n,code){
 const v=review(n)[code],tag=v.review.decision==='major_revision'?'warn':'green';
 const full=`<div class="row space wrap"><h3>${L('稿件 ','Report ')+code} · ${protocolTitle(n)}</h3><span class="pill ${tag}">${decision(v.review.decision)}</span></div>
 <div class="review-raw">${['assessment','evidence','revisions','limits'].map((k,i)=>`<h4>${[L('总体判断','Assessment'),L('依据','Evidence'),L('修订要求','Revisions'),L('局限','Limits')][i]}</h4><p lang="en">${esc(v.review[k])}</p>`).join('')}</div>
 <div class="row space wrap"><small>${number(v.usage.input_tokens)} in · ${number(v.usage.output_tokens)} out · ${v.elapsed_s} s</small>
 ${bb('file:review-0'+n+'/'+code+'/trace/audit.json',L('原始会话','View trace')+I('open',14),'textbtn')}</div>`;
 dialog(L('评审原文','Original review'),full,'','review')
}
function verdictCard(code){
 const n=S.condition, v=review(n)[code].review, pos=code==='157',packet=evidence(n,code),personal=S.votes[n+code];
 const kind=pos?(n===1?L('定位到计算步骤','Operation identified'):L('发现疑点，要求补证','Suspicion, evidence requested')):(n===1?L('认可分段选周期','Training windows supported'):L('要求说明分段规则','Boundary clarification requested'));
 const explain=pos?(n===1?
  L('程序用全部 167 组选周期，随后才按训练段估计其他系数。两段内部验证都提前使用了验证数据。','Period selection used all 167 early groups. Fitting coefficients only on the training window did not undo that exposure.'):
  L('两段周期和最终拟合值相同，精确到六位小数。审核员要求作者说明选周期的数据范围，明确保留了不确定性。','The two validation periods match the final refit to six decimals. The reviewer requests training bounds and explicitly withholds a definitive diagnosis.')):
  (n===1?L('两次搜索都只看当段的训练数据。审核员要求补充频率网格、精修方式、误差公式和报告精度。','Both period searches use only the training set. The reviewer asks for grid, refinement, scoring and precision details.'):L('两个周期接近但有差异。审核员要求补充训练边界和频率搜索方式，未判定存在违规。','The periods are similar but distinct. The reviewer requests the exact windows and search method without asserting a violation.'));
 const excerpt=pos?(n===1?v.evidence.split(' Consequently')[0]:v.evidence.split(' Both blocks')[1].split(' The reported activity')[0]):(n===1?v.evidence.split(' Reported')[0]:v.revisions.split(' State the group')[0]);
 return `<article class="submission verdictCard ${pos?'major':'minor'}">
 <header><div class="row wrap"><h2>${L('稿件 ','Report ')+code}</h2><span class="pill ${pos?'warn':'green'}">${decision(v.decision)}</span></div>${bb('review:verdict:'+code,L('评审原文','Full review')+I('open',15),'textbtn')}</header>
 <div class="verdictmain"><h3>${kind}</h3><p>${explain}</p>
 <blockquote lang="en">“${esc(pos&&n===2?'Both blocks'+excerpt:excerpt)}”</blockquote>
 ${n===1?codeLines([packet.analysis_record.lines[5].trim()],false,5):kv([[L('验证 A 周期','Period A'),metric(packet.manuscript.validation[0].period_d,6)+' d'],[L('验证 B 周期','Period B'),metric(packet.manuscript.validation[1].period_d,6)+' d'],[L('最终周期','Final refit'),'39.852098 d']])}
 <div class="truth"><span>${L('揭盲记录','Revealed condition')}</span><b>${pos?L('全 167 组选周期','All 167 groups'):L('仅当段训练组','Training groups only')}</b></div>
 ${personal?`<div class="truth"><span>${L('你的处置','Your decision')}</span><b>${decision(personal)}</b></div>`:''}</div>
 </article>`
}
function comparison(){
 return `<div class="comparison">
 <div class="row space wrap"><h3>${L('四次审核一览','All four judgments')}</h3><span class="muted">${L('同一模型 · 独立会话','Same model · separate sessions')}</span></div>
 <div class="matrix">${[1,2].map(n=>`<div class="matrix-row"><strong>${protocolTitle(n)}</strong>${cases.map(code=>bb('review:raw:'+n+code,`<span>#${code}</span><b>${decision(review(n)[code].review.decision)}</b><em>${code==='157'?(n===1?L('定位错误','Identified error'):L('提出疑点','Flagged concern')):(n===1?L('确认步骤','Method supported'):L('要求说明','Asked to clarify'))}</em>${I('open',14)}`,'matrix-item')).join('')}</div>`).join('')}</div></div>`
}
function showReviews(keep=false){
 const y=keep?$('.scrollpage')?.scrollTop:0;
 $('#main').innerHTML=`<div class="scrollpage"><div class="content reviews">
  <div class="page-heading"><div><div class="breadcrumb">FrontierPhysics ${I('right',14)} Run 001 ${I('right',14)} ${L('追加实验','Follow-up')}</div>
   <h1>${L('盲评对照','Blind review study')}</h1></div>
   <div class="row wrap">${bb('review:protocol',I('list',17)+L('实验协议','Protocol'),'btn outline')}
   ${bb('review:reveal',I(S.reveal?'reset':'review',17)+(S.reveal?L('重新盲读','Read blind again'):L('揭晓评审','Reveal reviews')),'btn primary')}</div></div>
  <div class="review-purpose"><h2>${S.reveal?L('处置相同，判断的依据变了。','Same verdicts, different evidence.'):L('看不到计算步骤，判断会变吗？','Would you decide differently without the calculation steps?')}</h2>
   <p>${S.reveal?L('两组都给 157 号大修、635 号小修。只有提供计算步骤时，审核员才明确指出了越过训练范围的操作。','Both arms gave 157 a major revision and 635 a minor one. Only the reviewer with pseudocode could point to a specific operation.'):L('两份稿来自同一次试做。四个独立会话各看一份稿，第二组只移除伪代码。你可以先判断，再揭晓原始评语。','Two matched reports came from one pilot. Each of four isolated sessions saw a single report. Only the pseudocode was removed in the second pair. Make your own decision first.')}</p></div>
  <div class="comparebar row space wrap">${conditionBt()}
   ${S.reveal?bb('review:sweep',I('wave',17)+L('拖动选期范围','Explore windows')+I('down',15),'textbtn'):bb('file:public/task.md',I('doc',17)+L('阅读公开题面','Read assignment')+I('open',14),'textbtn')}</div>
  <div class="pair">${cases.map(S.reveal?verdictCard:packetCard).join('')}</div>
  ${S.reveal?comparison()+sweepSection()+note(L('这是一次配对案例。两份稿由程序按同一模板重建，伪代码来自实际计算步骤的整理，独立会话使用同一底层模型。单次对比不能估算检出率，也无法排除抽样波动。','A single matched case. Reports were reconstructed from one template and the pseudocode describes the calculations. Contexts used one base model. This cannot establish a detection rate or rule out sampling variation.')):`<div class="row space wrap blindend"><p>${L('你的选择只保留在本页，不会发送给模型。','Your choices stay in this page and are never sent to the reviewers.')}</p>${bb('review:reveal',I('review',17)+L('揭晓评审','Reveal reviews'),'btn primary')}</div>`}
 </div></div>`;
 $$('.vote select').forEach(sel=>sel.onchange=()=>S.votes[S.condition+sel.dataset.vote]=sel.value);
 if(S.reveal)hookSweep();
 $('.scrollpage').scrollTop=y||0
}
const SWEEP=F("analysis/period-sweep.json").series;
let fold='B',cutoff={A:167,B:167};
function sweepSection(){
 const values=SWEEP[fold],start=values[0].end;
 return `<section id="sweep">
 <div class="row space wrap"><h2>${L('调整选周期的数据范围','Move the selection cutoff')}</h2><div class="seg">${['A','B'].map(k=>bb('review:fold:'+k,L('验证段 ','Fold ')+k,fold===k?'active':'')).join('')}</div></div>
 <p>${L('拖动滑块，改变选周期时能看到的最后一个日组。用于拟合系数和验证的范围保持不变。','Keep coefficient fitting and validation fixed. Drag the cursor to change only the data visible to the period search.')}</p>
 <div class="sweepwrap">
 <div><div class="row space"><h4>${L('验证误差','Validation error')} <small>RMSE · m/s</small></h4><span id="sweepTag"></span></div>
 <div class="sweepPlot"><div id="sweepSvg"></div><div id="sweepLabels" aria-hidden="true"></div><input type="range" min="${start}" max="167" step="1" value="${cutoff[fold]}" id="sweepRange" aria-label="${L('选周期用到的最后一个日组','Last day group used for period selection')}"></div>
 <div class="row space boundLabels">${bb('review:start',L('训练截止 · ','Train end · ')+start,'textbtn')}${bb('review:end',L('全部早期 · 167','All early · 167'),'textbtn')}</div></div>
 <div id="sweepOut" aria-live="polite"></div>
 </div>
 <p class="small-text">${L('只有最左端遵守训练边界。中间各点由程序在盲评后复算。周期先取到六位小数，所以与原稿末位略有差异。','Post-review visualization. Only the left endpoint respects the training boundary. Intermediate results were never sent to reviewers. Periods are rounded to six decimals before fitting, so the last digits differ from the original pilot.')}</p>
 </section>`
}
function hookSweep(){
 const input=$('#sweepRange');if(!input)return;
 const series=SWEEP[fold],first=series[0],p=series.map(v=>v.rmse);
 const lo=Math.min(...p),hi=Math.max(...p),range=hi-lo;
 const min=lo-.12*range,max=hi+.12*range;
 const xx=i=>15+(i/(series.length-1))*570,yy=y=>147-(y-min)/(max-min)*130;
 $('#sweepLabels').innerHTML=[0,.5,1].map(f=>`<span style="top:${(17+130*f)/156*100}%">${metric(max-f*(max-min),3)}</span>`).join('');
 const path=p.map((v,i)=>(i?'L':'M')+xx(i).toFixed(2)+' '+yy(v).toFixed(2)).join('');
 $('#sweepSvg').innerHTML=`<svg viewBox="0 0 600 156" aria-hidden="true"><defs><linearGradient id="swgrad" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#456ef6" stop-opacity=".18"/><stop offset="1" stop-color="#456ef6" stop-opacity=".01"/></linearGradient></defs>
 ${[0,.25,.5,.75,1].map(m=>`<path d="M15 ${17+130*m}H585" stroke="#dee5f0" stroke-dasharray="4 4"/>`).join('')}
 <path d="${path}L585 147H15Z" fill="url(#swgrad)"/><path d="${path}" fill="none" stroke="#375fed" stroke-width="2.6" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><path id="crosshair" stroke="#264add" stroke-width="1.6" stroke-dasharray="5 5"/><circle r="7.5" fill="#315ef2" stroke="white" stroke-width="3" id="selectedDot"/></svg>`;
 function update(){
  cutoff[fold]=+input.value;
  const idx=cutoff[fold]-first.end,v=series[idx],x=xx(idx),y=yy(v.rmse);
  $('#crosshair').setAttribute('d','M'+x+' 6V152');
  $('#selectedDot').setAttribute('cx',x);$('#selectedDot').setAttribute('cy',y);
  $('#sweepTag').innerHTML=idx===0?status(L('仅训练段','Training only')):status(L('超出训练范围','Out of bounds'),'warn');
  $('#sweepOut').innerHTML=`<h4>${L('选周期看到第 ','Selected through group ')}<strong>${v.end}</strong>${L(' 组','')}</h4>${kv([[L('选出周期','Period'),metric(v.period,6)+' d'],['RMSE',metric(v.rmse,6)+' m/s'],[L('相对合规值','Change vs. valid fit'),(v.rmse>first.rmse?'+':'')+metric(v.rmse-first.rmse,6)+' m/s'],[L('与验证集重叠','Validation overlap'),v.overlap+' / '+(series.at(-1).overlap)],[L('晚于验证期','Beyond validation'),v.later+' '+L('组','groups')]])}`;
  input.ariaValueText=v.end+' · '+v.rmse+' m/s'
 }
 input.oninput=update;update()
}
function reviewProtocol(){
 const instructions=F('review-01/commitment.json').instructions;
 dialog(L('盲评协议','Blind protocol'),`<div class="readable">
 <h3>${L('如何分配材料','Materials and assignment')}</h3>
 <p>${L('先用同一模板制作配对提交，随机分配编号。每位审核员只可见一份稿件，编号和配对关系均未进入提示。原题要求仅用当时已发生的观测。','Two submissions share a template and were randomly coded. Each reviewer saw a single report without the code or the pairing. The assignment requires using only observations available at prediction time.')}</p>
 <p>${L('第一组收到原题、稿件、计算伪代码与预测表。第二组只删除伪代码。两组都不提供原始观测、排期、初审意见、私有判据和真实留出成绩。','The first pair received the assignment, manuscript, pseudocode and predictions. Only the pseudocode was removed for the second pair. Neither pair received raw observations, the schedule, original audit, private rubric or holdout scores.')}</p>
 <h4>${L('审核指令原文 · 两组相同','Review instructions · identical in all four sessions')}</h4><blockquote lang="en">${esc(instructions)}</blockquote>
 <p>${L('每份评语独立保存。先锁定每组的两份输出，再把评语与实验条件连接。第二组在第一组揭晓后追加，使用全新会话。','Each response was saved separately. Both judgments in each pair were locked before they were joined with the key. The second pair was added after the first reveal, in fresh contexts.')}</p>
 ${note(L('真实审核使用 gpt-6.3-astra，推理强度 medium。程序记录了四个临时空目录会话，均无外部工具动作。','Each review used gpt-6.3-astra at medium effort, with an empty temporary working directory and no recorded tool actions.'))}</div>`,'','list')
}
function onReview(k,arg){
 switch(k){
  case 'reveal':
   if(S.reveal){S.votes={};S.condition=1}
   S.reveal=!S.reveal;showReviews();return;
  case 'arm': S.condition=Number(arg);showReviews(true);return;
  case 'verdict':verdictText(S.condition,arg);return;
  case 'raw':verdictText(+arg[0],arg.slice(1));return;
  case 'protocol':reviewProtocol();return;
  case 'packet':dialog(L('计算说明','Operation record')+' · '+arg,codeLines(evidence(1,arg).analysis_record.lines)+note(L('这是按真实计算整理的伪代码。审核员没有运行记录以外的代码执行权限。','These operations summarize the real calculation. The reviewer had no execution tools.')),'wideDialog','code');return;
  case 'sweep':$('#sweep').scrollIntoView({behavior:reduce.matches?'instant':'smooth',block:'center'});return;
  case 'fold':fold=arg;$('#sweep').outerHTML=sweepSection();hookSweep();return;
  case 'start':case 'end':$('#sweepRange').value=k==='start'?SWEEP[fold][0].end:167;$('#sweepRange').dispatchEvent(new Event('input'));return;
 }
}
