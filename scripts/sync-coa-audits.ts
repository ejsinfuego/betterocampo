/**
 * Fetches Ocampo's COA dossier from BetterGov.ph and writes
 * src/data/coa-ocampo.json. Run with `npm run sync:audits`.
 * The production build does not call the network.
 */

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API_URL =
  'https://audits.bettergov.ph/api/v1/lgus/mun-ocampo-camarines-sur';
const SOURCE_URL = 'https://audits.bettergov.ph/lgu/mun-ocampo-camarines-sur';
const SLUG = 'mun-ocampo-camarines-sur';
const POPULATION_YEAR = 2024;

type AccountingEra = 'NGAS' | 'PPSAS' | 'IPSAS';

const outputPath = join(
  dirname(fileURLToPath(import.meta.url)),
  '../src/data/coa-ocampo.json'
);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(message: string): never {
  throw new Error(`COA sync: ${message}`);
}

function requiredString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== 'string' || value.trim() === '') {
    fail(`expected a string at ${key}`);
  }
  return value;
}

function requiredNumber(record: Record<string, unknown>, key: string): number {
  const value = record[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    fail(`expected a finite number at ${key}`);
  }
  return value;
}

function optionalNumber(
  record: Record<string, unknown>,
  key: string
): number | null {
  const value = record[key];
  if (value == null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    fail(`expected a finite number or null at ${key}`);
  }
  return value;
}

function requiredArray(
  record: Record<string, unknown>,
  key: string
): unknown[] {
  const value = record[key];
  if (!Array.isArray(value)) fail(`expected an array at ${key}`);
  return value;
}

function perCapita(amount: number, population: number): number {
  return Math.round((amount / population) * 100) / 100;
}

function accountingEra(value: string): AccountingEra {
  if (value === 'NGAS' || value === 'PPSAS' || value === 'IPSAS') return value;
  fail(`unknown accounting standard "${value}"`);
}

function byYearDesc<T extends { fiscalYear: number }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => b.fiscalYear - a.fiscalYear);
}

function uniqueYears(years: number[], label: string) {
  const seen = new Set<number>();
  for (const year of years) {
    if (seen.has(year)) fail(`duplicate ${label} fiscal year ${year}`);
    seen.add(year);
  }
}

async function fetchPayload(): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(API_URL, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'request failed';
    fail(message);
  }

  if (!response.ok) {
    fail(`API responded with HTTP ${response.status}`);
  }

  const payload: unknown = await response.json();
  if (
    !isRecord(payload) ||
    !isRecord(payload.data) ||
    !isRecord(payload.meta)
  ) {
    fail('response is missing meta or data');
  }
  return payload;
}

function normalize(payload: Record<string, unknown>) {
  const apiMeta = payload.meta as Record<string, unknown>;
  const data = payload.data as Record<string, unknown>;
  if (!isRecord(data.profile)) fail('response is missing data.profile');

  const profile = data.profile;
  const slug = requiredString(profile, 'slug');
  if (slug !== SLUG) fail(`unexpected slug "${slug}"`);
  if (requiredString(apiMeta, 'slug') !== SLUG) {
    fail('meta.slug does not match the Ocampo record');
  }

  const population = requiredNumber(profile, 'pop2024');
  if (population <= 0) fail('pop2024 must be greater than zero');

  const timeline = requiredArray(data, 'timeline_financials');
  if (timeline.length === 0) fail('timeline_financials is empty');

  const statements = timeline.map(item => {
    if (!isRecord(item)) fail('timeline row is not an object');
    const assets = requiredNumber(item, 'assets');
    const liabilities = requiredNumber(item, 'liabilities');
    const equity = requiredNumber(item, 'equity');
    const revenue = requiredNumber(item, 'revenue');
    const expenses = requiredNumber(item, 'expenses');
    const surplusDeficit = requiredNumber(item, 'surplus');
    return {
      fiscalYear: requiredNumber(item, 'fy'),
      accountingEra: accountingEra(requiredString(item, 'std')),
      assets,
      liabilities,
      equity,
      revenue,
      expenses,
      surplusDeficit,
      assetsPerCapita: perCapita(assets, population),
      liabilitiesPerCapita: perCapita(liabilities, population),
      equityPerCapita: perCapita(equity, population),
      revenuePerCapita: perCapita(revenue, population),
      expensesPerCapita: perCapita(expenses, population),
      surplusPerCapita: perCapita(surplusDeficit, population),
    };
  });
  uniqueYears(
    statements.map(row => row.fiscalYear),
    'statement'
  );

  const opinionRows = requiredArray(data, 'audit_opinions');
  const opinions = opinionRows.map(item => {
    if (!isRecord(item)) fail('audit opinion row is not an object');
    const findings = requiredArray(item, 'findings').map(finding => {
      if (!isRecord(finding)) fail('audit finding is not an object');
      return {
        category: requiredString(finding, 'cat'),
        text: requiredString(finding, 'text'),
        amount: optionalNumber(finding, 'amt'),
        page: optionalNumber(finding, 'pg'),
      };
    });
    return {
      fiscalYear: requiredNumber(item, 'fy'),
      opinion: requiredString(item, 'opinion'),
      rawOpinion: requiredString(item, 'rawOpinion'),
      sourceFile: requiredString(item, 'sourceFile'),
      sourcePage: requiredNumber(item, 'sourcePage'),
      findings,
    };
  });
  uniqueYears(
    opinions.map(row => row.fiscalYear),
    'opinion'
  );

  const barangayRows = requiredArray(data, 'barangay_aggregates');
  const barangays = barangayRows.map(item => {
    if (!isRecord(item)) fail('barangay aggregate row is not an object');
    return {
      fiscalYear: requiredNumber(item, 'fy'),
      reportingBarangayCount: requiredNumber(item, 'withFs'),
      totalBarangays: optionalNumber(item, 'totalBrgys'),
      assets: optionalNumber(item, 'assets'),
      liabilities: optionalNumber(item, 'liabilities'),
      equity: optionalNumber(item, 'equity'),
      revenue: optionalNumber(item, 'revenue'),
      expenses: optionalNumber(item, 'expenses'),
      surplusDeficit: optionalNumber(item, 'surplus'),
    };
  });
  uniqueYears(
    barangays.map(row => row.fiscalYear),
    'barangay'
  );

  return {
    meta: {
      slug,
      lguName: requiredString(profile, 'name'),
      province: requiredString(profile, 'province'),
      region: requiredString(profile, 'region'),
      psgc: requiredString(profile, 'psgc'),
      incomeClass: requiredString(profile, 'incomeClass'),
      population,
      populationYear: POPULATION_YEAR,
      sourceUrl: SOURCE_URL,
      apiUrl: API_URL,
      fetchedAt: new Date().toISOString(),
      disclaimer: requiredString(apiMeta, 'disclaimer'),
      inspectedYear: requiredNumber(apiMeta, 'inspected_year'),
    },
    statements: byYearDesc(statements),
    opinions: byYearDesc(opinions),
    barangays: byYearDesc(barangays),
  };
}

async function main() {
  const payload = await fetchPayload();
  const dossier = normalize(payload);
  writeFileSync(outputPath, `${JSON.stringify(dossier, null, 2)}\n`, 'utf8');
  console.log(
    `Wrote ${dossier.statements.length} statements, ${dossier.opinions.length} opinions, and ${dossier.barangays.length} barangay years to ${outputPath}`
  );
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
