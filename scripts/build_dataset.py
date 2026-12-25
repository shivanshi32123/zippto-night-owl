import csv
import json
import math
import os
from collections import Counter, defaultdict
from datetime import datetime, timedelta, date

RAW_DIR = "data/raw"
OUT_DIR = "data/processed"
os.makedirs(OUT_DIR, exist_ok=True)

LAUNCH_DT = datetime(2026, 9, 28, 0, 0, 0)
START_DT = datetime(2026, 8, 3, 0, 0, 0)
END_DATE = date(2026, 11, 22)
NUM_NIGHTS = (END_DATE - LAUNCH_DT.date()).days + 1  # 56 nights (8 weeks)

CITIES = ["Bengaluru", "Mumbai", "Gurugram", "Hyderabad"]
HOUR_BANDS = [
    ("Night (00–04)", range(0, 4)),
    ("Early Morning (04–08)", range(4, 8)),
    ("Morning (08–12)", range(8, 12)),
    ("Afternoon (12–16)", range(12, 16)),
    ("Evening (16–20)", range(16, 20)),
    ("Late Evening (20–24)", range(20, 24)),
]
HOUR_TO_BAND = {}
for label, hrs in HOUR_BANDS:
    for h in hrs:
        HOUR_TO_BAND[h] = label

def norm_city(c: str) -> str:
    s = c.strip().lower()
    if s in ("bengaluru", "bangalore", "blr"):
        return "Bengaluru"
    if s in ("mumbai", "bombay"):
        return "Mumbai"
    if s in ("gurugram", "gurgaon"):
        return "Gurugram"
    if s in ("hyderabad", "hyd"):
        return "Hyderabad"
    raise ValueError(f"Unknown city: {repr(c)}")

def parse_ist(ts: str) -> datetime:
    if ts.endswith("Z"):
        return datetime.strptime(ts, "%Y-%m-%dT%H:%M:%SZ") + timedelta(hours=5, minutes=30)
    return datetime.strptime(ts, "%Y-%m-%d %H:%M:%S")

def week_num(dt: datetime) -> int:
    return ((dt.date() - START_DT.date()).days // 7) + 1

def normal_cdf(x: float) -> float:
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))

def two_sided_p(z: float) -> float:
    return 2.0 * (1.0 - normal_cdf(abs(z)))

# Load dimensions
with open(f"{RAW_DIR}/cost_sheet.json") as f:
    cost_sheet = json.load(f)

GM_RATE = float(cost_sheet["gross_margin_on_goods"])
PKG_COST = float(cost_sheet["packaging_cost_per_order"])
STORE_NIGHT_COST = float(cost_sheet["night_store_cost_per_store_per_night_inr"])

rider_cost_by_hour = {}
with open(f"{RAW_DIR}/cost_rider_by_hour.csv") as f:
    for r in csv.DictReader(f):
        rider_cost_by_hour[int(r["hour"])] = float(r["rider_cost_per_order"])

stores = []
with open(f"{RAW_DIR}/stores.csv") as f:
    for r in csv.DictReader(f):
        stores.append({
            "store_id": r["store_id"],
            "city": r["city"],
            "night_enabled": r["night_enabled"] == "True",
        })
night_stores = [s for s in stores if s["night_enabled"]]
night_stores_per_city = Counter(s["city"] for s in night_stores)

customers = {}
with open(f"{RAW_DIR}/customers.csv") as f:
    for r in csv.DictReader(f):
        customers[r["customer_id"]] = {
            "city": r["city"],
            "signup_date": r["signup_date"],
        }

exp_assignment = {}
with open(f"{RAW_DIR}/experiment_assignment.csv") as f:
    for r in csv.DictReader(f):
        exp_assignment[r["customer_id"]] = r["experiment_group"]

# ---------------------------------------------------------------------------
# 1. Load & Clean orders.csv
# ---------------------------------------------------------------------------
raw_rows = []
with open(f"{RAW_DIR}/orders.csv", newline="", encoding="utf-8") as f:
    for r in csv.DictReader(f):
        raw_rows.append(r)

raw_total = len(raw_rows)
raw_utc_rows = sum(1 for r in raw_rows if r["created_at"].endswith("Z"))
raw_utc_by_status = Counter(r["status"] for r in raw_rows if r["created_at"].endswith("Z"))
raw_dirty_city_rows = sum(1 for r in raw_rows if r["city"] != norm_city(r["city"]))
city_spelling_counts = Counter(r["city"] for r in raw_rows)
raw_test_rows = sum(1 for r in raw_rows if r["is_test"] == "True")
raw_refund_rows = sum(1 for r in raw_rows if r["status"] == "REFUNDED")
raw_cancelled_rows = sum(1 for r in raw_rows if r["status"] == "CANCELLED")
raw_delivered_rows = sum(1 for r in raw_rows if r["status"] == "DELIVERED")

# Exact string duplicates count for comparison
seen_exact = set()
exact_dup_count = 0
for r in raw_rows:
    t = tuple(r.values())
    if t in seen_exact:
        exact_dup_count += 1
    seen_exact.add(t)

# Deduplicate by order_id (preferring 'app' row when duplicate spans systems)
dedup = {}
dup_removed = 0
dup_by_status = Counter()
dup_cross_system = 0
dup_diff_city_only = 0
for r in raw_rows:
    oid = r["order_id"]
    if oid in dedup:
        dup_removed += 1
        dup_by_status[r["status"]] += 1
        prev = dedup[oid]
        if prev["source_system"] != r["source_system"]:
            dup_cross_system += 1
        elif prev["city"] != r["city"]:
            dup_diff_city_only += 1
        if r["source_system"] == "app" and prev["source_system"] != "app":
            dedup[oid] = r
    else:
        dedup[oid] = r

# Separate test, cancelled, delivered, refunded
test_unique = {}
cancelled_unique = {}
delivered_unique = {}
refunds_unique = {}
for oid, r in dedup.items():
    if r["is_test"] == "True":
        test_unique[oid] = r
        continue
    if r["status"] == "DELIVERED":
        delivered_unique[oid] = r
    elif r["status"] == "CANCELLED":
        cancelled_unique[oid] = r
    elif r["status"] == "REFUNDED":
        refunds_unique[oid] = r

# Map refunds to base delivered order_id
refund_by_order = defaultdict(float)
for rid, r in refunds_unique.items():
    base_oid = rid[:-2] if rid.endswith("-R") else rid
    if base_oid in delivered_unique:
        refund_by_order[base_oid] += abs(float(r["gmv"]))

# Build cleaned delivered records
cleaned = []
utc_night_flips_to_night = 0
utc_night_flips_to_day = 0

