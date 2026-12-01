import { clampNum } from "./safe-number";

export interface LeaseInput {
  squareFootage: number;
  baseRentPerSqft: number;
  nnnPerSqft: number;
  baseEscalationPercent: number;
  nnnEscalationPercent: number;
  leaseTermYears: number;
}

export const defaultLeaseInput: LeaseInput = {
  squareFootage: 2500,
  baseRentPerSqft: 28,
  nnnPerSqft: 9,
  baseEscalationPercent: 3,
  nnnEscalationPercent: 2,
  leaseTermYears: 5,
};

export interface LeaseYearRow {
  year: number;
  baseRentPerSqft: number;
  nnnPerSqft: number;
  totalPerSqft: number;
  annualTotal: number;
  monthlyTotal: number;
}

/** Builds a year-by-year rent roll, applying compounding annual escalation to base rent and NNN separately. */
export function buildRentRoll(input: LeaseInput): LeaseYearRow[] {
  // Limited to 50 years: a typed value such as 2,000,000 would otherwise build millions of rows.
  const years = Math.round(clampNum(input.leaseTermYears, 1, 50));
  const baseEscalation = clampNum(input.baseEscalationPercent, -20, 100);
  const nnnEscalation = clampNum(input.nnnEscalationPercent, -20, 100);
  const baseRent = clampNum(input.baseRentPerSqft, 0, 1e6);
  const nnnRent = clampNum(input.nnnPerSqft, 0, 1e6);
  const squareFootage = clampNum(input.squareFootage, 0, 1e9);
  const rows: LeaseYearRow[] = [];

  for (let year = 1; year <= years; year++) {
    const baseFactor = Math.pow(1 + baseEscalation / 100, year - 1);
    const nnnFactor = Math.pow(1 + nnnEscalation / 100, year - 1);

    const baseRentPerSqft = baseRent * baseFactor;
    const nnnPerSqft = nnnRent * nnnFactor;
    const totalPerSqft = baseRentPerSqft + nnnPerSqft;
    const annualTotal = totalPerSqft * squareFootage;
    const monthlyTotal = annualTotal / 12;

    rows.push({ year, baseRentPerSqft, nnnPerSqft, totalPerSqft, annualTotal, monthlyTotal });
  }

  return rows;
}
