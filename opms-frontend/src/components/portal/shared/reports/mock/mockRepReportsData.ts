import type {
  PartyReportRow,
  CellMetric,
  MonthColumn,
  ProductGroupColumn,
} from "../types/projectionsAchievements.types";
import type {
  RepPerformanceRow,
  Rep3DProjectionMatrix,
  RepMonthProjectionRow,
} from "../types/repReports.types";
import {
  FINANCIAL_MONTHS,
  PRODUCT_GROUPS,
} from "./mockProjectionsAchievementsData";

export const UNIQUE_SALES_REPS = [
  { repId: "rep-rahul-sharma", repName: "Rahul Sharma" },
  { repId: "rep-vikram-singh", repName: "Vikram Singh" },
  { repId: "rep-priya-patel", repName: "Priya Patel" },
  { repId: "rep-amit-deshmukh", repName: "Amit Deshmukh" },
  { repId: "rep-suresh-nair", repName: "Suresh Nair" },
  { repId: "rep-karthik-reddy", repName: "Karthik Reddy" },
  { repId: "rep-anjali-mehta", repName: "Anjali Mehta" },
  { repId: "rep-ramesh-krishnan", repName: "Ramesh Krishnan" },
  { repId: "rep-venkat-rao", repName: "Venkat Rao" },
  { repId: "rep-pooja-dave", repName: "Pooja Dave" },
  { repId: "rep-bhavesh-shah", repName: "Bhavesh Shah" },
];

/**
 * Aggregates sales rep performance across all parties to guarantee exact 1-to-1 data consistency
 */
export function generateMockRepPerformanceData(
  partyRows: PartyReportRow[],
): RepPerformanceRow[] {
  const repMap: Record<string, RepPerformanceRow> = {};

  // Initialize for all known reps
  UNIQUE_SALES_REPS.forEach((r) => {
    const monthly: Record<string, CellMetric> = {};
    const productGroups: Record<string, CellMetric> = {};
    const monthlyProductGroups: Record<string, Record<string, CellMetric>> = {};

    FINANCIAL_MONTHS.forEach((m) => {
      monthly[m.key] = {
        quantity: 0,
        value: 0,
        projectedQuantity: 0,
        projectedValue: 0,
      };
      monthlyProductGroups[m.key] = {};
      PRODUCT_GROUPS.forEach((pg) => {
        monthlyProductGroups[m.key][pg.id] = {
          quantity: 0,
          value: 0,
          projectedQuantity: 0,
          projectedValue: 0,
        };
      });
    });

    PRODUCT_GROUPS.forEach((pg) => {
      productGroups[pg.id] = {
        quantity: 0,
        value: 0,
        projectedQuantity: 0,
        projectedValue: 0,
      };
    });

    repMap[r.repName] = {
      repId: r.repId,
      repName: r.repName,
      monthly,
      productGroups,
      monthlyProductGroups,
      totalQuantity: 0,
      totalValue: 0,
      projectedTotalQuantity: 0,
      projectedTotalValue: 0,
    };
  });

  // Aggregate across all parties
  partyRows.forEach((party) => {
    party.salesPersons.forEach((sp) => {
      let rep = repMap[sp.salesPersonName];
      if (!rep) {
        // Fallback create if unanticipated rep name
        const monthly: Record<string, CellMetric> = {};
        const productGroups: Record<string, CellMetric> = {};
        const monthlyProductGroups: Record<string, Record<string, CellMetric>> = {};
        FINANCIAL_MONTHS.forEach((m) => {
          monthly[m.key] = { quantity: 0, value: 0, projectedQuantity: 0, projectedValue: 0 };
          monthlyProductGroups[m.key] = {};
          PRODUCT_GROUPS.forEach((pg) => {
            monthlyProductGroups[m.key][pg.id] = { quantity: 0, value: 0, projectedQuantity: 0, projectedValue: 0 };
          });
        });
        PRODUCT_GROUPS.forEach((pg) => {
          productGroups[pg.id] = { quantity: 0, value: 0, projectedQuantity: 0, projectedValue: 0 };
        });
        rep = {
          repId: sp.salesPersonId,
          repName: sp.salesPersonName,
          monthly,
          productGroups,
          monthlyProductGroups,
          totalQuantity: 0,
          totalValue: 0,
          projectedTotalQuantity: 0,
          projectedTotalValue: 0,
        };
        repMap[sp.salesPersonName] = rep;
      }

      // Sum months
      FINANCIAL_MONTHS.forEach((m) => {
        const met = sp.monthly[m.key];
        if (met) {
          rep.monthly[m.key].quantity += met.quantity;
          rep.monthly[m.key].value += met.value;
          rep.monthly[m.key].projectedQuantity =
            (rep.monthly[m.key].projectedQuantity || 0) + (met.projectedQuantity || 0);
          rep.monthly[m.key].projectedValue =
            (rep.monthly[m.key].projectedValue || 0) + (met.projectedValue || 0);
        }

        // Sum monthly product groups
        PRODUCT_GROUPS.forEach((pg) => {
          const pgMet = sp.monthlyProductGroups?.[m.key]?.[pg.id];
          if (pgMet && rep.monthlyProductGroups?.[m.key]) {
            rep.monthlyProductGroups[m.key][pg.id].quantity += pgMet.quantity;
            rep.monthlyProductGroups[m.key][pg.id].value += pgMet.value;
            rep.monthlyProductGroups[m.key][pg.id].projectedQuantity =
              (rep.monthlyProductGroups[m.key][pg.id].projectedQuantity || 0) + (pgMet.projectedQuantity || 0);
            rep.monthlyProductGroups[m.key][pg.id].projectedValue =
              (rep.monthlyProductGroups[m.key][pg.id].projectedValue || 0) + (pgMet.projectedValue || 0);
          }
        });
      });

      // Sum annual product groups
      PRODUCT_GROUPS.forEach((pg) => {
        const pgMet = sp.productGroups[pg.id];
        if (pgMet) {
          rep.productGroups[pg.id].quantity += pgMet.quantity;
          rep.productGroups[pg.id].value += pgMet.value;
          rep.productGroups[pg.id].projectedQuantity =
            (rep.productGroups[pg.id].projectedQuantity || 0) + (pgMet.projectedQuantity || 0);
          rep.productGroups[pg.id].projectedValue =
            (rep.productGroups[pg.id].projectedValue || 0) + (pgMet.projectedValue || 0);
        }
      });

      rep.totalQuantity += sp.totalQuantity;
      rep.totalValue += sp.totalValue;
      rep.projectedTotalQuantity += sp.projectedTotalQuantity || 0;
      rep.projectedTotalValue += sp.projectedTotalValue || 0;
    });
  });

  return Object.values(repMap);
}

