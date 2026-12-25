export interface AnalyticsData {
  meta: {
    dataset: string;
    date_start: string;
    date_end: string;
    launch_date: string;
    total_weeks: number;
    post_launch_weeks: number;
    post_launch_nights: number;
    cities: string[];
    night_stores_total: number;
    total_stores: number;
    total_customers: number;
    total_riders: number;
    cost_sheet: {
      gross_margin_on_goods: number;
      packaging_cost_per_order: number;
      night_store_cost_per_store_per_night_inr: number;
      notes: string;
    };
    total_night_store_cost: number;
    since_launch_delivered: number;
    since_launch_night: number;
    since_launch_day: number;
    pre_launch_delivered: number;
  };
  data_quality: {
    raw_total_rows: number;
    exact_string_duplicates: number;
    true_duplicates_by_order_id: number;
    dup_by_status: Record<string, number>;
    dup_cross_system_tz: number;
    dup_diff_city_spelling_only: number;
    after_dedup_rows: number;
    raw_utc_rows: number;
    raw_utc_by_status: Record<string, number>;
    unique_utc_orders: number;
    utc_night_flips_to_night: number;
    utc_night_flips_to_day: number;
    raw_dirty_city_rows: number;
    city_spellings: Array<{
      raw: string;
      canonical: string;
      count: number;
      is_dirty: boolean;
    }>;
    raw_test_rows: number;
    unique_test_orders: number;
    test_by_status: Record<string, number>;
    raw_cancelled_rows: number;
    unique_cancelled_orders: number;
    raw_refund_rows: number;
    unique_refund_rows: number;
    total_refund_gmv: number;
    raw_delivered_rows: number;
    cleaned_delivered_orders: number;
    zero_order_store_nights: number;
    total_store_nights: number;
    pipeline_steps: Array<{
      step: string;
      before: number;
      removed: number;
      after: number;
      note: string;
    }>;
  };
  questions: {
    q1_delivered_orders: number;
    q2_net_gmv_by_city: Array<{
      rank: number;
      city: string;
      orders: number;
      gmv: number;
      refunds: number;
      net_gmv: number;
    }>;
    q3_night_order_share_pct: number;
    q3_night_orders: number;
    q3_total_since_launch: number;
    q4_aov_night: number;
    q4_aov_day: number;
    q5_ontime_night_pct: number;
    q5_ontime_day_pct: number;
    q6_cm_night: number;
    q6_cm_day: number;
    q6_cm_night_refadj: number;
    q6_cm_day_refadj: number;
    q6_total_cm_night: number;
    q6_total_cm_day: number;
    q7_worst_city: string;
    q7_city_night_cm: Record<
      string,
      {
        orders: number;
        cm_per_order: number;
        cm_per_order_refadj: number;
        total_cm: number;
        store_cost: number;
        store_cost_per_order: number;
        net_rev_per_order: number;
        rider_per_order: number;
        pkg_per_order: number;
        discount_per_order: number;
        delivery_fee_per_order: number;
        gmv_per_order: number;
        orders_per_store_night: number;
        ontime_pct: number;
        refund_rate_pct: number;
      }
    >;
    q8_night_repeat_rate_pct: number;
    q8_night_unique_customers: number;
    q8_night_repeat_customers: number;
    q9_refund_rate_night_pct: number;
    q9_refund_rate_day_pct: number;
    q10_duplicates_removed: number;
    q11_raw_utc_rows: number;
    q12_experiment: {
      free_orders_per_user: number;
      ctrl_orders_per_user: number;
      lift_pct: number;
      free_orders: number;
      ctrl_orders: number;
      free_users: number;
      ctrl_users: number;
    };
  };
  unit_economics: {
    night_waterfall: Waterfall;
    day_waterfall: Waterfall;
    hour_band_summary: HourBandSummary[];
    hourly: HourlyEcon[];
    city_matrix: CityMatrixRow[];
    store_drill: StoreDrillRow[];
    breakeven_orders_per_store_night: number;
    actual_orders_per_store_night: number;
    night_margin_ex_store_per_order: number;
  };
  experiment: {
    n_free: number;
    n_ctrl: number;
    n_total: number;
    srm_chi2: number;
    srm_p_value: number;
    balance_pre_orders: TwoSampleStat;
    balance_pre_gmv: TwoSampleStat;
    balance_city: Record<
      string,
      { free_count: number; free_pct: number; ctrl_count: number; ctrl_pct: number }
    >;
    city_chi2: number;
    metrics: {
      night_orders_per_user: TwoSampleStat;
      conversion_rate: TwoSampleStat;
      frequency_among_buyers: TwoSampleStat;
      repeat_rate_among_buyers: TwoSampleStat;
      aov_night: TwoSampleStat;
      delivery_fee_night: TwoSampleStat;
      cm_per_night_order: TwoSampleStat;
      cm_per_assigned_user: TwoSampleStat;
    };
    promo_usage: Record<string, number>;
    novelty_by_week: NoveltyWeek[];
    by_city: ExpCityRow[];
  };
  bonus: {
    daytime_habit: {
      night_buyers_n: number;
      non_night_buyers_n: number;
      night_buyer_pre_day_orders: number;
      night_buyer_post_day_orders: number;
      non_night_pre_day_orders: number;
      non_night_post_day_orders: number;
      did_stats: TwoSampleStat;
      itt_day_post_orders: TwoSampleStat;
      itt_day_diff_orders: TwoSampleStat;
    };
    forecast: {
      historical: Array<{ week: number; week_label: string; week_start: string; orders: number; gmv: number; cm: number }>;
      projected: Array<{
        week: number;
        week_label: string;
        week_start: string;
        forecast_orders: number;
        ci_low: number;
        ci_high: number;
        projected_cm: number;
        projected_cm_per_order: number;
      }>;
      slope_per_week: number;
      intercept: number;
      r_squared: number;
      weekly_fixed_store_cost: number;
      avg_cm_ex_store: number;
      breakeven_weekly_orders: number;
    };
  };
  dashboard_cube: CubeRow[];
  store_cube: StoreCubeRow[];
  repeat_lookup: RepeatLookupRow[];
  repeat_by_period: RepeatPeriodRow[];
  cust_night_by_city: Record<string, { unique: number; repeat: number; repeat_pct: number }>;
}

