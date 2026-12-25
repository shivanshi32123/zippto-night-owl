import React from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import type { AnalyticsData } from '../types';
import { fmtInt, fmtInr, fmtSignedInr, fmtPValue } from '../utils/format';

interface BonusViewProps {
  data: AnalyticsData;
}

export const BonusView: React.FC<BonusViewProps> = ({ data }) => {
  const dh = data.bonus.daytime_habit;
  const fc = data.bonus.forecast;

  const chartData = [
    ...fc.historical.map((h) => ({
      week_label: h.week_label,
      actual: h.orders,
      forecast: null as number | null,
      ci_range: null as [number, number] | null,
    })),
    {
      week_label: fc.historical[fc.historical.length - 1].week_label,
      actual: fc.historical[fc.historical.length - 1].orders,
      forecast: fc.historical[fc.historical.length - 1].orders,
      ci_range: [
        fc.historical[fc.historical.length - 1].orders,
        fc.historical[fc.historical.length - 1].orders,
      ] as [number, number],
    },
    ...fc.projected.map((p) => ({
      week_label: p.week_label,
      actual: null as number | null,
      forecast: p.forecast_orders,
      ci_range: [p.ci_low, p.ci_high] as [number, number],
    })),
  ];

  // Deduplicate boundary week cleanly
  const mergedChartData: Array<{
    week_label: string;
    actual: number | null;
    forecast: number | null;
    ci_range: [number, number] | null;
  }> = [];
  for (const row of chartData) {
    const existing = mergedChartData.find((r) => r.week_label === row.week_label);
    if (existing) {
      if (row.forecast !== null) existing.forecast = row.forecast;
      if (row.ci_range !== null) existing.ci_range = row.ci_range;
    } else {
      mergedChartData.push({ ...row });
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-xs font-medium text-slate-500">Bonus analysis · Habit spillover &amp; 4-week forecast</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Daytime Habit Spillover &amp; 4-Week Night Demand Forecast
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 max-w-3xl">
          Testing Growth&rsquo;s second claim — whether night ordering creates a daytime habit — plus a 4-week OLS forecast of night demand against the network break-even line.
        </p>
      </div>

      {/* Daytime Habit Spillover */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-base font-semibold text-slate-900">
            1. Do Night Users Order More During the Day? (DiD Check)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Compares change in daytime orders (W9–W16 vs W1–W8) for night buyers vs non-night users.
          </p>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-2 text-left">Cohort</th>
                <th className="py-2 text-right">Pre (W1–W8)</th>
                <th className="py-2 text-right">Post (W9–W16)</th>
                <th className="py-2 text-right">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-2.5 text-slate-800">Night buyers ({fmtInt(dh.night_buyers_n)})</td>
                <td className="py-2.5 text-right font-mono tabular-nums">{dh.night_buyer_pre_day_orders.toFixed(3)}</td>
                <td className="py-2.5 text-right font-mono tabular-nums">{dh.night_buyer_post_day_orders.toFixed(3)}</td>
                <td className="py-2.5 text-right font-mono tabular-nums text-orange-700">
                  {(dh.night_buyer_post_day_orders - dh.night_buyer_pre_day_orders).toFixed(4)}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 text-slate-800">Non-night users ({fmtInt(dh.non_night_buyers_n)})</td>
                <td className="py-2.5 text-right font-mono tabular-nums">{dh.non_night_pre_day_orders.toFixed(3)}</td>
                <td className="py-2.5 text-right font-mono tabular-nums">{dh.non_night_post_day_orders.toFixed(3)}</td>
                <td className="py-2.5 text-right font-mono tabular-nums text-teal-700">
                  +{(dh.non_night_post_day_orders - dh.non_night_pre_day_orders).toFixed(4)}
                </td>
              </tr>
            </tbody>
          </table>
          <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600 leading-relaxed">
            <strong>DiD estimate:</strong>{' '}
            <span className="font-mono font-semibold text-slate-900">
              {dh.did_stats.diff.toFixed(4)} orders/user
            </span>{' '}
            (95% CI [{dh.did_stats.ci_low.toFixed(4)}, {dh.did_stats.ci_high.toFixed(4)}], p ={' '}
            {fmtPValue(dh.did_stats.p_value)}). No positive daytime spillover detected.
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              2. Causal Spillover Check (Randomized ITT)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 mb-4">
              Free-delivery night experiment avoids selection bias by comparing all assigned users on daytime orders.
            </p>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="flex justify-between py-2.5">
                <dt className="text-slate-600">Post-launch day orders (Free − Ctrl)</dt>
                <dd className="font-mono tabular-nums font-semibold">
                  +{dh.itt_day_post_orders.diff.toFixed(4)} (p = {fmtPValue(dh.itt_day_post_orders.p_value)})
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-slate-600">Day orders DiD (Free − Ctrl)</dt>
                <dd className="font-mono tabular-nums font-semibold">
                  +{dh.itt_day_diff_orders.diff.toFixed(4)} (p = {fmtPValue(dh.itt_day_diff_orders.p_value)})
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-slate-600">95% CI on causal DiD</dt>
                <dd className="font-mono tabular-nums text-xs text-slate-500">
                  [{dh.itt_day_diff_orders.ci_low.toFixed(4)}, {dh.itt_day_diff_orders.ci_high.toFixed(4)}]
                </dd>
              </div>
            </dl>
          </div>
          <p className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600 leading-relaxed">
            <strong>Takeaway:</strong> Both observational DiD and causal ITT show no statistically significant daytime order lift from night usage or free-delivery incentives.
          </p>
        </div>
      </div>

      {/* 4-Week Demand Forecast */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              4-Week Night Demand Forecast (W17–W20, OLS with 95% Prediction Interval)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Trend slope: <span className="font-mono font-semibold text-orange-700">{fc.slope_per_week} orders/week</span> (R² = {fc.r_squared.toFixed(3)}) — driven by fading launch novelty.
              Network break-even requires <span className="font-mono font-semibold text-slate-900">{fmtInt(fc.breakeven_weekly_orders)} orders/week</span> across 16 stores.
            </p>
          </div>
        </div>
        <div className="h-[290px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={mergedChartData} margin={{ top: 10, right: 20, bottom: 0, left: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="week_label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={{ stroke: '#e2e8f0' }} />
              <YAxis domain={[2800, 5600]} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(v) => fmtInt(v)} />
              <Tooltip
                contentStyle={{ borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12, fontFamily: 'IBM Plex Mono, monospace' }}
                formatter={(v: any, n: any) => {
                  if (Array.isArray(v)) return [`${fmtInt(v[0])} – ${fmtInt(v[1])}`, '95% PI'];
                  return [fmtInt(Number(v)), n];
                }}
              />
              <ReferenceLine
                y={fc.breakeven_weekly_orders}
                stroke="#0f766e"
                strokeDasharray="5 5"
                label={{ value: `Break-even (${fmtInt(fc.breakeven_weekly_orders)}/wk)`, position: 'insideTopRight', fill: '#0f766e', fontSize: 11 }}
              />
              <Area dataKey="ci_range" name="95% PI" fill="#dbeafe" stroke="none" fillOpacity={0.7} />
              <Line type="monotone" dataKey="actual" name="Actual Night Orders" stroke="#1e293b" strokeWidth={2.5} dot={{ r: 3.5 }} connectNulls={false} />
              <Line type="monotone" dataKey="forecast" name="Forecast" stroke="#2563eb" strokeWidth={2.5} strokeDasharray="4 4" dot={{ r: 3.5 }} connectNulls={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-5 overflow-x-auto border-t border-slate-200 pt-4">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs font-medium text-slate-500 border-b border-slate-100">
                <th className="py-2 text-left">Forecast Week</th>
                <th className="py-2 text-left">Week Start</th>
                <th className="py-2 text-right">Projected Orders</th>
                <th className="py-2 text-right">95% Prediction Interval</th>
                <th className="py-2 text-right">Projected Weekly CM</th>
                <th className="py-2 text-right">Projected CM / Ord</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fc.projected.map((p) => (
                <tr key={p.week}>
                  <td className="py-2.5 font-mono font-medium text-slate-900">{p.week_label}</td>
                  <td className="py-2.5 text-slate-600">{p.week_start}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-semibold">{fmtInt(p.forecast_orders)}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-xs text-slate-500">
                    {fmtInt(p.ci_low)} – {fmtInt(p.ci_high)}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-orange-700">{fmtInr(p.projected_cm, 0)}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-orange-700">{fmtSignedInr(p.projected_cm_per_order)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
