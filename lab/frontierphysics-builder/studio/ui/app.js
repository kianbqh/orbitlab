const actions={
 usage:showUsage,
 play:togglePlay, speed(){S.speed=({1:1.5,1.5:2,2:.5,.5:1})[S.speed];updatePlay()},
 restart(){pause();pick(0)},prev(){pick(S.step-1)},next(){pick(S.step+1)},
 zoomOut(){S.zoom=Math.max(.7,+(S.zoom-.15).toFixed(2));applyZoom()},
 zoomIn(){S.zoom=Math.min(1.6,+(S.zoom+.15).toFixed(2));applyZoom()},
 resetZoom,focus(){S.focus=!S.focus;S.open=false;resetZoom();drawStep();const b=$('[data-act="focus"]');b.innerHTML=I(S.focus?'collapse':'expand',17)},
 closeDetails(){S.open=false;drawStep();$('#node-'+S.step)?.focus({preventScroll:true})},
 time(){S.chart='time';pause();showDetails(true)},phase(){S.chart='phase';pause();showDetails(true)},
 help(){pause();if(S.page==='loop'){loopPause();return loopGuide()}guide()},lang(){S.en=!S.en;render()},
 closeModal(){$('#modal').close()},runner(){pause();if(S.page==='loop'){loopPause();return loopRunPanel()}runPanel()}
};
function render(){
 pause();loopPause();observer?.disconnect();
 document.documentElement.lang=L('zh-CN','en');
 document.title='OrbitLab · '+[L('试做闭环','Revision loop'),L('恒星径向速度预测','Stellar velocities'),L('盲评对照','Blind reviews'),L('实验档案','Evidence')][ROUTES.indexOf(S.page)];
 header();const main=$('#main');
 if(S.page==='loop')loopMount();
 if(S.page==='flow'){main.innerHTML=flowHTML();flowMount()}
 if(S.page==='reviews')showReviews();
 if(S.page==='archive')archiveMount()
}
function navigate(page,arg){
 if(!ROUTES.includes(page))return;
 if($('#modal').open)$('#modal').close();
 S.page=page;S.open=false;S.focus=false;
 if(page==='archive'){S.search='';S.archive=arg!=null?'node'+arg:'all'}
 if(page==='flow'&&arg!=null&&/^[0-8]$/.test(arg)){S.step=+arg;S.progress=S.step*4;S.ended=false;S.pane='overview';S.open=true}
 render();
 if(location.hash!=='#'+page)history.pushState(null,'','#'+page)
}
function initial(){
 const [p,id,part,view]=location.hash.slice(1).split('/');
 S.page=ROUTES.includes(p)?p:'loop';S.open=false;
 if(S.page==='loop'&&lorder.includes(id)){
  loopPause();LP.scope='archive';LP.feed=null;LP.following=false;LP.id=id;LP.first=false;lpLoad();
  const index=LP.slides.findIndex(x=>part==='retry'?x.n===2&&x.key==='solve':x.key===part);
  if(index>=0){LP.ix=index;LP.preview=false}
  if(view==='diff'||view==='record')LP.tab=view
 }
 render()
}
function clickAction(action,el){
 const [k,arg,z]=action.split(':');
 if(k==='go')return navigate(arg,z);
 if(k==='lp')return loopAction(arg,z,el);
 if(k==='circuit')return loopSelectNode(arg);
 if(k==='lr')return loopRequest(arg,el);
 if(k==='node')return pick(+arg,{open:true});
 if(k==='pane'){pause();S.pane=arg;showDetails();document.querySelector('.detail-tabs .active')?.focus({preventScroll:true});return}
 if(k==='file'){pause();return openFile(arg)}
 if(k==='download')return downloadFile(arg);
 if(k==='copy')return copyText(FILE(arg),el);
 if(k==='review')return onReview(arg,z,el);
 if(k==='archive')return onArchive(arg,z);
 if(k==='run')return onRun(arg,el);
 if(Object.hasOwn(actions,k))actions[k]()
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');if(b&&!b.disabled){clickAction(b.dataset.act,b);return}
 if(e.target===$('#modal')){
  const box=e.target.getBoundingClientRect();
  if(e.clientX<box.left||e.clientY<box.top||e.clientX>box.right||e.clientY>box.bottom)e.target.close()
 }
});
document.addEventListener('keydown',e=>{
 if($('#modal').open||e.ctrlKey||e.metaKey||e.altKey||e.target.closest('input,textarea,select,summary,a,details'))return;
 if(e.key==='?'&&!e.repeat){actions.help();return}
 if(S.page==='loop')return loopKey(e);
 if(S.page!=='flow')return;
 if(e.key==='Escape'){if(S.open&&mq.matches)actions.closeDetails();else if(S.focus)actions.focus();return}
 if((e.code==='Space'||e.key===' ')&&!e.target.closest('button')){e.preventDefault();if(!e.repeat)togglePlay()}
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
   e.preventDefault();pick(S.step+(e.key==='ArrowRight'?1:-1),{move:!mq.matches||!S.open});
 }
 if(e.key==='Home'||e.key==='End'){e.preventDefault();pick(e.key==='Home'?0:8,{move:!mq.matches||!S.open})}
});
window.addEventListener('popstate',initial);
window.addEventListener('resize',()=>{if(S.page==='flow')layoutGraph()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();loopPause()}});
mq.addEventListener('change',()=>{S.open=false;S.focus=false;if(S.page==='flow'){resetZoom();drawStep()}});
initial();if(local)syncServer();
