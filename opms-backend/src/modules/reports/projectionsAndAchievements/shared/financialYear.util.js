/**
 * @fileoverview Financial Year & Month mapping utilities for Projections & Achievements reports.
 */

const FINANCIAL_MONTHS = [
  { key: 'apr', label: 'Apr', monthNumber: 4, quarter: 'Q1' },
  { key: 'may', label: 'May', monthNumber: 5, quarter: 'Q1' },
  { key: 'jun', label: 'Jun', monthNumber: 6, quarter: 'Q1' },
  { key: 'jul', label: 'Jul', monthNumber: 7, quarter: 'Q2' },
  { key: 'aug', label: 'Aug', monthNumber: 8, quarter: 'Q2' },
  { key: 'sep', label: 'Sep', monthNumber: 9, quarter: 'Q2' },
  { key: 'oct', label: 'Oct', monthNumber: 10, quarter: 'Q3' },
  { key: 'nov', label: 'Nov', monthNumber: 11, quarter: 'Q3' },
  { key: 'dec', label: 'Dec', monthNumber: 12, quarter: 'Q3' },
  { key: 'jan', label: 'Jan', monthNumber: 1, quarter: 'Q4' },
  { key: 'feb', label: 'Feb', monthNumber: 2, quarter: 'Q4' },
  { key: 'mar', label: 'Mar', monthNumber: 3, quarter: 'Q4' },
];

const DEFAULT_PRODUCT_GROUPS = [
  { id: 'critical-care', label: 'Critical Care', shortLabel: 'CC' },
  { id: 'anesthesia', label: 'Anesthesia', shortLabel: 'ANES' },
  { id: 'cardiology', label: 'Cardiology', shortLabel: 'CARD' },
  { id: 'surgical', label: 'Surgical', shortLabel: 'SURG' },
  { id: 'respiratory', label: 'Respiratory', shortLabel: 'RESP' },
  { id: 'orthopedics', label: 'Orthopedics', shortLabel: 'ORTHO' },
  { id: 'nephrology', label: 'Nephrology', shortLabel: 'NEPH' },
  { id: 'consumables', label: 'Consumables', shortLabel: 'CONS' },
];

/**
 * Returns current Indian Financial Year string, e.g. "2025-2026".
 * Indian FY starts April 1st and ends March 31st.
 */
function getCurrentFinancialYear(now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth(); // 0-based: Jan=0, Feb=1, Mar=2, Apr=3...
  if (month >= 3) {
    return `${year}-${year + 1}`;
  }
  return `${year - 1}-${year}`;
}

/**
 * Parses financial year string like "2025-2026" into start Date and end Date.
 */
function parseFinancialYear(fyString) {
  const cleanFy = (fyString && String(fyString).trim()) || getCurrentFinancialYear();
  const match = cleanFy.match(/^(\d{4})-(\d{4})$/);

  let startYear = new Date().getFullYear();
  let endYear = startYear + 1;

  if (match) {
    startYear = parseInt(match[1], 10);
    endYear = parseInt(match[2], 10);
  }

  const startDate = new Date(Date.UTC(startYear, 3, 1, 0, 0, 0, 0)); // April 1st UTC
  const endDate = new Date(Date.UTC(endYear, 2, 31, 23, 59, 59, 999)); // March 31st UTC

  return {
    financialYear: `${startYear}-${endYear}`,
    startYear,
    endYear,
    startDate,
    endDate,
  };
}

/**
 * Returns month key 'apr'..'mar' from date
 */
function getMonthKeyFromDate(date) {
  const d = new Date(date);
  const m = d.getUTCMonth() + 1; // 1-12 (UTC-aligned with parseFinancialYear)
  const found = FINANCIAL_MONTHS.find((fm) => fm.monthNumber === m);
  return found ? found.key : 'apr';
}

/**
 * Returns current month key e.g. 'nov'
 */
function getCurrentMonthKey() {
  const now = new Date();
  const m = now.getMonth() + 1;
  const found = FINANCIAL_MONTHS.find((fm) => fm.monthNumber === m);
  return found ? found.key : 'nov';
}

module.exports = {
  FINANCIAL_MONTHS,
  DEFAULT_PRODUCT_GROUPS,
  getCurrentFinancialYear,
  parseFinancialYear,
  getMonthKeyFromDate,
  getCurrentMonthKey,
};
