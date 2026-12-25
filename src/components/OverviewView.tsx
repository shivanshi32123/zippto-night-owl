import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Cell,
} from 'recharts';
import { ArrowUpDown, Download, RotateCcw } from 'lucide-react';
import type { AnalyticsData } from '../types';
import {
  fmtInt,
  fmtInr,
  fmtSignedInr,
  fmtInrCompact,
  fmtPct,
  downloadCsv,
} from '../utils/format';

interface OverviewViewProps {
  data: AnalyticsData;
}

const HOUR_BAND_OPTIONS = [
  'All',
  'Night (00–04)',
  'Early Morning (04–08)',
  'Morning (08–12)',
  'Afternoon (12–16)',
  'Evening (16–20)',
  'Late Evening (20–24)',
];

const GM_RATE = 0.22;

type SortField = 'store_id' | 'city' | 'night_orders' | 'night_orders_per_night' | 'night_cm_per_order' | 'night_total_cm' | 'night_ontime_pct';

export const OverviewView: React.FC<OverviewViewProps> = ({ data }) => {
  const [city, setCity] = useState<string>('All');
  const [hourBand, setHourBand] = useState<string>('All');
  const [expGroup, setExpGroup] = useState<string>('All');
  const [period, setPeriod] = useState<'since_launch' | 'all' | 'pre_launch' | 'custom'>('since_launch');
  const [weekStart, setWeekStart] = useState<number>(9);
  const [weekEnd, setWeekEnd] = useState<number>(16);
  const [sortField, setSortField] = useState<SortField>('night_cm_per_order');
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [showAllStores, setShowAllStores] = useState<boolean>(false);

  const filteredCube = useMemo(() => {
    return data.dashboard_cube.filter((row) => {
      if (row.w < weekStart || row.w > weekEnd) return false;
      if (city !== 'All' && row.c !== city) return false;
      if (hourBand !== 'All' && row.hb !== hourBand) return false;
      if (expGroup !== 'All' && row.eg !== expGroup) return false;
      return true;
    });
  }, [data.dashboard_cube, city, hourBand, expGroup, weekStart, weekEnd]);

  const kpis = useMemo(() => {
    let orders = 0;
    let gmv = 0;
    let disc = 0;
    let fee = 0;
    let ref = 0;
    let rider = 0;
    let pkg = 0;
    let store = 0;
    let ot = 0;
    let dm = 0;
    for (const r of filteredCube) {
      orders += r.n;
      gmv += r.gmv;
      disc += r.disc;
      fee += r.fee;
      ref += r.ref;
      rider += r.rider;
      pkg += r.pkg;
      store += r.store;
      ot += r.ot;
      dm += r.dm;
    }
    const netRev = GM_RATE * (gmv - disc) + fee;
    const totalCm = netRev - rider - pkg - store;
    const aov = orders > 0 ? gmv / orders : 0;
    const cmPerOrder = orders > 0 ? totalCm / orders : 0;
    const onTimePct = orders > 0 ? (ot / orders) * 100 : 0;
    const refundRate = gmv > 0 ? (ref / gmv) * 100 : 0;
    const avgMin = orders > 0 ? dm / orders : 0;

    // Repeat rate from exact period lookup (since_launch, pre_launch, all, single week)
    let repeatPct: number | null = null;
    let repeatUnique = 0;
    let repeatCount = 0;
    let repeatLabel = '';

    const exactPeriod =
      weekStart === 9 && weekEnd === 16
        ? 'since_launch'
        : weekStart === 1 && weekEnd === 8
        ? 'pre_launch'
        : weekStart === 1 && weekEnd === 16
        ? 'all'
        : weekStart === weekEnd
        ? `w${weekStart}`
        : null;

    if (exactPeriod) {
      const hbKey = exactPeriod.startsWith('w') ? 'All' : hourBand;
      const match = data.repeat_by_period.find(
        (r) => r.p === exactPeriod && r.c === city && r.hb === hbKey && r.eg === expGroup
      );
      if (match && match.u > 0) {
        repeatPct = (match.rep / match.u) * 100;
        repeatUnique = match.u;
        repeatCount = match.rep;
        repeatLabel = exactPeriod.startsWith('w') && hourBand !== 'All'
          ? `W${weekStart} (all hours)`
          : `${fmtInt(repeatCount)} / ${fmtInt(repeatUnique)} users`;
      }
    } else {
      // Custom multi-week range: compute weighted weekly repeat rate (exact single-week basis)
      let sumU = 0;
      let sumRep = 0;
      for (let w = weekStart; w <= weekEnd; w++) {
        const match = data.repeat_by_period.find(
          (r) => r.p === `w${w}` && r.c === city && r.hb === 'All' && r.eg === expGroup
        );
        if (match) {
          sumU += match.u;
          sumRep += match.rep;
        }
      }
      if (sumU > 0) {
        repeatPct = (sumRep / sumU) * 100;
        repeatLabel = `Avg weekly (W${weekStart}–W${weekEnd})`;
      }
    }

    return {
      orders,
      gmv,
      netGmv: gmv - ref,
      aov,
      totalCm,
      cmPerOrder,
      onTimePct,
      refundRate,
      avgMin,
      repeatPct,
      repeatUnique,
      repeatCount,
      repeatLabel,
    };
  }, [filteredCube, data.repeat_by_period, city, hourBand, expGroup, weekStart, weekEnd]);

  const weeklyTrend = useMemo(() => {
    const map = new Map<number, { week: number; orders: number; nightOrders: number; gmv: number; cm: number }>();
    for (const r of filteredCube) {
      const cur = map.get(r.w) ?? { week: r.w, orders: 0, nightOrders: 0, gmv: 0, cm: 0 };
      const netRev = GM_RATE * (r.gmv - r.disc) + r.fee;
      cur.orders += r.n;
      if (r.hb.startsWith('Night')) cur.nightOrders += r.n;
      cur.gmv += r.gmv;
      cur.cm += netRev - r.rider - r.pkg - r.store;
      map.set(r.w, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => a.week - b.week)
      .map((d) => ({
        ...d,
        label: `W${d.week}`,
        cmPerOrder: d.orders > 0 ? Number((d.cm / d.orders).toFixed(2)) : 0,
      }));
  }, [filteredCube]);

  const cityBreakdown = useMemo(() => {
    const map = new Map<string, { city: string; orders: number; gmv: number; cm: number }>();
    for (const r of filteredCube) {
      const cur = map.get(r.c) ?? { city: r.c, orders: 0, gmv: 0, cm: 0 };
      const netRev = GM_RATE * (r.gmv - r.disc) + r.fee;
      cur.orders += r.n;
      cur.gmv += r.gmv;
      cur.cm += netRev - r.rider - r.pkg - r.store;
      map.set(r.c, cur);
    }
    return Array.from(map.values())
      .map((d) => ({
        ...d,
        cmPerOrder: d.orders > 0 ? Number((d.cm / d.orders).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.cmPerOrder - a.cmPerOrder);
  }, [filteredCube]);

  const storeRows = useMemo(() => {
    const nightEnabledSet = new Set(
      data.unit_economics.store_drill.filter((s) => s.night_enabled).map((s) => s.store_id)
    );
    const daysCount = Math.max(1, (weekEnd - weekStart + 1) * 7);
    const map = new Map<
      string,
      {
        store_id: string;
        city: string;
        night_enabled: boolean;
        n: number;
        gmv: number;
        disc: number;
        fee: number;
        rider: number;
        pkg: number;
        store: number;
        ot: number;
      }
    >();
    for (const r of data.store_cube) {
      if (r.w < weekStart || r.w > weekEnd) continue;
      if (city !== 'All' && r.c !== city) continue;
      if (hourBand !== 'All' && r.hb !== hourBand) continue;
      if (expGroup !== 'All' && r.eg !== expGroup) continue;
      const cur = map.get(r.s) ?? {
        store_id: r.s,
        city: r.c,
        night_enabled: nightEnabledSet.has(r.s),
        n: 0,
        gmv: 0,
        disc: 0,
        fee: 0,
        rider: 0,
        pkg: 0,
        store: 0,
        ot: 0,
      };
      cur.n += r.n;
      cur.gmv += r.gmv;
      cur.disc += r.disc;
      cur.fee += r.fee;
      cur.rider += r.rider;
      cur.pkg += r.pkg;
      cur.store += r.store;
      cur.ot += r.ot;
      map.set(r.s, cur);
    }
    const rows = Array.from(map.values())
      .filter((s) => showAllStores || s.night_enabled)
      .map((s) => {
        const netRev = GM_RATE * (s.gmv - s.disc) + s.fee;
        const totalCm = netRev - s.rider - s.pkg - s.store;
        return {
          store_id: s.store_id,
          city: s.city,
          night_enabled: s.night_enabled,
          night_orders: s.n,
          night_orders_per_night: Number((s.n / daysCount).toFixed(1)),
          night_cm_per_order: s.n > 0 ? Number((totalCm / s.n).toFixed(2)) : 0,
          night_total_cm: Number(totalCm.toFixed(0)),
          night_ontime_pct: s.n > 0 ? Number(((s.ot / s.n) * 100).toFixed(1)) : 0,
          day_orders: s.gmv,
          day_cm_per_order: s.n > 0 ? Number((s.gmv / s.n).toFixed(2)) : 0,
        };
      });
    return rows.sort((a, b) => {
      const av = a[sortField];
      const bv = b[sortField];
      if (typeof av === 'string' && typeof bv === 'string') {
        return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return sortAsc ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });
  }, [data.store_cube, data.unit_economics.store_drill, city, hourBand, expGroup, weekStart, weekEnd, showAllStores, sortField, sortAsc]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(field === 'store_id' || field === 'city' || field === 'night_cm_per_order');
    }
  };

  const resetFilters = () => {
    setCity('All');
    setHourBand('All');
    setExpGroup('All');
    setPeriod('since_launch');
    setWeekStart(9);
    setWeekEnd(16);
  };

  const hasActiveFilters =
    city !== 'All' || hourBand !== 'All' || expGroup !== 'All' || weekStart !== 9 || weekEnd !== 16;

  const handleExportStores = () => {
    downloadCsv(
      'zippto_store_drilldown.csv',
      ['Store ID', 'City', 'Night Enabled', 'Night Orders', 'Orders/Night', 'Night CM/Order', 'Total Night CM', 'Night On-Time %', 'Day Orders', 'Day CM/Order'],
      storeRows.map((s) => [
        s.store_id,
        s.city,
        s.night_enabled ? 'Yes' : 'No',
        s.night_orders,
        s.night_orders_per_night,
        s.night_cm_per_order,
        s.night_total_cm,
        s.night_ontime_pct,
        s.day_orders,
        s.day_cm_per_order,
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Compact hero executive summary strip */}
      <div className="border-b border-slate-200 pb-5">
        <p className="text-xs font-medium text-slate-500">
          Cleaned dataset · 3 Aug – 22 Nov 2026 · 316,981 delivered orders · Night launched 28 Sep 2026 (W9)
        </p>
        <h1 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Late-night orders lose ₹21.52 each — fixed store rent drives the deficit
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
          Before fixed night store costs (₹2,300/store-night), every night order earns{' '}
          <span className="font-mono font-semibold text-teal-700">+₹48.71</span>. Only Gurugram
          and Hyderabad lack density — they drive 83.8% of the ₹6.32L night loss. Meanwhile, the
          free-delivery A/B lift faded from +36.6% in Week 9 to 0.0% by Week 16.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-end gap-3 bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex flex-col gap-1 min-w-[140px]">
          <label className="text-xs font-medium text-slate-500" htmlFor="filter-period">
            Period
          </label>
          <select
            id="filter-period"
            value={period}
            onChange={(e) => {
              const p = e.target.value as typeof period;
              setPeriod(p);
              if (p === 'since_launch') {
                setWeekStart(9);
                setWeekEnd(16);
              } else if (p === 'all') {
                setWeekStart(1);
                setWeekEnd(16);
              } else if (p === 'pre_launch') {
                setWeekStart(1);
                setWeekEnd(8);
              }
            }}
            className="h-9 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            <option value="since_launch">Since Launch (W9–W16)</option>
            <option value="all">All 16 Weeks (W1–W16)</option>
            <option value="pre_launch">Pre-Launch (W1–W8)</option>
            <option value="custom">Custom Week Range</option>
          </select>
        </div>

        <div className="flex flex-col gap-1 min-w-[130px]">
          <label className="text-xs font-medium text-slate-500" htmlFor="filter-week-start">
            Weeks
          </label>
          <div className="flex items-center gap-1">
            <select
              id="filter-week-start"
              aria-label="Start week"
              value={weekStart}
              onChange={(e) => {
                const ws = Number(e.target.value);
                setWeekStart(ws);
                if (ws > weekEnd) setWeekEnd(ws);
                setPeriod('custom');
              }}
              className="h-9 rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-mono text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {Array.from({ length: 16 }, (_, i) => i + 1).map((w) => (
                <option key={w} value={w}>W{w}</option>
              ))}
            </select>
            <span className="text-xs text-slate-400">–</span>
            <select
              id="filter-week-end"
              aria-label="End week"
              value={weekEnd}
              onChange={(e) => {
                const we = Number(e.target.value);
                setWeekEnd(we);
                if (we < weekStart) setWeekStart(we);
                setPeriod('custom');
              }}
              className="h-9 rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-mono text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {Array.from({ length: 16 }, (_, i) => i + 1).map((w) => (
                <option key={w} value={w}>W{w}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-1 min-w-[130px]">
          <label className="text-xs font-medium text-slate-500" htmlFor="filter-city">
            City
          </label>
          <select
            id="filter-city"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            <option value="All">All Cities</option>
            {data.meta.cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1 min-w-[180px]">
          <label className="text-xs font-medium text-slate-500" htmlFor="filter-hour">
            Hour Band (IST)
          </label>
          <select
            id="filter-hour"
            value={hourBand}
            onChange={(e) => setHourBand(e.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            {HOUR_BAND_OPTIONS.map((hb) => (
              <option key={hb} value={hb}>
                {hb === 'All' ? 'All Hour Bands' : hb}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1 min-w-[160px]">
          <label className="text-xs font-medium text-slate-500" htmlFor="filter-group">
            Experiment Group
          </label>
          <select
            id="filter-group"
            value={expGroup}
            onChange={(e) => setExpGroup(e.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            <option value="All">All Groups</option>
            <option value="free_delivery">Free Delivery</option>
            <option value="control">Control (Paid Fee)</option>
          </select>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            onClick={() => {
              setPeriod('since_launch');
              setWeekStart(9);
              setWeekEnd(16);
              setHourBand('Night (00–04)');
            }}
            className="h-9 px-3 text-xs font-medium rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Night Only
          </button>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-medium rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* 6 Primary KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-px bg-slate-200 border border-slate-200 rounded-lg overflow-hidden">
        <div className="bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Delivered Orders</p>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900">
            {fmtInt(kpis.orders)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {period === 'since_launch' ? 'W9–W16 window' : period === 'all' ? 'All 16 weeks' : 'W1–W8 baseline'}
          </p>
        </div>

        <div className="bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Gross GMV</p>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900">
            {fmtInrCompact(kpis.gmv)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Net {fmtInrCompact(kpis.netGmv)}
          </p>
        </div>

        <div className="bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Avg Order Value</p>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900">
            {fmtInr(kpis.aov)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Refund {fmtPct(kpis.refundRate)}
          </p>
        </div>

        <div className="bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Margin / Order</p>
          <p
            className={`mt-1.5 text-xl font-bold font-mono tabular-nums ${
              kpis.cmPerOrder < 0 ? 'text-orange-700' : 'text-teal-700'
            }`}
          >
            {fmtSignedInr(kpis.cmPerOrder)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Total {fmtInrCompact(kpis.totalCm)}
          </p>
        </div>

        <div className="bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Repeat Rate</p>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900">
            {kpis.repeatPct !== null ? fmtPct(kpis.repeatPct) : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {kpis.repeatLabel || 'No orders in filter'}
          </p>
        </div>

        <div className="bg-white p-4">
          <p className="text-xs font-medium text-slate-500">On-Time Delivery</p>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900">
            {fmtPct(kpis.onTimePct)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Avg {kpis.avgMin.toFixed(1)} min
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Weekly Orders & Contribution Margin / Order
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Bars show delivered orders; line shows margin per order (₹) for the active filter.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500">
              {weeklyTrend.length} weeks shown
            </span>
          </div>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={weeklyTrend} margin={{ top: 8, right: 16, bottom: 0, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={{ stroke: '#e2e8f0' }} />
                <YAxis
                  yAxisId="left"
                  tick={{ fontSize: 12, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${(v / 1000).toFixed(v >= 1000 ? 0 : 1)}k`}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 12, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `₹${v}`}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    fontSize: 12,
                    fontFamily: 'IBM Plex Mono, monospace',
                  }}
                  formatter={(value: any, name: any) => {
                    if (name === 'Orders') return [fmtInt(Number(value)), name];
                    return [fmtSignedInr(Number(value)), name];
                  }}
                />
                <ReferenceLine yAxisId="right" y={0} stroke="#94a3b8" strokeDasharray="4 4" />
                <Bar yAxisId="left" dataKey="orders" name="Orders" fill="#1e293b" radius={[3, 3, 0, 0]} maxBarSize={36} />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="cmPerOrder"
                  name="CM / Order"
                  stroke="#0f766e"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#0f766e' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Margin / Order by City
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Contribution margin (₹) after rider, packaging & night store costs.
            </p>
          </div>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cityBreakdown} layout="vertical" margin={{ top: 8, right: 20, bottom: 0, left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 12, fill: '#64748b' }}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tickFormatter={(v) => `₹${v}`}
                />
                <YAxis
                  type="category"
                  dataKey="city"
                  width={78}
                  tick={{ fontSize: 12, fill: '#0f172a' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    fontSize: 12,
                    fontFamily: 'IBM Plex Mono, monospace',
                  }}
                  formatter={(value: any) => [fmtSignedInr(Number(value)), 'CM / Order']}
                />
                <ReferenceLine x={0} stroke="#64748b" />
                <Bar dataKey="cmPerOrder" radius={[0, 3, 3, 0]} maxBarSize={28}>
                  {cityBreakdown.map((entry) => (
                    <Cell key={entry.city} fill={entry.cmPerOrder < 0 ? '#c2410c' : '#0f766e'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Store-level Drill-Down Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Store-Level Drill-Down (W{weekStart}–W{weekEnd} · Filtered)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Updates live with City, Hour Band, Week &amp; Experiment Group filters. Night break-even is{' '}
              <span className="font-mono font-semibold text-slate-700">
                {data.unit_economics.breakeven_orders_per_store_night} orders/store-night
              </span>
              .
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showAllStores}
                onChange={(e) => setShowAllStores(e.target.checked)}
                className="rounded border-slate-300 text-slate-900 focus:ring-blue-600"
              />
              Show day-only stores (12)
            </label>
            <button
              type="button"
              onClick={handleExportStores}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
                {[
                  { key: 'store_id', label: 'Store', align: 'left' },
                  { key: 'city', label: 'City', align: 'left' },
                  { key: 'night_orders', label: 'Orders', align: 'right' },
                  { key: 'night_orders_per_night', label: 'Orders / Day', align: 'right' },
                  { key: 'night_cm_per_order', label: 'CM / Ord', align: 'right' },
                  { key: 'night_total_cm', label: 'Total CM', align: 'right' },
                  { key: 'night_ontime_pct', label: 'On-Time', align: 'right' },
                ].map((col) => (
                  <th
                    key={col.key}
                    className={`px-4 py-2.5 whitespace-nowrap ${col.align === 'right' ? 'text-right' : 'text-left'}`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSort(col.key as SortField)}
                      className={`inline-flex items-center gap-1 hover:text-slate-900 transition-colors ${
                        sortField === col.key ? 'text-slate-900 font-semibold' : ''
                      }`}
                    >
                      {col.label}
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                ))}
                <th className="px-4 py-2.5 text-right whitespace-nowrap">Gross GMV</th>
                <th className="px-4 py-2.5 text-right whitespace-nowrap">AOV</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {storeRows.map((s) => (
                <tr key={s.store_id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-2.5 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                    {s.store_id}
                    {!s.night_enabled && (
                      <span className="ml-2 font-sans text-slate-400">Day only</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">{s.city}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-800">
                    {fmtInt(s.night_orders)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-800">
                    {s.night_orders_per_night.toFixed(1)}
                  </td>
                  <td
                    className={`px-4 py-2.5 text-right font-mono tabular-nums font-medium ${
                      s.night_cm_per_order < 0 ? 'text-orange-700' : 'text-teal-700'
                    }`}
                  >
                    {fmtSignedInr(s.night_cm_per_order)}
                  </td>
                  <td
                    className={`px-4 py-2.5 text-right font-mono tabular-nums ${
                      s.night_total_cm < 0 ? 'text-orange-700' : 'text-teal-700'
                    }`}
                  >
                    {fmtSignedInr(s.night_total_cm, 0)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {fmtPct(s.night_ontime_pct, 1)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                    {fmtInrCompact(s.day_orders)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-800">
                    {fmtInr(s.day_cm_per_order)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
