import { CheckCircle2, Database } from "lucide-react";

import type { NumericValue, SaveAssetResponse } from "../types/api";

function formatNumber(value: NumericValue, unit: string) {
  if (value === null || value === undefined || value === "") {
    return "Not available";
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return `${value} ${unit}`;
  }
  return `${numeric.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${unit}`;
}

interface SummaryCardProps {
  result: SaveAssetResponse;
}

export default function SummaryCard({ result }: SummaryCardProps) {
  const { summary } = result;
  const capacity =
    summary.technology_type === "solar"
      ? formatNumber(summary.installed_capacity_kwp, "kWp")
      : formatNumber(summary.total_nominal_power_kw, "kW");

  return (
    <section className="rounded-lg border border-emerald-200 bg-emerald-50 p-6 shadow-sm">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            Asset configuration saved
          </div>
          <h2 className="mt-3 text-2xl font-semibold text-slate-950">
            {summary.asset_name || summary.model || "Renewable asset"}
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-700">
            {summary.manufacturer} {summary.model ? `- ${summary.model}` : ""} for {summary.site_name}
          </p>
        </div>

        <div className="grid gap-3 text-sm sm:grid-cols-2 lg:min-w-[420px]">
          <div className="rounded-md bg-white p-4">
            <span className="block text-xs font-medium uppercase text-slate-500">Customer ID</span>
            <span className="mt-1 block break-all font-mono text-slate-900">{result.customer_id}</span>
          </div>
          <div className="rounded-md bg-white p-4">
            <span className="block text-xs font-medium uppercase text-slate-500">Asset ID</span>
            <span className="mt-1 block font-mono text-slate-900">{result.asset_id}</span>
          </div>
          <div className="rounded-md bg-white p-4">
            <span className="block text-xs font-medium uppercase text-slate-500">Capacity</span>
            <span className="mt-1 block font-semibold text-slate-900">{capacity}</span>
          </div>
          <div className="rounded-md bg-white p-4">
            <span className="flex items-center gap-2 text-xs font-medium uppercase text-slate-500">
              <Database className="h-3.5 w-3.5" aria-hidden="true" />
              Asset Table
            </span>
            <span className="mt-1 block break-all font-mono text-slate-900">{result.asset_table_name}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
