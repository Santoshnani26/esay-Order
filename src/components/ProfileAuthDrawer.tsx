"use client";

import { useState } from "react";
import { CITIES } from "@/lib/geo";
import type { UserProfile } from "./Masthead";

interface ProfileAuthDrawerProps {
  open: boolean;
  user: UserProfile | null;
  onClose: () => void;
  onAuthSuccess: (user: UserProfile) => void;
  onLogout: () => void;
}

const COMMON_ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "shellfish", "soy", "egg"];

export function ProfileAuthDrawer({
  open,
  user,
  onClose,
  onAuthSuccess,
  onLogout,
}: ProfileAuthDrawerProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("demo@twiggy.in");
  const [password, setPassword] = useState("twiggy123");
  const [name, setName] = useState("");
  const [city, setCity] = useState(user?.city ?? "Bengaluru");
  const [address, setAddress] = useState(user?.address ?? "");
  const [diet, setDiet] = useState(user?.diet ?? "veg");
  const [allergens, setAllergens] = useState<string[]>(user?.allergens ?? ["peanut"]);
  const [budget, setBudget] = useState(user?.budget ?? 500);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [evalToken, setEvalToken] = useState<string | null>(null);

  if (!open) return null;

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { email, password }
          : { email, password, name: name || "Twiggy Diner", city, address, diet, allergens, budget };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed");
      } else {
        onAuthSuccess(data.user);
        onClose();
      }
    } catch {
      setError("Network error");
    } finally {
      setSaving(false);
    }
  }

  async function handleProfileSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ city, address, diet, allergens, budget: Number(budget) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update profile");
      } else {
        onAuthSuccess(data.user);
        onClose();
      }
    } catch {
      setError("Network error");
    } finally {
      setSaving(false);
    }
  }

  async function generateEvalToken() {
    setError(null);
    const res = await fetch("/api/eval/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        diet: user?.diet ?? diet,
        allergens: user?.allergens ?? allergens,
        city: user?.city ?? city,
        budget: user?.budget ?? budget,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setEvalToken(data.token);
    } else {
      setError(data.error || "Could not mint token");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#1C1917]/30">
      <div className="h-full w-full max-w-md overflow-y-auto border-l border-[#DDD4C7] bg-[#FAF6F0] p-6">
        <div className="flex items-baseline justify-between border-b border-[#DDD4C7] pb-4">
          <div>
            <span className="font-mono-ledger text-[10px] uppercase tracking-[0.18em] text-[#6B6259]">
              {user ? "Diner Profile & MCP" : "Account Access"}
            </span>
            <h2 className="font-editorial text-2xl text-[#1C1917]">
              {user ? user.name : mode === "login" ? "Sign in to Twiggy" : "Create Diner Account"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="font-mono-ledger text-xs uppercase tracking-wider text-[#6B6259] hover:text-[#1C1917]"
          >
            Close [×]
          </button>
        </div>

        {error && (
          <div className="mt-4 border border-[#C84B31] bg-[#C84B31]/10 px-3 py-2 text-xs text-[#C84B31]">
            {error}
          </div>
        )}

        {!user ? (
          <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
            <div className="flex border-b border-[#DDD4C7] text-xs font-mono-ledger uppercase">
              <button
                type="button"
                onClick={() => setMode("login")}
                className={`pb-2 pr-4 ${
                  mode === "login"
                    ? "border-b-2 border-[#C84B31] text-[#1C1917]"
                    : "text-[#6B6259]"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode("register")}
                className={`pb-2 px-4 ${
                  mode === "register"
                    ? "border-b-2 border-[#C84B31] text-[#1C1917]"
                    : "text-[#6B6259]"
                }`}
              >
                Sign Up
              </button>
            </div>

            {mode === "register" && (
              <div>
                <label className="block text-xs text-[#6B6259] mb-1">Full Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Riya Sharma"
                  required
                  className="w-full border border-[#DDD4C7] bg-[#F3EDE2] px-3 py-2 text-sm focus:border-[#C84B31] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs text-[#6B6259] mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full border border-[#DDD4C7] bg-[#F3EDE2] px-3 py-2 text-sm focus:border-[#C84B31] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-[#6B6259] mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full border border-[#DDD4C7] bg-[#F3EDE2] px-3 py-2 text-sm focus:border-[#C84B31] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full bg-[#1C1917] px-4 py-2.5 font-mono-ledger text-xs uppercase tracking-wider text-[#FAF6F0] hover:bg-[#C84B31] transition-colors disabled:opacity-50"
            >
              {saving ? "Working..." : mode === "login" ? "Sign In" : "Create Account"}
            </button>

            <p className="font-mono-ledger text-[11px] text-[#6B6259]">
              Demo account prefilled: demo@twiggy.in / twiggy123
            </p>
          </form>
        ) : (
          <form onSubmit={handleProfileSave} className="mt-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#6B6259] mb-1">City</label>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full border border-[#DDD4C7] bg-[#F3EDE2] px-3 py-2 text-sm focus:border-[#C84B31] focus:outline-none"
                >
                  {CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#6B6259] mb-1">Default Budget (₹)</label>
                <input
                  type="number"
                  value={budget}
                  onChange={(e) => setBudget(Number(e.target.value))}
                  min={50}
                  className="w-full border border-[#DDD4C7] bg-[#F3EDE2] px-3 py-2 text-sm font-mono-ledger focus:border-[#C84B31] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#6B6259] mb-1">Delivery Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full border border-[#DDD4C7] bg-[#F3EDE2] px-3 py-2 text-sm focus:border-[#C84B31] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-[#6B6259] mb-1">Dietary Guardrail</label>
              <div className="grid grid-cols-4 gap-1.5 font-mono-ledger text-[11px]">
                {(["veg", "jain", "eggetarian", "nonveg"] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDiet(d)}
                    className={`border py-1.5 uppercase ${
                      diet === d
                        ? "border-[#C84B31] bg-[#C84B31] text-[#FAF6F0]"
                        : "border-[#DDD4C7] bg-[#F3EDE2] text-[#1C1917]"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#6B6259] mb-1.5">Blocked Allergens</label>
              <div className="flex flex-wrap gap-1.5">
                {COMMON_ALLERGENS.map((a) => {
                  const active = allergens.includes(a);
                  return (
                    <button
                      key={a}
                      type="button"
                      onClick={() => toggleAllergen(a)}
                      className={`border px-2.5 py-1 font-mono-ledger text-[11px] ${
                        active
                          ? "border-[#1C1917] bg-[#1C1917] text-[#FAF6F0]"
                          : "border-[#DDD4C7] bg-[#F3EDE2] text-[#6B6259]"
                      }`}
                    >
                      {active ? `✕ ${a}` : a}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 bg-[#1C1917] px-4 py-2 font-mono-ledger text-xs uppercase tracking-wider text-[#FAF6F0] hover:bg-[#C84B31] transition-colors"
              >
                {saving ? "Saving..." : "Save Profile"}
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="border border-[#DDD4C7] px-4 py-2 font-mono-ledger text-xs uppercase tracking-wider text-[#6B6259] hover:border-[#1C1917] hover:text-[#1C1917]"
              >
                Log Out
              </button>
            </div>
          </form>
        )}

        <div className="mt-8 border-t border-[#DDD4C7] pt-5">
          <div className="font-mono-ledger text-[10px] uppercase tracking-[0.18em] text-[#6B6259]">
            MCP Endpoint (/mcp)
          </div>
          <p className="mt-1 text-xs text-[#6B6259] leading-relaxed">
            Connect Claude Desktop, Cursor, or MCP Inspector via Streamable HTTP at{" "}
            <code className="font-mono-ledger text-[#1C1917]">/mcp</code> with a bearer token.
          </p>
          <button
            type="button"
            onClick={generateEvalToken}
            className="mt-3 border border-[#1C1917] px-3 py-1.5 font-mono-ledger text-[11px] uppercase tracking-wider text-[#1C1917] hover:bg-[#F3EDE2]"
          >
            Mint Fresh MCP Bearer Token
          </button>
          {evalToken && (
            <div className="mt-2 border border-[#DDD4C7] bg-[#F3EDE2] p-2.5 font-mono-ledger text-[10px] break-all text-[#1C1917]">
              Authorization: Bearer {evalToken}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
