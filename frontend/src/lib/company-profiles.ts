import type { CalculationDefaults, CompanyRates, CompanySize } from "./types";

export const sizes = ["small", "medium", "large"] as const;
export type Profiles = CalculationDefaults["company_size_profiles"];

export function profileRates(profile: Profiles[CompanySize]): CompanyRates {
  return {
    adminPerHour: profile.admin_per_hour,
    workersCompPerHour: profile.workers_comp_per_hour,
    medicalMonthly: profile.medical_monthly,
    matchLimitPercent: profile.match_limit_percentage,
  };
}

export function companyRates(rates: CompanyRates): CompanyRates {
  const { adminPerHour, workersCompPerHour, medicalMonthly, matchLimitPercent } = rates;
  return { adminPerHour, workersCompPerHour, medicalMonthly, matchLimitPercent };
}

export function sameRates(a: CompanyRates, b: CompanyRates) {
  return a.adminPerHour === b.adminPerHour && a.workersCompPerHour === b.workersCompPerHour
    && a.medicalMonthly === b.medicalMonthly && a.matchLimitPercent === b.matchLimitPercent;
}

function storageKey(size: CompanySize) {
  return `salaryEval.companyRates.v1.${size}`;
}

export function loadRates(size: CompanySize, defaults: CompanyRates) {
  try {
    const raw = localStorage.getItem(storageKey(size));
    if (raw) {
      const rates = companyRates(JSON.parse(raw));
      if (Object.values(rates).every((rate) => Number.isFinite(rate) && rate >= 0)
          && rates.matchLimitPercent <= 100) return rates;
    }
  } catch {
    // Storage may be disabled, or a saved entry may be malformed.
  }
  return defaults;
}

export function saveRates(size: CompanySize, rates: CompanyRates, defaults: CompanyRates) {
  try {
    if (sameRates(rates, defaults)) localStorage.removeItem(storageKey(size));
    else localStorage.setItem(storageKey(size), JSON.stringify(companyRates(rates)));
    return true;
  } catch {
    return false;
  }
}
