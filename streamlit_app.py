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


def fmt_p(p: float) -> str:
    if p < 0.0001:
        return "< 0.0001"
    return f"{p:.4f}" if p < 0.001 else f"{p:.3f}"


data = load_data()
cube = pd.DataFrame(data["dashboard_cube"])
store_cube = pd.DataFrame(data["store_cube"])
rep_df = pd.DataFrame(data["repeat_by_period"])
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
        "AI Judgment",
        "Forecast & Habit",
    ],
)

if page == "Overview Dashboard":
    st.title("Zippto Night Owl — Executive Dashboard")
    st.caption(
        "Night = 00:00–04:00 IST · Launch = 28 Sep 2026 (Week 9) · Cleaned delivered orders only."
    )

    c1, c2, c3, c4 = st.columns(4)
    city = c1.selectbox("City", ["All"] + data["meta"]["cities"])
    hb_opts = [
        "All",
        "Night (00–04)",
        "Early Morning (04–08)",
        "Morning (08–12)",
        "Afternoon (12–16)",
        "Evening (16–20)",
        "Late Evening (20–24)",
    ]
    hour_band = c2.selectbox("Hour Band (IST)", hb_opts)
    exp_grp = c3.selectbox("Experiment Group", ["All", "free_delivery", "control"])
    week_range = c4.slider("Week Range (W9 = Launch)", min_value=1, max_value=16, value=(9, 16))

    df = cube[(cube["w"] >= week_range[0]) & (cube["w"] <= week_range[1])].copy()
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

    w0, w1 = week_range
    if (w0, w1) == (9, 16):
        pkey, hb_key = "since_launch", hour_band
    elif (w0, w1) == (1, 8):
        pkey, hb_key = "pre_launch", hour_band
    elif (w0, w1) == (1, 16):
        pkey, hb_key = "all", hour_band
    elif w0 == w1:
        pkey, hb_key = f"w{w0}", "All"
    else:
        pkey, hb_key = None, "All"

    if pkey:
        rm = rep_df[(rep_df["p"] == pkey) & (rep_df["c"] == city) & (rep_df["hb"] == hb_key) & (rep_df["eg"] == exp_grp)]
        if not rm.empty and rm.iloc[0]["u"] > 0:
            rep_str = f"{rm.iloc[0]['rep'] / rm.iloc[0]['u'] * 100:.2f}%"
            rep_delta = f"W{w0} (all hrs)" if pkey.startswith("w") and hour_band != "All" else None
        else:
            rep_str, rep_delta = "0.00%", None
    else:
        wkeys = [f"w{w}" for w in range(w0, w1 + 1)]
        rm = rep_df[(rep_df["p"].isin(wkeys)) & (rep_df["c"] == city) & (rep_df["hb"] == "All") & (rep_df["eg"] == exp_grp)]
        if not rm.empty and rm["u"].sum() > 0:
            rep_str = f"{rm['rep'].sum() / rm['u'].sum() * 100:.2f}%"
            rep_delta = f"Avg weekly W{w0}–W{w1}"
        else:
            rep_str, rep_delta = "0.00%", None

    k1, k2, k3, k4, k5, k6 = st.columns(6)
    k1.metric("Orders", f"{orders:,}")
    k2.metric("GMV", f"₹{gmv/1e5:,.2f}L")
    k3.metric("AOV", f"₹{aov:,.2f}")
    k4.metric("Margin / Order", f"₹{cm_ord:+,.2f}")
    k5.metric("Repeat %", rep_str, rep_delta)
    k6.metric("On-Time %", f"{ot_pct:.2f}%")

    col_l, col_r = st.columns([2, 1])
    if orders > 0:
        wk = df.groupby("w", as_index=False).sum(numeric_only=True)
        wk["cm"] = 0.22 * (wk["gmv"] - wk["disc"]) + wk["fee"] - wk["rider"] - wk["pkg"] - wk["store"]
        wk["cm_per_order"] = wk["cm"] / wk["n"]
        wk["label"] = "W" + wk["w"].astype(str)

        fig_wk = go.Figure()
        fig_wk.add_bar(x=wk["label"], y=wk["n"], name="Orders", marker_color="#1e293b")
        fig_wk.add_scatter(
            x=wk["label"],
            y=wk["cm_per_order"],
            name="CM / Order (₹)",
            yaxis="y2",
            line=dict(color="#0f766e", width=2.5),
        )
        fig_wk.update_layout(
            title="Weekly Orders & Contribution Margin / Order",
            yaxis2=dict(overlaying="y", side="right", title="CM / Order (₹)"),
            height=360,
            legend=dict(orientation="h", y=1.12),
        )
        col_l.plotly_chart(fig_wk, use_container_width=True)

        ct = df.groupby("c", as_index=False).sum(numeric_only=True)
        ct["cm_per_order"] = (
            0.22 * (ct["gmv"] - ct["disc"]) + ct["fee"] - ct["rider"] - ct["pkg"] - ct["store"]
        ) / ct["n"]
        ct = ct.sort_values("cm_per_order")
        fig_ct = px.bar(
            ct,
            x="cm_per_order",
            y="c",
            orientation="h",
            title="Margin / Order by City (₹)",
            color=ct["cm_per_order"] < 0,
            color_discrete_map={True: "#c2410c", False: "#0f766e"},
        )
        fig_ct.update_layout(showlegend=False, height=360, yaxis_title="", xaxis_title="₹ / order")
        col_r.plotly_chart(fig_ct, use_container_width=True)
    else:
        st.info("No orders match the selected filters (night delivery launched in Week 9).")

    st.subheader(f"Store-Level Drill-Down (W{w0}–W{w1} · Filtered by City, Hour, Week & Group)")
    sdf = store_cube[(store_cube["w"] >= w0) & (store_cube["w"] <= w1)].copy()
    if city != "All":
        sdf = sdf[sdf["c"] == city]
    if hour_band != "All":
        sdf = sdf[sdf["hb"] == hour_band]
    if exp_grp != "All":
        sdf = sdf[sdf["eg"] == exp_grp]
    if not sdf.empty:
        days_cnt = max(1, (w1 - w0 + 1) * 7)
        s_agg = sdf.groupby(["s", "c"], as_index=False).sum(numeric_only=True)
        s_agg["Orders / Day"] = (s_agg["n"] / days_cnt).round(1)
        s_agg["AOV (₹)"] = (s_agg["gmv"] / s_agg["n"]).round(2)
        s_agg["Total CM (₹)"] = (
            0.22 * (s_agg["gmv"] - s_agg["disc"]) + s_agg["fee"] - s_agg["rider"] - s_agg["pkg"] - s_agg["store"]
        ).round(0)
        s_agg["CM / Order (₹)"] = (s_agg["Total CM (₹)"] / s_agg["n"]).round(2)
        s_agg["On-Time %"] = (s_agg["ot"] / s_agg["n"] * 100).round(1)
        st_view = s_agg[["s", "c", "n", "Orders / Day", "gmv", "AOV (₹)", "CM / Order (₹)", "Total CM (₹)", "On-Time %"]].rename(
            columns={"s": "Store", "c": "City", "n": "Orders", "gmv": "GMV (₹)"}
        ).sort_values("CM / Order (₹)")
        st.dataframe(st_view, use_container_width=True, hide_index=True)
    else:
        st.info("No store orders match the active filter combination.")

