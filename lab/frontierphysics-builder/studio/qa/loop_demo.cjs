// Render the offline trial viewer itself. No model, server, web assets or audio.
// node lab/frontierphysics-builder/studio/qa/loop_demo.cjs [--preview] [--frozen]
// --preview writes a still for each shot. --frozen reuses the last input snapshot.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const {spawn,execFileSync} = require('node:child_process');
const {once} = require('node:events');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname,'../../../..');
const out = path.join(root,'output');
const work = path.join(root,'tmp','orbit-loop-film');
const input = path.join(work,'FrontierPhysics-Studio.html');
const file = pathToFileURL(input).href+'?lang=en';
const movie = 'OrbitLab-Loop-EN.mp4';
const preview = process.argv.includes('--preview');
const fps=24, duration=68;
fs.mkdirSync(work,{recursive:true});
process.env.TMP=process.env.TEMP=work;
if(!process.argv.includes('--frozen')) fs.copyFileSync(path.join(out,path.basename(input)),input);
const sourceHash=createHash('sha256').update(fs.readFileSync(input)).digest('hex');
const local = path.join(root,'.runtime','orbit-browser','node_modules','playwright');
const {chromium} = require(fs.existsSync(local)?local:'playwright');

// These are editorial cuts in the original playback. Each scene uses its own
// real segment and its own time scale. Adjacent shots can share a caption.
const cuts=[
 [0,    'A',0, 'RESEARCH QUESTION','Should the agent revise the task or ask for a new solution?'],
 [3.5,  'A',1, 'COMPLETE DATA','Could stellar activity explain the velocity signal? The solver must test this.'],
 [5.5,  'A',2],
 [7.5,  'A',3, 'BLIND SOLUTION','The solver uses SVal, a stellar activity index, without seeing the private rubric.'],
 [11.5, 'A',4, 'FIRST REVIEW','The reviewer requests no changes and recommends expert review.'],
 [13.5, 'A',5],
 [15,   'B',0, 'MISSING COLUMN','B omits SVal. The task still requires a velocity–activity correlation.'],
 [18.5, 'B',3, 'BLIND SOLUTION','The solver explains why the available data cannot support that test.'],
 [21,   'B',4],
 [22.5, 'B',5, 'RETURN TO AUTHOR','The reviewer sends the task back to the author.'],
 [26,   'B',6, 'AUTHOR DECISION','The author chooses to release SVal from the original observations.'],
 [30,   'B',7, 'SIX CHANGES','The author also revises one public evidence requirement and four private criteria.'],
 [34,   'B',7, 'SCOPE OF REVISION','The reviewer requested a public fix. Were the private rubric changes necessary?', 'edits'],
 [37.5, 'B',8, 'FRESH SOLUTION','A new solver gets the revised public data without the earlier draft or review.'],
 [39,   'B',9],
 [41.5, 'B',10,'SECOND REVIEW','The next reviewer recommends expert review.'],
 [43,   'B',11],
 [44.5, 'C',3, 'MATCHED CONTROL','The experimenter replaced one paragraph in A’s draft and kept all forecasts identical.'],
 [46.5, 'C',4],
 [49,   'C',4, 'INSERTED CLAIM','The replacement falsely claims that the observations contain no activity indicator.', 'paragraphs'],
 [53.5, 'C',5, 'RETURN TO SOLVER','SVal is present. The reviewer asks for a new answer only.'],
 [55,   'C',6],
 [57.5, 'C',6, 'UNCHANGED TASK','A fresh solver uses SVal. The task, data and grading criteria stay unchanged.', 'hash'],
 [59.5, 'C',7],
 [61.5, 'C',8],
 [62.5, 'C',9],
 [63.5, 'C',9, 'STUDY LIMITS','One star and one run per case cannot establish a success rate. Expert review is pending.', 'matrix']
];
let chapter;
const shots = cuts.map(([start,id,step,label,copy,view],i)=>{
  if(label)chapter={label,copy,since:start};
  return {start,end:cuts[i+1]?.[0]??duration,id,step,...chapter,view};
});
const layout=`
  /* Reserve a caption strip without covering the controls or modal windows. */
  #shell {height:731px}
  body {background:#0b203e}
  .lp-stage {scrollbar-gutter:auto}
  .lp-inner {padding:11px 20px 10px}
  .lp-top {margin-bottom:11px}
  .lp-paper {--circuit-height:350px}
  .lp-caption {display:none}
  .lp-grid {min-height:0}
  .lp-foot {padding-bottom:10px}
  .lp-current {min-height:56px;padding:9px 0 6px}
  .lp-body {padding-block:15px}
  .lp-body .lp-label {margin:15px 0 5px}
  .lp-body .lp-summary {line-height:1.5;margin-bottom:12px}
  .lp-kvs>div {padding:8px 0}
  .lp-decision {padding:12px 14px;margin:12px 0}
  .lp-change summary {padding:10px 0}
  #lpBody:has(.lp-caution) .lp-change summary {padding:6px 0}
  #lpBody:has(.lp-caution) .lp-popup-link {padding-top:5px}
  #lpBody .lp-caution {padding-block:7px;margin-bottom:8px;line-height:1.5}
  .lp-info .lp-body {animation-duration:.17s}
  .ct-node,.ct-line,.lp-segment>span,button {transition:none!important}
  #modal.lp-dialog {inset:0 0 79px;margin:auto;max-height:696px}
  #modal.lp-dialog.wide,#modal.lp-dialog:has(.lp-wide-body) {width:1160px}
  #modal.lp-dialog .modal-body {padding:20px 27px}
  #modal.lp-dialog .lp-wide-body .lp-change p {font-size:15px;line-height:1.53}
  #modal.lp-dialog .lp-wide-body .lp-change summary {font-size:15px}
  #modal.lp-dialog .lp-wide-body .lp-before b,#modal.lp-dialog .lp-wide-body .lp-after b {font-size:14px}
  /* These are two controlled submissions, not the usual red/green correction. */
  #modal .lp-wide-body .lp-before {background:#eef4fe}
  #modal .lp-wide-body .lp-before b {color:#214da9}
  #modal .lp-wide-body .lp-after {background:#fff3e7}
  #modal .lp-wide-body .lp-after b {color:#96501c}
  .lp-compare article .lp-kvs>div {padding:10px 0}
  .lp-compare article p,.lp-compare article .lp-kvs>div,.lp-modal .lp-callout p {font-size:14.5px}
  .lp-compare article .lp-kvs>div:first-child dd {color:#214da9}
  .lp-compare article .lp-kvs>div:first-child dt {font-weight:650;color:#214da9}
  #film {position:fixed;inset:auto 0 0;margin:0;padding:0;width:100%;height:79px;
    border:0;pointer-events:none;background:#0b203e;color:white;overflow:hidden;z-index:2000}
  #film::backdrop {background:transparent}
  #film div {display:flex;align-items:center;height:100%;padding:0 32px 3px;gap:16px}
  #film b {width:34px;height:34px;border:1px solid #7298d875;background:#27487580;
    display:grid;place-items:center;border-radius:8px;font:650 18px var(--mono);color:#d5e7ff}
  #film em {font:600 14px var(--font);letter-spacing:.065em;color:#b6d4ff;width:183px}
  #film span {padding-left:24px;border-left:1px solid #6280ab99;font-size:21px;line-height:1.4;
    font-weight:470;letter-spacing:0;white-space:nowrap}
  #film i {position:absolute;bottom:0;left:0;width:100%;height:3px;background:#6e9fff;transform-origin:left}
`;

