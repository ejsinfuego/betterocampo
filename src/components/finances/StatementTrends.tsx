import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import dossierJson from '../../data/coa-ocampo.json';
import type {
  AccountingEra,
  AnnualStatement,
  OcampoCoaDossier,
} from '../../types/coa';
import { SurfaceCard } from '../ui/PageFrame';
import { cn } from '../../lib/utils';

const dossier = dossierJson as OcampoCoaDossier;

type AmountBasis = 'total' | 'perCapita';
type MoneyField = 'assets' | 'revenue' | 'expenses' | 'surplusDeficit';

const phpWhole = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  maximumFractionDigits: 0,
});

const phpCents = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const revenueColor = '#005df5';
const expenseColor = '#4b5563';
const deficitColor = '#991b1b';

const eraFill: Record<AccountingEra, string> = {
  NGAS: '#f3f4f6',
  PPSAS: '#e0f2fe',
  IPSAS: '#dbeafe',
};

type Series = {
  key: string;
  label: string;
  color: string;
  values: number[];
};

const rows = [...dossier.statements].reverse();

function pick(row: AnnualStatement, basis: AmountBasis, field: MoneyField) {
  if (basis === 'total') return row[field];
  if (field === 'assets') return row.assetsPerCapita;
  if (field === 'revenue') return row.revenuePerCapita;
  if (field === 'expenses') return row.expensesPerCapita;
  return row.surplusPerCapita;
}

function formatPhp(value: number): string {
  return Number.isInteger(value)
    ? phpWhole.format(value)
    : phpCents.format(value);
}

function axisLabel(value: number): string {
  const sign = value < 0 ? '−' : '';
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) {
    const billions = abs / 1_000_000_000;
    const text = Number.isInteger(billions)
      ? String(billions)
      : billions.toFixed(1);
    return `${sign}₱${text}B`;
  }
  if (abs >= 1_000_000) {
    const millions = abs / 1_000_000;
    const digits = millions >= 10 ? 0 : 1;
    return `${sign}₱${millions.toFixed(digits)}M`;
  }
  if (abs >= 1_000) {
    const thousands = abs / 1_000;
    const digits = thousands >= 10 ? 0 : 1;
    return `${sign}₱${thousands.toFixed(digits)}k`;
  }
  return `${sign}₱${Math.round(abs)}`;
}