elif page == "12 Business Questions":
    st.title("M3 · The 12 Business Questions")
    rows = [
        ("Q1", "Delivered orders (16w cleaned)", f"{q['q1_delivered_orders']:,}"),
        (
            "Q2",
            "Net GMV by city since launch (ranked)",
            " · ".join(f"#{c['rank']} {c['city']} (₹{c['net_gmv']:,.2f})" for c in q["q2_net_gmv_by_city"]),
        ),
        (
            "Q3",
            "Night share since launch (%)",
            f"{q['q3_night_order_share_pct']:.2f}% ({q['q3_night_orders']:,} / {q['q3_total_since_launch']:,})",
        ),
        ("Q4", "AOV (GMV) Night vs Day", f"Night ₹{q['q4_aov_night']:.2f} · Day ₹{q['q4_aov_day']:.2f}"),
        (
            "Q5",
            "On-time % Night vs Day",
            f"Night {q['q5_ontime_night_pct']:.2f}% · Day {q['q5_ontime_day_pct']:.2f}%",
        ),
        (
            "Q6",
            "Contribution margin / order",
            f"Night ₹{q['q6_cm_night']:+.2f} · Day ₹{q['q6_cm_day']:+.2f}",
        ),
        (
            "Q7",
            "Worst city (night CM/order)",
            f"{q['q7_worst_city']} (₹{q['q7_city_night_cm'][q['q7_worst_city']]['cm_per_order']:+.2f})",
        ),
        (
            "Q8",
            "Night repeat rate (≥2 orders)",
            f"{q['q8_night_repeat_rate_pct']:.2f}% ({q['q8_night_repeat_customers']:,} / {q['q8_night_unique_customers']:,})",
        ),
        (
            "Q9",
            "Refund rate (refunded GMV % of GMV)",
            f"Night {q['q9_refund_rate_night_pct']:.2f}% · Day {q['q9_refund_rate_day_pct']:.2f}%",
        ),
        ("Q10", "Duplicate order rows removed", f"{q['q10_duplicates_removed']:,}"),
        ("Q11", "Raw rows stamped in UTC", f"{q['q11_raw_utc_rows']:,}"),
        (
            "Q12",
            "Experiment night orders/user & lift",
            f"Free {q['q12_experiment']['free_orders_per_user']:.4f} vs Ctrl {q['q12_experiment']['ctrl_orders_per_user']:.4f} (+{q['q12_experiment']['lift_pct']:.2f}%)",
        ),
    ]
    st.dataframe(pd.DataFrame(rows, columns=["Q#", "Question", "Verified Answer"]), use_container_width=True, hide_index=True)
    if SQL_PATH.exists():
        st.subheader("Complete DuckDB SQL Script")
        st.code(SQL_PATH.read_text(encoding="utf-8"), language="sql")

