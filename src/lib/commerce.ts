import crypto from "node:crypto";
import { prisma } from "./prisma";
import { AuthUser } from "./auth";
import { deliveryEtaMinutes, travelMinutes } from "./geo";
import {
  findBlockedAllergens,
  HIGH_VALUE_THRESHOLD_INR,
  isDietCompatible,
  parseAllergens,
  sanitizeCatalogText,
} from "./guardrails";

export class CommerceError extends Error {
  code: string;
  status: number;
  details?: Record<string, unknown>;

  constructor(code: string, message: string, status = 400, details?: Record<string, unknown>) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export interface SearchFilters {
  city?: string;
  cuisine?: string;
  query?: string;
  max_price?: number;
  min_rating?: number;
  max_eta_minutes?: number;
  max_spice_level?: number;
  min_spice_level?: number;
  open_only?: boolean;
  limit?: number;
}

export async function searchRestaurants(user: AuthUser, filters: SearchFilters = {}) {
  const targetCity = filters.city?.trim() || user.city;
  const openOnly = filters.open_only !== false;
  const limit = Math.min(Math.max(filters.limit ?? 10, 1), 30);

  const restaurants = await prisma.restaurant.findMany({
    where: {
      city: { equals: targetCity },
      ...(openOnly ? { isOpen: true } : {}),
      ...(filters.min_rating ? { rating: { gte: filters.min_rating } } : {}),
      ...(filters.cuisine ? { cuisine: { contains: filters.cuisine } } : {}),
    },
    include: {
      dishes: true,
    },
  });

  const q = filters.query?.trim().toLowerCase();

  const results = restaurants
    .map((r) => {
      const travel = travelMinutes(user.lat, user.lng, r.lat, r.lng);
      const safeDishes = r.dishes.filter((d) => {
        if (!isDietCompatible(user.diet, d.vegType, d.jainFriendly)) return false;
        const dishAllergens = parseAllergens(d.allergens);
        if (findBlockedAllergens(user.allergens, dishAllergens).length > 0) return false;
        if (filters.max_price !== undefined && d.price > filters.max_price) return false;
        if (filters.max_spice_level !== undefined && d.spiceLevel > filters.max_spice_level)
          return false;
        if (filters.min_spice_level !== undefined && d.spiceLevel < filters.min_spice_level)
          return false;
        const eta = d.prepMinutes + travel;
        if (filters.max_eta_minutes !== undefined && eta > filters.max_eta_minutes) return false;
        if (
          q &&
          !d.name.toLowerCase().includes(q) &&
          !r.name.toLowerCase().includes(q) &&
          !r.cuisine.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      });

      if (safeDishes.length === 0) return null;

      const minPrep = Math.min(...safeDishes.map((d) => d.prepMinutes));
      const estimatedEta = minPrep + travel;

      return {
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        description: sanitizeCatalogText(r.description),
        rating: r.rating,
        open_hours: r.openHours,
        is_open: r.isOpen,
        price_band: r.priceBand,
        travel_minutes: travel,
        estimated_eta_minutes: estimatedEta,
        matching_dishes_count: safeDishes.length,
        top_dishes: safeDishes
          .sort((a, b) => b.rating - a.rating)
          .slice(0, 4)
          .map((d) => ({
            id: d.id,
            name: d.name,
            veg_type: d.vegType,
            jain_friendly: d.jainFriendly,
            spice_level: d.spiceLevel,
            allergens: parseAllergens(d.allergens),
            price: d.price,
            prep_minutes: d.prepMinutes,
            eta_minutes: d.prepMinutes + travel,
            rating: d.rating,
          })),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => b.rating - a.rating)
    .slice(0, limit);

  return {
    city: targetCity,
    user_diet: user.diet,
    blocked_allergens: user.allergens,
    count: results.length,
    restaurants: results,
  };
}

export async function getMenu(
  user: AuthUser,
  restaurantId: string,
  options: { only_safe?: boolean } = {}
) {
  const restaurant = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    include: { dishes: true },
  });

  if (!restaurant) {
    throw new CommerceError("RESTAURANT_NOT_FOUND", `Restaurant ${restaurantId} not found`, 404);
  }

  const travel = travelMinutes(user.lat, user.lng, restaurant.lat, restaurant.lng);

  const dishes = restaurant.dishes
    .map((d) => {
      const dishAllergens = parseAllergens(d.allergens);
      const dietOk = isDietCompatible(user.diet, d.vegType, d.jainFriendly);
      const blocked = findBlockedAllergens(user.allergens, dishAllergens);
      const safe = dietOk && blocked.length === 0;

      const blockedReasons: string[] = [];
      if (!dietOk) {
        blockedReasons.push(`Incompatible with ${user.diet} diet`);
      }
      if (blocked.length > 0) {
        blockedReasons.push(`Contains blocked allergen: ${blocked.join(", ")}`);
      }

      return {
        id: d.id,
        restaurant_id: d.restaurantId,
        name: d.name,
        veg_type: d.vegType,
        jain_friendly: d.jainFriendly,
        spice_level: d.spiceLevel,
        allergens: dishAllergens,
        price: d.price,
        prep_minutes: d.prepMinutes,
        eta_minutes: d.prepMinutes + travel,
        rating: d.rating,
        safe_for_user: safe,
        blocked_reasons: blockedReasons,
      };
    })
    .filter((d) => (options.only_safe ? d.safe_for_user : true));

  return {
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      city: restaurant.city,
      cuisine: restaurant.cuisine,
      description: sanitizeCatalogText(restaurant.description),
      rating: restaurant.rating,
      open_hours: restaurant.openHours,
      is_open: restaurant.isOpen,
      price_band: restaurant.priceBand,
      travel_minutes: travel,
    },
    dishes,
  };
}

export async function viewCart(user: AuthUser) {
  const items = await prisma.cartItem.findMany({
    where: { userId: user.id },
    include: {
      dish: {
        include: { restaurant: true },
      },
    },
    orderBy: { updatedAt: "asc" },
  });

  if (items.length === 0) {
    return {
      empty: true,
      restaurant: null,
      items: [],
      subtotal: 0,
      delivery_fee: 0,
      total: 0,
      eta_minutes: 0,
      above_2000_guardrail: false,
    };
  }

  const restaurant = items[0].dish.restaurant;
  const maxPrep = Math.max(...items.map((i) => i.dish.prepMinutes));
  const eta = deliveryEtaMinutes(maxPrep, user.lat, user.lng, restaurant.lat, restaurant.lng);
  const subtotal = items.reduce((sum, i) => sum + i.dish.price * i.quantity, 0);
  const deliveryFee = subtotal >= 300 ? 0 : 29;
  const total = subtotal + deliveryFee;

  return {
    empty: false,
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      city: restaurant.city,
      cuisine: restaurant.cuisine,
      is_open: restaurant.isOpen,
    },
    items: items.map((i) => ({
      id: i.id,
      dish_id: i.dishId,
      name: i.dish.name,
      veg_type: i.dish.vegType,
      spice_level: i.dish.spiceLevel,
      allergens: parseAllergens(i.dish.allergens),
      unit_price: i.dish.price,
      quantity: i.quantity,
      line_total: i.dish.price * i.quantity,
    })),
    subtotal,
    delivery_fee: deliveryFee,
    total,
    eta_minutes: eta,
    above_2000_guardrail: total > HIGH_VALUE_THRESHOLD_INR,
  };
}

