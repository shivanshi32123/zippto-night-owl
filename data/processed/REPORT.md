# Zippto Night Owl Analytics Report (v1.1)

**Author:** Shivanshi Gautam  
**Date:** 25 Dec 2026  
**Dataset:** 16 weeks (3 Aug – 22 Nov 2026) · Night launch: 28 Sep 2026 (Weeks 9–16, 56 nights)  
**Definitions:** Night = 00:00–04:00 IST. Cleaned = delivered orders only, deduplicated by `order_id` post-normalization (preferring `app`), test orders excluded, city spellings fixed, timestamps in IST, `-R` refunds linked by base `order_id`.

---

## M1. Data Quality Audit (Before & After)

| Step | Before | Removed | After | Notes |
|---|---:|---:|---:|---|
| Raw orders.csv ingested | 340,249 | -0 | 340,249 | 16 weeks (3 Aug – 22 Nov 2026), mixed IST & UTC |
| Standardize city spellings & trim whitespace | 340,249 | -0 | 340,249 | 102,359 rows across 9 non-canonical variants normalized to 4 cities |
| Convert legacy_pos UTC timestamps to IST (+05:30) | 340,249 | -0 | 340,249 | 102,224 raw rows converted; 12,071 post-launch delivered orders change night/day band |
| Deduplicate by order_id (post-normalization) | 340,249 | -3,702 | 336,547 | 1,133 exact string dups + 2,569 cross-system/city-variant dups |
| Remove test orders (is_test = True) | 336,547 | -900 | 335,647 | 870 delivered + 30 cancelled test orders excluded |
| Link negative REFUNDED rows (-R) to parent orders | 335,647 | -10,005 | 325,642 | All 10,005 unique refund rows linked via base order_id (refund_gmv attached) |
| Filter to DELIVERED orders only | 325,642 | -8,661 | 316,981 | 8,661 non-test cancelled orders excluded from delivered base |

- **Hidden duplicate trap:** Only 1,133 rows are exact string duplicates; 1,547 are cross-system (`app` IST vs `legacy_pos` UTC) and 1,022 differ only by city spelling. Total removed: **3,702**.
- **UTC → IST trap:** 102,224 raw rows end in `Z` (UTC). Converting to IST (+05:30) flips **12,071** post-launch delivered orders across the night/day boundary (**8,769** Day→Night, **3,302** Night→Day).
- **Refund linkage:** All 10,005 unique non-test refund rows carry a `-R` suffix on `order_id` and link cleanly to parent delivered orders (total refunded GMV: ₹3,374,553.45).
- **Empty store-nights check:** 0 zero-order store-nights out of 896 (16 night-enabled stores × 56 nights). All 896 store-nights are still modeled explicitly via a cross-join grid in SQL.

---

## M2. Unit Economics (Since Launch, W9–W16)

| Metric (₹ / order) | Night (00–04 IST) | Day (04–24 IST) |
|---|---:|---:|
| Orders | 29,343 | 144,383 |
| Gross GMV | ₹475.08 | ₹575.30 |
| Discount | −₹10.84 | −₹11.73 |
| 22% Goods Margin | ₹102.13 | ₹123.99 |
| Delivery Fee | ₹11.58 | ₹15.00 |
| **Net Revenue** | **₹113.71** | **₹138.99** |
| Rider Cost | −₹58.00 | −₹34.81 |
| Packaging | −₹7.00 | −₹7.00 |
| Night Store Cost (avoidable, allocated) | −₹70.23 | ₹0.00 |
| **Contribution Margin / Order** | **₹-21.52** | **₹97.17** |
| Total CM (8 weeks) | ₹-631,513.43 | ₹14,030,313.76 |

*Optional analyst assumption (not in `cost_sheet.json`):* If also deducting 22% goods margin on refunded GMV, Night CM/order = ₹-24.36 and Day CM/order = ₹94.88.

**Break-even density:** 47.2 orders/store-night (₹2,300 ÷ ₹48.71). Actual average: **32.7** orders/store-night.

---

## M3. The 12 Business Questions (Answers Summary)

1. **Delivered orders after cleaning (all 16 weeks):** 316,981
2. **Net GMV by city since launch (ranked):** #1 Bengaluru (₹32,123,771.74) · #2 Mumbai (₹29,164,027.49) · #3 Gurugram (₹17,017,372.66) · #4 Hyderabad (₹16,815,852.52)
3. **Night share of orders since launch:** 16.89% (29,343 / 173,726)
4. **Average order value (GMV):** Night ₹475.08 | Day ₹575.30
5. **On-time %:** Night 80.31% | Day 66.58% *(root cause such as load/traffic not directly measured in dataset)*
6. **Contribution margin / order:** Night ₹-21.52 | Day ₹97.17
7. **Most negative city (night CM/order):** Hyderabad (₹-52.14/order)
8. **Night repeat rate:** 85.72% (7,687 / 8,968; vs 80.20% day baseline)
9. **Refund rate (refunded GMV % of GMV):** Night 2.72% | Day 1.81%
10. **Duplicate order rows removed:** 3,702
11. **Raw rows stamped in UTC:** 102,224
12. **Experiment (night orders / assigned user):** Free 0.7467 vs Ctrl 0.6501 (**+14.85%** pooled lift; W9 +36.57% → W16 −0.03%, p = 0.994)

