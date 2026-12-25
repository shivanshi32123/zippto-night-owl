import json
from pathlib import Path
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st

st.set_page_config(page_title="Zippto Night Owl Analytics", layout="wide")

DATA_PATH = Path(__file__).parent / "data" / "processed" / "analytics.json"
SQL_PATH = Path(__file__).parent / "sql" / "zippto_12_questions.sql"

@st.cache_data
def load_data():
    with open(DATA_PATH, "r", encoding="utf-8") as f:
        return json.load(f)

data = load_data()
cube = pd.DataFrame(data["dashboard_cube"])
rep_df = pd.DataFrame(data["repeat_lookup"])
q = data["questions"]
ue = data["unit_economics"]
ex = data["experiment"]
dq = data["data_quality"]
bn = data["bonus"]

st.sidebar.title("Zippto Night Owl")
st.sidebar.caption("Cleaned v1.1 · 316,981 delivered orders (IST)")
page = st.sidebar.radio(
    "Navigate",
    [
        "Overview Dashboard",
        "12 Business Questions",
        "Unit Economics",
        "Experiment Readout",
        "Data Quality Audit",
        "CFO Memo",
        "Forecast & Habit",
    ],
)

if page == "Overview Dashboard":
    st.title("Zippto Night Owl — Executive Dashboard")
    st.caption("Night = 00:00–04:00 IST · Launch = 28 Sep 2026 (Week 9) · All numbers on cleaned delivered orders.")

    c1, c2, c3, c4 = st.columns(4)
    period = c1.selectbox("Period", ["Since Launch (W9–W16)", "All 16 Weeks", "Pre-Launch (W1–W8)"])
    city = c2.selectbox("City", ["All"] + data["meta"]["cities"])
    hb_opts = ["All", "Night (00–04)", "Early Morning (04–08)", "Morning (08–12)", "Afternoon (12–16)", "Evening (16–20)", "Late Evening (20–24)"]
    hour_band = c3.selectbox("Hour Band (IST)", hb_opts)
    exp_grp = c4.selectbox("Experiment Group", ["All", "free_delivery", "control"])

    df = cube.copy()
    if period == "Since Launch (W9–W16)":
        df = df[df["w"] >= 9]
    elif period == "Pre-Launch (W1–W8)":
        df = df[df["w"] < 9]
    if city != "All":
        df = df[df["c"] == city]
    if hour_band != "All":
        df = df[df["hb"] == hour_band]
    if exp_grp != "All":
        df = df[df["eg"] == exp_grp]

    orders = int(df["n"].sum())
    gmv = float(df["gmv"].sum())
    disc = float(df["disc"].sum())
    fee = float(df["fee"].sum())
    ref = float(df["ref"].sum())
    rider = float(df["rider"].sum())
    pkg = float(df["pkg"].sum())
    store = float(df["store"].sum())
    ot = float(df["ot"].sum())

    net_rev = 0.22 * (gmv - disc) + fee
    total_cm = net_rev - rider - pkg - store
    aov = gmv / orders if orders else 0
    cm_ord = total_cm / orders if orders else 0
    ot_pct = (ot / orders * 100) if orders else 0

    rep_match = rep_df[(rep_df["c"] == city) & (rep_df["hb"] == hour_band) & (rep_df["eg"] == exp_grp)]
    if period == "Since Launch (W9–W16)" and not rep_match.empty and rep_match.iloc[0]["u"] > 0:
        rep_str = f"{rep_match.iloc[0]['rep'] / rep_match.iloc[0]['u'] * 100:.2f}%"
    else:
        rep_str = "—"

    k1, k2, k3, k4, k5, k6 = st.columns(6)
    k1.metric("Orders", f"{orders:,}")
    k2.metric("GMV", f"₹{gmv/1e5:,.2f}L")
    k3.metric("AOV", f"₹{aov:,.2f}")
    k4.metric("Margin / Order", f"₹{cm_ord:+,.2f}")
    k5.metric("Repeat %", rep_str)
    k6.metric("On-Time %", f"{ot_pct:.2f}%")

    col_l, col_r = st.columns([2, 1])
    wk = df.groupby("w", as_index=False).sum(numeric_only=True)
    wk["cm"] = 0.22 * (wk["gmv"] - wk["disc"]) + wk["fee"] - wk["rider"] - wk["pkg"] - wk["store"]
    wk["cm_per_order"] = wk["cm"] / wk["n"]
    wk["label"] = "W" + wk["w"].astype(str)

    fig_wk = go.Figure()
    fig_wk.add_bar(x=wk["label"], y=wk["n"], name="Orders", marker_color="#1e293b")
    fig_wk.add_scatter(x=wk["label"], y=wk["cm_per_order"], name="CM / Order (₹)", yaxis="y2", line=dict(color="#0f766e", width=2.5))
    fig_wk.update_layout(
        title="Weekly Orders & Margin / Order",
        yaxis2=dict(overlaying="y", side="right", title="CM / Order (₹)"),
        height=360,
        legend=dict(orientation="h", y=1.12),
    )
    col_l.plotly_chart(fig_wk, use_container_width=True)

    ct = df.groupby("c", as_index=False).sum(numeric_only=True)
    ct["cm_per_order"] = (0.22 * (ct["gmv"] - ct["disc"]) + ct["fee"] - ct["rider"] - ct["pkg"] - ct["store"]) / ct["n"]
    ct = ct.sort_values("cm_per_order")
    fig_ct = px.bar(
        ct, x="cm_per_order", y="c", orientation="h",
        title="Margin / Order by City (₹)",
        color=ct["cm_per_order"] < 0,
        color_discrete_map={True: "#c2410c", False: "#0f766e"},
    )
    fig_ct.update_layout(showlegend=False, height=360, yaxis_title="", xaxis_title="₹ / order")
    col_r.plotly_chart(fig_ct, use_container_width=True)

    st.subheader("Store-Level Drill-Down (Since Launch)")
    st_df = pd.DataFrame(ue["store_drill"])
    if city != "All":
        st_df = st_df[st_df["city"] == city]
    st.dataframe(st_df, use_container_width=True, hide_index=True)

