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
const {
  getProjectionConfig,
  getTrackedProductGroups,
} = require('../shared/projectionConfig.helper');
const {
  ORDER_ACHIEVEMENT_SELECT,
  buildOrderDateFilter,
  shouldIncludeOrderForReport,
  resolveOrderEventDate,
  isDateWithinRange,
  getDateFieldForDataType,
  resolveEffectiveDateRange,
  computeOrderLineAchievement,
  resolveMatchedProductGroupId,
  pruneMonthlyProductGroups,
} = require('../shared/orderAchievement.util');
const { getTrackedSalesReps } = require('../repProjections/repProjections.service');
const {
  addOrderItemToRepData,
  computePartyAssignedSharesForUsers,
} = require('../shared/partyAssignedAttribution.service');

function createZeroMetric(projQty = 0, projVal = 0) {
  return {
    quantity: 0,
    value: 0,
    projectedQuantity: projQty,
    projectedValue: projVal,
  };
}

/**
 * Aggregates actual sales rep achievements vs projections for given financial year.
 * Supports `attribution_mode`:
 *  - 'order_rep' (default): Sales person from order (`assigned_sales_user || created_by`), for tracked reps
 *  - 'party_assigned': Uses dedicated `partyAssignedAttribution.service` for tracked reps + all party-assigned users
 */