function niceStep(rough: number): number {
  if (!Number.isFinite(rough) || rough <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const n = rough / pow;
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return nice * pow;
}

function domain(values: number[]): {
  min: number;
  max: number;
  ticks: number[];
} {
  const step = niceStep((Math.max(...values, 0) - Math.min(...values, 0)) / 3);
  const min = Math.floor(Math.min(...values, 0) / step) * step;
  const max = Math.ceil(Math.max(...values, 0) / step) * step;
  const ticks: number[] = [];
  for (let tick = min; tick <= max + step / 10; tick += step) {
    ticks.push(Math.abs(tick) < step / 100 ? 0 : tick);
  }
  return { min, max: max === min ? min + step : max, ticks };
}

function xOf(index: number): number {
  if (rows.length <= 1) return 0;
  return (index / (rows.length - 1)) * 100;
}

function yOf(value: number, min: number, max: number): number {
  if (max === min) return 50;
  return 8 + (1 - (value - min) / (max - min)) * 84;
}

function eraSpans() {
  const spans: { era: AccountingEra; start: number; end: number }[] = [];
  rows.forEach((row, index) => {
    const last = spans.at(-1);
    if (!last || last.era !== row.accountingEra) {
      spans.push({ era: row.accountingEra, start: index, end: index });
    } else {
      last.end = index;
    }
  });
  return spans;
}

const spans = eraSpans();
const yearMarks = [2002, 2015, 2020, 2025];

function indexFromPointer(event: PointerEvent<SVGSVGElement>): number {
  const rect = event.currentTarget.getBoundingClientRect();
  if (rect.width === 0) return 0;
  const ratio = (event.clientX - rect.left) / rect.width;
  const index = Math.round(ratio * (rows.length - 1));
  return Math.min(rows.length - 1, Math.max(0, index));
}

function TrendPlot({
  series,
  bars,
  active,
  onActive,
}: {
  series: Series[];
  bars?: boolean;
  active: number;
  onActive: (index: number) => void;
}) {
  const values = series.flatMap(item => item.values);
  const { min, max, ticks } = domain(values);
  const guide = xOf(active);

  return (
    <div className="grid grid-cols-[2.6rem_1fr] gap-1">
      <div className="relative h-28">
        {ticks.map(tick => (
          <span
            key={tick}
            className="absolute right-0 -translate-y-1/2 text-[10px] text-gray-400 tabular-nums"
            style={{ top: `${yOf(tick, min, max)}%` }}
          >
            {axisLabel(tick)}
          </span>
        ))}
      </div>
      <div>
        <div className="relative h-28">
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="h-full w-full touch-none"
            aria-hidden="true"
            onPointerDown={event => onActive(indexFromPointer(event))}
            onPointerMove={event => {
              if (event.buttons === 0 && event.pointerType === 'touch') return;
              if (event.pointerType === 'mouse' || event.buttons > 0) {
                onActive(indexFromPointer(event));
              }
            }}
          >
            {spans.map(span => {
              const left = Math.max(0, xOf(span.start) - 100 / rows.length / 2);
              const right = Math.min(
                100,
                xOf(span.end) + 100 / rows.length / 2
              );
              return (
                <rect
                  key={span.era}
                  x={left}
                  y={0}
                  width={right - left}
                  height={100}
                  fill={eraFill[span.era]}
                />
              );
            })}
            {min < 0 ? (
              <line
                x1={0}
                x2={100}
                y1={yOf(0, min, max)}
                y2={yOf(0, min, max)}
                stroke="#d1d5db"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            ) : null}
            {bars
              ? series[0]?.values.map((value, index) => {
                  const yZero = yOf(0, min, max);
                  const yValue = yOf(value, min, max);
                  const width = Math.min(3.2, 80 / rows.length);
                  return (
                    <rect
                      key={rows[index].fiscalYear}
                      x={xOf(index) - width / 2}
                      y={Math.min(yZero, yValue)}
                      width={width}
                      height={Math.max(Math.abs(yValue - yZero), 0.6)}
                      fill={value < 0 ? deficitColor : revenueColor}
                      opacity={index === active ? 1 : 0.55}
                    />
                  );
                })
              : series.map(item => (
                  <polyline
                    key={item.key}
                    points={item.values
                      .map(
                        (value, index) =>
                          `${xOf(index)},${yOf(value, min, max)}`
                      )
                      .join(' ')}
                    fill="none"
                    stroke={item.color}
                    strokeWidth={1.75}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
            <line
              x1={guide}
              x2={guide}
              y1={0}
              y2={100}
              stroke="#9ca3af"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {bars
            ? null
            : series.map(item => (
                <span
                  key={item.key}
                  className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white"
                  style={{
                    left: `${guide}%`,
                    top: `${yOf(item.values[active], min, max)}%`,
                    backgroundColor: item.color,
                  }}
                />
              ))}
        </div>
        <div className="relative mt-1 h-4">
          {yearMarks.map(year => {
            const index = rows.findIndex(row => row.fiscalYear === year);
            if (index < 0) return null;
            const pct = xOf(index);
            return (
              <span
                key={year}
                className="absolute text-[10px] text-gray-400 tabular-nums"
                style={{
                  left: `${pct}%`,
                  transform:
                    pct < 8
                      ? 'none'
                      : pct > 92
                        ? 'translateX(-100%)'
                        : 'translateX(-50%)',
                }}
              >
                {year}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function StatementTrends({ basis }: { basis: AmountBasis }) {
  const { t } = useTranslation();
  const [active, setActive] = useState(rows.length - 1);
  const row = rows[active];
  if (!row) return null;

  const assets = pick(row, basis, 'assets');
  const revenue = pick(row, basis, 'revenue');
  const expenses = pick(row, basis, 'expenses');
  const surplus = pick(row, basis, 'surplusDeficit');

  const panels: { title: string; series: Series[]; bars?: boolean }[] = [
    {
      title: t('finances.assets'),
      series: [
        {
          key: 'assets',
          label: t('finances.assets'),
          color: revenueColor,
          values: rows.map(item => pick(item, basis, 'assets')),
        },
      ],
    },
    {
      title: t('finances.chartFlow'),
      series: [
        {
          key: 'revenue',
          label: t('finances.chartRevenue'),
          color: revenueColor,
          values: rows.map(item => pick(item, basis, 'revenue')),
        },
        {
          key: 'expenses',
          label: t('finances.chartExpenses'),
          color: expenseColor,
          values: rows.map(item => pick(item, basis, 'expenses')),
        },
      ],
    },
    {
      title: t('finances.surplus'),
      bars: true,
      series: [
        {
          key: 'surplus',
          label: t('finances.surplus'),
          color: revenueColor,
          values: rows.map(item => pick(item, basis, 'surplusDeficit')),
        },
      ],
    },
  ];

  const valueText = [
    `FY ${row.fiscalYear}, ${row.accountingEra}`,
    `${t('finances.assets')} ${formatPhp(assets)}`,
    `${t('finances.revenue')} ${formatPhp(revenue)}`,
    `${t('finances.expenses')} ${formatPhp(expenses)}`,
    `${t('finances.surplus')} ${formatPhp(surplus)}`,
  ].join('. ');

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const last = rows.length - 1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault();
      setActive(index => Math.min(last, index + 1));
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault();
      setActive(index => Math.max(0, index - 1));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActive(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActive(last);
    }
  };

  return (
    <SurfaceCard>
      <div className="border-b border-gray-100 px-3 py-2">
        <h2 className="text-sm font-semibold text-gray-950">
          {t('finances.chartTitle', { count: rows.length })}
        </h2>
        <p className="mt-0.5 max-w-3xl text-xs leading-snug text-gray-600">
          {t('finances.chartNote')}
        </p>
      </div>
      <div
        data-trends
        role="slider"
        tabIndex={0}
        aria-label={t('finances.chartSummary', {
          from: rows[0]?.fiscalYear,
          to: rows.at(-1)?.fiscalYear,
        })}
        aria-valuemin={rows[0]?.fiscalYear}
        aria-valuemax={rows.at(-1)?.fiscalYear}
        aria-valuenow={row.fiscalYear}
        aria-valuetext={valueText}
        onKeyDown={onKeyDown}
        className="grid gap-4 p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-inset lg:grid-cols-3"
      >
        {panels.map(panel => (
          <figure key={panel.title}>
            <figcaption className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <span className="text-xs font-semibold text-gray-950">
                {panel.title}
              </span>
              {panel.series.length > 1
                ? panel.series.map(item => (
                    <span
                      key={item.key}
                      className="inline-flex items-center gap-1 text-[11px] text-gray-500"
                    >
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      {item.label}
                    </span>
                  ))
                : null}
            </figcaption>
            <TrendPlot
              series={panel.series}
              bars={panel.bars}
              active={active}
              onActive={setActive}
            />
          </figure>
        ))}
      </div>
      <dl className="flex flex-wrap gap-x-4 gap-y-1 border-t border-gray-100 px-3 py-2 text-xs">
        <div className="text-sm font-semibold text-gray-950">
          FY {row.fiscalYear}
          <span className="ml-1.5 text-xs font-normal text-gray-500">
            {row.accountingEra}
          </span>
        </div>
        {(
          [
            ['assets', assets],
            ['revenue', revenue],
            ['expenses', expenses],
            ['surplus', surplus],
          ] as const
        ).map(([key, value]) => (
          <div key={key} className="flex gap-1">
            <dt className="text-gray-500">{t(`finances.${key}`)}</dt>
            <dd
              className={cn(
                'font-medium tabular-nums',
                key === 'surplus' && value < 0
                  ? 'text-red-800'
                  : 'text-gray-950'
              )}
            >
              {formatPhp(value)}
            </dd>
          </div>
        ))}
      </dl>
    </SurfaceCard>
  );
}
