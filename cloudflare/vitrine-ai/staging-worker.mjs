import {handleVideoLab} from "./video-lab.mjs";
// Private staging ingress; production /generate stays on the existing Worker.
import worker from "./worker.js";
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(url.origin!=="https://staging.streammonitor.site"||!url.pathname.startsWith("/native/"))return new Response(null,{status:404});
 if(request.method==="POST"&&(request.headers.get("origin")!==url.origin||request.headers.get("sec-fetch-site")==="cross-site"))return Response.json({error:"origin_denied"},{status:403});
 if(url.pathname==="/native/video-lab"||url.pathname.startsWith("/native/video-lab/")){try{return await handleVideoLab(request,env,url);}catch{return Response.json({error:"video_lab_unavailable"},{status:503});}}
 return worker.fetch(request,env);
}};
