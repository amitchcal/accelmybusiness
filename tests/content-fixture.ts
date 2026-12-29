import type {Brand,Input} from "../lib/content/model";
export const contentInput=(b:Brand,requestKey="60000000-0000-0000-0000-000000000001"):Input=>({brandId:b.id,brandHash:b.hash,requestKey,topic:"Fictional storefront setup",mode:"transcript",sourceRef:"Fictional recording A",segments:[
 {text:"The fictional storefront uses a product catalogue with 12 example items.",startSec:10,endSec:24},
 {text:"The sample checkout records an order only after a confirmation step.",startSec:30,endSec:45},
 {text:"The demo separates shipping details from billing details.",startSec:50,endSec:62},
 {text:"The fictional support team reviews the order status before replying.",startSec:70,endSec:84}
],bannedTerms:["magic trick"],authorized:true});
