"use client";

import { CITIES } from "@/lib/geo";

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  city: string;
  address: string;
  diet: string;
  allergens: string[];
  budget: number;
}

interface MastheadProps {
  user: UserProfile | null;
  onCityChange: (city: string) => void;
  onOpenDrawer: () => void;
}

export function Masthead({ user, onCityChange, onOpenDrawer }: MastheadProps) {
  return (
    <header className="border-b border-[#DDD4C7] bg-[#FAF6F0]">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 py-3">
        <div className="flex items-center gap-4">
          <div className="flex items-baseline gap-2.5">
            <span className="font-editorial text-2xl tracking-tight text-[#1C1917]">
              Twiggy
            </span>
            <span className="font-mono-ledger text-[11px] uppercase tracking-[0.16em] text-[#C84B31]">
              / Genie
            </span>
          </div>

          <span className="hidden h-4 w-px bg-[#DDD4C7] sm:inline-block" />

          {user && (
            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="city-select" className="text-[#6B6259]">
                Dispatch:
              </label>
              <select
                id="city-select"
                value={user.city}
                onChange={(e) => onCityChange(e.target.value)}
                className="border border-[#DDD4C7] bg-[#F3EDE2] px-2 py-1 font-mono-ledger text-[11px] text-[#1C1917] focus:border-[#C84B31] focus:outline-none"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="flex items-center gap-4">
          {user && (
            <div className="hidden md:flex items-center gap-2 font-mono-ledger text-[11px] uppercase tracking-wider text-[#6B6259]">
              <span className="border border-[#DDD4C7] px-2 py-0.5 text-[#1C1917]">
                {user.diet}
              </span>
              <span>
                {user.allergens.length > 0
                  ? `NO ${user.allergens.join(", ")}`
                  : "NO ALLERGENS"}
              </span>
              <span>·</span>
              <span>BUDGET ₹{user.budget}</span>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenDrawer}
            className="border border-[#1C1917] px-3 py-1.5 font-mono-ledger text-[11px] uppercase tracking-wider text-[#1C1917] hover:bg-[#1C1917] hover:text-[#FAF6F0] transition-colors"
          >
            {user ? `${user.name.split(" ")[0]} · Profile & MCP` : "Sign In / Profile"}
          </button>
        </div>
      </div>
    </header>
  );
}
