// Exercise an actual downloaded spec against the same fixture before/after a CSS fix.
const {chromium, expect}=require('@playwright/test');
const {once}=require('node:events');
const {spawn}=require('node:child_process');
const fs=require('node:fs');
const http=require('node:http');
const demo=require('../serve.cjs').listen(0,'127.0.0.1');
let fixed=false;
const fixture=http.createServer((req,res)=>{
  res.setHeader('Content-Type','text/html');
  res.end('<!doctype html><div class="username" style="width:130px;'+
    (fixed?'overflow-wrap:anywhere':'white-space:nowrap')+'">Alex</div>');
}).listen(0,'127.0.0.1');

async function run(){
  const dir=fs.mkdtempSync('dist/regression-');
  const spec=dir+'/case.spec.cjs';
  const browser=await chromium.launch({channel:'chromium'});
  try {
    const page=await browser.newPage();
    page.setDefaultTimeout(5000);
    await page.goto('http://127.0.0.1:'+demo.address().port+'/demo/');
    await page.click('#ud-launch');
    await page.locator('#all').click();
    await page.locator('#all').click();
    await page.check('#username');
    await page.click('#run');
    await page.locator('.issue').first().waitFor();
    for (const format of ['json','md','spec']) {
      const promise=page.waitForEvent('download');
      await page.click('#'+format);
      const file=await promise;
      if(format==='spec') await file.saveAs(spec);
      else expect(fs.readFileSync(await file.path(),'utf8')).toContain('username');
    }
  } finally {await browser.close();}
  fs.writeFileSync(dir+'/playwright.config.cjs',"module.exports={use:{channel:'chromium'}}");
  for(fixed of [false,true]){
    const child=spawn(process.execPath,[require.resolve('@playwright/test/cli'),'test','--config',dir+'/playwright.config.cjs'],{
      env:{...process.env,UI_ORIGIN:'http://127.0.0.1:'+fixture.address().port}
    });
    let log='';
    for(const stream of [child.stdout,child.stderr]) stream.on('data',buf=>log+=buf);
    const [exit]=await once(child,'close');
    expect(exit,log).toBe(fixed?0:1);
    if(!fixed) expect(log).toContain('textOverflow');
  }
  console.log('PASS · Markdown, JSON, Playwright export and red/green regression');
}
fs.mkdirSync('dist',{recursive:true});
run().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>{demo.close();fixture.close();});
