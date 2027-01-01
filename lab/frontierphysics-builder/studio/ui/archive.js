const groups=['all','loop','source','work','review','post'];
const groupsNames=()=>[L('全部文件','All files'),L('试做闭环','Revision loop'),L('任务与判据','Task & rubric'),L('试做与评分','Solution & score'),L('盲评记录','Blind reviews'),L('修订与分析','Revisions')];
const bytes=n=>n<1024?n+' B':(n/1024).toFixed(1)+' KB';
function fgroup(path){
 if(path.startsWith('loop/'))return 'loop';
 if(/^(review-0)/.test(path))return 'review';
 if(path.startsWith('analysis/')||path.startsWith('repairs/'))return 'post';
 if(/^(task\.|public\/|private\/|trace\/(designer|reference))/.test(path))return 'source';
 return 'work'
}
const allFiles=[...new Set(['loop/001/summary.json','loop/001/commitment.json','loop/001/B/r1/delta.json','loop/001/B/r1/verdict.json','loop/001/C/r1/verdict.json','public/task.md','private/rubric.json','pdf','submission/manuscript.md','final/score.json','review-01/reveal.json','review-02/reveal.json','repairs/repair.json',...Object.keys(D.files)])];
function archiveMount(){
 const uses=[...traces,...caseRuns,...Object.values(D.loop.traces)];
 $('#main').innerHTML=`<div class="scrollpage"><div class="content archive">
 <div class="page-heading"><div><div class="breadcrumb">FrontierPhysics ${I('right',14)} Run 001</div><h1>${L('实验档案','Experiment evidence')}</h1></div>
 <div class="row wrap">${bb("usage",I('cpu',17)+L('查看用量','Usage'),'btn outline')}${bb('download:all',I('export',17)+L('打包下载','Download ZIP'),'btn primary')}</div></div>
 <section class="archiveintro"><div class="artext"><h3>${L('从题面到修订稿，每一步都可核对。','Trace the task from initial brief to revision.')}</h3><p>${L('包括初始试跑、两组盲评和三组试做闭环。导出不含留出观测真值。','Pilot, blind reviews and three revision trials. Exports exclude withheld observations.')}</p></div>
 ${stats([[allFiles.length,L('份文件','Artifacts')],[uses.length,L('成功会话','Sessions')],[number(total(uses,'input_tokens')+total(uses,'output_tokens')),'tokens']])}</section>
 <div class="archivebar"><div class="filters" id="filters"></div>
 <label class="search">${I('search',17)}<input type="search" aria-label="${L('搜索文件','Search files')}" placeholder="${L('搜索文件或路径','Find a file or path')}" value="${esc(S.search)}" id="search"></label></div>
 <div id="filelist"></div>
 </div></div>`;
 $('#search').oninput=e=>{S.search=e.target.value;fileList()};fileList()
}
function fileList(){
 const menu=groups.map((k,i)=>bb('archive:filter:'+k,groupsNames()[i],S.archive===k?'active':'','aria-pressed="'+(S.archive===k)+'"')).join('');
 const node=S.archive.startsWith('node')?Number(S.archive.slice(4)):null;
 $('#filters').innerHTML=node===null?menu:bb('go:flow:'+node,I('back',15)+headings()[node],'textbtn')+bb('archive:filter:all',L('仅相关文件','Relevant files')+I('close',15),'pill blue');
 const matches=allFiles.filter(k=>{
  const name=k==='pdf'?'FrontierPhysics-Pilot-001.pdf':k;
  return (node!==null?stepFiles[node].includes(k):S.archive==='all'||S.archive===fgroup(k))&&(name+' '+fileSummary(k)).toLowerCase().includes(S.search.toLowerCase().trim())
 });
 $('#filelist').innerHTML=matches.length?`<div class="filetable"><div class="fileh"><span>${L('文件','Files')} · ${matches.length}</span><span>${L('分类','Category')}</span><span>${L('大小','Size')}</span><span>SHA-256</span><span></span></div>
 ${matches.map(k=>{
 const f=D.files[k],title=fileSummary(k),path=k==='pdf'?'FrontierPhysics-Pilot-001.pdf':k;
 return `<div class="frow">${bb('file:'+k,docIcon(k)+`<span class="docinfo"><b>${esc(title)}</b><small>${esc(path)}</small></span>`,'fileOpen')}
 <span class="kind">${groupsNames()[groups.indexOf(fgroup(k))]}</span><span>${k==='pdf'?bytes(atob(D.paper).length):bytes(f.bytes)}</span>
 <code title="${k==='pdf'?D.pdfHash:f.hash}">${(k==='pdf'?D.pdfHash:f.hash).slice(0,10)}</code>
 <span class="factions">${k==='pdf'?'':ib('file:'+k,'review',L('预览','Open')+' '+title,'',17)}${ib('download:'+k,'export',L('下载','Download')+' '+title,'',17)}</span></div>`
 }).join('')}</div>`:`<div class="nohit"><p>${L('没有匹配文件','No matching files')}</p>${bb('archive:clear',L('清空搜索和筛选','Clear filters'),'btn outline')}</div>`
}
function onArchive(k,z){
 if(k==='filter')S.archive=z;
 if(k==='clear'){S.archive='all';S.search='';$('#search').value=''}
 fileList()
}
function showUsage(){
 const sessionNames=Object.keys(D.loop.traces).map(p=>{const [arm,r,,file]=p.split('/');return arm+' · '+r.toUpperCase()+' · '+({solver:L('试做','Solver'),designer:L('修订','Author'),audit:L('审核','Reviewer')})[file.split('.')[0]]});
 const all=[...traces,...caseRuns,...Object.values(D.loop.traces)];
 dialog(L('用量与隔离','Usage and isolation'),`<p>${L('初始试跑 4 次、两组盲评 4 次、闭环试验 10 次。下表仅计有记录的成功调用。','Four pilot calls, four blind reviews and ten revision-loop sessions. Completed, recorded calls only.')}</p>
 <div class="data-table usage"><table><thead><tr><th>${L('环节','Stage')}</th><th>${L('输入','Input')}</th><th>${L('输出','Output')}</th><th>${L('耗时','Time')}</th></tr></thead>
 <tbody>${all.map((a,i)=>`<tr><td>${i<=3?roleNames()[i]:i<8?protocolTitle(i<6?1:2)+' · '+cases[i%2]:sessionNames[i-8]}</td><td>${number(a.usage.input_tokens)}</td><td>${number(a.usage.output_tokens)}</td><td>${a.elapsed_s.toFixed(2)} s</td></tr>`).join('')}
 <tr><td>${L('合计','Total')}</td><td>${number(total(all,'input_tokens'))}</td><td>${number(total(all,'output_tokens'))}</td><td>${elapsed(all)} s</td></tr></tbody></table></div>
 ${note(L('用 ChatGPT 登录，gpt-6.3-astra · medium。每次都使用全新临时会话，禁用记忆与工具。共享底层模型与部分计算工具，可能存在共同偏差。','ChatGPT sign-in, gpt-6.3-astra · medium. Fresh ephemeral contexts, memory and tools disabled. A shared base model and numerical calculator can introduce common biases.'))}
 <p class="small-text">${L('用时按会话相加，含并行调用。早期一次未留存输出的出题尝试和开发对话不计入。token 数无法直接换算成订阅额度比例。','Durations are summed even for parallel calls. One discarded startup attempt and development chats are excluded. Token counts do not correspond to a fixed share of a subscription limit.')}</p>`,'','cpu')
}
function openFile(k){
 if(k==='pdf')return downloadFile('pdf');
 if(!Object.hasOwn(D.files,k))return;
 const f=D.files[k],ext=k.split('.').pop(),text=f.text;
 let view;
 if(ext==='csv'){
  const lines=text.trim().split(/\r?\n/).map(l=>l.split(','));
  view=`<div class="data-table CSV"><table><thead><tr>${lines[0].map(col=>`<th>${esc(col)}</th>`).join('')}</tr></thead><tbody>${lines.slice(1).map(r=>'<tr>'+r.map(col=>`<td>${esc(col)}</td>`).join('')+'</tr>').join('')}</tbody></table></div>`
 }else if(ext==='md'){
  view=`<div class="paper" lang="en">${text.trim().split(/\r?\n\r?\n/).map(t=>t.startsWith('# ')?'<h2>'+esc(t.slice(2))+'</h2>':t.startsWith('## ')?'<h3>'+esc(t.slice(3))+'</h3>':'<p>'+esc(t)+'</p>').join('')}</div>`
 }else if(k.includes('/trace/')||k.startsWith('trace/')){
  const trace=F(k),[prompt,input]=trace.input.prompt.split('\n\nSUPPLIED DATA\n');
  view=`<div class="trace-head">${esc(trace.input.model)}　·　${esc(trace.input.effort)}　·　${trace.elapsed_s} s</div>`+
   [['Instruction',prompt],['Supplied data',input?JSON.stringify(JSON.parse(input),null,2):''],['Model output',JSON.stringify(trace.response,null,2)],['Full trace',text]].map(([key,content],i)=>`<details class="rawdata" ${i%2===0?'open':''}><summary>${key}</summary><pre>${esc(content)}</pre></details>`).join('')
 }else view=`<pre class="raw">${esc(text)}</pre>`;
 dialog(esc(fileSummary(k)),`<div class="file-actions"><span><code>${esc(k)}</code><small>${bytes(f.bytes)} · SHA-256 ${f.hash.slice(0,12)}…</small></span>
 <div class="row">${bb('copy:'+k,I('copy',15)+L('复制','Copy'),'btn outline sm')}${bb('download:'+k,I('export',15)+L('下载','Save'),'btn primary sm')}</div></div>${view}`,'wideDialog viewer','doc')
}
function guide(){
 const entries=[
 [L('读懂工作流','Reading the workflow'),L('按序号播放，或点击任一节点查看输入、输出和文件。连线只表示执行顺序，私有评分判据不会传给解题者。','Play the workflow or select any node for inputs, outputs and files. Arrows indicate order only. The private rubric never goes to the solver.')],
 [L('回放和运行','Playback and execution'),L('36 秒回放采用均匀节奏。运行实验可在本机重新核对原始记录。新试跑会使用 Codex 订阅额度，须另行确认。','The 36-second replay uses uniform timing. Run can verify the saved evidence on this computer. A fresh trial requires explicit confirmation and uses the Codex plan.')],
 [L('盲评对照','Blind review study'),L('两份人造对照稿来自同一份正式试做。切换伪代码可见性，先判断、再揭晓，或拖动选期范围查看变化。','Two controlled variants come from one pilot. Compare the evidence conditions, make your own judgments, then reveal the reviews and change the period search boundary.')],
 [L('研究边界','Scope'),L('本原型由人选星和工具，由模型拟题、写判据、选方法和审稿。研究判断开放，计算菜单固定。示意星图不代表天体身份。尚未经过科学专家核验。','Humans select the star and tools. Models draft a task and rubric, choose a method and review the report. Methods are constrained to a tool menu. Orbital art is illustrative. Expert review is pending.')]];
 dialog('OrbitLab · '+L('使用说明','Guide'),`<div class="guide">${entries.map(([k,v])=>`<h4>${k}</h4><p>${v}</p>`).join('')}
 <hr><p><kbd>←</kbd> <kbd>→</kbd> ${L('切换节点','Previous / next')}　<kbd>Space</kbd> ${L('播放或暂停','Play or pause')}　<kbd>Esc</kbd> ${L('关闭','Close')}</p>
 <div class="row wrap refs"><a href="https://arxiv.org/html/2611.06910v1#S2" target="_blank" rel="noreferrer">FrontierPhysics ↗</a><a href="https://arxiv.org/html/2612.31191v1#S4.SS1" target="_blank" rel="noreferrer">Paper2ALE ↗</a><a href="https://arxiv.org/html/2609.39325v1#S3.SS3" target="_blank" rel="noreferrer">WorkGenesis ↗</a></div></div>`,'','question')
}
