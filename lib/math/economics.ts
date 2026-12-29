/** INR inputs, percent values 0..100; output money rounded to paise for display. */
export interface EconomicsInput {
  aov: number; grossMarginPct: number; fulfillmentCost: number; desiredProfit: number;
  closeRatePct: number; monthlyAdSpend: number; monthlyRevenue: number; acquiredCustomers: number;
  gatewayFeePct: number; expectedRtoCost: number; customerLifetimeGrossProfit?: number;
  gstPct?: number;
}
const money = (n:number) => Math.round((n + Number.EPSILON) * 100) / 100;
function nonnegative(name:string,n:number) {
  if (!Number.isFinite(n)||n<0) throw new RangeError(name+" must be finite and nonnegative");
}
function percent(name:string,n:number) {nonnegative(name,n);if(n>100)throw new RangeError(name+" must be 0–100");}
export function calculateEconomics(x:EconomicsInput) {
  const gst=x.gstPct??18;
  for(const k of ["aov","fulfillmentCost","desiredProfit","monthlyAdSpend","monthlyRevenue","acquiredCustomers","expectedRtoCost"] as const) nonnegative(k,x[k]);
  if(!Number.isInteger(x.acquiredCustomers))throw new RangeError("acquiredCustomers must be an integer");
  percent("grossMarginPct",x.grossMarginPct);percent("closeRatePct",x.closeRatePct);percent("gatewayFeePct",x.gatewayFeePct);percent("gstPct",gst);
  if(x.customerLifetimeGrossProfit!==undefined)nonnegative("customerLifetimeGrossProfit",x.customerLifetimeGrossProfit);
  const adSpendInclGst=x.monthlyAdSpend*(1+gst/100);
  const maxContribution=x.aov*x.grossMarginPct/100-x.fulfillmentCost-x.desiredProfit-x.aov*x.gatewayFeePct/100-x.expectedRtoCost;
  const mac=Math.max(0,maxContribution);
  const realCpa=x.acquiredCustomers>0?adSpendInclGst/x.acquiredCustomers:null;
  return {adSpendInclGst:money(adSpendInclGst),mac:money(mac),maxNetMediaCpa:money(mac/(1+gst/100)),
    maxLeadCost:money(mac*x.closeRatePct/100/(1+gst/100)),
    breakEvenRoas:x.grossMarginPct>0?100/x.grossMarginPct:null,
    realCostPerCustomer:realCpa===null?null:money(realCpa),
    mer:adSpendInclGst>0?x.monthlyRevenue/adSpendInclGst:null,
    ltvCac:realCpa!==null&&realCpa>0&&x.customerLifetimeGrossProfit!==undefined?x.customerLifetimeGrossProfit/realCpa:null,
    cpaExceedsMac:realCpa===null?null:realCpa>mac,offerUnprofitable:maxContribution<0};
}
export function projectedAov(base:number,bump:number,bumpTakeRatePct:number,upsell:number,upsellTakeRatePct:number){
  nonnegative("base",base);nonnegative("bump",bump);nonnegative("upsell",upsell);
  percent("bumpTakeRatePct",bumpTakeRatePct);percent("upsellTakeRatePct",upsellTakeRatePct);
  return money(base+bump*bumpTakeRatePct/100+upsell*upsellTakeRatePct/100);
}
export function emi(principal:number,annualRatePct:number,months:number){
  nonnegative("principal",principal);nonnegative("annualRatePct",annualRatePct);
  if(!Number.isInteger(months)||months<=0)throw new RangeError("months must be a positive integer");
  const r=annualRatePct/1200;return money(r===0?principal/months:principal*r/(-Math.expm1(-months*Math.log1p(r))));
}
