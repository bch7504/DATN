import React from "react";
import type { AdminAiUsageReport } from "@/types/admin";

/** Args: validated AI aggregate. Output: token input/output donut and stacked model bars.
 * Input: selected real-data source/period only. Errors: none; zero token counts keep an empty track. */
export function AiUsageCharts({ data }: { data: AdminAiUsageReport }): React.JSX.Element {
  const { totals } = data;
  const inputPercent = totals.totalTokens ? totals.inputTokens / totals.totalTokens * 100 : 0;
  const outputPercent = totals.totalTokens ? totals.outputTokens / totals.totalTokens * 100 : 0;
  const maximum = Math.max(1, ...data.models.map((item) => item.totalTokens));
  return <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
    <section aria-labelledby="token-chart-title" className="rounded-xl border border-slate-100 p-5">
      <h3 id="token-chart-title" className="font-bold text-slate-900">Phân bố token</h3>
      <p className="mt-1 text-sm text-slate-500">Token đầu vào và đầu ra của các lượt gọi AI.</p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-5">
        <div className="relative h-48 w-48 shrink-0">
          <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90" role="img" aria-label={`${totals.inputTokens} token đầu vào, ${totals.outputTokens} token đầu ra`}>
            <circle cx="80" cy="80" r="62" fill="none" stroke="#f1f5f9" strokeWidth="20" />
            <circle cx="80" cy="80" r="62" fill="none" stroke="#d71920" strokeWidth="20" pathLength="100" strokeDasharray={`${inputPercent} ${100-inputPercent}`} />
            <circle cx="80" cy="80" r="62" fill="none" stroke="#f4c300" strokeWidth="20" pathLength="100" strokeDasharray={`${outputPercent} ${100-outputPercent}`} strokeDashoffset={-inputPercent} />
          </svg>
          <div aria-hidden="true" className="absolute inset-0 flex flex-col items-center justify-center"><span className="max-w-32 break-words text-center text-2xl font-extrabold tabular-nums text-slate-900">{totals.totalTokens.toLocaleString("vi-VN")}</span><span className="mt-1 text-xs text-slate-500">tổng token</span></div>
        </div>
        <ul className="min-w-36 flex-1 space-y-4">{[{label:"Đầu vào",value:totals.inputTokens,color:"bg-red-600",percent:inputPercent},{label:"Đầu ra",value:totals.outputTokens,color:"bg-yellow-400",percent:outputPercent}].map((item) => <li key={item.label}><span className="flex items-center gap-2 text-sm text-slate-500"><span className={`h-2.5 w-2.5 rounded-full ${item.color}`} />{item.label}</span><strong className="mt-1 block text-lg tabular-nums text-slate-900">{item.value.toLocaleString("vi-VN")} <span className="text-xs font-normal text-slate-400">({item.percent.toFixed(1)}%)</span></strong></li>)}</ul>
      </div>
    </section>
    <section aria-labelledby="model-token-chart-title" className="min-w-0 rounded-xl border border-slate-100 p-5">
      <h3 id="model-token-chart-title" className="font-bold text-slate-900">Token theo mô hình</h3>
      <p className="mt-1 text-sm text-slate-500">Mỗi thanh gồm token đầu vào (đỏ) và đầu ra (vàng).</p>
      <ul className="mt-6 max-h-80 space-y-5 overflow-y-auto pr-1">{[...data.models].sort((a,b) => b.totalTokens-a.totalTokens).map((item) => <li key={item.model}>
        <div className="mb-2 flex items-start justify-between gap-3 text-sm"><span className="min-w-0 break-words text-slate-600">{item.model}</span><strong className="shrink-0 tabular-nums text-slate-900">{item.totalTokens.toLocaleString("vi-VN")}</strong></div>
        <div className="flex h-3 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`${item.model}: ${item.inputTokens} token đầu vào, ${item.outputTokens} token đầu ra`}><span className="h-full bg-red-600" style={{width:`${item.inputTokens/maximum*100}%`}} /><span className="h-full bg-yellow-400" style={{width:`${item.outputTokens/maximum*100}%`}} /></div>
      </li>)}</ul>
    </section>
  </div>;
}