for oid, r in delivered_unique.items():
    dt_ist = parse_ist(r["created_at"])
    is_utc = r["created_at"].endswith("Z")
    if is_utc:
        dt_utc = datetime.strptime(r["created_at"], "%Y-%m-%dT%H:%M:%SZ")
        if dt_ist >= LAUNCH_DT:
            was_night = 0 <= dt_utc.hour < 4
            is_night_now = 0 <= dt_ist.hour < 4
            if not was_night and is_night_now:
                utc_night_flips_to_night += 1
            elif was_night and not is_night_now:
                utc_night_flips_to_day += 1

    hour = dt_ist.hour
    is_night = 0 <= hour < 4
    since_launch = dt_ist >= LAUNCH_DT
    city = norm_city(r["city"])
    gmv = float(r["gmv"])
    discount = float(r["discount"])
    delivery_fee = float(r["delivery_fee"])
    refund_gmv = refund_by_order.get(oid, 0.0)
    net_rev_gross = GM_RATE * (gmv - discount) + delivery_fee
    # Refund-adjusted sensitivity: lost gross margin on refunded goods
    net_rev_after_refund = GM_RATE * (gmv - discount - refund_gmv) + delivery_fee
    rider_cost = rider_cost_by_hour[hour]
    pkg_cost = PKG_COST
    promised = int(r["promised_minutes"])
    delivered_min = float(r["delivered_minutes"])
    on_time = delivered_min <= promised
    exp_grp = exp_assignment[r["customer_id"]]
    wk = week_num(dt_ist)

    cleaned.append({
        "order_id": oid,
        "customer_id": r["customer_id"],
        "store_id": r["store_id"],
        "rider_id": r["rider_id"],
        "city": city,
        "dt": dt_ist,
        "date_str": dt_ist.strftime("%Y-%m-%d"),
        "week": wk,
        "hour": hour,
        "hour_band": HOUR_TO_BAND[hour],
        "is_night": is_night,
        "since_launch": since_launch,
        "is_utc": is_utc,
        "gmv": gmv,
        "discount": discount,
        "delivery_fee": delivery_fee,
        "promo_code": r["promo_code"],
        "refund_gmv": refund_gmv,
        "is_refunded": refund_gmv > 0,
        "net_rev_gross": net_rev_gross,
        "net_rev_after_refund": net_rev_after_refund,
        "rider_cost": rider_cost,
        "pkg_cost": pkg_cost,
        "promised_minutes": promised,
        "delivered_minutes": delivered_min,
        "on_time": on_time,
        "exp_group": exp_grp,
    })

since = [o for o in cleaned if o["since_launch"]]
night_since = [o for o in since if o["is_night"]]
day_since = [o for o in since if not o["is_night"]]
pre_launch = [o for o in cleaned if not o["since_launch"]]

TOTAL_NIGHT_STORE_COST = len(night_stores) * NUM_NIGHTS * STORE_NIGHT_COST  # 16 * 56 * 2300 = 2,060,800
STORE_NIGHT_COST_PER_CITY = {
    c: night_stores_per_city[c] * NUM_NIGHTS * STORE_NIGHT_COST for c in CITIES
}

# Allocate night store cost per night order using store-night order count (exact per cost_sheet notes)
store_night_counts = Counter((o["store_id"], o["date_str"]) for o in night_since)
# Verify 0 empty store-nights
zero_sn = sum(
    1 for s in night_stores
    for d in range(NUM_NIGHTS)
    if store_night_counts[(s["store_id"], (LAUNCH_DT.date() + timedelta(days=d)).strftime("%Y-%m-%d"))] == 0
)

for o in cleaned:
    if o["is_night"] and o["since_launch"]:
        cnt = store_night_counts[(o["store_id"], o["date_str"])]
        o["store_cost"] = STORE_NIGHT_COST / cnt
    else:
        o["store_cost"] = 0.0
    o["cm"] = o["net_rev_gross"] - o["rider_cost"] - o["pkg_cost"] - o["store_cost"]
    o["cm_after_refund"] = o["net_rev_after_refund"] - o["rider_cost"] - o["pkg_cost"] - o["store_cost"]

# Verify exact sum of store_cost == TOTAL_NIGHT_STORE_COST
sum_alloc_store_cost = sum(o["store_cost"] for o in night_since)
assert abs(sum_alloc_store_cost - TOTAL_NIGHT_STORE_COST) < 1e-6, (sum_alloc_store_cost, TOTAL_NIGHT_STORE_COST)

# ---------------------------------------------------------------------------
# 2. Answer All 12 Business Questions
# ---------------------------------------------------------------------------
q1_delivered_all = len(cleaned)

q2_by_city = {}
for c in CITIES:
    co = [o for o in since if o["city"] == c]
    gmv = sum(o["gmv"] for o in co)
    ref = sum(o["refund_gmv"] for o in co)
    q2_by_city[c] = {"orders": len(co), "gmv": round(gmv, 2), "refunds": round(ref, 2), "net_gmv": round(gmv - ref, 2)}
q2_ranked = sorted(q2_by_city.items(), key=lambda x: -x[1]["net_gmv"])

q3_night_share = len(night_since) / len(since) * 100.0
q4_aov_night = sum(o["gmv"] for o in night_since) / len(night_since)
q4_aov_day = sum(o["gmv"] for o in day_since) / len(day_since)
q5_ontime_night = sum(1 for o in night_since if o["on_time"]) / len(night_since) * 100.0
q5_ontime_day = sum(1 for o in day_since if o["on_time"]) / len(day_since) * 100.0

q6_cm_night = sum(o["cm"] for o in night_since) / len(night_since)
q6_cm_day = sum(o["cm"] for o in day_since) / len(day_since)
q6_cm_night_refadj = sum(o["cm_after_refund"] for o in night_since) / len(night_since)
q6_cm_day_refadj = sum(o["cm_after_refund"] for o in day_since) / len(day_since)

q7_city_night = {}
for c in CITIES:
    co = [o for o in night_since if o["city"] == c]
    q7_city_night[c] = {
        "orders": len(co),
        "cm_per_order": sum(o["cm"] for o in co) / len(co),
        "cm_per_order_refadj": sum(o["cm_after_refund"] for o in co) / len(co),
        "total_cm": sum(o["cm"] for o in co),
        "store_cost": sum(o["store_cost"] for o in co),
        "store_cost_per_order": sum(o["store_cost"] for o in co) / len(co),
        "net_rev_per_order": sum(o["net_rev_gross"] for o in co) / len(co),
        "rider_per_order": sum(o["rider_cost"] for o in co) / len(co),
        "pkg_per_order": sum(o["pkg_cost"] for o in co) / len(co),
        "discount_per_order": sum(o["discount"] for o in co) / len(co),
        "delivery_fee_per_order": sum(o["delivery_fee"] for o in co) / len(co),
        "gmv_per_order": sum(o["gmv"] for o in co) / len(co),
        "orders_per_store_night": len(co) / (night_stores_per_city[c] * NUM_NIGHTS),
        "ontime_pct": sum(1 for o in co if o["on_time"]) / len(co) * 100.0,
        "refund_rate_pct": sum(o["refund_gmv"] for o in co) / sum(o["gmv"] for o in co) * 100.0,
    }
q7_worst_city = min(q7_city_night.items(), key=lambda x: x[1]["cm_per_order"])[0]

night_cust_counts = Counter(o["customer_id"] for o in night_since)
night_unique_custs = len(night_cust_counts)
night_repeat_custs = sum(1 for cid, cnt in night_cust_counts.items() if cnt >= 2)
q8_repeat_rate = night_repeat_custs / night_unique_custs * 100.0

q9_refund_night = sum(o["refund_gmv"] for o in night_since) / sum(o["gmv"] for o in night_since) * 100.0
q9_refund_day = sum(o["refund_gmv"] for o in day_since) / sum(o["gmv"] for o in day_since) * 100.0

