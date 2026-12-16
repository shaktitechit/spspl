/**
 * @fileoverview Party duplicate detection, normalization, and classification helpers.
 * @module modules/parties/partyDuplicate.util
 */
const mongoose = require('mongoose');
const { ApiError } = require('../../utils/ApiError');

/**
 * Normalize a GSTIN string for exact matching (uppercase, trimmed, no spaces).
 * @param {string|null|undefined} gst
 * @returns {string}
 */
function normalizeGst(gst) {
  if (gst == null) return '';
  return String(gst).trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * Normalize a party name for fuzzy-exact matching:
 * lowercase, collapse whitespace, strip punctuation except alphanumeric & spaces.
 * @param {string|null|undefined} name
 * @returns {string}
 */
function normalizePartyName(name) {
  if (name == null) return '';
  return String(name)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalize a phone number to its canonical 10-digit Indian/local form when possible.
 * Strips non-digits and leading country/trunk prefixes (+91 / 91 / 0) when length > 10.
 * @param {string|null|undefined} phone
 * @returns {string}
 */
function normalizePhone(phone) {
  if (phone == null) return '';
  const digits = String(phone).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length > 10) {
    return digits.slice(-10);
  }
  return digits;
}

/**
 * Extract all unique normalized phone numbers from `mobile` and `contacts[].phone`.
 * @param {{ mobile?: string, contacts?: Array<{ phone?: string, alternate_phone?: string }> }} candidate
 * @returns {string[]}
 */
function extractNormalizedPhones(candidate = {}) {
  const set = new Set();
  const add = (val) => {
    const norm = normalizePhone(val);
    if (norm && norm.length >= 7) set.add(norm);
  };
  add(candidate.mobile);
  if (Array.isArray(candidate.contacts)) {
    for (const c of candidate.contacts) {
      if (c && typeof c === 'object') {
        add(c.phone);
        add(c.alternate_phone);
      }
    }
  }
  return Array.from(set);
}

/**
 * Build derived normalized fields to persist on a Party document.
 * @param {Record<string, any>} candidate
 */
function buildDuplicateFields(candidate = {}) {
  return {
    gst_no: normalizeGst(candidate.gst_no),
    party_name_normalized: normalizePartyName(candidate.party_name),
    normalized_phones: extractNormalizedPhones(candidate),
  };
}

function sameId(a, b) {
  if (!a || !b) return false;
  return String(a) === String(b);
}

function sameText(a, b) {
  if (!a || !b) return false;
  return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
}

function candidateLocationMatch(doc, candidate) {
  if (candidate.city_id && doc.city_id && sameId(doc.city_id, candidate.city_id)) return true;
  if (candidate.state_id && doc.state_id && sameId(doc.state_id, candidate.state_id)) return true;
  const candState = candidate.state || candidate.billing_address?.state;
  const docState = doc.state || doc.billing_address?.state;
  const candCity = candidate.billing_address?.city || candidate.city;
  const docCity = doc.billing_address?.city;
  if (candCity && docCity && sameText(candCity, docCity)) return true;
  if (candState && docState && sameText(candState, docState)) return true;
  return false;
}

const MATCH_SELECT =
  '_id party_name party_type gst_no mobile contact_person contacts state city_id state_id district_id billing_address deletedAt party_name_normalized normalized_phones';

/**
 * Find potential duplicate Party documents for a candidate payload.
 * @param {import('mongoose').Model} PartyModel
 * @param {Record<string, any>} candidate
 * @param {{ excludeId?: string|null, includeDeleted?: boolean }} [options]
 */
async function findDuplicateParties(PartyModel, candidate = {}, options = {}) {
  const { excludeId = null, includeDeleted = true } = options;
  const gst = normalizeGst(candidate.gst_no);
  const nameNorm = normalizePartyName(candidate.party_name);
  const phones = extractNormalizedPhones(candidate);

  const orConditions = [];
  if (gst) {
    orConditions.push({ gst_no: gst });
  }
  if (nameNorm) {
    orConditions.push({ party_name_normalized: nameNorm });
    // Fallback for legacy documents that haven't been backfilled yet
    if (candidate.party_name && String(candidate.party_name).trim()) {
      const escaped = String(candidate.party_name)
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      orConditions.push({ party_name: new RegExp(`^\\s*${escaped}\\s*$`, 'i') });
    }
  }
  if (phones.length > 0) {
    orConditions.push({ normalized_phones: { $in: phones } });
    // Fallback for legacy documents without normalized_phones
    orConditions.push({ mobile: { $in: phones } });
    orConditions.push({ 'contacts.phone': { $in: phones } });
  }

  if (orConditions.length === 0) {
    return { hasHardBlock: false, hasDeletedMatch: false, hasWarning: false, matches: [] };
  }

  const query = { $or: orConditions };
  if (!includeDeleted) {
    query.deletedAt = null;
  }
  if (excludeId && mongoose.Types.ObjectId.isValid(String(excludeId))) {
    query._id = { $ne: new mongoose.Types.ObjectId(String(excludeId)) };
  }

  // Bypass softDelete plugin's default deletedAt:null filter when includeDeleted is true
  const rawDocs = await PartyModel.find(query)
    .setOptions({ includeDeleted })
    .select(MATCH_SELECT)
    .limit(15)
    .lean();

  const matches = [];
  let hasHardBlock = false;
  let hasDeletedMatch = false;
  let hasWarning = false;

  for (const doc of rawDocs) {
    const reasons = [];
    const docGst = normalizeGst(doc.gst_no);
    const docNameNorm = doc.party_name_normalized || normalizePartyName(doc.party_name);
    const docPhones =
      Array.isArray(doc.normalized_phones) && doc.normalized_phones.length > 0
        ? doc.normalized_phones
        : extractNormalizedPhones(doc);

    if (gst && docGst && gst === docGst) {
      reasons.push('gst_exact');
    }
    if (nameNorm && docNameNorm && nameNorm === docNameNorm) {
      if (candidateLocationMatch(doc, candidate)) {
        reasons.push('name_geo');
      } else {
        reasons.push('name_exact');
      }
    }
    if (phones.length > 0 && docPhones.some((p) => phones.includes(p))) {
      reasons.push('phone_exact');
    }

    if (reasons.length === 0) continue;

    // Contact mobile is not globally unique: a phone-only match is a non-blocking warning.
    const hasHardReason = reasons.some((r) => r !== 'phone_exact');
    const isDeleted = doc.deletedAt != null;
    let severity = 'warn';
    if (hasHardReason) {
      if (isDeleted) {
        severity = 'deleted';
        hasDeletedMatch = true;
      } else {
        severity = 'block';
        hasHardBlock = true;
      }
    } else if (!isDeleted) {
      hasWarning = true;
    } else {
      // Deleted party with only a shared phone number should not warn or block
      continue;
    }

    matches.push({
      _id: String(doc._id),
      party_name: doc.party_name,
      party_type: doc.party_type,
      gst_no: doc.gst_no || '',
      mobile: doc.mobile || '',
      contact_person: doc.contact_person || '',
      state: doc.state || doc.billing_address?.state || '',
      city: doc.billing_address?.city || '',
      deletedAt: doc.deletedAt || null,
      matchReasons: reasons,
      severity,
    });
  }

  // Sort: block first, then warn, then deleted
  const rank = { block: 0, warn: 1, deleted: 2 };
  matches.sort((a, b) => (rank[a.severity] ?? 3) - (rank[b.severity] ?? 3));

  return { hasHardBlock, hasDeletedMatch, hasWarning, matches };
}

/**
 * Enforce duplicate party policy before creating or updating a Party.
 * @param {import('mongoose').Model} PartyModel
 * @param {Record<string, any>} candidate
 * @param {{ excludeId?: string|null, allowDuplicate?: boolean, ignoreDeleted?: boolean }} [options]
 */
async function assertNoDuplicateParty(PartyModel, candidate, options = {}) {
  const { excludeId = null } = options;
  const result = await findDuplicateParties(PartyModel, candidate, {
    excludeId,
    includeDeleted: true,
  });

  if (result.hasHardBlock) {
    const blocker = result.matches.find((m) => m.severity === 'block');
    const reasonText = blocker.matchReasons.includes('gst_exact')
      ? `GSTIN "${blocker.gst_no}"`
      : blocker.matchReasons.includes('phone_exact')
        ? `phone "${blocker.mobile || candidate.mobile || ''}"`
        : `name "${blocker.party_name}"`;
    throw new ApiError(
      409,
      `Duplicate party found with matching ${reasonText} (${blocker.party_name}).`,
      {
        code: 'DUPLICATE_PARTY',
        matches: result.matches,
      }
    );
  }

  if (result.hasDeletedMatch) {
    const deletedMatch = result.matches.find((m) => m.severity === 'deleted');
    throw new ApiError(
      409,
      `A deleted party "${deletedMatch.party_name}" already matches these details. Restore it instead of creating a duplicate.`,
      {
        code: 'DELETED_PARTY_MATCH',
        matches: result.matches,
      }
    );
  }

  return result;
}

/**
 * Normalize a contact person's name for intra-party uniqueness checks.
 * @param {string|null|undefined} name
 * @returns {string}
 */
function normalizeContactName(name) {
  if (name == null) return '';
  return String(name).trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Detect duplicate contacts within a single party (Party + Contact combination uniqueness).
 * Two contacts in the same party conflict when they share:
 * - the same normalized phone with the same name (or either name blank), or
 * - the same normalized email with the same name (when phone is not provided).
 * @param {Array<Record<string, any>>} contacts
 * @returns {Array<{ index: number, duplicateOfIndex: number, reason: string }>}
 */
function findDuplicatePartyContacts(contacts = []) {
  if (!Array.isArray(contacts) || contacts.length <= 1) return [];

  const seen = [];
  const duplicates = [];

  for (let i = 0; i < contacts.length; i++) {
    const c = contacts[i];
    if (!c || typeof c !== 'object') continue;
    const name = normalizeContactName(c.name);
    const phone = normalizePhone(c.phone);
    const email = c.email != null ? String(c.email).trim().toLowerCase() : '';

    if (!name && !phone && !email) continue;

    let dupOf = -1;
    let reason = '';

    for (const prev of seen) {
      const namesCompatible = !name || !prev.name || name === prev.name;
      if (phone && prev.phone && phone === prev.phone && namesCompatible) {
        dupOf = prev.index;
        reason = name && prev.name ? `contact "${c.name}" (${c.phone})` : `phone "${c.phone}"`;
        break;
      }
      if (!phone && !prev.phone && email && prev.email && email === prev.email && namesCompatible) {
        dupOf = prev.index;
        reason = name && prev.name ? `contact "${c.name}" (${c.email})` : `email "${c.email}"`;
        break;
      }
      if (!phone && !prev.phone && !email && !prev.email && name && prev.name && name === prev.name) {
        dupOf = prev.index;
        reason = `contact "${c.name}"`;
        break;
      }
    }

    if (dupOf !== -1) {
      duplicates.push({ index: i, duplicateOfIndex: dupOf, reason });
    } else {
      seen.push({ index: i, name, phone, email });
    }
  }

  return duplicates;
}

/**
 * Enforce Party + Contact uniqueness within a single party's contacts array.
 * @param {Array<Record<string, any>>} contacts
 */
function assertUniquePartyContacts(contacts = []) {
  const dups = findDuplicatePartyContacts(contacts);
  if (dups.length > 0) {
    const first = dups[0];
    throw new ApiError(
      400,
      `Duplicate contact in party: ${first.reason} is already listed on this party.`,
      {
        code: 'DUPLICATE_PARTY_CONTACT',
        duplicates: dups,
      }
    );
  }
}

module.exports = {
  normalizeGst,
  normalizePartyName,
  normalizePhone,
  extractNormalizedPhones,
  buildDuplicateFields,
  findDuplicateParties,
  assertNoDuplicateParty,
  findDuplicatePartyContacts,
  assertUniquePartyContacts,
};
