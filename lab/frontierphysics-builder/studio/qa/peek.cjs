const path=require('path'),{pathToFileURL}=require('url'),{ chromium }=require('playwright');
const landing=process.env.STUDIO_URL || pathToFileURL(path.resolve(__dirname,'../../../../output/FrontierPhysics-Studio.html')).href;
(async()=>{
 const b=await chromium.launch({executablePath:process.env.WALK_CHROME,headless:true,args:['--disable-background-networking','--no-first-run','--no-default-browser-check','--disable-sync']});
 try{
 const page=await b.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
 page.on('pageerror',err=>console.error(err));page.on('console',msg=>{if(msg.type()==='error')console.log(msg.text())});
 await page.goto(landing);await page.waitForTimeout(450);
 for(const entry of process.argv.slice(2)){
  let [name,w,h,...acts]=entry.split(',');
  await page.setViewportSize({width:+w,height:+h});
  for(const a of acts){
   if(a==='reload')await page.reload();
   else if(a.startsWith('@'))await page.evaluate(y=>document.querySelector('.scrollpage,.detail-scroll').scrollTo(0,y),+a.slice(1));
   else if(a.startsWith('~'))await page.waitForTimeout(+a.slice(1));
   else await page.locator('button[data-act="'+a+'"]:visible').first().click({timeout:3000});
  }
  await page.waitForTimeout(550);await page.screenshot({path:path.join(__dirname,name+'.png')});
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