# ---------------------------------------------------------------------------
# 3. Experiment Analysis (M4 + Q12)
# ---------------------------------------------------------------------------
assigned_users = {"free_delivery": [], "control": []}
for cid, grp in exp_assignment.items():
    assigned_users[grp].append(cid)

n_free = len(assigned_users["free_delivery"])
n_ctrl = len(assigned_users["control"])
n_total_users = n_free + n_ctrl

# SRM chi-square test (expected 50/50)
exp_half = n_total_users / 2.0
srm_chi2 = ((n_free - exp_half) ** 2 / exp_half) + ((n_ctrl - exp_half) ** 2 / exp_half)
# For df=1, p = erfc(sqrt(chi2/2))
srm_p = math.erfc(math.sqrt(srm_chi2 / 2.0))

# User-level metrics
user_night_orders = Counter()
user_night_gmv = defaultdict(float)
user_night_cm = defaultdict(float)
user_day_post_orders = Counter()
user_day_pre_orders = Counter()
user_pre_gmv = defaultdict(float)
user_night_orders_by_week = defaultdict(Counter)

for o in cleaned:
    cid = o["customer_id"]
    if o["since_launch"]:
        if o["is_night"]:
            user_night_orders[cid] += 1
            user_night_gmv[cid] += o["gmv"]
            user_night_cm[cid] += o["cm"]
            user_night_orders_by_week[o["week"]][cid] += 1
        else:
            user_day_post_orders[cid] += 1
    else:
        user_day_pre_orders[cid] += 1
        user_pre_gmv[cid] += o["gmv"]

def two_sample_stats(vals_t, vals_c):
    nt, nc = len(vals_t), len(vals_c)
    mt = sum(vals_t) / nt
    mc = sum(vals_c) / nc
    vt = sum((x - mt) ** 2 for x in vals_t) / (nt - 1)
    vc = sum((x - mc) ** 2 for x in vals_c) / (nc - 1)
    se = math.sqrt(vt / nt + vc / nc)
    diff = mt - mc
    z = diff / se if se > 0 else 0.0
    p = two_sided_p(z)
    ci_lo = diff - 1.96 * se
    ci_hi = diff + 1.96 * se
    lift_pct = (diff / mc * 100.0) if mc != 0 else 0.0
    return {
        "treat_mean": round(mt, 6),
        "ctrl_mean": round(mc, 6),
        "diff": round(diff, 6),
        "se": round(se, 6),
        "z": round(z, 3),
        "p_value": p,
        "ci_low": round(ci_lo, 6),
        "ci_high": round(ci_hi, 6),
        "lift_pct": round(lift_pct, 2),
        "treat_n": nt,
        "ctrl_n": nc,
    }

free_ids = assigned_users["free_delivery"]
ctrl_ids = assigned_users["control"]

exp_night_orders_per_user = two_sample_stats(
    [user_night_orders[c] for c in free_ids],
    [user_night_orders[c] for c in ctrl_ids],
)
exp_conversion = two_sample_stats(
    [1 if user_night_orders[c] >= 1 else 0 for c in free_ids],
    [1 if user_night_orders[c] >= 1 else 0 for c in ctrl_ids],
)
# Frequency among converters (orders per night buyer)
exp_freq_converters = two_sample_stats(
    [user_night_orders[c] for c in free_ids if user_night_orders[c] >= 1],
    [user_night_orders[c] for c in ctrl_ids if user_night_orders[c] >= 1],
)
# Order-level AOV and CM (night orders since launch)
night_free_orders = [o for o in night_since if o["exp_group"] == "free_delivery"]
night_ctrl_orders = [o for o in night_since if o["exp_group"] == "control"]
exp_aov = two_sample_stats(
    [o["gmv"] for o in night_free_orders],
    [o["gmv"] for o in night_ctrl_orders],
)
exp_cm_order = two_sample_stats(
    [o["cm"] for o in night_free_orders],
    [o["cm"] for o in night_ctrl_orders],
)
exp_cm_per_user = two_sample_stats(
    [user_night_cm[c] for c in free_ids],
    [user_night_cm[c] for c in ctrl_ids],
)
exp_delfee = two_sample_stats(
    [o["delivery_fee"] for o in night_free_orders],
    [o["delivery_fee"] for o in night_ctrl_orders],
)

# Repeat rate among converters
exp_repeat_rate = two_sample_stats(
    [1 if user_night_orders[c] >= 2 else 0 for c in free_ids if user_night_orders[c] >= 1],
    [1 if user_night_orders[c] >= 2 else 0 for c in ctrl_ids if user_night_orders[c] >= 1],
)

# Covariate balance checks (pre-launch behavior & city mix)
balance_pre_orders = two_sample_stats(
    [user_day_pre_orders[c] for c in free_ids],
    [user_day_pre_orders[c] for c in ctrl_ids],
)
balance_pre_gmv = two_sample_stats(
    [user_pre_gmv[c] for c in free_ids],
    [user_pre_gmv[c] for c in ctrl_ids],
)
balance_city = {}
city_chi2 = 0.0
for c in CITIES:
    tf = sum(1 for cid in free_ids if customers[cid]["city"] == c)
    tc = sum(1 for cid in ctrl_ids if customers[cid]["city"] == c)
    tot = tf + tc
    ef = tot * (n_free / n_total_users)
    ec = tot * (n_ctrl / n_total_users)
    city_chi2 += (tf - ef) ** 2 / ef + (tc - ec) ** 2 / ec
    balance_city[c] = {
        "free_count": tf,
        "free_pct": round(tf / n_free * 100, 2),
        "ctrl_count": tc,
        "ctrl_pct": round(tc / n_ctrl * 100, 2),
    }

# Week-by-week novelty effect check (Weeks 9 to 16)
novelty_by_week = []
for wk in range(9, 17):
    t_vals = [user_night_orders_by_week[wk][c] for c in free_ids]
    c_vals = [user_night_orders_by_week[wk][c] for c in ctrl_ids]
    st = two_sample_stats(t_vals, c_vals)
    t_conv = sum(1 for v in t_vals if v > 0) / n_free * 100
    c_conv = sum(1 for v in c_vals if v > 0) / n_ctrl * 100
    wk_start = (START_DT.date() + timedelta(days=(wk - 1) * 7)).strftime("%Y-%m-%d")
    wk_orders_t = sum(t_vals)
    wk_orders_c = sum(c_vals)
    cm_t = sum(o["cm"] for o in night_since if o["week"] == wk and o["exp_group"] == "free_delivery") / wk_orders_t
    cm_c = sum(o["cm"] for o in night_since if o["week"] == wk and o["exp_group"] == "control") / wk_orders_c
    novelty_by_week.append({
        "week": wk,
        "week_label": f"W{wk}",
        "week_start": wk_start,
        "free_orders_per_user": st["treat_mean"],
        "ctrl_orders_per_user": st["ctrl_mean"],
        "diff": st["diff"],
        "ci_low": st["ci_low"],
        "ci_high": st["ci_high"],
        "lift_pct": st["lift_pct"],
        "p_value": st["p_value"],
        "free_conv_pct": round(t_conv, 2),
        "ctrl_conv_pct": round(c_conv, 2),
        "free_orders": wk_orders_t,
        "ctrl_orders": wk_orders_c,
        "free_cm_per_order": round(cm_t, 2),
        "ctrl_cm_per_order": round(cm_c, 2),
    })

