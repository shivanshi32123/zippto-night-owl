# Zippto Night Owl Analytics

**Author:** Shivanshi Gautam  
**Dataset:** Zippto Night Owl v1.1 (16 weeks: 3 Aug – 22 Nov 2026; night delivery launched 28 Sep 2026 / Week 9)

Are late-night (00:00–04:00 IST) grocery orders making or losing money? This repository contains the reproducible cleaning script, DuckDB SQL queries for all 12 business questions, unit economics & A/B experiment readouts, CFO memo, AI judgment log, and an interactive **Streamlit** dashboard.

## Repository Contents

| Path | Description |
| --- | --- |
| `streamlit_app.py` | Interactive Streamlit dashboard (City, Hour Band, Week Range & Experiment Group filters + store drill-down, 12 Qs, Unit Economics, Experiment Readout, Data Quality Audit, CFO Memo, AI Judgment, Forecast & Habit) |
| `requirements.txt` | Python dependencies for Streamlit Community Cloud |
| `sql/zippto_12_questions.sql` | Complete DuckDB SQL views & queries for all 12 business questions |
| `scripts/build_dataset.py` | Python data cleaning, statistical testing, and aggregation script |
| `data/processed/analytics.json` | Verified cleaned & aggregated metrics powering the dashboards |
| `data/processed/REPORT.md` | Full written report (M1–M7 + Bonus) |
| `data/raw/` | Source CSV/JSON files (download `zippto_night_owl_v1.1.zip` if `orders.csv` is omitted due to GitHub file size) |

## Quick Start (Run Streamlit Locally)

```bash
pip install -r requirements.txt
streamlit run streamlit_app.py
```

## Reproduce Analysis from Raw Data

1. Extract `orders.csv` from `data/zippto.zip` into `data/raw/` (alongside `customers.csv`, `stores.csv`, `riders.csv`, `experiment_assignment.csv`, `cost_sheet.json`, `cost_rider_by_hour.csv`).
2. Run:
   ```bash
   python3 scripts/build_dataset.py
   ```
3. Or execute `sql/zippto_12_questions.sql` directly in DuckDB.

## Key Findings (Summary)

- **316,981** cleaned delivered orders across 16 weeks (from 340,249 raw rows; 3,702 duplicates removed, 102,224 UTC rows converted to IST flipping 12,071 post-launch orders across the midnight boundary).
- **Night unit economics:** **−₹21.52/order** all-in (total loss **₹6.32L** over 8 weeks) vs **+₹97.17/order** day. Before avoidable store cost (₹2,300/store-night), variable margin is **+₹48.71/order**. Break-even density is **47.2 orders/store-night** (vs 32.7 actual). Gurugram (−₹2.65L) and Hyderabad (−₹2.64L) drive 83.8% of the loss.
- **Free-delivery A/B test:** Pooled **+14.85%** lift (0.7467 vs 0.6501 ord/user, p < 0.0001) decayed from **+36.57% in W9** to **−0.03% in W16 (p = 0.994)** while worsening margin by **₹19.17/user**.
- **Decision:** End free delivery immediately (plus test an extra ₹10–₹15 night surcharge since fee-paying control still loses −₹8.31/order). Run a 4-week 2-hub pilot in Gurugram & Hyderabad (₹4.15L net saving vs ₹5.29L full shutdown) and close night ops there if still below break-even.

## Live Dashboard

Deploy `streamlit_app.py` via [share.streamlit.io](https://share.streamlit.io) and add your public `*.streamlit.app` URL here.
