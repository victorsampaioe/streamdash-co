import {OAuthAuthorizationServer,AuthorizationError} from "@cloudflare/workers-oauth-provider";
import {nativeConsent,eligible} from "./consent.mjs";
const ISSUER="https://staging.streammonitor.site/oauth-pilot";
const RESOURCE="https://staging.streammonitor.site/mcp-pilot";
const provider=new OAuthAuthorizationServer({issuer:ISSUER,resources:[RESOURCE],scopesSupported:["mcp:read"],refreshTokenTTL:0,clientIdMetadataDocumentEnabled:false});
export default {
 async fetch(request,env,ctx){
  // Never accept live traffic or issue pilot grants before a protected resource
  // has been independently configured, tested, and explicitly enabled.
  if(env.MIGRATION_OAUTH_PILOT!=="true"||!env.OAUTH_KV||!env.CORE||!env.MIGRATION_DB||!env.MCP_PILOT_RESOURCE)return new Response("OAuth em homologação fechada.",{status:503});
  const u=new URL(request.url);
  if(u.origin!=="https://staging.streammonitor.site")return new Response("Not found",{status:404});
  try{
   if(u.pathname==="/oauth-pilot/authorize")return await nativeConsent(request,env,provider.getOAuthApi(env));
   return await provider.fetch(request,env,ctx);
  }catch(e){
   if(e instanceof AuthorizationError&&e.redirectTo)return Response.redirect(e.redirectTo,302);
   return new Response("Não foi possível concluir a autorização.",{status:e instanceof AuthorizationError?400:503,headers:{"Cache-Control":"no-store"}});
  }
 }
};
export async function validatePilotGrant(resource,token,env){
 if(env.MIGRATION_OAUTH_PILOT!=="true"||resource!==RESOURCE)return null;
 const result=await provider.validateToken(resource,token,env);
 // The protected MCP Worker must recheck paid eligibility on every tool call.
 if(!result?.props?.userId||!await eligible(env,result.props.userId))return null;
 return result;
}
