"use client";

import { useState } from "react";

export interface CartItemView {
  id: string;
  dish_id: string;
  name: string;
  veg_type: string;
  spice_level: number;
  allergens: string[];
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface CartView {
  empty: boolean;
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    is_open: boolean;
  } | null;
  items: CartItemView[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  eta_minutes: number;
  above_2000_guardrail: boolean;
}

interface PreviewData {
  confirmation_id: string;
  total: number;
  requires_high_value_confirm: boolean;
  warning: string | null;
}

interface KitchenTicketProps {
  cart: CartView | null;
  onUpdateQty: (dishId: string, quantity: number) => Promise<void>;
  onClearCart: () => Promise<void>;
  onOrderPlaced: () => Promise<void>;
}

export function KitchenTicket({
  cart,
  onUpdateQty,
  onClearCart,
  onOrderPlaced,
}: KitchenTicketProps) {
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [highValueChecked, setHighValueChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handlePreview() {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/orders/preview", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not preview order");
      } else {
        setPreview(data);
        setHighValueChecked(false);
      }
    } catch {
      setError("Network error");
    } finally {
      setBusy(false);
    }
  }

  async function handlePlaceOrder() {
    if (!preview) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmation_id: preview.confirmation_id,
          confirm_high_value: highValueChecked,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not place order");
      } else {
        setPreview(null);
        setHighValueChecked(false);
        await onOrderPlaced();
      }
    } catch {
      setError("Network error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Kitchen Order Ticket">
      <div className="flex items-baseline justify-between border-b border-[#DDD4C7] pb-2">
        <div>
          <span className="font-mono-ledger text-[10px] uppercase tracking-[0.18em] text-[#6B6259]">
            02 / Kitchen Order Ticket
          </span>
          <h2 className="font-editorial text-2xl text-[#1C1917]">Current Cart</h2>
        </div>
        {cart && !cart.empty && (
          <button
            type="button"
            onClick={() => {
              setPreview(null);
              onClearCart();
            }}
            className="font-mono-ledger text-[11px] uppercase tracking-wider text-[#6B6259] hover:text-[#C84B31]"
          >
            Clear
          </button>
        )}
      </div>

      {!cart || cart.empty ? (
        <div className="py-8 text-sm text-[#6B6259] leading-relaxed">
          Your ticket is blank. Ask Genie for something spicy, a light Jain lunch, or a quick
          dinner under ₹300.
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="border-b border-[#DDD4C7] pb-3">
            <div className="flex items-baseline justify-between gap-2">
              <div className="font-editorial text-xl text-[#1C1917]">
                {cart.restaurant?.name}
              </div>
              <span className="font-mono-ledger text-[10px] uppercase tracking-wider text-[#6B6259]">
                {cart.restaurant?.is_open ? "OPEN" : "CLOSED"}
              </span>
            </div>
            <div className="mt-0.5 font-mono-ledger text-[11px] text-[#6B6259]">
              {cart.restaurant?.cuisine} · ETA ~{cart.eta_minutes} mins
            </div>
          </div>

          <ul className="divide-y divide-[#DDD4C7]">
            {cart.items.map((item) => (
              <li key={item.id} className="py-2.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#1C1917]">{item.name}</div>
                  <div className="mt-0.5 font-mono-ledger text-[10px] text-[#6B6259] uppercase">
                    {item.veg_type} · spice {item.spice_level}/5 · ₹{item.unit_price}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="flex items-center border border-[#DDD4C7] bg-[#FAF6F0] font-mono-ledger text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setPreview(null);
                        onUpdateQty(item.dish_id, item.quantity - 1);
                      }}
                      className="px-2 py-0.5 hover:bg-[#DDD4C7]/50"
                      aria-label={`Decrease ${item.name}`}
                    >
                      −
                    </button>
                    <span className="px-2 py-0.5">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setPreview(null);
                        onUpdateQty(item.dish_id, item.quantity + 1);
                      }}
                      className="px-2 py-0.5 hover:bg-[#DDD4C7]/50"
                      aria-label={`Increase ${item.name}`}
                    >
                      +
                    </button>
                  </div>
                  <span className="w-14 text-right font-mono-ledger text-sm text-[#1C1917]">
                    ₹{item.line_total}
                  </span>
                </div>
              </li>
            ))}
          </ul>

          <div className="border-t border-[#DDD4C7] pt-3 space-y-1 font-mono-ledger text-xs">
            <div className="flex justify-between text-[#6B6259]">
              <span>Subtotal</span>
              <span>₹{cart.subtotal}</span>
            </div>
            <div className="flex justify-between text-[#6B6259]">
              <span>Delivery fee</span>
              <span>{cart.delivery_fee === 0 ? "FREE" : `₹${cart.delivery_fee}`}</span>
            </div>
            <div className="flex justify-between border-t border-[#DDD4C7] pt-2 text-sm font-medium text-[#1C1917]">
              <span>Total</span>
              <span>₹{cart.total}</span>
            </div>
          </div>

          {error && (
            <div className="border border-[#C84B31] bg-[#C84B31]/10 px-3 py-2 text-xs text-[#C84B31]">
              {error}
            </div>
          )}

          {!preview ? (
            <button
              type="button"
              onClick={handlePreview}
              disabled={busy}
              className="w-full border border-[#1C1917] bg-[#1C1917] px-4 py-2.5 font-mono-ledger text-xs uppercase tracking-wider text-[#FAF6F0] hover:bg-[#C84B31] hover:border-[#C84B31] transition-colors disabled:opacity-50"
            >
              {busy ? "Generating Preview..." : "Preview Order"}
            </button>
          ) : (
            <div className="border border-[#1C1917] bg-[#FAF6F0] p-3 space-y-3">
              <div className="flex items-center justify-between font-mono-ledger text-[11px]">
                <span className="text-[#6B6259]">CONFIRMATION ID</span>
                <span className="text-[#1C1917] font-medium">{preview.confirmation_id}</span>
              </div>

              {preview.requires_high_value_confirm && (
                <label className="flex items-start gap-2 border border-[#C84B31] bg-[#C84B31]/10 p-2 text-xs text-[#C84B31] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={highValueChecked}
                    onChange={(e) => setHighValueChecked(e.target.checked)}
                    className="mt-0.5 accent-[#C84B31]"
                  />
                  <span>
                    Order exceeds ₹2,000 (₹{preview.total}). Confirm high-value order explicitly.
                  </span>
                </label>
              )}

              <button
                type="button"
                onClick={handlePlaceOrder}
                disabled={busy || (preview.requires_high_value_confirm && !highValueChecked)}
                className="w-full bg-[#C84B31] px-4 py-2.5 font-mono-ledger text-xs uppercase tracking-wider text-[#FAF6F0] hover:bg-[#1C1917] transition-colors disabled:opacity-50"
              >
                {busy ? "Placing Order..." : `Confirm & Place Order · ₹${preview.total}`}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
