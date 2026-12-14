"use client";

import React, { useEffect, useState } from "react";
import { RefreshCw, Cpu, Coins } from "lucide-react";
import { adminApi } from "@/lib/api-client";
import type { AdminAiUsageReport } from "@/types/admin";
import { adminDate, adminErrorMessage } from "./admin-ui";
import { ErrorAlert } from "@/components/ui/error-states";
import { LoadingSpinner } from "@/components/ui/loading-states";
import { AiUsageCharts } from "./ai-usage-charts";

/** Args: nullable provider decimal USD. Output: display-only cost, unknown stays explicit. Errors: none for validated input. */
function usd(value: string | null): string {
  return value === null ? "Chưa có giá" : new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", minimumFractionDigits: 4, maximumFractionDigits: 12,
  }).format(Number(value));
}

/** Args: view=table or charts. Input: Admin-only Java local or historical aggregates.
 * Output: independent token/USD panel with source and 1/7/30-day filters.
 * Errors: loading/retry shown locally; abort/stale responses cannot replace the current period. */
export function AiUsagePanel({ view = "table" }: { view?: "table" | "charts" }): React.JSX.Element {
  const [days, setDays] = useState<1 | 7 | 30>(view === "charts" ? 30 : 7);
  const [source, setSource] = useState<"LOCAL" | "OPENROUTER">(view === "charts" ? "OPENROUTER" : "LOCAL");
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<AdminAiUsageReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect((): (() => void) => {
    const controller = new AbortController();
    let active = true;
    adminApi.getAiUsage(days, controller.signal, source)
      .then((result) => { if (active) { setData(result); setError(null); } })
      .catch((cause: unknown) => { if (active) setError(adminErrorMessage(cause)); });
    return (): void => { active = false; controller.abort(); };
  }, [days, revision, source]);

  /** Args: none. Output: void; refreshes only accounting, never calls a model. Errors: displayed by effect. */
  function refresh(): void { setData(null); setError(null); setRevision((value) => value + 1); }

  const metrics = data ? [
    { label: "Token đầu vào", value: data.totals.inputTokens.toLocaleString("vi-VN") },
    { label: "Token đầu ra", value: data.totals.outputTokens.toLocaleString("vi-VN") },
    { label: "Tổng token", value: data.totals.totalTokens.toLocaleString("vi-VN") },
    { label: "Lượt gọi ghi nhận", value: data.totals.requestCount.toLocaleString("vi-VN") },
    { label: "Chi phí ghi nhận (USD)", value: usd(data.totals.costUsd) },
  ] : [];

  return <section aria-labelledby="ai-usage-title" className="rounded-2xl border border-slate-200 bg-white shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 p-5">
      <div className="flex items-start gap-3"><span className="rounded-xl bg-red-50 p-3 text-red-700"><Cpu size={22} /></span><div>
        <h2 id="ai-usage-title" className="text-lg font-bold text-slate-900">Sử dụng AI &amp; chi phí</h2>
        <p className="mt-1 text-sm text-slate-500">Token và chi phí thực tế từ các phản hồi OpenRouter được hệ thống ghi nhận.</p>
      </div></div>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="ai-usage-source" className="sr-only">Nguồn dữ liệu</label>
        <select id="ai-usage-source" value={source} onChange={(event) => { setData(null); setError(null); setSource(event.target.value as "LOCAL" | "OPENROUTER"); }} className="max-w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"><option value="LOCAL">Ghi nhận trong hệ thống</option><option value="OPENROUTER">Lịch sử OpenRouter</option></select>
        <label htmlFor="ai-usage-period" className="text-sm font-medium text-slate-600">Thời gian</label>
        <select id="ai-usage-period" value={days} onChange={(event) => { setData(null); setError(null); setDays(Number(event.target.value) as 1 | 7 | 30); }} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
          <option value={1}>{source === "LOCAL" ? "24 giờ qua" : "1 ngày đã hoàn tất"}</option><option value={7}>7 ngày qua</option><option value={30}>30 ngày qua</option>
        </select>
        <button type="button" onClick={refresh} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-50"><RefreshCw size={16} />Làm mới</button>
      </div>
    </div>
    <div className="space-y-5 p-5" aria-live="polite" aria-busy={!data && !error}>
      {source === "OPENROUTER" && <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">Lịch sử của key StudyFlow trên OpenRouter, theo ngày UTC đã hoàn tất; không bao gồm hôm nay. Cần Management API key có quyền đọc Activity trên máy chủ.</p>}
      {error && <ErrorAlert message={error} onRetry={refresh} />}
      {!data && !error && <LoadingSpinner text="Đang tải thống kê AI..." />}
      {data && <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{metrics.map((metric, index) => <div key={metric.label} className={`min-w-0 rounded-xl border p-4 ${index === 4 ? "border-red-100 bg-red-50" : "border-slate-100 bg-slate-50"}`}>
          <p className="text-xs font-semibold text-slate-500">{metric.label}</p><p className={`mt-2 break-words text-2xl font-extrabold tabular-nums ${index === 4 ? "text-red-700" : "text-slate-900"}`}>{metric.value}</p>
        </div>)}</div>
        {(data.totals.unmeasuredRequests > 0 || data.totals.unpricedRequests > 0) && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          Số liệu chưa đầy đủ: {data.totals.unmeasuredRequests.toLocaleString("vi-VN")} lượt chưa có token, {data.totals.unpricedRequests.toLocaleString("vi-VN")} lượt chưa có chi phí. Tổng trên chỉ cộng các giá trị đã được cung cấp.
        </p>}
        {data.models.length === 0 ? <div className="rounded-xl bg-slate-50 p-8 text-center"><Coins className="mx-auto mb-3 text-slate-400" /><p className="font-semibold text-slate-700">Chưa có lượt sử dụng AI được ghi nhận trong khoảng này</p><p className="mt-1 text-sm text-slate-500">{source === "LOCAL" ? "Số liệu sẽ xuất hiện khi hệ thống nhận phản hồi từ mô hình sau khi bật thống kê." : "OpenRouter không trả hoạt động cho key StudyFlow trong khoảng được chọn."}</p></div> : view === "charts" ? <AiUsageCharts data={data} /> : <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm"><caption className="sr-only">Token và chi phí theo mô hình AI</caption><thead className="bg-slate-50 text-xs text-slate-500"><tr>{["Mô hình", "Lượt gọi", "Token đầu vào", "Token đầu ra", "Tổng token", "Chi phí (USD)"].map((label) => <th key={label} className="whitespace-nowrap px-4 py-3 font-semibold">{label}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{data.models.map((item) => <tr key={item.model}><th scope="row" className="max-w-72 break-words px-4 py-4 font-semibold text-slate-800">{item.model}{(item.unpricedRequests > 0 || item.unmeasuredRequests > 0) && <span className="mt-1 block text-xs font-normal text-amber-700">Có lượt chưa đủ số liệu</span>}</th>{[item.requestCount, item.inputTokens, item.outputTokens, item.totalTokens].map((value, index) => <td key={index} className="px-4 py-4 tabular-nums text-slate-600">{value.toLocaleString("vi-VN")}</td>)}<td className="whitespace-nowrap px-4 py-4 font-semibold tabular-nums text-red-700">{usd(item.costUsd)}</td></tr>)}</tbody>
          </table></div>}
        <div className="flex flex-wrap justify-between gap-2 text-xs leading-relaxed text-slate-500"><p>{source === "LOCAL" ? `Thu thập từ: ${data.recordedSince ? adminDate(data.recordedSince) : "chưa có dữ liệu"}. Chọn nguồn Lịch sử OpenRouter để xem dữ liệu trước đây.` : "Nguồn: Activity của OpenRouter, chỉ key StudyFlow hiện tại."}</p><p>Từ {adminDate(data.from)} đến {adminDate(data.to)}</p></div>
      </>}
    </div>
  </section>;
}