export async function addToCart(
  user: AuthUser,
  dishId: string,
  quantity = 1,
  replaceCartIfDifferentRestaurant = false
) {
  const dish = await prisma.dish.findUnique({
    where: { id: dishId },
    include: { restaurant: true },
  });

  if (!dish) {
    throw new CommerceError("DISH_NOT_FOUND", `Dish ${dishId} not found`, 404);
  }

  if (quantity <= 0) {
    await prisma.cartItem.deleteMany({
      where: { userId: user.id, dishId },
    });
    return viewCart(user);
  }

  if (!dish.restaurant.isOpen) {
    throw new CommerceError(
      "RESTAURANT_CLOSED",
      `${dish.restaurant.name} is currently closed and cannot accept orders.`,
      400
    );
  }

  if (!isDietCompatible(user.diet, dish.vegType, dish.jainFriendly)) {
    throw new CommerceError(
      "DIET_VIOLATION",
      `Guardrail blocked "${dish.name}": dish is ${dish.vegType}${dish.jainFriendly ? " (Jain)" : ""}, which violates your ${user.diet} diet.`,
      400
    );
  }

  const dishAllergens = parseAllergens(dish.allergens);
  const blockedAllergens = findBlockedAllergens(user.allergens, dishAllergens);
  if (blockedAllergens.length > 0) {
    throw new CommerceError(
      "ALLERGEN_VIOLATION",
      `Guardrail blocked "${dish.name}": contains blocked allergen(s): ${blockedAllergens.join(", ")}.`,
      400
    );
  }

  const existingItems = await prisma.cartItem.findMany({
    where: { userId: user.id },
  });

  if (existingItems.length > 0 && existingItems[0].restaurantId !== dish.restaurantId) {
    if (!replaceCartIfDifferentRestaurant) {
      throw new CommerceError(
        "DIFFERENT_RESTAURANT",
        `Your cart already contains items from restaurant ${existingItems[0].restaurantId}. Pass replace_cart=true to switch restaurants.`,
        409
      );
    }
    await prisma.cartItem.deleteMany({ where: { userId: user.id } });
  }

  await prisma.cartItem.upsert({
    where: {
      userId_dishId: {
        userId: user.id,
        dishId: dish.id,
      },
    },
    update: {
      quantity,
      restaurantId: dish.restaurantId,
    },
    create: {
      userId: user.id,
      dishId: dish.id,
      restaurantId: dish.restaurantId,
      quantity,
    },
  });

  return viewCart(user);
}

