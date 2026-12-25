import React from 'react';
import { Printer } from 'lucide-react';
import type { AnalyticsData } from '../types';
import { fmtInt, fmtSignedInr } from '../utils/format';

interface CfoMemoViewProps {
  data: AnalyticsData;
}

export const CfoMemoView: React.FC<CfoMemoViewProps> = ({ data }) => {
  const q = data.questions;
  const ex = data.experiment;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between no-print">
        <p className="text-xs font-medium text-slate-500">Mandatory requirement M6 · One-page executive decision memo</p>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Printer className="w-3.5 h-3.5" />
          Print / Save PDF
        </button>
      </div>

      <article className="print-memo bg-white border border-slate-200 rounded-lg p-7 sm:p-9 max-w-4xl space-y-5">
        <div className="border-b border-slate-200 pb-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Decision Memo: Zippto Night Owl
            </h1>
            <span className="font-mono text-xs text-slate-500">25 Dec 2026</span>
          </div>
          <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-600">
            <p><span className="font-semibold text-slate-900">To:</span> Chief Financial Officer &amp; VP Growth</p>
            <p><span className="font-semibold text-slate-900">From:</span> Shivanshi Gautam</p>
            <p><span className="font-semibold text-slate-900">Scope:</span> 16w cleaned data (W9–W16 post-launch)</p>
          </div>
        </div>

        <section>
          <h2 className="text-sm font-bold text-slate-900 tracking-tight">
            Decision: End Free Delivery Immediately; Hard Stop-Loss Pilot on Low-Density Cities
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
            Night delivery is <strong>loss-making today (−₹6.32L in 8 weeks)</strong>, and night store staffing cost
            (₹2,300/store-night) is <strong>avoidable</strong> if night operations stop. <strong>Restore the ₹25 delivery fee immediately</strong>{' '}
            (plus test a ₹10–₹15 incremental night surcharge, since even fee-paying control orders lose −₹8.31/order).
            In <strong>Gurugram and Hyderabad</strong>, pilot <strong>2 hubs per city for 4 weeks</strong> (8 → 4 stores) and
            <strong> close night operations there immediately if they remain below 47.2 orders/store-night</strong>. Keep Bengaluru
            and Mumbai open while testing higher AOV/fees to clear break-even.
          </p>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-5 border-t border-b border-slate-200 py-4">
          <div>
            <p className="font-mono text-xs text-slate-500">01 · Unit economics</p>
            <p className="mt-1 text-lg font-bold font-mono text-orange-700">−₹21.52 / order</p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Night orders earn +₹48.71/order before avoidable night store cost (−₹70.23/order allocated across 896 store-nights).
              Break-even is <strong>47.2 orders/store-night</strong> vs 32.7 actual. Gurugram (−₹2.65L) and Hyderabad (−₹2.64L)
              drive <strong>83.8% of the ₹6.32L loss</strong>; Bengaluru is near break-even ({fmtSignedInr(q.q7_city_night_cm.Bengaluru.cm_per_order)}/ord at 45.0 ord/store-night).
            </p>
          </div>

          <div>
            <p className="font-mono text-xs text-slate-500">02 · Free-delivery A/B test</p>
            <p className="mt-1 text-lg font-bold font-mono text-slate-900">+14.9% → 0.0%</p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Pooled lift ({ex.metrics.night_orders_per_user.treat_mean.toFixed(4)} vs {ex.metrics.night_orders_per_user.ctrl_mean.toFixed(4)} ord/user,
              p &lt; 0.0001) decayed from <strong>+36.6% in W9</strong> (2,287 vs 1,659 ords) to <strong>−0.03% in W16</strong> (1,777 vs 1,761 ords, p = 0.994).
              With flat AOV (₹475.54 vs ₹474.54, p = 0.71), waived fees worsen night margin by <strong>₹24.60/order</strong> (−₹32.91 vs −₹8.31).
            </p>
          </div>

          <div>
            <p className="font-mono text-xs text-slate-500">03 · Repeat &amp; daytime habit</p>
            <p className="mt-1 text-lg font-bold font-mono text-teal-700">85.7% vs 80.2%</p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Night repeat rate (85.72%; {fmtInt(q.q8_night_repeat_customers)}/{fmtInt(q.q8_night_unique_customers)}) is +5.52 pp above the
              <strong> 80.20% daytime baseline</strong> (29,155/36,352), with 80.3% on-time vs 66.6% day. However, repeat alone does not prove profitable habit:
              randomized ITT daytime lift is <strong>+0.033 orders/user (p = 0.28)</strong> — no daytime spillover.
            </p>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
          <div>
            <h2 className="text-sm font-bold text-slate-900 mb-2">8-Week Option Math (Gurugram &amp; Hyderabad)</h2>
            <ul className="space-y-1.5 text-xs leading-relaxed text-slate-700 list-disc pl-4">
              <li>
                <strong>Restore ₹25 delivery fee (all cities):</strong> Removes ~₹3.94L/8w fee subsidy, but even the fee-paying control cohort loses <strong>−₹8.31/order</strong>. An <strong>additional ₹10–₹15 night surcharge</strong> (₹35–₹40 total fee) or higher basket is needed to break even without extra volume.
              </li>
              <li>
                <strong>2-hub consolidation (8 → 4 stores, 20% churn assumed):</strong> Saves ₹5.15L store cost minus <strong>₹1.00L lost variable margin</strong> (2,060 orders × ₹48.65) = <strong>₹4.15L true net saving</strong>. Remaining density is <strong>36.8 ord/store-night</strong> (still below 47.2 break-even; −₹1.14L remaining loss).
              </li>
              <li>
                <strong>Full night shutdown in GUR &amp; HYD:</strong> Saves <strong>₹5.29L/8w immediately</strong>. The only reason to pilot 2 hubs for 4 weeks is to test whether repricing (₹35–₹40 fee) + hub density closes the remaining −₹13.87/order gap before shutting permanently.
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-sm font-bold text-slate-900 mb-2">Key Risks &amp; Guardrails</h2>
            <ul className="space-y-1.5 text-xs leading-relaxed text-slate-700 list-disc pl-4">
              <li>
                <strong>Hub consolidation SLA risk:</strong> Halving stores in Gurugram/Hyderabad widens rider radius and can reduce the 80.3% on-time rate. Track SLA weekly during the 4-week pilot.
              </li>
              <li>
                <strong>Post-novelty contraction:</strong> Weekly night demand slopes −51.6 orders/week (R² = 0.71). Re-test Bengaluru and Mumbai at Week 20 against the 47.2 orders/store-night threshold.
              </li>
              <li>
                <strong>Fee-reintroduction churn:</strong> Control users already pay ₹25 at 21.2% conversion. Hold out 10% when adding any incremental ₹10–₹15 night surcharge to measure true price elasticity.
              </li>
            </ul>
          </div>
        </section>

        <footer className="pt-3 border-t border-slate-100 flex flex-wrap justify-between gap-2 text-xs text-slate-500">
          <span>Source: Cleaned Zippto Night Owl v1.1 ({fmtInt(data.data_quality.cleaned_delivered_orders)} delivered orders, IST).</span>
          <span>SQL queries &amp; Streamlit dashboard included in submission repo.</span>
        </footer>
      </article>
    </div>
  );
};