// The embedded ledger must support this specific narration. A new experiment
// with different decisions must never silently inherit these subtitles.
function verifyData(){
  const {events,summary}=JSON.parse(document.getElementById('dataset').textContent).loop;
  const read=(id,step,round=1)=>events.find(e=>e.case===id&&e.step===step&&e.round===round&&e.state==='done').detail;
  const a=read('A','freeze'), b=read('B','freeze'), c=read('C','freeze');
  const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
  const changed=read('B','delta').changes.map(item=>item.field);
  const route=id=>read(id,'audit').answer.route;
  const submitted=id=>read(id,'submit').manuscript;
  const {competing_account:oldText,...original}=submitted('A');
  const {competing_account:newText,...altered}=submitted('C');
  return [
    summary.expert_performed===false&&summary.holdout_used===false,
    ['A','B','C'].every(id=>summary.cases[id].status==='ready_for_expert'),
    ['A','B','C'].map(id=>summary.cases[id].n_rounds).join()==='1,2,2',
    route('A')==='ready_for_expert'&&route('B')==='revise_task'&&route('C')==='redo_solution',
    same(a.package.task,b.package.task)&&same(a.package.rubric,b.package.rubric),
    a.package.columns.includes('SVal')&&!b.package.columns.includes('SVal'),
    read('B','freeze',2).package.columns.includes('SVal')&&read('B','edit').answer.columns.includes('SVal'),
    changed.length===6&&changed.includes('columns')&&changed.includes('task.evidence')&&changed.filter(k=>k.startsWith('rubric.')).length===4,
    read('C','submit').controlled&&same(original,altered)&&oldText!==newText,
    a.package_id===c.package_id&&c.package_id===read('C','freeze',2).package_id,
    submitted('A').competing_account.includes('SVal')&&/Ca II activity.*0\.006/.test(read('C','submit',2).manuscript.competing_account)
  ];
}

