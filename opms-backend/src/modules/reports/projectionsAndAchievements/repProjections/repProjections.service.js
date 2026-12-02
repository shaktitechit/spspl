/**
 * @fileoverview Service for Sheet 4: Sales Rep 3D Projections Planner (Rep × Month × Product Group)
 * @module modules/reports/projectionsAndAchievements/repProjections/repProjections.service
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
 * Returns explicitly tracked users for Sales Rep Projections & Performance in a given Financial Year.
 * Roster source of truth: active (deletedAt: null) RepProjection documents for that financial_year.
 */
async function getTrackedSalesReps(financialYearInput, search = '') {
  const { RepProjection } = getModels();
  const { financialYear } = parseFinancialYear(financialYearInput);

  const docs = await RepProjection.find({
    financial_year: financialYear,
    deletedAt: null,
  })
    .populate('sales_person', '_id name email department is_active')
    .lean();

  let reps = docs
    .map((doc) => {
      const populated =
        doc.sales_person && typeof doc.sales_person === 'object' && doc.sales_person._id
          ? doc.sales_person
          : null;
      const rawId = populated ? populated._id : doc.sales_person;
      if (!rawId) return null;

      return {
        _id: rawId,
        repId: String(rawId),
        name: populated?.name || doc.sales_person_name || 'Unknown User',
        email: populated?.email || '',
        department: populated?.department || '',
        isActive: populated ? Boolean(populated.is_active) : true,
        projectionDoc: doc,
      };
    })
    .filter(Boolean);

  if (search && String(search).trim()) {
    const q = String(search).trim().toLowerCase();
    reps = reps.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.department.toLowerCase().includes(q)
    );
  }

  reps.sort((a, b) => a.name.localeCompare(b.name));
  return reps;
}

/**
 * Returns all active users eligible to be added to Sales Rep Projections for a given FY,
 * annotated with whether each user is already added for that FY.
 */
async function getEligibleUsersForRepProjections(query = {}) {
  const { User, RepProjection } = getModels();
  const { financialYear } = parseFinancialYear(query.financial_year || query.financialYear);

  const userFilter = { is_active: true };
  if (query.department && query.department !== 'all') {
    userFilter.department = String(query.department).trim().toLowerCase();
  }
  if (query.search && String(query.search).trim()) {
    const s = String(query.search).trim();
    userFilter.$or = [
      { name: new RegExp(s, 'i') },
      { email: new RegExp(s, 'i') },
      { department: new RegExp(s, 'i') },
    ];
  }

  const [users, existingDocs] = await Promise.all([
    User.find(userFilter).select('_id name email phone department').sort({ name: 1 }).lean(),
    RepProjection.find({ financial_year: financialYear, deletedAt: null })
      .select('sales_person')
      .lean(),
  ]);

  const addedIdSet = new Set(existingDocs.map((d) => String(d.sales_person)));

  const mapped = users.map((u) => ({
    id: String(u._id),
    name: u.name,
    email: u.email || '',
    phone: u.phone || '',
    department: u.department || '',
    isAdded: addedIdSet.has(String(u._id)),
  }));

  // Sort 'sales' department first, then alphabetically by name
  mapped.sort((a, b) => {
    const aSales = a.department === 'sales' ? 0 : 1;
    const bSales = b.department === 'sales' ? 0 : 1;
    if (aSales !== bSales) return aSales - bSales;
    return a.name.localeCompare(b.name);
  });

  return {
    financialYear,
    users: mapped,
  };
}

/**
 * Adds one or more active users to Sales Rep Projections (and therefore Rep Performance)
 * for a given Financial Year. Restores soft-deleted docs if previously removed.
 */
