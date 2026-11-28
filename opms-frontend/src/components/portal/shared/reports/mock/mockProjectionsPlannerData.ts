import type {
  CellMetric,
  MonthColumn,
  ProductGroupColumn,
} from "../types/projectionsAchievements.types";
import type {
  Party3DProjectionMatrix,
  PartyMonthProjectionRow,
} from "../types/projectionsPlanner.types";
import {
  FINANCIAL_MONTHS,
  PRODUCT_GROUPS,
} from "./mockProjectionsAchievementsData";

const PLANNER_PARTIES = [
  { partyId: "p1", partyName: "Apollo Hospitals Enterprise Ltd.", city: "New Delhi" },
  { partyId: "p2", partyName: "Fortis Healthcare Multi-Speciality", city: "Mumbai" },
  { partyId: "p3", partyName: "Max Super Speciality Hospital", city: "New Delhi" },
  { partyId: "p4", partyName: "Manipal Hospital Dwarka", city: "Bengaluru" },
  { partyId: "p5", partyName: "Medanta - The Medicity", city: "Gurugram" },
  { partyId: "p6", partyName: "Sir Ganga Ram Hospital", city: "New Delhi" },
  { partyId: "p7", partyName: "Kokilaben Dhirubhai Ambani Hospital", city: "Mumbai" },
  { partyId: "p8", partyName: "Ruby Hall Clinic Pune", city: "Pune" },
  { partyId: "p9", partyName: "Apollo Hospitals Greams Road", city: "Chennai" },
  { partyId: "p10", partyName: "KIMS Hospitals Secunderabad", city: "Hyderabad" },
  { partyId: "p11", partyName: "Sterling Hospitals", city: "Ahmedabad" },
  { partyId: "p12", partyName: "Care Hospitals Banjara Hills", city: "Hyderabad" },
  { partyId: "p13", partyName: "Narayana Institute of Cardiac Sciences", city: "Bengaluru" },
  { partyId: "p14", partyName: "Zydus Hospital", city: "Ahmedabad" },
  { partyId: "p15", partyName: "Lilavati Hospital and Research Centre", city: "Mumbai" },
];

function pseudoRandom(seed: number): number {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

// Average unit rate per product group (INR)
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

export function generateMockPlannerData(): Party3DProjectionMatrix[] {
  return PLANNER_PARTIES.map((party, pIdx) => {
    const months: PartyMonthProjectionRow[] = [];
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
        const seed = pIdx * 100 + mIdx * 10 + pgIdx + 1;
        // Seasonality factor: Q4 typically higher than Q1
        const quarterWeight = 1.0 + (mIdx / 12) * 0.35;
        const baseQty = Math.round(
          (20 + pseudoRandom(seed) * 45) * quarterWeight,
        );
        const rate = PRODUCT_GROUP_RATES[pg.id] || 1500;
        const val = baseQty * rate;

        monthPgs[pg.id] = {
          quantity: baseQty,
          value: val,
        };

        monthQty += baseQty;
        monthVal += val;

        // Accumulate annual product group total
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
      partyId: party.partyId,
      partyName: party.partyName,
      city: party.city,
      months,
      annualTotal: {
        productGroups: annualProductGroups,
        totalQuantity: annualQty,
        totalValue: annualVal,
      },
    };
  });
}