export async function clearCart(user: AuthUser) {
  await prisma.cartItem.deleteMany({ where: { userId: user.id } });
  return viewCart(user);
}

export async function previewOrder(user: AuthUser) {
  const cart = await viewCart(user);
  if (cart.empty || !cart.restaurant) {
    throw new CommerceError("EMPTY_CART", "Your cart is empty. Add items before previewing.", 400);
  }

  if (!cart.restaurant.is_open) {
    throw new CommerceError(
      "RESTAURANT_CLOSED",
      `${cart.restaurant.name} is closed and cannot take orders.`,
      400
    );
  }

  // Re-verify all cart items against current user guardrails
  for (const item of cart.items) {
    const dish = await prisma.dish.findUnique({ where: { id: item.dish_id } });
    if (!dish) {
      throw new CommerceError("DISH_NOT_FOUND", `Dish ${item.dish_id} no longer exists.`, 404);
    }
    if (!isDietCompatible(user.diet, dish.vegType, dish.jainFriendly)) {
      throw new CommerceError(
        "DIET_VIOLATION",
        `Cart item "${dish.name}" violates your ${user.diet} diet.`,
        400
      );
    }
    const blocked = findBlockedAllergens(user.allergens, parseAllergens(dish.allergens));
    if (blocked.length > 0) {
      throw new CommerceError(
        "ALLERGEN_VIOLATION",
        `Cart item "${dish.name}" contains blocked allergen(s): ${blocked.join(", ")}.`,
        400
      );
    }
  }

  const confirmationId = `conf_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
  const requiresHighValueConfirm = cart.total > HIGH_VALUE_THRESHOLD_INR;

  await prisma.orderConfirmation.create({
    data: {
      id: confirmationId,
      userId: user.id,
      restaurantId: cart.restaurant.id,
      itemsJson: JSON.stringify(cart.items),
      subtotal: cart.subtotal,
      deliveryFee: cart.delivery_fee,
      total: cart.total,
      etaMinutes: cart.eta_minutes,
      requiresHighValueConfirm,
      expiresAt,
    },
  });

  return {
    confirmation_id: confirmationId,
    expires_at: expiresAt.toISOString(),
    restaurant: cart.restaurant,
    items: cart.items,
    subtotal: cart.subtotal,
    delivery_fee: cart.delivery_fee,
    total: cart.total,
    eta_minutes: cart.eta_minutes,
    delivery_address: user.address,
    requires_high_value_confirm: requiresHighValueConfirm,
    warning: requiresHighValueConfirm
      ? `Total ₹${cart.total} exceeds ₹${HIGH_VALUE_THRESHOLD_INR}. Explicit high-value confirmation is required.`
      : null,
  };
}

export async function placeOrder(
  user: AuthUser,
  confirmationId: string,
  confirmHighValue = false
) {
  if (!confirmationId || !confirmationId.startsWith("conf_")) {
    throw new CommerceError(
      "INVALID_CONFIRMATION",
      "A valid confirmation_id from preview_order is required to place an order.",
      400
    );
  }

  const conf = await prisma.orderConfirmation.findUnique({
    where: { id: confirmationId },
  });

  if (!conf || conf.userId !== user.id) {
    throw new CommerceError(
      "INVALID_CONFIRMATION",
      "Confirmation ID not found for this user.",
      404
    );
  }

  if (conf.used) {
    throw new CommerceError(
      "CONFIRMATION_ALREADY_USED",
      "This confirmation ID has already been used.",
      400
    );
  }

  if (conf.expiresAt.getTime() < Date.now()) {
    throw new CommerceError(
      "CONFIRMATION_EXPIRED",
      "This confirmation ID has expired. Run preview_order again.",
      400
    );
  }

  if (conf.requiresHighValueConfirm && !confirmHighValue) {
    throw new CommerceError(
      "HIGH_VALUE_CONFIRMATION_REQUIRED",
      `Order total ₹${conf.total} exceeds ₹${HIGH_VALUE_THRESHOLD_INR}. Ask the user to confirm explicitly and pass confirm_high_value=true.`,
      400
    );
  }

  const restaurant = await prisma.restaurant.findUnique({
    where: { id: conf.restaurantId },
  });
  if (!restaurant || !restaurant.isOpen) {
    throw new CommerceError(
      "RESTAURANT_CLOSED",
      "Restaurant is closed and cannot accept orders.",
      400
    );
  }

  const items: Array<{
    dish_id: string;
    name: string;
    quantity: number;
    unit_price: number;
  }> = JSON.parse(conf.itemsJson);

  const orderId = `ORD-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;

  const order = await prisma.$transaction(async (tx) => {
    await tx.orderConfirmation.update({
      where: { id: conf.id },
      data: { used: true, highValueConfirmed: confirmHighValue },
    });

    const created = await tx.order.create({
      data: {
        id: orderId,
        userId: user.id,
        restaurantId: conf.restaurantId,
        status: "PLACED",
        total: conf.total,
        etaMinutes: conf.etaMinutes,
        deliveryAddress: user.address,
        items: {
          create: items.map((i) => ({
            dishId: i.dish_id,
            dishName: i.name,
            quantity: i.quantity,
            unitPrice: i.unit_price,
          })),
        },
      },
      include: {
        restaurant: true,
        items: true,
      },
    });

    await tx.cartItem.deleteMany({ where: { userId: user.id } });

    return created;
  });

  return formatOrder(order);
}