*(Complete DuckDB SQL queries for Q1–Q12 are in `sql/zippto_12_questions.sql`.)*

---

## M4. Free-Delivery Experiment Readout (W9–W16)

### Randomization & Balance Checks
- **Sample Ratio Mismatch (SRM):** Free = **21,098** vs Control = **20,902** (χ² = 0.9147, p = 0.3389) — **PASS**.
- **Pre-launch orders balance (W1–W8):** Free 3.408 vs Ctrl 3.414 (p = 0.826) — **BALANCED**.
- **Pre-launch GMV balance (W1–W8):** Free ₹1,961.78 vs Ctrl ₹1,972.91 (p = 0.534) — **BALANCED**.
- **City mix balance:** χ² = 2.41 (df = 3) — **BALANCED**.

### Pooled Metrics (Welch Two-Sample Tests, 95% CIs)

| Metric | Free Delivery | Control | Diff (T − C) | 95% CI | Lift | p-value |
|---|---:|---:|---:|---:|---:|---:|
| Night orders / assigned user | 0.7467 | 0.6501 | +0.0966 | [0.0670, 0.1262] | +14.85% | < 0.0001 |
| Conversion (% users ≥1 order) | 21.53% | 21.18% | +0.35 pp | [-0.43, 1.14] pp | +1.67% | 0.377 |
| Frequency among buyers | 3.469 | 3.070 | +0.398 | [0.329, 0.467] | +12.97% | < 0.0001 |
| Repeat rate among buyers | 88.11% | 83.26% | +4.85 pp | [3.41, 6.30] pp | +5.83% | < 0.0001 |
| Night AOV (GMV / order) | ₹475.54 | ₹474.54 | ₹+0.99 | [₹-4.19, ₹6.18] | +0.21% | 0.707 |
| Delivery fee collected / order | ₹0.00 | ₹25.00 | ₹-25.00 | [₹-25.00, ₹-25.00] | -100.00% | 1.000 |
| Contribution margin / night order | ₹-32.91 | ₹-8.31 | ₹-24.60 | [₹-25.89, ₹-23.31] | Worse | < 0.0001 |
| Night CM / assigned user | ₹-24.58 | ₹-5.41 | ₹-19.17 | [₹-20.50, ₹-17.84] | Worse | < 0.0001 |

### Weekly Novelty Decay (W9–W16)

| Week | Start Date | Free Ord/User (Orders) | Ctrl Ord/User (Orders) | Lift % | p-value |
|---|---|---:|---:|---:|---:|
| W9 | 2026-09-28 | 0.1084 (2,287) | 0.0794 (1,659) | +36.57% | < 0.0001 |
| W10 | 2026-10-05 | 0.1003 (2,117) | 0.0789 (1,649) | +27.19% | < 0.0001 |
| W11 | 2026-10-12 | 0.0954 (2,012) | 0.0851 (1,779) | +12.05% | 0.002 |
| W12 | 2026-10-19 | 0.0904 (1,908) | 0.0790 (1,652) | +14.42% | 0.0004 |
| W13 | 2026-10-26 | 0.0883 (1,863) | 0.0801 (1,675) | +10.19% | 0.011 |
| W14 | 2026-11-02 | 0.0917 (1,934) | 0.0815 (1,703) | +12.51% | 0.002 |
| W15 | 2026-11-09 | 0.0880 (1,856) | 0.0819 (1,711) | +7.47% | 0.062 |
| W16 | 2026-11-16 | 0.0842 (1,777) | 0.0843 (1,761) | -0.03% | 0.994 |

### Pooled Lift by City

| City | Free Users | Ctrl Users | Free Ord/User | Ctrl Ord/User | Lift % | p-value |
|---|---:|---:|---:|---:|---:|---:|
| Bengaluru | 7,255 | 7,119 | 0.7359 | 0.6646 | +10.74% | 0.006 |
| Mumbai | 6,387 | 6,254 | 0.7681 | 0.6503 | +18.12% | < 0.0001 |
| Gurugram | 3,729 | 3,798 | 0.7654 | 0.6280 | +21.88% | 0.0001 |
| Hyderabad | 3,727 | 3,731 | 0.7124 | 0.6449 | +10.47% | 0.056 |

---

