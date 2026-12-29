import { describe,it,expect } from "vitest";
import { calculateEconomics,projectedAov,emi } from "../lib/math/economics";
const sample={aov:2000,grossMarginPct:50,fulfillmentCost:100,desiredProfit:200,closeRatePct:10,monthlyAdSpend:10000,monthlyRevenue:40000,acquiredCustomers:20,gatewayFeePct:2,expectedRtoCost:60,customerLifetimeGrossProfit:1800};
describe("deterministic economics",()=>{
 it("calculates GST, contribution, breakeven, CPA, MER and LTV:CAC",()=>{const x=calculateEconomics(sample);expect(x.adSpendInclGst).toBe(11800);expect(x.mac).toBe(600);expect(x.breakEvenRoas).toBe(2);expect(x.realCostPerCustomer).toBe(590);expect(x.mer).toBeCloseTo(40000/11800);expect(x.ltvCac).toBeCloseTo(1800/590);expect(x.cpaExceedsMac).toBe(false);});
 it("flags CPA beyond allowable cost",()=>expect(calculateEconomics({...sample,acquiredCustomers:10}).cpaExceedsMac).toBe(true));
 it("handles zero denominators without fabricated ratios",()=>{const x=calculateEconomics({...sample,grossMarginPct:0,acquiredCustomers:0,monthlyAdSpend:0});expect(x.breakEvenRoas).toBeNull();expect(x.mer).toBeNull();expect(x.realCostPerCustomer).toBeNull();expect(x.ltvCac).toBeNull();expect(x.offerUnprofitable).toBe(true);});
 it("rejects invalid inputs",()=>{expect(()=>calculateEconomics({...sample,closeRatePct:101})).toThrow();expect(()=>calculateEconomics({...sample,aov:NaN})).toThrow();expect(()=>calculateEconomics({...sample,acquiredCustomers:1.5})).toThrow();});
 it("calculates weighted AOV",()=>expect(projectedAov(1000,200,25,500,10)).toBe(1100));
 it("calculates EMI and interest-free case",()=>{expect(emi(100000,12,12)).toBe(8884.88);expect(emi(12000,0,12)).toBe(1000);expect(()=>emi(1000,12,0)).toThrow();});
});
