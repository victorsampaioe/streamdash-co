import {OAuthAuthorizationServer,OAuthResourceServer,AuthorizationError,insufficientScope} from "@cloudflare/workers-oauth-provider";
import {nativeConsent,eligible,pilotAccountStatus} from "./consent.mjs";
import {handlePilotMcp} from "./mcp-resource.mjs";
const ORIGIN="https://staging.streammonitor.site";
const ISSUER=ORIGIN+"/oauth-pilot";
const RESOURCE=ORIGIN+"/mcp-pilot";
const provider=new OAuthAuthorizationServer({issuer:ISSUER,resources:[RESOURCE],scopesSupported:["mcp:read","mcp:write"],accessTokenTTL:300,refreshTokenTTL:600,clientIdMetadataDocumentEnabled:false,clientRegistrationEndpoint:"/oauth-pilot/register"});
const protectedResource=new OAuthResourceServer({
 resourceMetadata:{resource:RESOURCE,authorization_servers:[ISSUER]},
 requiredScopes:["mcp:read"],
 validateToken:(env)=>async(resource,token)=>{
  const result=await provider.validateToken(resource,token,env);
  if(resource!==RESOURCE||!result?.props?.userId||result.userId!==result.props.userId||!await eligible(env,result.props.userId))return null;
  return result;
 },
 handler:{fetch(request,env,ctx){
  if(!ctx.auth.scope.includes("mcp:read"))return insufficientScope(ctx.auth,["mcp:read"]);
  return handlePilotMcp(request,env,ctx);
 }}
});
export default {
 async fetch(request,env,ctx){
  // Explicit deployment gate. Do not expose production or legacy OAuth here.
  if(env.MIGRATION_OAUTH_PILOT!=="true"||!env.OAUTH_KV||!env.CORE||!env.MIGRATION_DB)return new Response("OAuth em homologação fechada.",{status:503,headers:{"Cache-Control":"no-store"}});
  const u=new URL(request.url);
  if(u.origin!==ORIGIN)return new Response("Not found",{status:404});
  try{
   if(u.pathname==="/oauth-pilot/account")return await pilotAccountStatus(request,env);
   if(u.pathname==="/oauth-pilot/authorize")return await nativeConsent(request,env,provider.getOAuthApi(env));
   if(u.pathname==="/mcp-pilot"||u.pathname==="/.well-known/oauth-protected-resource/mcp-pilot")return await protectedResource.fetch(request,env,ctx);
   if(u.pathname.startsWith("/oauth-pilot/")||u.pathname==="/.well-known/oauth-authorization-server/oauth-pilot")return await provider.fetch(request,env,ctx);
   return new Response("Not found",{status:404});
  }catch(e){
   if(e instanceof AuthorizationError&&e.redirectTo)return Response.redirect(e.redirectTo,302);
   return new Response("Não foi possível concluir a autorização.",{status:e instanceof AuthorizationError?400:503,headers:{"Cache-Control":"no-store"}});
  }
 }
};
