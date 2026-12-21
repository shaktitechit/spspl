/**
 * @fileoverview Microsoft Graph tenant directory sync & query service (users, aliases, groups).
 * @module modules/directory/directory.service
 */
const TenantUser = require('../../models/TenantUser');
const TenantGroup = require('../../models/TenantGroup');
const SyncState = require('../../models/SyncState');
const { graphClient } = require('../emails/graphClient.service');
const { logger } = require('../../config/logger');
const { ApiError } = require('../../utils/ApiError');

/**
 * Extracts primary SMTP and secondary aliases from Graph `proxyAddresses`.
 * @param {string[]} proxyAddresses
 */
function parseProxyAddresses(proxyAddresses = []) {
  let primarySmtp = '';
  const aliases = new Set();

  for (const raw of proxyAddresses || []) {
    const entry = String(raw || '').trim();
    if (!entry) continue;
    if (entry.startsWith('SMTP:')) {
      primarySmtp = entry.slice(5).trim().toLowerCase();
    } else if (entry.startsWith('smtp:')) {
      const addr = entry.slice(5).trim().toLowerCase();
      if (addr) aliases.add(addr);
    }
  }

  if (primarySmtp) aliases.delete(primarySmtp);
  return { primarySmtp, aliases: Array.from(aliases) };
}

function normalizeGraphUser(u) {
  const { primarySmtp, aliases } = parseProxyAddresses(u.proxyAddresses);
  const mail = (u.mail || '').trim().toLowerCase();
  const upn = (u.userPrincipalName || '').trim().toLowerCase();
  const primaryMail = primarySmtp || mail || upn;

  const aliasSet = new Set(aliases);
  if (mail && mail !== primaryMail) aliasSet.add(mail);
  if (upn && upn !== primaryMail && !upn.includes('#ext#')) aliasSet.add(upn);

  const accountEnabled = Boolean(u.accountEnabled);
  const hasLicenses = Array.isArray(u.assignedLicenses) && u.assignedLicenses.length > 0;
  const hasMailbox = Boolean(mail || primarySmtp || hasLicenses);
  const isActive = accountEnabled && hasMailbox && !upn.includes('#ext#');

  return {
    graphId: u.id,
    displayName: u.displayName || '',
    userPrincipalName: upn,
    primaryMail,
    aliases: Array.from(aliasSet),
    otherMails: (u.otherMails || []).map((m) => String(m).trim().toLowerCase()).filter(Boolean),
    accountEnabled,
    hasMailbox,
    isActive,
    syncedAt: new Date(),
  };
}

async function syncUsers({ forceFull = false } = {}) {
  if (!graphClient.isConfigured()) {
    logger.warn('[DirectorySync] Microsoft Graph not configured; skipping user sync.');
    return { synced: 0, skipped: true };
  }

  const stateKey = 'graph_users_delta';
  const state = forceFull ? null : await SyncState.findOne({ key: stateKey }).lean();

  let nextUrl =
    state?.deltaLink ||
    '/users/delta?$select=id,displayName,mail,userPrincipalName,proxyAddresses,otherMails,accountEnabled,assignedLicenses&$top=999';

  let synced = 0;
  let removed = 0;
  let newDeltaLink = '';

  while (nextUrl) {
    let data;
    try {
      data = await graphClient.get(nextUrl);
    } catch (err) {
      // Delta link expired or invalid — fallback to full sync
      if (state?.deltaLink && nextUrl === state.deltaLink) {
        logger.warn('[DirectorySync] Delta link expired; falling back to full user sync.');
        nextUrl =
          '/users/delta?$select=id,displayName,mail,userPrincipalName,proxyAddresses,otherMails,accountEnabled,assignedLicenses&$top=999';
        continue;
      }
      throw err;
    }

    const items = Array.isArray(data.value) ? data.value : [];
    const ops = [];

    for (const u of items) {
      if (u['@removed']) {
        ops.push({ deleteOne: { filter: { graphId: u.id } } });
        removed += 1;
      } else {
        const doc = normalizeGraphUser(u);
        ops.push({
          updateOne: {
            filter: { graphId: doc.graphId },
            update: { $set: doc },
            upsert: true,
          },
        });
        synced += 1;
      }
    }

    if (ops.length > 0) {
      await TenantUser.bulkWrite(ops, { ordered: false });
    }

    if (data['@odata.nextLink']) {
      nextUrl = data['@odata.nextLink'];
    } else {
      newDeltaLink = data['@odata.deltaLink'] || '';
      nextUrl = '';
    }
  }

  if (newDeltaLink) {
    await SyncState.updateOne(
      { key: stateKey },
      { $set: { deltaLink: newDeltaLink, lastSyncedAt: new Date() } },
      { upsert: true }
    );
  }

  logger.info(`[DirectorySync] Users synced: ${synced}, removed: ${removed}`);
  return { synced, removed };
}

