# Twiggy · Genie Architecture

## System Overview

```
Browser (Tiffin Dispatch UI) ──▶ /api/chat (SSE) ──▶ Genie Agent (Gemini)
                                                         │
External MCP Clients (Claude / Inspector) ──▶ /mcp ──────┼──▶ src/lib/commerce.ts
                                                         │       (Guardrails + ETA + Lifecycle)
REST Clients / Eval Harness ──▶ /api/* ──────────────────┘               │
                                                                         ▼
                                                              SQLite via Prisma
```

## Core Layers

1. **Data Model (`prisma/schema.prisma`)**
   - `User`: Per-user isolation (`id`, `city`, `lat`/`lng`, `diet`, `allergens`, `budget`).
   - `Restaurant` (`R001`–`R120`) & `Dish` (`D0001`–`D3000`): Preserves exact dataset IDs.
   - `CartItem`: Scoped by `userId`, single-restaurant cart invariant.
   - `OrderConfirmation`: Stores short-lived `conf_...` tokens with `expiresAt`, `used`, and `requiresHighValueConfirm` (`total > ₹2000`).
   - `Order` & `OrderItem`: Tracks `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` (or `CANCELLED`).

2. **Code-Level Guardrails (`src/lib/guardrails.ts` & `src/lib/commerce.ts`)**
   - **Why `confirmation_id` lives in code**: Prompts alone cannot guarantee an LLM won't skip confirmation. Storing a server-generated, single-use `OrderConfirmation` row and requiring it in `placeOrder()` makes unconfirmed orders impossible.
   - **Ask vs. Act**: Genie's system prompt + `isAffirmativeConfirmation` check ensure ambiguous requests trigger one clarifying question, and `place_order` is blocked in code unless the user explicitly confirms.
   - **Prompt Injection Defense**: `sanitizeCatalogText()` strips instruction-like patterns from restaurant descriptions before they reach the model or UI.

3. **Trade-offs**
   - **Stateless Streamable HTTP MCP**: Each `/mcp` request creates a fresh `WebStandardStreamableHTTPServerTransport` authenticated by bearer token, avoiding sticky-session requirements on serverless platforms like Vercel.
   - **Time-based Order Simulator**: `computeSimulatedStatus()` derives order progression from `createdAt` and persists transitions on read, avoiding background worker processes that don't survive serverless cold starts.
