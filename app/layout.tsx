import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title:"AccelMyBusiness | Agency OS", description:"Agency operating system foundation. No live client data." };
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="en"><body>{children}</body></html>;
}
