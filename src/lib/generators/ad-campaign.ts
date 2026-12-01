import { clampNum } from "./safe-number";

export interface CampaignInput {
  adSpend: number;
  impressions: number;
  ctr: number;
  conversionRate: number;
  aov: number;
}

export const defaultCampaignInput: CampaignInput = {
  adSpend: 1000,
  impressions: 250000,
  ctr: 1.2,
  conversionRate: 2.5,
  aov: 65,
};

export interface CampaignResults {
  cpm: number;
  clicks: number;
  cpc: number;
  conversions: number;
  cpa: number;
  revenue: number;
  roas: number;
  roiPercent: number;
}

export function calculateCampaign(input: CampaignInput): CampaignResults {
  const adSpend = clampNum(input.adSpend, 0, 1e12);
  const impressions = clampNum(input.impressions, 0, 1e13);
  const ctr = clampNum(input.ctr, 0, 100);
  const conversionRate = clampNum(input.conversionRate, 0, 100);
  const aov = clampNum(input.aov, 0, 1e9);

  const cpm = impressions > 0 ? (adSpend / impressions) * 1000 : 0;
  const clicks = impressions * (ctr / 100);
  const cpc = clicks > 0 ? adSpend / clicks : 0;
  const conversions = clicks * (conversionRate / 100);
  const cpa = conversions > 0 ? adSpend / conversions : 0;
  const revenue = conversions * aov;
  const roas = adSpend > 0 ? revenue / adSpend : 0;
  const roiPercent = adSpend > 0 ? ((revenue - adSpend) / adSpend) * 100 : 0;

  return { cpm, clicks, cpc, conversions, cpa, revenue, roas, roiPercent };
}
