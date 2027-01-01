/* Exercise the built HTML in a fresh browser context. All live requests are blocked. */
const {chromium}=require('playwright'), assert=require('node:assert/strict');
const path=require('path'),fs=require('fs'),{pathToFileURL}=require('url'),{createHash}=require('crypto');
const out=path.resolve(__dirname,'../../../../output');
const offline=pathToFileURL(path.resolve(out,'FrontierPhysics-Studio.html')).href;
const hosted=process.env.STUDIO_URL||'http://127.0.0.1:18765/';
const log={passed:[],networkFailures:[],issues:[],snapshots:[]};
const pass=name=>{log.passed.push(name);console.log('OK',name)};
const snap=async (p,name)=>{await p.screenshot({path:path.join(__dirname,name+'.png')});log.snapshots.push(name)};
const hash=buf=>createHash('sha256').update(buf).digest('hex');
const readDownload=async (p,act)=>{
 const incoming=p.waitForEvent('download',{timeout:7000});
 await act();const d=await incoming;
 return fs.readFileSync(await d.path())
};
function act(p,action,root=''){return p.locator(root+' button[data-act="'+action+'"]:visible').first().click({timeout:4000})}
async function start(b,url,viewport,more={}){
 const context=await b.newContext({viewport,acceptDownloads:true,deviceScaleFactor:1,...more});
 const p=await context.newPage();
 await p.route('**/*',async route=>{
  const r=route.request();
  if(r.method()==='POST'){
   const body=r.postDataJSON();
   if(body?.mode!=='verify'||!r.url().endsWith('/api/start')){
    log.issues.push('Blocked unexpected request: '+r.url());return route.abort()
   }
  }
  if(!r.url().startsWith('file:')&&!r.url().startsWith(hosted)){
   log.issues.push('External URL '+r.url());return route.abort()
  }
  return route.continue()
 });
 p.on('pageerror',e=>log.issues.push(e.message+' '+e.stack));
 p.on('console',m=>{if(m.type()==='error')log.issues.push(m.text())});
 p.on('requestfailed',r=>{if(!r.failure()?.errorText?.includes('ERR_ABORTED'))log.networkFailures.push(r.url())});
 await p.goto(url+'#flow');await p.waitForSelector('#diagram',{state:'attached',timeout:5000});return p
}
async function verifyUI(b){
 const p=await start(b,hosted,{width:1366,height:840});
 await p.waitForSelector('.network.connected');
 await act(p,'runner','.stage-actions');await act(p,'run:live');await act(p,'run:arm');
 assert.match(await p.locator('.run-dialog').innerText(),/70,118/);
 assert.equal(await p.locator('[data-act="run:confirm"]').count(),1);
 await act(p,'run:cancel');await act(p,'run:verify');
 await act(p,'run:start');
 await p.waitForSelector('.events .ev.running',{timeout:6000});
 await snap(p,'verify-in-progress');
 await act(p,'closeModal');assert.ok(await p.locator('#network.busy').count());await act(p,'runner','.hdr-actions');
 await p.waitForFunction(()=>document.querySelectorAll('.events .ev.done').length===8 || document.querySelector('.events .ev.error'),null,{timeout:85000});
 await p.waitForSelector('[data-act="run:save"]',{timeout:4000});
 await snap(p,'verify-done');
 const evidence=JSON.parse((await readDownload(p,()=>act(p,'run:save'))).toString());
 assert.equal(evidence.status,'done',evidence.error);
 assert.equal(evidence.mode,'verify');assert.equal(evidence.run,'001');assert(!Object.hasOwn(evidence,'nonce'));
 assert.equal(evidence.result.score.rmse_mps,5.1121605);assert.equal(evidence.result.sweep_points,102);
 assert.equal(Object.keys(evidence.result.blind).length,2);assert.equal(Object.keys(evidence.result.blind2).length,2);
 assert.equal(evidence.result.blind['157'].decision,'major_revision');assert.equal(evidence.result.blind2['635'].decision,'minor_revision');
 assert.equal(evidence.result.repair.remaining_leaks,0);assert.equal(evidence.events.length,16);
 log.lastConfirmed={step:evidence.step,elapsed:evidence.events.at(-1).elapsed_s,score:evidence.result.score.rmse_mps,sweep:evidence.result.sweep_points};
 pass('Live loopback page: opt-in cancellation, real offline execution and record');
 await p.context().close()
}
async function offlineUI(b){
 const p=await start(b,offline,{width:1440,height:900});
 await p.waitForTimeout(700);
 assert.equal(await p.locator('.node').count(),9);assert.equal(await p.locator('.edge').count(),8);
 assert.equal(await p.locator('.plot circle:not(#hovermark)').count(),452);
 await act(p,'time');assert.equal(await p.locator('.plot .fitline').count(),0);
 await act(p,'phase');assert.equal(await p.locator('.plot .fitline').count(),1);
 await p.locator('.plot').hover({position:{x:60,y:128}});await p.mouse.move(750,540);
 for(let i=0;i<9;i++){
  await act(p,'node:'+i);
  assert.equal(await p.locator('.node.current').getAttribute('id'),'node-'+i);
  assert.equal(await p.locator('.hero h3').innerText(),await p.locator('.node.current strong').innerText());
  await act(p,'pane:handoff');assert.equal(await p.locator('.handoff').count(),3);
  await act(p,'pane:files');assert(await p.locator('.docstack .fileitem').count()>=2);
  await act(p,'pane:overview')
 }
 pass('Nine inspector panels, handoffs, files and time/phase charts');
 await act(p,'restart');await p.keyboard.press('ArrowRight');assert.equal(await p.locator('.node.current').getAttribute('id'),'node-1');
 await p.keyboard.press('ArrowLeft');await act(p,'zoomIn');assert.equal(await p.locator('.zoomscale').innerText(),'115%');
 await act(p,'focus');assert(!await p.locator('#details').isVisible());await act(p,'focus');assert(await p.locator('#details').isVisible());
 await act(p,'speed');await act(p,'speed');assert.equal(await p.locator('.speed').innerText(),'2×');
 await act(p,'play');await p.waitForTimeout(2400);await act(p,'play');assert(+await p.locator('#seek').inputValue()>4);
 const freeze=await p.locator('#seek').inputValue();await p.waitForTimeout(210);assert.equal(await p.locator('#seek').inputValue(),freeze);
 await p.locator('#seek').fill('24.3');assert.equal(await p.locator('.node.current').getAttribute('id'),'node-6');
 await p.locator('#seek').fill('35.8');await act(p,'play');
 await p.waitForFunction(()=>document.querySelector('#current').textContent==='00:36',null,{timeout:3000});
 assert.equal(await p.locator('#play').innerText(),'重新播放');
 await act(p,'restart');pass('Keyboard, zoom, focus, seek, playback, speed, pause and replay');
 await act(p,'runner','.stage-actions');assert.match(await p.locator('.modal-body').innerText(),/独立回放页/);await act(p,'closeModal');
 await act(p,'lang');assert.match(await p.title(),/Stellar/);await act(p,'lang');
 await act(p,'help');await p.keyboard.press('Escape');assert(!await p.locator('#modal').isVisible());
 await act(p,'go:reviews');assert.equal(await p.locator('.submission').count(),2);
 assert.equal(await p.locator('.recipe').count(),2);assert(!/明确指出|大修、635|泄漏/.test(await p.locator('.reviews').innerText()));
 await p.selectOption('#vote157','major_revision');await act(p,'review:arm:2');assert.equal(await p.locator('.recipe').count(),0);
 assert.equal(await p.locator('#vote157').inputValue(),'');await act(p,'review:arm:1');assert.equal(await p.locator('#vote157').inputValue(),'major_revision');
 await act(p,'review:protocol');assert.match(await p.locator('dialog blockquote').innerText(),/Evaluate the work/);await act(p,'closeModal');
 await act(p,'review:reveal');
 for(const a of [1,2]){
  await act(p,'review:arm:'+a);
  for(const code of ['157','635']){
   await act(p,'review:verdict:'+code);
   const raw=await p.locator('.review-raw').innerText();
   assert(raw.includes(a===1?(code==='157'?'leaks validation':'training observations alone'):(code==='157'?'does not prove leakage':'verify chronological isolation')));
   await act(p,'closeModal')
  }
 }
 const sweep=JSON.parse(fs.readFileSync(path.join(__dirname,'../evidence/period-sweep.json'),'utf8')).series;
 for(const fold of ['A','B']){
  await act(p,'review:fold:'+fold);
  const found=await p.evaluate(()=>{
   const el=document.querySelector('#sweepRange'),values=[];
   for(let j=+el.min;j<=+el.max;j++){
    el.value=String(j);el.dispatchEvent(new Event('input'));values.push(document.querySelector('#sweepOut').innerText)
   }
   return values
  });
  assert.equal(found.length,sweep[fold].length);
  sweep[fold].forEach((v,i)=>{assert(found[i].includes(v.period.toFixed(6)));assert(found[i].includes(v.rmse.toFixed(6)))});
  await act(p,'review:start');assert.match(await p.locator('#sweepTag').innerText(),/仅训练段/);
 }
 await act(p,'review:reveal');assert.equal(await p.locator('#vote157').inputValue(),'');
 pass('User voting, independent arms, raw judgments, blinding reset and all 102 slider values');
 await act(p,'go:archive');assert.equal(await p.locator('.frow').count(),114);
 await act(p,'usage');assert.match(await p.locator('.usage').innerText(),/318,176\s+6,204/);await act(p,'closeModal');
 await p.locator('#search').fill('review-02/157');assert.equal(await p.locator('.frow').count(),2);
 await p.locator('#search').fill('abcde987xyz');assert(await p.locator('.nohit').isVisible());await act(p,'archive:clear');
 const keys=await p.locator('.fileOpen').evaluateAll(ns=>ns.map(e=>e.dataset.act.slice(5)));
 for(const k of keys.filter(k=>k!=='pdf')){
  await act(p,'file:'+k,'.frow');assert(await p.locator('#modal').isVisible());assert.equal(await p.locator('.file-actions code').textContent(),k);
  await act(p,'closeModal')
 }
 for(const [k,name] of [['pdf','pdf/FrontierPhysics-Pilot-001.pdf'],['all','FrontierPhysics-Evidence.zip']]){
  const data=await readDownload(p,()=>act(p,'download:'+k));
  assert.equal(hash(data),hash(fs.readFileSync(path.join(out,name))))
 }
 await act(p,'go:flow');await act(p,'node:7');await act(p,'go:archive:7');assert.equal(await p.locator('.frow').count(),6);
 pass('All 113 text previews, search and filters, byte-identical PDF and ZIP downloads');
 await p.context().close()
}
async function layouts(b){
 const p=await start(b,offline,{width:390,height:844},{reducedMotion:'reduce',isMobile:true,hasTouch:true});
 for(const [width,height] of [[320,620],[390,844],[480,890],[680,790],[700,900],[768,1024],[900,600],[1001,650],[1024,768],[1220,650],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]]){
  await p.setViewportSize({width,height});
  for(let lang of ['zh-CN','en']){
   if(await p.locator('html').getAttribute('lang')!==lang)await act(p,'lang');
   const errs=await p.evaluate(()=>{
    let bad=[];
    for(const el of document.querySelectorAll('body,#header, #main,.stage,.board,.stage-top,.n-main,.n-head,.node,.detail-scroll,.player,.diagram')){
     if(el.offsetWidth===0)continue;
     if(el.scrollWidth>el.clientWidth+3)bad.push([el.className||el.id,el.scrollWidth,el.clientWidth]);
     if(el.matches('.node,.n-head,.player,.stage-top')&&el.scrollHeight>el.clientHeight+3)bad.push([el.className||el.id,el.scrollHeight,el.clientHeight])
    }return bad
   });
   if(errs.length)log.issues.push({width,height,lang,errs});
  }
 }
 await p.setViewportSize({width:390,height:844});
 await act(p,'node:8');assert(await p.locator('#details').isVisible());await act(p,'prev','#details');assert.match(await p.locator('#details h3').innerText(),/Blind review/);
 await act(p,'closeDetails','#details');await act(p,'go:reviews');await act(p,'review:reveal');await act(p,'review:arm:2');
 await act(p,'review:sweep');await act(p,'review:start');await act(p,'go:archive');
 await act(p,'file:public/task.md');assert(await p.locator('.paper').isVisible());await p.keyboard.press('Escape');
 await p.context().close();pass('15 viewports in both languages, reduced motion and mobile navigation');
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.WALK_CHROME,headless:true,args:['--disable-background-networking','--disable-sync','--no-default-browser-check','--no-first-run']});
 try{
  const sections=process.argv.slice(2);
  const tests=Object.entries({layouts,verifyUI,offlineUI}).filter(([k])=>!sections.length||sections.includes(k));
  const results=await Promise.allSettled(tests.map(([_,fn])=>fn(b)));
  for(const row of results)if(row.status==='rejected')log.issues.push(String(row.reason.stack));
 }finally{
  await b.close();log.filesha=hash(fs.readFileSync(path.join(out,'FrontierPhysics-Studio.html')));
  fs.writeFileSync(path.join(__dirname,'result.json'),JSON.stringify(log,null,2)+'\n');
  if(log.issues.length||log.networkFailures.length){console.log(JSON.stringify(log.issues));console.log(log.networkFailures);process.exitCode=1}else console.log('PASSED');
 }
})().catch(e=>{console.error(e);process.exitCode=1})
