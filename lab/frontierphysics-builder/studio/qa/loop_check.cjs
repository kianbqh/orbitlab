/* Drive the real, self-contained page. Only a loopback offline replay is allowed to start. */
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const fs=require('node:fs'),{pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'../../../../'),out=path.join(root,'output/FrontierPhysics-Studio.html');
const hosted=process.env.STUDIO_URL||'http://127.0.0.1:18765/',local=pathToFileURL(out).href;
const log={passed:[],issues:[],posts:[],digest:createHash('sha256').update(fs.readFileSync(out)).digest('hex')};
const pass=msg=>{log.passed.push(msg);console.log('OK',msg)};
async function open(b,url,size={width:1440,height:900}){
 const p=await b.newPage({viewport:size,acceptDownloads:true});
 p.setDefaultTimeout(6000);
 p.on('pageerror',e=>log.issues.push(e.stack));
 p.on('console',m=>{if(m.type()==='error')log.issues.push(m.text())});
 await p.route('**/*',r=>{
  const q=r.request();
  if(q.method()==='POST'){
   const body=q.postDataJSON();log.posts.push(body.mode);
   if(q.url()!==hosted+'api/start'||body.mode!=='loop_verify'||body.confirm){log.issues.push('Unexpected POST');return r.abort()}
  }
  if(!q.url().startsWith(hosted)&&!q.url().startsWith('file:')){log.issues.push('External request');return r.abort()}
  return r.continue()
 });
 await p.goto(url);await p.waitForSelector('#circuit');return p
}
const go=(p,a)=>p.locator(`button[data-act="${a}"]:visible`).first().click();
const type=(p)=>p.locator('#circuit').getAttribute('data-edge');
const count=async(p,n)=>assert.equal(await p.locator('.lp-segment').count(),n);
const dismiss=p=>go(p,'closeModal');
async function offline(b){
 const p=await open(b,local);
 assert.equal(await type(p),'return');
 await count(p,12);
 assert.equal(await p.locator('.ct-node').count(),6);
 for(const k of ['source','task','reference','solver','evaluation','expert']){
  await go(p,'circuit:'+k);
  assert.equal(await p.locator('.ct-node[aria-current]').getAttribute('data-place'),k);
  await go(p,'lp:tab:record');assert.ok((await p.locator('#lpBody').innerText()).trim().length>20);
 }
 assert.ok(await p.locator('.ct-node.ct-wait').count());
 await go(p,'lp:case:A');await count(p,6);assert.equal(await type(p),'start');
 assert.equal(await p.locator('.lp-red').count(),0);
 await p.keyboard.press('End');assert.equal(await type(p),'escalate');
 await go(p,'lp:case:B');assert.equal(await type(p),'return');
 await go(p,'lp:tab:record');
 const rec=await p.locator('.lp-raw pre').allTextContents();
 assert.equal(JSON.parse(rec[0]).route,'revise_task');
 assert.equal(JSON.parse(rec[2]).materials.inventory.observations.columns.length,3);
 const [dl]=await Promise.all([p.waitForEvent('download'),go(p,'lp:record')]);
 const receipt=fs.readFileSync(await dl.path(),'utf8');
 const copy=fs.readFileSync(path.resolve(__dirname,'../../loop/runs/001/B/r1/trace/audit.json'),'utf8');
 assert.deepEqual(JSON.parse(receipt),JSON.parse(copy));
 await go(p,'lp:tab:diff');
 assert.ok((await p.locator('#lpBody .lp-after .lp-fresh').innerText()).includes('SVal'));
 assert.equal(await p.locator('#lpBody .lp-change').count(),7);
 await go(p,'lp:expand');assert.equal(await p.locator('#modal .lp-change[open]').count(),7);
 await dismiss(p);await go(p,'lp:round:2');
 assert.equal(await type(p),'retry');await go(p,'lp:tab:record');
 const input=JSON.parse((await p.locator('.lp-raw pre').allTextContents())[2]);
 assert.deepEqual(Object.keys(input).sort(),['assignment','constraints','materials']);
 assert.ok(input.materials.inventory.observations.columns.includes('SVal'));
 await go(p,'lp:case:C');await count(p,10);
 assert.equal(await type(p),'resubmit');await go(p,'lp:tab:diff');
 assert.match(await p.locator('#lpBody').innerText(),/完全一致/);await go(p,'lp:round:2');
 assert.equal(await type(p),'retry');await go(p,'lp:next');assert.equal(await type(p),'merge');
 await go(p,'lp:next');assert.equal(await type(p),'escalate');
 assert.equal(await p.locator('.ct-wait').count(),1);
 await go(p,'lp:matrix');assert.equal(await p.locator('.lp-compare article').count(),3);
 await go(p,'lp:visit:B');assert.equal(await type(p),'return');
 await go(p,'help');assert.ok((await p.locator('#modal').innerText()).includes('10'));await dismiss(p);
 await go(p,'runner');assert.equal(await p.locator('[data-act="lr:confirm"]').count(),0);await dismiss(p);
 await go(p,'lp:play');assert.equal(await type(p),'start');await go(p,'lp:speed');await go(p,'lp:speed');
 await p.waitForFunction(()=>document.querySelector('#circuit').dataset.edge==='fork');
 await go(p,'lp:play');const pos=await p.locator('.lp-counter').innerText();await p.waitForTimeout(600);
 assert.equal(await p.locator('.lp-counter').innerText(),pos);
 await p.keyboard.press('Home');await p.keyboard.press('ArrowRight');assert.equal(await type(p),'fork');
 await go(p,'go:archive');await go(p,'archive:filter:loop');assert.equal(await p.locator('.frow').count(),75);
 await p.locator('#search').fill('loop/001/C/r2/trace/solver');assert.equal(await p.locator('.frow').count(),1);
 await p.locator('.fileOpen').click();assert.ok((await p.locator('#modal').innerText()).includes('gpt-6.3-astra'));await dismiss(p);
 await go(p,'go:loop');await go(p,'lang');assert.equal(await p.locator('html').getAttribute('lang'),'en');
 await p.goto(local+'#loop/B/delta/diff');await p.waitForSelector('#lpBody .lp-after');
 await p.locator('#lpBody .lp-change').nth(1).locator('summary').click();
 assert.ok(await p.locator('#lpBody .lp-after mark').count());
 const original=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../loop/runs/001/B/r1/delta.json'),'utf8'));
 assert.equal(await p.locator('#lpBody .lp-change').nth(1).locator('.lp-after p').textContent(),original[1].after);
 await p.goto(local+'#loop/C/back');await p.waitForSelector('#circuit[data-edge="resubmit"]');
 await p.goto(local+'#loop/B/retry');await p.waitForSelector('#circuit[data-edge="retry"]');
 await go(p,'circuit:reference');assert.match(await p.locator('#modal').innerText(),/treatment of repeated exposures/);
 await dismiss(p);
 await p.context().close();pass('Six interactive nodes, all three paths, 7 diffs, exact receipt, no prior inputs, player and 75 loop artifacts')
}
async function layout(b){
 const p=await open(b,local);
 await p.emulateMedia({reducedMotion:'reduce'});
 const dims=[[320,620],[360,740],[390,844],[440,920],[480,810],[650,800],[680,768],[681,900],[705,800],[768,1024],[830,730],[900,740],[901,790],[974,720],[1010,780],[1024,768],[1099,768],[1110,820],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
 const before=log.issues.length;
 for(const [width,height] of dims){
  await p.setViewportSize({width,height});
  for(const lang of ['zh-CN','en']){
   if(await p.locator('html').getAttribute('lang')!==lang)await go(p,'lang');
   const problems=await p.evaluate(()=>{
    const bad=[];
    for(const el of document.querySelectorAll('body,#header,.nav,#main,.lp-inner,.lp-top,.lp-tools,.lp-stage,.lp-board,.lp-info,.lp-toolbar,.ct-node,.lp-foot,.lp-controls,.lp-tabs,.lp-current,.lp-case,.lp-caption,.lp-cases,.lp-body')){
     if(!el.offsetWidth)continue;
     if(el.scrollWidth>el.clientWidth+2)bad.push([el.className||el.id,'width',el.scrollWidth,el.clientWidth]);
     if(el.matches('.ct-node,.lp-case,.lp-controls')&&el.scrollHeight>el.clientHeight+2)bad.push([el.className,'height',el.scrollHeight,el.clientHeight]);
    }
    return bad
   });
   if(problems.length)log.issues.push({width,height,lang,problems});
  }
 }
 await p.setViewportSize({width:375,height:810});await go(p,'circuit:reference');
 assert.ok(await p.locator('#modal').isVisible());await dismiss(p);
 await go(p,'lp:case:C');await go(p,'lp:tab:diff');await go(p,'lp:inspect');assert.ok((await p.locator('#modal').innerText()).includes('Identical'));await dismiss(p);
 await p.context().close();assert.equal(log.issues.length,before);pass('23 viewports in Chinese and English, reduced motion and phone detail dialogs')
}

async function verify(b){
 const p=await open(b,hosted);
 await p.waitForSelector('.network.connected');await go(p,'runner');await go(p,'lr:arm');
 assert.ok((await p.locator('#modal').innerText()).includes('179,571'));
 assert.equal(await p.locator('[data-act="lr:confirm"]').count(),1);await go(p,'lr:cancel');
 assert.equal(log.posts.length,0);await go(p,'lr:verify');
 await p.waitForFunction(()=>document.querySelector('#lpSession')?.innerText.includes('离线复核')&&!document.querySelector('#network.busy'),null,{timeout:55000});
 await go(p,'runner');const body=await p.locator('#lpRunState').innerText();assert.match(body,/37 条事件/);
 const [dl]=await Promise.all([p.waitForEvent('download'),go(p,'run:save')]);
 const r=JSON.parse(fs.readFileSync(await dl.path(),'utf8'));assert.equal(r.status,'done');assert.ok(!('nonce'in r));
 const recorded=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../loop/runs/001/events.json'),'utf8'));
 assert.deepEqual(r.result.loop_events,recorded);assert.equal(r.result.loop_summary.calls,10);
 await dismiss(p);await go(p,'lr:archive');await go(p,'lp:case:B');assert.equal(await type(p),'return');
 assert.deepEqual(log.posts,['loop_verify']);await p.context().close();pass('Real offline replay from server, all 37 events preserved, no live call')
}
async function all(){
 const b=await chromium.launch({executablePath:process.env.WALK_CHROME,headless:true,args:['--no-first-run','--disable-background-networking','--disable-sync']});
 try{
  const names=process.argv.slice(2);
  const checks=Object.entries({offline,layout,verify}).filter(([k])=>!names.length||names.includes(k));
  const tests=await Promise.allSettled(checks.map(([,fn])=>fn(b)));
  for(const t of tests)if(t.status==='rejected')log.issues.push(t.reason.stack);
 }finally{await b.close()}
 fs.writeFileSync(path.join(__dirname,'loop_result.json'),JSON.stringify(log,null,2)+'\n');
 if(log.issues.length){console.error(JSON.stringify(log.issues));process.exitCode=1}
 else console.log('PASS')
}
all().catch(e=>{console.error(e);process.exitCode=1});
