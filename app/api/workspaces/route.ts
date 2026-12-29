import { workspaceSession } from "@/lib/supabase/server";
import { workspaceRequest } from "@/lib/workspaces/http";
export const dynamic="force-dynamic";
export async function GET(req:Request){return workspaceRequest(req,await workspaceSession());}
