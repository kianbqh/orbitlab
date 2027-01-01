const $=(q,r=document)=>r.querySelector(q);
const $$=(q,r=document)=>Array.from(r.querySelectorAll(q));
const D=JSON.parse($("#dataset").textContent);
const FILE=k=>D.files[k].text;
const F=k=>JSON.parse(FILE(k));
const R=F('private/reference.json'), SCORE=F("final/score.json"), A=F('public/assignment.json'), CHECK=F('submission/checks.json'), REPAIR=F('repairs/repair.json');
const roles=['designer','reference','solver','audit'];
const cases=['157','635'];
const review=n=>F('review-0'+n+'/reveal.json');
const evidence=(n,code)=>F('review-0'+n+'/'+code+'/submission.json');
const traces=roles.map(r=>F('trace/'+r+'.json'));
const caseRuns=[1,2].flatMap(n=>cases.map(code=>review(n)[code]));
const total=(arr,key)=>arr.reduce((s,item)=>s+item.usage[key],0);
const elapsed=arr=>arr.reduce((n,r)=>n+r.elapsed_s,0).toFixed(2);
const number=n=>n.toLocaleString('en-US');
const metric=(n,d=4)=>Number(n).toFixed(d);
const seq=i=>String(i+1).padStart(2,'0');
const esc=t=>String(t??"").replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mq=matchMedia('(max-width: 1000px)'), reduce=matchMedia('(prefers-reduced-motion: reduce)');
const ROUTES=['loop','flow','reviews','archive'];
const local=['localhost','127.0.0.1'].includes(location.hostname) && location.protocol==='http:';
const query=new URLSearchParams(location.search);
const S={en:query.get('lang')==='en',page:'flow',step:0,pane:'overview',open:false,zoom:1,
 playing:false,progress:0,speed:1,ended:false,dragging:false,showGuide:false,
 reveal:false,condition:1,votes:{},caseView:'compare',selected:'157',
 archive:'all',search:'',connected:false,server:null,chart:'phase',rawOpt:'input',
 dx:0,dy:0,runner:'verify',focus:false,expandedEvidence:false};
