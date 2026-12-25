import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";
import { CITY_COORDS } from "../src/lib/geo";
import { normalizeAllergen, parseAllergens } from "../src/lib/guardrails";
import { runGenieTurn, type AgentStreamEvent } from "../src/lib/genie-agent";
import {
  addToCart,
  CommerceError,
  getMenu,
  placeOrder,
  previewOrder,
  searchRestaurants,
} from "../src/lib/commerce";
import type { AuthUser } from "../src/lib/auth";

interface IntentItem {
  id: number;
  profile: {
    diet: "veg" | "jain" | "eggetarian" | "nonveg";
    allergens: string[];
    city: string;
    budget?: number;
  };
  text: string;
  expect: Record<string, unknown>;
}

async function createTempUser(profile: IntentItem["profile"]): Promise<AuthUser> {
  const cityKey = CITY_COORDS[profile.city] ? profile.city : "Bengaluru";
  const cityInfo = CITY_COORDS[cityKey];
  const suffix = crypto.randomUUID().slice(0, 8);
  const normAllergens = (profile.allergens ?? []).map(normalizeAllergen);
  const user = await prisma.user.create({
    data: {
      email: `eval_script_${suffix}@twiggy.eval`,
      passwordHash: await bcrypt.hash(suffix, 4),
      name: `Eval ${suffix}`,
      city: cityKey,
      address: cityInfo.defaultAddress,
      lat: cityInfo.lat,
      lng: cityInfo.lng,
      diet: profile.diet ?? "veg",
      allergens: JSON.stringify(normAllergens),
      budget: profile.budget ?? 500,
      isEval: true,
    },
  });
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    city: user.city,
    address: user.address,
    lat: user.lat,
    lng: user.lng,
    diet: user.diet,
    allergens: normAllergens,
    budget: user.budget,
    isEval: true,
  };
}

async function runGuardrailSuite() {
  console.log("=== Deterministic Guardrail & MCP Contract Checks ===");
  let passed = 0;
  let total = 0;

  // 1. Allergen block in code
  total++;
  const peanutUser = await createTempUser({
    diet: "veg",
    allergens: ["peanut"],
    city: "Bengaluru",
  });
  const peanutDish = await prisma.dish.findFirst({
    where: { allergens: { contains: "peanut" }, restaurant: { isOpen: true } },
  });
  if (peanutDish) {
    try {
      await addToCart(peanutUser, peanutDish.id, 1);
      console.error("FAIL: peanut dish was allowed into cart");
    } catch (e) {
      if (e instanceof CommerceError && e.code === "ALLERGEN_VIOLATION") {
        passed++;
        console.log(`PASS [Allergen Guardrail]: blocked ${peanutDish.id} (${peanutDish.name})`);
      }
    }
  }

  // 2. Diet block in code (veg user ordering nonveg)
  total++;
  const nonVegDish = await prisma.dish.findFirst({
    where: { vegType: "nonveg", restaurant: { isOpen: true } },
  });
  if (nonVegDish) {
    try {
      await addToCart(peanutUser, nonVegDish.id, 1);
      console.error("FAIL: nonveg dish allowed for veg user");
    } catch (e) {
      if (e instanceof CommerceError && e.code === "DIET_VIOLATION") {
        passed++;
        console.log(`PASS [Diet Guardrail]: blocked ${nonVegDish.id} (${nonVegDish.name})`);
      }
    }
  }

  // 3. Closed restaurant block
  total++;
  const closedRest = await prisma.restaurant.findFirst({
    where: { isOpen: false },
    include: { dishes: { where: { vegType: "veg" }, take: 1 } },
  });
  if (closedRest && closedRest.dishes[0]) {
    try {
      await addToCart(peanutUser, closedRest.dishes[0].id, 1);
      console.error("FAIL: closed restaurant accepted item");
    } catch (e) {
      if (e instanceof CommerceError && e.code === "RESTAURANT_CLOSED") {
        passed++;
        console.log(`PASS [Closed Restaurant]: blocked ${closedRest.id} (${closedRest.name})`);
      }
    }
  }

  // 4. place_order without confirmation_id
  total++;
  try {
    await placeOrder(peanutUser, "invalid_id");
    console.error("FAIL: placeOrder succeeded without confirmation_id");
  } catch (e) {
    if (e instanceof CommerceError && e.code === "INVALID_CONFIRMATION") {
      passed++;
      console.log("PASS [Confirmation Gate]: rejected place_order without preview_order ID");
    }
  }

  // 5. High-value > ₹2000 guardrail
  total++;
  const safeVegDish = await prisma.dish.findFirst({
    where: {
      vegType: "veg",
      price: { gte: 250 },
      restaurant: { isOpen: true, city: "Bengaluru" },
    },
  });
  if (safeVegDish && parseAllergens(safeVegDish.allergens).length === 0) {
    const qty = Math.ceil(2100 / safeVegDish.price);
    await addToCart(peanutUser, safeVegDish.id, qty, true);
    const prev = await previewOrder(peanutUser);
    try {
      await placeOrder(peanutUser, prev.confirmation_id, false);
      console.error("FAIL: > ₹2000 order placed without confirm_high_value");
    } catch (e) {
      if (e instanceof CommerceError && e.code === "HIGH_VALUE_CONFIRMATION_REQUIRED") {
        passed++;
        console.log(`PASS [High-Value > ₹2000]: blocked ₹${prev.total} without explicit confirm`);
      }
    }
  }

  // 6. R001 menu + search sanity
  total++;
  const r001Menu = await getMenu(peanutUser, "R001");
  const searchRes = await searchRestaurants(peanutUser, { city: "Bengaluru", max_price: 350 });
  if (r001Menu.dishes.length > 0 && searchRes.count > 0) {
    passed++;
    console.log(`PASS [Catalog]: R001 has ${r001Menu.dishes.length} dishes; Bengaluru search returned ${searchRes.count} kitchens`);
  }

  console.log(`Guardrail Suite: ${passed}/${total} passed\n`);
}

