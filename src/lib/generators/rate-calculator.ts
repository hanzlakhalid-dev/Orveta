import { clampNum } from "./safe-number";

export interface RateFormState {
  currency: string;
  desiredAnnualIncome: number;
  annualExpenses: number;
  workWeeksPerYear: number;
  hoursPerWeek: number;
  billablePercentage: number;
  profitMargin: number;
  projectHours: number;
  clientName: string;
  projectName: string;
}

export const defaultRateForm: RateFormState = {
  currency: "USD",
  desiredAnnualIncome: 75000,
  annualExpenses: 8000,
  workWeeksPerYear: 48,
  hoursPerWeek: 35,
  billablePercentage: 70,
  profitMargin: 15,
  projectHours: 20,
  clientName: "",
  projectName: "",
};

export interface RateResults {
  totalWorkingHours: number;
  billableHours: number;
  baseIncomeNeeded: number;
  incomeWithMargin: number;
  hourlyRate: number;
  hoursPerDay: number;
  dayRate: number;
  weeklyRate: number;
  projectQuote: number;
}

export function calculateRate(form: RateFormState): RateResults {
  // A year has 52 weeks and a week has 168 hours; larger typed values are limited to those.
  const workWeeks = clampNum(form.workWeeksPerYear, 0, 52);
  const hoursPerWeek = clampNum(form.hoursPerWeek, 0, 168);
  const totalWorkingHours = workWeeks * hoursPerWeek;
  const billableHours = totalWorkingHours * (clampNum(form.billablePercentage, 0, 100) / 100);
  const baseIncomeNeeded = clampNum(form.desiredAnnualIncome, 0, 1e12) + clampNum(form.annualExpenses, 0, 1e12);
  const incomeWithMargin = baseIncomeNeeded * (1 + clampNum(form.profitMargin, 0, 1000) / 100);

  const hourlyRate = billableHours > 0 ? incomeWithMargin / billableHours : 0;
  const hoursPerDay = hoursPerWeek > 0 ? hoursPerWeek / 5 : 8;
  const dayRate = hourlyRate * hoursPerDay;
  const weeklyRate = hourlyRate * hoursPerWeek;
  const projectQuote = hourlyRate * clampNum(form.projectHours, 0, 1e6);

  return {
    totalWorkingHours,
    billableHours,
    baseIncomeNeeded,
    incomeWithMargin,
    hourlyRate,
    hoursPerDay,
    dayRate,
    weeklyRate,
    projectQuote,
  };
}
