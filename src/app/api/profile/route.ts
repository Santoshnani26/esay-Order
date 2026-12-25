import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CITY_COORDS } from "@/lib/geo";
import { normalizeAllergen, parseAllergens } from "@/lib/guardrails";

const UpdateProfileSchema = z.object({
  name: z.string().min(1).optional(),
  city: z.string().optional(),
  address: z.string().min(1).optional(),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
  allergens: z.array(z.string()).optional(),
  budget: z.number().int().positive().optional(),
});

export async function GET(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ user });
}

export async function PATCH(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = UpdateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid profile update", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data: Record<string, unknown> = {};
  if (parsed.data.name) data.name = parsed.data.name;
  if (parsed.data.city && CITY_COORDS[parsed.data.city]) {
    data.city = parsed.data.city;
    data.lat = CITY_COORDS[parsed.data.city].lat;
    data.lng = CITY_COORDS[parsed.data.city].lng;
    if (!parsed.data.address) {
      data.address = CITY_COORDS[parsed.data.city].defaultAddress;
    }
  }
  if (parsed.data.address) data.address = parsed.data.address;
  if (parsed.data.diet) data.diet = parsed.data.diet;
  if (parsed.data.allergens) {
    data.allergens = JSON.stringify(parsed.data.allergens.map(normalizeAllergen));
  }
  if (parsed.data.budget) data.budget = parsed.data.budget;

  const updated = await prisma.user.update({
    where: { id: user.id },
    data,
  });

  return NextResponse.json({
    user: {
      id: updated.id,
      email: updated.email,
      name: updated.name,
      city: updated.city,
      address: updated.address,
      lat: updated.lat,
      lng: updated.lng,
      diet: updated.diet,
      allergens: parseAllergens(updated.allergens),
      budget: updated.budget,
    },
  });
}
