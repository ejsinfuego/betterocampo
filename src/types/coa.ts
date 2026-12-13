export type AccountingEra = 'NGAS' | 'PPSAS' | 'IPSAS';

export interface OcampoCoaMeta {
  slug: string;
  lguName: string;
  province: string;
  region: string;
  psgc: string;
  incomeClass: string;
  /** PSA population published with this BetterGov.ph profile. */
  population: number;
  populationYear: number;
  sourceUrl: string;
  apiUrl: string;
  fetchedAt: string;
  disclaimer: string;
  inspectedYear: number;
}

export interface AnnualStatement {
  fiscalYear: number;
  accountingEra: AccountingEra;
  assets: number;
  liabilities: number;
  equity: number;
  revenue: number;
  expenses: number;
  surplusDeficit: number;
  assetsPerCapita: number;
  liabilitiesPerCapita: number;
  equityPerCapita: number;
  revenuePerCapita: number;
  expensesPerCapita: number;
  surplusPerCapita: number;
}

export interface AuditFinding {
  category: string;
  text: string;
  amount: number | null;
  page: number | null;
}

export interface AuditOpinionRecord {
  fiscalYear: number;
  opinion: string;
  rawOpinion: string;
  sourceFile: string;
  sourcePage: number;
  findings: AuditFinding[];
}

export interface BarangayAggregateRecord {
  fiscalYear: number;
  reportingBarangayCount: number;
  totalBarangays: number | null;
  assets: number | null;
  liabilities: number | null;
  equity: number | null;
  revenue: number | null;
  expenses: number | null;
  surplusDeficit: number | null;
}

export interface OcampoCoaDossier {
  meta: OcampoCoaMeta;
  statements: AnnualStatement[];
  opinions: AuditOpinionRecord[];
  barangays: BarangayAggregateRecord[];
}
