// Build a silent, annotated walkthrough of the real offline UI. No live model launches.
const {chromium}=require('playwright'),path=require('path'),fs=require('fs'),{pathToFileURL}=require('url'),{spawn}=require('child_process'),{once}=require('events');
const OUT=path.resolve(__dirname,'../../../../output'), file=pathToFileURL(path.join(OUT,'FrontierPhysics-Studio.html')).href+'?lang=en#flow';
const preview=process.argv.includes('--preview'),fps=24;
const sections=[
 [0,3.5,'cover','',''],
 [3.5,7,'#node-0','SOURCE','We chose one star, held back 135 observations and gave the designer a study summary.'],
 [7,11,'#node-1','DESIGN','The agent asked whether a recurring signal could improve forecasts and justify follow-up.'],
 [11,15,'#node-2','REFERENCE','A second agent checked feasibility using four models and wrote a private grading guide.'],
 [15,19,'#node-3','SOLVE','A separate solver saw only the public task and diagnostics. It chose a 39.85-day sinusoid.'],
 [19,22.5,'#node-4','AUDIT','The reviewer recommended expert review and suggested testing the validation procedure.'],
 [22.5,26.5,'#node-5','SCORE','On 135 held-out observations, RMSE was 5.11 m/s for the sinusoid and 47.01 for the constant.'],
 [26.5,30,'#node-6','CONTROL','We built two versions of the submission. Both had exactly the same final forecasts.'],
 [30,34,'#node-7','REVIEW','Each reviewer saw just one report. No reviewer was warned of an error.'],
 [34,37.5,'.nav [data-act="go:reviews"]','EVIDENCE','Only the period search window changed. The reported validation results changed with it.'],
 [37.5,42,'.page-heading [data-act="review:reveal"]','WITH STEPS','With pseudocode, the reviewer identified that report 157 used all 167 groups to select its period.'],
 [42,47,'[data-act="review:arm:2"]','WITHOUT STEPS','The matching periods raised suspicion. The reviewer said this alone could not prove leakage.'],
 [47,50.5,'[data-act="review:sweep"]','REPLAY','In fold B, a valid period search can use only the first 134 groups.'],
 [50.5,55,'slide','REPAIR','Moving the cutoff back to 134 removes all overlap and raises the error from 5.24 to 5.42 m/s.'],
 [55,56.5,'.nav [data-act="go:flow"]','CHECK','The correction uses only the early observations.'],
 [56.5,60.5,'#node-8','CHECK','The local routine verified the corrected search in both folds. Expert review is still pending.'],
 [60.5,65.5,'finish','','']
];
const length=sections.at(-1)[1];
async function film(){
 const browser=await chromium.launch({executablePath:process.env.WALK_CHROME,headless:true,args:['--no-first-run','--disable-sync','--disable-background-networking','--no-default-browser-check','--disable-renderer-backgrounding']});
 let encoder,finished;
 try{
 const page=await browser.newPage({viewport:{width:1440,height:810},deviceScaleFactor:4/3});
 const failures=[];
 page.on('pageerror',e=>failures.push(e.message));
 await page.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
 await page.goto(file);await page.waitForSelector('#node-0');await page.evaluate(()=>document.fonts.ready);
 await page.addStyleTag({content:`
 #shell{height:733px!important}body{background:#091833}
 .stage-top{padding-top:18px}#pan{height:90%}.diagram{row-gap:38px}.n-foot{height:30px}
 .playerbox{padding:11px var(--pad) 15px}.player{height:54px}
 .hero{height:108px}.detail-top{min-height:50px}.detail-footer{min-height:55px;padding:9px var(--s)}
 .detail-tabs{margin-bottom:11px}.detail-tabs button{height:38px}
 .detail-section .stats{margin:15px 0}.detail-section .chart{margin:12px 0}.detail-section .chart-foot{margin-top:4px}
 .review-purpose p{max-width:95%}
 #cinema{position:fixed;inset:0;pointer-events:none;z-index:999;font-family:'Segoe UI Variable Text','Segoe UI',sans-serif}
 #cinema .screen{position:absolute;inset:0;background:radial-gradient(ellipse at 88% 46%,#1a3e86,#0b2047 48%,#081731 86%);color:white;display:flex;flex-direction:column;padding:72px 85px;justify-content:center;isolation:isolate;overflow:hidden}
 #cinema .screen:before{content:'';background-image:radial-gradient(#b0ccff44 .9px,transparent 1px);background-size:29px 29px;position:absolute;inset:0;mask-image:linear-gradient(110deg,transparent 22%,black);z-index:-2}
 .topLogo{position:absolute;left:85px;top:64px;display:flex;align-items:center;gap:12px;font-size:28px;font-weight:660;letter-spacing:-1px}
 .topLogo .mark{width:46px;height:46px}.topLogo small{font-size:14px;margin-left:16px;letter-spacing:2px;color:#b8ceff;border-left:1px solid #859be85e;padding-left:24px}
 .screen .tag{font-size:17px;letter-spacing:3px;color:#9cc4ff;font-weight:580;margin:0 0 19px}
 .screen .headline{font-size:67px;line-height:1.1;letter-spacing:-2.6px;font-weight:645;max-width:790px}
 .screen .lead{font-size:24px;line-height:1.5;color:#c9dbff;max-width:694px;margin-top:26px}
 .credit{position:absolute;bottom:57px;left:85px;font-size:17px;color:#a9c3ed;letter-spacing:.4px}
 .astro{position:absolute;right:-62px;top:111px;width:655px;height:590px;z-index:-1;mask-image:linear-gradient(90deg,transparent,black 23%)}
 .film-caption{display:flex;align-items:center;gap:22px;position:absolute;left:0;bottom:0;width:100%;height:77px;padding:0 39px;background:#0e2044;color:#fff}
 .film-caption b{font-size:14px;letter-spacing:1.2px;color:#a5c5ff;min-width:143px;white-space:nowrap}
 .film-caption span{border-left:1px solid #5b749f9e;padding-left:24px;font-size:20px;font-weight:490;line-height:1.32;letter-spacing:.05px}
 #filmLine{position:absolute;left:0;bottom:0;height:4px;background:#638dff;transform-origin:left;width:100%}
 #pointerDot,#pointerGlow{position:absolute;top:0;left:0;z-index:1000}
 #pointerGlow{width:35px;height:35px;border-radius:50%;border:2px solid #3a6ffc;background:#5292ff47}
 #pointerDot{filter:drop-shadow(0 2px 2px #0d255f73)}
 .film-copy{position:relative}.film-card{padding:18px 22px;border:1px solid #acc6ff38;border-radius:13px;background:#d8eaff0d;margin-top:13px}
 .film-card b{display:block;font-size:18px;color:#c4dbff;letter-spacing:.15px}.film-card span{display:block;color:white;margin-top:6px;font-size:22px;font-weight:500}
 .ending .headline{max-width:none;font-size:52px;line-height:1.22}
 .film-columns{margin:25px 0 13px;display:grid;grid-template-columns:1fr 1fr;gap:20px;max-width:1170px}
 .film-columns .film-card{padding:25px 29px;line-height:1.4}
 .ending .lead{max-width:1150px;font-size:22px}
 .board-tools{min-height:35px}.reviews .page-heading{margin-bottom:14px}.reviews .review-purpose{padding:15px 24px}
 .reviews .comparebar{margin:14px 0}.reviews .submission>header{height:58px}
 .reviews .verdictmain{padding-top:13px}.reviews .verdictmain .kv>div{padding:5px 0}
 .reviews .verdictmain blockquote{margin:9px 0 12px}.reviews{padding-top:19px}
 .reviews .truth{padding:7px 0}.reviews .sheet-intro{padding:10px 0;min-height:0}
 .reviews .sweepwrap{margin:14px 0}.reviews #sweep{scroll-margin-top:10px}
 `});
 await page.evaluate(({sections,length})=>{
  const $=s=>document.querySelector(s);
  const logo=$('.mark').outerHTML;
  const data=JSON.parse($('#dataset').textContent),raw=data.files['public/observations.csv'].text.trim().split('\n').slice(1).map(l=>l.split(',').map(Number));
  const scatter=raw.map(([x,v])=>'<circle cx="'+(86+525*((x/data.period)%1))+'" cy="'+(307-v*2.17)+'" r="2.9" opacity=".62" fill="#a9dbff"/>').join('');
  const fitted='<path d="'+data.curve.map((n,i)=>(i?'L':'M')+(86+525*i/(data.curve.length-1))+' '+(307-n*2.17)).join('')+'" stroke="#74acff" stroke-width="2.4" fill="none"/>';
  const sky='<svg class="astro" viewBox="0 0 655 590"><g fill="none" stroke="#779ee7" opacity=".34"><circle cx="354" cy="299" r="258"/><circle cx="354" cy="299" r="227" stroke-dasharray="4 5"/><ellipse cx="354" cy="307" rx="422" ry="154" transform="rotate(-42 354 307)"/><path d="M5 307H680M354 15V585" stroke-dasharray="3 4"/></g>'+scatter+fitted+'</svg>';
  const title=page=>'<div class="topLogo">'+logo+' OrbitLab <small>FRONTIERPHYSICS &nbsp; / &nbsp; RUN 001</small></div>';
  const layer=document.createElement('div');layer.id='cinema';
  layer.innerHTML=`<section id="cover" class="screen">${title()}${sky}
  <div class="film-copy"><div class="tag">RESEARCH TASK GENERATION</div><div class="headline">Can an agent design<br>and audit a research task?</div>
  <div class="lead">A pilot using stellar radial velocities from the<br>California Legacy Survey.</div></div>
  <div class="credit">OrbitLab　 /　 Pilot 001</div></section>
  <section id="finish" class="screen ending">${title()}
  <div class="film-copy"><div class="tag">ONE MATCHED PAIR &nbsp; / &nbsp; FOUR INDEPENDENT SESSIONS</div>
  <div class="headline">Both reviewers asked for major revisions to #157.</div>
  <div class="film-columns"><div class="film-card"><b>WITH PSEUDOCODE</b><span>The reviewer traced the problem to period selection on all 167 groups.</span></div>
  <div class="film-card"><b>WITHOUT PSEUDOCODE</b><span>The reviewer flagged matching periods and asked for evidence before concluding.</span></div></div>
  <div class="lead">Both reviewers requested only minor revisions to the valid control, #635.</div></div>
  <div class="credit">One case cannot establish a detection rate. Scientific review is pending.</div></section>
  <div class="film-caption"><b></b><span></span></div><i id="filmLine"></i>
  <i id="pointerGlow"></i><svg id="pointerDot" width="23" height="29" viewBox="0 0 23 29"><path fill="#132448" stroke="white" stroke-width="1.7" stroke-linejoin="round" d="M2 2 21 16H13L18 25L13 27L8 18L2 24Z"/></svg>`;
  document.body.append(layer);
  let idx=-1,from=[580,184],to=from,prev=from,clicked=false,phase=0,scroll=0;
  const ease=t=>.5-.5*Math.cos(Math.PI*Math.min(1,Math.max(0,t)));
  const at=q=>{const r=$(q).getBoundingClientRect();return [r.x+r.width*.62,r.y+r.height*.6]};
  window.paint=({time,preview})=>{
   const j=sections.findIndex(([a,b])=>time>=a&&time<b);
   const [start,end,action,name,copy]=sections[j],s=time-start,t=s/(end-start);
   const card=action==='cover'||action==='finish';
   if(idx!==j){
    idx=j;from=prev;clicked=false;scroll=$('.scrollpage')?.scrollTop||0;
    if(!card&&action!=='slide')to=at(action);
    $('.film-caption b').textContent=name;$('.film-caption span').textContent=copy
   }
   $('#cover').style.display=action==='cover'?'flex':'none';$('#finish').style.display=action==='finish'?'flex':'none';
   $('.film-caption').style.display=card?'none':'flex';
   if(card){
    const text=$('#'+action+' .film-copy');text.style.transform='translateY('+(20-20*ease(s/.55))+'px)';text.style.opacity=.25+.75*ease(s/.48);
    $('.astro').style.transform='translateX('+(15-22*t)+'px)';
   }
   if(action==='slide'){
     let input=$('#sweepRange'),r=input.getBoundingClientRect(),x=ease((s-.5)/2.8);
     input.value=String(Math.round(167-x*33));input.dispatchEvent(new Event('input'));
     to=[r.right-9-x*(r.width-18),r.y+r.height/2]
   }
   if(action==='[data-act="review:sweep"]'){
    let outer=$('.scrollpage'),v=$('#sweep'),h=outer.clientHeight;
    const dest=Math.max(0,v.getBoundingClientRect().top-outer.getBoundingClientRect().top+outer.scrollTop-(h-v.offsetHeight)/2);
    outer.scrollTop=dest*ease((s-.55)/.86)
   }
   if(!clicked&&s>=.52&&!card&&action!=='slide'){
    if(!action.includes('review:sweep'))$(action).click();
    clicked=true
   }
   let pos=from.map((n,i)=>n+(to[i]-n)*ease(s/.5));prev=pos;
   $('#pointerDot').style.display=card?'none':'block';$('#pointerDot').style.transform='translate('+(pos[0]-2)+'px,'+(pos[1]-2)+'px)';
   const clickphase=(s-.47)/.42;
   $('#pointerGlow').style.opacity=card||clickphase<0||clickphase>1?0:1-clickphase;
   $('#pointerGlow').style.transform='translate('+(pos[0]-17)+'px,'+(pos[1]-17)+'px) scale('+(.55+.85*clickphase)+')';
   $('#filmLine').style.transform='scaleX('+time/length+')';
   $('.film-caption span').style.opacity=.35+.65*ease(s/.26);
   for(const svg of document.querySelectorAll('#links')){svg.pauseAnimations();svg.setCurrentTime(time)}
   for(let ani of document.getAnimations()){
    ani.pause();let dur=ani.effect?.getComputedTiming().duration||0;
    ani.currentTime=ani.animationName==='current'?time*1000:Math.min(dur,Math.max(0,(s-.52)*1000))
   }
   if(preview)return {idx,action,surface:$('.node.current')?.id||$('.reviews h2')?.textContent,box:$('#'+(action==='finish'?'finish':'cover')+' .headline')?.getBoundingClientRect().height}
  }
 },{sections,length});
 if(!preview){
   encoder=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-preset','fast','-threads','5','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',path.join(OUT,'OrbitLab-Demo-EN.mp4')],{windowsHide:true,stdio:['pipe','ignore','inherit']});
   finished=once(encoder,'close');
 }
 const times=preview?sections.map(([a,b])=>b-.16):Array.from({length:Math.round(length*fps)},(_,i)=>i/fps);
 for(let i=0;i<times.length;i++){
   let result=await page.evaluate(args=>window.paint(args),{time:times[i],preview});
   if(preview){
    console.log(result);
    await page.waitForTimeout(70);await page.screenshot({type:'jpeg',quality:93,scale:'css',path:path.join(__dirname,'demo'+i+'.jpg')})
   }else{
    const bytes=await page.screenshot({type:'jpeg',quality:96,scale:'device',timeout:10000});
    if(!encoder.stdin.write(bytes))await once(encoder.stdin,'drain');
    if(i%240===0)console.log('frame',i,'/',times.length)
   }
   if(failures.length)throw Error(failures.join(' '));
 }
 if(!preview){
  encoder.stdin.end();const [code]=await finished;if(code!==0)throw Error('FFmpeg '+code);
  console.log('complete',times.length,'frames');
 }
 }finally{if(encoder&&!encoder.stdin.closed)encoder.stdin.end();await browser.close()}
}
film().catch(e=>{console.error(e);process.exitCode=1})
