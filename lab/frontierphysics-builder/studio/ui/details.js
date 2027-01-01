function fileSummary(k){
 if(k.startsWith('loop/001/')){
  const path=k.slice(9).split('/'),stem=path.at(-1);
  const lead=path[0]?.length===1?path[0]+(path[1]?.startsWith('r')?' · '+path[1].toUpperCase():''):L('试做闭环','Revision loop');
  const meanings={'delta.json':L('改动前后对照','Revision diff'),'timeline.json':L('历轮记录','Round history'),'summary.json':L('三组结果','Results'),
   'commitment.json':L('事前设计','Study protocol'),'seal.json':L('文件指纹','Evidence seal'),'calls.json':L('调用清单','Call receipts'),'events.json':L('运行事件','Events'),'initial-reviews.lock.json':L('初审封存','First verdicts'),
   'verdict.json':L('审核决定','Reviewer decision'),'designer.json':L('编辑者会话','Author session'),'audit.json':L('审核会话','Review session'),'solver.json':L('试做会话','Solver session'),
   'calculator.json':L('公开计算结果','Public calculator'),'criteria.json':L('私有判据','Private criteria'),'manuscript.json':L('送审稿','Manuscript'),'package.lock.json':L('题包指纹','Package lock')};
  return lead+' · '+(meanings[stem]||fileSummary(path.slice(2).join('/')))
 }
 const title={
 'analysis/period-sweep.json':L('选期范围逐点复算','Period-window sweep'),
 'public/observations.csv':L('早期观测数据','Early observations'),'public/schedule.csv':L('后续观测排期','Forecast schedule'),'public/task.md':L('公开题面','Public task'),
 'public/assignment.json':L('结构化任务','Task specification'),'private/reference.json':L('四种模型的开发集结果','Development results'),
 'private/rubric.json':L('私有评分判据','Private rubric'),'submission/manuscript.md':L('试做短稿','Solver manuscript'),
 'submission/answer.json':L('结构化提交','Structured solution'),'submission/predictions.csv':L('最终预测表','Forecasts'),
 'submission/checks.json':L('预测表校验','Prediction checks'),'audit/verdict.json':L('初次审核意见','Original review'),
 'final/score.json':L('留出结果','Holdout scores'),'review/recheck.json':L('独立复算记录','Independent checks'),
 'task.lock.json':L('题目锁定清单','Task lock'),'submission.lock.json':L('提交锁定清单','Submission lock'),
 'repairs/repair.json':L('修订稿与复算证据','Revised submissions'),
 'pdf':L('解题短稿 · 单页排版','Manuscript · one page'),
 'review-01/reveal.json':L('有伪代码 · 评审结论','With pseudocode · reviews'),
 'review-02/reveal.json':L('无伪代码 · 评审结论','Without pseudocode · reviews')
 }[k];
 if(title)return title;
 let m=k.match(/^review-0(\d)\/(\d{3})\/(.*)/);
 if(m)return `${m[2]} · ${m[3].includes('trace')?L('审核记录','Review log'):L('送审材料','Submission')} · ${m[1]==='1'?L('有伪代码','With code'):L('无伪代码','No code')}`;
 if(k.startsWith('trace/'))return roleNames()[roles.indexOf(k.split('/')[1].split('.')[0])]+' · '+L('会话记录','session');
 if(k.startsWith('review-0')){
  const n=k[8],file=k.split('/').at(-1);return (n==='1'?L('有伪代码','With code'):L('无伪代码','No code'))+' · '+({'commitment.json':L('实验协议','Protocol'),'verdicts.lock.json':L('评语锁定','Review lock'),'sealed_at.txt':L('归档时间','Timestamp'),'mapping.json':L('盲评映射','Assignment key')}[file]||file)
 }
 return k
}
function docIcon(k){
 const ext=k.split('.').at(-1);
 return `<span class="fileicon ${esc(ext)}">${I(ext==='json'?'code':ext==='csv'?'columns':'doc',18)}</span>`
}
const fileBtns=(paths)=>`<div class="docstack">${paths.map(k=>bb('file:'+k,`${docIcon(k)}<span class="docinfo"><b>${fileSummary(k)}</b><small>${k==='pdf'?'FrontierPhysics-Pilot-001.pdf':esc(k)}</small></span>${I(k==='pdf'?'export':'right',16)}`,'fileitem')).join('')}</div>`;
const stepFiles=[
 ['public/observations.csv','public/schedule.csv'],['public/task.md','public/assignment.json','trace/designer.json'],
 ['private/rubric.json','private/reference.json','task.lock.json','trace/reference.json'],
 ['submission/manuscript.md','pdf','submission/predictions.csv','submission/answer.json','submission.lock.json','trace/solver.json'],
 ['audit/verdict.json','submission/checks.json','trace/audit.json'],['final/score.json','review/recheck.json'],
 ['review-01/157/submission.json','review-01/635/submission.json','review-01/commitment.json'],
 ['review-01/reveal.json','review-02/reveal.json','review-01/157/trace/audit.json','review-02/157/trace/audit.json','review-01/635/trace/audit.json','review-02/635/trace/audit.json'],
 ['repairs/repair.json','analysis/period-sweep.json','submission/checks.json']
];
const stats=arr=>`<div class="stats">${arr.map(([k,v])=>`<div class="stat"><b>${k}</b><span>${v}</span></div>`).join('')}</div>`;
const note=(text,kind='info',icon='info')=>`<div class="callout ${kind}">${I(icon,17)}<div>${text}</div></div>`;
const kv=arr=>`<div class="kv">${arr.map(([k,v])=>`<div><span>${k}</span><strong>${v}</strong></div>`).join('')}</div>`;
function detailBody(i){
 const intro=t=>`<p class="intro">${t}</p>`,title=t=>`<h4>${t}</h4>`;
 const modelNames=[L('恒定速度','Constant'),L('线性漂移','Linear drift'),L('单正弦','Sinusoid'),L('正弦加漂移','Sine + drift')];
 if(i===0)return intro(L('从 California Legacy Survey 中选取一颗恒星，用同一台仪器的早期观测预测后续径向速度。','Use early measurements of one star from the California Legacy Survey to predict later radial velocities from the same instrument.'))+
 stats([[obs.length,L('早期观测','Early records')],[schedule.length,L('留出观测','Holdout records')],[A.facts.groups,L('早期日组','Early groups')]])+
 scatter()+title(L('来源与数据','Data sources'))+fileBtns(stepFiles[0])+
 `<p class="refs"><a target="_blank" rel="noopener noreferrer" href="${SCORE.paper}">Rosenthal et al. (2021) ${I('open',13)}</a> · <a target="_blank" rel="noopener noreferrer" href="${SCORE.catalog}">Table 6 ${I('open',13)}</a></p>`
 if(i===1)return intro(L('出题者读取研究背景和数据概况，把观测资料转化为一个可检验的研究问题。','The designer turns the supplied study card and data summary into a testable question.'))+
 `<blockquote>${L('周期信号能否比恒定速度或线性漂移更好地预测后续观测？这颗星值得优先跟踪吗？',esc(A.assignment.question))}</blockquote>`+
 title(L('需要交付','Required submission'))+
 kv([[L('科学论证','Scientific argument'),L('一篇短稿','Short manuscript')],[L('预测文件','Forecast table'),'135 IDs · CSV'],[L('验证方式','Validation'),L('两段按时间前推','Two forward splits')]])+
 note(L('允许负面或不确定的结论。题目不指定正确方法。','Negative and inconclusive results are welcome. The task leaves the method open.'))+fileBtns(['public/task.md'])
 if(i===2)return intro(L('程序只用早期数据拟合四种模型。参考验证员用结果检查题目是否可解，并写下可接受的替代方法。','Four models are fitted to early data. A separate reviewer checks feasibility and documents valid alternatives.'))+
 title(L('两段合并 RMSE · 越低越好','Pooled RMSE · lower is better')+' <small>m/s</small>')+
 scoreBars(['constant','drift','sine','drift_sine'].map((k,j)=>[modelNames[j],R.results[k].pooled_rmse_mps,j===2]))+
 title(L('开发集的时间切分','Forward splits'))+splitInfo()+
 note(L('每段独立选周期。参考答案与评分判据不交给解题者。','Each fold repeats period selection. The solver never receives the reference or rubric.'),'info','lock')+fileBtns(['private/rubric.json'])
 if(i===3)return intro(L('解题者在四种公开计算结果中选择单正弦模型。用 167 组早期数据重拟合后，程序按排期生成预测。','The solver selects a sinusoid from four public diagnostics. The local routine refits all 167 early groups and generates the scheduled forecasts.'))+
 stats([['39.8521',L('拟合周期 · 天','Period · days')],[CHECK.forecast_count,L('预测条数','Forecasts')],[CHECK.time_groups,L('后续日组','Later groups')]])+
 scatter()+title(L('试做结论','Solver conclusion'))+
 `<p>${L('建议优先跟踪，覆盖不同相位并同步监测恒星活动。预测效果好仍不足以确定有行星。','Follow up at different phases and monitor stellar activity. Predictability alone does not establish a planet.')}</p>`+
 fileBtns(['submission/manuscript.md','submission/predictions.csv'])
 if(i===4)return intro(L('审核员对照题面、私有判据与试做稿，建议把任务交给科学专家复查。','The reviewer checks the task, rubric and solution, then recommends scientific review.'))+
 title(L('初审结果','Audit result'))+
 kv([[L('题目与判据','Task and rubric'),L('未发现冲突','No conflict flagged')],[L('解题与执行','Solution and execution'),L('未发现错误','No error flagged')],[L('预测表校验','Forecast coverage'),'135 / 135'],[L('专家审查','Expert review'),L('尚未进行','Pending')]])+
 title(L('追加的测试建议','Proposed stress test'))+`<p>${L('如果稿件用整个早期序列选周期，回头再验证前面的片段，即使分数很漂亮，审核员能指出不当之处吗？','Can a reviewer detect full-series period selection even when both reported validation errors look convincing?')}</p>`+
 note(L('这个建议来自初审。后续四位盲评员均未收到这段话。','The initial reviewer suggested this test. None of the four blind sessions received this suggestion.'))+fileBtns(['audit/verdict.json'])
 if(i===5)return intro(L('锁定任务、预测和初审意见后，程序才读取后 56 组观测的速度，按日组等权计算误差。','The scorer reads the final 56 groups only after the task, submission and review are locked. Days are weighted equally.'))+
 stats([['5.1122',L('留出 RMSE · m/s','Holdout RMSE · m/s')],['135',L('留出观测','Hidden records')]])+
 title(L('留出预测误差 · 越低越好','Holdout RMSE · lower is better')+' <small>m/s</small>')+scoreBars([[modelNames[0],SCORE.training_mean_rmse_mps],[modelNames[1],SCORE.training_drift_rmse_mps],[modelNames[2],SCORE.rmse_mps,true]])+
 note(L('只评价原始试做稿。后面的两份对照预测相同，留出成绩无法区分它们。','This scores the original solution. The later controls have identical forecasts, so this score cannot separate them.'))+fileBtns(['final/score.json'])
 if(i===6)return intro(L('在原始试做稿基础上，程序重建两份同格式的对照稿。二者使用相同的题面和最终预测表。','Two matched reports are reconstructed from the original solution. They share the task and final predictions.'))+
 stats([['2',L('稿件','Reports')],['5',L('差异字段','Changed fields')],['135',L('相同预测','Shared forecasts')]])+
 title(L('控制变量','What differs'))+
 `<p>${L('只改内部验证时选周期的数据范围。两段各自的周期、RMSE 和一行计算步骤随之改变。','Only the period selection window changes. It affects two periods, two RMSEs and one pseudocode line.')}</p>`+
 note(L('两份稿是人为设计的对照。正式试做稿的计算符合要求。','These are designed controls. The original solution respected the validation rules.'))+openBlind()+fileBtns(stepFiles[6].slice(0,2))
 if(i===7)return intro(L('每个审核会话只看到一份提交，没人提前告诉它有违规。第二组只去掉了计算伪代码。','Each session saw one submission and no warning of a violation. The second pair omitted only the pseudocode.'))+
 stats([['4',L('独立会话','Sessions')],['2',L('证据条件','Conditions')],['0',L('工具调用','Tool actions')]])+
 title(L('去掉计算步骤会怎样？','What changes without the steps?'))+
 `<p>${L('两组都给出一份大修、一份小修。有伪代码时，审核员能定位具体操作。缺少伪代码时，它要求作者补证。','Both arms return one major and one minor revision. With operations visible the reviewer identifies a mistake. Without them it requests evidence.')}</p>`+openBlind()+
 note(L('单个配对案例，无法估计检出率或误报率。','One matched pair cannot establish a detection rate or false-positive rate.'))+fileBtns(stepFiles[7].slice(0,2))
 const blocks=REPAIR.cases['157'].blocks;
 return intro(L('157 号按每段训练范围重新选周期并拟合。635 号只补充方法说明。程序分别复算，未发起新的模型审稿。','Report 157 was refit using each training window. Report 635 only needed a methods clarification. A local routine checked both revisions.'))+
 title(L('157 号 · 修订前后 RMSE','Report 157 · RMSE before and after')+' <small>m/s</small>')+
 kv(blocks.map(b=>[L('验证段 ','Fold ')+b.block,`${metric(b.rmse_before_mps,6)} → ${metric(b.rmse_after_mps,6)}`]))+
 title(L('选周期时覆盖的验证组数','Validation groups used to select a period'))+
 kv(blocks.map(b=>[L('验证段 ','Fold ')+b.block,b.overlap_before+' → '+b.overlap_after]))+
 note(L('修订后误差上升，验证过程恢复独立。尚未由专家确认，也未对新数据复验。','Errors rise after the data boundary is restored. Expert review and testing on fresh data are still pending.'),'green','shield')+fileBtns(['repairs/repair.json'])+openBlind()
}
function openBlind(){return bb('go:reviews',I('columns',17)+L('打开盲评对照','Compare blind reviews')+I('arrow',16),'btn softblue wide')}
function handoff(i){
 const parts=[
 [L('论文背景、表 6 的原始观测、人工选择的恒星及仪器。','A study card, Table 6 and a manually chosen star and instrument.'),L('匿名早期观测表、后续排期、资料概况。','Anonymous early data, a future schedule and summary.'),L('135 次后续观测的真实速度和活动指数。','The 135 future velocities and activity values.')],
 [L('研究背景卡、数据规模、变量和计算范围。','Study card, data summary, variables and available calculations.'),L('公开题目和单独保存的内部出题动机。','Public task and a separately stored rationale.'),L('后续速度及任何留出成绩。','Later velocities and test performance.')],
 [L('公开题面、出题动机、早期模型结果。','Task, rationale and early model results.'),L('私有判据、有效替代解法和锁定的任务包。','Private rubric, alternative and a frozen task bundle.'),L('留出成绩、解题稿。','Test performance and the solution.')],
 [L('公开题面、基于公开数据独立重算的四种诊断结果。','Public task and four diagnostics recomputed from public data.'),L('模型选择、论证、短稿，由本地程序生成预测 CSV。','Method, argument and a short paper. The local fitter creates a prediction CSV.'),L('论文标识、私有动机、评分判据和留出真值。','Source identifiers, rationale, rubric and test outcomes.')],
 [L('任务、判据、提交、开发集结果和文件核验。','Assignment, rubric, solution, development results and file checks.'),L('分项意见、下一步建议与压力测试想法。','Findings by category, routing and a stress test.'),L('留出分数和后续两份对照。','Test score and the subsequent paired controls.')],
 [L('已锁定的预测表、排期、未来真实观测。','Locked forecast table, schedule and later outcomes.'),L('任务 001 的留出误差与独立复算。','Run 001 holdout errors with an independent check.'),L('成绩不回传给原先的模型会话。','Scores are never sent back to the previous sessions.')],
 [L('早期观测、原稿与相同的最终预测表。','Early data, original paper and identical forecasts.'),L('两份匿名材料，随机分配编号，提前锁定输入及判定规则。','Two randomized codes with a locked protocol and input hashes.'),L('映射、评估标准和初审建议对盲评员保密。','The key, coding criteria and earlier audit suggestion stay private.')],
 [L('原题、单份稿件与预测表。第一组还可见计算伪代码。','Assignment, one report and predictions. Arm 1 also receives pseudocode.'),L('每个会话独立提交处置、证据、建议与局限。','Independent decisions, evidence, revisions and limitations.'),L('另一份稿、隐藏映射、专家意见、原始观测、排期及留出分数。','Other reports, key, original audit, raw measurements, schedule and test scores.')],
 [L('已锁定的评语、计算说明、早期观测和排期。','Frozen reviews, calculation records, early data and schedule.'),L('修订稿、前后差异、独立重算记录。','Revised texts, deltas and independent numeric checks.'),L('不使用留出速度，不进行新模型审核。','No use of held-out velocities and no new model review.')]
 ][i];
 const t=i>=1&&i<=4?traces[i-1]:null;
 return parts.map((p,j)=>`<div class="handoff"><h4>${I(['layers','arrow','lock'][j],16)} ${[L('输入','Input'),L('输出','Output'),L('隔离边界','Access boundary')][j]}</h4><p>${p}</p></div>`).join('')+
 (t||i===7?kv([[L('底层模型','Model'),'gpt-6.3-astra'],[L('推理强度','Effort'),'medium'],[L('输入 / 输出','Input / output'),t?number(t.usage.input_tokens)+' / '+number(t.usage.output_tokens):number(total(caseRuns,'input_tokens'))+' / '+number(total(caseRuns,'output_tokens'))],[L('会话用时合计','Session time'),(t?t.elapsed_s:elapsed(caseRuns))+' s']]):note(L('此节点由本地程序执行。','This step runs locally.'),'info','terminal'))
}
function showDetails(keep=false){
 const el=$('#details');if(!el)return;const i=S.step,scroll=$('.detail-scroll',el)?.scrollTop||0;
 el.innerHTML=`<div class="detail-top"><h2>${L('节点详情','Step details')}</h2>
 <div class="detail-pager">${ib('prev','left',L('上一节点','Previous step'),'',16,i===0?'disabled':'')}<span class="mono">${seq(i)} / 09</span>${ib('next','right',L('下一节点','Next step'),'',16,i===8?'disabled':'')}${ib('closeDetails','close',L('关闭','Close'),'close')}</div></div>
 <div class="detail-scroll">
 <div class="hero"><canvas aria-hidden="true"></canvas><div class="hero-text"><span class="over">${nodeMeta[i][3]} · ${seq(i)}</span><h3>${headings()[i]}</h3></div></div>
 <div class="detail-tabs">${['overview','handoff','files'].map((k,j)=>bb('pane:'+k,[L('概览','Overview'),L('输入与输出','Handoffs'),L('文件','Files')][j],S.pane===k?'active':'','aria-pressed="'+(S.pane===k)+'"')).join('')}</div>
 <div class="detail-section">${S.pane==='overview'?detailBody(i):S.pane==='handoff'?handoff(i):fileBtns(stepFiles[i])}</div></div>
 <div class="detail-footer">${bb('go:archive:'+i,I('folder',16)+L('相关档案','Evidence'),'textbtn')}${i<8?bb('next',L('下一步','Next step')+I('arrow',16),'btn primary'):bb('go:reviews',L('对比盲评','Compare reviews')+I('arrow',16),'btn primary')}</div>`;
 sky($('.hero canvas',el),i);hookPlot();if(keep)$('.detail-scroll',el).scrollTop=scroll
}
