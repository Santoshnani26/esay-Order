"use client";

import { useState } from "react";
import type { ToolTraceEvent } from "@/lib/genie-agent";

export function ToolTraceRow({ trace }: { trace: ToolTraceEvent }) {
  const [open, setOpen] = useState(false);

  const statusLabel =
    trace.status === "running"
      ? "RUN"
      : trace.status === "error"
      ? "BLOCKED"
      : "OK";

  const statusColor =
    trace.status === "running"
      ? "text-[#6B6259]"
      : trace.status === "error"
      ? "text-[#C84B31]"
      : "text-[#1C1917]";

  return (
    <div className="border-t border-[#DDD4C7] py-1.5 font-mono-ledger text-[11px]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 text-left hover:bg-[#F3EDE2]/70 px-1 py-0.5 transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className={`font-medium tracking-wider ${statusColor}`}>
            [{statusLabel}]
          </span>
          <span className="font-medium text-[#1C1917] truncate">{trace.name}</span>
          <span className="text-[#6B6259] truncate">
            {Object.keys(trace.args).length > 0
              ? JSON.stringify(trace.args)
              : "()"}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0 text-[#6B6259]">
          {trace.durationMs !== undefined && <span>{trace.durationMs}ms</span>}
          <span>{open ? "−" : "+"}</span>
        </div>
      </button>

      {open && (
        <div className="mt-1.5 bg-[#F3EDE2] border border-[#DDD4C7] p-2.5 text-[11px] leading-relaxed overflow-x-auto">
          <div className="text-[#6B6259] uppercase tracking-wider text-[10px] mb-1">
            Arguments
          </div>
          <pre className="whitespace-pre-wrap text-[#1C1917] mb-2">
            {JSON.stringify(trace.args, null, 2)}
          </pre>
          {trace.error && (
            <>
              <div className="text-[#C84B31] uppercase tracking-wider text-[10px] mb-1">
                Guardrail / Error
              </div>
              <pre className="whitespace-pre-wrap text-[#C84B31]">{trace.error}</pre>
            </>
          )}
          {trace.result !== undefined && (
            <>
              <div className="text-[#6B6259] uppercase tracking-wider text-[10px] mb-1">
                Result
              </div>
              <pre className="whitespace-pre-wrap text-[#1C1917] max-h-48 overflow-y-auto">
                {JSON.stringify(trace.result, null, 2)}
              </pre>
            </>
          )}
        </div>
      )}
    </div>
  );
}