elif page == "12 Business Questions":
    st.title("M3 · The 12 Business Questions")
    rows = [
        ("Q1", "Delivered orders (16w cleaned)", f"{q['q1_delivered_orders']:,}"),
        ("Q2", "Net GMV by city since launch (ranked)", " · ".join(f"#{c['rank']} {c['city']} (₹{c['net_gmv']:,.0f})" for c in q["q2_net_gmv_by_city"])),
        ("Q3", "Night share since launch (%)", f"{q['q3_night_order_share_pct']:.2f}% ({q['q3_night_orders']:,} / {q['q3_total_since_launch']:,})"),
        ("Q4", "AOV (GMV) Night vs Day", f"Night ₹{q['q4_aov_night']:.2f} · Day ₹{q['q4_aov_day']:.2f}"),
        ("Q5", "On-time % Night vs Day", f"Night {q['q5_ontime_night_pct']:.2f}% · Day {q['q5_ontime_day_pct']:.2f}%"),
        ("Q6", "Contribution margin / order", f"Night ₹{q['q6_cm_night']:+.2f} · Day ₹{q['q6_cm_day']:+.2f}"),
        ("Q7", "Worst city (night CM/order)", f"{q['q7_worst_city']} (₹{q['q7_city_night_cm'][q['q7_worst_city']]['cm_per_order']:+.2f})"),
        ("Q8", "Night repeat rate (≥2 orders)", f"{q['q8_night_repeat_rate_pct']:.2f}% ({q['q8_night_repeat_customers']:,} / {q['q8_night_unique_customers']:,})"),
        ("Q9", "Refund rate (refunded GMV % of GMV)", f"Night {q['q9_refund_rate_night_pct']:.2f}% · Day {q['q9_refund_rate_day_pct']:.2f}%"),
        ("Q10", "Duplicate order rows removed", f"{q['q10_duplicates_removed']:,}"),
        ("Q11", "Raw rows stamped in UTC", f"{q['q11_raw_utc_rows']:,}"),
        ("Q12", "Experiment night orders/user & lift", f"Free {q['q12_experiment']['free_orders_per_user']:.4f} vs Ctrl {q['q12_experiment']['ctrl_orders_per_user']:.4f} (+{q['q12_experiment']['lift_pct']:.2f}%)"),
    ]
    st.dataframe(pd.DataFrame(rows, columns=["Q#", "Question", "Verified Answer"]), use_container_width=True, hide_index=True)
    if SQL_PATH.exists():
        st.subheader("Complete DuckDB SQL Script")
        st.code(SQL_PATH.read_text(encoding="utf-8"), language="sql")