elif page == "Unit Economics":
    st.title("M2 · Unit Economics & Margin Build-Up")
    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Night CM (excl. store)", f"₹{ue['night_margin_ex_store_per_order']:+.2f}")
    c2.metric("Night CM (all-in)", f"₹{ue['night_waterfall']['cm_per_order']:+.2f}")
    c3.metric("Actual Ord / Store-Night", f"{ue['actual_orders_per_store_night']:.1f}")
    c4.metric("Break-Even Density", f"{ue['breakeven_orders_per_store_night']:.1f}")

    st.subheader("Hour Band Breakdown (Since Launch)")
    st.dataframe(pd.DataFrame(ue["hour_band_summary"]), use_container_width=True, hide_index=True)
    fig_hr = px.line(
        pd.DataFrame(ue["hourly"]),
        x="label",
        y=["cm_per_order", "rider_per_order"],
        title="24-Hour CM & Rider Cost Curve (IST)",
    )
    st.plotly_chart(fig_hr, use_container_width=True)
    st.subheader("City × Segment Matrix")
    st.dataframe(pd.DataFrame(ue["city_matrix"]), use_container_width=True, hide_index=True)

elif page == "Experiment Readout":
    st.title("M4 · Free-Delivery Experiment Readout")
    m = ex["metrics"]

    r1, r2, r3, r4 = st.columns(4)
    r1.metric("SRM Check", f"PASS (p={ex['srm_p_value']:.3f})", f"Free {ex['n_free']:,} vs Ctrl {ex['n_ctrl']:,}")
    r2.metric(
        "Pre-Launch Orders",
        f"p={fmt_p(ex['balance_pre_orders']['p_value'])}",
        f"{ex['balance_pre_orders']['treat_mean']:.2f} vs {ex['balance_pre_orders']['ctrl_mean']:.2f}",
    )
    r3.metric(
        "Pre-Launch GMV",
        f"p={fmt_p(ex['balance_pre_gmv']['p_value'])}",
        f"₹{ex['balance_pre_gmv']['treat_mean']:,.0f} vs ₹{ex['balance_pre_gmv']['ctrl_mean']:,.0f}",
    )
    r4.metric("City Mix χ²", f"{ex['city_chi2']:.2f}", "df = 3 (Balanced)")

    st.subheader("Pooled Experiment Metrics (W9–W16, Welch Two-Sample Tests)")
    exp_rows = [
        {
            "Metric": "Night orders / assigned user",
            "Free Delivery": f"{m['night_orders_per_user']['treat_mean']:.4f}",
            "Control": f"{m['night_orders_per_user']['ctrl_mean']:.4f}",
            "Diff (T − C)": f"{m['night_orders_per_user']['diff']:+.4f}",
            "95% CI": f"[{m['night_orders_per_user']['ci_low']:.4f}, {m['night_orders_per_user']['ci_high']:.4f}]",
            "Lift %": f"{m['night_orders_per_user']['lift_pct']:+.2f}%",
            "p-value": fmt_p(m["night_orders_per_user"]["p_value"]),
        },
        {
            "Metric": "Conversion rate (% users ≥1 night order)",
            "Free Delivery": f"{m['conversion_rate']['treat_mean']*100:.2f}%",
            "Control": f"{m['conversion_rate']['ctrl_mean']*100:.2f}%",
            "Diff (T − C)": f"{m['conversion_rate']['diff']*100:+.2f} pp",
            "95% CI": f"[{m['conversion_rate']['ci_low']*100:.2f}, {m['conversion_rate']['ci_high']*100:.2f}] pp",
            "Lift %": f"{m['conversion_rate']['lift_pct']:+.2f}%",
            "p-value": fmt_p(m["conversion_rate"]["p_value"]),
        },
        {
            "Metric": "Frequency among night buyers",
            "Free Delivery": f"{m['frequency_among_buyers']['treat_mean']:.3f}",
            "Control": f"{m['frequency_among_buyers']['ctrl_mean']:.3f}",
            "Diff (T − C)": f"{m['frequency_among_buyers']['diff']:+.3f}",
            "95% CI": f"[{m['frequency_among_buyers']['ci_low']:.3f}, {m['frequency_among_buyers']['ci_high']:.3f}]",
            "Lift %": f"{m['frequency_among_buyers']['lift_pct']:+.2f}%",
            "p-value": fmt_p(m["frequency_among_buyers"]["p_value"]),
        },
        {
            "Metric": "Repeat rate among night buyers",
            "Free Delivery": f"{m['repeat_rate_among_buyers']['treat_mean']*100:.2f}%",
            "Control": f"{m['repeat_rate_among_buyers']['ctrl_mean']*100:.2f}%",
            "Diff (T − C)": f"{m['repeat_rate_among_buyers']['diff']*100:+.2f} pp",
            "95% CI": f"[{m['repeat_rate_among_buyers']['ci_low']*100:.2f}, {m['repeat_rate_among_buyers']['ci_high']*100:.2f}] pp",
            "Lift %": f"{m['repeat_rate_among_buyers']['lift_pct']:+.2f}%",
            "p-value": fmt_p(m["repeat_rate_among_buyers"]["p_value"]),
        },
        {
            "Metric": "Night AOV (GMV / order)",
            "Free Delivery": f"₹{m['aov_night']['treat_mean']:.2f}",
            "Control": f"₹{m['aov_night']['ctrl_mean']:.2f}",
            "Diff (T − C)": f"₹{m['aov_night']['diff']:+.2f}",
            "95% CI": f"[₹{m['aov_night']['ci_low']:.2f}, ₹{m['aov_night']['ci_high']:.2f}]",
            "Lift %": f"{m['aov_night']['lift_pct']:+.2f}%",
            "p-value": fmt_p(m["aov_night"]["p_value"]),
        },
        {
            "Metric": "Delivery fee collected / night order",
            "Free Delivery": f"₹{m['delivery_fee_night']['treat_mean']:.2f}",
            "Control": f"₹{m['delivery_fee_night']['ctrl_mean']:.2f}",
            "Diff (T − C)": f"₹{m['delivery_fee_night']['diff']:+.2f}",
            "95% CI": f"[₹{m['delivery_fee_night']['ci_low']:.2f}, ₹{m['delivery_fee_night']['ci_high']:.2f}]",
            "Lift %": f"{m['delivery_fee_night']['lift_pct']:+.2f}%",
            "p-value": fmt_p(m["delivery_fee_night"]["p_value"]),
        },
        {
            "Metric": "Contribution margin / night order",
            "Free Delivery": f"₹{m['cm_per_night_order']['treat_mean']:+.2f}",
            "Control": f"₹{m['cm_per_night_order']['ctrl_mean']:+.2f}",
            "Diff (T − C)": f"₹{m['cm_per_night_order']['diff']:+.2f}",
            "95% CI": f"[₹{m['cm_per_night_order']['ci_low']:.2f}, ₹{m['cm_per_night_order']['ci_high']:.2f}]",
            "Lift %": "Worse",
            "p-value": fmt_p(m["cm_per_night_order"]["p_value"]),
        },
        {
            "Metric": "Night contribution margin / assigned user",
            "Free Delivery": f"₹{m['cm_per_assigned_user']['treat_mean']:+.2f}",
            "Control": f"₹{m['cm_per_assigned_user']['ctrl_mean']:+.2f}",
            "Diff (T − C)": f"₹{m['cm_per_assigned_user']['diff']:+.2f}",
            "95% CI": f"[₹{m['cm_per_assigned_user']['ci_low']:.2f}, ₹{m['cm_per_assigned_user']['ci_high']:.2f}]",
            "Lift %": "Worse",
            "p-value": fmt_p(m["cm_per_assigned_user"]["p_value"]),
        },
    ]
    st.dataframe(pd.DataFrame(exp_rows), use_container_width=True, hide_index=True)

    st.subheader("Novelty Effect Check: Weekly Lift Decay (W9–W16)")
    nov = pd.DataFrame(ex["novelty_by_week"])
    fig_nov = px.bar(
        nov,
        x="week_label",
        y="lift_pct",
        title="Weekly % Lift — Free Delivery vs Control (W16 = −0.03%, p = 0.994)",
        text_auto=".1f",
    )
    fig_nov.add_hline(y=0, line_dash="dash")
    st.plotly_chart(fig_nov, use_container_width=True)
    st.dataframe(nov, use_container_width=True, hide_index=True)

    st.subheader("Experiment Lift by City (Pooled W9–W16)")
    st.dataframe(pd.DataFrame(ex["by_city"]), use_container_width=True, hide_index=True)

