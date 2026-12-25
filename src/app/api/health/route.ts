import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const restaurantCount = await prisma.restaurant.count();
  const dishCount = await prisma.dish.count();
  return NextResponse.json({
    ok: true,
    service: "twiggy-genie",
    restaurants: restaurantCount,
    dishes: dishCount,
  });
}