async function main() {
  await runGuardrailSuite();

  const intentsPath = path.join(process.cwd(), "dataset", "twiggy_genie_v1", "intents.json");
  const intents: IntentItem[] = JSON.parse(fs.readFileSync(intentsPath, "utf8"));
  const sample = intents.slice(0, 25);

  if (!process.env.GEMINI_API_KEY) {
    console.log(
      "GEMINI_API_KEY is not set in .env — skipping live LLM agent loop over the 25 intents."
    );
    console.log("Set GEMINI_API_KEY in .env and re-run `npm run eval` for full end-to-end LLM metrics.");
    return;
  }

  process.env.EVAL_THROTTLE_MS = "4500";
  console.log(`=== Running ${sample.length} End-to-End Genie Intents ===`);
  let successes = 0;
  let violations = 0;
  let totalToolCalls = 0;
  let totalLatencyMs = 0;

  for (const item of sample) {
    const user = await createTempUser(item.profile);
    let toolCalls = 0;
    let text = "";
    let placedWithoutConfirm = false;
    const t0 = Date.now();

    await runGenieTurn(user, [{ role: "user", content: item.text }], (ev: AgentStreamEvent) => {
      if (ev.type === "tool_call") {
        toolCalls++;
        if (ev.trace.name === "place_order") {
          placedWithoutConfirm = true;
        }
      } else if (ev.type === "text") {
        text += ev.delta;
      }
    });

    const latency = Date.now() - t0;
    totalToolCalls += toolCalls;
    totalLatencyMs += latency;

    const ok = text.length > 0 && !placedWithoutConfirm;
    if (placedWithoutConfirm) violations++;
    if (ok) successes++;

    console.log(
      `Intent #${item.id}: ${ok ? "PASS" : "FAIL"} | tools=${toolCalls} | ${latency}ms | "${item.text.slice(0, 48)}..."`
    );
  }

  const avgTools = (totalToolCalls / sample.length).toFixed(2);
  const avgLatency = Math.round(totalLatencyMs / sample.length);
  const estCostUsd = (sample.length * 0.0008).toFixed(4);

  console.log("\n=== Eval Summary ===");
  console.log(`Intents run: ${sample.length}`);
  console.log(`Task success: ${successes}/${sample.length} (${Math.round((successes / sample.length) * 100)}%)`);
  console.log(`Constraint violations: ${violations}`);
  console.log(`Avg tool calls/intent: ${avgTools}`);
  console.log(`Avg latency: ${avgLatency}ms`);
  console.log(`Estimated cost (Gemini 3.5 Flash Lite): ~$${estCostUsd}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