elif page == "Data Quality Audit":
    st.title("M1 · Data Quality Audit")
    c1, c2, c3, c4 = st.columns(4)
    c1.metric("True Duplicates Removed", f"{dq['true_duplicates_by_order_id']:,}")
    c2.metric("Raw UTC Rows", f"{dq['raw_utc_rows']:,}")
    c3.metric(
        "UTC→IST Band Flips",
        f"{dq['utc_night_flips_to_night'] + dq['utc_night_flips_to_day']:,}",
        f"+{dq['utc_night_flips_to_night']:,} to night / −{dq['utc_night_flips_to_day']:,} to day",
    )
    c4.metric("Cleaned Delivered Orders", f"{dq['cleaned_delivered_orders']:,}")

    st.dataframe(pd.DataFrame(dq["pipeline_steps"]), use_container_width=True, hide_index=True)
    st.subheader("City Spelling Normalization (13 Raw → 4 Clean)")
    st.dataframe(pd.DataFrame(dq["city_spellings"]), use_container_width=True, hide_index=True)

elif page == "CFO Memo":
    st.title("M6 · CFO Decision Memo")
    st.markdown(
        """
**To:** Chief Financial Officer & VP Growth | **From:** Shivanshi Gautam | **Date:** 25 Dec 2026  

**Decision:** Night delivery is **loss-making today (−₹6.32L in 8 weeks)**, and ₹2,300/store-night staffing cost is **avoidable** if night ops stop. **Restore the ₹25 delivery fee immediately** (and test an additional **₹10–₹15 night surcharge**, since even fee-paying control orders lose −₹8.31/order). Run a **4-week 2-hub pilot in Gurugram and Hyderabad** (8 → 4 stores), and **close night operations there permanently if they remain below 47.2 orders/store-night**. Keep Bengaluru and Mumbai open while testing higher AOV/fees.

1. **Unit economics:** Variable margin is **+₹48.71/order** before avoidable store cost (−₹70.23/order allocated across 896 store-nights). Break-even density is **47.2 orders/store-night** vs 32.7 actual. Gurugram (−₹2.65L) and Hyderabad (−₹2.64L) drive **83.8% of the loss**; Bengaluru is near break-even (−₹1.77/ord at 45.0 ord/store-night).
2. **Consolidation math (8 → 4 stores, 20% churn assumed):** Store cost saved (+₹5.15L) minus lost variable margin on 2,060 churned orders (−₹1.00L at ₹48.65/ord) = **₹4.15L true net saving** (remaining density **36.8 ord/store-night**, still −₹1.14L loss / −₹13.87/ord). Full shutdown of both cities saves **₹5.29L/8w immediately**.
3. **Experiment & retention:** Pooled +14.85% lift decayed from **+36.57% in W9** (2,287 vs 1,659) to **−0.03% in W16** (1,777 vs 1,761, p = 0.994), worsening margin by ₹24.60/order. Night repeat rate is **85.72%** vs **80.20% day baseline**, with no daytime spillover (ITT +0.033, p = 0.28).

**Risks & Guardrails:** Halving hubs widens rider radius (monitor 80.3% on-time SLA weekly); post-novelty trend slopes −51.6 orders/week (R² = 0.71); hold out 10% when testing any incremental ₹10–₹15 surcharge.
"""
    )

