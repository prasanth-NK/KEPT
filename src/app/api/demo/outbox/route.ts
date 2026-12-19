import { NextResponse } from "next/server";
import { listOutbox } from "@/lib/email";

export const dynamic = "force-dynamic";

export async function GET() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const emails = await listOutbox(50);
  return NextResponse.json({ emails });
}
