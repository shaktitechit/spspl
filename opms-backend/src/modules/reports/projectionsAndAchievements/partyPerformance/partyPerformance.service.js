/**
 * @fileoverview Service for Sheet 1: Party Performance (Party × City × Sales Person × 12 Months + Product Groups)
 * @module modules/reports/projectionsAndAchievements/partyPerformance/partyPerformance.service
 */
const mongoose = require('mongoose');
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
const { getTrackedParties } = require('../partyProjection/partyProjection.service');
const {
  addOrderItemToRepData,
  allocatePartyAssignedOrderShares,
} = require('../shared/partyAssignedAttribution.service');

function createZeroMetric(projectedQty = 0, projectedVal = 0) {
  return {
    quantity: 0,
    value: 0,
    projectedQuantity: projectedQty,
    projectedValue: projectedVal,
  };
}

function createEmptyRepData(salesPersonId, salesPersonName, productGroups) {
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

  return {
    salesPersonId,
    salesPersonName,
    monthly,
    productGroups: pgs,
    monthlyProductGroups: monthlyPgs,
    totalQuantity: 0,
    totalValue: 0,
  };
}

/**
 * Aggregates actual commercial orders by Party, Sales Person, Month, and Product Group.
 * Only explicitly added parties (active PartyProjection docs) and explicitly added
 * Product Groups (ProjectionConfig.product_group_ids for scope 'party') are included.
 * Supports `attribution_mode`:
 *  - 'order_rep' (default): Sales person from order (`assigned_sales_user || created_by`)
 *  - 'party_assigned': Sales persons from `Party.assigned_users`, with qty & value split equally
 */
