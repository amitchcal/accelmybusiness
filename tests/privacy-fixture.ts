export const rawCsv='Customer Name,Mobile,Email,Account Number,UPI,PAN,Notes\r\n"Fictional Mira",9876543210,mira@example.test,123456789012,mira@bank,ABCDE1234F,"Fictional Mira asked about price, ₹100"\r\n"fictional mira",9999999999,mira2@example.test,123456789013,mira2@bank,ABCDE1235F,"line one\nline ""two"""';
export const sensitive=["Fictional Mira","fictional mira","9876543210","9999999999","mira@example.test","mira2@example.test","123456789012","123456789013","mira@bank","mira2@bank","ABCDE1234F","ABCDE1235F"];
// Fictional test-only key, NOT a deployable secret.
export const testPrivacyKey=Buffer.alloc(32,0x42);
