"use client";

export interface OrderView {
  id: string;
  status: string;
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
  };
  items: Array<{
    dish_id: string;
    name: string;
    quantity: number;
    unit_price: number;
  }>;
  total: number;
  eta_minutes: number;
  delivery_address: string;
  created_at: string;
}

const STAGES = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
] as const;

interface OrderTrackerProps {
  orders: OrderView[];
  onCancelOrder: (orderId: string) => Promise<void>;
}

export function OrderTracker({ orders, onCancelOrder }: OrderTrackerProps) {
  if (orders.length === 0) return null;

  const active = orders[0];
  const currentIdx = STAGES.indexOf(active.status as (typeof STAGES)[number]);
  const canCancel = active.status === "PLACED" || active.status === "ACCEPTED";

  return (
    <section
      aria-label="Live Order Tracker"
      className="mt-8 border-t border-dashed border-[#DDD4C7] pt-6"
    >
      <div className="flex items-baseline justify-between">
        <div>
          <span className="font-mono-ledger text-[10px] uppercase tracking-[0.18em] text-[#6B6259]">
            03 / Live Order Tracker
          </span>
          <h3 className="font-editorial text-xl text-[#1C1917]">
            {active.restaurant.name}
          </h3>
        </div>
        <span className="font-mono-ledger text-[11px] text-[#C84B31] font-medium">
          {active.id}
        </span>
      </div>

      <div className="mt-3 font-mono-ledger text-[11px] text-[#6B6259]">
        {active.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")} · ₹{active.total} · ETA{" "}
        {active.eta_minutes}m
      </div>

      {active.status === "CANCELLED" ? (
        <div className="mt-3 border border-[#C84B31] px-3 py-2 font-mono-ledger text-xs text-[#C84B31]">
          ORDER CANCELLED
        </div>
      ) : (
        <ol className="mt-4 space-y-2">
          {STAGES.map((stage, idx) => {
            const done = currentIdx >= idx;
            const isCurrent = currentIdx === idx;
            return (
              <li
                key={stage}
                className="flex items-center justify-between font-mono-ledger text-[11px]"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`inline-block h-2 w-2 border ${
                      done
                        ? "border-[#C84B31] bg-[#C84B31]"
                        : "border-[#DDD4C7] bg-transparent"
                    }`}
                  />
                  <span
                    className={
                      isCurrent
                        ? "font-medium text-[#1C1917]"
                        : done
                        ? "text-[#6B6259]"
                        : "text-[#6B6259]/60"
                    }
                  >
                    {stage.replace(/_/g, " ")}
                  </span>
                </div>
                {isCurrent && (
                  <span className="text-[10px] uppercase tracking-wider text-[#C84B31]">
                    NOW
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {canCancel && (
        <button
          type="button"
          onClick={() => onCancelOrder(active.id)}
          className="mt-4 border border-[#DDD4C7] px-3 py-1.5 font-mono-ledger text-[11px] uppercase tracking-wider text-[#6B6259] hover:border-[#C84B31] hover:text-[#C84B31]"
        >
          Cancel Order
        </button>
      )}
    </section>
  );
}
