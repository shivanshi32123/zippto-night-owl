-- Zippto Night Owl (v1.1) — Data Cleaning & 12 Business Questions (DuckDB SQL)
-- Definitions:
--   Night        = 00:00 to 04:00 IST (all other hours are Day)
--   Since launch = created_at_ist >= TIMESTAMP '2026-09-28 00:00:00' (Weeks 9–16, 56 nights)
--   Costs        = cost_sheet.json (22% margin on GMV-discount, ₹7 pkg, ₹2,300/store-night)
--                  cost_rider_by_hour.csv (₹58/ord 00-03h, ₹42/ord 04-05h & 22-23h, ₹34/ord 06-21h)

-- =========================================================================
-- STEP 0: CLEANED VIEWS (Normalise City, Convert UTC->IST, Dedup, Join Refunds)
-- =========================================================================
CREATE OR REPLACE VIEW raw_normalised AS
SELECT
    order_id,
    customer_id,
    store_id,
    rider_id,
    CASE LOWER(TRIM(city))
        WHEN 'bengaluru' THEN 'Bengaluru'
        WHEN 'bangalore' THEN 'Bengaluru'
        WHEN 'blr'       THEN 'Bengaluru'
        WHEN 'mumbai'    THEN 'Mumbai'
        WHEN 'bombay'    THEN 'Mumbai'
        WHEN 'gurugram'  THEN 'Gurugram'
        WHEN 'gurgaon'   THEN 'Gurugram'
        WHEN 'hyderabad' THEN 'Hyderabad'
        WHEN 'hyd'       THEN 'Hyderabad'
    END AS city,
    CASE
        WHEN RIGHT(created_at, 1) = 'Z'
            THEN CAST(REPLACE(REPLACE(created_at, 'T', ' '), 'Z', '') AS TIMESTAMP) + INTERVAL 330 MINUTE
        ELSE CAST(created_at AS TIMESTAMP)
    END AS created_at_ist,
    RIGHT(created_at, 1) = 'Z' AS is_utc_raw,
    source_system,
    status,
    CAST(gmv AS DOUBLE) AS gmv,
    CAST(discount AS DOUBLE) AS discount,
    CAST(delivery_fee AS DOUBLE) AS delivery_fee,
    promo_code,
    CAST(promised_minutes AS INTEGER) AS promised_minutes,
    TRY_CAST(delivered_minutes AS DOUBLE) AS delivered_minutes,
    is_test = 'True' AS is_test
FROM read_csv_auto('data/raw/orders.csv', ALL_VARCHAR = TRUE);

CREATE OR REPLACE VIEW orders_dedup AS
SELECT * EXCLUDE (rn)
FROM (
    SELECT *,
           ROW_NUMBER() OVER (
               PARTITION BY order_id
               ORDER BY CASE WHEN source_system = 'app' THEN 0 ELSE 1 END, created_at_ist
           ) AS rn
    FROM raw_normalised
)
WHERE rn = 1;

CREATE OR REPLACE VIEW refunds_clean AS
SELECT
    REPLACE(order_id, '-R', '') AS base_order_id,
    SUM(ABS(gmv)) AS refund_gmv
FROM orders_dedup
WHERE is_test = FALSE AND status = 'REFUNDED'
GROUP BY 1;

CREATE OR REPLACE VIEW delivered_enriched AS
SELECT
    o.*,
    COALESCE(r.refund_gmv, 0.0) AS refund_gmv,
    EXTRACT(HOUR FROM o.created_at_ist)::INT AS hour_ist,
    DATE_TRUNC('day', o.created_at_ist)::DATE AS order_date_ist,
    EXTRACT(HOUR FROM o.created_at_ist) BETWEEN 0 AND 3 AS is_night,
    o.created_at_ist >= TIMESTAMP '2026-09-28 00:00:00' AS since_launch,
    o.delivered_minutes <= o.promised_minutes AS is_on_time,
    0.22 * (o.gmv - o.discount) + o.delivery_fee AS net_revenue,
    rc.rider_cost_per_order AS rider_cost,
    7.0 AS packaging_cost,
    e.experiment_group
