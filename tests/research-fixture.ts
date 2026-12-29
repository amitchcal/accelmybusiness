// Entirely fictional and deliberately illustrative: no real reviews or market claims.
export const ads=[
 "Fictional Alpha | https://alpha.example.test/ad | Fast setup, reliable support.",
 "Fictional Beta | https://beta.example.test/ad | Quick setup, responsive support and transparent pricing.",
 "Fictional Gamma | https://gamma.example.test/ad | Simple setup for new teams."
].join("\n");
export const reviews=Array.from({length:30},(_,i)=>{
 const issuer=i%2?"Fictional Review A":"Fictional Review B",host=i%2?"review-a.example.test":"review-b.example.org";
 const quote=i<12?"I wish the generic package could be tailored to my needs.":i<21?"I struggled with poor support and slow response.":"I want clear pricing and an affordable option.";
 return issuer+" | https://"+host+"/review/"+i+" | "+quote+" Fictional example "+i+".";
}).join("\n");
export const sources="Fictional Independent A | https://independent-a.example.org/check | The fictional test supports this claim.\nFictional Independent B | https://independent-b.example.net/check | A separate fictional test supports this claim.";
export const input={ads,reviews,sources,privacyReviewed:true};
