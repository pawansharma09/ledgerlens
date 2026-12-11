"use client";

import React, { useMemo } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DocumentRecord } from "@/types/document";
import { formatMoney } from "@/lib/validation/engine";

interface AnalyticsChartsProps {
  documents: DocumentRecord[];
}

export function AnalyticsCharts({ documents }: AnalyticsChartsProps) {
  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    for (const doc of documents) {
      const key = doc.data.category || "Other";
      map.set(key, (map.get(key) ?? 0) + (doc.data.totalAmount || 0));
    }
    return Array.from(map.entries())
      .map(([category, spend]) => ({
        category: category.replace(" & ", "/"),
        fullCategory: category,
        spend: Math.round(spend * 100) / 100,
      }))
      .sort((a, b) => b.spend - a.spend);
  }, [documents]);

  const monthlyData = useMemo(() => {
    const map = new Map<string, number>();
    for (const doc of documents) {
      const dateStr = doc.data.issueDate;
      if (!/^\d{4}-\d{2}/.test(dateStr)) continue;
      const monthKey = dateStr.slice(0, 7);
      map.set(monthKey, (map.get(monthKey) ?? 0) + (doc.data.totalAmount || 0));
    }

    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([monthKey, spend]) => {
        const [year, month] = monthKey.split("-");
        const label = new Date(Number(year), Number(month) - 1, 1).toLocaleDateString("en-US", {
          month: "short",
          year: "2-digit",
        });
        return {
          month: label,
          spend: Math.round(spend * 100) / 100,
        };
      });
  }, [documents]);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {/* Spend by Category */}
      <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Spend by Category
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Aggregated invoice totals across cost centers
            </p>
          </div>
        </div>
        <div className="h-60 w-full">
          {categoryData.length === 0 ? (
            <EmptyChartState message="No categorized spend data yet" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  horizontal={false}
                  stroke="rgba(148, 163, 184, 0.2)"
                />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="category"
                  width={135}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(99, 102, 241, 0.08)" }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0]?.payload as {
                      fullCategory: string;
                      spend: number;
                    };
                    return (
                      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {item.fullCategory}
                        </div>
                        <div className="mt-0.5 font-mono text-indigo-600 dark:text-indigo-400">
                          {formatMoney(item.spend, "USD")}
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="spend" fill="#4f46e5" radius={[0, 6, 6, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Monthly Spend Trend */}
      <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Monthly Spend Trend
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Invoiced spend distribution by issue period
            </p>
          </div>
        </div>
        <div className="h-60 w-full">
          {monthlyData.length === 0 ? (
            <EmptyChartState message="No dated invoices available" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={monthlyData}
                margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
              >
                <defs>
                  <linearGradient id="spendGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="rgba(148, 163, 184, 0.2)"
                />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0]?.payload as { month: string; spend: number };
                    return (
                      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {item.month}
                        </div>
                        <div className="mt-0.5 font-mono text-indigo-600 dark:text-indigo-400">
                          {formatMoney(item.spend, "USD")}
                        </div>
                      </div>
                    );
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="spend"
                  stroke="#4f46e5"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#spendGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}

function EmptyChartState({ message }: { message: string }) {
  return (
    <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-400 dark:border-slate-800">
      {message}
    </div>
  );
}
