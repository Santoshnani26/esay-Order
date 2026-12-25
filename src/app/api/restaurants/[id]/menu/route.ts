import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { CommerceError, getMenu } from "@/lib/commerce";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const url = new URL(req.url);
    const onlySafe = url.searchParams.get("only_safe") === "true";
    const result = await getMenu(user, id, { only_safe: onlySafe });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof CommerceError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load menu" }, { status: 500 });
  }
}
