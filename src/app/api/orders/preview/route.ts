import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { CommerceError, previewOrder } from "@/lib/commerce";

export async function POST(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const preview = await previewOrder(user);
    return NextResponse.json(preview);
  } catch (err) {
    if (err instanceof CommerceError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to preview order" }, { status: 500 });
  }
}