function pseudo(seed: number): number {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

const PRODUCT_GROUP_RATES: Record<string, number> = {
  "critical-care": 2400,
  anesthesia: 1850,
  cardiology: 3200,
  surgical: 850,
  respiratory: 1950,
  orthopedics: 4100,
  nephrology: 2800,
  consumables: 450,
};

/**
 * Generates 3D projection matrix per sales person (Rep × Month × Product Group)
 */
export function generateMockRepPlannerData(): Rep3DProjectionMatrix[] {
  return UNIQUE_SALES_REPS.map((rep, rIdx) => {
    const months: RepMonthProjectionRow[] = [];
    const annualProductGroups: Record<string, CellMetric> = {};

    PRODUCT_GROUPS.forEach((pg) => {
      annualProductGroups[pg.id] = { quantity: 0, value: 0 };
    });

    let annualQty = 0;
    let annualVal = 0;

    FINANCIAL_MONTHS.forEach((m, mIdx) => {
      const monthPgs: Record<string, CellMetric> = {};
      let monthQty = 0;
      let monthVal = 0;

      PRODUCT_GROUPS.forEach((pg, pgIdx) => {
        const seed = rIdx * 150 + mIdx * 12 + pgIdx + 3;
        const quarterWeight = 1.0 + (mIdx / 12) * 0.35;
        const baseQty = Math.round(
          (30 + pseudo(seed) * 60) * quarterWeight,
        );
        const rate = PRODUCT_GROUP_RATES[pg.id] || 1500;
        const val = baseQty * rate;

        monthPgs[pg.id] = {
          quantity: baseQty,
          value: val,
        };

        monthQty += baseQty;
        monthVal += val;

        annualProductGroups[pg.id].quantity += baseQty;
        annualProductGroups[pg.id].value += val;
      });

      months.push({
        monthKey: m.key,
        monthLabel: m.label,
        quarter: m.quarter,
        productGroups: monthPgs,
        totalQuantity: monthQty,
        totalValue: monthVal,
      });

      annualQty += monthQty;
      annualVal += monthVal;
    });

    return {
      repId: rep.repId,
      repName: rep.repName,
      months,
      annualTotal: {
        productGroups: annualProductGroups,
        totalQuantity: annualQty,
        totalValue: annualVal,
      },
    };
  });
}
