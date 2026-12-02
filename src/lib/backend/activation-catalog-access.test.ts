import {describe,expect,it} from "vitest";
import {projectDashboardCatalog,demoAccess} from "./selected/activation-catalog-access.cloudflare";
describe("cloudflare activation catalog access",()=>{
 it("keeps only active rows with an admin-defined price",()=>{
  expect(projectDashboardCatalog([
   {name:"A",module:null,sale_price_cents:2500,is_active:1},
   {name:"B",module:null,sale_price_cents:null,is_active:1},
   {name:"C",module:null,sale_price_cents:2500,is_active:0},
  ])).toEqual([{name:"A",module:null,logoUrl:null,priceCents:2500}]);
 });
 it("never unlocks demo activation without a migrated entitlement",async()=>{
  await expect(demoAccess()).rejects.toThrow();
 });
});
