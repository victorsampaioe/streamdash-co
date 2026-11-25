import {describe,it,expect} from "vitest";
import {dnsEvidenceCsv} from "./dns-evidence-export";
const row={server_id:"test",name:'=HYPERLINK("test")',total:4,downs:1,ups:2,earliest_ms:1795580000000,latest_ms:1795580100000};
describe("DNS evidence",()=>{it("quotes user controlled formulas and preserves exact measured counts",()=>{const csv=dnsEvidenceCsv(row,"2026-11-25 11:00:00",new Date("2026-11-25T11:15:00Z"));expect(csv).toContain('"\'=HYPERLINK(""test"")"');expect(csv).toContain('"Total de medições";"4"');expect(csv).toContain('"Falhas DNS";"1"');expect(csv).toContain('"Outros estados";"1"');expect(csv).toContain("não comprova reprodução audiovisual")})});
