import type {
  PartyReportRow,
  MonthColumn,
  ProductGroupColumn,
  CellMetric,
  SalesRepSalesData,
} from "../types/projectionsAchievements.types";

export const FINANCIAL_MONTHS: readonly MonthColumn[] = [
  { key: "apr", label: "Apr", quarter: "Q1" },
  { key: "may", label: "May", quarter: "Q1" },
  { key: "jun", label: "Jun", quarter: "Q1" },
  { key: "jul", label: "Jul", quarter: "Q2" },
  { key: "aug", label: "Aug", quarter: "Q2" },
  { key: "sep", label: "Sep", quarter: "Q2" },
  { key: "oct", label: "Oct", quarter: "Q3" },
  { key: "nov", label: "Nov", quarter: "Q3" },
  { key: "dec", label: "Dec", quarter: "Q3" },
  { key: "jan", label: "Jan", quarter: "Q4" },
  { key: "feb", label: "Feb", quarter: "Q4" },
  { key: "mar", label: "Mar", quarter: "Q4" },
];

export const PRODUCT_GROUPS: readonly ProductGroupColumn[] = [
  { id: "critical-care", label: "Critical Care", shortLabel: "Crit Care" },
  { id: "anesthesia", label: "Anesthesia", shortLabel: "Anesth" },
  { id: "cardiology", label: "Cardiology", shortLabel: "Cardio" },
  { id: "surgical", label: "Surgical Disposables", shortLabel: "Surgical" },
  { id: "respiratory", label: "Respiratory Care", shortLabel: "Resp Care" },
  { id: "orthopedics", label: "Orthopedics & Implants", shortLabel: "Ortho" },
  { id: "nephrology", label: "Nephrology & Dialysis", shortLabel: "Nephro" },
  { id: "consumables", label: "General Consumables", shortLabel: "Consumable" },
];

export function getCurrentMonthKey(): string {
  const monthIndex = new Date().getMonth(); // 0 = Jan, 10 = Nov, etc.
  const MONTH_MAP: Record<number, string> = {
    0: "jan",
    1: "feb",
    2: "mar",
    3: "apr",
    4: "may",
    5: "jun",
    6: "jul",
    7: "aug",
    8: "sep",
    9: "oct",
    10: "nov",
    11: "dec",
  };
  return MONTH_MAP[monthIndex] || "nov";
}

const RAW_PARTIES = [
  {
    partyId: "p1",
    partyName: "Apollo Hospitals Enterprise Ltd.",
    city: "New Delhi",
    reps: ["Rahul Sharma", "Vikram Singh"],
  },
  {
    partyId: "p2",
    partyName: "Fortis Healthcare Multi-Speciality",
    city: "Mumbai",
    reps: ["Priya Patel", "Amit Deshmukh"],
  },
  {
    partyId: "p3",
    partyName: "Max Super Speciality Hospital",
    city: "New Delhi",
    reps: ["Rahul Sharma"],
  },
  {
    partyId: "p4",
    partyName: "Manipal Hospital Dwarka",
    city: "Bengaluru",
    reps: ["Suresh Nair", "Karthik Reddy"],
  },
  {
    partyId: "p5",
    partyName: "Medanta - The Medicity",
    city: "Gurugram",
    reps: ["Vikram Singh", "Anjali Mehta"],
  },
  {
    partyId: "p6",
    partyName: "Sir Ganga Ram Hospital",
    city: "New Delhi",
    reps: ["Anjali Mehta"],
  },
  {
    partyId: "p7",
    partyName: "Kokilaben Dhirubhai Ambani Hospital",
    city: "Mumbai",
    reps: ["Priya Patel"],
  },
  {
    partyId: "p8",
    partyName: "Ruby Hall Clinic Pune",
    city: "Pune",
    reps: ["Amit Deshmukh"],
  },
  {
    partyId: "p9",
    partyName: "Apollo Hospitals Greams Road",
    city: "Chennai",
    reps: ["Karthik Reddy", "Ramesh Krishnan"],
  },
  {
    partyId: "p10",
    partyName: "KIMS Hospitals Secunderabad",
    city: "Hyderabad",
    reps: ["Karthik Reddy", "Venkat Rao"],
  },
  {
    partyId: "p11",
    partyName: "Sterling Hospitals",
    city: "Ahmedabad",
    reps: ["Pooja Dave"],
  },
  {
    partyId: "p12",
    partyName: "Care Hospitals Banjara Hills",
    city: "Hyderabad",
    reps: ["Venkat Rao"],
  },
  {
    partyId: "p13",
    partyName: "Narayana Institute of Cardiac Sciences",
    city: "Bengaluru",
    reps: ["Suresh Nair"],
  },
  {
    partyId: "p14",
    partyName: "Zydus Hospital",
    city: "Ahmedabad",
    reps: ["Pooja Dave", "Bhavesh Shah"],
  },
  {
    partyId: "p15",
    partyName: "Lilavati Hospital and Research Centre",
    city: "Mumbai",
    reps: ["Amit Deshmukh"],
  },
];

