import { describe, expect, it } from "vitest";
import { extractHostname, registrationDomain, parseDomainExpiry, domainExpiryLabel,
  describeNetwork, draftCommunications, normalizeSupplier, SUPPLIERS, workflowStatus } from "./operational-intelligence-core";

describe("domain intelligence",()=>{
  it("uses only validated public hostnames",()=>{
    expect(extractHostname("https://Painel.Exemplo.com.br:443/live")).toBe("painel.exemplo.com.br");
    expect(extractHostname("http://127.0.0.1:8080/")).toBeNull();
    expect(extractHostname("http://localhost")).toBeNull();
    expect(extractHostname("http://user:pass@example.com")).toBeNull();
    expect(extractHostname("not a domain")).toBeNull();
    expect(registrationDomain("painel.exemplo.com.br")).toBe("exemplo.com.br");
  });
  it("never fabricates RDAP expiration",()=>{
    expect(parseDomainExpiry([{eventAction:"registration",eventDate:"2021-03-01T00:00:00Z"}])).toBeNull();
    expect(parseDomainExpiry([{eventAction:"expiration",eventDate:"2027-03-01T00:00:00Z"}])).toBe("2027-03-01T00:00:00.000Z");
    expect(domainExpiryLabel(null)).toContain("indisponível");
  });
});
describe("network correlation",()=>{
  it("never mislabels two outages as BGP evidence",()=>{
    const now=Date.parse("2026-11-23T12:00:00Z");
    const s={id:"1",name:"A",host:"example.com",current_status:"down",dns_status:"offline",ssl_days_remaining:null,last_checked_at:new Date(now-60000).toISOString(),monitoring_paused:false};
    const v=describeNetwork([s,{...s,id:"2",name:"B"}],now);
    expect(v.affectedServers).toBe(2);
    expect(v.independentBGPConfirmed).toBe(false);
    expect(v.explanation).toContain("não comprova");
  });
});
describe("human-reviewed incident communication",()=>{
  const incident={id:"1",server_id:"server",started_at:"2026-11-23T09:00:00Z",ended_at:null,incident_type:"dns",reason:null};
  it("never claims recovery until it has an end timestamp",()=>{
    expect(draftCommunications(incident,"Painel").whatsapp).toContain("Ainda não há previsão");
    expect(workflowStatus(incident).automaticallySent).toBe(false);
    expect(draftCommunications({...incident,ended_at:"2026-11-23T10:00:00Z"},"Painel").whatsapp).toContain("foi encerrada");
  });
  it("removes newlines and markup from names",()=>{
    const out=draftCommunications(incident,"DNS\n<script>problema</script>");
    expect(out.whatsapp).not.toContain("<script>");
    expect(out.whatsapp).not.toContain("\n<script>");
  });
});
describe("official supplier status",()=>{
  it("labels unavailable data as unknown",()=>{
    const v=normalizeSupplier({},SUPPLIERS[0],"2026-11-23T12:00:00Z");
    expect(v.indicator).toBe("unknown");
    expect(v.available).toBe(false);
  });
});
