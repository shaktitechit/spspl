/**
 * @fileoverview Service for Sheet 4: Sales Rep 3D Projections Planner (Rep × Month × Product Group)
 * @module modules/reports/projectionsAndAchievements/repProjections/repProjections.service
 */
const { getModels } = require('../../../../data/mongoRegistry');
const {
  FINANCIAL_MONTHS,
  DEFAULT_PRODUCT_GROUPS,
  parseFinancialYear,
} = require('../shared/financialYear.util');
const { getAvailableProductGroups } = require('../partyProjection/partyProjection.service');

function createEmptyRepMonthsStructure(productGroups) {
  return FINANCIAL_MONTHS.map((m) => {
    const pgs = productGroups.map((pg) => ({
      product_group_id: pg.id,
      product_group_name: pg.label,
      quantity: 0,
      value: 0,
    }));
    return {
      month_key: m.key,
      month_number: m.monthNumber,
      quarter: m.quarter,
      product_groups: pgs,
      total_quantity: 0,
      total_value: 0,
    };
  });
}

function computeRepAnnualTotal(months, productGroups) {
  const annualPgs = productGroups.map((pg) => {
    let q = 0;
    let v = 0;
    months.forEach((m) => {
      const match = m.product_groups.find(
        (p) => String(p.product_group_id) === String(pg.id)
      );
      if (match) {
        q += match.quantity || 0;
        v += match.value || 0;
      }
    });
    return {
      product_group_id: pg.id,
      product_group_name: pg.label,
      quantity: q,
      value: v,
    };
  });

  const totalQty = months.reduce((sum, m) => sum + (m.total_quantity || 0), 0);
  const totalVal = months.reduce((sum, m) => sum + (m.total_value || 0), 0);

  return {
    product_groups: annualPgs,
    total_quantity: totalQty,
    total_value: totalVal,
  };
}

/**
 * Returns list of active sales representatives
 */
async function getActiveSalesReps(search = '') {
  const { User, Order } = getModels();

  const assignedIds = await Order.distinct('assigned_sales_user', { deletedAt: null });
  const createdIds = await Order.distinct('created_by', { deletedAt: null });
  const commercialUserIds = [...new Set([...assignedIds.filter(Boolean), ...createdIds.filter(Boolean)])];

  const filter = {
    is_active: true,
    $or: [
      { department: 'sales' },
      { _id: { $in: commercialUserIds } },
    ],
  };

  if (search) {
    const s = String(search).trim();
    filter.$and = [
      {
        $or: [{ name: new RegExp(s, 'i') }, { email: new RegExp(s, 'i') }],
      },
    ];
  }

  const users = await User.find(filter)
    .select('_id name email department')
    .sort({ name: 1 })
    .lean();

  return users;
}

/**
 * Fetches 3D Sales Rep Projections Matrix for given financial year
 */
async function getRepProjectionsMatrix(query = {}) {
  const { RepProjection } = getModels();
  const { financialYear } = parseFinancialYear(query.financial_year || query.financialYear);
  const productGroups = await getAvailableProductGroups();
  const salesReps = await getActiveSalesReps(query.search);

  const existingDocs = await RepProjection.find({
    financial_year: financialYear,
    deletedAt: null,
  }).lean();

  const existingMap = new Map();
  existingDocs.forEach((doc) => {
    existingMap.set(String(doc.sales_person), doc);
  });

  const matrices = salesReps.map((rep) => {
    const repId = String(rep._id);
    const repName = rep.name;
    const existing = existingMap.get(repId);

    if (existing && existing.months && existing.months.length > 0) {
      const mappedMonths = existing.months.map((m) => {
        const pgMap = {};
        (m.product_groups || []).forEach((pg) => {
          pgMap[pg.product_group_id] = {
            quantity: pg.quantity || 0,
            value: pg.value || 0,
          };
        });
        const monthDef = FINANCIAL_MONTHS.find((fm) => fm.key === m.month_key) || {
          label: m.month_key.toUpperCase(),
          quarter: m.quarter || 'Q1',
        };
        return {
          monthKey: m.month_key,
          monthLabel: monthDef.label,
          quarter: m.quarter || monthDef.quarter,
          productGroups: pgMap,
          totalQuantity: m.total_quantity || 0,
          totalValue: m.total_value || 0,
        };
      });

      const annualPgMap = {};
      (existing.annual_total?.product_groups || []).forEach((pg) => {
        annualPgMap[pg.product_group_id] = {
          quantity: pg.quantity || 0,
          value: pg.value || 0,
        };
      });

      const featuredPgs = productGroups.filter((pg) => pg.isFeatured);
      let annualFeaturedQty = 0;
      let annualFeaturedVal = 0;
      featuredPgs.forEach((pg) => {
        annualFeaturedQty += annualPgMap[pg.id]?.quantity || 0;
        annualFeaturedVal += annualPgMap[pg.id]?.value || 0;
      });

      return {
        repId,
        repName,
        months: mappedMonths,
        annualTotal: {
          productGroups: annualPgMap,
          totalQuantity: existing.annual_total?.total_quantity || 0,
          totalValue: existing.annual_total?.total_value || 0,
          featuredProductGroupsTotal: {
            quantity: annualFeaturedQty,
            value: annualFeaturedVal,
          },
        },
      };
    }

    // Default structure with zero targets
    const defaultMonths = FINANCIAL_MONTHS.map((m) => {
      const pgMap = {};
      productGroups.forEach((pg) => {
        pgMap[pg.id] = { quantity: 0, value: 0 };
      });
      return {
        monthKey: m.key,
        monthLabel: m.label,
        quarter: m.quarter,
        productGroups: pgMap,
        totalQuantity: 0,
        totalValue: 0,
      };
    });

    const defaultAnnualPgs = {};
    productGroups.forEach((pg) => {
      defaultAnnualPgs[pg.id] = { quantity: 0, value: 0 };
    });

    return {
      repId,
      repName,
      months: defaultMonths,
      annualTotal: {
        productGroups: defaultAnnualPgs,
        totalQuantity: 0,
        totalValue: 0,
        featuredProductGroupsTotal: {
          quantity: 0,
          value: 0,
        },
      },
    };
  });

  const featuredPgs = productGroups.filter((pg) => pg.isFeatured);
  let grandProjQty = 0;
  let grandProjVal = 0;
  let featuredPgsProjQty = 0;
  let featuredPgsProjVal = 0;

  matrices.forEach((m) => {
    grandProjQty += m.annualTotal.totalQuantity;
    grandProjVal += m.annualTotal.totalValue;

    featuredPgsProjQty += m.annualTotal.featuredProductGroupsTotal?.quantity || 0;
    featuredPgsProjVal += m.annualTotal.featuredProductGroupsTotal?.value || 0;
  });

  const summary = {
    totalReps: matrices.length,
    featuredProductGroupsCount: featuredPgs.length,
    totalProductGroupsCount: productGroups.length,
    grandTotal: {
      quantity: grandProjQty,
      value: grandProjVal,
    },
    featuredProductGroupsTotal: {
      quantity: featuredPgsProjQty,
      value: featuredPgsProjVal,
    },
  };

  return {
    financialYear,
    productGroups,
    matrices,
    summary,
  };
}