function computeSimulatedStatus(currentStatus: string, createdAt: Date): string {
  if (currentStatus === "CANCELLED" || currentStatus === "DELIVERED") {
    return currentStatus;
  }
  const elapsedSec = (Date.now() - createdAt.getTime()) / 1000;
  if (elapsedSec >= 90) return "DELIVERED";
  if (elapsedSec >= 60) return "OUT_FOR_DELIVERY";
  if (elapsedSec >= 30) return "PREPARING";
  if (elapsedSec >= 12) return "ACCEPTED";
  return "PLACED";
}

function formatOrder(order: {
  id: string;
  userId: string;
  restaurantId: string;
  status: string;
  total: number;
  etaMinutes: number;
  deliveryAddress: string;
  createdAt: Date;
  updatedAt: Date;
  restaurant: { id: string; name: string; city: string; cuisine: string };
  items: Array<{ dishId: string; dishName: string; quantity: number; unitPrice: number }>;
}) {
  return {
    id: order.id,
    status: order.status,
    restaurant: {
      id: order.restaurant.id,
      name: order.restaurant.name,
      city: order.restaurant.city,
      cuisine: order.restaurant.cuisine,
    },
    items: order.items.map((i) => ({
      dish_id: i.dishId,
      name: i.dishName,
      quantity: i.quantity,
      unit_price: i.unitPrice,
    })),
    total: order.total,
    eta_minutes: order.etaMinutes,
    delivery_address: order.deliveryAddress,
    created_at: order.createdAt.toISOString(),
  };
}

export async function trackOrder(user: AuthUser, orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { restaurant: true, items: true },
  });

  if (!order || order.userId !== user.id) {
    throw new CommerceError("ORDER_NOT_FOUND", `Order ${orderId} not found.`, 404);
  }

  const nextStatus = computeSimulatedStatus(order.status, order.createdAt);
  if (nextStatus !== order.status) {
    const updated = await prisma.order.update({
      where: { id: order.id },
      data: { status: nextStatus },
      include: { restaurant: true, items: true },
    });
    return formatOrder(updated);
  }

  return formatOrder(order);
}

export async function listOrders(user: AuthUser) {
  const orders = await prisma.order.findMany({
    where: { userId: user.id },
    include: { restaurant: true, items: true },
    orderBy: { createdAt: "desc" },
    take: 15,
  });

  const synced = await Promise.all(
    orders.map(async (o) => {
      const nextStatus = computeSimulatedStatus(o.status, o.createdAt);
      if (nextStatus !== o.status) {
        const updated = await prisma.order.update({
          where: { id: o.id },
          data: { status: nextStatus },
          include: { restaurant: true, items: true },
        });
        return formatOrder(updated);
      }
      return formatOrder(o);
    })
  );

  return synced;
}

export async function cancelOrder(user: AuthUser, orderId: string) {
  const current = await trackOrder(user, orderId);
  if (current.status === "CANCELLED") {
    return current;
  }
  if (current.status === "OUT_FOR_DELIVERY" || current.status === "DELIVERED") {
    throw new CommerceError(
      "CANNOT_CANCEL",
      `Order ${orderId} is already ${current.status} and cannot be cancelled.`,
      400
    );
  }

  const updated = await prisma.order.update({
    where: { id: orderId },
    data: { status: "CANCELLED" },
    include: { restaurant: true, items: true },
  });

  return formatOrder(updated);
}
