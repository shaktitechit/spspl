/**
 * @fileoverview Service for 3D Party Projections Planner (Party × Month × Product Group)
 * @module modules/reports/projectionsAndAchievements/partyProjection/partyProjection.service
 */
const { getModels } = require('../../../../data/mongoRegistry');
const {
  FINANCIAL_MONTHS,
  DEFAULT_PRODUCT_GROUPS,
  parseFinancialYear,
} = require('../shared/financialYear.util');

/**
 * Resolves available product groups from DB or fallback
 */
async function getAvailableProductGroups() {
  const { ProductGroup } = getModels();
  if (ProductGroup) {
    const list = await ProductGroup.find({ deletedAt: null, is_active: true })
      .select('_id name description is_featured')
      .lean();
    if (list && list.length > 0) {
      return list.map((g) => ({
        id: String(g._id),
        label: g.name,
        shortLabel: g.name.substring(0, 4).toUpperCase(),
        isFeatured: Boolean(g.is_featured),
      }));
    }
  }
  return DEFAULT_PRODUCT_GROUPS;
}

/**
 * Constructs a fresh 12-month projection structure for a party
 */
function createEmptyMonthsStructure(productGroups) {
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

function computeAnnualTotal(months, productGroups) {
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
 * Fetches 3D Party Projections matrix for a given FY.
 * Formats into the frontend contract: Party3DProjectionMatrix[]
 */
async function getPartyProjectionsMatrix(query = {}) {
  const { PartyProjection, Party } = getModels();
  const { financialYear } = parseFinancialYear(query.financial_year || query.financialYear);
  const productGroups = await getAvailableProductGroups();

  const filter = {
    financial_year: financialYear,
    deletedAt: null,
  };

  if (query.city && query.city !== 'all') {
    filter.city = new RegExp(`^${query.city}$`, 'i');
  }

  const existingDocs = await PartyProjection.find(filter).lean();
  const existingMap = new Map();
  existingDocs.forEach((doc) => {
    existingMap.set(String(doc.party), doc);
  });

  // Query active parties to ensure every party is mapped in the planner
  const partyFilter = { deletedAt: null, is_active: true };
  if (query.city && query.city !== 'all') {
    partyFilter['billing_address.city'] = new RegExp(`^${query.city}$`, 'i');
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

  const allParties = await Party.find(partyFilter)
    .select('_id party_name billing_address is_featured')
    .sort({ party_name: 1 })
    .lean();

  const featuredPgs = productGroups.filter((pg) => pg.isFeatured);

  const matrices = allParties.map((p) => {
    const partyId = String(p._id);
    const partyName = p.party_name;
    const city = p.billing_address?.city || 'Unassigned';
    const isFeatured = Boolean(p.is_featured);

    const existing = existingMap.get(partyId);

    if (existing && existing.months && existing.months.length > 0) {
      // Map stored array of product_groups to Record<string, CellMetric> for frontend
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

      let annualFeaturedQty = 0;
      let annualFeaturedVal = 0;
      featuredPgs.forEach((pg) => {
        annualFeaturedQty += annualPgMap[pg.id]?.quantity || 0;
        annualFeaturedVal += annualPgMap[pg.id]?.value || 0;
      });

      return {
        partyId,
        partyName,
        city,
        isFeatured,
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

    // Default structure when no record exists yet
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
      partyId,
      partyName,
      city,
      isFeatured,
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

  // Calculate summary totals
  let grandProjQty = 0;
  let grandProjVal = 0;
  let featuredPartiesProjQty = 0;
  let featuredPartiesProjVal = 0;
  let nonFeaturedPartiesProjQty = 0;
  let nonFeaturedPartiesProjVal = 0;
  let featuredPgsProjQty = 0;
  let featuredPgsProjVal = 0;

  matrices.forEach((m) => {
    grandProjQty += m.annualTotal.totalQuantity;
    grandProjVal += m.annualTotal.totalValue;

    featuredPgsProjQty += m.annualTotal.featuredProductGroupsTotal?.quantity || 0;
    featuredPgsProjVal += m.annualTotal.featuredProductGroupsTotal?.value || 0;

    if (m.isFeatured) {
      featuredPartiesProjQty += m.annualTotal.totalQuantity;
      featuredPartiesProjVal += m.annualTotal.totalValue;
    } else {
      nonFeaturedPartiesProjQty += m.annualTotal.totalQuantity;
      nonFeaturedPartiesProjVal += m.annualTotal.totalValue;
    }
  });

  const summary = {
    totalParties: matrices.length,
    featuredPartiesCount: matrices.filter((m) => m.isFeatured).length,
    nonFeaturedPartiesCount: matrices.filter((m) => !m.isFeatured).length,
    featuredProductGroupsCount: featuredPgs.length,
    totalProductGroupsCount: productGroups.length,
    grandTotal: {
      quantity: grandProjQty,
      value: grandProjVal,
    },
    featuredPartiesTotal: {
      quantity: featuredPartiesProjQty,
      value: featuredPartiesProjVal,
    },
    nonFeaturedPartiesTotal: {
      quantity: nonFeaturedPartiesProjQty,
      value: nonFeaturedPartiesProjVal,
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
 * Updates a single cell target in 3D party matrix
 */
async function updatePartyProjectionCell(payload, userId) {
  const { PartyProjection, Party } = getModels();
  const { financialYear } = parseFinancialYear(payload.financial_year || payload.financialYear);
  const { partyId, monthKey, productGroupId, quantity, value } = payload;

  const party = await Party.findById(partyId).select('party_name billing_address').lean();
  if (!party) {
    throw new Error(`Party not found with id: ${partyId}`);
  }

  const productGroups = await getAvailableProductGroups();
  const pgMatch = productGroups.find((p) => String(p.id) === String(productGroupId)) || {
    id: productGroupId,
    label: productGroupId,
  };

  let doc = await PartyProjection.findOne({
    financial_year: financialYear,
    party: partyId,
    deletedAt: null,
  });

  if (!doc) {
    doc = new PartyProjection({
      financial_year: financialYear,
      party: partyId,
      party_name: party.party_name,
      city: party.billing_address?.city || '',
      months: createEmptyMonthsStructure(productGroups),
      created_by: userId,
    });
  }

  // Find target month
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

  // Recalculate month row total
  targetMonth.total_quantity = targetMonth.product_groups.reduce(
    (sum, p) => sum + (p.quantity || 0),
    0
  );
  targetMonth.total_value = targetMonth.product_groups.reduce(
    (sum, p) => sum + (p.value || 0),
    0
  );

  // Recalculate annual rollups
  doc.annual_total = computeAnnualTotal(doc.months, productGroups);
  doc.updated_by = userId;

  await doc.save();

  return {
    ok: true,
    partyId,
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
  getAvailableProductGroups,
  getPartyProjectionsMatrix,
  updatePartyProjectionCell,
};
