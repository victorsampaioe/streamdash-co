// Real Chromium check of the shared onboarding visual and optional contact disclosure.
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
const url="http://127.0.0.1:4173/test/welcome-demo.html",debug="http://127.0.0.1:9222";
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const target=await fetch(debug+"/json/new?"+encodeURIComponent("about:blank"),{method:"PUT"}).then(r=>r.json());
const ws=new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
let seq=0;const pending=new Map();
ws.addEventListener("message",e=>{let msg;try{msg=JSON.parse(e.data)}catch{return}const entry=pending.get(msg.id);if(entry){pending.delete(msg.id);if(msg.error)entry.reject(new Error(JSON.stringify(msg.error)));else entry.resolve(msg.result);}});
const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
const evaluate=async expression=>(await call("Runtime.evaluate",{expression,returnByValue:true})).result?.value;
try{
  // The registration redirect must go to the demo, not a contact form.
  const auth=readFileSync("src/lib/backend/selected/auth-page.tsx","utf8");
  const signup=auth.slice(auth.indexOf("async function handleSignUp"),auth.indexOf("async function suggestUsername"));
  if(!signup.includes('navigate({ to: "/app", replace: true })')||signup.includes('navigate({ to: "/app/whatsapp"'))throw Error("Signup no longer opens the dashboard demonstration");
  const shell=readFileSync("src/components/app-shell.tsx","utf8");
  if(!shell.includes("if(offer?.eligible===true)return <WelcomeOffer/>")||shell.includes("WelcomeSignupStep"))throw Error("WhatsApp must never gate the demo");
  const offer=readFileSync("src/components/subscription/welcome-offer.tsx","utf8");
  if(!offer.includes("onPayPix={payWithPix}")||!offer.includes("<WelcomeOptionalWhatsApp")||!offer.includes("<PublicActivationCatalog demo compact/>")||!offer.includes("<WelcomeArtDemo"))throw Error("Welcome offer missing full demo");
  await call("Runtime.enable");await call("Page.enable");mkdirSync("artifacts/welcome-demo",{recursive:true});
  for(const [label,width,height] of [["mobile-small",320,700],["mobile",390,844],["desktop",1440,900]]){
    await call("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
    await call("Page.navigate",{url});
    let result;
    for(let i=0;i<80;i++){
      await sleep(120);
      result=await evaluate(`(()=>{const a=document.querySelector('[data-testid="welcome-demo-activation"]'),b=document.querySelector('[data-testid="welcome-demo-banners"]'),w=document.querySelector('[data-testid="welcome-optional-whatsapp"]'),button=w?.querySelector('button'),pix=document.querySelector('[data-testid="welcome-pix-cta"]');if(!a||!b||!w||!button||!pix)return null;return {pixTop:pix.getBoundingClientRect().top,pixBottom:pix.getBoundingClientRect().bottom,pixText:pix.textContent,pixBefore:pix.compareDocumentPosition(a)&Node.DOCUMENT_POSITION_FOLLOWING,width:innerWidth,scrollWidth:document.documentElement.scrollWidth,a:a.getAttribute("href"),b:b.getAttribute("href"),aTop:a.getBoundingClientRect().top,aBottom:a.getBoundingClientRect().bottom,bTop:b.getBoundingClientRect().top,bBottom:b.getBoundingClientRect().bottom,wTop:w.getBoundingClientRect().top,optional:w.textContent.includes("É opcional"),expanded:button.getAttribute("aria-expanded"),form:!!document.querySelector('[data-testid="connection-fixture"]'),posters:[...b.querySelectorAll("img")].every(i=>i.naturalWidth>0)}})()`);
      if(result?.posters)break;
    }
    if(!result||result.scrollWidth>width||result.a!=="#ativacao"||result.b!=="#vitrines"||result.pixBottom>height||result.pixBottom>result.aTop||!result.pixBefore||!result.pixText.includes("Pagar com Pix")||!result.optional||result.expanded!=="false"||result.form||!result.posters)throw Error(label+": "+JSON.stringify(result));
    if(width<700&&result.bTop<result.aBottom-1)throw Error("Mobile demo cards must stack");
    if(width>=700&&Math.abs(result.aTop-result.bTop)>1)throw Error("Desktop demo cards must align");
    const shot=await call("Page.captureScreenshot",{format:"jpeg",quality:82,captureBeyondViewport:false});
    writeFileSync("artifacts/welcome-demo/"+label+".jpg",Buffer.from(shot.data,"base64"));
    await evaluate(`document.querySelector('[data-testid="welcome-pix-cta"]').click()`);
    if(!await evaluate(`document.getElementById("fixture-pix-status").textContent.includes("Pix solicitado")`))throw Error("The first-screen Pix button does not invoke checkout");
    await evaluate(`document.querySelector('[data-testid="welcome-optional-whatsapp"] button').click()`);
    await sleep(100);
    if(!await evaluate(`!!document.querySelector('[data-testid="connection-fixture"]')&&document.querySelector('[data-testid="welcome-optional-whatsapp"] button').getAttribute("aria-expanded")==="true"`))throw Error("Optional WhatsApp cannot be opened");
    await evaluate(`document.querySelector('[data-testid="connection-fixture"] button').click()`);await sleep(100);
    if(!await evaluate(`!document.querySelector('[data-testid="connection-fixture"]')&&!!document.querySelector('[data-testid="welcome-demo-activation"]')&&!!document.querySelector('[data-testid="welcome-demo-banners"]')`))throw Error("Skipping WhatsApp must preserve the demo");
    console.log("WELCOME_DEMO_"+label.toUpperCase()+"="+JSON.stringify(result));
    if(label==="mobile")console.log("WELCOME_MOBILE_PREVIEW="+shot.data);
  }
  console.log("WELCOME_ONBOARDING_VERIFIED=true");
}finally{ws.close();}