async function syncGroups() {
  if (!graphClient.isConfigured()) {
    logger.warn('[DirectorySync] Microsoft Graph not configured; skipping group sync.');
    return { synced: 0, skipped: true };
  }

  let nextUrl =
    '/groups?$filter=mailEnabled eq true&$select=id,displayName,mail,proxyAddresses,groupTypes,mailEnabled,securityEnabled&$top=999';
  let synced = 0;

  while (nextUrl) {
    const data = await graphClient.get(nextUrl);
    const groups = Array.isArray(data.value) ? data.value : [];

    for (const g of groups) {
      const { primarySmtp, aliases } = parseProxyAddresses(g.proxyAddresses);
      const mail = primarySmtp || (g.mail || '').trim().toLowerCase();

      // Fetch transitive members to resolve recipient emails
      const memberEmails = new Set();
      let memberUrl = `/groups/${g.id}/transitiveMembers?$select=id,mail,userPrincipalName,accountEnabled&$top=999`;
      try {
        while (memberUrl) {
          const mData = await graphClient.get(memberUrl);
          for (const m of mData.value || []) {
            const addr = (m.mail || m.userPrincipalName || '').trim().toLowerCase();
            if (addr && addr.includes('@') && m.accountEnabled !== false) {
              memberEmails.add(addr);
            }
          }
          memberUrl = mData['@odata.nextLink'] || '';
        }
      } catch (mErr) {
        logger.warn(`[DirectorySync] Could not fetch members for group ${g.id}: ${mErr.message}`);
      }

      await TenantGroup.updateOne(
        { graphId: g.id },
        {
          $set: {
            graphId: g.id,
            displayName: g.displayName || '',
            mail,
            aliases,
            groupTypes: g.groupTypes || [],
            mailEnabled: Boolean(g.mailEnabled),
            securityEnabled: Boolean(g.securityEnabled),
            memberEmails: Array.from(memberEmails),
            syncedAt: new Date(),
          },
        },
        { upsert: true }
      );
      synced += 1;
    }

    nextUrl = data['@odata.nextLink'] || '';
  }

  logger.info(`[DirectorySync] Groups synced: ${synced}`);
  return { synced };
}

async function syncAll({ forceFull = false } = {}) {
  const users = await syncUsers({ forceFull });
  const groups = await syncGroups();
  return { users, groups, syncedAt: new Date().toISOString() };
}

async function checkUserEmailActive(rawEmail) {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    throw new ApiError(400, 'A valid email query parameter is required.', undefined, 'INVALID_EMAIL');
  }

  const user = await TenantUser.findOne({
    $or: [{ primaryMail: email }, { userPrincipalName: email }, { aliases: email }],
  }).lean();

  if (!user) {
    return {
      email,
      inTenant: false,
      isActive: false,
      accountEnabled: false,
      hasMailbox: false,
      primaryMail: null,
      matchedAs: null,
      graphId: null,
    };
  }

  let matchedAs = 'alias';
  if (user.primaryMail === email) matchedAs = 'primary';
  else if (user.userPrincipalName === email) matchedAs = 'upn';

  return {
    email,
    inTenant: true,
    isActive: Boolean(user.isActive),
    accountEnabled: Boolean(user.accountEnabled),
    hasMailbox: Boolean(user.hasMailbox),
    primaryMail: user.primaryMail,
    userPrincipalName: user.userPrincipalName,
    displayName: user.displayName,
    matchedAs,
    graphId: user.graphId,
  };
}