async function getPartyPerformanceReport(query = {}) {
  const { Order, Product } = getModels();
  const { financialYear, startDate, endDate } = parseFinancialYear(
    query.financial_year || query.financialYear
  );
  const activeMonthKey = query.active_month || query.activeMonth || 'all';
  const rawAttributionMode = query.attribution_mode || query.attributionMode;
  const attributionMode =
    rawAttributionMode === 'party_assigned' ? 'party_assigned' : 'order_rep';
  const [productGroups, config, trackedParties] = await Promise.all([
    getTrackedProductGroups(financialYear, 'party'),
    getProjectionConfig(financialYear, 'party'),
    getTrackedParties(financialYear, {
      party_id: query.party_id,
      city: query.city,
      search: query.search,
    }),
  ]);
  const { projectionMode, dataType, gstMode } = config;
  const {
    effectiveStartDate,
    effectiveEndDate,
    isEmptyRange,
    dateFrom,
    dateTo,
  } = resolveEffectiveDateRange(startDate, endDate, query);

  const partyIds = trackedParties.map((p) => p._id);
  const trackedPartyById = new Map();
  trackedParties.forEach((p) => {
    trackedPartyById.set(p.partyId, p);
  });

  const productToGroupMap = new Map();
  const productTypeMap = new Map();
  let orders = [];

  const hasValidSalesPersonFilter =
    query.sales_person_id &&
    query.sales_person_id !== 'all' &&
    mongoose.Types.ObjectId.isValid(String(query.sales_person_id));

  if (partyIds.length > 0 && !isEmptyRange) {
    const orderMatch = {
      deletedAt: null,
      status: { $nin: ['draft', 'cancelled'] },
      party: { $in: partyIds },
      $and: [buildOrderDateFilter(dataType, effectiveStartDate, effectiveEndDate)],
    };

    if (attributionMode === 'order_rep' && hasValidSalesPersonFilter) {
      orderMatch.assigned_sales_user = query.sales_person_id;
    }

    const [allProducts, fetchedOrders] = await Promise.all([
      Product.find({})
        .select('_id product_name product_group product_type')
        .lean(),
      Order.find(orderMatch)
        .select(ORDER_ACHIEVEMENT_SELECT)
        .populate('assigned_sales_user', 'name email department')
        .populate('created_by', 'name email department')
        .lean(),
    ]);

    allProducts.forEach((p) => {
      productToGroupMap.set(String(p._id), p.product_group);
      if (p.product_type) {
        productTypeMap.set(String(p._id), p.product_type);
      }
    });
    orders = fetchedOrders;
  }

  // Aggregate orders per party & sales person
  const partyOrdersMap = new Map();

  if (attributionMode === 'party_assigned') {
    const partyToUsersMap = new Map();
    trackedParties.forEach((party) => {
      const repMap = new Map();
      const assignedUsers = party.assignedUsers || [];
      assignedUsers.forEach((u) => {
        repMap.set(u.id, createEmptyRepData(u.id, u.name, productGroups));
      });
      partyOrdersMap.set(party.partyId, repMap);
      partyToUsersMap.set(party.partyId, {
        assignedUserIds: assignedUsers.map((u) => u.id),
        assignedCount: assignedUsers.length,
      });
    });

    const eligibleOrders = orders.filter((ord) => {
      if (!shouldIncludeOrderForReport(ord, dataType)) return false;
      const eventDate = resolveOrderEventDate(ord, dataType);
      return isDateWithinRange(eventDate, effectiveStartDate, effectiveEndDate);
    });

    allocatePartyAssignedOrderShares({
      orders: eligibleOrders,
      partyToUsersMap,
      productGroups,
      productToGroupMap,
      productTypeMap,
      dataType,
      gstMode,
      getMonthKeyFromDate,
      resolveOrderDate: resolveOrderEventDate,
      onShare: ({ partyId, userId, monthKey, productGroupId, quantity, value }) => {
        const repData = partyOrdersMap.get(partyId)?.get(userId);
        if (repData) {
          addOrderItemToRepData(repData, monthKey, productGroupId, quantity, value);
        }
      },
      onUnassignedPartyOrder: ({ partyId, monthKey, productGroupId, quantity, value }) => {
        if (!partyOrdersMap.has(partyId)) {
          partyOrdersMap.set(partyId, new Map());
        }
        const repMap = partyOrdersMap.get(partyId);
        if (!repMap.has('unassigned')) {
          repMap.set(
            'unassigned',
            createEmptyRepData('unassigned', 'No Assigned Users', productGroups)
          );
        }
        addOrderItemToRepData(repMap.get('unassigned'), monthKey, productGroupId, quantity, value);
      },
    });
  } else {
    orders.forEach((ord) => {
      if (!shouldIncludeOrderForReport(ord, dataType)) return;
      const eventDate = resolveOrderEventDate(ord, dataType);
      if (!isDateWithinRange(eventDate, effectiveStartDate, effectiveEndDate)) return;

      const pId = String(ord.party);
      if (!partyOrdersMap.has(pId)) {
        partyOrdersMap.set(pId, new Map());
      }
      const repMap = partyOrdersMap.get(pId);
      const mKey = getMonthKeyFromDate(eventDate);
      const orderItems = ord.order_items || [];

      const repObj = ord.assigned_sales_user || ord.created_by;
      const repId = repObj ? String(repObj._id) : 'direct-sales';
      const repName = repObj ? repObj.name : 'Direct / Office Sales';

      if (!repMap.has(repName)) {
        repMap.set(repName, createEmptyRepData(repId, repName, productGroups));
      }

      const repData = repMap.get(repName);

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

  // Format rows according to frontend PartyReportRow[]
  const rows = trackedParties.map((party) => {
    const pId = party.partyId;
    const repMap = partyOrdersMap.get(pId);
    const projDoc = party.projectionDoc;

    let salesPersons = [];
    if (repMap && repMap.size > 0) {
      salesPersons = Array.from(repMap.values());
    } else {
      salesPersons.push(
        createEmptyRepData('unassigned', 'Direct / Not Billed', productGroups)
      );
    }

    if (attributionMode === 'party_assigned' && hasValidSalesPersonFilter) {
      const targetSpId = String(query.sales_person_id);
      salesPersons = salesPersons.filter((sp) => sp.salesPersonId === targetSpId);
    }

    const partyTotalMonthly = {};
    const partyTotalPgs = {};
    const partyTotalMonthlyPgs = {};

    productGroups.forEach((pg) => {
      partyTotalPgs[pg.id] = createZeroMetric(0, 0);
    });

    let pProjectedTotalQty = 0;
    let pProjectedTotalVal = 0;

    FINANCIAL_MONTHS.forEach((m) => {
      const projMonth = projDoc?.months?.find((pm) => pm.month_key === m.key);
      partyTotalMonthlyPgs[m.key] = {};

      let monthProjQty = 0;
      let monthProjVal = 0;

      productGroups.forEach((pg) => {
        const projPg = projMonth?.product_groups?.find(
          (p) => String(p.product_group_id) === String(pg.id)
        );
        const pq = projPg?.quantity || 0;
        const pv = projPg?.value || 0;

        partyTotalMonthlyPgs[m.key][pg.id] = {
          quantity: 0,
          value: 0,
          projectedQuantity: pq,
          projectedValue: pv,
        };

        monthProjQty += pq;
        monthProjVal += pv;
        partyTotalPgs[pg.id].projectedQuantity += pq;
        partyTotalPgs[pg.id].projectedValue += pv;
      });

      partyTotalMonthly[m.key] = {
        quantity: 0,
        value: 0,
        projectedQuantity: monthProjQty,
        projectedValue: monthProjVal,
      };

      pProjectedTotalQty += monthProjQty;
      pProjectedTotalVal += monthProjVal;
    });

    let pTotalQty = 0;
    let pTotalVal = 0;

    salesPersons.forEach((sp) => {
      FINANCIAL_MONTHS.forEach((m) => {
        partyTotalMonthly[m.key].quantity += sp.monthly[m.key]?.quantity || 0;
        partyTotalMonthly[m.key].value += sp.monthly[m.key]?.value || 0;

        productGroups.forEach((pg) => {
          partyTotalMonthlyPgs[m.key][pg.id].quantity +=
            sp.monthlyProductGroups?.[m.key]?.[pg.id]?.quantity || 0;
          partyTotalMonthlyPgs[m.key][pg.id].value +=
            sp.monthlyProductGroups?.[m.key]?.[pg.id]?.value || 0;
        });
      });

      productGroups.forEach((pg) => {
        partyTotalPgs[pg.id].quantity += sp.productGroups[pg.id]?.quantity || 0;
        partyTotalPgs[pg.id].value += sp.productGroups[pg.id]?.value || 0;
      });

      pTotalQty += sp.totalQuantity;
      pTotalVal += sp.totalValue;
    });

    return {
      partyId: pId,
      partyName: party.partyName,
      city: party.city,
      salesPersons: salesPersons.map((sp) => ({
        ...sp,
        monthlyProductGroups: pruneMonthlyProductGroups(sp.monthlyProductGroups),
      })),
      partyTotal: {
        monthly: partyTotalMonthly,
        productGroups: partyTotalPgs,
        monthlyProductGroups: pruneMonthlyProductGroups(partyTotalMonthlyPgs),
        totalQuantity: pTotalQty,
        totalValue: pTotalVal,
        projectedTotalQuantity: pProjectedTotalQty,
        projectedTotalValue: pProjectedTotalVal,
      },
    };
  });

  let grandTotalQty = 0;
  let grandTotalVal = 0;
  let grandProjTotalQty = 0;
  let grandProjTotalVal = 0;

  rows.forEach((r) => {
    grandTotalQty += r.partyTotal.totalQuantity;
    grandTotalVal += r.partyTotal.totalValue;
    grandProjTotalQty += r.partyTotal.projectedTotalQuantity || 0;
    grandProjTotalVal += r.partyTotal.projectedTotalValue || 0;
  });

  const summary = {
    totalParties: rows.length,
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
  getPartyPerformanceReport,
};
