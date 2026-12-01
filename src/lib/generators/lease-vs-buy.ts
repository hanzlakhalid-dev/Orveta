import { clampNum } from "./safe-number";

export interface LeaseVsBuyInput {
  equipmentCost: number;
  usefulLifeYears: number;
  taxRatePercent: number;
  monthlyLeasePayment: number;
  analysisPeriodYears: number;
  discountRatePercent: number;
  /** Expected resale value at the end of the analysis period, after any tax. 0 = no resale value. */
  resaleValue: number;
}

export const defaultLeaseVsBuyInput: LeaseVsBuyInput = {
  equipmentCost: 120000,
  usefulLifeYears: 5,
  taxRatePercent: 25,
  monthlyLeasePayment: 2400,
  analysisPeriodYears: 5,
  discountRatePercent: 8,
  resaleValue: 0,
};

export interface YearRow {
  year: number;
  buyCashFlow: number;
  buyCumulative: number;
  leaseCashFlow: number;
  leaseCumulative: number;
}

export interface LeaseVsBuyResult {
  rows: YearRow[];
  buyNpv: number;
  leaseNpv: number;
  cheaperOption: "buy" | "lease" | "tie";
  npvDifference: number;
}

export function calculateLeaseVsBuy(rawInput: LeaseVsBuyInput): LeaseVsBuyResult {
  // Typed values are kept inside sensible ranges (for example, a discount rate of -100% would divide by zero).
  const input: LeaseVsBuyInput = {
    ...rawInput,
    equipmentCost: clampNum(rawInput.equipmentCost, 0, 1e12),
    monthlyLeasePayment: clampNum(rawInput.monthlyLeasePayment, 0, 1e12),
    resaleValue: clampNum(rawInput.resaleValue, 0, 1e12),
    usefulLifeYears: clampNum(rawInput.usefulLifeYears, 0, 100),
    taxRatePercent: clampNum(rawInput.taxRatePercent, 0, 100),
    discountRatePercent: clampNum(rawInput.discountRatePercent, 0, 100),
    analysisPeriodYears: clampNum(rawInput.analysisPeriodYears, 1, 50),
  };
  const years = Math.max(Math.round(input.analysisPeriodYears), 1);
  const annualDepreciation = input.usefulLifeYears > 0 ? input.equipmentCost / input.usefulLifeYears : 0;
  const depreciationTaxShield = annualDepreciation * (input.taxRatePercent / 100);
  const annualLease = input.monthlyLeasePayment * 12;
  const leaseTaxShield = annualLease * (input.taxRatePercent / 100);
  const afterTaxLeaseCost = annualLease - leaseTaxShield;
  const discountRate = input.discountRatePercent / 100;

  const rows: YearRow[] = [];
  let buyCumulative = -input.equipmentCost;
  let leaseCumulative = 0;
  let buyNpv = -input.equipmentCost;
  let leaseNpv = 0;

  rows.push({ year: 0, buyCashFlow: -input.equipmentCost, buyCumulative, leaseCashFlow: 0, leaseCumulative });

  for (let year = 1; year <= years; year++) {
    const resale = year === years ? Math.max(input.resaleValue || 0, 0) : 0;
    const buyCashFlow = (year <= input.usefulLifeYears ? depreciationTaxShield : 0) + resale;
    const leaseCashFlow = -afterTaxLeaseCost;

    buyCumulative += buyCashFlow;
    leaseCumulative += leaseCashFlow;

    const discountFactor = Math.pow(1 + discountRate, year);
    buyNpv += buyCashFlow / discountFactor;
    leaseNpv += leaseCashFlow / discountFactor;

    rows.push({ year, buyCashFlow, buyCumulative, leaseCashFlow, leaseCumulative });
  }

  const npvDifference = buyNpv - leaseNpv;
  const cheaperOption = Math.abs(npvDifference) < 1 ? "tie" : npvDifference > 0 ? "buy" : "lease";

  return { rows, buyNpv, leaseNpv, cheaperOption, npvDifference };
}
