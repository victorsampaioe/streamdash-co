/** Explicit deployment boundary for old MCP issuer; not an OAuth replacement. */
export function legacyMcpBlocked(path:string,mode:string):boolean{
 if(mode!=="cloudflare")return false;
 const p=path.replace(/\/+$/,"")||"/";
 return p==="/mcp"||p.startsWith("/mcp/")||p==="/.mcp"||p.startsWith("/.mcp/")||p==="/.well-known/oauth-protected-resource"||p.startsWith("/.well-known/oauth-protected-resource/");
}
export function legacyMcpUnavailable(){return Response.json({error:"temporarily_unavailable",error_description:"MCP nativo ainda em validação."},{status:503,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer"}});}