async function listUsers({ search = '', activeOnly = false, page = 1, limit = 50 } = {}) {
  const filter = {};
  if (activeOnly) filter.isActive = true;
  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      { displayName: regex },
      { primaryMail: regex },
      { userPrincipalName: regex },
      { aliases: regex },
    ];
  }

  const safeLimit = Math.min(Math.max(1, Number(limit) || 50), 200);
  const safePage = Math.max(1, Number(page) || 1);
  const skip = (safePage - 1) * safeLimit;

  const [data, total] = await Promise.all([
    TenantUser.find(filter)
      .select('graphId displayName primaryMail userPrincipalName aliases accountEnabled hasMailbox isActive syncedAt')
      .sort({ displayName: 1, primaryMail: 1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    TenantUser.countDocuments(filter),
  ]);

  return {
    data,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.ceil(total / safeLimit),
    },
  };
}

async function getUserAliases(rawEmail) {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!email) {
    throw new ApiError(400, 'Email parameter is required.', undefined, 'INVALID_EMAIL');
  }

  const user = await TenantUser.findOne({
    $or: [{ primaryMail: email }, { userPrincipalName: email }, { aliases: email }],
  }).lean();

  if (!user) {
    throw new ApiError(404, `Tenant user not found for "${email}".`, undefined, 'USER_NOT_FOUND');
  }

  return {
    graphId: user.graphId,
    displayName: user.displayName,
    primaryMail: user.primaryMail,
    userPrincipalName: user.userPrincipalName,
    aliases: user.aliases || [],
    otherMails: user.otherMails || [],
    isActive: user.isActive,
  };
}

async function listAllAliases({ search = '', page = 1, limit = 50 } = {}) {
  const filter = { 'aliases.0': { $exists: true } };
  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ primaryMail: regex }, { aliases: regex }, { displayName: regex }];
  }

  const safeLimit = Math.min(Math.max(1, Number(limit) || 50), 200);
  const safePage = Math.max(1, Number(page) || 1);
  const skip = (safePage - 1) * safeLimit;

  const [data, total] = await Promise.all([
    TenantUser.find(filter)
      .select('graphId displayName primaryMail aliases isActive')
      .sort({ primaryMail: 1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    TenantUser.countDocuments(filter),
  ]);

  return {
    data,
    pagination: { page: safePage, limit: safeLimit, total, totalPages: Math.ceil(total / safeLimit) },
  };
}

async function listGroups({ search = '', type = 'all', page = 1, limit = 50 } = {}) {
  const filter = {};
  if (type === 'm365') {
    filter.groupTypes = 'Unified';
  } else if (type === 'distribution') {
    filter.groupTypes = { $ne: 'Unified' };
  }
  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ displayName: regex }, { mail: regex }, { aliases: regex }];
  }

  const safeLimit = Math.min(Math.max(1, Number(limit) || 50), 200);
  const safePage = Math.max(1, Number(page) || 1);
  const skip = (safePage - 1) * safeLimit;

  const [data, total] = await Promise.all([
    TenantGroup.find(filter)
      .select('graphId displayName mail aliases groupTypes mailEnabled securityEnabled syncedAt')
      .sort({ displayName: 1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    TenantGroup.countDocuments(filter),
  ]);

  return {
    data,
    pagination: { page: safePage, limit: safeLimit, total, totalPages: Math.ceil(total / safeLimit) },
  };
}

async function getGroupMembers(groupId) {
  const group = await TenantGroup.findOne({ graphId: groupId }).lean();
  if (!group) {
    throw new ApiError(404, `Tenant group "${groupId}" not found.`, undefined, 'GROUP_NOT_FOUND');
  }
  return {
    graphId: group.graphId,
    displayName: group.displayName,
    mail: group.mail,
    memberEmails: group.memberEmails || [],
  };
}

async function isInternalTenantEmail(email) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return false;
  const exists = await TenantUser.exists({
    $or: [{ primaryMail: normalized }, { userPrincipalName: normalized }, { aliases: normalized }],
  });
  return Boolean(exists);
}

module.exports = {
  parseProxyAddresses,
  normalizeGraphUser,
  syncUsers,
  syncGroups,
  syncAll,
  checkUserEmailActive,
  listUsers,
  getUserAliases,
  listAllAliases,
  listGroups,
  getGroupMembers,
  isInternalTenantEmail,
};