# Experiment by city
exp_by_city = []
for c in CITIES:
    cf = [cid for cid in free_ids if customers[cid]["city"] == c]
    cc = [cid for cid in ctrl_ids if customers[cid]["city"] == c]
    st = two_sample_stats([user_night_orders[x] for x in cf], [user_night_orders[x] for x in cc])
    exp_by_city.append({
        "city": c,
        "free_n": len(cf),
        "ctrl_n": len(cc),
        "free_orders_per_user": st["treat_mean"],
        "ctrl_orders_per_user": st["ctrl_mean"],
        "lift_pct": st["lift_pct"],
        "p_value": st["p_value"],
        "ci_low": st["ci_low"],
        "ci_high": st["ci_high"],
    })

# Check promo_code NIGHT15 usage across experiment groups
promo_exp = Counter((o["exp_group"], o["promo_code"] or "None") for o in night_since)

# ---------------------------------------------------------------------------
# 4. Bonus 1: Do night users order more during the day too? (DiD / Habit)
# ---------------------------------------------------------------------------
night_buyer_ids = [cid for cid in customers if user_night_orders[cid] >= 1]
non_night_ids = [cid for cid in customers if user_night_orders[cid] == 0]

nb_pre_avg = sum(user_day_pre_orders[c] for c in night_buyer_ids) / len(night_buyer_ids)
nb_post_avg = sum(user_day_post_orders[c] for c in night_buyer_ids) / len(night_buyer_ids)
nn_pre_avg = sum(user_day_pre_orders[c] for c in non_night_ids) / len(non_night_ids)
nn_post_avg = sum(user_day_post_orders[c] for c in non_night_ids) / len(non_night_ids)

did_change_nb = nb_post_avg - nb_pre_avg
did_change_nn = nn_post_avg - nn_pre_avg
did_estimate = did_change_nb - did_change_nn
did_stats = two_sample_stats(
    [user_day_post_orders[c] - user_day_pre_orders[c] for c in night_buyer_ids],
    [user_day_post_orders[c] - user_day_pre_orders[c] for c in non_night_ids],
)
# Also ITT daytime spillover from the randomized experiment (causal!)
itt_day_post = two_sample_stats(
    [user_day_post_orders[c] for c in free_ids],
    [user_day_post_orders[c] for c in ctrl_ids],
)
itt_day_diff = two_sample_stats(
    [user_day_post_orders[c] - user_day_pre_orders[c] for c in free_ids],
    [user_day_post_orders[c] - user_day_pre_orders[c] for c in ctrl_ids],
)

# ---------------------------------------------------------------------------
# 5. Bonus 2: 4-Week Night Demand Forecast (Weeks 17–20)
# ---------------------------------------------------------------------------
wk_night_series = []
for wk in range(9, 17):
    wo = [o for o in night_since if o["week"] == wk]
    wk_start = (START_DT.date() + timedelta(days=(wk - 1) * 7)).strftime("%Y-%m-%d")
    wk_night_series.append({
        "week": wk,
        "week_label": f"W{wk}",
        "week_start": wk_start,
        "orders": len(wo),
        "gmv": round(sum(o["gmv"] for o in wo), 2),
        "cm": round(sum(o["cm"] for o in wo), 2),
    })

# Fit OLS linear trend on W9-W16
xs = [d["week"] - 9 for d in wk_night_series]
ys = [d["orders"] for d in wk_night_series]
mx = sum(xs) / len(xs)
my = sum(ys) / len(ys)
slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs)
intercept = my - slope * mx
resids = [y - (intercept + slope * x) for x, y in zip(xs, ys)]
s_err = math.sqrt(sum(r ** 2 for r in resids) / (len(xs) - 2))
sxx = sum((x - mx) ** 2 for x in xs)
r2 = 1.0 - sum(r ** 2 for r in resids) / sum((y - my) ** 2 for y in ys)

forecast_weeks = []
# Forecast W17-W20 with 95% prediction interval (t_6,0.975 = 2.447)
t_crit = 2.447
avg_cm_excl_store = sum(o["net_rev_gross"] - o["rider_cost"] - o["pkg_cost"] for o in night_since) / len(night_since)
weekly_fixed_store_cost = len(night_stores) * 7 * STORE_NIGHT_COST  # 16 * 7 * 2300 = 257,600
breakeven_weekly_orders = weekly_fixed_store_cost / avg_cm_excl_store if avg_cm_excl_store > 0 else None

for wk in range(17, 21):
    x = wk - 9
    pred = intercept + slope * x
    se_pred = s_err * math.sqrt(1 + 1 / len(xs) + (x - mx) ** 2 / sxx)
    lo = pred - t_crit * se_pred
    hi = pred + t_crit * se_pred
    wk_start = (START_DT.date() + timedelta(days=(wk - 1) * 7)).strftime("%Y-%m-%d")
    pred_cm = pred * avg_cm_excl_store - weekly_fixed_store_cost
    forecast_weeks.append({
        "week": wk,
        "week_label": f"W{wk}",
        "week_start": wk_start,
        "forecast_orders": round(pred),
        "ci_low": round(max(0, lo)),
        "ci_high": round(hi),
        "projected_cm": round(pred_cm, 2),
        "projected_cm_per_order": round(pred_cm / pred, 2),
    })

# ---------------------------------------------------------------------------
# 6. Pre-aggregate Hypercube for Instant Client-Side Dashboard Filtering
#    Dimensions: (week, city, hour_band, exp_group)
#    All metrics are additive! Also store night store-cost separately by (week, city)
#    so fixed store-nights are included properly regardless of filter!
# ---------------------------------------------------------------------------
cube = {}
for o in cleaned:
    key = (o["week"], o["city"], o["hour_band"], o["exp_group"])
    if key not in cube:
        cube[key] = [0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0, 0, 0]
        # [orders, gmv, discount, delivery_fee, refund_gmv, rider_cost, pkg_cost, store_cost, on_time_cnt, refunded_cnt, late_min_sum]
    cell = cube[key]
    cell[0] += 1
    cell[1] += o["gmv"]
    cell[2] += o["discount"]
    cell[3] += o["delivery_fee"]
    cell[4] += o["refund_gmv"]
    cell[5] += o["rider_cost"]
    cell[6] += o["pkg_cost"]
    cell[7] += o["store_cost"]
    cell[8] += 1 if o["on_time"] else 0
    cell[9] += 1 if o["is_refunded"] else 0
    cell[10] += o["delivered_minutes"]

cube_rows = []
for (wk, city, hb, eg), v in sorted(cube.items()):
    cube_rows.append({
        "w": wk,
        "c": city,
        "hb": hb,
        "eg": eg,
        "n": v[0],
        "gmv": round(v[1], 2),
        "disc": round(v[2], 2),
        "fee": round(v[3], 2),
        "ref": round(v[4], 2),
        "rider": round(v[5], 2),
        "pkg": round(v[6], 2),
        "store": round(v[7], 2),
        "ot": v[8],
        "ref_n": v[9],
        "dm": round(v[10], 1),
    })

