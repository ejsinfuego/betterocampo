import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { CircleHelp, ExternalLink, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import dossierJson from '../data/coa-ocampo.json';
import type {
  AccountingEra,
  AnnualStatement,
  AuditOpinionRecord,
  BarangayAggregateRecord,
  OcampoCoaDossier,
} from '../types/coa';
import SEO from '../components/SEO';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import { StatementTrends } from '../components/finances/StatementTrends';
import { CivicPage, SurfaceCard } from '../components/ui/PageFrame';
import { cn } from '../lib/utils';

const dossier = dossierJson as OcampoCoaDossier;

const views = ['statements', 'opinions', 'barangays'] as const;
type FinanceView = (typeof views)[number];
type AmountBasis = 'total' | 'perCapita';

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

const counts = new Intl.NumberFormat('en-PH');

const shortDate = new Intl.DateTimeFormat('en-PH', {
  dateStyle: 'medium',
  timeZone: 'Asia/Manila',
});

const fullDate = new Intl.DateTimeFormat('en-PH', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'Asia/Manila',
});

const headCell =
  'sticky top-0 z-20 border-b border-gray-200 bg-gray-50 px-2 py-2 text-[11px] font-medium whitespace-nowrap text-gray-500';
const yearHead =
  'sticky top-0 left-0 z-30 border-b border-gray-200 bg-gray-50 px-2 py-2 text-left text-[11px] font-medium text-gray-500 shadow-[1px_0_0_#e5e7eb]';
const yearCell =
  'sticky left-0 z-10 bg-white px-2 py-1.5 text-left text-sm font-semibold text-gray-950 tabular-nums shadow-[1px_0_0_#e5e7eb] group-hover:bg-primary-50';
const figure =
  'mt-1 text-xl leading-none font-semibold tracking-tight whitespace-nowrap tabular-nums';

function formatPhp(value: number | null): string {
  if (value == null) return '—';
  return Number.isInteger(value)
    ? phpWhole.format(value)
    : phpCents.format(value);
}

function formatCount(value: number): string {
  return counts.format(value);
}

function formatFetchedAt(iso: string, full = false): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return (full ? fullDate : shortDate).format(date);
}

function regionLabel(code: string): string {
  if (code === 'R05') return 'Region V (Bicol)';
  return code;
}

function opinionClass(opinion: string): string {
  const key = opinion.toLowerCase();
  if (key === 'unmodified') {
    return 'bg-emerald-100 text-emerald-950 ring-emerald-300';
  }
  if (key === 'qualified') {
    return 'bg-amber-100 text-amber-950 ring-amber-300';
  }
  if (key === 'adverse' || key === 'disclaimer') {
    return 'bg-red-100 text-red-950 ring-red-300';
  }
  return 'bg-gray-100 text-gray-950 ring-gray-300';
}

function eraAccent(era: AccountingEra): string {
  if (era === 'NGAS') return 'border-l-gray-400 bg-gray-50 text-gray-700';
  if (era === 'PPSAS') return 'border-l-sky-500 bg-sky-50 text-sky-950';
  return 'border-l-primary-600 bg-primary-50 text-primary-900';
}

function missingOpinionLabel(opinions: AuditOpinionRecord[]): string {
  const present = new Set(opinions.map(record => record.fiscalYear));
  const missing: number[] = [];
  for (let year = 2008; year <= 2025; year += 1) {
    if (!present.has(year)) missing.push(year);
  }
  return formatYearList(missing);
}

function formatYearList(years: number[]): string {
  if (years.length === 0) return '';
  const ranges: string[] = [];
  let start = years[0];
  let previous = years[0];
  for (const year of years.slice(1)) {
    if (year === previous + 1) {
      previous = year;
      continue;
    }
    ranges.push(start === previous ? String(start) : `${start}–${previous}`);
    start = year;
    previous = year;
  }
  ranges.push(start === previous ? String(start) : `${start}–${previous}`);
  if (ranges.length === 1) return ranges[0];
  return `${ranges.slice(0, -1).join(', ')} and ${ranges.at(-1)}`;
}

function reportingLabel(row: BarangayAggregateRecord): string {
  if (row.totalBarangays == null) {
    return formatCount(row.reportingBarangayCount);
  }
  return `${formatCount(row.reportingBarangayCount)} of ${formatCount(row.totalBarangays)}`;
}

