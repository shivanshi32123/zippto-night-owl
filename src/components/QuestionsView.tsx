import React, { useState } from 'react';
import { Check, ChevronDown, ChevronRight, Copy, Download, Search } from 'lucide-react';
import type { AnalyticsData } from '../types';
import { fmtInt, fmtInr, fmtSignedInr, fmtPct, fmtSignedPct } from '../utils/format';

interface QuestionsViewProps {
  data: AnalyticsData;
}

interface QuestionItem {
  num: number;
  question: string;
  answerHeadline: string;
  answerDetail: string;
  sql: string;
}

export const QuestionsView: React.FC<QuestionsViewProps> = ({ data }) => {
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<number | null>(6);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const q = data.questions;

  const items: QuestionItem[] = [
    {
      num: 1,
      question: 'How many delivered orders are there after cleaning (all 16 weeks)?',
      answerHeadline: `${fmtInt(q.q1_delivered_orders)} orders`,
      answerDetail: 'From 340,249 raw rows after deduplication (-3,702), test removal (-900), refund linkage (-10,005 rows attached to base orders), and excluding cancelled (-8,661).',
      sql: `SELECT COUNT(*) AS delivered_orders_all_16_weeks
FROM delivered_enriched;`,
    },
    {
      num: 2,
      question: 'What is the net GMV (GMV minus refunds) by city since launch? Rank the cities.',
      answerHeadline: q.q2_net_gmv_by_city.map((c) => `#${c.rank} ${c.city}`).join(' · '),
      answerDetail: q.q2_net_gmv_by_city
        .map((c) => `${c.city}: ${fmtInr(c.net_gmv, 0)} (GMV ${fmtInr(c.gmv, 0)} − Refunds ${fmtInr(c.refunds, 0)})`)
        .join(' | '),
      sql: `SELECT
    RANK() OVER (ORDER BY SUM(gmv - refund_gmv) DESC) AS city_rank,
    city,
    ROUND(SUM(gmv), 2) AS gross_gmv,
    ROUND(SUM(refund_gmv), 2) AS refunded_gmv,
    ROUND(SUM(gmv - refund_gmv), 2) AS net_gmv
FROM delivered_enriched
WHERE since_launch = TRUE
GROUP BY city
ORDER BY net_gmv DESC;`,
    },
    {
      num: 3,
      question: 'What share of orders since launch are night orders (%)?',
      answerHeadline: fmtPct(q.q3_night_order_share_pct),
      answerDetail: `${fmtInt(q.q3_night_orders)} night orders (00:00–04:00 IST) out of ${fmtInt(q.q3_total_since_launch)} delivered orders since 28 Sep 2026.`,
      sql: `SELECT
    SUM(CASE WHEN is_night THEN 1 ELSE 0 END) AS night_orders,
    COUNT(*) AS total_orders_since_launch,
    ROUND(100.0 * AVG(CASE WHEN is_night THEN 1.0 ELSE 0.0 END), 2) AS night_share_pct
FROM delivered_enriched
WHERE since_launch = TRUE;`,
    },
    {
      num: 4,
      question: 'What is the average order value (GMV) of night orders and day orders since launch?',
      answerHeadline: `Night ${fmtInr(q.q4_aov_night)} · Day ${fmtInr(q.q4_aov_day)}`,
      answerDetail: `Night baskets are ₹${(q.q4_aov_day - q.q4_aov_night).toFixed(2)} smaller (−17.4%) than daytime baskets.`,
      sql: `SELECT
    CASE WHEN is_night THEN 'Night (00-04)' ELSE 'Day (04-24)' END AS segment,
    ROUND(AVG(gmv), 2) AS avg_order_value_inr
FROM delivered_enriched
WHERE since_launch = TRUE
GROUP BY 1;`,
    },
    {
      num: 5,
      question: 'What is the on-time % (delivered within promised minutes) for night and day since launch?',
      answerHeadline: `Night ${fmtPct(q.q5_ontime_night_pct)} · Day ${fmtPct(q.q5_ontime_day_pct)}`,
      answerDetail: 'Night SLA outperforms daytime by +13.73 percentage points (operational driver such as lower order load or traffic is not directly measured in this dataset).',
      sql: `SELECT
    CASE WHEN is_night THEN 'Night (00-04)' ELSE 'Day (04-24)' END AS segment,
    ROUND(100.0 * AVG(CASE WHEN delivered_minutes <= promised_minutes THEN 1.0 ELSE 0.0 END), 2) AS on_time_pct
FROM delivered_enriched
WHERE since_launch = TRUE
GROUP BY 1;`,
    },
    {
      num: 6,
      question: 'What is the contribution margin per order for night and day since launch (incl. empty store-nights)?',
      answerHeadline: `Night ${fmtSignedInr(q.q6_cm_night)} · Day ${fmtSignedInr(q.q6_cm_day)}`,
      answerDetail: `Per cost_sheet.json formula (total night store cost = ₹20,60,800 across 16 stores × 56 nights; 0 zero-order store-nights). Optional assumption (not in cost_sheet.json): if also deducting 22% goods margin on refunded GMV, Night ${fmtSignedInr(q.q6_cm_night_refadj)} · Day ${fmtSignedInr(q.q6_cm_day_refadj)}.`,
      sql: `WITH order_totals AS (
    SELECT is_night, COUNT(*) AS orders,
           SUM(net_revenue - rider_cost - packaging_cost) AS cm_before_store
    FROM delivered_enriched
    WHERE since_launch = TRUE
    GROUP BY is_night
),
store_cost AS (
    SELECT SUM(store_night_cost) AS total_night_store_cost FROM store_night_grid
)
SELECT
    CASE WHEN o.is_night THEN 'Night (00-04)' ELSE 'Day (04-24)' END AS segment,
    ROUND((o.cm_before_store - CASE WHEN o.is_night THEN s.total_night_store_cost ELSE 0 END) / o.orders, 2) AS cm_per_order_inr
FROM order_totals o CROSS JOIN store_cost s;`,
    },
    {
      num: 7,
      question: 'Which city has the most negative contribution margin per night order?',
      answerHeadline: `${q.q7_worst_city} (${fmtSignedInr(q.q7_city_night_cm[q.q7_worst_city].cm_per_order)}/order)`,
      answerDetail: `Gurugram is close behind (${fmtSignedInr(q.q7_city_night_cm.Gurugram.cm_per_order)}). Mumbai is ${fmtSignedInr(q.q7_city_night_cm.Mumbai.cm_per_order)} and Bengaluru is near breakeven at ${fmtSignedInr(q.q7_city_night_cm.Bengaluru.cm_per_order)}.`,
      sql: `WITH city_orders AS (
    SELECT city, COUNT(*) AS orders,
           SUM(net_revenue - rider_cost - packaging_cost) AS cm_before_store
    FROM delivered_enriched
    WHERE since_launch = TRUE AND is_night = TRUE
    GROUP BY city
),
city_store_cost AS (
    SELECT city, SUM(store_night_cost) AS total_store_cost
    FROM store_night_grid GROUP BY city
)
SELECT o.city,
       ROUND((o.cm_before_store - s.total_store_cost) / o.orders, 2) AS night_cm_per_order_inr
FROM city_orders o JOIN city_store_cost s USING (city)
ORDER BY night_cm_per_order_inr ASC;`,
    },
    {
      num: 8,
      question: 'Night repeat rate: of customers with a night order since launch, what % placed 2 or more?',
      answerHeadline: fmtPct(q.q8_night_repeat_rate_pct),
      answerDetail: `${fmtInt(q.q8_night_repeat_customers)} repeat customers out of ${fmtInt(q.q8_night_unique_customers)} unique night buyers across 8 weeks.`,
      sql: `WITH per_cust AS (
    SELECT customer_id, COUNT(*) AS night_orders
    FROM delivered_enriched
    WHERE since_launch = TRUE AND is_night = TRUE
    GROUP BY customer_id
)
SELECT
    COUNT(*) AS unique_night_customers,
    SUM(CASE WHEN night_orders >= 2 THEN 1 ELSE 0 END) AS repeat_customers,
    ROUND(100.0 * AVG(CASE WHEN night_orders >= 2 THEN 1.0 ELSE 0.0 END), 2) AS repeat_rate_pct
FROM per_cust;`,
    },
    {
      num: 9,
      question: 'What is the refund rate (refunded GMV as % of GMV) for night and day orders since launch?',
      answerHeadline: `Night ${fmtPct(q.q9_refund_rate_night_pct)} · Day ${fmtPct(q.q9_refund_rate_day_pct)}`,
      answerDetail: 'Night orders experience a 50% higher refund rate (+0.91 pp) than daytime orders despite faster delivery SLA.',
      sql: `SELECT
    CASE WHEN is_night THEN 'Night (00-04)' ELSE 'Day (04-24)' END AS segment,
    ROUND(100.0 * SUM(refund_gmv) / SUM(gmv), 2) AS refund_rate_pct
FROM delivered_enriched
WHERE since_launch = TRUE
GROUP BY 1;`,
    },
    {
      num: 10,
      question: 'How many duplicate order rows did you remove?',
      answerHeadline: `${fmtInt(q.q10_duplicates_removed)} rows`,
      answerDetail: `1,133 exact string duplicates + 1,547 cross-system (app IST vs legacy_pos UTC) duplicates + 1,022 city-spelling variant duplicates.`,
      sql: `SELECT
    (SELECT COUNT(*) FROM raw_normalised) - (SELECT COUNT(*) FROM orders_dedup) AS duplicate_rows_removed;`,
    },
    {
      num: 11,
      question: 'How many raw rows have timestamps stamped in UTC?',
      answerHeadline: `${fmtInt(q.q11_raw_utc_rows)} raw rows`,
      answerDetail: 'Every row from source_system = legacy_pos ends with Z (96,584 delivered, 2,644 cancelled, 2,996 refunded). Converting to IST flips 12,071 post-launch delivered orders across the night/day boundary.',
      sql: `SELECT COUNT(*) AS raw_utc_rows
FROM raw_normalised
WHERE RIGHT(created_at, 1) = 'Z';`,
    },
    {
      num: 12,
      question: 'Experiment: night orders per assigned user (free delivery vs control) since launch, and % lift.',
      answerHeadline: `Free ${q.q12_experiment.free_orders_per_user.toFixed(4)} vs Ctrl ${q.q12_experiment.ctrl_orders_per_user.toFixed(4)} (${fmtSignedPct(q.q12_experiment.lift_pct)})`,
      answerDetail: `${fmtInt(q.q12_experiment.free_orders)} orders / ${fmtInt(q.q12_experiment.free_users)} users vs ${fmtInt(q.q12_experiment.ctrl_orders)} orders / ${fmtInt(q.q12_experiment.ctrl_users)} users. Pooled lift is significant (p < 0.0001), but weekly lift decayed from +36.57% in W9 (2,287 vs 1,659) to −0.03% in W16 (1,777 vs 1,761, p = 0.994).`,
      sql: `WITH user_orders AS (
    SELECT e.customer_id, e.experiment_group, COUNT(d.order_id) AS night_orders
    FROM experiment_assignment e
    LEFT JOIN delivered_enriched d
           ON e.customer_id = d.customer_id
          AND d.since_launch = TRUE AND d.is_night = TRUE
    GROUP BY 1, 2
),
grp AS (
    SELECT experiment_group, COUNT(*) AS users, AVG(night_orders) AS orders_per_user
    FROM user_orders GROUP BY 1
)
SELECT experiment_group, users, ROUND(orders_per_user, 4) AS night_orders_per_user,
       ROUND(100.0 * (
         (SELECT orders_per_user FROM grp WHERE experiment_group = 'free_delivery') /
         (SELECT orders_per_user FROM grp WHERE experiment_group = 'control') - 1
       ), 2) AS lift_pct
FROM grp ORDER BY experiment_group DESC;`,
    },
  ];

  const filtered = items.filter(
    (item) =>
      !search.trim() ||
      item.question.toLowerCase().includes(search.toLowerCase()) ||
      item.answerHeadline.toLowerCase().includes(search.toLowerCase()) ||
      item.sql.toLowerCase().includes(search.toLowerCase())
  );

  const handleCopy = (num: number, sql: string) => {
    navigator.clipboard.writeText(sql);
    setCopiedId(num);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-slate-500">Mandatory requirement M3 · DuckDB SQL verified</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            The 12 Business Questions
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-2xl">
            Every answer is computed on cleaned, delivered orders in IST. Click any row to inspect or copy the exact SQL query that produced it.
          </p>
        </div>
        <a
          href="/api/sql"
          download="zippto_12_questions.sql"
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Download Full SQL File
        </a>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search questions, answers, or SQL..."
          className="w-full h-9 pl-9 pr-3 text-sm bg-white border border-slate-200 rounded-md focus:border-blue-600 focus:outline-none"
        />
      </div>

      {/* Answer Table */}
      <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200 overflow-hidden">
        {filtered.map((item) => {
          const isOpen = expanded === item.num;
          return (
            <div key={item.num} className="transition-colors">
              <button
                type="button"
                onClick={() => setExpanded(isOpen ? null : item.num)}
                className="w-full flex items-start gap-4 px-5 py-4 text-left hover:bg-slate-50 transition-colors"
              >
                <span className="mt-0.5 font-mono text-xs font-semibold text-slate-400 w-7 shrink-0">
                  Q{String(item.num).padStart(2, '0')}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-col md:flex-row md:items-baseline md:justify-between gap-1 md:gap-6">
                    <p className="text-sm font-medium text-slate-900">{item.question}</p>
                    <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums shrink-0">
                      {item.answerHeadline}
                    </p>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 leading-relaxed">{item.answerDetail}</p>
                </div>
                <span className="mt-0.5 text-slate-400 shrink-0">
                  {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                </span>
              </button>

              {isOpen && (
                <div className="bg-slate-950 text-slate-100 px-5 py-4 border-t border-slate-200">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium text-slate-400 font-mono">
                      DuckDB SQL · Query Q{item.num}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(item.num, item.sql)}
                      className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white transition-colors"
                    >
                      {copiedId === item.num ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-teal-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy SQL
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="text-xs font-mono leading-relaxed overflow-x-auto text-slate-200">
                    <code>{item.sql}</code>
                  </pre>
                </div>
              )}
            </div>
          );
        })}
        {filtered.length === 0 && (
          <div className="px-5 py-10 text-center text-sm text-slate-500">
            No questions match &ldquo;{search}&rdquo;.
          </div>
        )}
      </div>
    </div>
  );
};