FROM orders_dedup o
LEFT JOIN refunds_clean r ON o.order_id = r.base_order_id
LEFT JOIN read_csv_auto('data/raw/cost_rider_by_hour.csv') rc
       ON EXTRACT(HOUR FROM o.created_at_ist)::INT = rc.hour
LEFT JOIN read_csv_auto('data/raw/experiment_assignment.csv') e
       ON o.customer_id = e.customer_id
WHERE o.is_test = FALSE AND o.status = 'DELIVERED';

-- Fixed night store cost spread across ALL 16 night-enabled stores x 56 nights = 896 store-nights
CREATE OR REPLACE VIEW store_night_grid AS
SELECT s.store_id, s.city, d.night_date, 2300.0 AS store_night_cost
FROM read_csv_auto('data/raw/stores.csv') s
CROSS JOIN (
    SELECT CAST(UNNEST(GENERATE_SERIES(DATE '2026-09-28', DATE '2026-11-22', INTERVAL 1 DAY)) AS DATE) AS night_date
) d
WHERE s.night_enabled = TRUE;

-- =========================================================================
-- Q1. How many delivered orders are there after cleaning (all 16 weeks)?
-- =========================================================================
SELECT COUNT(*) AS delivered_orders_all_16_weeks
FROM delivered_enriched;

-- =========================================================================
-- Q2. Net GMV (GMV minus refunds) by city since launch, ranked.
-- =========================================================================
SELECT
    RANK() OVER (ORDER BY SUM(gmv - refund_gmv) DESC) AS city_rank,
    city,
    COUNT(*) AS orders,
    ROUND(SUM(gmv), 2) AS gross_gmv,
    ROUND(SUM(refund_gmv), 2) AS refunded_gmv,
    ROUND(SUM(gmv - refund_gmv), 2) AS net_gmv
FROM delivered_enriched
WHERE since_launch = TRUE
GROUP BY city
ORDER BY net_gmv DESC;

-- =========================================================================
-- Q3. Share of orders since launch that are night orders (%).
-- =========================================================================
SELECT
    SUM(CASE WHEN is_night THEN 1 ELSE 0 END) AS night_orders,
    COUNT(*) AS total_orders_since_launch,
    ROUND(100.0 * AVG(CASE WHEN is_night THEN 1.0 ELSE 0.0 END), 2) AS night_share_pct
FROM delivered_enriched
WHERE since_launch = TRUE;

-- =========================================================================
-- Q4. Average order value (GMV) of night and day orders since launch.
-- =========================================================================
SELECT
    CASE WHEN is_night THEN 'Night (00-04)' ELSE 'Day (04-24)' END AS segment,
    ROUND(AVG(gmv), 2) AS avg_order_value_inr
FROM delivered_enriched
WHERE since_launch = TRUE
GROUP BY 1;

-- =========================================================================
-- Q5. On-time % (delivered within promised minutes) for night and day.
-- =========================================================================
SELECT
    CASE WHEN is_night THEN 'Night (00-04)' ELSE 'Day (04-24)' END AS segment,
    ROUND(100.0 * AVG(CASE WHEN is_on_time THEN 1.0 ELSE 0.0 END), 2) AS on_time_pct
FROM delivered_enriched
WHERE since_launch = TRUE
GROUP BY 1;

-- =========================================================================
-- Q6. Contribution margin per order for night and day since launch
--     (incl. ALL store-nights with zero orders).
-- =========================================================================
WITH order_totals AS (
    SELECT
        is_night,
        COUNT(*) AS orders,
        SUM(net_revenue - rider_cost - packaging_cost) AS cm_before_store
    FROM delivered_enriched
    WHERE since_launch = TRUE
    GROUP BY is_night
),
store_cost AS (
    SELECT SUM(store_night_cost) AS total_night_store_cost
    FROM store_night_grid
)
SELECT
    CASE WHEN o.is_night THEN 'Night (00-04)' ELSE 'Day (04-24)' END AS segment,
    o.orders,
    ROUND((o.cm_before_store - CASE WHEN o.is_night THEN s.total_night_store_cost ELSE 0 END) / o.orders, 2) AS cm_per_order_inr
