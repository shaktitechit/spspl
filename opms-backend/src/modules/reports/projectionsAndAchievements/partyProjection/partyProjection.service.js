/**
 * @fileoverview Service for 3D Party Projections Planner (Party × Month × Product Group)
 * @module modules/reports/projectionsAndAchievements/partyProjection/partyProjection.service
 */
const { getModels } = require('../../../../data/mongoRegistry');
const { ApiError } = require('../../../../utils/ApiError');
const {
  FINANCIAL_MONTHS,
  DEFAULT_PRODUCT_GROUPS,
  parseFinancialYear,
} = require('../shared/financialYear.util');
const {
  getProjectionConfig,
  updateProjectionConfig,
  getProjectionMode,
  getTrackedProductGroups,
  getEligibleProductGroups,
  addTrackedProductGroups,
  removeTrackedProductGroup,
} = require('../shared/projectionConfig.helper');

/**
 * Resolves all active product groups from DB (used as name-lookup when saving cells).
 */
async function getAvailableProductGroups() {
  const { ProductGroup } = getModels();
  if (ProductGroup) {
    const list = await ProductGroup.find({ deletedAt: null, is_active: true })
      .select('_id name description')
      .lean();
    if (list && list.length > 0) {
      return list.map((g) => ({
        id: String(g._id),
        label: g.name,
        shortLabel: g.name.substring(0, 4).toUpperCase(),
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
  const pgRegistry = new Map();
  productGroups.forEach((pg) => {
    pgRegistry.set(String(pg.id), pg.label);
  });
  months.forEach((m) => {
    (m.product_groups || []).forEach((p) => {
      const id = String(p.product_group_id);
      if (!pgRegistry.has(id)) {
        pgRegistry.set(id, p.product_group_name || id);
      }
    });
  });

  const annualPgs = Array.from(pgRegistry.entries()).map(([pgId, pgLabel]) => {
    let q = 0;
    let v = 0;
    months.forEach((m) => {
      const match = (m.product_groups || []).find(
        (p) => String(p.product_group_id) === pgId
      );
      if (match) {
        q += match.quantity || 0;
        v += match.value || 0;
      }
    });
    return {
      product_group_id: pgId,
      product_group_name: pgLabel,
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
 * Returns explicitly tracked parties for Party Projections & Party Performance in a given FY.
 * Roster source of truth: active (deletedAt: null) PartyProjection documents for that financial_year.
 */
async function getTrackedParties(financialYearInput, query = {}) {
  const { PartyProjection } = getModels();
  const { financialYear } = parseFinancialYear(financialYearInput);

  const docs = await PartyProjection.find({
    financial_year: financialYear,
    deletedAt: null,
  })
    .populate({
      path: 'party',
      select: '_id party_name billing_address party_type is_active assigned_users',
      populate: {
        path: 'assigned_users',
        select: '_id name email department is_active',
      },
    })
    .lean();

  let parties = docs
    .map((doc) => {
      const populated =
        doc.party && typeof doc.party === 'object' && doc.party._id
          ? doc.party
          : null;
      const rawId = populated ? populated._id : doc.party;
      if (!rawId) return null;

      const assignedUsersMap = new Map();
      const rawAssigned = Array.isArray(populated?.assigned_users)
        ? populated.assigned_users
        : [];
      rawAssigned.forEach((u) => {
        if (!u || typeof u !== 'object' || !u._id) return;
        const uid = String(u._id);
        if (!assignedUsersMap.has(uid)) {
          assignedUsersMap.set(uid, {
            id: uid,
            name: u.name || u.email || 'Unknown User',
          });
        }
      });

      return {
        _id: rawId,
        partyId: String(rawId),
        partyName: populated?.party_name || doc.party_name || 'Unknown Party',
        city: populated?.billing_address?.city || doc.city || 'Unassigned',
        partyType: populated?.party_type || 'customer',
        isActive: populated ? Boolean(populated.is_active) : true,
        assignedUsers: Array.from(assignedUsersMap.values()),
        projectionDoc: doc,
      };
    })
    .filter(Boolean);

  if (query.party_id) {
    const targetId = String(query.party_id);
    parties = parties.filter((p) => p.partyId === targetId);
  }

  if (query.city && query.city !== 'all') {
    const targetCity = String(query.city).trim().toLowerCase();
    parties = parties.filter((p) => p.city.trim().toLowerCase() === targetCity);
  }

  if (query.search && String(query.search).trim()) {
    const q = String(query.search).trim().toLowerCase();
    parties = parties.filter(
      (p) =>
        p.partyName.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q)
    );
  }

  parties.sort((a, b) => a.partyName.localeCompare(b.partyName));
  return parties;
}

/**
 * Returns all active parties eligible to be added to Party Projections for a given FY,
 * annotated with whether each party is already added for that FY.
 */
async function getEligiblePartiesForProjections(query = {}) {
  const { Party, PartyProjection } = getModels();
  const { financialYear } = parseFinancialYear(query.financial_year || query.financialYear);

  const partyFilter = { deletedAt: null, is_active: true };
  if (query.city && query.city !== 'all') {
    partyFilter['billing_address.city'] = new RegExp(`^${String(query.city).trim()}$`, 'i');
  }
  if (query.search && String(query.search).trim()) {
    const s = String(query.search).trim();
    partyFilter.$or = [
      { party_name: new RegExp(s, 'i') },
      { 'billing_address.city': new RegExp(s, 'i') },
      { state: new RegExp(s, 'i') },
    ];
  }

  const [parties, existingDocs] = await Promise.all([
    Party.find(partyFilter)
      .select('_id party_name billing_address state party_type gst_no')
      .sort({ party_name: 1 })
      .lean(),
    PartyProjection.find({ financial_year: financialYear, deletedAt: null })
      .select('party')
      .lean(),
  ]);

  const addedIdSet = new Set(existingDocs.map((d) => String(d.party)));

  return {
    financialYear,
    parties: parties.map((p) => ({
      id: String(p._id),
      name: p.party_name,
      city: p.billing_address?.city || '',
      state: p.billing_address?.state || p.state || '',
      partyType: p.party_type || 'customer',
      gstNo: p.gst_no || '',
      isAdded: addedIdSet.has(String(p._id)),
    })),
  };
}

/**
 * Adds one or more active parties to Party Projections (and Party Performance) for a given FY.
 * Restores soft-deleted PartyProjection docs if previously removed.
 */
async function addPartiesToProjections(payload = {}, userId) {
  const { Party, PartyProjection } = getModels();
  const { financialYear } = parseFinancialYear(payload.financial_year || payload.financialYear);
  const rawIds = Array.isArray(payload.partyIds)
    ? payload.partyIds
    : payload.partyId
      ? [payload.partyId]
      : [];

  const uniqueIds = [...new Set(rawIds.map((id) => String(id).trim()).filter(Boolean))];
  if (uniqueIds.length === 0) {
    throw new ApiError(400, 'At least one partyId is required');
  }

  const parties = await Party.find({
    _id: { $in: uniqueIds },
    deletedAt: null,
    is_active: true,
  })
    .select('_id party_name billing_address')
    .lean();

  if (parties.length === 0) {
    throw new ApiError(404, 'No active parties found for the provided partyIds');
  }

  const trackedProductGroups = await getTrackedProductGroups(financialYear, 'party');
  let addedCount = 0;
  let restoredCount = 0;
  let skippedCount = 0;

  for (const p of parties) {
    const activeDoc = await PartyProjection.findOne({
      financial_year: financialYear,
      party: p._id,
      deletedAt: null,
    });

    if (activeDoc) {
      skippedCount += 1;
      continue;
    }

    const deletedDoc = await PartyProjection.findOne({
      financial_year: financialYear,
      party: p._id,
      deletedAt: { $ne: null },
    })
      .withDeleted()
      .sort({ updatedAt: -1 });

    if (deletedDoc) {
      deletedDoc.party_name = p.party_name;
      deletedDoc.city = p.billing_address?.city || '';
      if (userId) deletedDoc.updated_by = userId;
      await deletedDoc.restore();
      restoredCount += 1;
      continue;
    }

    const emptyMonths = createEmptyMonthsStructure(trackedProductGroups);
    const newDoc = new PartyProjection({
      financial_year: financialYear,
      party: p._id,
      party_name: p.party_name,
      city: p.billing_address?.city || '',
      months: emptyMonths,
      annual_total: computeAnnualTotal(emptyMonths, trackedProductGroups),
      created_by: userId,
      updated_by: userId,
    });
    await newDoc.save();
    addedCount += 1;
  }

  return {
    ok: true,
    financialYear,
    addedCount,
    restoredCount,
    skippedCount,
  };
}

/**
 * Removes (soft-deletes) a party from Party Projections & Party Performance for a given FY.
 */
async function removePartyFromProjections(partyId, query = {}, userId) {
  const { PartyProjection } = getModels();
  const { financialYear } = parseFinancialYear(query.financial_year || query.financialYear);

  if (!partyId) {
    throw new ApiError(400, 'partyId is required');
  }

  const doc = await PartyProjection.findOne({
    financial_year: financialYear,
    party: partyId,
    deletedAt: null,
  });

  if (!doc) {
    throw new ApiError(404, 'Party is not in Party Projections for this Financial Year');
  }

  if (userId) doc.updated_by = userId;
  await doc.softDelete();

  return {
    ok: true,
    financialYear,
    partyId: String(partyId),
  };
}

async function getEligibleProductGroupsForPartyProjections(query = {}) {
  return getEligibleProductGroups(query.financial_year || query.financialYear, 'party', query);
}

async function addProductGroupsToPartyProjections(payload = {}, userId) {
  return addTrackedProductGroups(
    payload.financial_year || payload.financialYear,
    'party',
    payload.productGroupIds || payload.productGroupId,
    userId
  );
}

async function removeProductGroupFromPartyProjections(productGroupId, query = {}, userId) {
  return removeTrackedProductGroup(
    query.financial_year || query.financialYear,
    'party',
    productGroupId,
    userId
  );
}

/**
 * Fetches 3D Party Projections matrix for a given FY (explicitly tracked parties & PGs only).
 * Visible month/annual totals sum only the currently tracked Product Group columns.
 */
async function getPartyProjectionsMatrix(query = {}) {
  const { financialYear } = parseFinancialYear(query.financial_year || query.financialYear);
  const [productGroups, config, trackedParties] = await Promise.all([
    getTrackedProductGroups(financialYear, 'party'),
    getProjectionConfig(financialYear, 'party'),
    getTrackedParties(financialYear, { city: query.city, search: query.search }),
  ]);
  const { projectionMode, dataType, gstMode } = config;

  const trackedPgIdSet = new Set(productGroups.map((pg) => pg.id));

  const matrices = trackedParties.map((p) => {
    const existing = p.projectionDoc;
    const existingMonthsByKey = new Map();
    (existing?.months || []).forEach((m) => {
      existingMonthsByKey.set(m.month_key, m);
    });

    const annualPgMap = {};
    productGroups.forEach((pg) => {
      annualPgMap[pg.id] = { quantity: 0, value: 0 };
    });

    let annualQty = 0;
    let annualVal = 0;

    const mappedMonths = FINANCIAL_MONTHS.map((monthDef) => {
      const storedMonth = existingMonthsByKey.get(monthDef.key);
      const pgMap = {};
      productGroups.forEach((pg) => {
        pgMap[pg.id] = { quantity: 0, value: 0 };
      });

      (storedMonth?.product_groups || []).forEach((pg) => {
        const pgId = String(pg.product_group_id);
        if (!trackedPgIdSet.has(pgId)) return;
        pgMap[pgId] = {
          quantity: pg.quantity || 0,
          value: pg.value || 0,
        };
      });

      let monthQty = 0;
      let monthVal = 0;
      productGroups.forEach((pg) => {
        const cell = pgMap[pg.id];
        monthQty += cell.quantity;
        monthVal += cell.value;
        annualPgMap[pg.id].quantity += cell.quantity;
        annualPgMap[pg.id].value += cell.value;
      });

      annualQty += monthQty;
      annualVal += monthVal;

      return {
        monthKey: monthDef.key,
        monthLabel: monthDef.label,
        quarter: storedMonth?.quarter || monthDef.quarter,
        productGroups: pgMap,
        totalQuantity: monthQty,
        totalValue: monthVal,
      };
    });

    return {
      partyId: p.partyId,
      partyName: p.partyName,
      city: p.city,
      months: mappedMonths,
      annualTotal: {
        productGroups: annualPgMap,
        totalQuantity: annualQty,
        totalValue: annualVal,
      },
    };
  });

  let grandProjQty = 0;
  let grandProjVal = 0;
  matrices.forEach((m) => {
    grandProjQty += m.annualTotal.totalQuantity;
    grandProjVal += m.annualTotal.totalValue;
  });

  const summary = {
    totalParties: matrices.length,
    totalProductGroupsCount: productGroups.length,
    grandTotal: {
      quantity: grandProjQty,
      value: grandProjVal,
    },
  };

  return {
    financialYear,
    projectionMode,
    dataType,
    gstMode,
    productGroups,
    matrices,
    summary,
  };
}

/**
 * Updates persisted projection config (projectionMode, dataType, gstMode)
 * for Party Projections (and synced Party Performance)
 */
async function updatePartyProjectionConfig(payload, userId) {
  const fyInput = payload.financial_year || payload.financialYear;
  return updateProjectionConfig(fyInput, 'party', payload, userId);
}

/**
 * Atomically updates a block of cells for a single Party in the 3D matrix.
 * Enforces persisted projectionMode: only updates the active metric ('value' or 'quantity'),
 * preserving the inactive metric and any non-included product groups in DB.
 */
async function updatePartyProjectionBlock(payload, userId) {
  const { PartyProjection, Party } = getModels();
  const { financialYear } = parseFinancialYear(payload.financial_year || payload.financialYear);
  const { partyId, cells, projectionMode: clientMode } = payload;

  if (!partyId) {
    throw new ApiError(400, 'partyId is required');
  }
  if (!Array.isArray(cells)) {
    throw new ApiError(400, 'cells array is required');
  }

  const activeMode = await getProjectionMode(financialYear, 'party');
  if (clientMode && clientMode !== activeMode) {
    throw new ApiError(
      409,
      `Projection mode is currently "${activeMode}". Please refresh and try again.`
    );
  }

  const validMonthKeys = new Set(FINANCIAL_MONTHS.map((m) => m.key));
  for (const c of cells) {
    if (!c || !validMonthKeys.has(c.monthKey)) {
      throw new ApiError(400, `Invalid monthKey: ${c?.monthKey}`);
    }
    if (!c.productGroupId) {
      throw new ApiError(400, 'productGroupId is required for every cell');
    }
    const rawAmount = activeMode === 'value' ? c.value : c.quantity;
    const num = Number(rawAmount);
    if (rawAmount === undefined || rawAmount === null || !Number.isFinite(num) || num < 0) {
      throw new ApiError(
        400,
        `Invalid ${activeMode} for ${c.monthKey}/${c.productGroupId}: must be a non-negative number`
      );
    }
  }

  const party = await Party.findById(partyId).select('party_name billing_address').lean();
  if (!party) {
    throw new ApiError(404, `Party not found with id: ${partyId}`);
  }

  const productGroups = await getAvailableProductGroups();
  const pgById = new Map(productGroups.map((pg) => [String(pg.id), pg]));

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

  for (const c of cells) {
    const pgIdStr = String(c.productGroupId);
    const pgMatch = pgById.get(pgIdStr) || { id: pgIdStr, label: pgIdStr };

    let targetMonth = doc.months.find((m) => m.month_key === c.monthKey);
    if (!targetMonth) {
      const fm = FINANCIAL_MONTHS.find((m) => m.key === c.monthKey);
      doc.months.push({
        month_key: c.monthKey,
        month_number: fm.monthNumber,
        quarter: fm.quarter,
        product_groups: [],
        total_quantity: 0,
        total_value: 0,
      });
      targetMonth = doc.months[doc.months.length - 1];
    }

    let cell = targetMonth.product_groups.find(
      (pg) => String(pg.product_group_id) === pgIdStr
    );

    const parsedAmount = Number(activeMode === 'value' ? c.value : c.quantity);

    if (cell) {
      cell.product_group_name = pgMatch.label;
      if (activeMode === 'value') {
        cell.value = parsedAmount;
      } else {
        cell.quantity = parsedAmount;
      }
    } else {
      targetMonth.product_groups.push({
        product_group_id: pgIdStr,
        product_group_name: pgMatch.label,
        quantity: activeMode === 'quantity' ? parsedAmount : 0,
        value: activeMode === 'value' ? parsedAmount : 0,
      });
    }
  }

  doc.months.forEach((m) => {
    m.total_quantity = (m.product_groups || []).reduce(
      (sum, p) => sum + (p.quantity || 0),
      0
    );
    m.total_value = (m.product_groups || []).reduce(
      (sum, p) => sum + (p.value || 0),
      0
    );
  });

  doc.annual_total = computeAnnualTotal(doc.months, productGroups);
  doc.updated_by = userId;

  await doc.save();

  return {
    ok: true,
    partyId,
    financialYear,
    projectionMode: activeMode,
    updatedCount: cells.length,
    annualTotal: doc.annual_total,
  };
}

/**
 * Updates a single cell target in 3D party matrix (preserves inactive metric per projectionMode)
 */
async function updatePartyProjectionCell(payload, userId) {
  const { PartyProjection, Party } = getModels();
  const { financialYear } = parseFinancialYear(payload.financial_year || payload.financialYear);
  const { partyId, monthKey, productGroupId, quantity, value } = payload;

  const activeMode = await getProjectionMode(financialYear, 'party');
  const party = await Party.findById(partyId).select('party_name billing_address').lean();
  if (!party) {
    throw new ApiError(404, `Party not found with id: ${partyId}`);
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

  let targetMonth = doc.months.find((m) => m.month_key === monthKey);
  if (!targetMonth) {
    const fm = FINANCIAL_MONTHS.find((m) => m.key === monthKey) || {
      monthNumber: 4,
      quarter: 'Q1',
    };
    doc.months.push({
      month_key: monthKey,
      month_number: fm.monthNumber,
      quarter: fm.quarter,
      product_groups: [],
      total_quantity: 0,
      total_value: 0,
    });
    targetMonth = doc.months[doc.months.length - 1];
  }

  let cell = targetMonth.product_groups.find(
    (pg) => String(pg.product_group_id) === String(productGroupId)
  );

  if (cell) {
    if (activeMode === 'quantity' && quantity !== undefined) {
      cell.quantity = Math.max(0, Number(quantity) || 0);
    } else if (activeMode === 'value' && value !== undefined) {
      cell.value = Math.max(0, Number(value) || 0);
    }
  } else {
    targetMonth.product_groups.push({
      product_group_id: productGroupId,
      product_group_name: pgMatch.label,
      quantity: activeMode === 'quantity' ? Math.max(0, Number(quantity) || 0) : 0,
      value: activeMode === 'value' ? Math.max(0, Number(value) || 0) : 0,
    });
    cell = targetMonth.product_groups[targetMonth.product_groups.length - 1];
  }

  targetMonth.total_quantity = targetMonth.product_groups.reduce(
    (sum, p) => sum + (p.quantity || 0),
    0
  );
  targetMonth.total_value = targetMonth.product_groups.reduce(
    (sum, p) => sum + (p.value || 0),
    0
  );

  doc.annual_total = computeAnnualTotal(doc.months, productGroups);
  doc.updated_by = userId;

  await doc.save();

  return {
    ok: true,
    partyId,
    monthKey,
    productGroupId,
    projectionMode: activeMode,
    updatedQuantity: cell.quantity,
    updatedValue: cell.value,
    monthTotalQuantity: targetMonth.total_quantity,
    monthTotalValue: targetMonth.total_value,
    annualTotal: doc.annual_total,
  };
}

module.exports = {
  getAvailableProductGroups,
  getTrackedParties,
  getEligiblePartiesForProjections,
  addPartiesToProjections,
  removePartyFromProjections,
  getEligibleProductGroupsForPartyProjections,
  addProductGroupsToPartyProjections,
  removeProductGroupFromPartyProjections,
  getPartyProjectionsMatrix,
  updatePartyProjectionConfig,
  updatePartyProjectionBlock,
  updatePartyProjectionCell,
};
