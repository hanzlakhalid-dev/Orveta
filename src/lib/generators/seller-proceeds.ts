import { clampNum } from "./safe-number";

export interface SellerProceedsInput {
  salePrice: number;
  mortgagePayoff: number;
  agentCommissionPercent: number;
  transferTaxPercent: number;
  titleAndEscrowFees: number;
  sellerConcessions: number;
  repairCredits: number;
}

export const defaultSellerProceedsInput: SellerProceedsInput = {
  salePrice: 450000,
  mortgagePayoff: 210000,
  agentCommissionPercent: 5.5,
  transferTaxPercent: 0.5,
  titleAndEscrowFees: 2500,
  sellerConcessions: 3000,
  repairCredits: 1500,
};

export interface DeductionLine {
  label: string;
  amount: number;
}

export interface SellerProceedsResult {
  deductions: DeductionLine[];
  totalDeductions: number;
  netProceeds: number;
}

export function calculateSellerProceeds(rawInput: SellerProceedsInput): SellerProceedsResult {
  const money = (v: number) => clampNum(v, 0, 1e12);
  const percent = (v: number) => clampNum(v, 0, 100);
  const input: SellerProceedsInput = {
    ...rawInput,
    salePrice: money(rawInput.salePrice),
    mortgagePayoff: money(rawInput.mortgagePayoff),
    agentCommissionPercent: percent(rawInput.agentCommissionPercent),
    transferTaxPercent: percent(rawInput.transferTaxPercent),
    titleAndEscrowFees: money(rawInput.titleAndEscrowFees),
    sellerConcessions: money(rawInput.sellerConcessions),
    repairCredits: money(rawInput.repairCredits),
  };
  const commissionAmount = input.salePrice * (input.agentCommissionPercent / 100);
  const transferTaxAmount = input.salePrice * (input.transferTaxPercent / 100);

  const deductions: DeductionLine[] = [
    { label: "Mortgage payoff", amount: input.mortgagePayoff },
    { label: `Agent commission (${input.agentCommissionPercent}%)`, amount: commissionAmount },
    { label: `Transfer tax (${input.transferTaxPercent}%)`, amount: transferTaxAmount },
    { label: "Title & escrow fees", amount: input.titleAndEscrowFees },
    { label: "Seller concessions to buyer", amount: input.sellerConcessions },
    { label: "Repair credits", amount: input.repairCredits },
  ];

  const totalDeductions = deductions.reduce((sum, d) => sum + d.amount, 0);
  const netProceeds = input.salePrice - totalDeductions;

  return { deductions, totalDeductions, netProceeds };
}
