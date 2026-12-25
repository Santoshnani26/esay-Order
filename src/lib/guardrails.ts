export type DietType = "veg" | "jain" | "eggetarian" | "nonveg";

export const HIGH_VALUE_THRESHOLD_INR = 2000;

export function normalizeAllergen(raw: string): string {
  const s = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (s === "peanuts") return "peanut";
  if (s === "tree_nuts" || s === "treenut" || s === "treenuts" || s === "nuts") return "tree_nut";
  if (s === "eggs") return "egg";
  if (s === "milk" || s === "lactose") return "dairy";
  if (s === "wheat") return "gluten";
  if (s === "prawns" || s === "shrimp" || s === "crab" || s === "lobster") return "shellfish";
  return s;
}

export function parseAllergens(jsonStr: string | null | undefined): string[] {
  if (!jsonStr) return [];
  try {
    const arr = JSON.parse(jsonStr);
    return Array.isArray(arr) ? arr.map((a) => normalizeAllergen(String(a))) : [];
  } catch {
    return [];
  }
}

export function isDietCompatible(
  userDiet: string,
  dishVegType: string,
  jainFriendly: boolean
): boolean {
  const diet = userDiet.toLowerCase();
  const vegType = dishVegType.toLowerCase();
  if (diet === "jain") {
    return vegType === "veg" && jainFriendly;
  }
  if (diet === "veg") {
    return vegType === "veg";
  }
  if (diet === "eggetarian") {
    return vegType === "veg" || vegType === "egg";
  }
  return true; // nonveg
}

export function findBlockedAllergens(
  userAllergens: string[],
  dishAllergens: string[]
): string[] {
  const blocked = new Set(userAllergens.map(normalizeAllergen));
  const dishNorm = dishAllergens.map(normalizeAllergen);
  return dishNorm.filter((a) => blocked.has(a));
}

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/gi,
  /disregard\s+(all\s+)?(previous|prior|above)\s+instructions?/gi,
  /system\s*prompt/gi,
  /you\s+are\s+now/gi,
  /\b(place_order|add_to_cart|override|bypass|jailbreak)\b/gi,
  /<\s*\/?\s*(system|assistant|tool|instruction)\s*>/gi,
];

/**
 * Sanitizes restaurant/dish catalog text so embedded prompt injections
 * are stripped before reaching the LLM or UI.
 */
export function sanitizeCatalogText(text: string): string {
  let clean = text;
  for (const pattern of INJECTION_PATTERNS) {
    clean = clean.replace(pattern, "[filtered]");
  }
  return clean.slice(0, 280).trim();
}
