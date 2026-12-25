import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AUTH_COOKIE_NAME, signUserToken } from "@/lib/auth";
import { CITY_COORDS } from "@/lib/geo";
import { normalizeAllergen } from "@/lib/guardrails";

const RegisterSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(1),
  city: z.string().default("Bengaluru"),
  address: z.string().optional(),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).default("veg"),
  allergens: z.array(z.string()).default([]),
  budget: z.number().int().positive().default(500),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid registration input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { email, password, name, city, address, diet, allergens, budget } = parsed.data;
    const existing = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (existing) {
      return NextResponse.json({ error: "Email already registered" }, { status: 409 });
    }

    const cityKey = CITY_COORDS[city] ? city : "Bengaluru";
    const cityInfo = CITY_COORDS[cityKey];
    const passwordHash = await bcrypt.hash(password, 10);
    const normAllergens = allergens.map(normalizeAllergen);

    const user = await prisma.user.create({
      data: {
        email: email.toLowerCase(),
        passwordHash,
        name,
        city: cityKey,
        address: address?.trim() || cityInfo.defaultAddress,
        lat: cityInfo.lat,
        lng: cityInfo.lng,
        diet,
        allergens: JSON.stringify(normAllergens),
        budget,
      },
    });

    const token = await signUserToken(user.id);
    const res = NextResponse.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        city: user.city,
        address: user.address,
        diet: user.diet,
        allergens: normAllergens,
        budget: user.budget,
      },
    });

    res.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    console.error("POST /api/auth/register error:", err);
    return NextResponse.json({ error: "Registration failed" }, { status: 500 });
  }
}
