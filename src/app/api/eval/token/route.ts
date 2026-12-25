import crypto from "node:crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { signUserToken } from "@/lib/auth";
import { CITY_COORDS } from "@/lib/geo";
import { normalizeAllergen } from "@/lib/guardrails";

const EvalTokenSchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).default("veg"),
  allergens: z.array(z.string()).default([]),
  city: z.string().default("Bengaluru"),
  budget: z.number().int().positive().default(500),
  address: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = EvalTokenSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid profile payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { diet, allergens, city, budget, address } = parsed.data;
    const cityInfo = CITY_COORDS[city] ?? CITY_COORDS["Bengaluru"];
    const normalizedCity = CITY_COORDS[city] ? city : "Bengaluru";
    const normalizedAllergens = allergens.map(normalizeAllergen);

    const uniqueSuffix = crypto.randomUUID().slice(0, 10);
    const email = `eval_${uniqueSuffix}@twiggy.eval`;
    const passwordHash = await bcrypt.hash(uniqueSuffix, 6);

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        name: `Eval User (${normalizedCity})`,
        city: normalizedCity,
        address: address || cityInfo.defaultAddress,
        lat: cityInfo.lat,
        lng: cityInfo.lng,
        diet,
        allergens: JSON.stringify(normalizedAllergens),
        budget,
        isEval: true,
      },
    });

    const token = await signUserToken(user.id);

    return NextResponse.json({
      token,
      user: {
        id: user.id,
        city: user.city,
        diet: user.diet,
        allergens: normalizedAllergens,
        budget: user.budget,
      },
    });
  } catch (err) {
    console.error("POST /api/eval/token error:", err);
    return NextResponse.json({ error: "Failed to create eval token" }, { status: 500 });
  }
}