FROM order_totals o
CROSS JOIN store_cost s;

-- =========================================================================
-- Q7. Which city has the most negative contribution margin per night order?
-- =========================================================================
WITH city_orders AS (
    SELECT city, COUNT(*) AS orders, SUM(net_revenue - rider_cost - packaging_cost) AS cm_before_store
    FROM delivered_enriched
    WHERE since_launch = TRUE AND is_night = TRUE
    GROUP BY city
),
city_store_cost AS (
    SELECT city, SUM(store_night_cost) AS total_store_cost
    FROM store_night_grid
    GROUP BY city
)
SELECT
    o.city,
    o.orders,
    ROUND((o.cm_before_store - s.total_store_cost) / o.orders, 2) AS night_cm_per_order_inr,
    ROUND(o.cm_before_store - s.total_store_cost, 2) AS total_night_cm_inr
FROM city_orders o
JOIN city_store_cost s USING (city)
ORDER BY night_cm_per_order_inr ASC;

-- =========================================================================
-- Q8. Night repeat rate (% of night customers with >= 2 night orders).
-- =========================================================================
WITH per_cust AS (
    SELECT customer_id, COUNT(*) AS night_orders
    FROM delivered_enriched
    WHERE since_launch = TRUE AND is_night = TRUE
    GROUP BY customer_id
)
SELECT
    COUNT(*) AS unique_night_customers,
    SUM(CASE WHEN night_orders >= 2 THEN 1 ELSE 0 END) AS repeat_customers,
    ROUND(100.0 * AVG(CASE WHEN night_orders >= 2 THEN 1.0 ELSE 0.0 END), 2) AS repeat_rate_pct
FROM per_cust;

-- =========================================================================
-- Q9. Refund rate (refunded GMV as % of GMV) for night and day.
-- =========================================================================
SELECT
    CASE WHEN is_night THEN 'Night (00-04)' ELSE 'Day (04-24)' END AS segment,
    ROUND(100.0 * SUM(refund_gmv) / SUM(gmv), 2) AS refund_rate_pct
FROM delivered_enriched
WHERE since_launch = TRUE
GROUP BY 1;

-- =========================================================================
-- Q10. How many duplicate order rows did you remove?
-- =========================================================================
SELECT
    (SELECT COUNT(*) FROM raw_normalised) - (SELECT COUNT(*) FROM orders_dedup) AS duplicate_rows_removed;

-- =========================================================================
-- Q11. How many raw rows have timestamps stamped in UTC?
-- =========================================================================
SELECT COUNT(*) AS raw_utc_rows
FROM raw_normalised
WHERE is_utc_raw = TRUE;

-- =========================================================================
-- Q12. Experiment: night orders per assigned user (free_delivery vs control)
--      and % lift.
-- =========================================================================
WITH user_orders AS (
    SELECT
        e.customer_id,
        e.experiment_group,
        COUNT(d.order_id) AS night_orders
    FROM read_csv_auto('data/raw/experiment_assignment.csv') e
    LEFT JOIN delivered_enriched d
           ON e.customer_id = d.customer_id
          AND d.since_launch = TRUE
          AND d.is_night = TRUE
    GROUP BY 1, 2
),
grp AS (
    SELECT experiment_group, COUNT(*) AS users, AVG(night_orders) AS orders_per_user
    FROM user_orders
    GROUP BY 1
)
SELECT
    experiment_group,
    users,
    ROUND(orders_per_user, 4) AS night_orders_per_user,
    ROUND(100.0 * (
        (SELECT orders_per_user FROM grp WHERE experiment_group = 'free_delivery') /
        (SELECT orders_per_user FROM grp WHERE experiment_group = 'control') - 1
    ), 2) AS lift_pct
FROM grp
ORDER BY experiment_group DESC;