async function addUsersToRepProjections(payload = {}, userId) {
  const { User, RepProjection } = getModels();
  const { financialYear } = parseFinancialYear(payload.financial_year || payload.financialYear);
  const rawIds = Array.isArray(payload.userIds)
    ? payload.userIds
    : payload.userId
      ? [payload.userId]
      : [];

  const uniqueIds = [...new Set(rawIds.map((id) => String(id).trim()).filter(Boolean))];
  if (uniqueIds.length === 0) {
    throw new ApiError(400, 'At least one userId is required');
  }

  const users = await User.find({
    _id: { $in: uniqueIds },
    is_active: true,
  })
    .select('_id name email department')
    .lean();

  if (users.length === 0) {
    throw new ApiError(404, 'No active users found for the provided userIds');
  }

  const trackedProductGroups = await getTrackedProductGroups(financialYear, 'rep');
  let addedCount = 0;
  let restoredCount = 0;
  let skippedCount = 0;

  for (const u of users) {
    const activeDoc = await RepProjection.findOne({
      financial_year: financialYear,
      sales_person: u._id,
      deletedAt: null,
    });

    if (activeDoc) {
      skippedCount += 1;
      continue;
    }

    const deletedDoc = await RepProjection.findOne({
      financial_year: financialYear,
      sales_person: u._id,
      deletedAt: { $ne: null },
    })
      .withDeleted()
      .sort({ updatedAt: -1 });

    if (deletedDoc) {
      deletedDoc.sales_person_name = u.name;
      if (userId) deletedDoc.updated_by = userId;
      await deletedDoc.restore();
      restoredCount += 1;
      continue;
    }

    const emptyMonths = createEmptyRepMonthsStructure(trackedProductGroups);
    const newDoc = new RepProjection({
      financial_year: financialYear,
      sales_person: u._id,
      sales_person_name: u.name,
      months: emptyMonths,
      annual_total: computeRepAnnualTotal(emptyMonths, trackedProductGroups),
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
 * Removes (soft-deletes) a user from Sales Rep Projections & Rep Performance for a given FY.
 */
async function removeUserFromRepProjections(repId, query = {}, userId) {
  const { RepProjection } = getModels();
  const { financialYear } = parseFinancialYear(query.financial_year || query.financialYear);

  if (!repId) {
    throw new ApiError(400, 'repId is required');
  }

  const doc = await RepProjection.findOne({
    financial_year: financialYear,
    sales_person: repId,
    deletedAt: null,
  });

  if (!doc) {
    throw new ApiError(404, 'User is not in Sales Rep Projections for this Financial Year');
  }

  if (userId) doc.updated_by = userId;
  await doc.softDelete();

  return {
    ok: true,
    financialYear,
    repId: String(repId),
  };
}

async function getEligibleProductGroupsForRepProjections(query = {}) {
  return getEligibleProductGroups(query.financial_year || query.financialYear, 'rep', query);
}

async function addProductGroupsToRepProjections(payload = {}, userId) {
  return addTrackedProductGroups(
    payload.financial_year || payload.financialYear,
    'rep',
    payload.productGroupIds || payload.productGroupId,
    userId
  );
}

async function removeProductGroupFromRepProjections(productGroupId, query = {}, userId) {
  return removeTrackedProductGroup(
    query.financial_year || query.financialYear,
    'rep',
    productGroupId,
    userId
  );
}

/**
 * Fetches 3D Sales Rep Projections Matrix for given financial year
 * (explicitly tracked users & tracked Product Group columns only).
 */
async function getRepProjectionsMatrix(query = {}) {
  const { financialYear } = parseFinancialYear(query.financial_year || query.financialYear);
  const [productGroups, config, trackedReps] = await Promise.all([
    getTrackedProductGroups(financialYear, 'rep'),
    getProjectionConfig(financialYear, 'rep'),
    getTrackedSalesReps(financialYear, query.search),
  ]);
  const { projectionMode, dataType, gstMode } = config;

  const trackedPgIdSet = new Set(productGroups.map((pg) => pg.id));

  const matrices = trackedReps.map((rep) => {
    const repId = rep.repId;
    const repName = rep.name;
    const existing = rep.projectionDoc;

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
      repId,
      repName,
      email: rep.email,
      department: rep.department,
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
    totalReps: matrices.length,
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
 * for Sales Rep Projections (and synced Sales Rep Performance)
 */
async function updateRepProjectionConfig(payload, userId) {
  const fyInput = payload.financial_year || payload.financialYear;
  return updateProjectionConfig(fyInput, 'rep', payload, userId);
}

/**
 * Atomically updates a block of cells for a single Sales Rep in the 3D matrix.
 * Enforces persisted projectionMode: only updates the active metric ('value' or 'quantity'),
 * preserving the inactive metric and any non-included product groups in DB.
 */
async function updateRepProjectionBlock(payload, userId) {
  const { RepProjection, User } = getModels();
  const { financialYear } = parseFinancialYear(payload.financial_year || payload.financialYear);
  const { repId, cells, projectionMode: clientMode } = payload;

  if (!repId) {
    throw new ApiError(400, 'repId is required');
  }
  if (!Array.isArray(cells)) {
    throw new ApiError(400, 'cells array is required');
  }

  const activeMode = await getProjectionMode(financialYear, 'rep');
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

  const rep = await User.findById(repId).select('name email').lean();
  if (!rep) {
    throw new ApiError(404, `Sales representative not found with id: ${repId}`);
  }

  const productGroups = await getAvailableProductGroups();
  const pgById = new Map(productGroups.map((pg) => [String(pg.id), pg]));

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

  doc.annual_total = computeRepAnnualTotal(doc.months, productGroups);
  doc.updated_by = userId;

  await doc.save();

  return {
    ok: true,
    repId,
    financialYear,
    projectionMode: activeMode,
    updatedCount: cells.length,
    annualTotal: doc.annual_total,
  };
}

/**
 * Updates a single cell target in 3D Sales Rep Matrix (preserves inactive metric per projectionMode)
 */
async function updateRepProjectionCell(payload, userId) {
  const { RepProjection, User } = getModels();
  const { financialYear } = parseFinancialYear(payload.financial_year || payload.financialYear);
  const { repId, monthKey, productGroupId, quantity, value } = payload;

  const activeMode = await getProjectionMode(financialYear, 'rep');
  const rep = await User.findById(repId).select('name email').lean();
  if (!rep) {
    throw new ApiError(404, `Sales representative not found with id: ${repId}`);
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

  doc.annual_total = computeRepAnnualTotal(doc.months, productGroups);
  doc.updated_by = userId;

  await doc.save();

  return {
    ok: true,
    repId,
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
  getTrackedSalesReps,
  getEligibleUsersForRepProjections,
  addUsersToRepProjections,
  removeUserFromRepProjections,
  getEligibleProductGroupsForRepProjections,
  addProductGroupsToRepProjections,
  removeProductGroupFromRepProjections,
  getRepProjectionsMatrix,
  updateRepProjectionConfig,
  updateRepProjectionBlock,
  updateRepProjectionCell,
};
