import React from 'react';
import type { AnalyticsData } from '../types';
import { fmtInt, fmtInr } from '../utils/format';

interface DataQualityViewProps {
  data: AnalyticsData;
}

export const DataQualityView: React.FC<DataQualityViewProps> = ({ data }) => {
  const dq = data.data_quality;

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-xs font-medium text-slate-500">Mandatory requirement M1 · Cleaning pipeline audit</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Data Quality Audit & Cleaning Funnel
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 max-w-3xl">
          Every planted issue in <span className="font-mono text-slate-800">orders.csv</span> was identified,
          quantified, and fixed before computing business metrics. Skipping normalization before deduplication
          misses <span className="font-mono font-semibold text-orange-700">2,569 duplicate rows</span>, and
          skipping UTC→IST conversion misclassifies{' '}
          <span className="font-mono font-semibold text-orange-700">12,071 post-launch orders</span>.
        </p>
      </div>

      {/* Key Trap Highlights */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-lg overflow-hidden">
        <div className="bg-white p-4">
          <p className="text-xs font-medium text-slate-500">True Duplicates Removed</p>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900">
            {fmtInt(dq.true_duplicates_by_order_id)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {fmtInt(dq.exact_string_duplicates)} exact · {fmtInt(dq.true_duplicates_by_order_id - dq.exact_string_duplicates)} hidden
          </p>
        </div>
        <div className="bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Raw UTC Timestamp Rows</p>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900">
            {fmtInt(dq.raw_utc_rows)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {fmtInt(dq.utc_night_flips_to_night + dq.utc_night_flips_to_day)} flipped band
          </p>
        </div>
        <div className="bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Dirty City Spellings Fixed</p>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900">
            {fmtInt(dq.raw_dirty_city_rows)}
          </p>
          <p className="mt-1 text-xs text-slate-500">9 non-canonical variants</p>
        </div>
        <div className="bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Cleaned Delivered Orders</p>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-teal-700">
            {fmtInt(dq.cleaned_delivered_orders)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            From {fmtInt(dq.raw_total_rows)} raw rows
          </p>
        </div>
      </div>

      {/* Step-by-Step Pipeline Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Cleaning Pipeline (Before & After Counts)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-2.5 text-left">Step</th>
                <th className="px-4 py-2.5 text-right">Rows Before</th>
                <th className="px-4 py-2.5 text-right">Removed</th>
                <th className="px-4 py-2.5 text-right">Rows After</th>
                <th className="px-4 py-2.5 text-left">Details & Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dq.pipeline_steps.map((s, idx) => (
                <tr key={s.step} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                    <span className="font-mono text-xs text-slate-400 mr-2">{idx + 1}.</span>
                    {s.step}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">{fmtInt(s.before)}</td>
                  <td className={`px-4 py-3 text-right font-mono tabular-nums ${s.removed > 0 ? 'text-orange-700 font-medium' : 'text-slate-400'}`}>
                    {s.removed > 0 ? `−${fmtInt(s.removed)}` : '0'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">{fmtInt(s.after)}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{s.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Deep-Dive Two-Column Diagnostics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">City Spelling Normalization (13 Raw → 4 Clean)</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="px-4 py-2.5 text-left">Raw Value</th>
                  <th className="px-4 py-2.5 text-left">Mapped City</th>
                  <th className="px-4 py-2.5 text-right">Raw Rows</th>
                  <th className="px-4 py-2.5 text-left">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dq.city_spellings.map((cs) => (
                  <tr key={cs.raw} className="hover:bg-slate-50">
                    <td className="px-4 py-2 font-mono text-xs text-slate-800">
                      &ldquo;{cs.raw}&rdquo;
                    </td>
                    <td className="px-4 py-2 text-slate-700">{cs.canonical}</td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums text-slate-700">{fmtInt(cs.count)}</td>
                    <td className={`px-4 py-2 text-xs font-medium ${cs.is_dirty ? 'text-orange-700' : 'text-teal-700'}`}>
                      {cs.is_dirty ? 'Normalized' : 'Canonical'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h2 className="text-base font-semibold text-slate-900">UTC → IST Midnight Window Impact</h2>
            <p className="text-xs text-slate-500 mt-0.5 mb-4">
              All <span className="font-mono">legacy_pos</span> rows end in <span className="font-mono">Z</span> (UTC). Adding +05:30 shifts orders across the 00:00–04:00 IST boundary.
            </p>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="flex justify-between py-2">
                <dt className="text-slate-600">Raw UTC rows (all statuses)</dt>
                <dd className="font-mono tabular-nums font-semibold">{fmtInt(dq.raw_utc_rows)}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-600">Post-launch Day → Night after IST fix</dt>
                <dd className="font-mono tabular-nums text-orange-700 font-semibold">+{fmtInt(dq.utc_night_flips_to_night)}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-600">Post-launch Night → Day after IST fix</dt>
                <dd className="font-mono tabular-nums text-blue-700 font-semibold">−{fmtInt(dq.utc_night_flips_to_day)}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-600">Total misclassified if skipped</dt>
                <dd className="font-mono tabular-nums font-bold">{fmtInt(dq.utc_night_flips_to_night + dq.utc_night_flips_to_day)}</dd>
              </div>
            </dl>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h2 className="text-base font-semibold text-slate-900">Duplicate & Refund Breakdown</h2>
            <dl className="divide-y divide-slate-100 text-sm mt-3">
              <div className="flex justify-between py-2">
                <dt className="text-slate-600">Exact string duplicate rows</dt>
                <dd className="font-mono tabular-nums">{fmtInt(dq.exact_string_duplicates)}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-600">Cross-system (IST vs UTC) duplicates</dt>
                <dd className="font-mono tabular-nums">{fmtInt(dq.dup_cross_system_tz)}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-600">City-spelling variant duplicates</dt>
                <dd className="font-mono tabular-nums">{fmtInt(dq.dup_diff_city_spelling_only)}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-600">Unique negative refund rows (-R suffix)</dt>
                <dd className="font-mono tabular-nums">{fmtInt(dq.unique_refund_rows)}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-600">Total refunded GMV (16 weeks)</dt>
                <dd className="font-mono tabular-nums">{fmtInr(dq.total_refund_gmv, 0)}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-600">Zero-order store-nights (W9–W16)</dt>
                <dd className="font-mono tabular-nums">{dq.zero_order_store_nights} / {dq.total_store_nights}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
};