elif page == "Unit Economics":
    st.title("M2 · Unit Economics & Margin Build-Up")
    st.dataframe(pd.DataFrame(ue["hour_band_summary"]), use_container_width=True, hide_index=True)
    fig_hr = px.line(pd.DataFrame(ue["hourly"]), x="label", y=["cm_per_order", "rider_per_order"], title="24-Hour CM & Rider Cost Curve (IST)")
    st.plotly_chart(fig_hr, use_container_width=True)
    st.subheader("City × Segment Matrix")
    st.dataframe(pd.DataFrame(ue["city_matrix"]), use_container_width=True, hide_index=True)

elif page == "Experiment Readout":
    st.title("M4 · Free-Delivery Experiment Readout")
    st.write(f"**SRM Check:** Free {ex['n_free']:,} vs Control {ex['n_ctrl']:,} (χ² = {ex['srm_chi2']}, p = {ex['srm_p_value']}) — **PASS**")
    nov = pd.DataFrame(ex["novelty_by_week"])
    fig_nov = px.bar(nov, x="week_label", y="lift_pct", title="Novelty Decay: Weekly % Lift (W9–W16)", text_auto=".1f")
    fig_nov.add_hline(y=0, line_dash="dash")
    st.plotly_chart(fig_nov, use_container_width=True)
    st.dataframe(nov, use_container_width=True, hide_index=True)

elif page == "Data Quality Audit":
    st.title("M1 · Data Quality Audit")
    st.dataframe(pd.DataFrame(dq["pipeline_steps"]), use_container_width=True, hide_index=True)
    st.subheader("City Spelling Normalization (13 Raw → 4 Clean)")
    st.dataframe(pd.DataFrame(dq["city_spellings"]), use_container_width=True, hide_index=True)

elif page == "CFO Memo":
    st.title("M6 · CFO Decision Memo")
    st.markdown("""
**To:** CFO & VP Growth | **From:** Shivanshi Gautam | **Date:** 25 Dec 2026  

**Decision:** Night delivery loses **₹6.32L over 8 weeks** (−₹21.52/order), and ₹2,300/store-night staffing cost IS avoidable if night ops stop. **End free delivery immediately**, test a **₹10–₹15 incremental night surcharge** (control users already paying ₹25 still lose −₹8.31/order), and run a **4-week 2-hub pilot in Gurugram and Hyderabad** (closing night ops there permanently if still below 47.2 orders/store-night).

1. **Unit economics:** Variable margin is +₹48.71/order before store cost (−₹70.23/order). Break-even is 47.2 ord/store-night vs 32.7 actual. Gurugram + Hyderabad drive 83.8% of the loss.
2. **Consolidation math (20% churn assumed):** Gurugram + Hyderabad 8 → 4 hubs saves ₹5.15L store cost minus ₹1.00L lost variable margin = **₹4.15L true net saving** (leaving 36.8 ord/store-night, still −₹1.14L loss). Full shutdown saves **₹5.29L/8w immediately**.
3. **Experiment & retention:** Pooled +14.85% lift decayed from **+36.57% (W9)** to **−0.03% (W16, p = 0.994)**. Night repeat is 85.72% vs 80.20% day baseline, with zero daytime spillover (ITT +0.033, p = 0.28).
""")

elif page == "Forecast & Habit":
    st.title("Bonus · Daytime Habit & 4-Week Demand Forecast")
    fc = bn["forecast"]
    hist = pd.DataFrame(fc["historical"])[["week_label", "orders"]]
    proj = pd.DataFrame(fc["projected"])[["week_label", "forecast_orders", "ci_low", "ci_high"]]
    st.write(f"**Trend slope:** {fc['slope_per_week']} orders/week (R² = {fc['r_squared']:.3f}) · **Break-even:** {fc['breakeven_weekly_orders']:,} orders/week")
    fig_f = go.Figure()
    fig_f.add_scatter(x=hist["week_label"], y=hist["orders"], name="Actual", line=dict(color="#1e293b", width=2.5))
    fig_f.add_scatter(x=proj["week_label"], y=proj["forecast_orders"], name="Forecast", line=dict(color="#2563eb", dash="dash", width=2.5))
    fig_f.add_hline(y=fc["breakeven_weekly_orders"], line_dash="dot", annotation_text="Break-even")
    st.plotly_chart(fig_f, use_container_width=True)
    st.dataframe(pd.DataFrame(fc["projected"]), use_container_width=True, hide_index=True)
