/**
 * @fileoverview Dedicated module for Party-Assigned User Share Attribution.
 *
 * Flow:
 * 1. For each user, resolve all parties they are assigned to (`Party.assigned_users`).
 * 2. For each party, count the total number of unique assigned users (`N`).
 * 3. Fetch eligible orders for those parties within the effective date range.
 * 4. Allot each user's equal share (`qty / N`, `val / N`) across months & product groups.
 *
 * @module modules/reports/projectionsAndAchievements/shared/partyAssignedAttribution.service
 */
const { getModels } = require('../../../../data/mongoRegistry');
const {
  buildOrderDateFilter,
  shouldIncludeOrderForReport,
  resolveOrderEventDate,
  isDateWithinRange,
  computeOrderLineAchievement,
  resolveMatchedProductGroupId,
} = require('./orderAchievement.util');

/**
 * Adds quantity and value to a rep/sales-person bucket across month,
 * monthly product-group, all-year product-group, and annual totals.
 */
function addOrderItemToRepData(repData, mKey, pgId, qty, val) {
  if (repData.monthly[mKey]) {
    repData.monthly[mKey].quantity += qty;
    repData.monthly[mKey].value += val;
  }

  if (
    pgId &&
    repData.monthlyProductGroups[mKey] &&
    repData.monthlyProductGroups[mKey][pgId]
  ) {
    repData.monthlyProductGroups[mKey][pgId].quantity += qty;
    repData.monthlyProductGroups[mKey][pgId].value += val;
  }

  if (pgId && repData.productGroups[pgId]) {
    repData.productGroups[pgId].quantity += qty;
    repData.productGroups[pgId].value += val;
  }

  repData.totalQuantity += qty;
  repData.totalValue += val;
}

/**
 * Resolves party -> assigned users and user -> assigned parties maps.
 * Each party's `assignedCount` is the total number of unique users assigned to that party,
 * and `shareRatio` is `1 / assignedCount`.
 */
async function buildUserPartyAssignments({ partyIds = null, userIds = null, includeAllAssignedParties = false } = {}) {
  const { Party } = getModels();

  const partyFilter = { deletedAt: null };
  if (Array.isArray(partyIds)) {
    if (partyIds.length === 0) {
      return {
        userToPartiesMap: new Map(),
        partyToUsersMap: new Map(),
        discoveredUsersMap: new Map(),
        matchedPartyObjectIds: [],
      };
    }
    partyFilter._id = { $in: partyIds };
  } else if (includeAllAssignedParties) {
    partyFilter['assigned_users.0'] = { $exists: true };
  } else if (Array.isArray(userIds)) {
    if (userIds.length === 0) {
      return {
        userToPartiesMap: new Map(),
        partyToUsersMap: new Map(),
        discoveredUsersMap: new Map(),
        matchedPartyObjectIds: [],
      };
    }
    partyFilter.assigned_users = { $in: userIds };
  }

  const parties = await Party.find(partyFilter)
    .select('_id party_name assigned_users')
    .populate('assigned_users', '_id name email department is_active')
    .lean();

  const userToPartiesMap = new Map();
  const partyToUsersMap = new Map();
  const discoveredUsersMap = new Map();
  const matchedPartyObjectIds = [];

  parties.forEach((party) => {
    const pId = String(party._id);
    const uniqueUsers = [];
    const seenUserIds = new Set();

    (party.assigned_users || []).forEach((u) => {
      if (!u) return;
      const isPopulated = typeof u === 'object' && u._id;
      const uid = String(isPopulated ? u._id : u);
      if (!uid || seenUserIds.has(uid)) return;
      seenUserIds.add(uid);

      const userObj = {
        _id: isPopulated ? u._id : u,
        repId: uid,
        name: isPopulated ? (u.name || u.email || 'Unknown User') : 'Unknown User',
        email: isPopulated ? (u.email || '') : '',
        department: isPopulated ? (u.department || '') : '',
        isActive: isPopulated ? Boolean(u.is_active) : true,
      };
      uniqueUsers.push(userObj);
      if (!discoveredUsersMap.has(uid)) {
        discoveredUsersMap.set(uid, userObj);
      }
    });

    const assignedCount = uniqueUsers.length;
    const shareRatio = assignedCount > 0 ? 1 / assignedCount : 0;
    const assignedUserIds = uniqueUsers.map((u) => u.repId);

    partyToUsersMap.set(pId, {
      partyId: pId,
      partyName: party.party_name || 'Unknown Party',
      assignedUsers: uniqueUsers,
      assignedUserIds,
      assignedCount,
      shareRatio,
    });

    if (assignedCount > 0) {
      matchedPartyObjectIds.push(party._id);
      uniqueUsers.forEach((u) => {
        if (!userToPartiesMap.has(u.repId)) {
          userToPartiesMap.set(u.repId, []);
        }
        userToPartiesMap.get(u.repId).push({
          partyId: pId,
          partyName: party.party_name || 'Unknown Party',
          assignedCount,
          shareRatio,
        });
      });
    }
  });

  return {
    userToPartiesMap,
    partyToUsersMap,
    discoveredUsersMap,
    matchedPartyObjectIds,
  };
}

