/**
 * @fileoverview Service for Sheet 3: Sales Rep Performance (Rep × Month × Product Group)
 * @module modules/reports/projectionsAndAchievements/repPerformance/repPerformance.service
 */
const { getModels } = require('../../../../data/mongoRegistry');
const {
  FINANCIAL_MONTHS,
  parseFinancialYear,
  getMonthKeyFromDate,
} = require('../shared/financialYear.util');
const { getAvailableProductGroups } = require('../partyProjection/partyProjection.service');
const { getActiveSalesReps } = require('../repProjections/repProjections.service');

function createZeroMetric(projQty = 0, projVal = 0) {
  return {
    quantity: 0,
    value: 0,
    projectedQuantity: projQty,
    projectedValue: projVal,
  };
}

/**
 * Aggregates actual sales rep achievements vs projections for given financial year
 */
async function getRepPerformanceReport(query = {}) {
  const { Order, RepProjection, Product } = getModels();
  const { financialYear, startDate, endDate } = parseFinancialYear(
    query.financial_year || query.financialYear
  );
  const activeMonthKey = query.active_month || query.activeMonth || 'all';
  const productGroups = await getAvailableProductGroups();
  const salesReps = await getActiveSalesReps(query.search);
  const repIds = salesReps.map((r) => r._id);

  // Pre-load product mapping
  const allProducts = await Product.find({ deletedAt: null })
    .select('_id product_name product_group')
    .lean();
  const productToGroupMap = new Map();
  allProducts.forEach((p) => {
    productToGroupMap.set(String(p._id), p.product_group);
  });

  // Query actual orders within FY
  const orders = await Order.find({
    deletedAt: null,
    status: { $nin: ['draft', 'cancelled'] },
    order_date: { $gte: startDate, $lte: endDate },
    $or: [
      { assigned_sales_user: { $in: repIds } },
      { created_by: { $in: repIds } },
    ],
  })
    .select('order_no order_date assigned_sales_user created_by order_items grand_total')
    .lean();

  // Query projections for these sales reps in this FY
  const projections = await RepProjection.find({
    financial_year: financialYear,
    sales_person: { $in: repIds },
    deletedAt: null,
  }).lean();

  const projectionMap = new Map();
  projections.forEach((p) => {
    projectionMap.set(String(p.sales_person), p);
  });

  // Aggregate orders by rep
  const repOrdersMap = new Map();

  salesReps.forEach((r) => {
    const rId = String(r._id);
    const monthly = {};
    const pgs = {};
    const monthlyPgs = {};

    FINANCIAL_MONTHS.forEach((m) => {
      monthly[m.key] = createZeroMetric();
      monthlyPgs[m.key] = {};
      productGroups.forEach((pg) => {
        monthlyPgs[m.key][pg.id] = createZeroMetric();
      });
    });

    productGroups.forEach((pg) => {
      pgs[pg.id] = createZeroMetric();
    });

    repOrdersMap.set(rId, {
      repId: rId,
      repName: r.name,
      monthly,
      productGroups: pgs,
      monthlyProductGroups: monthlyPgs,
      totalQuantity: 0,
      totalValue: 0,
    });
  });

  orders.forEach((ord) => {
    const repObjId = ord.assigned_sales_user || ord.created_by;
    const rId = repObjId ? String(repObjId) : null;
    if (!rId || !repOrdersMap.has(rId)) return;

    const repData = repOrdersMap.get(rId);
    const mKey = getMonthKeyFromDate(ord.order_date);

    (ord.order_items || []).forEach((item) => {
      const qty = Number(item.ordered_quantity || item.approved_quantity || 0);
      const val = Number(item.total_amount || (item.unit_price || 0) * qty);

      const rawPg = item.product_group || productToGroupMap.get(String(item.product));
      const rawPgStr = String(rawPg || '').trim().toLowerCase();

      let matchedPg = productGroups.find(
        (pg) => pg.id === String(rawPg) || pg.label.toLowerCase() === rawPgStr
      );
      if (!matchedPg && rawPgStr) {
        matchedPg = productGroups.find(
          (pg) =>
            pg.label.toLowerCase().includes(rawPgStr) ||
            rawPgStr.includes(pg.label.toLowerCase())
        );
      }
      const pgId = matchedPg ? matchedPg.id : null;

      if (repData.monthly[mKey]) {
        repData.monthly[mKey].quantity += qty;
        repData.monthly[mKey].value += val;
      }

      if (pgId && repData.monthlyProductGroups[mKey] && repData.monthlyProductGroups[mKey][pgId]) {
        repData.monthlyProductGroups[mKey][pgId].quantity += qty;
        repData.monthlyProductGroups[mKey][pgId].value += val;
      }

      if (pgId && repData.productGroups[pgId]) {
        repData.productGroups[pgId].quantity += qty;
        repData.productGroups[pgId].value += val;
      }

      repData.totalQuantity += qty;
      repData.totalValue += val;
    });
  });

  // Attach projections to each rep row
  const rows = salesReps.map((r) => {
    const rId = String(r._id);
    const repData = repOrdersMap.get(rId);
    const projDoc = projectionMap.get(rId);

    // Merge monthly projections
    FINANCIAL_MONTHS.forEach((m) => {
      const projMonth = projDoc?.months?.find((pm) => pm.month_key === m.key);
      if (repData.monthly[m.key]) {
        repData.monthly[m.key].projectedQuantity = projMonth?.total_quantity || 0;
        repData.monthly[m.key].projectedValue = projMonth?.total_value || 0;
      }

      productGroups.forEach((pg) => {
        const projPg = projMonth?.product_groups?.find(
          (p) => String(p.product_group_id) === String(pg.id)
        );
        if (repData.monthlyProductGroups[m.key]?.[pg.id]) {
          repData.monthlyProductGroups[m.key][pg.id].projectedQuantity = projPg?.quantity || 0;
          repData.monthlyProductGroups[m.key][pg.id].projectedValue = projPg?.value || 0;
        }
      });
    });

    // Merge annual product group projections
    productGroups.forEach((pg) => {
      const projAnnualPg = projDoc?.annual_total?.product_groups?.find(
        (p) => String(p.product_group_id) === String(pg.id)
      );
      if (repData.productGroups[pg.id]) {
        repData.productGroups[pg.id].projectedQuantity = projAnnualPg?.quantity || 0;
        repData.productGroups[pg.id].projectedValue = projAnnualPg?.value || 0;
      }
    });

    const featuredPgs = productGroups.filter((pg) => pg.isFeatured);
    let featuredQty = 0;
    let featuredVal = 0;
    let featuredProjQty = 0;
    let featuredProjVal = 0;

    featuredPgs.forEach((pg) => {
      featuredQty += repData.productGroups[pg.id]?.quantity || 0;
      featuredVal += repData.productGroups[pg.id]?.value || 0;
      featuredProjQty += repData.productGroups[pg.id]?.projectedQuantity || 0;
      featuredProjVal += repData.productGroups[pg.id]?.projectedValue || 0;
    });

    return {
      repId: rId,
      repName: r.name,
      monthly: repData.monthly,
      productGroups: repData.productGroups,
      monthlyProductGroups: repData.monthlyProductGroups,
      totalQuantity: repData.totalQuantity,
      totalValue: repData.totalValue,
      projectedTotalQuantity: projDoc?.annual_total?.total_quantity || 0,
      projectedTotalValue: projDoc?.annual_total?.total_value || 0,
      featuredProductGroupsTotal: {
        quantity: featuredQty,
        value: featuredVal,
        projectedQuantity: featuredProjQty,
        projectedValue: featuredProjVal,
      },
    };
  });

  // Calculate Grand Totals and Featured Summaries
  const featuredPgs = productGroups.filter((pg) => pg.isFeatured);
  let grandTotalQty = 0;
  let grandTotalVal = 0;
  let grandProjTotalQty = 0;
  let grandProjTotalVal = 0;

  let featuredPgsTotalQty = 0;
  let featuredPgsTotalVal = 0;
  let featuredPgsTotalProjQty = 0;
  let featuredPgsTotalProjVal = 0;

  rows.forEach((r) => {
    grandTotalQty += r.totalQuantity;
    grandTotalVal += r.totalValue;
    grandProjTotalQty += r.projectedTotalQuantity || 0;
    grandProjTotalVal += r.projectedTotalValue || 0;

    featuredPgsTotalQty += r.featuredProductGroupsTotal?.quantity || 0;
    featuredPgsTotalVal += r.featuredProductGroupsTotal?.value || 0;
    featuredPgsTotalProjQty += r.featuredProductGroupsTotal?.projectedQuantity || 0;
    featuredPgsTotalProjVal += r.featuredProductGroupsTotal?.projectedValue || 0;
  });

  const summary = {
    totalReps: rows.length,
    featuredProductGroupsCount: featuredPgs.length,
    totalProductGroupsCount: productGroups.length,
    grandTotal: {
      quantity: grandTotalQty,
      value: grandTotalVal,
      projectedQuantity: grandProjTotalQty,
      projectedValue: grandProjTotalVal,
    },
    featuredProductGroupsTotal: {
      quantity: featuredPgsTotalQty,
      value: featuredPgsTotalVal,
      projectedQuantity: featuredPgsTotalProjQty,
      projectedValue: featuredPgsTotalProjVal,
    },
  };

  return {
    financialYear,
    activeMonthKey,
    months: FINANCIAL_MONTHS,
    productGroups,
    rows,
    summary,
  };
}

module.exports = {
  getRepPerformanceReport,
};
