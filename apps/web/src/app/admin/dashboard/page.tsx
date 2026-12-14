"use client";

import React, { useEffect, useState } from "react";
import { adminApi } from "@/lib/api-client";
import type { AdminDashboard } from "@/types/admin";
import { AdminHeader, adminErrorMessage } from "@/components/admin/admin-ui";
import { ErrorAlert } from "@/components/ui/error-states";
import { LoadingSpinner } from "@/components/ui/loading-states";
import { AiUsagePanel } from "@/components/admin/ai-usage-panel";
import { RefreshCw } from "lucide-react";
import { OperationalCharts } from "@/components/admin/operational-charts";

/** Args: none. Input: Java Admin usage/dashboard APIs. Output: token/cost and operational charts. Errors: isolated per section; no navigation shortcuts or fabricated history. */
export default function AdminDashboardPage(): React.JSX.Element {
  const [data, setData] = useState<AdminDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect((): (() => void) => {
    let active = true;
    adminApi.getDashboard().then((result) => { if (active) { setData(result); setError(null); } })
      .catch((cause: unknown) => { if (active) setError(adminErrorMessage(cause)); });
    return (): void => { active = false; };
  }, [reload]);

  return <div className="space-y-6">
    <AdminHeader title="Tổng quan hệ thống" description="Theo dõi mức sử dụng token và chi phí AI theo thời gian, mô hình." />
    <AiUsagePanel view="charts" />
    <section className="space-y-4" aria-labelledby="operational-stats-title"><div className="flex flex-wrap items-center justify-between gap-3"><h2 id="operational-stats-title" className="text-lg font-bold text-slate-900">Thống kê vận hành</h2><button type="button" onClick={() => { setData(null); setError(null); setReload((value) => value + 1); }} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold"><RefreshCw size={16} />Cập nhật số liệu</button></div>
    {error && <ErrorAlert message={error} onRetry={() => { setError(null); setData(null); setReload((value) => value + 1); }} />}
    {!error && !data && <div className="py-12"><LoadingSpinner size="lg" text="Đang tải tổng quan..." /></div>}
    {data && <OperationalCharts data={data} />}
    </section>
  </div>;
}