async function getRepPerformanceReport(query = {}) {
  const { Order, Product } = getModels();
  const { financialYear, startDate, endDate } = parseFinancialYear(
    query.financial_year || query.financialYear
  );
  const activeMonthKey = query.active_month || query.activeMonth || 'all';
  const rawAttributionMode = query.attribution_mode || query.attributionMode;
  const attributionMode =
    rawAttributionMode === 'party_assigned' ? 'party_assigned' : 'order_rep';
  const [productGroups, config, trackedReps] = await Promise.all([
    getTrackedProductGroups(financialYear, 'rep'),
    getProjectionConfig(financialYear, 'rep'),
    getTrackedSalesReps(financialYear, query.search),
  ]);
  const { projectionMode, dataType, gstMode } = config;
  const {
    effectiveStartDate,
    effectiveEndDate,
    isEmptyRange,
    dateFrom,
    dateTo,
  } = resolveEffectiveDateRange(startDate, endDate, query);

  let salesReps = trackedReps;
  const targetRepId = query.rep_id || query.repId;
  if (targetRepId && targetRepId !== 'all') {
    const targetStr = String(targetRepId);
    salesReps = salesReps.filter((r) => String(r._id) === targetStr);
  }
  const projectionMap = new Map();
  salesReps.forEach((r) => {
    if (r.projectionDoc) {
      projectionMap.set(String(r._id), r.projectionDoc);
    }
  });

  // Initialize repOrdersMap & run attribution
  const repOrdersMap = new Map();

  const initRepBuckets = (repsList) => {
    repsList.forEach((r) => {
      const rId = String(r._id);
      if (repOrdersMap.has(rId)) return;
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
  };

  initRepBuckets(salesReps);
  const repIds = salesReps.map((r) => r._id);

  if (attributionMode === 'party_assigned') {
    if (repIds.length > 0 && !isEmptyRange) {
      await computePartyAssignedSharesForUsers({
        userIds: repIds,
        productGroups,
        dataType,
        gstMode,
        effectiveStartDate,
        effectiveEndDate,
        orderSelect: ORDER_ACHIEVEMENT_SELECT,
        getMonthKeyFromDate,
        resolveOrderDate: resolveOrderEventDate,
        onShare: ({ userId, monthKey, productGroupId, quantity, value }) => {
          const repData = repOrdersMap.get(userId);
          if (repData) {
            addOrderItemToRepData(repData, monthKey, productGroupId, quantity, value);
          }
        },
      });
    }
  } else {
    if (repIds.length > 0 && !isEmptyRange) {
      const [allProducts, fetchedOrders] = await Promise.all([
        Product.find({})
          .select('_id product_name product_group product_type')
          .lean(),
        Order.find({
          deletedAt: null,
          status: { $nin: ['draft', 'cancelled'] },
          $and: [
            {
              $or: [
                { assigned_sales_user: { $in: repIds } },
                { created_by: { $in: repIds } },
              ],
            },
            buildOrderDateFilter(dataType, effectiveStartDate, effectiveEndDate),
          ],
        })
          .select(ORDER_ACHIEVEMENT_SELECT)
          .lean(),
      ]);

      const productToGroupMap = new Map();
      const productTypeMap = new Map();
      allProducts.forEach((p) => {
        productToGroupMap.set(String(p._id), p.product_group);
        if (p.product_type) {
          productTypeMap.set(String(p._id), p.product_type);
        }
      });

      fetchedOrders.forEach((ord) => {
        if (!shouldIncludeOrderForReport(ord, dataType)) return;
        const eventDate = resolveOrderEventDate(ord, dataType);
        if (!isDateWithinRange(eventDate, effectiveStartDate, effectiveEndDate)) return;

        const repObjId = ord.assigned_sales_user || ord.created_by;
        const rId = repObjId ? String(repObjId) : null;
        if (!rId || !repOrdersMap.has(rId)) return;

        const repData = repOrdersMap.get(rId);
        const mKey = getMonthKeyFromDate(eventDate);
        const orderItems = ord.order_items || [];

        orderItems.forEach((item) => {
          const { quantity: qty, value: val } = computeOrderLineAchievement(
            item,
            orderItems,
            dataType,
            gstMode,
            productTypeMap
          );
          if (qty === 0 && val === 0) return;

          const pgId = resolveMatchedProductGroupId(item, productGroups, productToGroupMap);
          addOrderItemToRepData(repData, mKey, pgId, qty, val);
        });
      });
    }
  }

  // Attach projections (summed over tracked product groups only) to each rep row
  const rows = salesReps.map((r) => {
    const rId = String(r._id);
    const repData = repOrdersMap.get(rId);
    const projDoc = projectionMap.get(rId);

    let repProjectedTotalQty = 0;
    let repProjectedTotalVal = 0;

    FINANCIAL_MONTHS.forEach((m) => {
      const projMonth = projDoc?.months?.find((pm) => pm.month_key === m.key);
      let monthProjQty = 0;
      let monthProjVal = 0;

      productGroups.forEach((pg) => {
        const projPg = projMonth?.product_groups?.find(
          (p) => String(p.product_group_id) === String(pg.id)
        );
        const pq = projPg?.quantity || 0;
        const pv = projPg?.value || 0;

        if (repData.monthlyProductGroups[m.key]?.[pg.id]) {
          repData.monthlyProductGroups[m.key][pg.id].projectedQuantity = pq;
          repData.monthlyProductGroups[m.key][pg.id].projectedValue = pv;
        }
        if (repData.productGroups[pg.id]) {
          repData.productGroups[pg.id].projectedQuantity += pq;
          repData.productGroups[pg.id].projectedValue += pv;
        }
        monthProjQty += pq;
        monthProjVal += pv;
      });

      if (repData.monthly[m.key]) {
        repData.monthly[m.key].projectedQuantity = monthProjQty;
        repData.monthly[m.key].projectedValue = monthProjVal;
      }

      repProjectedTotalQty += monthProjQty;
      repProjectedTotalVal += monthProjVal;
    });

    return {
      repId: rId,
      repName: r.name,
      email: r.email || '',
      department: r.department || '',
      monthly: repData.monthly,
      productGroups: repData.productGroups,
      monthlyProductGroups: pruneMonthlyProductGroups(repData.monthlyProductGroups),
      totalQuantity: repData.totalQuantity,
      totalValue: repData.totalValue,
      projectedTotalQuantity: repProjectedTotalQty,
      projectedTotalValue: repProjectedTotalVal,
    };
  });

  let grandTotalQty = 0;
  let grandTotalVal = 0;
  let grandProjTotalQty = 0;
  let grandProjTotalVal = 0;

  rows.forEach((r) => {
    grandTotalQty += r.totalQuantity;
    grandTotalVal += r.totalValue;
    grandProjTotalQty += r.projectedTotalQuantity || 0;
    grandProjTotalVal += r.projectedTotalValue || 0;
  });

  const summary = {
    totalReps: rows.length,
    totalProductGroupsCount: productGroups.length,
    grandTotal: {
      quantity: grandTotalQty,
      value: grandTotalVal,
      projectedQuantity: grandProjTotalQty,
      projectedValue: grandProjTotalVal,
    },
  };

  return {
    financialYear,
    projectionMode,
    dataType,
    gstMode,
    attributionMode,
    dateFilter: {
      dateFrom,
      dateTo,
      dateField: getDateFieldForDataType(dataType),
    },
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