const L=(zh,en)=>S.en?en:zh;
const roleNames=()=>[L('出题者','Designer'),L('参考验证员','Reference'),L('解题者','Solver'),L('审核员','Reviewer')];
const glyph={
 flow:'<rect x="3" y="3" width="7" height="6" rx="1.5"/><rect x="14" y="15" width="7" height="6" rx="1.5"/><path d="M6.5 9v6a3 3 0 0 0 3 3H14M14 6h4m-2-2v4"/>',
 review:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3.2"/>',
 columns:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M12 4v16M6.5 9h2M6.5 12h2M15.5 9h2M15.5 12h2"/>',
 folder:'<path d="M3 18V6a2 2 0 0 1 2-2h5l2.2 2.7H19a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 10h18"/>',
 layers:'<path d="m12 3 10 5-10 5L2 8l10-5Zm-9.5 9.5L12 17l9.5-4.5m-19 4L12 21l9.5-4.5"/>',
 down:'<path d="M6 9l6 6 6-6"/>',up:'<path d="M6 15l6-6 6 6"/>',left:'<path d="m15 6-6 6 6 6"/>',right:'<path d="m9 6 6 6-6 6"/>',
 back:'<path d="M20 12H4m7-7-7 7 7 7"/>',arrow:'<path d="M4 12h16m-7-7 7 7-7 7"/>',
 open:'<path d="M6 18 18 6M7 6h11v11"/>',
 close:'<path d="m6 6 12 12m0-12L6 18"/>',plus:'<path d="M5 12h14M12 5v14"/>',minus:'<path d="M5 12h14"/>',
 reset:'<path d="M3 11a9 9 0 1 1 3 7M3 4v7h7"/>',
 screen:'<path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/>',
 expand:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M4 4l5 5m11-5-5 5m-6 6-5 5m11-5 5 5"/>',
 collapse:'<path d="M3 8h5V3m8 0v5h5M3 16h5v5m13-5h-5v5M4 4l4 4m12-4-4 4m-8 8-4 4m12-4 4 4"/>',
 play:'<path fill="currentColor" stroke="none" d="M6.5 4.5c0-1.1 1.2-1.8 2.2-1.2l12 7.5a1.4 1.4 0 0 1 0 2.4l-12 7.5a1.4 1.4 0 0 1-2.2-1.2Z"/>',
 pause:'<g stroke="none" fill="currentColor"><rect x="5.5" y="4" width="4.5" height="16" rx="1.3"/><rect x="14" y="4" width="4.5" height="16" rx="1.3"/></g>',
 prev:'<path d="M5 5v14M18 5 8 12l10 7V5Z" fill="currentColor"/>',
 next:'<path d="M19 5v14M6 5l10 7-10 7V5Z" fill="currentColor"/>',
 tick:'<path d="m5 12 4.5 4.5L19 7" stroke-width="2.6"/>',
 check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 2.7 2.8 5.6-5.6"/>',
 ok:'<circle cx="12" cy="12" r="10" fill="currentColor" stroke="none"/><path d="m7.6 12.2 2.9 2.9 5.9-6.2" stroke="white" stroke-width="2.3"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
 question:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 4 2c-1 .7-1.5.7-1.5 2M12 16.7h.01"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.2"/>',
 data:'<ellipse cx="12" cy="5.5" rx="8.3" ry="3.5"/><path d="M3.7 5.5v13C3.7 20.4 7.4 22 12 22s8.3-1.6 8.3-3.5v-13M3.7 12c0 1.9 3.7 3.5 8.3 3.5s8.3-1.6 8.3-3.5"/>',
 telescope:'<path d="m3 11 11-6 3.5 7-11.7 4.7Zm11-6 3-1.5 3.7 7-3.2 1.5M3 13l-1 .6L3.2 16l1.3-.5M12 15v6m-4 0 4-6 4 6"/>',
 pencil:'<path d="M11 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-6m-7.5.5L8 15l1.4-4.6L17 2.9a2.15 2.15 0 0 1 3.1 3L12.5 13.5Zm3-9.1 3 3"/>',
 rubric:'<rect x="5" y="4" width="14" height="17" rx="2"/><rect x="9" y="2" width="6" height="4" rx="1" fill="var(--iconbase,white)"/><path d="m8 11 1 1 2-2m2 1h3m-8 5 1 1 2-2m2 1h3"/>',
 wave:'<path d="M2 12c5 0 3.5-8.2 7.3-8.2S13 20.2 16.5 20.2 19.5 12 22 12"/><path d="M2 12h2m5 0h.1M14 12h.1M20 12h2"/>',
 calc:'<rect x="4" y="2.5" width="16" height="19" rx="3"/><path d="M8 7h8m-8 5h.1m4 0h.1m4 0h.1m-8 4h.1m4 0h.1m4 0h.1"/>',
 inspect:'<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5M7.5 10.5l2.2 2.2 4.1-4.3"/>',
 bars:'<path d="M3 4v16h18M8 15v-4m5 4V6m5 9V9"/>',
 target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.2"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
 split:'<path d="M3 12h4c5 0 3-7 8-7h6m-3-3 3 3-3 3M7 12c5 0 3 7 8 7h6m-3-3 3 3-3 3"/>',
 shield:'<path d="m12 2 8.5 3.5v6C20.5 17 16 20 12 22 8 20 3.5 17 3.5 11.5v-6ZM8 12l2.6 2.6 5.4-5.4"/>',
 fix:'<path d="M3.4 11A8.6 8.6 0 0 1 18 6l2.5 2.5M21 4v5h-5m4.6 4A8.6 8.6 0 0 1 6 18l-2.5-2.5M3 20v-5h5"/><path d="m9 11.8 2.1 2.1 4-4.1"/>',
 flask:'<path d="M9 3h6m-5 0v6l-6.3 9a2 2 0 0 0 1.6 3h13.4a2 2 0 0 0 1.6-3L14 9V3M7 14h10"/>',
 copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V4a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h1"/>',
 export:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
 doc:'<path d="M6 2h8l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM13 2v6h6M8 12h7m-7 4h5"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2.3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v1.6"/>',
 globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
 code:'<path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16"/>',
 search:'<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
 warn:'<path d="M10.6 4a1.6 1.6 0 0 1 2.8 0L22 18a1.8 1.8 0 0 1-1.6 2.7H3.6A1.8 1.8 0 0 1 2 18ZM12 9v4.5m0 3v.1"/>',
 terminal:'<rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="m7 9 3 3-3 3m6 0h4"/>',
 cpu:'<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3M9 9h6v6H9z"/>',
 list:'<path d="M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1" stroke-width="2.1"/>',
 panel:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M14 4v16"/>',
 route:'<circle cx="5" cy="17" r="2.5"/><circle cx="19" cy="7" r="2.5"/><path d="M7.5 17H15a3 3 0 0 0 0-6H8a2 2 0 1 1 0-4h8.5"/>'
};
const I=(key,size=18,cls='')=>`<svg class="ico ${cls}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${glyph[key]||''}</svg>`;
const bb=(act,content,cls="",attrs="")=>`<button type="button" class="${cls}" data-act="${esc(act)}" ${attrs}>${content}</button>`;
const ib=(act,icon,title,cls='',size=17,attrs='')=>bb(act,I(icon,size),'iconbtn '+cls,`title="${esc(title)}" aria-label="${esc(title)}" ${attrs}`);
const status=(txt,type='ok')=>`<span class="status ${type}">${I(type==='warn'?'warn':type==='idle'?'clock':'check',15)}${txt}</span>`;
const logo=`<svg class="mark" viewBox="0 0 44 44" fill="none" aria-hidden="true"><defs><linearGradient id="orb" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#739aff"/><stop offset="1" stop-color="#2347e8"/></linearGradient></defs><circle cx="22" cy="22" r="15" fill="url(#orb)"/><ellipse transform="rotate(-34 22 22)" cx="22" cy="22" rx="23" ry="7.6" stroke="#fff" stroke-width="3.1"/><path d="M6.6 25c-3.8 4-5.2 7.4-3.9 9.3 2.3 3.4 12.7.4 23.5-6.8s17.4-15.8 15-19.2c-1.3-1.9-4.7-2-10-.4" stroke="#3659ef" stroke-width="2.4" stroke-linecap="round"/><circle cx="35.5" cy="20" r="3.5" fill="#2445e1" stroke="#fff" stroke-width="1.5"/></svg>`;
let toastTimer=0;
function toast(msg){const el=$('#toast');el.textContent=msg;el.classList.add('on');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('on'),2800)}
function saveBlob(name,blob){
 const el=document.createElement('a');el.href=URL.createObjectURL(blob);el.download=name;
 document.body.append(el);el.click();el.remove();setTimeout(()=>URL.revokeObjectURL(el.href),30000)
}
function saveData(name,b64,type){const buf=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));saveBlob(name,new Blob([buf],{type}))}
function downloadFile(f){
 if(f==='all')return saveData('FrontierPhysics-Evidence.zip',D.archive,'application/zip');
 if(f==='pdf')return saveData('FrontierPhysics-Pilot-001.pdf',D.paper,'application/pdf');
 if(!Object.hasOwn(D.files,f))return;
 saveBlob(f.replaceAll('/','--'),new Blob([FILE(f)],{type:'text/plain;charset=utf-8'}))
}
function dialog(title,content,cls='',symbol=''){
 const el=$('#modal');el.className=cls;
 el.innerHTML=`<div class="modal-top"><h2 id="modal-heading">${symbol?I(symbol,20):''}${title}</h2>${ib('closeModal','close',L('关闭','Close'),'soft',20)}</div><div class="modal-body">${content}</div>`;
 if(!el.open)el.showModal();
 $('.modal-body',el).scrollTop=0;
}
async function copyText(s,btn){
 const feedback=ok=>{if(btn){const before=btn.innerHTML;btn.innerHTML=ok?I('tick',15)+L('已复制','Copied'):L('请手动选择','Select text');setTimeout(()=>{btn.innerHTML=before},1900)}};
 try{await navigator.clipboard.writeText(s);feedback(true)}
 catch{let t=document.createElement('textarea');t.value=s;($('#modal').open?$('#modal'):document.body).append(t);t.select();let ok=document.execCommand('copy');t.remove();feedback(ok)}
}
const headings=()=>[L('观测数据','Observations'),L('生成题目','Design task'),L('制定判据','Build rubric'),L('独立试做','Solve task'),L('科学审核','Audit task'),L('留出评分','Score holdout'),L('构造对照','Pair reports'),L('匿名盲评','Blind review'),L('修订复核','Verify revision')];
const nodeMeta=[
 ['data','source','#325ff2','Source'],['pencil','designer','#6b51dc','Designer'],['rubric','reference','#9961d7','Reference'],
 ['wave','solver','#0c948b','Solver'],['inspect','audit','#6562d9','Reviewer'],['bars','score','#187dc9','Scorer'],
 ['split','pair','#cf7922','Control'],['review','blind','#9952c5','Reviewers'],['fix','repair','#08866f','Verification']
];
const captions=()=>[L('587 次观测 · 223 组','587 records · 223 groups'),L('公开研究问题','Open research question'),L('4 种参考模型','4 reference models'),L('短稿与 135 条预测','Report + 135 forecasts'),L('核查科学论证','Check the evidence'),L('5.1122 m/s · RMSE','5.1122 m/s · RMSE'),L('2 份匿名稿件','2 matched reports'),L('4 次独立评审','4 isolated sessions'),L('重新计算验证误差','Recompute errors')];
const taglines=()=>[L('资料准备','Prepare data'),L('公开题面','Public brief'),L('私有参考','Private rubric'),L('独立求解','Blind solution'),L('一致性检验','Consistency'),L('预测评估','Forecast score'),L('配对实验','Matched pair'),L('审核实验','Review test'),L('离线复核','Offline check')];