## M6. Executive Decision (CFO Memo)

**To:** Chief Financial Officer & VP Growth · **From:** Shivanshi Gautam · **Date:** 25 Dec 2026

**Decision: End Free Delivery Immediately; Hard Stop-Loss 2-Hub Pilot in Gurugram & Hyderabad.**

Night delivery is **loss-making today (−₹6.32L in 8 weeks)**, and night store cost (₹2,300/store-night) is **avoidable** if night operations stop.
1. **Restore the ₹25 delivery fee immediately** (eliminates ~₹3.94L/8w fee subsidy). Because even fee-paying control orders lose **−₹8.31/order**, also test an **additional ₹10–₹15 night surcharge** (₹35–₹40 total fee) or higher minimum basket.
2. **Gurugram & Hyderabad consolidation math (8 → 4 stores, 20% churn assumed):** Avoided store cost (+₹5.15L) minus lost variable margin on 2,060 churned orders (−₹1.00L at ₹48.65/order) = **₹4.15L true net saving**. Remaining density is **36.8 orders/store-night** (still below 47.2 break-even; −₹1.14L remaining loss / −₹13.87/order).
3. **Why pilot 2 hubs vs immediate shutdown?** Full shutdown of Gurugram & Hyderabad saves **₹5.29L/8w immediately**. A 4-week 2-hub pilot tests whether hub density + repricing closes the remaining −₹13.87/order gap — with a hard stop-loss to shut both cities permanently if they remain below break-even.
4. **Repeat baseline check:** Night repeat rate (**85.72%**, 7,687/8,968) is +5.52 pp above the **80.20% daytime baseline** (29,155/36,352), with 80.31% on-time vs 66.58% day. However, repeat alone does not prove profitable habit: randomized ITT daytime lift is **+0.033 orders/user (p = 0.28)**.

---

## M7. AI Judgment Log

### Where AI Helped
- Drafted the initial DuckDB SQL skeleton across all 12 questions, including the `store_night_grid` cross-join so zero-order store-nights are never dropped.
- Accelerated statistical testing (Welch z/t-tests, 95% confidence intervals, SRM chi-square test, and OLS prediction intervals for the 4-week forecast).
- Scaffolded the Streamlit dashboard (`streamlit_app.py`) and formatted documentation (`REPORT.md`, `README.md`).

### How Every Output Was Independently Checked
- Reconciled row counts at every cleaning stage from raw `orders.csv` (340,249 → 316,981 delivered orders).
- Verified total allocated night store cost sums exactly to `16 × 56 × ₹2,300 = ₹20,60,800.00`.
- Re-executed `sql/zippto_12_questions.sql` directly on the raw CSV files and matched all 12 answers identically.
- Programmatically verified duplicate `order_id` pairs share identical IST timestamps and GMV after normalization, and all 10,005 unique `-R` refund rows link to valid delivered parent orders.

### Concrete Places AI Was Wrong (Caught & Corrected)
1. **Naive string deduplication missed 2,569 hidden duplicates:** First-pass dedup compared raw columns before normalizing city/timezone (only 1,133 removed). Fixed by normalizing city spellings & UTC→IST first, then deduplicating by `order_id` (3,702 removed).
2. **Unlinked `-R` refund rows:** Initial join on `refund.order_id = order.order_id` produced 0 matches. Fixed with `REPLACE(order_id, '-R', '')` so all 10,005 unique non-test refunds inherit their parent order's hour/city/week.
3. **Pooled A/B lift ignored novelty decay:** Early summary highlighted +14.85% lift as durable habit. Disaggregating by week revealed decay from +36.57% (W9) to −0.03% (W16, p = 0.994).
4. **Overstated 2-hub consolidation savings & wrong dashboard stack:** First memo claimed ₹5.15L saved (ignoring ₹1.00L lost variable margin from 20% churn → true net saving ₹4.15L vs ₹5.29L full shutdown), and the initial web preview was built in React rather than Streamlit. Added `streamlit_app.py` to comply strictly with the brief.
5. **Python dedup tie-breaker drifted UTC flip count by 23 rows (12,094 vs 12,071):** An extra `elif` branch in `build_dataset.py` occasionally replaced an `app` row with a `legacy_pos` row if city spelling looked cleaner. Removed the branch so Python matches SQL strictly preferring `app`: **12,071** exact.

---

## Bonus: Daytime Habit Spillover & 4-Week Forecast

- **Daytime habit spillover (observational DiD):** -0.0530 orders/user (p = 0.089) — no positive spillover.
- **Causal ITT daytime lift (Free − Ctrl DiD):** +0.0392 orders/user (p = 0.125) — not significant.
- **4-week night demand OLS forecast:** Slope -51.61 orders/wk (R² = 0.705), network break-even 5,288 orders/wk.
