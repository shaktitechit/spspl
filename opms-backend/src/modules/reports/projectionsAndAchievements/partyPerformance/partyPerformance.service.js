/**
 * @fileoverview Service for Sheet 1: Party Performance (Party × City × Sales Person × 12 Months + Product Groups)
 * @module modules/reports/projectionsAndAchievements/partyPerformance/partyPerformance.service
 */
const { getModels } = require('../../../../data/mongoRegistry');
const {
  FINANCIAL_MONTHS,
  parseFinancialYear,
  getMonthKeyFromDate,
} = require('../shared/financialYear.util');
const { getAvailableProductGroups } = require('../partyProjection/partyProjection.service');

function createZeroMetric(projectedQty = 0, projectedVal = 0) {
  return {
    quantity: 0,
    value: 0,
    projectedQuantity: projectedQty,
    projectedValue: projectedVal,
  };
}

/**
 * Aggregates actual commercial orders by Party, Sales Person, Month, and Product Group
 */
async function getPartyPerformanceReport(query = {}) {
  const { Order, Party, PartyProjection, Product } = getModels();
  const { financialYear, startDate, endDate } = parseFinancialYear(
    query.financial_year || query.financialYear
  );
  const activeMonthKey = query.active_month || query.activeMonth || 'all';
  const productGroups = await getAvailableProductGroups();

  // Pre-load product to product group mapping for fast resolution
  const allProducts = await Product.find({ deletedAt: null })
    .select('_id product_name product_group')
    .lean();
  const productToGroupMap = new Map();
  allProducts.forEach((p) => {
    productToGroupMap.set(String(p._id), p.product_group);
  });

  // Step 1: Query all active parties
  const partyFilter = { deletedAt: null, is_active: true };
  if (query.city && query.city !== 'all') {
    partyFilter['billing_address.city'] = new RegExp(`^${query.city}$`, 'i');
  }
  if (query.party_id) {
    partyFilter._id = query.party_id;
  }
  if (query.is_featured != null && query.is_featured !== '' && query.is_featured !== 'all') {
    const featuredRaw = String(query.is_featured).toLowerCase();
    if (featuredRaw === 'true' || featuredRaw === '1') {
      partyFilter.is_featured = true;
    } else if (featuredRaw === 'false' || featuredRaw === '0') {
      partyFilter.is_featured = { $ne: true };
    }
  }
  if (query.search) {
    const s = String(query.search).trim();
    partyFilter.$or = [
      { party_name: new RegExp(s, 'i') },
      { 'billing_address.city': new RegExp(s, 'i') },
    ];
  }

  const parties = await Party.find(partyFilter)
    .select('_id party_name billing_address is_featured created_by')
    .sort({ party_name: 1 })
    .lean();

  const partyIds = parties.map((p) => p._id);

  // Step 2: Query actual orders within FY date range
  const orderMatch = {
    deletedAt: null,
    status: { $nin: ['draft', 'cancelled'] },
    order_date: { $gte: startDate, $lte: endDate },
    party: { $in: partyIds },
  };

  if (query.sales_person_id && query.sales_person_id !== 'all') {
    orderMatch.assigned_sales_user = query.sales_person_id;
  }

  const orders = await Order.find(orderMatch)
    .select('order_no order_date party assigned_sales_user created_by order_items grand_total')
    .populate('assigned_sales_user', 'name email department')
    .populate('created_by', 'name email department')
    .lean();

  // Step 3: Fetch PartyProjections for targets
  const projections = await PartyProjection.find({
    financial_year: financialYear,
    party: { $in: partyIds },
    deletedAt: null,
  }).lean();

  const projectionMap = new Map();
  projections.forEach((proj) => {
    projectionMap.set(String(proj.party), proj);
  });

  // Step 4: Aggregate orders per party & sales person
  const partyOrdersMap = new Map();

  orders.forEach((ord) => {
    const pId = String(ord.party);
    if (!partyOrdersMap.has(pId)) {
      partyOrdersMap.set(pId, new Map());
    }
    const repMap = partyOrdersMap.get(pId);

    const repObj = ord.assigned_sales_user || ord.created_by;
    const repId = repObj ? String(repObj._id) : 'direct-sales';
    const repName = repObj ? repObj.name : 'Direct / Office Sales';

    if (!repMap.has(repName)) {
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

      repMap.set(repName, {
        salesPersonId: repId,
        salesPersonName: repName,
        monthly,
        productGroups: pgs,
        monthlyProductGroups: monthlyPgs,
        totalQuantity: 0,
        totalValue: 0,
      });
    }

    const repData = repMap.get(repName);
    const mKey = getMonthKeyFromDate(ord.order_date);

    (ord.order_items || []).forEach((item) => {
      const qty = Number(item.ordered_quantity || item.approved_quantity || 0);
      const val = Number(item.total_amount || (item.unit_price || 0) * qty);

      // Resolve product group from item snapshot or master product document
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

      // Update month totals
      if (repData.monthly[mKey]) {
        repData.monthly[mKey].quantity += qty;
        repData.monthly[mKey].value += val;
      }

      // Update monthly product group if matched
      if (pgId && repData.monthlyProductGroups[mKey] && repData.monthlyProductGroups[mKey][pgId]) {
        repData.monthlyProductGroups[mKey][pgId].quantity += qty;
        repData.monthlyProductGroups[mKey][pgId].value += val;
      }

      // Update annual product group if matched
      if (pgId && repData.productGroups[pgId]) {
        repData.productGroups[pgId].quantity += qty;
        repData.productGroups[pgId].value += val;
      }

      repData.totalQuantity += qty;
      repData.totalValue += val;
    });
  });

  // Step 5: Format rows according to frontend PartyReportRow[]
  const rows = parties.map((party) => {
    const pId = String(party._id);
    const partyName = party.party_name;
    const city = party.billing_address?.city || 'Unassigned';
    const repMap = partyOrdersMap.get(pId);
    const projDoc = projectionMap.get(pId);

    let salesPersons = [];
    if (repMap && repMap.size > 0) {
      salesPersons = Array.from(repMap.values());
    } else {
      // For parties with 0 orders, provide empty structure without fake reps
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

      salesPersons.push({
        salesPersonId: 'unassigned',
        salesPersonName: 'Direct / Not Billed',
        monthly,
        productGroups: pgs,
        monthlyProductGroups: monthlyPgs,
        totalQuantity: 0,
        totalValue: 0,
      });
    }

    // Party Total across all sales persons
    const partyTotalMonthly = {};
    const partyTotalPgs = {};
    const partyTotalMonthlyPgs = {};

    FINANCIAL_MONTHS.forEach((m) => {
      const projMonth = projDoc?.months?.find((pm) => pm.month_key === m.key);
      const projMonthQty = projMonth?.total_quantity || 0;
      const projMonthVal = projMonth?.total_value || 0;

      partyTotalMonthly[m.key] = {
        quantity: 0,
        value: 0,
        projectedQuantity: projMonthQty,
        projectedValue: projMonthVal,
      };

      partyTotalMonthlyPgs[m.key] = {};
      productGroups.forEach((pg) => {
        const projPg = projMonth?.product_groups?.find(
          (p) => String(p.product_group_id) === String(pg.id)
        );
        partyTotalMonthlyPgs[m.key][pg.id] = {
          quantity: 0,
          value: 0,
          projectedQuantity: projPg?.quantity || 0,
          projectedValue: projPg?.value || 0,
        };
      });
    });

    productGroups.forEach((pg) => {
      const projAnnualPg = projDoc?.annual_total?.product_groups?.find(
        (p) => String(p.product_group_id) === String(pg.id)
      );
      partyTotalPgs[pg.id] = {
        quantity: 0,
        value: 0,
        projectedQuantity: projAnnualPg?.quantity || 0,
        projectedValue: projAnnualPg?.value || 0,
      };
    });

    let pTotalQty = 0;
    let pTotalVal = 0;

    const featuredPgs = productGroups.filter((pg) => pg.isFeatured);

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

      let spFeaturedQty = 0;
      let spFeaturedVal = 0;
      let spFeaturedProjQty = 0;
      let spFeaturedProjVal = 0;

      featuredPgs.forEach((pg) => {
        spFeaturedQty += sp.productGroups[pg.id]?.quantity || 0;
        spFeaturedVal += sp.productGroups[pg.id]?.value || 0;
        spFeaturedProjQty += sp.productGroups[pg.id]?.projectedQuantity || 0;
        spFeaturedProjVal += sp.productGroups[pg.id]?.projectedValue || 0;
      });

      sp.featuredProductGroupsTotal = {
        quantity: spFeaturedQty,
        value: spFeaturedVal,
        projectedQuantity: spFeaturedProjQty,
        projectedValue: spFeaturedProjVal,
      };

      pTotalQty += sp.totalQuantity;
      pTotalVal += sp.totalValue;
    });

    let pFeaturedQty = 0;
    let pFeaturedVal = 0;
    let pFeaturedProjQty = 0;
    let pFeaturedProjVal = 0;

    featuredPgs.forEach((pg) => {
      pFeaturedQty += partyTotalPgs[pg.id]?.quantity || 0;
      pFeaturedVal += partyTotalPgs[pg.id]?.value || 0;
      pFeaturedProjQty += partyTotalPgs[pg.id]?.projectedQuantity || 0;
      pFeaturedProjVal += partyTotalPgs[pg.id]?.projectedValue || 0;
    });

    return {
      partyId: pId,
      partyName,
      city,
      isFeatured: Boolean(party.is_featured),
      salesPersons,
      partyTotal: {
        monthly: partyTotalMonthly,
        productGroups: partyTotalPgs,
        monthlyProductGroups: partyTotalMonthlyPgs,
        totalQuantity: pTotalQty,
        totalValue: pTotalVal,
        projectedTotalQuantity: projDoc?.annual_total?.total_quantity || 0,
        projectedTotalValue: projDoc?.annual_total?.total_value || 0,
        featuredProductGroupsTotal: {
          quantity: pFeaturedQty,
          value: pFeaturedVal,
          projectedQuantity: pFeaturedProjQty,
          projectedValue: pFeaturedProjVal,
        },
      },
    };
  });

  // Calculate Grand Totals & Featured Summaries
  const featuredPgs = productGroups.filter((pg) => pg.isFeatured);
  let grandTotalQty = 0;
  let grandTotalVal = 0;
  let grandProjTotalQty = 0;
  let grandProjTotalVal = 0;

  let featuredPartiesQty = 0;
  let featuredPartiesVal = 0;
  let featuredPartiesProjQty = 0;
  let featuredPartiesProjVal = 0;

  let nonFeaturedPartiesQty = 0;
  let nonFeaturedPartiesVal = 0;
  let nonFeaturedPartiesProjQty = 0;
  let nonFeaturedPartiesProjVal = 0;

  let featuredPgsTotalQty = 0;
  let featuredPgsTotalVal = 0;
  let featuredPgsTotalProjQty = 0;
  let featuredPgsTotalProjVal = 0;

  rows.forEach((r) => {
    grandTotalQty += r.partyTotal.totalQuantity;
    grandTotalVal += r.partyTotal.totalValue;
    grandProjTotalQty += r.partyTotal.projectedTotalQuantity || 0;
    grandProjTotalVal += r.partyTotal.projectedTotalValue || 0;

    featuredPgsTotalQty += r.partyTotal.featuredProductGroupsTotal?.quantity || 0;
    featuredPgsTotalVal += r.partyTotal.featuredProductGroupsTotal?.value || 0;
    featuredPgsTotalProjQty += r.partyTotal.featuredProductGroupsTotal?.projectedQuantity || 0;
    featuredPgsTotalProjVal += r.partyTotal.featuredProductGroupsTotal?.projectedValue || 0;

    if (r.isFeatured) {
      featuredPartiesQty += r.partyTotal.totalQuantity;
      featuredPartiesVal += r.partyTotal.totalValue;
      featuredPartiesProjQty += r.partyTotal.projectedTotalQuantity || 0;
      featuredPartiesProjVal += r.partyTotal.projectedTotalValue || 0;
    } else {
      nonFeaturedPartiesQty += r.partyTotal.totalQuantity;
      nonFeaturedPartiesVal += r.partyTotal.totalValue;
      nonFeaturedPartiesProjQty += r.partyTotal.projectedTotalQuantity || 0;
      nonFeaturedPartiesProjVal += r.partyTotal.projectedTotalValue || 0;
    }
  });

  const summary = {
    totalParties: rows.length,
    featuredPartiesCount: rows.filter((r) => r.isFeatured).length,
    nonFeaturedPartiesCount: rows.filter((r) => !r.isFeatured).length,
    featuredProductGroupsCount: featuredPgs.length,
    totalProductGroupsCount: productGroups.length,
    grandTotal: {
      quantity: grandTotalQty,
      value: grandTotalVal,
      projectedQuantity: grandProjTotalQty,
      projectedValue: grandProjTotalVal,
    },
    featuredPartiesTotal: {
      quantity: featuredPartiesQty,
      value: featuredPartiesVal,
      projectedQuantity: featuredPartiesProjQty,
      projectedValue: featuredPartiesProjVal,
    },
    nonFeaturedPartiesTotal: {
      quantity: nonFeaturedPartiesQty,
      value: nonFeaturedPartiesVal,
      projectedQuantity: nonFeaturedPartiesProjQty,
      projectedValue: nonFeaturedPartiesProjVal,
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
  getPartyPerformanceReport,
};
