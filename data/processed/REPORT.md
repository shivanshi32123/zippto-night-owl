# Zippto Night Owl Analytics Report (v1.1)

**Author:** Shivanshi Gautam  
**Date:** 25 Dec 2026  
**Dataset:** 16 weeks (3 Aug – 22 Nov 2026) · Night launch: 28 Sep 2026 (Weeks 9–16, 56 nights)  
**Definitions:** Night = 00:00–04:00 IST. Cleaned = delivered orders only, deduplicated post-normalization, test orders excluded, city spellings fixed, timestamps in IST, `-R` refunds linked by base `order_id`.

---

## M6. Executive Decision (CFO Memo)

**Decision: End Free Delivery Immediately; Hard Stop-Loss 2-Hub Pilot in Gurugram & Hyderabad.**

Night delivery is **loss-making today (−₹6.32L in 8 weeks)**, and night store cost (₹2,300/store-night) is **avoidable** if night operations stop.
1. **Restore the ₹25 delivery fee immediately** (eliminates ~₹3.94L/8w fee subsidy). Because even fee-paying control orders lose **−₹8.31/order**, also test an **additional ₹10–₹15 night surcharge** (₹35–₹40 total fee) or higher minimum basket.
2. **Gurugram & Hyderabad consolidation math (8 → 4 stores, 20% churn assumed):** Avoided store cost (+₹5.15L) minus lost variable margin on 2,060 churned orders (−₹1.00L at ₹48.65/order) = **₹4.15L true net saving**. Remaining density is **36.8 orders/store-night** (still below 47.2 break-even; −₹1.14L remaining loss / −₹13.87/order).
3. **Why pilot 2 hubs vs immediate shutdown?** Full shutdown of Gurugram & Hyderabad saves **₹5.29L/8w immediately**. A 4-week 2-hub pilot tests whether hub density + repricing closes the remaining −₹13.87/order gap — with a hard stop-loss to shut both cities permanently if they remain below break-even.
4. **Repeat rate baseline check:** Night repeat rate (**85.72%**, 7,687/8,968) is +5.52 pp above the **80.20% daytime baseline** (29,155/36,352), with 80.31% on-time vs 66.58% day. However, repeat alone does not prove profitable habit: randomized ITT daytime lift is **+0.033 orders/user (p = 0.28)**.

---

## M1. Data Quality Audit (Before & After)

| Step | Before | Removed | After | Notes |
|---|---:|---:|---:|---|
| Raw orders.csv ingested | 340,249 | -0 | 340,249 | 16 weeks (3 Aug – 22 Nov 2026), mixed IST & UTC |
| Standardize city spellings & trim whitespace | 340,249 | -0 | 340,249 | 102,359 rows across 9 non-canonical variants normalized to 4 cities |
| Convert legacy_pos UTC timestamps to IST (+05:30) | 340,249 | -0 | 340,249 | 102,224 raw rows converted; 12,094 post-launch delivered orders change night/day band |
| Deduplicate by order_id (post-normalization) | 340,249 | -3,702 | 336,547 | 1,133 exact string dups + 2,569 cross-system/city-variant dups |
| Remove test orders (is_test = True) | 336,547 | -900 | 335,647 | 870 delivered + 30 cancelled test orders excluded |
| Link negative REFUNDED rows (-R) to parent orders | 335,647 | -10,005 | 325,642 | All 10,005 unique refund rows linked via base order_id (refund_gmv attached) |
| Filter to DELIVERED orders only | 325,642 | -8,661 | 316,981 | 8,661 non-test cancelled orders excluded from delivered base |

- **Hidden duplicate trap:** Only 1,133 rows are exact string duplicates; 1,547 are cross-system (`app` IST vs `legacy_pos` UTC) and 1,022 differ only by city spelling. Total removed: **3,702**.
- **UTC → IST trap:** 102,224 raw rows end in `Z` (UTC). Converting to IST (+05:30) flips **12,094** post-launch delivered orders across the night/day boundary.
- **Refund linkage:** All 10,005 unique non-test refund rows carry a `-R` suffix on `order_id` and link cleanly to parent delivered orders (total refunded GMV: ₹3,374,553.45).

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
| Night Store Cost (allocated) | −₹70.23 | ₹0.00 |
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
5. **On-time %:** Night 80.31% | Day 66.58% *(root cause not directly measured in dataset)*
6. **Contribution margin / order:** Night ₹-21.52 | Day ₹97.17
7. **Most negative city (night CM/order):** Hyderabad (₹-52.14/order)
8. **Night repeat rate:** 85.72% (7,687 / 8,968; vs 80.20% day baseline)
9. **Refund rate (refunded GMV % of GMV):** Night 2.72% | Day 1.81%
10. **Duplicate order rows removed:** 3,702
11. **Raw rows stamped in UTC:** 102,224
12. **Experiment (night orders / assigned user):** Free 0.7467 vs Ctrl 0.6501 (**+14.85%** pooled lift; W9 +36.57% → W16 −0.03%, p = 0.994)

---

## M4. Experiment Readout & Weekly Novelty Decay

- **SRM check:** χ² = 0.9147, p = 0.3389 (Free: 21,098, Control: 20,902) — **PASS**.
- **Pre-launch balance:** Orders p = 0.826, GMV p = 0.534, City χ² = 2.41 — **BALANCED**.
- **W9 (2026-09-28):** Free 0.1084 (2287 ords) vs Ctrl 0.0794 (1659 ords) · Lift **+36.57%** (p = 0.0000)
- **W10 (2026-10-05):** Free 0.1003 (2117 ords) vs Ctrl 0.0789 (1649 ords) · Lift **+27.19%** (p = 0.0000)
- **W11 (2026-10-12):** Free 0.0954 (2012 ords) vs Ctrl 0.0851 (1779 ords) · Lift **+12.05%** (p = 0.0023)
- **W12 (2026-10-19):** Free 0.0904 (1908 ords) vs Ctrl 0.0790 (1652 ords) · Lift **+14.42%** (p = 0.0004)
- **W13 (2026-10-26):** Free 0.0883 (1863 ords) vs Ctrl 0.0801 (1675 ords) · Lift **+10.19%** (p = 0.0112)
- **W14 (2026-11-02):** Free 0.0917 (1934 ords) vs Ctrl 0.0815 (1703 ords) · Lift **+12.51%** (p = 0.0017)
- **W15 (2026-11-09):** Free 0.0880 (1856 ords) vs Ctrl 0.0819 (1711 ords) · Lift **+7.47%** (p = 0.0619)
- **W16 (2026-11-16):** Free 0.0842 (1777 ords) vs Ctrl 0.0843 (1761 ords) · Lift **-0.03%** (p = 0.9940)
