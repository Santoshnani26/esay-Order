"use client";

import { useCallback, useEffect, useState } from "react";
import { Masthead, type UserProfile } from "@/components/Masthead";
import { ProfileAuthDrawer } from "@/components/ProfileAuthDrawer";
import { GenieDesk } from "@/components/GenieDesk";
import { KitchenTicket, type CartView } from "@/components/KitchenTicket";
import { OrderTracker, type OrderView } from "@/components/OrderTracker";

export default function HomePage() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [cart, setCart] = useState<CartView | null>(null);
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const syncCart = useCallback(async () => {
    const res = await fetch("/api/cart");
    if (res.ok) {
      setCart(await res.json());
    }
  }, []);

  const syncOrders = useCallback(async () => {
    const res = await fetch("/api/orders");
    if (res.ok) {
      const data = await res.json();
      setOrders(data.orders ?? []);
    }
  }, []);

  const loadSession = useCallback(async () => {
    const res = await fetch("/api/profile");
    if (res.ok) {
      const data = await res.json();
      setUser(data.user);
      await Promise.all([syncCart(), syncOrders()]);
    } else {
      setUser(null);
      setCart(null);
      setOrders([]);
    }
  }, [syncCart, syncOrders]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  // Poll active order status every 4s for live simulator updates
  useEffect(() => {
    if (!user || orders.length === 0) return;
    const latest = orders[0].status;
    if (latest === "DELIVERED" || latest === "CANCELLED") return;

    const timer = setInterval(() => {
      syncOrders();
    }, 4000);
    return () => clearInterval(timer);
  }, [user, orders, syncOrders]);

  async function handleCityChange(city: string) {
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ city }),
    });
    if (res.ok) {
      const data = await res.json();
      setUser(data.user);
    }
  }

  async function handleUpdateQty(dishId: string, quantity: number) {
    const res = await fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dish_id: dishId, quantity }),
    });
    if (res.ok) {
      setCart(await res.json());
    }
  }

  async function handleClearCart() {
    const res = await fetch("/api/cart", { method: "DELETE" });
    if (res.ok) {
      setCart(await res.json());
    }
  }

  async function handleCancelOrder(orderId: string) {
    const res = await fetch(`/api/orders/${orderId}`, { method: "DELETE" });
    if (res.ok) {
      await syncOrders();
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#1C1917]">
      <Masthead
        user={user}
        onCityChange={handleCityChange}
        onOpenDrawer={() => setDrawerOpen(true)}
      />

      <main className="mx-auto grid max-w-[1440px] grid-cols-1 lg:grid-cols-[62%_38%]">
        <div className="border-b lg:border-b-0 lg:border-r border-[#DDD4C7]">
          <GenieDesk
            user={user}
            onRequireAuth={() => setDrawerOpen(true)}
            onCartSync={syncCart}
            onOrderSync={syncOrders}
          />
        </div>

        <aside className="bg-[#F3EDE2] p-6 lg:sticky lg:top-0 lg:h-[calc(100vh-58px)] lg:overflow-y-auto">
          <KitchenTicket
            cart={cart}
            onUpdateQty={handleUpdateQty}
            onClearCart={handleClearCart}
            onOrderPlaced={async () => {
              await Promise.all([syncCart(), syncOrders()]);
            }}
          />
          <OrderTracker orders={orders} onCancelOrder={handleCancelOrder} />
        </aside>
      </main>

      <ProfileAuthDrawer
        open={drawerOpen}
        user={user}
        onClose={() => setDrawerOpen(false)}
        onAuthSuccess={async (u) => {
          setUser(u);
          await Promise.all([syncCart(), syncOrders()]);
        }}
        onLogout={async () => {
          await fetch("/api/auth/logout", { method: "POST" });
          setUser(null);
          setCart(null);
          setOrders([]);
          setDrawerOpen(false);
        }}
      />
    </div>
  );
}