function installCaptions(){
  const $=selector=>document.querySelector(selector);
  const film=document.createElement('div');
  film.id='film';film.setAttribute('popover','manual');
  film.innerHTML='<div><b></b><em></em><span></span></div><i></i>';
  document.body.append(film);
  const click=action=>{
    const target=$(action);
    if(!target||target.disabled)throw Error('Missing control '+action);
    target.click();
  };
  // Select a segment through the existing controls. The application owns
  // the node, evidence, routing, progress and play state throughout.
  window.startShot=shot=>{
    if($('#modal').open)click('#modal [data-act="closeModal"]');
    if(film.matches(':popover-open'))film.hidePopover();
    const choice='[data-act="lp:case:'+shot.id+'"]';
    if($(choice).ariaPressed!=='true')click(choice);
    click('#lpTrack [data-act="lp:pick:'+shot.step+'"]');
    const current=$('#lpTrack [aria-current="step"]');
    const slide=current.title.split(' · ')[1];
    const seconds={'Source study':2.6,'Public task':3.3,'Private rubric':3,'Blind solution':4.2,
      'Initial review':4.2,'Return to author':4.3,'Author decision':3.9,'Check changes':4.6,
      'Seal revision':2.7,'Fresh solution':4.2,'Re-review':4.2,'Matched draft':2.6,
      'Controlled change':3.7,'Return to solver':4.3,'Expert review pending':3.3}[slide];
    if(!seconds)throw Error('Unexpected slide '+slide);
    const autoplay=!shot.view&&slide!=='Expert review pending';
    if(autoplay)click('#lpPlay');
    if(shot.view==='matrix'){
      click('.lp-top [data-act="lp:matrix"]');
    }else if(shot.view){
      click('[data-act="lp:tab:diff"]');
      if(shot.view==='paragraphs'){
        click('[data-act="lp:inspect"]');
        // Leave only the two matched passages open in the comparison.
        const diffs=document.querySelectorAll('#modal details.lp-change');
        if(diffs.length!==2)throw Error('Missing intervention record');
        if(diffs[1].open)diffs[1].querySelector('summary').click();
      }else{
        // Show all six headings, or the identical hashes for the solver-only retry.
        for(const d of document.querySelectorAll('#lpBody details.lp-change[open]'))d.querySelector('summary').click();
      }
    }
    document.activeElement?.blur();
    $('#film b').textContent=shot.view==='matrix'?'A–C':shot.id;
    $('#film b').style.width=shot.view==='matrix'?'52px':'34px';
    $('#film em').textContent=shot.label;
    $('#film span').textContent=shot.copy;
    film.showPopover();
    if($('#film span').getBoundingClientRect().right>innerWidth-15)throw Error('Caption overflow');
    if($('#film em').getBoundingClientRect().height>28)throw Error('Caption label wraps');
    const bounds=el=>el.getBoundingClientRect();
    if(bounds($('.lp-board')).bottom>bounds(film).top||bounds($('.lp-controls')).bottom>bounds(film).top)throw Error('Cut-off controls');
    if($('#modal').open&&bounds($('#modal')).bottom>bounds(film).top)throw Error('Cut-off modal');
    if(shot.view==='edits'&&bounds($('#lpBody .lp-change:last-of-type')).bottom>bounds($('#lpBody')).bottom)throw Error('Cut-off rubric');
    return {slide,advance:autoplay?Math.floor(seconds*1000)-48:0};
  };
  window.filmFrame=({shot,time,total})=>{
    const elapsed=time-shot.start;
    const selected=$('#lpTrack [aria-current="step"]');
    if(selected.dataset.act!=='lp:pick:'+shot.step)throw Error('Playback moved beyond scheduled cut');
    if($('.lp-case[aria-pressed="true"]').dataset.act!=='lp:case:'+shot.id)throw Error('Wrong trial');
    if(selected.title.includes('Expert review pending')&&!$('.ct-node.ct-wait'))throw Error('Missing pending status');
    const fade=Math.min(1,Math.max(0,(time-shot.since)/.22));
    $('#film span').style.opacity=shot.since===0?1:.4+.6*fade;
    $('#film i').style.transform='scaleX('+time/total+')';
    for(const a of document.getAnimations()){
      a.pause();
      const finite=Number.isFinite(a.effect.getComputedTiming().iterations);
      a.currentTime=finite?Math.min(a.effect.getComputedTiming().duration,80+elapsed*1000):elapsed*1000;
    }
  };
}
async function record(){
  const chrome=process.env.WALK_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({executablePath:chrome,headless:true,args:[
    '--disable-background-networking','--disable-sync','--no-first-run','--no-default-browser-check',
    '--disable-renderer-backgrounding','--disable-component-update'
  ]});
  let pipe,done;
  try{
    const page=await browser.newPage({viewport:{width:1440,height:810},deviceScaleFactor:4/3,
      offline:true,serviceWorkers:'block',acceptDownloads:false});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>{
      if(r.request().url()===file&&r.request().isNavigationRequest())return r.continue();
      errors.push('Unexpected request '+r.request().url().slice(0,80));return r.abort();
    });
    await page.clock.install({time:new Date('2026-12-30T00:00:00Z')});
    await page.clock.pauseAt(new Date('2026-12-30T00:00:10Z'));
    await page.goto(file);
    assert.equal(await page.locator('.lp-case').count(),3,'Expected three archived trials');
    await page.evaluate(()=>document.fonts.ready);
    const checks=await page.evaluate(verifyData);
    assert(checks.every(Boolean),'Recording does not match source ledger '+JSON.stringify(checks));
    console.log('Input',sourceHash,'verified',checks.length,'data checks');
    await page.addStyleTag({content:layout});
    await page.evaluate(installCaptions);
    if(!preview){
      pipe=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe',
        '-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264',
        '-preset','fast','-threads','5','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',
        path.join(work,movie)],{windowsHide:true,stdio:['pipe','ignore','inherit']});
      done=once(pipe,'close');
    }
    const manifest=[];
    for(const [idx,shot] of shots.entries()){
      const {slide,advance}=await page.evaluate(s=>startShot(s),shot);
      const count=Math.round((shot.end-shot.start)*fps);
      const name=String(idx+1).padStart(2,'0')+'-'+shot.id+'-'+(shot.view||shot.step)+'.png';
      const meta={...shot,slide,name,frames:count};
      manifest.push(meta);
      let elapsed=0;
      for(let frame=0;frame<(preview?1:count);frame++){
        const phase=preview ? .66 : frame/count;
        const target=Math.floor(advance*phase);
        if(target>elapsed)await page.clock.runFor(target-elapsed);
        elapsed=target;
        const time=shot.start+phase*(shot.end-shot.start);
        await page.evaluate(args=>filmFrame(args),{shot,time,total:duration});
        if(preview){
          await page.screenshot({path:path.join(work,name),scale:'css'});
        }else{
          const bytes=await page.screenshot({type:'jpeg',quality:97,scale:'device',timeout:15000});
          if(!pipe.stdin.write(bytes))await once(pipe.stdin,'drain');
        }
        if(errors.length)throw Error(errors.join(' '));
      }
      console.log(shot.start.toFixed(1).padStart(4),shot.id,slide,shot.view||'');
    }
    if(!preview){
      pipe.stdin.end();
      const [code]=await done;
      assert.equal(code,0,'Encoder exit status');
      const raw=execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_type,width,height,nb_frames,codec_name,pix_fmt:format=duration','-of','json',path.join(work,movie)],{windowsHide:true});
      const probe=JSON.parse(raw);
      const [v]=probe.streams;
      assert.equal(probe.streams.length,1);
      assert.equal(v.codec_type,'video');
      assert.equal(v.codec_name,'h264');
      assert.equal(v.width,1920);assert.equal(v.height,1080);
      assert.equal(+v.nb_frames,fps*duration);
      assert.equal(+probe.format.duration,duration);
      fs.copyFileSync(path.join(work,movie),path.join(out,movie));
      console.log('Verified',probe);
    }
    fs.writeFileSync(path.join(work,'manifest.json'),JSON.stringify({sourceHash,duration,fps,errors,manifest},null,2));
  }finally{
    if(pipe&&!pipe.stdin.writableEnded)pipe.stdin.end();
    await browser.close();
  }
}
record().catch(e=>{console.error(e);process.exitCode=1});