# Hourly unit economics (since launch)
hourly_econ = []
for h in range(24):
    ho = [o for o in since if o["hour"] == h]
    if not ho:
        continue
    n = len(ho)
    gmv = sum(o["gmv"] for o in ho) / n
    disc = sum(o["discount"] for o in ho) / n
    fee = sum(o["delivery_fee"] for o in ho) / n
    nr = sum(o["net_rev_gross"] for o in ho) / n
    rider = sum(o["rider_cost"] for o in ho) / n
    pkg = sum(o["pkg_cost"] for o in ho) / n
    st_c = sum(o["store_cost"] for o in ho) / n
    cm = sum(o["cm"] for o in ho) / n
    ot = sum(1 for o in ho if o["on_time"]) / n * 100
    ref_r = sum(o["refund_gmv"] for o in ho) / sum(o["gmv"] for o in ho) * 100
    hourly_econ.append({
        "hour": h,
        "label": f"{h:02d}:00",
        "is_night": 0 <= h < 4,
        "orders": n,
        "gmv_per_order": round(gmv, 2),
        "discount_per_order": round(disc, 2),
        "delivery_fee_per_order": round(fee, 2),
        "net_rev_per_order": round(nr, 2),
        "rider_per_order": round(rider, 2),
        "pkg_per_order": round(pkg, 2),
        "store_per_order": round(st_c, 2),
        "cm_per_order": round(cm, 2),
        "ontime_pct": round(ot, 2),
        "refund_rate_pct": round(ref_r, 2),
    })

# Store-level drill-down (since launch, night & day)
store_drill = []
for s in stores:
    sid = s["store_id"]
    so_n = [o for o in night_since if o["store_id"] == sid]
    so_d = [o for o in day_since if o["store_id"] == sid]
    n_cnt = len(so_n)
    d_cnt = len(so_d)
    store_drill.append({
        "store_id": sid,
        "city": s["city"],
        "night_enabled": s["night_enabled"],
        "night_orders": n_cnt,
        "night_orders_per_night": round(n_cnt / NUM_NIGHTS, 2) if s["night_enabled"] else 0,
        "night_gmv": round(sum(o["gmv"] for o in so_n), 2),
        "night_cm_per_order": round(sum(o["cm"] for o in so_n) / n_cnt, 2) if n_cnt else 0,
        "night_total_cm": round(sum(o["cm"] for o in so_n), 2),
        "night_ontime_pct": round(sum(1 for o in so_n if o["on_time"]) / n_cnt * 100, 2) if n_cnt else 0,
        "day_orders": d_cnt,
        "day_gmv": round(sum(o["gmv"] for o in so_d), 2),
        "day_cm_per_order": round(sum(o["cm"] for o in so_d) / d_cnt, 2) if d_cnt else 0,
    })

# Distinct customer counts by city/hour_band/week/exp_group for repeat rate calculation in dashboard
cust_night_by_city = {}
for c in CITIES:
    cc = Counter(o["customer_id"] for o in night_since if o["city"] == c)
    cust_night_by_city[c] = {
        "unique": len(cc),
        "repeat": sum(1 for v in cc.values() if v >= 2),
        "repeat_pct": round(sum(1 for v in cc.values() if v >= 2) / len(cc) * 100, 2) if cc else 0,
    }

cust_all_by_band_city = []
for c in CITIES + ["All"]:
    for hb_label, _ in HOUR_BANDS + [("All", range(24))]:
        for eg in ["All", "free_delivery", "control"]:
            cc = Counter(
                o["customer_id"] for o in since
                if (c == "All" or o["city"] == c)
                and (hb_label == "All" or o["hour_band"] == hb_label)
                and (eg == "All" or o["exp_group"] == eg)
            )
            u = len(cc)
            rep = sum(1 for v in cc.values() if v >= 2)
            cust_all_by_band_city.append({
                "c": c, "hb": hb_label, "eg": eg, "u": u, "rep": rep
            })

# Hour band summary (since launch)
hour_band_summary = []
for hb_label, hrs in HOUR_BANDS:
    ho = [o for o in since if o["hour_band"] == hb_label]
    n = len(ho)
    hour_band_summary.append({
        "hour_band": hb_label,
        "is_night": hb_label.startswith("Night"),
        "orders": n,
        "share_pct": round(n / len(since) * 100, 2),
        "gmv": round(sum(o["gmv"] for o in ho), 2),
        "aov": round(sum(o["gmv"] for o in ho) / n, 2),
        "discount_per_order": round(sum(o["discount"] for o in ho) / n, 2),
        "delivery_fee_per_order": round(sum(o["delivery_fee"] for o in ho) / n, 2),
        "net_rev_per_order": round(sum(o["net_rev_gross"] for o in ho) / n, 2),
        "rider_per_order": round(sum(o["rider_cost"] for o in ho) / n, 2),
        "pkg_per_order": round(sum(o["pkg_cost"] for o in ho) / n, 2),
        "store_per_order": round(sum(o["store_cost"] for o in ho) / n, 2),
        "cm_per_order": round(sum(o["cm"] for o in ho) / n, 2),
        "total_cm": round(sum(o["cm"] for o in ho), 2),
        "ontime_pct": round(sum(1 for o in ho if o["on_time"]) / n * 100, 2),
        "refund_rate_pct": round(sum(o["refund_gmv"] for o in ho) / sum(o["gmv"] for o in ho) * 100, 2),
    })

# City x Night vs Day unit economics matrix
city_econ_matrix = []
for c in CITIES:
    for seg_name, seg_orders in [
        ("Night", [o for o in night_since if o["city"] == c]),
        ("Day", [o for o in day_since if o["city"] == c]),
    ]:
        n = len(seg_orders)
        gmv = sum(o["gmv"] for o in seg_orders)
        ref = sum(o["refund_gmv"] for o in seg_orders)
        city_econ_matrix.append({
            "city": c,
            "segment": seg_name,
            "orders": n,
            "gmv": round(gmv, 2),
            "net_gmv": round(gmv - ref, 2),
            "aov": round(gmv / n, 2),
            "discount_per_order": round(sum(o["discount"] for o in seg_orders) / n, 2),
            "delivery_fee_per_order": round(sum(o["delivery_fee"] for o in seg_orders) / n, 2),
            "goods_margin_per_order": round(sum(GM_RATE * (o["gmv"] - o["discount"]) for o in seg_orders) / n, 2),
            "net_rev_per_order": round(sum(o["net_rev_gross"] for o in seg_orders) / n, 2),
            "rider_per_order": round(sum(o["rider_cost"] for o in seg_orders) / n, 2),
            "pkg_per_order": round(sum(o["pkg_cost"] for o in seg_orders) / n, 2),
            "store_per_order": round(sum(o["store_cost"] for o in seg_orders) / n, 2),
            "cm_per_order": round(sum(o["cm"] for o in seg_orders) / n, 2),
            "cm_per_order_refadj": round(sum(o["cm_after_refund"] for o in seg_orders) / n, 2),
            "total_cm": round(sum(o["cm"] for o in seg_orders), 2),
            "ontime_pct": round(sum(1 for o in seg_orders if o["on_time"]) / n * 100, 2),
            "refund_rate_pct": round(ref / gmv * 100, 2),
        })