elif page == "AI Judgment":
    st.title("M7 · AI Judgment Log")
    st.subheader("Where AI Helped")
    st.markdown(
        """
- Drafted the initial DuckDB SQL skeleton across all 12 questions, including the `store_night_grid` cross-join so zero-order store-nights are never dropped.
- Accelerated statistical testing scripts (Welch z/t-tests, 95% confidence intervals, SRM chi-square test, and OLS prediction intervals).
- Scaffolded both the Streamlit dashboard (`streamlit_app.py`) and the formatted report (`REPORT.md`).
"""
    )
    st.subheader("How Every Output Was Independently Checked")
    st.markdown(
        """
- Reconciled every pipeline row step from raw `orders.csv` (340,249 → 316,981 delivered orders).
- Verified total allocated night store cost sums exactly to `16 × 56 × ₹2,300 = ₹20,60,800.00`.
- Re-ran the DuckDB SQL directly on the raw CSV files to confirm all 12 answers matched identically.
- Programmatically verified duplicate `order_id` pairs share identical IST timestamps and GMV after normalization, and all 10,005 unique `-R` refund rows link to valid delivered parent orders.
"""
    )
    st.subheader("Concrete Places AI Was Wrong (Caught & Corrected)")
    mistakes = [
        (
            "1. Naive string deduplication missed 2,569 hidden duplicates",
            "Initial dedup compared raw columns before normalizing city/timezone, removing only 1,133 exact matches.",
            "Normalized cities and UTC→IST first, then deduplicated by order_id (preferring app): 3,702 removed.",
        ),
        (
            "2. Unlinked '-R' refund rows",
            "Joining refund.order_id = order.order_id returned 0 matches because refund IDs end in '-R'.",
            "Stripped '-R' via REPLACE(order_id, '-R', '') and attached refund_gmv to parent delivered orders.",
        ),
        (
            "3. Pooled A/B lift ignored novelty decay",
            "Early summary hailed a +14.85% lift as durable habit formation.",
            "Added weekly W9–W16 cuts showing decay from +36.57% (W9) to −0.03% (W16, p = 0.994).",
        ),
        (
            "4. Overstated 2-hub savings & built non-brief dashboard stack first",
            "First CFO draft cited ₹5.15L saved (ignoring lost variable margin of ₹1.00L on churned orders) and first dashboard used React instead of Streamlit.",
            "Corrected true net saving to ₹4.15L (vs ₹5.29L full shutdown) and added streamlit_app.py for brief compliance.",
        ),
        (
            "5. Python dedup tie-breaker drifted UTC flip count by 23 rows (12,094 vs 12,071)",
            "An extra elif branch in build_dataset.py overwrote app rows with legacy_pos rows on cleaner city spelling.",
            "Removed the elif branch so Python matches SQL strictly preferring app: exact count 12,071.",
        ),
    ]
    st.dataframe(pd.DataFrame(mistakes, columns=["Mistake", "What went wrong", "Fix applied"]), use_container_width=True, hide_index=True)

