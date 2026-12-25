"use client";

import { useEffect, useRef, useState } from "react";
import type { ToolTraceEvent } from "@/lib/genie-agent";
import { ToolTraceRow } from "./ToolTraceRow";
import type { UserProfile } from "./Masthead";

export interface UiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  traces?: ToolTraceEvent[];
}

interface GenieDeskProps {
  user: UserProfile | null;
  onRequireAuth: () => void;
  onCartSync: () => Promise<void>;
  onOrderSync: () => Promise<void>;
}

const STARTER_PROMPTS = [
  "Order something spicy under ₹300 that arrives in 30 minutes",
  "Get me a light Jain lunch",
  "Something nice",
  "Order 10 paneer dishes for the office",
];

export function GenieDesk({
  user,
  onRequireAuth,
  onCartSync,
  onOrderSync,
}: GenieDeskProps) {
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function sendPrompt(text: string) {
    const trimmed = text.trim();
    if (!trimmed || streaming) return;
    if (!user) {
      onRequireAuth();
      return;
    }

    const userMsg: UiMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      content: trimmed,
    };
    const assistantId = `a_${Date.now()}`;
    const assistantMsg: UiMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      traces: [],
    };

    const nextHistory = [...messages, userMsg];
    setMessages([...nextHistory, assistantMsg]);
    setInput("");
    setStreaming(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      if (!res.ok || !res.body) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: "Unable to reach Genie. Please sign in and try again." }
              : m
          )
        );
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n\n");
        buffer = lines.pop() ?? "";

        for (const chunk of lines) {
          const line = chunk.trim();
          if (!line.startsWith("data: ")) continue;
          const event = JSON.parse(line.slice(6));

          if (event.type === "tool_call") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, traces: [...(m.traces ?? []), event.trace] }
                  : m
              )
            );
          } else if (event.type === "tool_result") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      traces: (m.traces ?? []).map((t) =>
                        t.id === event.trace.id ? event.trace : t
                      ),
                    }
                  : m
              )
            );
          } else if (event.type === "text") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, content: m.content + event.delta }
                  : m
              )
            );
          } else if (event.type === "cart_update") {
            await onCartSync();
          } else if (event.type === "order_update") {
            await onOrderSync();
          } else if (event.type === "error") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, content: `Error: ${event.message}` }
                  : m
              )
            );
          }
        }
      }
    } finally {
      setStreaming(false);
    }
  }

  return (
    <section
      aria-label="Genie Ordering Desk"
      className="flex flex-col justify-between min-h-[calc(100vh-58px)]"
    >
      <div className="px-5 pt-6 pb-4 border-b border-[#DDD4C7]">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <span className="font-mono-ledger text-[10px] uppercase tracking-[0.18em] text-[#6B6259]">
              01 / Genie Ordering Desk
            </span>
            <h1 className="font-editorial text-4xl tracking-tight text-[#1C1917] mt-1">
              What are we cooking up{user ? `, ${user.name.split(" ")[0]}` : ""}?
            </h1>
          </div>
          <span className="font-mono-ledger text-[11px] text-[#6B6259]">
            120 kitchens · 6 cities · code-enforced guardrails
          </span>
        </div>

        {messages.length === 0 && (
          <div className="mt-5 flex flex-wrap gap-2">
            {STARTER_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => sendPrompt(p)}
                className="border border-[#DDD4C7] bg-[#F3EDE2] px-3 py-1.5 text-left text-xs text-[#1C1917] hover:border-[#C84B31] transition-colors"
              >
                “{p}”
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-6 space-y-6">
        {messages.length === 0 && (
          <div className="max-w-xl text-sm text-[#6B6259] leading-relaxed">
            Genie searches open kitchens in your city, filters out your blocked allergens and
            incompatible dishes in code, previews your ticket with a confirmation ID, and waits for
            your explicit <span className="font-mono-ledger text-[#1C1917]">yes</span> before
            placing an order.
          </div>
        )}

        {messages.map((m, idx) => (
          <article key={m.id} className="space-y-2">
            <div className="flex items-baseline gap-3">
              <span className="font-mono-ledger text-[10px] uppercase tracking-[0.16em] text-[#6B6259]">
                {String(idx + 1).padStart(2, "0")} ·{" "}
                {m.role === "user" ? "YOU" : "GENIE"}
              </span>
            </div>

            {m.traces && m.traces.length > 0 && (
              <div className="border-b border-[#DDD4C7] mb-2">
                {m.traces.map((t) => (
                  <ToolTraceRow key={t.id} trace={t} />
                ))}
              </div>
            )}

            <div
              className={`max-w-2xl whitespace-pre-wrap text-[15px] leading-relaxed ${
                m.role === "user" ? "font-medium text-[#1C1917]" : "text-[#1C1917]"
              }`}
            >
              {m.content || (streaming && m.role === "assistant" ? "Checking kitchens..." : "")}
            </div>
          </article>
        ))}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendPrompt(input);
        }}
        className="border-t border-[#DDD4C7] bg-[#FAF6F0] px-5 py-4"
      >
        <div className="flex items-stretch gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              user
                ? `Order in ${user.city} (e.g. "make it two", "yes, confirm")...`
                : "Sign in to start ordering with Genie..."
            }
            className="flex-1 border border-[#DDD4C7] bg-[#F3EDE2] px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#6B6259] focus:border-[#C84B31] focus:outline-none"
          />
          <button
            type="submit"
            disabled={streaming || !input.trim()}
            className="bg-[#1C1917] px-5 py-2.5 font-mono-ledger text-xs uppercase tracking-wider text-[#FAF6F0] hover:bg-[#C84B31] transition-colors disabled:opacity-40"
          >
            {streaming ? "Working" : "Dispatch"}
          </button>
        </div>
      </form>
    </section>
  );
}