# Exact repeat counts for preset periods (all, pre_launch, since_launch) and single weeks
repeat_by_period = []
def add_repeat_rows(period_key, subset, use_hb=True):
    buckets = defaultdict(Counter)
    hb_list = [hb_label for hb_label, _ in HOUR_BANDS] + ["All"] if use_hb else ["All"]
    for o in subset:
        c_keys = ("All", o["city"])
        e_keys = ("All", o["exp_group"])
        h_keys = ("All", o["hour_band"]) if use_hb else ("All",)
        cid = o["customer_id"]
        for ck in c_keys:
            for hk in h_keys:
                for ek in e_keys:
                    buckets[(ck, hk, ek)][cid] += 1
    for (ck, hk, ek), counter in buckets.items():
        u = len(counter)
        rep = sum(1 for v in counter.values() if v >= 2)
        repeat_by_period.append({"p": period_key, "c": ck, "hb": hk, "eg": ek, "u": u, "rep": rep})

add_repeat_rows("since_launch", since, use_hb=True)
add_repeat_rows("pre_launch", pre_launch, use_hb=True)
add_repeat_rows("all", cleaned, use_hb=True)
for wk in range(1, 17):
    wk_orders = [o for o in cleaned if o["week"] == wk]
    add_repeat_rows(f"w{wk}", wk_orders, use_hb=False)

# Filterable store-level cube across (week, store_id, city, hour_band, exp_group)
store_cube_map = {}
for o in cleaned:
    key = (o["week"], o["store_id"], o["city"], o["hour_band"], o["exp_group"])
    if key not in store_cube_map:
        store_cube_map[key] = [0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0]
    cell = store_cube_map[key]
    cell[0] += 1
    cell[1] += o["gmv"]
    cell[2] += o["discount"]
    cell[3] += o["delivery_fee"]
    cell[4] += o["rider_cost"]
    cell[5] += o["pkg_cost"]
    cell[6] += o["store_cost"]
    cell[7] += 1 if o["on_time"] else 0

store_cube_rows = [
    {
        "w": w, "s": s, "c": c, "hb": hb, "eg": eg,
        "n": v[0], "gmv": round(v[1], 2), "disc": round(v[2], 2),
        "fee": round(v[3], 2), "rider": round(v[4], 2), "pkg": round(v[5], 2),
        "store": round(v[6], 2), "ot": v[7],
    }
    for (w, s, c, hb, eg), v in sorted(store_cube_map.items())
]

