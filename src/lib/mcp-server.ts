import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { AuthUser } from "./auth";
import {
  addToCart,
  cancelOrder,
  CommerceError,
  getMenu,
  placeOrder,
  previewOrder,
  searchRestaurants,
  trackOrder,
  viewCart,
} from "./commerce";

function toolResult(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

function toolError(err: unknown) {
  if (err instanceof CommerceError) {
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: JSON.stringify({ error: err.message, code: err.code }),
        },
      ],
    };
  }
  const message = err instanceof Error ? err.message : "Unknown tool error";
  return {
    isError: true,
    content: [{ type: "text" as const, text: JSON.stringify({ error: message }) }],
  };
}

export function createTwiggyMcpServer(user: AuthUser): McpServer {
  const server = new McpServer({
    name: "twiggy-mcp",
    version: "1.0.0",
  });

  server.tool(
    "search_restaurants",
    "Search open restaurants and safe matching dishes in a city, automatically respecting the user's diet and allergen profile.",
    {
      city: z.string().optional().describe("City name (defaults to user's city)"),
      cuisine: z.string().optional().describe("Cuisine filter, e.g. South Indian, Biryani, Chinese"),
      query: z.string().optional().describe("Keyword to match restaurant or dish name"),
      max_price: z.number().optional().describe("Maximum dish price in INR"),
      min_rating: z.number().optional().describe("Minimum restaurant rating (1-5)"),
      max_eta_minutes: z.number().optional().describe("Maximum delivery ETA in minutes"),
      min_spice_level: z.number().min(1).max(5).optional().describe("Minimum spice level 1-5"),
      max_spice_level: z.number().min(1).max(5).optional().describe("Maximum spice level 1-5"),
      open_only: z.boolean().optional().describe("Only include open restaurants (default true)"),
      limit: z.number().min(1).max(25).optional().describe("Max restaurants to return"),
    },
    async (args) => {
      try {
        const res = await searchRestaurants(user, args);
        return toolResult(res);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.tool(
    "get_menu",
    "Get the menu for a restaurant by ID (e.g. R001), with ETA and safety flags for the user's diet and allergens.",
    {
      restaurant_id: z.string().describe("Restaurant ID such as R001"),
      only_safe: z.boolean().optional().describe("If true, filter out dishes violating user diet/allergens"),
    },
    async ({ restaurant_id, only_safe }) => {
      try {
        const res = await getMenu(user, restaurant_id, { only_safe });
        return toolResult(res);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.tool(
    "add_to_cart",
    "Add or update a dish in the user's cart. Enforces diet, allergen, and closed-restaurant guardrails in code.",
    {
      dish_id: z.string().describe("Dish ID such as D0001"),
      quantity: z.number().int().default(1).describe("Quantity to set (0 removes the item)"),
      replace_cart: z
        .boolean()
        .optional()
        .describe("Set true to clear items from another restaurant before adding"),
    },
    async ({ dish_id, quantity, replace_cart }) => {
      try {
        const res = await addToCart(user, dish_id, quantity, replace_cart ?? false);
        return toolResult(res);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.tool(
    "view_cart",
    "View the current user's cart, itemized prices, delivery fee, ETA, and ₹2,000 guardrail status.",
    {},
    async () => {
      try {
        const res = await viewCart(user);
        return toolResult(res);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.tool(
    "preview_order",
    "Preview the current cart and generate a short-lived confirmation_id required by place_order.",
    {},
    async () => {
      try {
        const res = await previewOrder(user);
        return toolResult(res);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.tool(
    "place_order",
    "Place an order using a valid, unexpired confirmation_id returned by preview_order.",
    {
      confirmation_id: z.string().describe("Confirmation ID from preview_order (e.g. conf_...)"),
      confirm_high_value: z
        .boolean()
        .optional()
        .describe("Required true if order total exceeds ₹2,000"),
    },
    async ({ confirmation_id, confirm_high_value }) => {
      try {
        const res = await placeOrder(user, confirmation_id, confirm_high_value ?? false);
        return toolResult(res);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.tool(
    "track_order",
    "Track the live status of an order belonging to the current user.",
    {
      order_id: z.string().describe("Order ID such as ORD-..."),
    },
    async ({ order_id }) => {
      try {
        const res = await trackOrder(user, order_id);
        return toolResult(res);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.tool(
    "cancel_order",
    "Cancel an order belonging to the current user if it is still PLACED or ACCEPTED.",
    {
      order_id: z.string().describe("Order ID such as ORD-..."),
    },
    async ({ order_id }) => {
      try {
        const res = await cancelOrder(user, order_id);
        return toolResult(res);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  return server;
}
