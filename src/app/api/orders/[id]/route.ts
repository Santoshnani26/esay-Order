import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { cancelOrder, CommerceError, trackOrder } from "@/lib/commerce";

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
    const order = await trackOrder(user, id);
    return NextResponse.json({ order });
  } catch (err) {
    if (err instanceof CommerceError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to track order" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const order = await cancelOrder(user, id);
    return NextResponse.json({ order });
  } catch (err) {
    if (err instanceof CommerceError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to cancel order" }, { status: 500 });
  }
}
