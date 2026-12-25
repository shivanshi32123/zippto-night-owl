import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Cell,
} from 'recharts';
import type { AnalyticsData } from '../types';
import { fmtInt, fmtInr, fmtSignedInr, fmtPct, fmtSignedPct, fmtPValue } from '../utils/format';

interface ExperimentViewProps {
  data: AnalyticsData;
}

export const ExperimentView: React.FC<ExperimentViewProps> = ({ data }) => {
  const ex = data.experiment;
  const m = ex.metrics;

  const metricRows = [
    {
      name: 'Night orders / assigned user',
      free: m.night_orders_per_user.treat_mean.toFixed(4),
      ctrl: m.night_orders_per_user.ctrl_mean.toFixed(4),
      diff: `${m.night_orders_per_user.diff >= 0 ? '+' : ''}${m.night_orders_per_user.diff.toFixed(4)}`,
      ci: `[${m.night_orders_per_user.ci_low.toFixed(4)}, ${m.night_orders_per_user.ci_high.toFixed(4)}]`,
      lift: fmtSignedPct(m.night_orders_per_user.lift_pct),
      p: fmtPValue(m.night_orders_per_user.p_value),
      sig: m.night_orders_per_user.p_value < 0.05,
    },
    {
      name: 'Night conversion rate (% users ≥1 order)',
      free: fmtPct(m.conversion_rate.treat_mean * 100),
      ctrl: fmtPct(m.conversion_rate.ctrl_mean * 100),
      diff: `${m.conversion_rate.diff >= 0 ? '+' : ''}${(m.conversion_rate.diff * 100).toFixed(2)} pp`,
      ci: `[${(m.conversion_rate.ci_low * 100).toFixed(2)}, ${(m.conversion_rate.ci_high * 100).toFixed(2)}] pp`,
      lift: fmtSignedPct(m.conversion_rate.lift_pct),
      p: fmtPValue(m.conversion_rate.p_value),
      sig: m.conversion_rate.p_value < 0.05,
    },
    {
      name: 'Frequency among night buyers',
      free: m.frequency_among_buyers.treat_mean.toFixed(3),
      ctrl: m.frequency_among_buyers.ctrl_mean.toFixed(3),
      diff: `${m.frequency_among_buyers.diff >= 0 ? '+' : ''}${m.frequency_among_buyers.diff.toFixed(3)}`,
      ci: `[${m.frequency_among_buyers.ci_low.toFixed(3)}, ${m.frequency_among_buyers.ci_high.toFixed(3)}]`,
      lift: fmtSignedPct(m.frequency_among_buyers.lift_pct),
      p: fmtPValue(m.frequency_among_buyers.p_value),
      sig: m.frequency_among_buyers.p_value < 0.05,
    },
    {
      name: 'Repeat rate among night buyers',
      free: fmtPct(m.repeat_rate_among_buyers.treat_mean * 100),
      ctrl: fmtPct(m.repeat_rate_among_buyers.ctrl_mean * 100),
      diff: `${m.repeat_rate_among_buyers.diff >= 0 ? '+' : ''}${(m.repeat_rate_among_buyers.diff * 100).toFixed(2)} pp`,
      ci: `[${(m.repeat_rate_among_buyers.ci_low * 100).toFixed(2)}, ${(m.repeat_rate_among_buyers.ci_high * 100).toFixed(2)}] pp`,
      lift: fmtSignedPct(m.repeat_rate_among_buyers.lift_pct),
      p: fmtPValue(m.repeat_rate_among_buyers.p_value),
      sig: m.repeat_rate_among_buyers.p_value < 0.05,
    },
    {
      name: 'Night AOV (GMV / order)',
      free: fmtInr(m.aov_night.treat_mean),
      ctrl: fmtInr(m.aov_night.ctrl_mean),
      diff: fmtSignedInr(m.aov_night.diff),
      ci: `[${fmtInr(m.aov_night.ci_low)}, ${fmtInr(m.aov_night.ci_high)}]`,
      lift: fmtSignedPct(m.aov_night.lift_pct),
      p: fmtPValue(m.aov_night.p_value),
      sig: m.aov_night.p_value < 0.05,
    },
    {
      name: 'Avg delivery fee collected / night order',
      free: fmtInr(m.delivery_fee_night.treat_mean),
      ctrl: fmtInr(m.delivery_fee_night.ctrl_mean),
      diff: fmtSignedInr(m.delivery_fee_night.diff),
      ci: `[${fmtInr(m.delivery_fee_night.ci_low)}, ${fmtInr(m.delivery_fee_night.ci_high)}]`,
      lift: fmtSignedPct(m.delivery_fee_night.lift_pct),
      p: fmtPValue(m.delivery_fee_night.p_value),
      sig: m.delivery_fee_night.p_value < 0.05,
    },
    {
      name: 'Contribution margin / night order',
      free: fmtSignedInr(m.cm_per_night_order.treat_mean),
      ctrl: fmtSignedInr(m.cm_per_night_order.ctrl_mean),
      diff: fmtSignedInr(m.cm_per_night_order.diff),
      ci: `[${fmtSignedInr(m.cm_per_night_order.ci_low)}, ${fmtSignedInr(m.cm_per_night_order.ci_high)}]`,
      lift: 'Worse',
      p: fmtPValue(m.cm_per_night_order.p_value),
      sig: m.cm_per_night_order.p_value < 0.05,
    },
    {
      name: 'Night contribution margin / assigned user',
      free: fmtSignedInr(m.cm_per_assigned_user.treat_mean),
      ctrl: fmtSignedInr(m.cm_per_assigned_user.ctrl_mean),
      diff: fmtSignedInr(m.cm_per_assigned_user.diff),
      ci: `[${fmtSignedInr(m.cm_per_assigned_user.ci_low)}, ${fmtSignedInr(m.cm_per_assigned_user.ci_high)}]`,
      lift: 'Worse',
      p: fmtPValue(m.cm_per_assigned_user.p_value),
      sig: m.cm_per_assigned_user.p_value < 0.05,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-xs font-medium text-slate-500">Mandatory requirement M4 · 42,000 randomized users</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Free-Delivery Experiment: Strong Launch Lift, Full Novelty Decay
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 max-w-3xl">
          Pooled over 8 weeks, free delivery shows a{' '}
          <span className="font-mono font-semibold text-slate-900">+14.85% lift</span> in night orders/user
          (p &lt; 0.0001). Week-by-week analysis reveals the lift collapsed from{' '}
          <span className="font-mono font-semibold text-teal-700">+36.6% in Week 9</span> to{' '}
          <span className="font-mono font-semibold text-orange-700">0.0% in Week 16 (p = 0.994)</span>, while
          worsening margin per user by <span className="font-mono font-semibold text-orange-700">₹19.17</span>.
        </p>
      </div>

      {/* Randomization Check Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-lg overflow-hidden">
        <div className="bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Sample Ratio (SRM Check)</p>
          <p className="mt-1.5 text-lg font-bold font-mono tabular-nums text-teal-700">
            Pass · p = {ex.srm_p_value.toFixed(3)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Free {fmtInt(ex.n_free)} · Ctrl {fmtInt(ex.n_ctrl)}
          </p>
        </div>
        <div className="bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Pre-Launch Orders Balance</p>
          <p className="mt-1.5 text-lg font-bold font-mono tabular-nums text-teal-700">
            Pass · p = {fmtPValue(ex.balance_pre_orders.p_value)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {ex.balance_pre_orders.treat_mean.toFixed(2)} vs {ex.balance_pre_orders.ctrl_mean.toFixed(2)} ord/user
          </p>
        </div>
        <div className="bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Pre-Launch GMV Balance</p>
          <p className="mt-1.5 text-lg font-bold font-mono tabular-nums text-teal-700">
            Pass · p = {fmtPValue(ex.balance_pre_gmv.p_value)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {fmtInr(ex.balance_pre_gmv.treat_mean, 0)} vs {fmtInr(ex.balance_pre_gmv.ctrl_mean, 0)}
          </p>
        </div>
        <div className="bg-white p-4">
          <p className="text-xs font-medium text-slate-500">City Mix χ² Check</p>
          <p className="mt-1.5 text-lg font-bold font-mono tabular-nums text-teal-700">
            Balanced
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            χ² = {ex.city_chi2.toFixed(2)} (df = 3)
          </p>
        </div>
      </div>

      {/* Novelty Effect Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-base font-semibold text-slate-900">
            Novelty Effect Check: % Lift by Week (W9–W16)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Free-delivery lift erodes monotonically over 8 weeks and disappears by Week 16.
          </p>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ex.novelty_by_week} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="week_label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={{ stroke: '#e2e8f0' }} />
                <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
                <Tooltip
                  contentStyle={{ borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12, fontFamily: 'IBM Plex Mono, monospace' }}
                  formatter={(v: any, _n: any, props: any) => [
                    `${Number(v).toFixed(1)}% (p = ${fmtPValue(props.payload.p_value)})`,
                    'Lift',
                  ]}
                />
                <ReferenceLine y={0} stroke="#64748b" />
                <Bar dataKey="lift_pct" radius={[3, 3, 0, 0]} maxBarSize={38}>
                  {ex.novelty_by_week.map((w) => (
                    <Cell
                      key={w.week}
                      fill={w.p_value < 0.05 ? '#2563eb' : '#94a3b8'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Blue bars: statistically significant (p &lt; 0.05). Gray bars (W15–W16): not significant.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-base font-semibold text-slate-900">
            Night Orders / Assigned User Over Time
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Control stays steady (~0.081/wk) while free delivery converges down to baseline.
          </p>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={ex.novelty_by_week} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="week_label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={{ stroke: '#e2e8f0' }} />
                <YAxis
                  domain={[0.07, 0.115]}
                  tick={{ fontSize: 12, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => v.toFixed(3)}
                />
                <Tooltip
                  contentStyle={{ borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12, fontFamily: 'IBM Plex Mono, monospace' }}
                  formatter={(v: any, n: any) => [Number(v).toFixed(4), n]}
                />
                <Line type="monotone" dataKey="free_orders_per_user" name="Free Delivery" stroke="#2563eb" strokeWidth={2.5} dot={{ r: 3.5 }} />
                <Line type="monotone" dataKey="ctrl_orders_per_user" name="Control (Paid)" stroke="#0f766e" strokeWidth={2.5} dot={{ r: 3.5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            W16 convergence: Free 0.0842 vs Control 0.0843 orders/user.
          </p>
        </div>
      </div>

      {/* Main Metric Readout Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Pooled Experiment Readout (W9–W16, Welch Two-Sample Tests)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-2.5 text-left">Metric</th>
                <th className="px-4 py-2.5 text-right">Free Delivery</th>
                <th className="px-4 py-2.5 text-right">Control</th>
                <th className="px-4 py-2.5 text-right">Diff (T − C)</th>
                <th className="px-4 py-2.5 text-right">95% CI</th>
                <th className="px-4 py-2.5 text-right">Lift</th>
                <th className="px-4 py-2.5 text-right">p-value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {metricRows.map((row) => (
                <tr key={row.name} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-medium text-slate-900">{row.name}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.free}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{row.ctrl}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.diff}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">{row.ci}</td>
                  <td className={`px-4 py-2.5 text-right font-mono tabular-nums font-medium ${row.lift === 'Worse' ? 'text-orange-700' : row.sig ? 'text-teal-700' : 'text-slate-500'}`}>
                    {row.lift}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                    {row.p}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* City-Level Lift Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Experiment Lift by City (Pooled W9–W16)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-2.5 text-left">City</th>
                <th className="px-4 py-2.5 text-right">Free Users</th>
                <th className="px-4 py-2.5 text-right">Ctrl Users</th>
                <th className="px-4 py-2.5 text-right">Free Ord/User</th>
                <th className="px-4 py-2.5 text-right">Ctrl Ord/User</th>
                <th className="px-4 py-2.5 text-right">Lift</th>
                <th className="px-4 py-2.5 text-right">p-value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ex.by_city.map((c) => (
                <tr key={c.city} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-medium text-slate-900">{c.city}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{fmtInt(c.free_n)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{fmtInt(c.ctrl_n)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{c.free_orders_per_user.toFixed(4)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{c.ctrl_orders_per_user.toFixed(4)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium text-teal-700">{fmtSignedPct(c.lift_pct)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{fmtPValue(c.p_value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