/**
 * Updates a single cell target in 3D Sales Rep Matrix
 */
async function updateRepProjectionCell(payload, userId) {
  const { RepProjection, User } = getModels();
  const { financialYear } = parseFinancialYear(payload.financial_year || payload.financialYear);
  const { repId, monthKey, productGroupId, quantity, value } = payload;

  const rep = await User.findById(repId).select('name email').lean();
  if (!rep) {
    throw new Error(`Sales representative not found with id: ${repId}`);
  }

  const productGroups = await getAvailableProductGroups();
  const pgMatch = productGroups.find((p) => String(p.id) === String(productGroupId)) || {
    id: productGroupId,
    label: productGroupId,
  };

  let doc = await RepProjection.findOne({
    financial_year: financialYear,
    sales_person: repId,
    deletedAt: null,
  });

  if (!doc) {
    doc = new RepProjection({
      financial_year: financialYear,
      sales_person: repId,
      sales_person_name: rep.name,
      months: createEmptyRepMonthsStructure(productGroups),
      created_by: userId,
    });
  }

  let targetMonth = doc.months.find((m) => m.month_key === monthKey);
  if (!targetMonth) {
    const fm = FINANCIAL_MONTHS.find((m) => m.key === monthKey) || {
      monthNumber: 4,
      quarter: 'Q1',
    };
    targetMonth = {
      month_key: monthKey,
      month_number: fm.monthNumber,
      quarter: fm.quarter,
      product_groups: [],
      total_quantity: 0,
      total_value: 0,
    };
    doc.months.push(targetMonth);
  }

  let cell = targetMonth.product_groups.find(
    (pg) => String(pg.product_group_id) === String(productGroupId)
  );

  if (cell) {
    cell.quantity = Number(quantity) || 0;
    cell.value = Number(value) || 0;
  } else {
    targetMonth.product_groups.push({
      product_group_id: productGroupId,
      product_group_name: pgMatch.label,
      quantity: Number(quantity) || 0,
      value: Number(value) || 0,
    });
  }

  targetMonth.total_quantity = targetMonth.product_groups.reduce(
    (sum, p) => sum + (p.quantity || 0),
    0
  );
  targetMonth.total_value = targetMonth.product_groups.reduce(
    (sum, p) => sum + (p.value || 0),
    0
  );

  doc.annual_total = computeRepAnnualTotal(doc.months, productGroups);
  doc.updated_by = userId;

  await doc.save();

  return {
    ok: true,
    repId,
    monthKey,
    productGroupId,
    updatedQuantity: Number(quantity) || 0,
    updatedValue: Number(value) || 0,
    monthTotalQuantity: targetMonth.total_quantity,
    monthTotalValue: targetMonth.total_value,
    annualTotal: doc.annual_total,
  };
}

module.exports = {
  getActiveSalesReps,
  getRepProjectionsMatrix,
  updateRepProjectionCell,
};
