// The two drawings share one set of buttons. Coordinates use the same units
// as the corresponding SVG, so resizing or switching language needs no reflow JS.
const circuitNodes = {
 source:     ['telescope',[15,124,170,134],[96,8,208,58]],
 task:       ['pencil',   [260,24,200,134],[34,104,166,61]],
 reference:  ['rubric',   [260,224,200,134],[220,104,166,61]],
 solver:     ['wave',     [540,24,200,134],[34,198,166,61]],
 evaluation: ['inspect',  [540,224,200,134],[96,296,208,59]],
 expert:     ['expert',   [815,124,170,134],[96,376,208,57]]
};
const circuitRoutes = [
 // key, colour, wide path, compact path
 ['feed','slate','M185 191H225','M200 66V86'],
 ['task','blue','M225 191V103Q225 91 237 91H256','M200 86H126Q117 86 117 95V101'],
 ['reference','ochre','M225 191V279Q225 291 237 291H256','M200 86H294Q303 86 303 95V101'],
 ['solve','blue','M460 91H536','M117 165V195'],
 ['answer','blue','M640 158V220','M117 259V267Q117 277 127 277H146Q156 277 156 287V293'],
 ['grade','ochre','M460 291H536','M303 165V267Q303 277 293 277H254Q244 277 244 287V293'],
 ['escalate','slate','M740 291H765Q778 291 778 278V204Q778 191 791 191H811','M200 355V373'],
 ['return','red','M640 358V396Q640 410 626 410H218Q204 410 204 396V196','M96 326H25Q13 326 13 314V86Q13 75 24 75H196'],
 ['resubmit','red','M640 224V162','M96 311H77Q68 311 68 302V262']
];
function circuitCopy(pending){
 return {
  source:[L('研究材料','Source study'),L('论文与观测数据','Paper and data')],
  task:[L('公开题目','Public task'),L('给出问题与约束','Question and limits')],
  reference:[L('私有参考','Private rubric'),L('复算并制定判据','Set scoring rules')],
  solver:[L('独立试做','Blind solver'),L('仅凭公开题作答','Use public inputs')],
  evaluation:[L('审核归因','Evaluation'),L('区分题目与解答错误','Task or solver error?')],
  expert:[L('专家复核','Expert review'),pending?L('等待专家审核','Pending review'):L('核查科学有效性','Check validity')]
 };
}
function circuitCaptions(){
 return {
  title:L('任务生成与审核流程','Task generation and review'),
  privacy:L('解题者不可见','Hidden from solver'),
  revise:L('题目或判据有误时，修订后重试','Revise and retry if the task or rubric is flawed'),
  compact:L('改题重试','Revise'),
  resubmit:L('只重交解答','Resubmit')
 };
}
function circuitWires(compact){
 const prefix=compact?'ct-n':'ct-w';
 const arrows=['idle','blue','ochre','slate','red','faint'].map(colour=>
  `<marker id="${prefix}-${colour}" markerUnits="userSpaceOnUse" markerWidth="11" markerHeight="10" refX="10" refY="5" orient="auto"><path d="M0 .5 10 5 0 9.5Z" fill="var(--ct-${colour})"/></marker>`).join('');
 const paths=circuitRoutes.map(([key,colour,wide,narrow])=>{
  const d=compact?narrow:wide, dashed=colour==='red';
  return `<g data-route="${key}" class="ct-wire${dashed?' ct-feedback':''}" style="--ct-wire:var(--ct-${colour})${key==='feed'?'':`;--ct-end:url(#${prefix}-${colour});--ct-rest:url(#${prefix}-${dashed?'faint':'idle'})`}">
   <path class="ct-line" d="${d}"/>${dashed?'':`<path class="ct-pulse" d="${d}" pathLength="100"/>`}</g>`;
 }).join('');
 return `<svg class="ct-drawing ${compact?'ct-narrow':'ct-wide'}" viewBox="0 0 ${compact?400:1000} 440" preserveAspectRatio="none" fill="none" aria-hidden="true"><defs>${arrows}</defs>${paths}<circle class="ct-joint" cx="${compact?200:225}" cy="${compact?86:191}" r="3.6"/></svg>`;
}
function circuitHTML(){
 const copy=circuitCopy(false), captions=circuitCaptions();
 const box=([x,y,w,h],width,prefix)=>`--${prefix}x:${100*x/width}%;--${prefix}y:${100*y/440}%;--${prefix}w:${100*w/width}%;--${prefix}h:${100*h/440}%`;
 const expertIcon='<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2 8 10-5 10 5-10 5L2 8Zm4 2v6c3 3 9 3 12 0v-6m4-2v7m0 0-1 3h2l-1-3Z"/></svg>';
 const buttons=Object.entries(circuitNodes).map(([key,[icon,wide,narrow]])=>
  `<button type="button" class="ct-node" data-place="${key}" data-act="circuit:${key}" style="${box(wide,1000,'w')};${box(narrow,400,'n')}">
    <span class="ct-icon">${key==='expert'?expertIcon:I(icon,24)}</span>
    <strong>${esc(copy[key][0])}</strong><span class="ct-desc">${esc(copy[key][1])}</span>
    <span class="ct-state" aria-hidden="true">${I('ok',15,'ct-tick')}${I('clock',15,'ct-clock')}</span>
   </button>`).join('');
 return `<div id="circuit" role="group" aria-label="${captions.title}">
  <div class="ct-stage">
   ${circuitWires(false)}${circuitWires(true)}
   ${buttons}
   <span class="ct-private">${I('lock',14)}<span>${captions.privacy}</span></span>
   <span class="ct-revise"><span class="ct-wide">${captions.revise}</span><span class="ct-narrow">${captions.compact}</span></span>
   <span class="ct-resubmit" hidden>${captions.resubmit}</span>
  </div>
 </div>`;
}
function paintCircuit({node,edge=null,visited=[],round=1,pending=false,playing=false}={}){
 const el=document.getElementById('circuit');
 if(!el)return;
 const key=[L('zh','en'),node,edge,visited.join(','),round,pending,playing].join('|');
 if(el.dataset.ctKey===key)return;
 el.dataset.ctKey=key;
 el.dataset.edge=edge||'';
 el.classList.toggle('ct-playing',!!playing);
 const captions=circuitCaptions();
 if(el.getAttribute('aria-label')!==captions.title){
  el.setAttribute('aria-label',captions.title);
  el.querySelector('.ct-private span').textContent=captions.privacy;
  el.querySelector('.ct-revise .ct-wide').textContent=captions.revise;
  el.querySelector('.ct-revise .ct-narrow').textContent=captions.compact;
  el.querySelector('.ct-resubmit').textContent=captions.resubmit;
 }
 const seen=new Set(visited), copy=circuitCopy(pending);
 for(const btn of el.querySelectorAll('.ct-node')){
  const id=btn.dataset.place, current=id===node, wait=id==='expert'&&pending;
  const [name,desc]=copy[id], done=id!=='expert'&&seen.has(id);
  btn.querySelector('strong').textContent=name;
  btn.querySelector('.ct-desc').textContent=desc;
  btn.classList.toggle('ct-done',done&&!current);
  btn.classList.toggle('ct-wait',wait);
  if(current)btn.setAttribute('aria-current','step');
  else btn.removeAttribute('aria-current');
  const state=current?L(`当前步骤，第 ${round} 轮`,`Current step, round ${round}`):done?L('已走过','Visited'):'';
  btn.setAttribute('aria-label',[name,desc,state].filter(Boolean).join(L('，',', ')));
 }
 const active={
  fork:['feed','task','reference'], solve:['solve'], merge:['answer','grade'],
  return:['return'], retry:['task','solve'], resubmit:['resubmit'], escalate:['escalate']
 }[edge]||[];
 const covered={
  feed:seen.has('task')||seen.has('reference'), task:seen.has('task'), reference:seen.has('reference'),
  solve:seen.has('solver'), answer:seen.has('evaluation'), grade:seen.has('evaluation'), escalate:pending
 };
 for(const path of el.querySelectorAll('.ct-wire')){
  const id=path.dataset.route;
  path.classList.toggle('ct-past',!!covered[id]);
  path.classList.toggle('ct-live',active.includes(id));
 }
 el.querySelector('.ct-resubmit').hidden=edge!=='resubmit';
}