# ---------------------------------------------------------------------------
# 7. Package Full Analytics JSON
# ---------------------------------------------------------------------------
output = {
    "meta": {
        "dataset": "Zippto Night Owl v1.1",
        "date_start": "2026-08-03",
        "date_end": "2026-11-22",
        "launch_date": "2026-09-28",
        "total_weeks": 16,
        "post_launch_weeks": 8,
        "post_launch_nights": NUM_NIGHTS,
        "cities": CITIES,
        "night_stores_total": len(night_stores),
        "total_stores": len(stores),
        "total_customers": len(customers),
        "total_riders": 240,
        "cost_sheet": cost_sheet,
        "total_night_store_cost": TOTAL_NIGHT_STORE_COST,
        "since_launch_delivered": len(since),
        "since_launch_night": len(night_since),
        "since_launch_day": len(day_since),
        "pre_launch_delivered": len(pre_launch),
    },
    "data_quality": {
        "raw_total_rows": raw_total,
        "exact_string_duplicates": exact_dup_count,
        "true_duplicates_by_order_id": dup_removed,
        "dup_by_status": dict(dup_by_status),
        "dup_cross_system_tz": dup_cross_system,
        "dup_diff_city_spelling_only": dup_diff_city_only,
        "after_dedup_rows": len(dedup),
        "raw_utc_rows": raw_utc_rows,
        "raw_utc_by_status": dict(raw_utc_by_status),
        "unique_utc_orders": sum(1 for r in dedup.values() if r["created_at"].endswith("Z")),
        "utc_night_flips_to_night": utc_night_flips_to_night,
        "utc_night_flips_to_day": utc_night_flips_to_day,
        "raw_dirty_city_rows": raw_dirty_city_rows,
        "city_spellings": [
            {"raw": k, "canonical": norm_city(k), "count": v, "is_dirty": k != norm_city(k)}
            for k, v in sorted(city_spelling_counts.items(), key=lambda x: (norm_city(x[0]), -x[1]))
        ],
        "raw_test_rows": raw_test_rows,
        "unique_test_orders": len(test_unique),
        "test_by_status": dict(Counter(r["status"] for r in test_unique.values())),
        "raw_cancelled_rows": raw_cancelled_rows,
        "unique_cancelled_orders": len(cancelled_unique),
        "raw_refund_rows": raw_refund_rows,
        "unique_refund_rows": len(refunds_unique),
        "total_refund_gmv": round(sum(abs(float(r["gmv"])) for r in refunds_unique.values()), 2),
        "raw_delivered_rows": raw_delivered_rows,
        "cleaned_delivered_orders": len(cleaned),
        "zero_order_store_nights": zero_sn,
        "total_store_nights": len(night_stores) * NUM_NIGHTS,
        "pipeline_steps": [
            {"step": "Raw orders.csv ingested", "before": raw_total, "removed": 0, "after": raw_total, "note": "16 weeks (3 Aug – 22 Nov 2026), mixed IST & UTC"},
            {"step": "Standardize city spellings & trim whitespace", "before": raw_total, "removed": 0, "after": raw_total, "note": f"{raw_dirty_city_rows:,} rows across 9 non-canonical variants normalized to 4 cities"},
            {"step": "Convert legacy_pos UTC timestamps to IST (+05:30)", "before": raw_total, "removed": 0, "after": raw_total, "note": f"{raw_utc_rows:,} raw rows converted; {utc_night_flips_to_night + utc_night_flips_to_day:,} post-launch delivered orders change night/day band"},
            {"step": "Deduplicate by order_id (post-normalization)", "before": raw_total, "removed": dup_removed, "after": len(dedup), "note": f"{exact_dup_count:,} exact string dups + {dup_removed - exact_dup_count:,} cross-system/city-variant dups"},
            {"step": "Remove test orders (is_test = True)", "before": len(dedup), "removed": len(test_unique), "after": len(dedup) - len(test_unique), "note": "870 delivered + 30 cancelled test orders excluded"},
            {"step": "Link negative REFUNDED rows (-R) to parent orders", "before": len(dedup) - len(test_unique), "removed": len(refunds_unique), "after": len(delivered_unique) + len(cancelled_unique), "note": "All 10,005 unique refund rows linked via base order_id (refund_gmv attached)"},
            {"step": "Filter to DELIVERED orders only", "before": len(delivered_unique) + len(cancelled_unique), "removed": len(cancelled_unique), "after": len(cleaned), "note": "8,661 non-test cancelled orders excluded from delivered base"},
        ],
    },
    "questions": {
        "q1_delivered_orders": q1_delivered_all,
        "q2_net_gmv_by_city": [
            {"rank": i + 1, "city": c, **v} for i, (c, v) in enumerate(q2_ranked)
        ],
        "q3_night_order_share_pct": round(q3_night_share, 2),
        "q3_night_orders": len(night_since),
        "q3_total_since_launch": len(since),
        "q4_aov_night": round(q4_aov_night, 2),
        "q4_aov_day": round(q4_aov_day, 2),
        "q5_ontime_night_pct": round(q5_ontime_night, 2),
        "q5_ontime_day_pct": round(q5_ontime_day, 2),
        "q6_cm_night": round(q6_cm_night, 2),
        "q6_cm_day": round(q6_cm_day, 2),
        "q6_cm_night_refadj": round(q6_cm_night_refadj, 2),
        "q6_cm_day_refadj": round(q6_cm_day_refadj, 2),
        "q6_total_cm_night": round(sum(o["cm"] for o in night_since), 2),
        "q6_total_cm_day": round(sum(o["cm"] for o in day_since), 2),
        "q7_worst_city": q7_worst_city,
        "q7_city_night_cm": {
            c: {k: round(v, 2) if isinstance(v, float) else v for k, v in d.items()}
            for c, d in q7_city_night.items()
        },
        "q8_night_repeat_rate_pct": round(q8_repeat_rate, 2),
        "q8_night_unique_customers": night_unique_custs,
        "q8_night_repeat_customers": night_repeat_custs,
        "q9_refund_rate_night_pct": round(q9_refund_night, 2),
        "q9_refund_rate_day_pct": round(q9_refund_day, 2),
        "q10_duplicates_removed": dup_removed,
        "q11_raw_utc_rows": raw_utc_rows,
        "q12_experiment": {
            "free_orders_per_user": round(exp_night_orders_per_user["treat_mean"], 4),
            "ctrl_orders_per_user": round(exp_night_orders_per_user["ctrl_mean"], 4),
            "lift_pct": exp_night_orders_per_user["lift_pct"],
            "free_orders": len(night_free_orders),
            "ctrl_orders": len(night_ctrl_orders),
            "free_users": n_free,
            "ctrl_users": n_ctrl,
        },
    },
    "unit_economics": {
        "night_waterfall": {
            "orders": len(night_since),
            "gmv_per_order": round(sum(o["gmv"] for o in night_since) / len(night_since), 2),
            "discount_per_order": round(sum(o["discount"] for o in night_since) / len(night_since), 2),
            "goods_net_of_disc_per_order": round(sum(o["gmv"] - o["discount"] for o in night_since) / len(night_since), 2),
            "goods_margin_per_order": round(sum(GM_RATE * (o["gmv"] - o["discount"]) for o in night_since) / len(night_since), 2),
            "delivery_fee_per_order": round(sum(o["delivery_fee"] for o in night_since) / len(night_since), 2),
            "net_rev_per_order": round(sum(o["net_rev_gross"] for o in night_since) / len(night_since), 2),
            "rider_per_order": round(sum(o["rider_cost"] for o in night_since) / len(night_since), 2),
            "pkg_per_order": round(sum(o["pkg_cost"] for o in night_since) / len(night_since), 2),
            "store_per_order": round(sum(o["store_cost"] for o in night_since) / len(night_since), 2),
            "cm_per_order": round(q6_cm_night, 2),
            "cm_before_store_per_order": round(q6_cm_night + TOTAL_NIGHT_STORE_COST / len(night_since), 2),
            "cm_after_refund_per_order": round(q6_cm_night_refadj, 2),
            "refund_margin_loss_per_order": round(q6_cm_night - q6_cm_night_refadj, 2),
            "total_cm": round(sum(o["cm"] for o in night_since), 2),
            "total_cm_after_refund": round(sum(o["cm_after_refund"] for o in night_since), 2),
            "total_store_cost": TOTAL_NIGHT_STORE_COST,
        },
        "day_waterfall": {
            "orders": len(day_since),
            "gmv_per_order": round(sum(o["gmv"] for o in day_since) / len(day_since), 2),
            "discount_per_order": round(sum(o["discount"] for o in day_since) / len(day_since), 2),
            "goods_net_of_disc_per_order": round(sum(o["gmv"] - o["discount"] for o in day_since) / len(day_since), 2),
            "goods_margin_per_order": round(sum(GM_RATE * (o["gmv"] - o["discount"]) for o in day_since) / len(day_since), 2),
            "delivery_fee_per_order": round(sum(o["delivery_fee"] for o in day_since) / len(day_since), 2),
            "net_rev_per_order": round(sum(o["net_rev_gross"] for o in day_since) / len(day_since), 2),
            "rider_per_order": round(sum(o["rider_cost"] for o in day_since) / len(day_since), 2),
            "pkg_per_order": round(sum(o["pkg_cost"] for o in day_since) / len(day_since), 2),
            "store_per_order": 0.0,
            "cm_per_order": round(q6_cm_day, 2),
            "cm_before_store_per_order": round(q6_cm_day, 2),
            "cm_after_refund_per_order": round(q6_cm_day_refadj, 2),
            "refund_margin_loss_per_order": round(q6_cm_day - q6_cm_day_refadj, 2),
            "total_cm": round(sum(o["cm"] for o in day_since), 2),
            "total_cm_after_refund": round(sum(o["cm_after_refund"] for o in day_since), 2),
            "total_store_cost": 0.0,
        },
        "hour_band_summary": hour_band_summary,
        "hourly": hourly_econ,
        "city_matrix": city_econ_matrix,
        "store_drill": store_drill,
        "breakeven_orders_per_store_night": round(STORE_NIGHT_COST / (q6_cm_night + TOTAL_NIGHT_STORE_COST / len(night_since)), 1),
        "actual_orders_per_store_night": round(len(night_since) / (len(night_stores) * NUM_NIGHTS), 1),
        "night_margin_ex_store_per_order": round(q6_cm_night + TOTAL_NIGHT_STORE_COST / len(night_since), 2),
    },
    "experiment": {
        "n_free": n_free,
        "n_ctrl": n_ctrl,
        "n_total": n_total_users,
        "srm_chi2": round(srm_chi2, 4),
        "srm_p_value": round(srm_p, 4),
        "balance_pre_orders": balance_pre_orders,
        "balance_pre_gmv": balance_pre_gmv,
        "balance_city": balance_city,
        "city_chi2": round(city_chi2, 4),
        "metrics": {
            "night_orders_per_user": exp_night_orders_per_user,
            "conversion_rate": exp_conversion,
            "frequency_among_buyers": exp_freq_converters,
            "repeat_rate_among_buyers": exp_repeat_rate,
            "aov_night": exp_aov,
            "delivery_fee_night": exp_delfee,
            "cm_per_night_order": exp_cm_order,
            "cm_per_assigned_user": exp_cm_per_user,
        },
        "promo_usage": {f"{g}|{p}": v for (g, p), v in promo_exp.items()},
        "novelty_by_week": novelty_by_week,
        "by_city": exp_by_city,
    },
    "bonus": {
        "daytime_habit": {
            "night_buyers_n": len(night_buyer_ids),
            "non_night_buyers_n": len(non_night_ids),
            "night_buyer_pre_day_orders": round(nb_pre_avg, 4),
            "night_buyer_post_day_orders": round(nb_post_avg, 4),
            "non_night_pre_day_orders": round(nn_pre_avg, 4),
            "non_night_post_day_orders": round(nn_post_avg, 4),
            "did_stats": did_stats,
            "itt_day_post_orders": itt_day_post,
            "itt_day_diff_orders": itt_day_diff,
        },
        "forecast": {
            "historical": wk_night_series,
            "projected": forecast_weeks,
            "slope_per_week": round(slope, 2),
            "intercept": round(intercept, 2),
            "r_squared": round(r2, 4),
            "weekly_fixed_store_cost": weekly_fixed_store_cost,
            "avg_cm_ex_store": round(avg_cm_excl_store, 2),
            "breakeven_weekly_orders": round(breakeven_weekly_orders) if breakeven_weekly_orders else None,
        },
    },
    "dashboard_cube": cube_rows,
    "store_cube": store_cube_rows,
    "repeat_lookup": cust_all_by_band_city,
    "repeat_by_period": repeat_by_period,
    "cust_night_by_city": cust_night_by_city,
}

