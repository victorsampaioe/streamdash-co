import {describe,it,expect} from "vitest";
import {activationReceiptText,activationExpiryLabel,activationRequestedLabel} from "./activation-receipt";
describe("activation receipt",()=>{
 const item={appName:"FunPlay",mac:"04:CB:01:CC:4C:42",createdAt:Date.parse("2026-11-30T15:48:02Z"),expiresAt:"2027-11-30",status:"activated"};
 it("copies confirmed license information with actual date and Fortaleza time",()=>{
  const text=activationReceiptText(item);
  expect(text).toContain("Aplicativo ativado com sucesso!");
  expect(text).toContain("App ativado: FunPlay");
  expect(text).toContain("MAC: "+item.mac);
  expect(text).toContain("30/11/2026");
  expect(text).toContain("12:48:02");
  expect(text).toContain("Data de expiração: 30/11/2027");
 });
 it("never invents expiration from request date or payment expiration",()=>{
  expect(activationReceiptText({...item,expiresAt:null})).toContain("Não informada pelo fornecedor");
  expect(activationExpiryLabel("31/02/2027")).toBe("Não informada pelo fornecedor");
  expect(activationExpiryLabel("30/11/2027 15:00")).toBe("30/11/2027");
  expect(activationExpiryLabel("2027-11-30T00:00:00Z")).toBe("30/11/2027");
 });
 it("does not issue a success receipt for unconfirmed orders",()=>{
  for(const status of ["submitted","awaiting_payment","failed","incorrect","refunded"])expect(activationReceiptText({...item,status})).toBeNull();
 });
});
