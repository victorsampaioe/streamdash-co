import {createFileRoute} from "@tanstack/react-router";

export const Route=createFileRoute("/api/public/edge-dns/targets")({
  server:{handlers:{GET:async({request})=>{
    const {authorizeCloudflareDnsBridge}=await import("@/lib/cloudflare-dns-bridge.server");
    const {verifyRegionSignature}=await import("@/lib/region-auth.server");
    const {verifyCloudflareEdgeSignature}=await import("@/lib/region-cloudflare-auth.server");
    const signature="dns-targets";
    const verified=await authorizeCloudflareDnsBridge(request)
      ||verifyRegionSignature(signature,request.headers.get("x-signature"))
      ||await verifyCloudflareEdgeSignature(signature,request.headers.get("x-cf-signature"));
    if(!verified)return Response.json({error:"unauthorized"},{status:401});
    return Response.json({ok:true,targets:[],count:0},{headers:{"cache-control":"no-store"}});
  }}}
});
