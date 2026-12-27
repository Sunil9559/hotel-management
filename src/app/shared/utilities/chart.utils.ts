import { ChartConfiguration, ChartDataset, TooltipItem } from 'chart.js';
import { formatMoney } from './money.utils';

/**
 * Validated categorical palette (fixed slot order — never cycled, never re-ordered).
 * Light and dark are separately stepped for their surfaces.
 */
const SERIES_LIGHT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const SERIES_DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];

/** Each financial entity keeps the same color everywhere (color follows the entity, not its rank). */
export const ENTITY_SLOT = {
  revenue: 0,
  food: 1,
  other: 2,
  investment: 6,
  profit: 5,
  orders: 0,
  cashIn: 0,
  cashOut: 1,
} as const;

export function seriesColor(slot: number, dark: boolean): string {
  const palette = dark ? SERIES_DARK : SERIES_LIGHT;
  return palette[Math.min(slot, palette.length - 1)];
}

/** Colors for a categorical breakdown: first 7 slots, then everything else is folded into "Other" by foldBreakdown(). */
export function categoricalColors(count: number, dark: boolean): string[] {
  const palette = dark ? SERIES_DARK : SERIES_LIGHT;
  return Array.from({ length: count }, (_, i) => palette[i % palette.length]);
}

/** Keeps the top N rows and folds the rest into "Other" so no series ever needs a generated hue. */
export function foldBreakdown(rows: { label: string; amount: number }[], keep = 7): { label: string; amount: number }[] {
  if (rows.length <= keep + 1) return rows;
  const head = rows.slice(0, keep);
  const rest = rows.slice(keep).reduce((s, r) => s + r.amount, 0);
  return [...head, { label: 'Other', amount: rest }];
}

export interface ChartTheme {
  dark: boolean;
  currency: string;
}

function surface(dark: boolean): string {
  return dark ? '#111a2e' : '#ffffff';
}

const moneyTick = (currency: string) => (value: string | number) =>
  formatMoney(Number(value) * 100, { compact: true, currency: currency as never });

const moneyTooltip =
  (currency: string) =>
  (ctx: TooltipItem<'bar' | 'line' | 'doughnut'>): string => {
    const v = typeof ctx.parsed === 'number' ? ctx.parsed : (ctx.parsed as { y: number }).y;
    const name = ctx.dataset.label || ctx.label;
    return `${name}: ${formatMoney(Math.round(v * 100), { currency: currency as never })}`;
  };

export interface SeriesSpec {
  label: string;
  /** Values in paise (converted to rupees for plotting). */
  data: number[];
  slot: number;
  type?: 'bar' | 'line';
  stack?: string;
  fill?: boolean;
  /** Plot raw counts instead of money. */
  isCount?: boolean;
}

/** Bar/line chart with one money axis (never dual-axis). */
export function buildCartesianChart(
  labels: string[],
  series: SeriesSpec[],
  theme: ChartTheme,
  options: { stacked?: boolean; type?: 'bar' | 'line'; counts?: boolean } = {},
): ChartConfiguration {
  const baseType = options.type ?? 'bar';
  const datasets = series.map((s): ChartDataset => {
    const color = seriesColor(s.slot, theme.dark);
    const type = s.type ?? baseType;
    const values = s.isCount || options.counts ? s.data : s.data.map((v) => v / 100);
    if (type === 'line') {
      return {
        type: 'line',
        label: s.label,
        data: values,
        borderColor: color,
        backgroundColor: s.fill ? color + '22' : color,
        borderWidth: 2,
        pointRadius: values.length > 40 ? 0 : 3,
        pointHoverRadius: 5,
        pointBackgroundColor: color,
        pointBorderColor: surface(theme.dark),
        pointBorderWidth: 2,
        tension: 0.3,
        fill: s.fill ? 'origin' : false,
      } as ChartDataset;
    }
    return {
      type: 'bar',
      label: s.label,
      data: values,
      backgroundColor: color,
      borderColor: surface(theme.dark),
      borderWidth: options.stacked ? { top: 2 } : 0,
      borderRadius: 4,
      borderSkipped: 'start',
      maxBarThickness: 28,
      stack: s.stack,
    } as ChartDataset;
  });

  const counts = !!options.counts;
  return {
    type: baseType,
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: series.length > 1, position: 'top', align: 'end', labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8 } },
        tooltip: counts ? {} : { callbacks: { label: moneyTooltip(theme.currency) } },
      },
      scales: {
        x: { stacked: !!options.stacked, grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, autoSkipPadding: 12 } },
        y: {
          stacked: !!options.stacked,
          beginAtZero: true,
          border: { display: false },
          ticks: counts ? { precision: 0 } : { callback: moneyTick(theme.currency) },
        },
      },
    },
  } as ChartConfiguration;
}

/** Doughnut for part-to-whole breakdowns (values in paise, or counts). */
export function buildDoughnutChart(labels: string[], values: number[], theme: ChartTheme, counts = false): ChartConfiguration {
  return {
    type: 'doughnut',
    data: {
      labels,
      datasets: [
        {
          data: counts ? values : values.map((v) => v / 100),
          backgroundColor: categoricalColors(values.length, theme.dark),
          borderColor: surface(theme.dark),
          borderWidth: 2,
          hoverOffset: 6,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '64%',
      plugins: {
        legend: { position: 'right', labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8, padding: 12 } },
        tooltip: counts ? {} : { callbacks: { label: moneyTooltip(theme.currency) } },
      },
    },
  } as ChartConfiguration;
}
