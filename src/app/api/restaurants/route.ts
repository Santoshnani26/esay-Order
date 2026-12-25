import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { CommerceError, searchRestaurants } from "@/lib/commerce";

export async function GET(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const url = new URL(req.url);
    const sp = url.searchParams;
    const result = await searchRestaurants(user, {
      city: sp.get("city") ?? undefined,
      cuisine: sp.get("cuisine") ?? undefined,
      query: sp.get("query") ?? undefined,
      max_price: sp.get("max_price") ? Number(sp.get("max_price")) : undefined,
      min_rating: sp.get("min_rating") ? Number(sp.get("min_rating")) : undefined,
      max_eta_minutes: sp.get("max_eta_minutes") ? Number(sp.get("max_eta_minutes")) : undefined,
      open_only: sp.get("open_only") === "false" ? false : true,
      limit: sp.get("limit") ? Number(sp.get("limit")) : 10,
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof CommerceError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to search restaurants" }, { status: 500 });
  }
}