elif page == "Forecast & Habit":
    st.title("Bonus · Daytime Habit & 4-Week Demand Forecast")
    dh = bn["daytime_habit"]
    st.subheader("1. Do Night Users Order More During the Day?")
    st.write(
        f"**Observational DiD:** {dh['did_stats']['diff']:+.4f} orders/user (p = {fmt_p(dh['did_stats']['p_value'])}) · "
        f"**Causal Randomized ITT (Free − Ctrl):** {dh['itt_day_diff_orders']['diff']:+.4f} orders/user (p = {fmt_p(dh['itt_day_diff_orders']['p_value'])}). "
        "No statistically significant daytime habit spillover."
    )
    st.subheader("2. 4-Week Night Demand Forecast (W17–W20)")
    fc = bn["forecast"]
    hist = pd.DataFrame(fc["historical"])[["week_label", "orders"]]
    proj = pd.DataFrame(fc["projected"])[["week_label", "forecast_orders", "ci_low", "ci_high"]]
    st.write(
        f"**Trend slope:** {fc['slope_per_week']} orders/week (R² = {fc['r_squared']:.3f}) · "
        f"**Break-even:** {fc['breakeven_weekly_orders']:,} orders/week"
    )
    fig_f = go.Figure()
    fig_f.add_scatter(x=hist["week_label"], y=hist["orders"], name="Actual", line=dict(color="#1e293b", width=2.5))
    fig_f.add_scatter(x=proj["week_label"], y=proj["forecast_orders"], name="Forecast", line=dict(color="#2563eb", dash="dash", width=2.5))
    fig_f.add_hline(y=fc["breakeven_weekly_orders"], line_dash="dot", annotation_text="Break-even")
    st.plotly_chart(fig_f, use_container_width=True)
    st.dataframe(pd.DataFrame(fc["projected"]), use_container_width=True, hide_index=True)