export interface StoreCubeRow {
  w: number;
  s: string;
  c: string;
  hb: string;
  eg: string;
  n: number;
  gmv: number;
  disc: number;
  fee: number;
  rider: number;
  pkg: number;
  store: number;
  ot: number;
}

export interface RepeatPeriodRow {
  p: string;
  c: string;
  hb: string;
  eg: string;
  u: number;
  rep: number;
}

export interface Waterfall {
  orders: number;
  gmv_per_order: number;
  discount_per_order: number;
  goods_net_of_disc_per_order: number;
  goods_margin_per_order: number;
  delivery_fee_per_order: number;
  net_rev_per_order: number;
  rider_per_order: number;
  pkg_per_order: number;
  store_per_order: number;
  cm_per_order: number;
  cm_before_store_per_order: number;
  cm_after_refund_per_order: number;
  refund_margin_loss_per_order: number;
  total_cm: number;
  total_cm_after_refund: number;
  total_store_cost: number;
}

export interface HourBandSummary {
  hour_band: string;
  is_night: boolean;
  orders: number;
  share_pct: number;
  gmv: number;
  aov: number;
  discount_per_order: number;
  delivery_fee_per_order: number;
  net_rev_per_order: number;
  rider_per_order: number;
  pkg_per_order: number;
  store_per_order: number;
  cm_per_order: number;
  total_cm: number;
  ontime_pct: number;
  refund_rate_pct: number;
}

export interface HourlyEcon {
  hour: number;
  label: string;
  is_night: boolean;
  orders: number;
  gmv_per_order: number;
  discount_per_order: number;
  delivery_fee_per_order: number;
  net_rev_per_order: number;
  rider_per_order: number;
  pkg_per_order: number;
  store_per_order: number;
  cm_per_order: number;
  ontime_pct: number;
  refund_rate_pct: number;
}

export interface CityMatrixRow {
  city: string;
  segment: string;
  orders: number;
  gmv: number;
  net_gmv: number;
  aov: number;
  discount_per_order: number;
  delivery_fee_per_order: number;
  goods_margin_per_order: number;
  net_rev_per_order: number;
  rider_per_order: number;
  pkg_per_order: number;
  store_per_order: number;
  cm_per_order: number;
  cm_per_order_refadj: number;
  total_cm: number;
  ontime_pct: number;
  refund_rate_pct: number;
}

export interface StoreDrillRow {
  store_id: string;
  city: string;
  night_enabled: boolean;
  night_orders: number;
  night_orders_per_night: number;
  night_gmv: number;
  night_cm_per_order: number;
  night_total_cm: number;
  night_ontime_pct: number;
  day_orders: number;
  day_gmv: number;
  day_cm_per_order: number;
}

export interface TwoSampleStat {
  treat_mean: number;
  ctrl_mean: number;
  diff: number;
  se: number;
  z: number;
  p_value: number;
  ci_low: number;
  ci_high: number;
  lift_pct: number;
  treat_n: number;
  ctrl_n: number;
}

export interface NoveltyWeek {
  week: number;
  week_label: string;
  week_start: string;
  free_orders_per_user: number;
  ctrl_orders_per_user: number;
  diff: number;
  ci_low: number;
  ci_high: number;
  lift_pct: number;
  p_value: number;
  free_conv_pct: number;
  ctrl_conv_pct: number;
  free_orders: number;
  ctrl_orders: number;
  free_cm_per_order: number;
  ctrl_cm_per_order: number;
}

export interface ExpCityRow {
  city: string;
  free_n: number;
  ctrl_n: number;
  free_orders_per_user: number;
  ctrl_orders_per_user: number;
  lift_pct: number;
  p_value: number;
  ci_low: number;
  ci_high: number;
}

export interface CubeRow {
  w: number;
  c: string;
  hb: string;
  eg: string;
  n: number;
  gmv: number;
  disc: number;
  fee: number;
  ref: number;
  rider: number;
  pkg: number;
  store: number;
  ot: number;
  ref_n: number;
  dm: number;
}

export interface RepeatLookupRow {
  c: string;
  hb: string;
  eg: string;
  u: number;
  rep: number;
}

export type NavTab =
  | 'overview'
  | 'questions'
  | 'economics'
  | 'experiment'
  | 'quality'
  | 'memo'
  | 'ai'
  | 'bonus'
  | 'ask';
