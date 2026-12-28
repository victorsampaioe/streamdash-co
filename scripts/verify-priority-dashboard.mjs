// Verify the real shared React dashboard at phone and desktop widths in Chromium.
import { mkdirSync,writeFileSync } from "node:fs";
const url="http://127.0.0.1:4173/test/priority-dashboard.html";
const debug="http://127.0.0.1:9222";
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const target=await fetch(debug+"/json/new?"+encodeURIComponent("about:blank"),{method:"PUT"}).then(r=>r.json());
const ws=new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
let seq=0; const pending=new Map();
ws.addEventListener("message",e=>{let msg;try{msg=JSON.parse(e.data)}catch{return}const entry=pending.get(msg.id);if(entry){pending.delete(msg.id);if(msg.error)entry.reject(new Error(JSON.stringify(msg.error)));else entry.resolve(msg.result);}});
const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
const evaluate=async expression=>(await call("Runtime.evaluate",{expression,returnByValue:true})).result?.value;
try {
  await call("Runtime.enable");await call("Page.enable");
  mkdirSync("artifacts/priority-dashboard",{recursive:true});
  for (const [name,width,height] of [["mobile-small",320,700],["mobile",390,844],["desktop",1440,900]]) {
    await call("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
    await call("Page.navigate",{url});
    let result;
    for(let i=0;i<100;i++){
      await sleep(150);
      result=await evaluate(`(()=>{const a=document.querySelector('[data-testid="dashboard-activation"]'),b=document.querySelector('[data-testid="dashboard-banner"]'),g=[...document.querySelectorAll('[data-testid="dashboard-gallery-card"]')];if(!a||!b||g.length!==4)return null;for(const img of document.querySelectorAll('.smpd-gallery img'))img.loading='eager';return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,activation:a.getAttribute('href'),banner:b.getAttribute('href'),activationTop:a.getBoundingClientRect().top,activationBottom:a.getBoundingClientRect().bottom,bannerTop:b.getBoundingClientRect().top,bannerBottom:b.getBoundingClientRect().bottom,photos:g.filter(x=>x.querySelector('img').naturalWidth>0).length}})()`);
      if(result?.photos===4)break;
    }
    if(!result)throw new Error(name+": dashboard could not render");
    if(result.scrollWidth>width||result.activation!=="/app/ativacao-aplicativos"||result.banner!=="/vitrine-banner"||result.bannerBottom>height||result.photos!==4)throw new Error(name+": "+JSON.stringify(result));
    if(width<660&&result.bannerTop<result.activationBottom-1)throw new Error("Mobile priorities must be stacked.");
    if(width>660&&Math.abs(result.bannerTop-result.activationTop)>1)throw new Error("Desktop priorities must align.");
    const shot=await call("Page.captureScreenshot",{format:"jpeg",quality:85,captureBeyondViewport:false});
    writeFileSync("artifacts/priority-dashboard/"+name+".jpg",Buffer.from(shot.data,"base64"));
    console.log("DASHBOARD_"+name.toUpperCase()+"="+JSON.stringify(result));
    // One compact mobile screenshot is recorded for visual QA of this non-user fixture.
    if(name==="mobile") { const preview=await call("Page.captureScreenshot",{format:"jpeg",quality:65,captureBeyondViewport:false});console.log("DASHBOARD_MOBILE_PREVIEW="+preview.data); }
  }
  console.log("DASHBOARD_RESPONSIVE_VERIFIED=true");
}finally{ws.close();}
