import React from 'react';

export const AiJudgmentView: React.FC = () => {
  const sections = [
    {
      title: 'Where AI Helped',
      items: [
        'Drafted the initial DuckDB SQL skeleton for all 12 business questions, including the cross-join store-night grid so empty store-nights would never be dropped.',
        'Accelerated statistical hypothesis testing scripts (Welch two-sample z/t-tests, 95% confidence intervals, SRM chi-square test, and OLS prediction intervals for the 4-week forecast).',
        'Structured the interactive dashboard layout, cross-filtering hypercube architecture, and printable one-page CFO memo formatting.',
      ],
    },
    {
      title: 'How Every Number Was Independently Checked',
      items: [
        'Reconciled row counts at every single step of the cleaning pipeline (340,249 raw → 336,547 deduped → 335,647 non-test → 325,642 excl. refund rows → 316,981 delivered).',
        'Verified that allocated per-order night store cost summed back to exact total fixed cost: 16 night-enabled stores × 56 nights × ₹2,300 = ₹20,60,800.00 (delta < 1e-6).',
        'Manually inspected individual duplicate order_ids (e.g., O0043043, O0120949, O0284371) to confirm IST vs UTC timestamps represent the exact same order moment (+05:30 offset) with zero GMV discrepancy.',
        'Cross-checked refund row links (O0306630-R → O0306630) and confirmed all 10,005 unique non-test refund rows attach cleanly to valid delivered parent orders.',
      ],
    },
  ];

  const mistakes = [
    {
      label: 'Mistake 1 · Naive string deduplication missed 2,569 duplicates',
      whatAiDid:
        'A first-pass pandas/SQL suggestion used DROP_DUPLICATES() across all columns before normalizing city spellings or timestamps.',
      whyWrong:
        'Only 1,133 rows are string-for-string identical. Another 1,547 duplicates pair an app row (IST) with a legacy_pos row (UTC), and 1,022 differ only by city spelling (e.g., "Bangalore" vs "Bengaluru"). Naive dedup left 2,569 phantom orders in the dataset.',
      fix:
        'Normalized city spellings and converted UTC→IST first, then deduplicated strictly by order_id (preferring app source_system). Final duplicate count removed: 3,702 rows.',
    },
    {
      label: 'Mistake 2 · Treating REFUNDED rows as unlinked or standalone orders',
      whatAiDid:
        'The initial join matched refund.order_id = order.order_id directly, producing 0 matches and making refund rates look like 0% (or tempting an analyst to treat refunds as separate negative orders).',
      whyWrong:
        'Every refund row carries a "-R" suffix on order_id (e.g., O0306630-R) and a later timestamp (extending into 23 Nov). Without stripping "-R" and inheriting the parent order\'s hour/city/week, night refunds would be misattributed.',
      fix:
        'Stripped the "-R" suffix via REPLACE(order_id, \'-R\', \'\') and joined refund_gmv back onto parent delivered orders before attributing to night/day, city, and launch window.',
    },
    {
      label: 'Mistake 3 · Reporting pooled A/B lift without checking time decay',
      whatAiDid:
        'Early automated readout concluded "Free delivery delivers a statistically significant +14.85% lift (p < 0.0001) and drives habit formation."',
      whyWrong:
        'Pooling hides a severe novelty effect. When disaggregated by week (W9–W16), the lift plunged from +36.6% in launch week to +7.5% in W15 (p = 0.062) and 0.0% in W16 (p = 0.994). The fee waiver burned ₹19.17/user with no durable lift.',
      fix:
        'Added week-by-week interaction checks, randomized covariate balance tests, and margin-per-user readouts alongside volume lift.',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-xs font-medium text-slate-500">Mandatory requirement M7 · Critical evaluation</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          AI Judgment Log
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 max-w-3xl">
          Specific, honest accounting of where AI accelerated this analysis, how every output was verified against raw data, and the concrete errors caught before reaching the final decision.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {sections.map((sec) => (
          <div key={sec.title} className="bg-white border border-slate-200 rounded-lg p-6">
            <h2 className="text-base font-semibold text-slate-900 mb-3">{sec.title}</h2>
            <ul className="space-y-2.5 text-sm leading-relaxed text-slate-700 list-disc pl-4">
              {sec.items.map((it) => (
                <li key={it}>{it}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Concrete Places AI Was Wrong (Caught &amp; Corrected)</h2>
        <div className="grid grid-cols-1 gap-4">
          {mistakes.map((m) => (
            <div key={m.label} className="bg-white border border-slate-200 rounded-lg p-6">
              <h3 className="text-sm font-bold text-slate-900">{m.label}</h3>
              <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-5 text-xs leading-relaxed">
                <div>
                  <p className="font-semibold text-slate-500 mb-1">What went wrong</p>
                  <p className="text-slate-700">{m.whatAiDid}</p>
                </div>
                <div>
                  <p className="font-semibold text-orange-700 mb-1">Why it would break the answer</p>
                  <p className="text-slate-700">{m.whyWrong}</p>
                </div>
                <div>
                  <p className="font-semibold text-teal-700 mb-1">Fix applied</p>
                  <p className="text-slate-700">{m.fix}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