function groupByEra(rows: AnnualStatement[]) {
  const groups: { era: AccountingEra; rows: AnnualStatement[] }[] = [];
  for (const row of rows) {
    const last = groups.at(-1);
    if (!last || last.era !== row.accountingEra) {
      groups.push({ era: row.accountingEra, rows: [row] });
    } else {
      last.rows.push(row);
    }
  }
  return groups;
}

const statementGroups = groupByEra(dossier.statements);

function MoneyCell({ value, label }: { value: number | null; label: string }) {
  if (value == null) {
    return (
      <td className="border-b border-gray-100 px-2 py-1.5 text-right text-xs text-gray-400">
        <span aria-hidden="true">—</span>
        <span className="sr-only">{label}</span>
      </td>
    );
  }

  return (
    <td
      className={cn(
        'border-b border-gray-100 px-2 py-1.5 text-right text-xs whitespace-nowrap tabular-nums',
        value < 0 ? 'text-red-800' : 'text-gray-900'
      )}
    >
      {formatPhp(value)}
    </td>
  );
}

function CitizenGuide() {
  const { t } = useTranslation();
  const { meta } = dossier;
  const [open, setOpen] = useState(false);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const items = [
    {
      title: t('finances.guideAccountsTitle'),
      body: t('finances.guideAccountsBody'),
    },
    {
      title: t('finances.guidePerResidentTitle'),
      body: t('finances.guidePerResidentBody', {
        year: meta.populationYear,
        population: formatCount(meta.population),
      }),
    },
    {
      title: t('finances.guideOpinionTitle'),
      body: t('finances.guideOpinionBody'),
    },
    {
      title: t('finances.guideBandsTitle'),
      body: t('finances.guideBandsBody'),
    },
    {
      title: t('finances.guideBarangayTitle'),
      body: t('finances.guideBarangayBody'),
    },
    {
      title: t('finances.guideUseTitle'),
      body: t('finances.guideUseBody'),
    },
  ];

  const close = useCallback(() => {
    setOpen(false);
    launcherRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    closeRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  return createPortal(
    <>
      {open ? <div className="fixed inset-0 z-30" onClick={close} /> : null}
      {open ? (
        <div
          id="finance-guide"
          role="dialog"
          aria-labelledby="finance-guide-title"
          className="fixed top-28 right-4 bottom-20 z-40 flex w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl"
        >
          <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-4 py-3">
            <div>
              <h2
                id="finance-guide-title"
                className="text-sm font-semibold text-gray-950"
              >
                {t('finances.guideTitle')}
              </h2>
              <p className="mt-1 text-sm leading-snug text-gray-600">
                {t('finances.guideLead')}
              </p>
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={close}
              aria-label={t('finances.guideClose')}
              className="flex size-8 shrink-0 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
          <div className="overflow-y-auto">
            <dl>
              {items.map(item => (
                <div
                  key={item.title}
                  className="border-b border-gray-100 px-4 py-3"
                >
                  <dt className="text-sm font-semibold text-gray-950">
                    {item.title}
                  </dt>
                  <dd className="mt-1 text-xs leading-relaxed text-gray-600">
                    {item.body}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="px-4 py-3">
              <p className="max-w-3xl text-xs leading-relaxed text-gray-600">
                {t('finances.guideSourcesNote')}
              </p>
              <ul className="mt-2 flex flex-col gap-1.5">
                {[
                  {
                    href: 'https://www.ipsasb.org/publications/2025-handbook-international-public-sector-accounting-pronouncements',
                    label: t('finances.guideSourceIpsas'),
                  },
                  {
                    href: 'https://www.iaasb.org/publications/international-standard-auditing-isa-705-revised-modifications-opinion-independent-auditor-s-report-3',
                    label: t('finances.guideSourceIsa'),
                  },
                  {
                    href: 'https://psa.gov.ph/content/2024-census-population-popcen-population-counts-declared-official-president',
                    label: t('finances.guideSourcePsa'),
                  },
                  {
                    href: meta.sourceUrl,
                    label: t('finances.guideSourceExtract'),
                  },
                ].map(source => (
                  <li key={source.href}>
                    <a
                      href={source.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary-700 underline decoration-primary-300 underline-offset-2 hover:text-primary-800"
                    >
                      {source.label}
                      <ExternalLink className="size-3 shrink-0" aria-hidden />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      ) : null}
      <button
        ref={launcherRef}
        type="button"
        aria-expanded={open}
        aria-controls="finance-guide"
        aria-label={t('finances.guideTitle')}
        onClick={() => setOpen(value => !value)}
        className="fixed right-4 bottom-4 z-40 flex size-12 items-center justify-center rounded-full bg-primary-600 text-white shadow-lg hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2"
      >
        <CircleHelp className="size-5" aria-hidden />
      </button>
    </>,
    document.body
  );
}

function SourcePath() {
  const { t } = useTranslation();
  const { meta } = dossier;
  const steps = [
    {
      name: t('finances.chainCoa'),
      detail: t('finances.chainCoaDetail'),
    },
    {
      name: t('finances.chainCompiler'),
      detail: t('finances.chainCompilerDetail'),
      href: meta.sourceUrl,
    },
    {
      name: t('finances.chainHere'),
      detail: (
        <time
          dateTime={meta.fetchedAt}
          title={formatFetchedAt(meta.fetchedAt, true)}
        >
          {t('finances.fetched')} {formatFetchedAt(meta.fetchedAt)}
        </time>
      ),
    },
  ];

  return (
    <SurfaceCard>
      <h2 className="px-4 pt-3 text-sm font-semibold text-gray-950">
        {t('finances.provenanceTitle')}
      </h2>
      <ol className="mt-1 grid sm:grid-cols-3">
        {steps.map((step, index) => (
          <li
            key={step.name}
            className="px-4 py-3 sm:border-l sm:border-gray-100 sm:first:border-l-0"
          >
            <div className="flex items-center gap-2">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary-600 text-[11px] font-semibold text-white tabular-nums">
                {index + 1}
              </span>
              <p className="text-sm font-semibold text-gray-950">{step.name}</p>
            </div>
            <p className="mt-1 pl-7 text-xs leading-snug text-gray-600">
              {step.detail}
            </p>
            {step.href ? (
              <a
                href={step.href}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1.5 ml-7 inline-flex items-center gap-1 text-xs font-semibold text-primary-700 underline decoration-primary-300 underline-offset-2 hover:text-primary-800"
              >
                {t('finances.sourceLink')}
                <ExternalLink className="size-3" aria-hidden />
              </a>
            ) : null}
          </li>
        ))}
      </ol>
      <p className="border-t border-gray-100 px-4 py-2.5 text-xs leading-relaxed text-gray-600">
        {t('finances.provenanceBody')}
      </p>
      <dl className="flex flex-wrap gap-x-4 gap-y-1 border-t border-gray-100 px-4 py-2.5 text-xs text-gray-600">
        <div className="flex gap-1">
          <dt className="font-semibold text-gray-500">{t('finances.psgc')}</dt>
          <dd className="font-mono text-gray-950">{meta.psgc}</dd>
        </div>
        <div className="flex gap-1">
          <dt className="font-semibold text-gray-500">
            {t('finances.incomeClass')}
          </dt>
          <dd className="text-gray-950">{meta.incomeClass}</dd>
        </div>
        <div className="flex gap-1">
          <dt className="font-semibold text-gray-500">
            {t('finances.population')}
          </dt>
          <dd className="text-gray-950">{formatCount(meta.population)}</dd>
        </div>
        <div className="text-gray-950">
          {meta.lguName}, {meta.province} · {regionLabel(meta.region)}
        </div>
      </dl>
    </SurfaceCard>
  );
}

export default function Finances() {
  const { t } = useTranslation();
  const [basis, setBasis] = useState<AmountBasis>('total');
  const [view, setView] = useQueryState(
    'view',
    parseAsStringLiteral(views).withDefault('statements')
  );
  const [opinionYear, setOpinionYear] = useState(
    dossier.opinions[0]?.fiscalYear ?? null
  );

  const latest = dossier.statements[0];
  const latestOpinion = dossier.opinions[0];
  const selectedOpinion =
    dossier.opinions.find(record => record.fiscalYear === opinionYear) ??
    latestOpinion;
  const gapYears = missingOpinionLabel(dossier.opinions);
  const { meta } = dossier;

  const openOpinion = (year: number) => {
    setOpinionYear(year);
    void setView('opinions');
  };

  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = views.indexOf(view);
    const next =
      event.key === 'ArrowRight'
        ? views[(index + 1) % views.length]
        : event.key === 'ArrowLeft'
          ? views[(index - 1 + views.length) % views.length]
          : null;
    if (!next) return;
    event.preventDefault();
    void setView(next);
    requestAnimationFrame(() => {
      document.getElementById(`finance-tab-${next}`)?.focus();
    });
  };

  const tabs: { id: FinanceView; label: string; count: number }[] = [
    {
      id: 'statements',
      label: t('finances.tabStatements'),
      count: dossier.statements.length,
    },
    {
      id: 'opinions',
      label: t('finances.tabOpinions'),
      count: dossier.opinions.length,
    },
    {
      id: 'barangays',
      label: t('finances.tabBarangays'),
      count: dossier.barangays.length,
    },
  ];

  const eraLabel: Record<AccountingEra, string> = {
    NGAS: t('finances.eraNgas'),
    PPSAS: t('finances.eraPpsas'),
    IPSAS: t('finances.eraIpsas'),
  };

  return (
    <CivicPage className="gap-3 sm:gap-4">
      <SEO
        title={t('finances.title')}
        description={t('finances.description')}
        keywords="Ocampo COA, Ocampo audit opinion, financial statements, Camarines Sur, Commission on Audit"
      />
      <Breadcrumbs />

      <header className="flex flex-col gap-2">
        <p className="text-[11px] font-semibold tracking-wide text-primary-700 uppercase">
          {t('finances.eyebrow')}
        </p>
        <h1 className="text-2xl tracking-tight text-gray-950 sm:text-3xl">
          {t('finances.title')}
        </h1>
        <p className="max-w-3xl text-sm leading-snug text-gray-600">
          {t('finances.description')}
        </p>
      </header>

      <CitizenGuide />
      <SourcePath />

      {latest ? (
        <SurfaceCard>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-3 py-2">
            <h2 className="text-sm font-semibold text-gray-950">
              {t('finances.latestTitle')}
              <span className="ml-2 font-normal text-gray-500">
                FY {latest.fiscalYear} · {latest.accountingEra}
              </span>
            </h2>
            <div
              role="group"
              aria-label={t('finances.amountBasis')}
              className="inline-flex rounded-full border border-gray-200 bg-gray-50 p-0.5"
            >
              {(
                [
                  ['total', t('finances.totalPhp')],
                  ['perCapita', t('finances.perResident')],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={basis === value}
                  onClick={() => setBasis(value)}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
                    basis === value
                      ? 'bg-primary-600 text-white'
                      : 'text-gray-700 hover:text-gray-950'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {basis === 'perCapita' ? (
            <p className="border-b border-gray-100 px-3 py-1.5 text-xs text-gray-600">
              {t('finances.perCapitaHint', {
                year: meta.populationYear,
                population: formatCount(meta.population),
              })}
            </p>
          ) : null}
          <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
            {(
              [
                ['assets', latest.assets, latest.assetsPerCapita],
                ['revenue', latest.revenue, latest.revenuePerCapita],
                ['expenses', latest.expenses, latest.expensesPerCapita],
                ['surplus', latest.surplusDeficit, latest.surplusPerCapita],
              ] as const
            ).map(([key, total, perResident]) => (
              <div
                key={key}
                className="border-t border-gray-100 px-3 py-2 lg:border-t-0 lg:border-l lg:first:border-l-0"
              >
                <dt className="text-xs text-gray-500">
                  {t(`finances.${key}`)}
                </dt>
                <dd
                  className={cn(
                    figure,
                    key === 'surplus' &&
                      (basis === 'total' ? total : perResident) < 0
                      ? 'text-red-800'
                      : 'text-gray-950'
                  )}
                >
                  {formatPhp(basis === 'total' ? total : perResident)}
                </dd>
              </div>
            ))}
            <div className="border-t border-gray-100 px-3 py-2 lg:border-t-0 lg:border-l">
              <dt className="text-xs text-gray-500">{t('finances.opinion')}</dt>
              <dd className="mt-1.5">
                {latestOpinion ? (
                  <button
                    type="button"
                    onClick={() => openOpinion(latestOpinion.fiscalYear)}
                    className={cn(
                      'rounded-full px-2 py-0.5 text-xs font-semibold ring-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
                      opinionClass(latestOpinion.opinion)
                    )}
                  >
                    {latestOpinion.opinion}
                    <span className="sr-only">
                      {' '}
                      FY {latestOpinion.fiscalYear}. {t('finances.findings')}
                    </span>
                  </button>
                ) : (
                  '—'
                )}
              </dd>
            </div>
          </dl>
        </SurfaceCard>
      ) : null}

      <StatementTrends basis={basis} />

      <SurfaceCard>
        <div
          role="tablist"
          aria-label={t('finances.title')}
          onKeyDown={onTabKey}
          className="flex gap-1 overflow-x-auto border-b border-gray-100 px-2"
        >
          {tabs.map(tab => {
            const selected = view === tab.id;
            return (
              <button
                key={tab.id}
                id={`finance-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`finance-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => void setView(tab.id)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
                  selected
                    ? 'border-primary-600 text-primary-800'
                    : 'border-transparent text-gray-500 hover:text-gray-950'
                )}
              >
                {tab.label}
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums',
                    selected
                      ? 'bg-primary-100 text-primary-800'
                      : 'bg-gray-100 text-gray-500'
                  )}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div
          id={`finance-panel-${view}`}
          role="tabpanel"
          aria-labelledby={`finance-tab-${view}`}
          className="p-3"
        >
          {view === 'statements' ? (
            <StatementsPanel eraLabel={eraLabel} />
          ) : null}
          {view === 'opinions' ? (
            <OpinionsPanel
              gapYears={gapYears}
              selected={selectedOpinion}
              onSelect={setOpinionYear}
            />
          ) : null}
          {view === 'barangays' ? <BarangayPanel /> : null}
        </div>
      </SurfaceCard>
    </CivicPage>
  );
}

function StatementsPanel({
  eraLabel,
}: {
  eraLabel: Record<AccountingEra, string>;
}) {
  const { t } = useTranslation();

  return (
    <div className="space-y-2">
      <p className="text-xs leading-relaxed text-gray-600">
        {t('finances.statementsIntro')}
      </p>
      <div className="max-h-[min(32rem,65vh)] overflow-auto rounded-lg border border-gray-100">
        <table className="w-full min-w-[44rem] border-collapse text-xs">
          <caption className="sr-only">
            {t('finances.statementsCaption')} {t('finances.scroll')}
          </caption>
          <thead>
            <tr>
              <th scope="col" className={yearHead}>
                {t('finances.year')}
              </th>
              {(
                [
                  'assets',
                  'liabilities',
                  'equity',
                  'revenue',
                  'expenses',
                  'surplus',
                ] as const
              ).map(key => (
                <th
                  key={key}
                  scope="col"
                  className={cn(headCell, 'text-right')}
                >
                  {t(`finances.${key}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {statementGroups.map(group => (
              <StatementGroup
                key={group.era}
                era={group.era}
                label={eraLabel[group.era]}
                rows={group.rows}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatementGroup({
  era,
  label,
  rows,
}: {
  era: AccountingEra;
  label: string;
  rows: AnnualStatement[];
}) {
  return (
    <>
      <tr>
        <th
          colSpan={7}
          scope="colgroup"
          className={cn(
            'border-y border-gray-100 border-l-2 px-2 py-1.5 text-left text-[11px] font-semibold',
            eraAccent(era)
          )}
        >
          {label}
        </th>
      </tr>
      {rows.map(row => (
        <tr key={row.fiscalYear} className="group hover:bg-primary-50">
          <th scope="row" className={cn(yearCell, 'border-b border-gray-100')}>
            {row.fiscalYear}
          </th>
          <MoneyCell value={row.assets} label={formatPhp(row.assets)} />
          <MoneyCell
            value={row.liabilities}
            label={formatPhp(row.liabilities)}
          />
          <MoneyCell value={row.equity} label={formatPhp(row.equity)} />
          <MoneyCell value={row.revenue} label={formatPhp(row.revenue)} />
          <MoneyCell value={row.expenses} label={formatPhp(row.expenses)} />
          <MoneyCell
            value={row.surplusDeficit}
            label={formatPhp(row.surplusDeficit)}
          />
        </tr>
      ))}
    </>
  );
}

function OpinionsPanel({
  gapYears,
  selected,
  onSelect,
}: {
  gapYears: string;
  selected: AuditOpinionRecord | undefined;
  onSelect: (year: number) => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="space-y-2">
      <p className="text-xs leading-relaxed text-gray-600">
        {t('finances.opinionsIntro')}
        {gapYears ? ` ${t('finances.opinionsGap', { years: gapYears })}` : ''}
      </p>
      <div className="grid gap-3 lg:grid-cols-[11rem_minmax(0,1fr)]">
        <div
          className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible"
          role="listbox"
          aria-label={t('finances.opinionsTitle')}
        >
          {dossier.opinions.map(record => {
            const active = selected?.fiscalYear === record.fiscalYear;
            return (
              <button
                key={record.fiscalYear}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => onSelect(record.fiscalYear)}
                className={cn(
                  'flex shrink-0 items-center justify-between gap-2 border-l-2 px-2 py-1.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
                  active
                    ? 'border-primary-600 bg-primary-50 text-gray-950'
                    : 'border-transparent text-gray-700 hover:bg-gray-50'
                )}
              >
                <span className="font-semibold tabular-nums">
                  {record.fiscalYear}
                </span>
                <span className="rounded-full bg-white px-1.5 text-[11px] font-medium text-gray-500 ring-1 ring-gray-200">
                  {record.findings.length}
                </span>
              </button>
            );
          })}
        </div>
        {selected ? (
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-gray-950">
                FY {selected.fiscalYear}
              </h3>
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-xs font-semibold ring-1',
                  opinionClass(selected.opinion)
                )}
              >
                {selected.opinion}
              </span>
              {selected.rawOpinion !== selected.opinion ? (
                <span className="text-xs text-gray-500">
                  {selected.rawOpinion}
                </span>
              ) : null}
            </div>
            <div className="mt-2 max-h-[min(28rem,60vh)] space-y-3 overflow-y-auto pr-1">
              {selected.findings.length === 0 ? (
                <p className="text-sm text-gray-600">
                  {t('finances.notInExtract')}
                </p>
              ) : (
                selected.findings.map((finding, index) => (
                  <article
                    key={`${selected.fiscalYear}-${index}`}
                    className="border-l-2 border-primary-200 py-1 pl-3"
                  >
                    <p className="text-xs font-semibold text-primary-800">
                      {finding.category}
                    </p>
                    <p className="mt-1 text-sm leading-snug text-gray-800">
                      {finding.text}
                    </p>
                    <p className="mt-1 text-[11px] text-gray-500">
                      {finding.amount != null
                        ? `${t('finances.amountCited')}: ${formatPhp(finding.amount)}`
                        : null}
                      {finding.amount != null && finding.page != null
                        ? ' · '
                        : null}
                      {finding.page != null
                        ? t('finances.sourcePage', { page: finding.page })
                        : null}
                    </p>
                  </article>
                ))
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function BarangayPanel() {
  const { t } = useTranslation();
  const blank = t('finances.notInExtract');

  return (
    <div className="space-y-2">
      <p className="text-xs leading-relaxed text-gray-600">
        {t('finances.barangayIntro')}
      </p>
      <div className="max-h-[min(32rem,65vh)] overflow-auto rounded-lg border border-gray-100">
        <table className="w-full min-w-[48rem] border-collapse text-xs">
          <caption className="sr-only">
            {t('finances.barangayCaption')} {t('finances.scroll')}
          </caption>
          <thead>
            <tr>
              <th scope="col" className={yearHead}>
                {t('finances.year')}
              </th>
              <th scope="col" className={cn(headCell, 'text-left')}>
                {t('finances.reporting')}
              </th>
              {(
                [
                  'assets',
                  'liabilities',
                  'equity',
                  'revenue',
                  'expenses',
                  'surplus',
                ] as const
              ).map(key => (
                <th
                  key={key}
                  scope="col"
                  className={cn(headCell, 'text-right')}
                >
                  {t(`finances.${key}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {dossier.barangays.map(row => (
              <tr key={row.fiscalYear} className="group hover:bg-primary-50">
                <th
                  scope="row"
                  className={cn(yearCell, 'border-b border-gray-100')}
                >
                  {row.fiscalYear}
                </th>
                <td className="border-b border-gray-100 px-2 py-1.5 text-xs whitespace-nowrap text-gray-700">
                  {reportingLabel(row)}
                </td>
                <MoneyCell value={row.assets} label={blank} />
                <MoneyCell value={row.liabilities} label={blank} />
                <MoneyCell value={row.equity} label={blank} />
                <MoneyCell value={row.revenue} label={blank} />
                <MoneyCell value={row.expenses} label={blank} />
                <MoneyCell value={row.surplusDeficit} label={blank} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