// Deterministic pseudo-random helper for consistent realistic numbers
function deterministicPseudo(seed: number): number {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

function generateRepData(
  repName: string,
  repIndex: number,
  partyIndex: number,
): SalesRepSalesData {
  const monthly: Record<string, CellMetric> = {};
  const productGroups: Record<string, CellMetric> = {};
  const monthlyProductGroups: Record<string, Record<string, CellMetric>> = {};

  let totalQty = 0;
  let totalVal = 0;
  let projTotalQty = 0;
  let projTotalVal = 0;

  // Initialize product groups total accumulator
  PRODUCT_GROUPS.forEach((pg) => {
    productGroups[pg.id] = {
      quantity: 0,
      value: 0,
      projectedQuantity: 0,
      projectedValue: 0,
    };
  });

  FINANCIAL_MONTHS.forEach((m, mIdx) => {
    const seed = partyIndex * 100 + repIndex * 15 + mIdx + 1;
    const baseQty = Math.floor(deterministicPseudo(seed) * 80) + 20; // 20 - 100 units
    const unitPrice = 1250 + Math.floor(deterministicPseudo(seed + 7) * 900); // 1250 - 2150
    const value = baseQty * unitPrice;

    // Projected target is roughly +/- 15%
    const projQty = Math.round(baseQty * (0.9 + deterministicPseudo(seed + 13) * 0.25));
    const projVal = projQty * unitPrice;

    monthly[m.key] = {
      quantity: baseQty,
      value,
      projectedQuantity: projQty,
      projectedValue: projVal,
    };

    totalQty += baseQty;
    totalVal += value;
    projTotalQty += projQty;
    projTotalVal += projVal;

    // Generate monthly product groups for this specific month
    monthlyProductGroups[m.key] = {};
    PRODUCT_GROUPS.forEach((pg, pgIdx) => {
      const pgSeed = partyIndex * 200 + repIndex * 30 + mIdx * 10 + pgIdx + 1;
      const weight = 0.08 + deterministicPseudo(pgSeed) * 0.18;
      const mPgQty = Math.max(1, Math.round(baseQty * weight));
      const mPgVal = Math.round(value * weight);
      const mPgProjQty = Math.max(1, Math.round(projQty * weight));
      const mPgProjVal = Math.round(projVal * weight);

      monthlyProductGroups[m.key][pg.id] = {
        quantity: mPgQty,
        value: mPgVal,
        projectedQuantity: mPgProjQty,
        projectedValue: mPgProjVal,
      };

      // Accumulate into all-year product group total
      productGroups[pg.id].quantity += mPgQty;
      productGroups[pg.id].value += mPgVal;
      productGroups[pg.id].projectedQuantity =
        (productGroups[pg.id].projectedQuantity || 0) + mPgProjQty;
      productGroups[pg.id].projectedValue =
        (productGroups[pg.id].projectedValue || 0) + mPgProjVal;
    });
  });

  return {
    salesPersonId: `rep-${repName.toLowerCase().replace(/\s+/g, "-")}`,
    salesPersonName: repName,
    monthly,
    productGroups,
    monthlyProductGroups,
    totalQuantity: totalQty,
    totalValue: totalVal,
    projectedTotalQuantity: projTotalQty,
    projectedTotalValue: projTotalVal,
  };
}

export function generateMockReportData(): PartyReportRow[] {
  return RAW_PARTIES.map((party, pIdx) => {
    const salesPersons = party.reps.map((rep, rIdx) =>
      generateRepData(rep, rIdx, pIdx),
    );

    // Compute Party Totals
    const partyMonthly: Record<string, CellMetric> = {};
    const partyMonthlyProductGroups: Record<string, Record<string, CellMetric>> = {};
    const partyProductGroups: Record<string, CellMetric> = {};

    PRODUCT_GROUPS.forEach((pg) => {
      partyProductGroups[pg.id] = {
        quantity: 0,
        value: 0,
        projectedQuantity: 0,
        projectedValue: 0,
      };
    });

    FINANCIAL_MONTHS.forEach((m) => {
      let q = 0;
      let v = 0;
      let pq = 0;
      let pv = 0;
      salesPersons.forEach((sp) => {
        const met = sp.monthly[m.key];
        if (met) {
          q += met.quantity;
          v += met.value;
          pq += met.projectedQuantity || 0;
          pv += met.projectedValue || 0;
        }
      });
      partyMonthly[m.key] = {
        quantity: q,
        value: v,
        projectedQuantity: pq,
        projectedValue: pv,
      };

      // Party total per month and product group
      partyMonthlyProductGroups[m.key] = {};
      PRODUCT_GROUPS.forEach((pg) => {
        let pgQ = 0;
        let pgV = 0;
        let pgPQ = 0;
        let pgPV = 0;
        salesPersons.forEach((sp) => {
          const met = sp.monthlyProductGroups?.[m.key]?.[pg.id];
          if (met) {
            pgQ += met.quantity;
            pgV += met.value;
            pgPQ += met.projectedQuantity || 0;
            pgPV += met.projectedValue || 0;
          }
        });

        partyMonthlyProductGroups[m.key][pg.id] = {
          quantity: pgQ,
          value: pgV,
          projectedQuantity: pgPQ,
          projectedValue: pgPV,
        };

        partyProductGroups[pg.id].quantity += pgQ;
        partyProductGroups[pg.id].value += pgV;
        partyProductGroups[pg.id].projectedQuantity =
          (partyProductGroups[pg.id].projectedQuantity || 0) + pgPQ;
        partyProductGroups[pg.id].projectedValue =
          (partyProductGroups[pg.id].projectedValue || 0) + pgPV;
      });
    });

    const partyTotalQuantity = salesPersons.reduce(
      (sum, sp) => sum + sp.totalQuantity,
      0,
    );
    const partyTotalValue = salesPersons.reduce(
      (sum, sp) => sum + sp.totalValue,
      0,
    );
    const partyProjQuantity = salesPersons.reduce(
      (sum, sp) => sum + (sp.projectedTotalQuantity || 0),
      0,
    );
    const partyProjValue = salesPersons.reduce(
      (sum, sp) => sum + (sp.projectedTotalValue || 0),
      0,
    );

    return {
      partyId: party.partyId,
      partyName: party.partyName,
      city: party.city,
      salesPersons,
      partyTotal: {
        monthly: partyMonthly,
        productGroups: partyProductGroups,
        monthlyProductGroups: partyMonthlyProductGroups,
        totalQuantity: partyTotalQuantity,
        totalValue: partyTotalValue,
        projectedTotalQuantity: partyProjQuantity,
        projectedTotalValue: partyProjValue,
      },
    };
  });
}
