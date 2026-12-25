import React, { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Cell,
} from 'recharts';
import type { AnalyticsData } from '../types';
import { fmtInt, fmtInr, fmtSignedInr, fmtPct } from '../utils/format';

interface UnitEconomicsViewProps {
  data: AnalyticsData;
}

export const UnitEconomicsView: React.FC<UnitEconomicsViewProps> = ({ data }) => {
  const [segment, setSegment] = useState<'night' | 'day'>('night');
  const ue = data.unit_economics;
  const wf = segment === 'night' ? ue.night_waterfall : ue.day_waterfall;

  const waterfallData = [
    { name: '22% Goods\nMargin', value: wf.goods_margin_per_order, kind: 'pos' },
    { name: 'Delivery\nFee', value: wf.delivery_fee_per_order, kind: 'pos' },
    { name: 'Net\nRevenue', value: wf.net_rev_per_order, kind: 'total' },
    { name: 'Rider\nCost', value: -wf.rider_per_order, kind: 'neg' },
    { name: 'Packaging\nCost', value: -wf.pkg_per_order, kind: 'neg' },
    ...(segment === 'night'
      ? [{ name: 'Night Store\nCost', value: -wf.store_per_order, kind: 'neg' }]
      : []),
    { name: 'Contribution\nMargin', value: wf.cm_per_order, kind: wf.cm_per_order < 0 ? 'neg_final' : 'final' },
  ];

  const barColor = (kind: string) => {
    if (kind === 'pos' || kind === 'final') return '#0f766e';
    if (kind === 'total') return '#1e293b';
    if (kind === 'neg_final') return '#9a3412';
    return '#c2410c';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-slate-500">Mandatory requirement M2 · Since launch (W9–W16)</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Unit Economics & Margin Build-Up
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-3xl">
            Every delivered night order generates{' '}
            <span className="font-mono font-semibold text-teal-700">+₹48.71</span> before fixed store rent,
            but ₹2,300/store-night across 16 night stores adds ₹70.23/order — tipping total margin to{' '}
            <span className="font-mono font-semibold text-orange-700">−₹21.52/order</span>.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
          <button
            type="button"
            onClick={() => setSegment('night')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              segment === 'night' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Night (00–04 IST)
          </button>
          <button
            type="button"
            onClick={() => setSegment('day')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              segment === 'day' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Day (04–24 IST)
          </button>
        </div>
      </div>

      {/* Key Comparison Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-lg overflow-hidden">
        <div className="bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Night CM / Order (excl. store)</p>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-teal-700">
            {fmtSignedInr(ue.night_margin_ex_store_per_order)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Positive unit contribution</p>
        </div>
        <div className="bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Night CM / Order (all-in)</p>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-orange-700">
            {fmtSignedInr(ue.night_waterfall.cm_per_order)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {fmtSignedInr(ue.night_waterfall.total_cm, 0)} total loss
          </p>
        </div>
        <div className="bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Actual Orders / Store-Night</p>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900">
            {ue.actual_orders_per_store_night.toFixed(1)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Across 896 store-nights</p>
        </div>
        <div className="bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Break-Even Density</p>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900">
            {ue.breakeven_orders_per_store_night.toFixed(1)}
          </p>
          <p className="mt-1 text-xs text-slate-500">₹2,300 ÷ ₹48.71/order</p>
        </div>
      </div>

      {/* Waterfall + Ledger Table */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-base font-semibold text-slate-900">
            {segment === 'night' ? 'Night Order' : 'Day Order'} Contribution Margin Bridge (₹ / order)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            GMV {fmtInr(wf.gmv_per_order)} − Discount {fmtInr(wf.discount_per_order)} = Net Goods {fmtInr(wf.goods_net_of_disc_per_order)} × 22% margin + Delivery Fee
          </p>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={waterfallData} margin={{ top: 10, right: 16, bottom: 10, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} axisLine={{ stroke: '#e2e8f0' }} />
                <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${v}`} />
                <Tooltip
                  contentStyle={{ borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12, fontFamily: 'IBM Plex Mono, monospace' }}
                  formatter={(v: any) => [fmtSignedInr(Number(v)), 'Per Order']}
                />
                <ReferenceLine y={0} stroke="#64748b" />
                <Bar dataKey="value" radius={[3, 3, 0, 0]} maxBarSize={48}>
                  {waterfallData.map((d) => (
                    <Cell key={d.name} fill={barColor(d.kind)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 mb-3">Per-Order Ledger</h2>
            <dl className="divide-y divide-slate-100 text-sm">
              {[
                { label: 'Gross GMV', val: fmtInr(wf.gmv_per_order), tone: 'text-slate-900' },
                { label: 'Less: Promo Discount', val: fmtSignedInr(-wf.discount_per_order), tone: 'text-orange-700' },
                { label: '22% Goods Margin', val: fmtSignedInr(wf.goods_margin_per_order), tone: 'text-teal-700' },
                { label: 'Plus: Delivery Fee', val: fmtSignedInr(wf.delivery_fee_per_order), tone: 'text-teal-700' },
                { label: 'Net Revenue', val: fmtInr(wf.net_rev_per_order), tone: 'text-slate-900 font-semibold' },
                { label: 'Less: Rider Cost', val: fmtSignedInr(-wf.rider_per_order), tone: 'text-orange-700' },
                { label: 'Less: Packaging', val: fmtSignedInr(-wf.pkg_per_order), tone: 'text-orange-700' },
                { label: 'Less: Night Store Cost', val: fmtSignedInr(-wf.store_per_order), tone: 'text-orange-700' },
                { label: 'Contribution Margin', val: fmtSignedInr(wf.cm_per_order), tone: wf.cm_per_order < 0 ? 'text-orange-700 font-bold' : 'text-teal-700 font-bold' },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between py-2">
                  <dt className="text-slate-600">{row.label}</dt>
                  <dd className={`font-mono tabular-nums ${row.tone}`}>{row.val}</dd>
                </div>
              ))}
            </dl>
          </div>
          <p className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
            Sensitivity (if deducting 22% lost margin on refunded GMV):{' '}
            <span className="font-mono font-semibold text-slate-700">
              {fmtSignedInr(wf.cm_after_refund_per_order)}/order
            </span>
          </p>
        </div>
      </div>

      {/* 24-Hour Curve */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h2 className="text-base font-semibold text-slate-900">
          Contribution Margin & Rider Cost by Hour of Day (IST)
        </h2>
        <p className="text-xs text-slate-500 mt-0.5 mb-4">
          Hours 00–03 incur ₹58 rider cost + fixed store rent allocation; hours 06–21 run at ₹34 rider cost with zero store surcharge.
        </p>
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={ue.hourly} margin={{ top: 8, right: 20, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={{ stroke: '#e2e8f0' }} />
              <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${v}`} />
              <Tooltip
                contentStyle={{ borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12, fontFamily: 'IBM Plex Mono, monospace' }}
                formatter={(v: any, n: any) => [fmtInr(Number(v)), n]}
              />
              <ReferenceLine y={0} stroke="#64748b" strokeDasharray="4 4" />
              <Line type="monotone" dataKey="cm_per_order" name="CM / Order" stroke="#0f766e" strokeWidth={2.5} dot={{ r: 3 }} />
              <Line type="stepAfter" dataKey="rider_per_order" name="Rider Cost / Order" stroke="#c2410c" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Hour Band Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Unit Economics by Hour Band</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-2.5 text-left">Hour Band (IST)</th>
                <th className="px-4 py-2.5 text-right">Orders</th>
                <th className="px-4 py-2.5 text-right">Share</th>
                <th className="px-4 py-2.5 text-right">AOV</th>
                <th className="px-4 py-2.5 text-right">Net Rev</th>
                <th className="px-4 py-2.5 text-right">Rider</th>
                <th className="px-4 py-2.5 text-right">Pkg</th>
                <th className="px-4 py-2.5 text-right">Store Cost</th>
                <th className="px-4 py-2.5 text-right">CM / Order</th>
                <th className="px-4 py-2.5 text-right">Total CM</th>
                <th className="px-4 py-2.5 text-right">On-Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ue.hour_band_summary.map((hb) => (
                <tr key={hb.hour_band} className={hb.is_night ? 'bg-orange-50/40' : 'hover:bg-slate-50'}>
                  <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">{hb.hour_band}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{fmtInt(hb.orders)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{fmtPct(hb.share_pct, 1)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{fmtInr(hb.aov)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{fmtInr(hb.net_rev_per_order)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{fmtInr(hb.rider_per_order, 0)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{fmtInr(hb.pkg_per_order, 0)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{hb.store_per_order > 0 ? fmtInr(hb.store_per_order) : '—'}</td>
                  <td className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold ${hb.cm_per_order < 0 ? 'text-orange-700' : 'text-teal-700'}`}>
                    {fmtSignedInr(hb.cm_per_order)}
                  </td>
                  <td className={`px-4 py-2.5 text-right font-mono tabular-nums ${hb.total_cm < 0 ? 'text-orange-700' : 'text-teal-700'}`}>
                    {fmtSignedInr(hb.total_cm, 0)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{fmtPct(hb.ontime_pct, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* City Matrix */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">City × Segment Unit Economics (Since Launch)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-2.5 text-left">City</th>
                <th className="px-4 py-2.5 text-left">Segment</th>
                <th className="px-4 py-2.5 text-right">Orders</th>
                <th className="px-4 py-2.5 text-right">Ord/Store-Night</th>
                <th className="px-4 py-2.5 text-right">AOV</th>
                <th className="px-4 py-2.5 text-right">Store Cost/Ord</th>
                <th className="px-4 py-2.5 text-right">CM / Order</th>
                <th className="px-4 py-2.5 text-right">Total CM</th>
                <th className="px-4 py-2.5 text-right">Refund %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ue.city_matrix.map((row) => (
                <tr key={`${row.city}-${row.segment}`} className={row.segment === 'Night' ? 'bg-slate-50/50' : ''}>
                  <td className="px-4 py-2.5 font-medium text-slate-900">{row.city}</td>
                  <td className="px-4 py-2.5 text-slate-600">{row.segment}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{fmtInt(row.orders)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                    {row.segment === 'Night'
                      ? data.questions.q7_city_night_cm[row.city].orders_per_store_night.toFixed(1)
                      : '—'}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{fmtInr(row.aov)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                    {row.store_per_order > 0 ? fmtInr(row.store_per_order) : '—'}
                  </td>
                  <td className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold ${row.cm_per_order < 0 ? 'text-orange-700' : 'text-teal-700'}`}>
                    {fmtSignedInr(row.cm_per_order)}
                  </td>
                  <td className={`px-4 py-2.5 text-right font-mono tabular-nums ${row.total_cm < 0 ? 'text-orange-700' : 'text-teal-700'}`}>
                    {fmtSignedInr(row.total_cm, 0)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{fmtPct(row.refund_rate_pct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