/**
 * Fetches eligible commercial orders and product lookup maps for a set of parties.
 */
async function fetchPartyOrdersAndProducts({
  partyIds,
  dataType,
  effectiveStartDate,
  effectiveEndDate,
  orderSelect,
}) {
  const { Order, Product } = getModels();
  const productToGroupMap = new Map();
  const productTypeMap = new Map();

  if (!Array.isArray(partyIds) || partyIds.length === 0) {
    return { orders: [], productToGroupMap, productTypeMap };
  }

  const orderMatch = {
    deletedAt: null,
    status: { $nin: ['draft', 'cancelled'] },
    party: { $in: partyIds },
    $and: [buildOrderDateFilter(dataType, effectiveStartDate, effectiveEndDate)],
  };

  const [allProducts, fetchedOrders] = await Promise.all([
    Product.find({})
      .select('_id product_name product_group product_type')
      .lean(),
    Order.find(orderMatch)
      .select(orderSelect)
      .lean(),
  ]);

  allProducts.forEach((p) => {
    productToGroupMap.set(String(p._id), p.product_group);
    if (p.product_type) {
      productTypeMap.set(String(p._id), p.product_type);
    }
  });

  const orders = fetchedOrders.filter((ord) => {
    if (!shouldIncludeOrderForReport(ord, dataType)) return false;
    const eventDate = resolveOrderEventDate(ord, dataType);
    return isDateWithinRange(eventDate, effectiveStartDate, effectiveEndDate);
  });

  return { orders, productToGroupMap, productTypeMap };
}

/**
 * Allots each order item's quantity & value equally among the party's assigned users (`qty / N`, `val / N`).
 */
function allocatePartyAssignedOrderShares({
  orders,
  partyToUsersMap,
  productGroups,
  productToGroupMap,
  productTypeMap,
  dataType,
  gstMode,
  getMonthKeyFromDate,
  resolveOrderDate,
  onShare,
  onUnassignedPartyOrder,
}) {
  orders.forEach((ord) => {
    const pId = String(ord.party);
    const partyAssignment = partyToUsersMap.get(pId);
    const assignedUserIds = partyAssignment?.assignedUserIds || [];
    const assignedCount = partyAssignment?.assignedCount || 0;
    const eventDate = resolveOrderDate(ord, dataType);
    const mKey = getMonthKeyFromDate(eventDate);
    const orderItems = ord.order_items || [];

    if (assignedCount === 0) {
      if (typeof onUnassignedPartyOrder === 'function') {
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
          onUnassignedPartyOrder({
            partyId: pId,
            monthKey: mKey,
            productGroupId: pgId,
            quantity: qty,
            value: val,
          });
        });
      }
      return;
    }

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
      const shareQty = qty / assignedCount;
      const shareVal = val / assignedCount;

      assignedUserIds.forEach((userId) => {
        onShare({
          partyId: pId,
          userId,
          monthKey: mKey,
          productGroupId: pgId,
          quantity: shareQty,
          value: shareVal,
        });
      });
    });
  });
}

module.exports = {
  addOrderItemToRepData,
  buildUserPartyAssignments,
  fetchPartyOrdersAndProducts,
  allocatePartyAssignedOrderShares,
  computePartyAssignedSharesForUsers,
};

/**
 * High-level helper: computes per-user party-assigned shares for one or more users.
 * Compatible with single-user queries (`userIds: [userId]`) as well as multi-rep lists.
 */
async function computePartyAssignedSharesForUsers({
  userIds,
  productGroups,
  dataType,
  gstMode,
  effectiveStartDate,
  effectiveEndDate,
  orderSelect,
  getMonthKeyFromDate,
  resolveOrderDate,
  onShare,
}) {
  const { userToPartiesMap, partyToUsersMap, matchedPartyObjectIds } =
    await buildUserPartyAssignments({ userIds });

  if (matchedPartyObjectIds.length > 0) {
    const { orders, productToGroupMap, productTypeMap } =
      await fetchPartyOrdersAndProducts({
        partyIds: matchedPartyObjectIds,
        dataType,
        effectiveStartDate,
        effectiveEndDate,
        orderSelect,
      });

    allocatePartyAssignedOrderShares({
      orders,
      partyToUsersMap,
      productGroups,
      productToGroupMap,
      productTypeMap,
      dataType,
      gstMode,
      getMonthKeyFromDate,
      resolveOrderDate,
      onShare,
    });
  }

  return { userToPartiesMap, partyToUsersMap };
}