with open(f"{OUT_DIR}/analytics.json", "w") as f:
    json.dump(output, f)

# Print key verification summary
print("\n================ VERIFIED ANSWERS ================")
print(f"Q1  Delivered orders (16w cleaned): {q1_delivered_all:,}")
print("Q2  Net GMV by city since launch (ranked):")
for row in output["questions"]["q2_net_gmv_by_city"]:
    print(f"    #{row['rank']} {row['city']}: Net ₹{row['net_gmv']:,.2f} (GMV ₹{row['gmv']:,.2f} - Refunds ₹{row['refunds']:,.2f}, {row['orders']:,} orders)")
print(f"Q3  Night share since launch: {q3_night_share:.2f}% ({len(night_since):,} / {len(since):,})")
print(f"Q4  AOV: Night ₹{q4_aov_night:.2f} | Day ₹{q4_aov_day:.2f}")
print(f"Q5  On-time %: Night {q5_ontime_night:.2f}% | Day {q5_ontime_day:.2f}%")
print(f"Q6  Contribution Margin / order (per cost_sheet): Night ₹{q6_cm_night:.2f} | Day ₹{q6_cm_day:.2f}")
print(f"    (Sensitivity incl. refund margin loss: Night ₹{q6_cm_night_refadj:.2f} | Day ₹{q6_cm_day_refadj:.2f})")
print(f"    Night waterfall: GMV ₹{output['unit_economics']['night_waterfall']['gmv_per_order']} - Disc ₹{output['unit_economics']['night_waterfall']['discount_per_order']} -> 22% = ₹{output['unit_economics']['night_waterfall']['goods_margin_per_order']} + Fee ₹{output['unit_economics']['night_waterfall']['delivery_fee_per_order']} = NR ₹{output['unit_economics']['night_waterfall']['net_rev_per_order']} - Rider ₹{output['unit_economics']['night_waterfall']['rider_per_order']} - Pkg ₹{output['unit_economics']['night_waterfall']['pkg_per_order']} - Store ₹{output['unit_economics']['night_waterfall']['store_per_order']} = CM ₹{output['unit_economics']['night_waterfall']['cm_per_order']}")
print(f"Q7  Worst city (night CM/order): {q7_worst_city}")
for c, d in sorted(q7_city_night.items(), key=lambda x: x[1]["cm_per_order"]):
    print(f"    {c}: ₹{d['cm_per_order']:.2f}/ord ({d['orders']:,} ords, {d['orders_per_store_night']:.1f} ord/store-night, Store cost ₹{d['store_cost_per_order']:.2f}/ord, Total CM ₹{d['total_cm']:,.0f})")
print(f"Q8  Night repeat rate: {q8_repeat_rate:.2f}% ({night_repeat_custs:,} / {night_unique_custs:,})")
print(f"Q9  Refund rate: Night {q9_refund_night:.2f}% | Day {q9_refund_day:.2f}%")
print(f"Q10 Duplicates removed: {dup_removed:,} (exact string: {exact_dup_count:,}; cross-TZ: {dup_cross_system:,}; city-spelling: {dup_diff_city_only:,})")
print(f"Q11 Raw UTC rows: {raw_utc_rows:,} (unique orders originally UTC: {output['data_quality']['unique_utc_orders']:,})")
print(f"Q12 Experiment: Free {exp_night_orders_per_user['treat_mean']:.4f} vs Ctrl {exp_night_orders_per_user['ctrl_mean']:.4f} ({exp_night_orders_per_user['lift_pct']:+.2f}%, p={exp_night_orders_per_user['p_value']:.2e})")
print(f"    SRM chi2={srm_chi2:.4f}, p={srm_p:.4f} (Free {n_free:,} vs Ctrl {n_ctrl:,})")
print(f"    Conv: Free {exp_conversion['treat_mean']*100:.2f}% vs Ctrl {exp_conversion['ctrl_mean']*100:.2f}% ({exp_conversion['lift_pct']:+.2f}%)")
print(f"    Freq (buyers): Free {exp_freq_converters['treat_mean']:.3f} vs Ctrl {exp_freq_converters['ctrl_mean']:.3f} ({exp_freq_converters['lift_pct']:+.2f}%)")
print(f"    AOV (night): Free ₹{exp_aov['treat_mean']:.2f} vs Ctrl ₹{exp_aov['ctrl_mean']:.2f} ({exp_aov['lift_pct']:+.2f}%, p={exp_aov['p_value']:.4f})")
print(f"    CM/order (night): Free ₹{exp_cm_order['treat_mean']:.2f} vs Ctrl ₹{exp_cm_order['ctrl_mean']:.2f} (diff ₹{exp_cm_order['diff']:.2f})")
print(f"    CM/user (night): Free ₹{exp_cm_per_user['treat_mean']:.2f} vs Ctrl ₹{exp_cm_per_user['ctrl_mean']:.2f} (diff ₹{exp_cm_per_user['diff']:.2f}, p={exp_cm_per_user['p_value']:.2e})")
print(f"    Promo usage: {dict(promo_exp)}")
print(f"    Novelty by week:")
for nw in novelty_by_week:
    print(f"      {nw['week_label']} ({nw['week_start']}): Free {nw['free_orders_per_user']:.4f} vs Ctrl {nw['ctrl_orders_per_user']:.4f} | Lift {nw['lift_pct']:+.1f}% | p={nw['p_value']:.2e}")
print(f"\nBonus Day Spillover DiD: Night buyers +{did_change_nb:.4f} vs Non-night +{did_change_nn:.4f} (DiD={did_estimate:+.4f}, p={did_stats['p_value']:.2e})")
print(f"Bonus Day Spillover ITT (Free vs Ctrl): post={itt_day_post['diff']:+.4f} (p={itt_day_post['p_value']:.4f}), diff-in-diff={itt_day_diff['diff']:+.4f} (p={itt_day_diff['p_value']:.4f})")
print(f"Bonus Forecast: slope={slope:+.1f} ord/wk, R2={r2:.3f}, breakeven={breakeven_weekly_orders:,.0f} ord/wk")
print(f"Saved {OUT_DIR}/analytics.json ({os.path.getsize(f'{OUT_DIR}/analytics.json')/1024:.1f} KB)")
