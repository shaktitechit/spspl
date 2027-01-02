/**
 * @fileoverview Parties CRUD + soft-delete (OPMS counterparties).
 * @module modules/parties/party.service
 */
const mongoose = require('mongoose');
const { getModels } = require('../../data/mongoRegistry');
const { toPlain } = require('../../utils/mongoJson');
const { ApiError } = require('../../utils/ApiError');
const { softDeleteActiveById, restoreSoftDeletedById, listDeletedLean } = require('../../utils/mongoSoftDelete');
const activityService = require('../activity/activity.service');
const { PARTY_TYPES, normalizeAssignedUsers } = require('./party.validation');
const { resolvePartyGeoFields } = require('./partyGeo.resolve');
const {
  assertZoneExists,
  syncPartyZoneMembership,
  resolveZoneIdFromName,
  inferZoneIdForParty,
  hydratePartyZoneIdsFromMembership,
} = require('./partyZone.sync');
const {
  buildDuplicateFields,
  findDuplicateParties,
  assertNoDuplicateParty,
  assertUniquePartyContacts,
  normalizeGst,
  normalizePartyName,
  extractNormalizedPhones,
} = require('./partyDuplicate.util');

const nf = 'Party not found';

const PATCHABLE_KEYS = Object.freeze([
  'party_type',
  'party_name',
  'contact_person',
  'mobile',
  'email',
  'contacts',
  'gst_no',
  'drug_license_no',
  'billing_address',
  'shipping_address',
  'shipping_addresses',
  'district',
  'state',
  'country_id',
  'state_id',
  'district_id',
  'city_id',
  'zone_id',
  'category_id',
  'payment_terms',
  'legacy_customer',
  'is_active',
  'is_featured',
  'sra',
  'sra_from_date',
  'sra_to_date',
  'assigned_users',
]);

const ASSIGNED_USER_SELECT = 'name email department is_active';

async function resolveAssignedUsers(rawUsers) {
  const ids = normalizeAssignedUsers(rawUsers);
  if (ids.length === 0) return [];
  const { User } = getModels();
  const found = await User.find({ _id: { $in: ids } }).select('_id').lean();
  const foundSet = new Set(found.map((u) => String(u._id)));
  const missing = ids.filter((id) => !foundSet.has(id));
  if (missing.length > 0) {
    throw new ApiError(400, `Invalid or unknown assigned_users: ${missing.join(', ')}`);
  }
  return ids;
}

async function resolveSheetAssignedUsers(rawVal) {
  if (rawVal == null) return [];
  const tokens = Array.isArray(rawVal)
    ? rawVal.map((v) => (v && typeof v === 'object' ? String(v._id || v.id || v.email || v.name || '').trim() : String(v || '').trim())).filter(Boolean)
    : String(rawVal)
        .split(/[;,]/)
        .map((s) => s.trim())
        .filter(Boolean);
  if (tokens.length === 0) return [];

  const { User } = getModels();
  const objectIds = tokens.filter((t) => mongoose.Types.ObjectId.isValid(t));
  const emails = tokens.filter((t) => t.includes('@')).map((t) => t.toLowerCase());
  const names = tokens.filter((t) => !mongoose.Types.ObjectId.isValid(t) && !t.includes('@'));

  const orClauses = [];
  if (objectIds.length > 0) orClauses.push({ _id: { $in: objectIds } });
  if (emails.length > 0) orClauses.push({ email: { $in: emails } });
  if (names.length > 0) {
    orClauses.push(
      ...names.map((n) => ({
        name: new RegExp(`^${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
      }))
    );
  }
  if (orClauses.length === 0) return [];

  const users = await User.find({ $or: orClauses }).select('_id').lean();
  const seen = new Set();
  const out = [];
  for (const u of users) {
    const id = String(u._id);
    if (!seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

function parseDateOrNull(v) {
  if (v == null || v === '') return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

function sanitizeContacts(contacts) {
  if (!Array.isArray(contacts)) return [];
  return contacts
    .filter((c) => c && typeof c === 'object')
    .map((c) => ({
      name: c.name != null ? String(c.name).trim() : '',
      department: c.department != null ? String(c.department).trim() : '',
      designation: c.designation != null ? String(c.designation).trim() : '',
      phone: c.phone != null ? String(c.phone).trim() : '',
      email: c.email != null ? String(c.email).trim().toLowerCase() : '',
      alternate_phone: c.alternate_phone != null ? String(c.alternate_phone).trim() : '',
    }))
    .filter(
      (c) => c.name || c.department || c.designation || c.phone || c.email || c.alternate_phone
    );
}

function sanitizeShippingAddresses(addresses) {
  if (!Array.isArray(addresses)) return [];
  return addresses
    .filter((a) => a && typeof a === 'object')
    .map((a) => ({
      ...(a._id ? { _id: a._id } : {}),
      label: a.label != null ? String(a.label).trim() : '',
      recipient_name: a.recipient_name != null ? String(a.recipient_name).trim() : '',
      phone: a.phone != null ? String(a.phone).trim() : '',
      gst_no: a.gst_no != null ? String(a.gst_no).trim().toUpperCase() : '',
      address_line_1: a.address_line_1 != null ? String(a.address_line_1).trim() : '',
      address_line_2: a.address_line_2 != null ? String(a.address_line_2).trim() : '',
      city: a.city != null ? String(a.city).trim() : '',
      district: a.district != null ? String(a.district).trim() : '',
      state: a.state != null ? String(a.state).trim() : '',
      pincode: a.pincode != null ? String(a.pincode).trim() : '',
      country: a.country != null ? String(a.country).trim() : 'India',
      is_default: Boolean(a.is_default),
    }))
    .filter((a) => a.address_line_1 || a.city || a.district || a.label || a.state || a.pincode);
}

function primaryContactFields(contacts) {
  const primary = contacts[0];
  if (!primary) {
    return { contact_person: '', mobile: '', email: '' };
  }
  return {
    contact_person: primary.name || '',
    mobile: primary.phone || '',
    email: primary.email || '',
  };
}

function sanitizePatch(patch) {
  if (!patch || typeof patch !== 'object') return {};
  const out = {};
  for (const k of PATCHABLE_KEYS) {
    if (Object.prototype.hasOwnProperty.call(patch, k)) {
      let v = patch[k];
      if (k === 'gst_no' && typeof v === 'string') v = v.trim().toUpperCase();
      if (k === 'email' && typeof v === 'string') v = v.trim().toLowerCase();
      if (k === 'party_name' && typeof v === 'string') v = v.trim();
      if (k === 'party_type') {
        if (!PARTY_TYPES.has(v)) throw new ApiError(400, 'Invalid party_type');
      }
      if (k === 'contacts') {
        v = sanitizeContacts(v);
        Object.assign(out, primaryContactFields(v));
        out.contacts = v;
        continue;
      }
      if (k === 'shipping_addresses') {
        const sanitizedList = sanitizeShippingAddresses(v);
        out.shipping_addresses = sanitizedList;
        const defaultShip = sanitizedList.find((a) => a.is_default);
        if (defaultShip) {
          out.shipping_address = {
            address_line_1: defaultShip.address_line_1,
            address_line_2: defaultShip.address_line_2,
            city: defaultShip.city,
            district: defaultShip.district,
            state: defaultShip.state,
            pincode: defaultShip.pincode,
            country: defaultShip.country,
          };
        }
        continue;
      }
      if (k === 'sra_from_date' || k === 'sra_to_date') {
        out[k] = parseDateOrNull(v);
        continue;
      }
      if (k === 'is_active' || k === 'is_featured' || k === 'sra') {
        out[k] = Boolean(v);
        continue;
      }
      out[k] = v;
    }
  }
  return out;
}

async function list(query = {}) {
  const { Party } = getModels();

  const paginate = query.paginate === 'true';
  const page = Math.max(Number(query.page) || 1, 1);
  const limit = Math.max(Number(query.limit) || 10, 1);
  const skip = (page - 1) * limit;

  const mongoFilter = { deletedAt: null };

  if (query.search && String(query.search).trim()) {
    const s = String(query.search).trim();
    mongoFilter.$or = [
      { party_name: { $regex: s, $options: 'i' } },
      { contact_person: { $regex: s, $options: 'i' } },
      { mobile: { $regex: s, $options: 'i' } },
      { email: { $regex: s, $options: 'i' } },
      { gst_no: { $regex: s, $options: 'i' } },
      { 'contacts.name': { $regex: s, $options: 'i' } },
      { 'contacts.department': { $regex: s, $options: 'i' } },
      { 'contacts.phone': { $regex: s, $options: 'i' } },
      { 'contacts.email': { $regex: s, $options: 'i' } },
      { 'contacts.alternate_phone': { $regex: s, $options: 'i' } },
    ];
  }

  if (query.type && query.type !== 'all') {
    mongoFilter.party_type = query.type;
  }

  const andClauses = [];

  const rawCityIds = query.city_ids || query.city_id;
  const rawCities = query.cities || query.city;

  const parsedCityIds = [];
  if (Array.isArray(rawCityIds)) {
    for (const id of rawCityIds) {
      if (id && mongoose.Types.ObjectId.isValid(String(id).trim())) {
        parsedCityIds.push(new mongoose.Types.ObjectId(String(id).trim()));
      }
    }
  } else if (rawCityIds && typeof rawCityIds === 'string') {
    const parts = rawCityIds.split(',').map((s) => s.trim()).filter(Boolean);
    for (const p of parts) {
      if (mongoose.Types.ObjectId.isValid(p)) {
        parsedCityIds.push(new mongoose.Types.ObjectId(p));
      }
    }
  }

  const parsedCityNames = [];
  if (Array.isArray(rawCities)) {
    for (const c of rawCities) {
      if (c && String(c).trim()) parsedCityNames.push(String(c).trim());
    }
  } else if (rawCities && typeof rawCities === 'string') {
    const parts = rawCities.split(',').map((s) => s.trim()).filter(Boolean);
    for (const p of parts) {
      if (p) parsedCityNames.push(p);
    }
  }

  if (parsedCityIds.length > 0 || parsedCityNames.length > 0) {
    const cityOr = [];
    if (parsedCityIds.length > 0) {
      cityOr.push({ city_id: { $in: parsedCityIds } });
    }
    if (parsedCityNames.length > 0) {
      const regexes = parsedCityNames.map(
        (name) => new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
      );
      cityOr.push({ city: { $in: regexes } });
      cityOr.push({ 'billing_address.city': { $in: regexes } });
      cityOr.push({ 'shipping_address.city': { $in: regexes } });
    }
    andClauses.push({ $or: cityOr });
  }

  const rawDistrictIds = query.district_ids || query.district_id;
  const rawDistricts = query.districts || query.district;

  const parsedDistrictIds = [];
  if (Array.isArray(rawDistrictIds)) {
    for (const id of rawDistrictIds) {
      if (id && mongoose.Types.ObjectId.isValid(String(id).trim())) {
        parsedDistrictIds.push(new mongoose.Types.ObjectId(String(id).trim()));
      }
    }
  } else if (rawDistrictIds && typeof rawDistrictIds === 'string') {
    const parts = rawDistrictIds.split(',').map((s) => s.trim()).filter(Boolean);
    for (const p of parts) {
      if (mongoose.Types.ObjectId.isValid(p)) {
        parsedDistrictIds.push(new mongoose.Types.ObjectId(p));
      }
    }
  }

  const parsedDistrictNames = [];
  if (Array.isArray(rawDistricts)) {
    for (const d of rawDistricts) {
      if (d && String(d).trim()) parsedDistrictNames.push(String(d).trim());
    }
  } else if (rawDistricts && typeof rawDistricts === 'string') {
    const parts = rawDistricts.split(',').map((s) => s.trim()).filter(Boolean);
    for (const p of parts) {
      if (p) parsedDistrictNames.push(p);
    }
  }

  if (parsedDistrictIds.length > 0 || parsedDistrictNames.length > 0) {
    const districtOr = [];
    if (parsedDistrictIds.length > 0) {
      districtOr.push({ district_id: { $in: parsedDistrictIds } });
    }
    if (parsedDistrictNames.length > 0) {
      const regexes = parsedDistrictNames.map(
        (name) => new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
      );
      districtOr.push({ district: { $in: regexes } });
      districtOr.push({ 'billing_address.district': { $in: regexes } });
      districtOr.push({ 'shipping_address.district': { $in: regexes } });
    }
    andClauses.push({ $or: districtOr });
  }

  if (query.state_id && mongoose.Types.ObjectId.isValid(query.state_id)) {
    const sId = new mongoose.Types.ObjectId(query.state_id);
    const stateOr = [{ state_id: sId }];
    if (query.state && String(query.state).trim()) {
      const sRegex = new RegExp(String(query.state).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      stateOr.push({ state: sRegex }, { 'billing_address.state': sRegex });
    }
    andClauses.push({ $or: stateOr });
  } else if (query.state && String(query.state).trim()) {
    const sRegex = new RegExp(String(query.state).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    andClauses.push({ $or: [{ state: sRegex }, { 'billing_address.state': sRegex }] });
  }

  if (query.country_id && mongoose.Types.ObjectId.isValid(query.country_id)) {
    andClauses.push({ country_id: new mongoose.Types.ObjectId(query.country_id) });
  }

  if (query.category_id && mongoose.Types.ObjectId.isValid(query.category_id)) {
    andClauses.push({ category_id: new mongoose.Types.ObjectId(query.category_id) });
  }

  const rawAssignedUser = query.assigned_user ?? query.assigned_users;
  if (rawAssignedUser != null && String(rawAssignedUser).trim() !== '' && rawAssignedUser !== 'all') {
    const rawStr = String(rawAssignedUser).trim();
    if (rawStr === 'unassigned') {
      andClauses.push({
        $or: [{ assigned_users: { $exists: false } }, { assigned_users: { $size: 0 } }],
      });
    } else {
      const parts = Array.isArray(rawAssignedUser)
        ? rawAssignedUser.map((s) => String(s).trim()).filter(Boolean)
        : rawStr.split(',').map((s) => s.trim()).filter(Boolean);
      const validIds = parts
        .filter((id) => mongoose.Types.ObjectId.isValid(id))
        .map((id) => new mongoose.Types.ObjectId(id));
      if (validIds.length > 0) {
        andClauses.push({ assigned_users: { $in: validIds } });
      }
    }
  }

  if (andClauses.length > 0) {
    if (mongoFilter.$and) {
      mongoFilter.$and.push(...andClauses);
    } else {
      mongoFilter.$and = andClauses;
    }
  }

  const status = query.status || 'active';

  if (status !== 'all') {
    if (status === 'active') {
      mongoFilter.is_active = { $ne: false };
    } else if (status === 'inactive') {
      mongoFilter.is_active = false;
    }
  }

  if (query.is_featured != null && query.is_featured !== '' && query.is_featured !== 'all') {
    const featuredRaw = String(query.is_featured).toLowerCase();
    if (featuredRaw === 'true' || featuredRaw === '1') {
      mongoFilter.is_featured = true;
    } else if (featuredRaw === 'false' || featuredRaw === '0') {
      mongoFilter.is_featured = { $ne: true };
    }
  }

  if (paginate) {
    const [total, rows] = await Promise.all([
      Party.countDocuments(mongoFilter),
      Party.find(mongoFilter)
        .populate('assigned_users', ASSIGNED_USER_SELECT)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    const hydrated = await hydratePartyZoneIdsFromMembership(rows);

    return {
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
      data: hydrated.map(toPlain),
    };
  }

  const rows = await Party.find(mongoFilter)
    .populate('assigned_users', ASSIGNED_USER_SELECT)
    .sort({ createdAt: -1 })
    .lean();
  const hydrated = await hydratePartyZoneIdsFromMembership(rows);
  return hydrated.map(toPlain);
}

async function get(id) {
  const row = await getModels()
    .Party.findById(id)
    .populate('assigned_users', ASSIGNED_USER_SELECT)
    .lean();
  if (!row) throw new ApiError(404, nf);
  if (!row.zone_id) {
    const inferred = await inferZoneIdForParty(id);
    if (inferred) {
      row.zone_id = inferred;
      await getModels().Party.updateOne({ _id: id, deletedAt: null }, { $set: { zone_id: inferred } });
    }
  }
  return toPlain(row);
}

async function applyPartyZoneField(body) {
  if (body.zone_name != null && body.zone_name !== '' && !body.zone_id) {
    body.zone_id = await resolveZoneIdFromName(body.zone_name);
  }
  if (body.zone_id != null && body.zone_id !== '') {
    await assertZoneExists(body.zone_id);
    body.zone_id = String(body.zone_id);
  } else if (Object.prototype.hasOwnProperty.call(body, 'zone_id')) {
    body.zone_id = null;
  }
  return body;
}

async function applyPartyCategoryField(body) {
  const { PartyCategory } = getModels();
  if (body.category_name != null && body.category_name !== '' && !body.category_id) {
    const rawName = String(body.category_name).trim();
    if (rawName) {
      const escaped = rawName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const cat = await PartyCategory.findOne({
        name: new RegExp(`^${escaped}$`, 'i'),
        deletedAt: null,
      })
        .select('_id')
        .lean();
      if (cat) body.category_id = String(cat._id);
    }
  }
  if (body.category_id != null && body.category_id !== '') {
    if (!mongoose.Types.ObjectId.isValid(body.category_id)) {
      throw new ApiError(400, 'Invalid category_id');
    }
    const exists = await PartyCategory.exists({ _id: body.category_id, deletedAt: null });
    if (!exists) throw new ApiError(400, 'Invalid category_id');
    body.category_id = String(body.category_id);
  } else if (Object.prototype.hasOwnProperty.call(body, 'category_id')) {
    body.category_id = null;
  }
  return body;
}

async function checkDuplicate(body = {}) {
  const { Party } = getModels();
  return findDuplicateParties(Party, body, {
    excludeId: body.excludeId || null,
    includeDeleted: true,
  });
}

async function create(body, user) {
  await resolvePartyGeoFields(body);
  await applyPartyZoneField(body);
  await applyPartyCategoryField(body);
  const gst = normalizeGst(body.gst_no);
  const contacts = sanitizeContacts(body.contacts);
  assertUniquePartyContacts(contacts);
  const primary = primaryContactFields(contacts);
  const assignedUsers =
    body.assigned_users !== undefined ? await resolveAssignedUsers(body.assigned_users) : [];
  const payload = {
    party_type: body.party_type && PARTY_TYPES.has(body.party_type) ? body.party_type : 'customer',
    party_name: String(body.party_name).trim(),
    contact_person:
      contacts.length > 0
        ? primary.contact_person
        : body.contact_person != null
          ? String(body.contact_person).trim()
          : '',
    mobile:
      contacts.length > 0
        ? primary.mobile
        : body.mobile != null
          ? String(body.mobile).trim()
          : '',
    email:
      contacts.length > 0
        ? primary.email
        : body.email != null
          ? String(body.email).trim().toLowerCase()
          : '',
    contacts,
    gst_no: gst,
    drug_license_no: body.drug_license_no != null ? String(body.drug_license_no).trim() : '',
    billing_address: body.billing_address && typeof body.billing_address === 'object' ? body.billing_address : {},
    shipping_address:
      body.shipping_address && typeof body.shipping_address === 'object'
        ? body.shipping_address
        : (sanitizeShippingAddresses(body.shipping_addresses).find((a) => a.is_default) || {}),
    shipping_addresses: sanitizeShippingAddresses(body.shipping_addresses),
    district: body.district != null ? String(body.district).trim() : '',
    state: body.state != null ? String(body.state).trim() : '',
    country_id: body.country_id || undefined,
    state_id: body.state_id || undefined,
    district_id: body.district_id || undefined,
    city_id: body.city_id || undefined,
    zone_id: body.zone_id || undefined,
    category_id: body.category_id || undefined,
    payment_terms: body.payment_terms != null ? String(body.payment_terms).trim() : '',
    legacy_customer: body.legacy_customer || undefined,
    is_active: body.is_active !== false,
    is_featured: body.is_featured === true,
    sra: Boolean(body.sra),
    sra_from_date: parseDateOrNull(body.sra_from_date),
    sra_to_date: parseDateOrNull(body.sra_to_date),
    assigned_users: assignedUsers,
    created_by: user._id,
  };

  const Party = getModels().Party;
  await assertNoDuplicateParty(Party, payload, {
    allowDuplicate: Boolean(body.allowDuplicate),
    ignoreDeleted: Boolean(body.ignoreDeleted),
  });
  Object.assign(payload, buildDuplicateFields(payload));

  const doc = await Party.create(payload);
  await doc.populate('assigned_users', ASSIGNED_USER_SELECT);
  const plain = toPlain(doc.toObject());
  if (body.zone_id) {
    await syncPartyZoneMembership(plain._id, body.zone_id);
  }
  await activityService.create({
    actor: user._id,
    entity_type: 'party',
    entity_id: plain._id,
    action: 'created',
    message: `Party ${plain.party_name} created`,
  });
  return plain;
}

async function update(id, patch, user) {
  const doc = await getModels().Party.findOne({ _id: id, deletedAt: null });
  if (!doc) throw new ApiError(404, nf);

  const hasGeoPatch =
    patch &&
    (Object.prototype.hasOwnProperty.call(patch, 'country_id') ||
      Object.prototype.hasOwnProperty.call(patch, 'state_id') ||
      Object.prototype.hasOwnProperty.call(patch, 'district_id') ||
      Object.prototype.hasOwnProperty.call(patch, 'city_id'));

  if (hasGeoPatch) {
    const merged = {
      country_id: Object.prototype.hasOwnProperty.call(patch, 'country_id')
        ? patch.country_id
        : doc.country_id,
      state_id: Object.prototype.hasOwnProperty.call(patch, 'state_id') ? patch.state_id : doc.state_id,
      district_id: Object.prototype.hasOwnProperty.call(patch, 'district_id')
        ? patch.district_id
        : doc.district_id,
      city_id: Object.prototype.hasOwnProperty.call(patch, 'city_id') ? patch.city_id : doc.city_id,
      billing_address: patch.billing_address || doc.billing_address,
      shipping_address: patch.shipping_address || doc.shipping_address,
      state: patch.state != null ? patch.state : doc.state,
      district: patch.district != null ? patch.district : doc.district,
    };
    await resolvePartyGeoFields(merged);
    patch.country_id = merged.country_id;
    patch.state_id = merged.state_id;
    patch.district_id = merged.district_id;
    patch.city_id = merged.city_id;
    if (merged.state !== undefined) patch.state = merged.state;
    if (merged.district !== undefined) patch.district = merged.district;
    if (merged.billing_address) patch.billing_address = merged.billing_address;
    if (merged.shipping_address) patch.shipping_address = merged.shipping_address;
  }

  if (Object.prototype.hasOwnProperty.call(patch, 'zone_id') || patch.zone_name) {
    await applyPartyZoneField(patch);
  }

  if (Object.prototype.hasOwnProperty.call(patch, 'category_id') || patch.category_name) {
    await applyPartyCategoryField(patch);
  }

  if (Object.prototype.hasOwnProperty.call(patch, 'assigned_users')) {
    patch.assigned_users = await resolveAssignedUsers(patch.assigned_users);
  }

  const sanitized = sanitizePatch(patch);
  if (Object.keys(sanitized).length === 0) {
    throw new ApiError(400, 'No valid fields to patch');
  }

  const dupKeys = ['party_name', 'gst_no', 'mobile', 'contacts', 'state_id', 'city_id', 'state', 'billing_address'];
  const touchesIdentity = dupKeys.some((k) => Object.prototype.hasOwnProperty.call(sanitized, k));
  if (touchesIdentity) {
    if (sanitized.contacts !== undefined) {
      assertUniquePartyContacts(sanitized.contacts);
    }
    const candidate = {
      party_name: sanitized.party_name !== undefined ? sanitized.party_name : doc.party_name,
      gst_no: sanitized.gst_no !== undefined ? sanitized.gst_no : doc.gst_no,
      mobile: sanitized.mobile !== undefined ? sanitized.mobile : doc.mobile,
      contacts: sanitized.contacts !== undefined ? sanitized.contacts : doc.contacts,
      state_id: sanitized.state_id !== undefined ? sanitized.state_id : doc.state_id,
      city_id: sanitized.city_id !== undefined ? sanitized.city_id : doc.city_id,
      state: sanitized.state !== undefined ? sanitized.state : doc.state,
      billing_address: sanitized.billing_address !== undefined ? sanitized.billing_address : doc.billing_address,
    };
    await assertNoDuplicateParty(getModels().Party, candidate, {
      excludeId: id,
      allowDuplicate: Boolean(patch.allowDuplicate),
      ignoreDeleted: Boolean(patch.ignoreDeleted),
    });
    const derived = buildDuplicateFields(candidate);
    if (sanitized.gst_no !== undefined) sanitized.gst_no = derived.gst_no;
    sanitized.party_name_normalized = derived.party_name_normalized;
    sanitized.normalized_phones = derived.normalized_phones;
  }

  const zoneChanged = Object.prototype.hasOwnProperty.call(sanitized, 'zone_id');
  const assignedUsersChanged = Object.prototype.hasOwnProperty.call(sanitized, 'assigned_users');
  doc.set(sanitized);
  await doc.save();
  await doc.populate('assigned_users', ASSIGNED_USER_SELECT);

  if (zoneChanged) {
    await syncPartyZoneMembership(id, sanitized.zone_id || null);
  }

  await activityService.create({
    actor: user._id,
    entity_type: 'party',
    entity_id: id,
    action: 'updated',
    message: assignedUsersChanged
      ? `Party updated (${(sanitized.assigned_users || []).length} assigned user(s))`
      : 'Party updated',
  });
  return toPlain(doc.toObject());
}

async function listDeleted() {
  const rows = await listDeletedLean(getModels().Party, {});
  return rows.map(toPlain);
}

async function softDelete(id, user) {
  const doc = await softDeleteActiveById(getModels().Party, id, { notFoundMessage: nf });
  const plain = toPlain(doc.toObject());
  await activityService.create({
    actor: user._id,
    entity_type: 'party',
    entity_id: plain._id,
    action: 'deleted',
    message: `Party ${plain.party_name} soft-deleted`,
  });
  return plain;
}

async function restore(id, user) {
  const doc = await restoreSoftDeletedById(getModels().Party, id, { notFoundMessage: nf });
  const plain = toPlain(doc.toObject());
  await activityService.create({
    actor: user._id,
    entity_type: 'party',
    entity_id: plain._id,
    action: 'restored',
    message: `Party ${plain.party_name} restored`,
  });
  return plain;
}

async function bulkCreate(items, user) {
  if (!Array.isArray(items)) {
    throw new ApiError(400, 'Payload must be an array of parties');
  }

  const { Party } = getModels();
  const createdParties = [];
  const skipped = [];

  // Pre-compute normalized keys across batch for fast DB + in-file duplicate detection
  const batchGsts = new Set();
  const batchNames = new Set();
  const batchPhones = new Set();
  for (const item of items) {
    const g = normalizeGst(item.gst_no);
    if (g) batchGsts.add(g);
    const n = normalizePartyName(item.party_name);
    if (n) batchNames.add(n);
    for (const p of extractNormalizedPhones(item)) {
      batchPhones.add(p);
    }
  }

  const dbOr = [];
  if (batchGsts.size > 0) dbOr.push({ gst_no: { $in: Array.from(batchGsts) } });
  if (batchNames.size > 0) dbOr.push({ party_name_normalized: { $in: Array.from(batchNames) } });
  if (batchPhones.size > 0) {
    const pArr = Array.from(batchPhones);
    dbOr.push({ normalized_phones: { $in: pArr } });
    dbOr.push({ mobile: { $in: pArr } });
  }

  const existingByGst = new Map();
  const existingByName = new Map();
  const existingByPhone = new Map();
  if (dbOr.length > 0) {
    const existingDocs = await Party.find({ $or: dbOr, deletedAt: null })
      .select('_id party_name gst_no mobile contacts party_name_normalized normalized_phones')
      .lean();
    for (const ed of existingDocs) {
      const eg = normalizeGst(ed.gst_no);
      if (eg && !existingByGst.has(eg)) existingByGst.set(eg, ed);
      const en = ed.party_name_normalized || normalizePartyName(ed.party_name);
      if (en && !existingByName.has(en)) existingByName.set(en, ed);
      const ePhones =
        Array.isArray(ed.normalized_phones) && ed.normalized_phones.length > 0
          ? ed.normalized_phones
          : extractNormalizedPhones(ed);
      for (const ep of ePhones) {
        if (!existingByPhone.has(ep)) existingByPhone.set(ep, ed);
      }
    }
  }

  const seenGstInBatch = new Set();
  const seenNameInBatch = new Set();
  const seenPhoneInBatch = new Set();

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const name = item.party_name != null ? String(item.party_name).trim() : '';
    if (!name) {
      skipped.push({ index: idx, party_name: '', gst_no: '', reason: 'Missing party_name' });
      continue;
    }

    const itemBody = { ...item };
    await resolvePartyGeoFields(itemBody);
    await applyPartyZoneField(itemBody);
    await applyPartyCategoryField(itemBody);

    const gst = normalizeGst(itemBody.gst_no);
    const type = itemBody.party_type && PARTY_TYPES.has(itemBody.party_type) ? itemBody.party_type : 'customer';

    const contacts = sanitizeContacts(itemBody.contacts);
    const primary = primaryContactFields(contacts);
    const payload = {
      party_type: type,
      party_name: name,
      contact_person:
        contacts.length > 0
          ? primary.contact_person
          : itemBody.contact_person != null
            ? String(itemBody.contact_person).trim()
            : '',
      mobile:
        contacts.length > 0
          ? primary.mobile
          : itemBody.mobile != null
            ? String(itemBody.mobile).trim()
            : '',
      email:
        contacts.length > 0
          ? primary.email
          : itemBody.email != null
            ? String(itemBody.email).trim().toLowerCase()
            : '',
      contacts,
      gst_no: gst,
      drug_license_no: itemBody.drug_license_no != null ? String(itemBody.drug_license_no).trim() : '',
      billing_address: itemBody.billing_address && typeof itemBody.billing_address === 'object' ? itemBody.billing_address : {},
      shipping_address: itemBody.shipping_address && typeof itemBody.shipping_address === 'object' ? itemBody.shipping_address : {},
      district: itemBody.district != null ? String(itemBody.district).trim() : '',
      state: itemBody.state != null ? String(itemBody.state).trim() : '',
      country_id: itemBody.country_id || undefined,
      state_id: itemBody.state_id || undefined,
      district_id: itemBody.district_id || undefined,
      city_id: itemBody.city_id || undefined,
      zone_id: itemBody.zone_id || undefined,
      category_id: itemBody.category_id || undefined,
      payment_terms: itemBody.payment_terms != null ? String(itemBody.payment_terms).trim() : '',
      legacy_customer: itemBody.legacy_customer || undefined,
      is_active: itemBody.is_active !== false,
      is_featured: itemBody.is_featured === true,
      sra: Boolean(itemBody.sra),
      sra_from_date: parseDateOrNull(itemBody.sra_from_date),
      sra_to_date: parseDateOrNull(itemBody.sra_to_date),
    };

    const derived = buildDuplicateFields(payload);
    Object.assign(payload, derived);

    // Check DB & in-batch duplicates
    let skipReason = null;
    let existingPartyId = null;

    if (derived.gst_no) {
      if (existingByGst.has(derived.gst_no)) {
        const ex = existingByGst.get(derived.gst_no);
        skipReason = `GSTIN "${derived.gst_no}" already exists (${ex.party_name})`;
        existingPartyId = String(ex._id);
      } else if (seenGstInBatch.has(derived.gst_no)) {
        skipReason = `Duplicate GSTIN "${derived.gst_no}" in upload`;
      }
    }
    if (!skipReason && derived.party_name_normalized) {
      if (existingByName.has(derived.party_name_normalized)) {
        const ex = existingByName.get(derived.party_name_normalized);
        skipReason = `Party name "${name}" already exists (${ex.party_name})`;
        existingPartyId = String(ex._id);
      } else if (seenNameInBatch.has(derived.party_name_normalized)) {
        skipReason = `Duplicate party name "${name}" in upload`;
      }
    }
    if (!skipReason && derived.normalized_phones.length > 0) {
      const dbPhoneHit = derived.normalized_phones.find((p) => existingByPhone.has(p));
      if (dbPhoneHit) {
        const ex = existingByPhone.get(dbPhoneHit);
        skipReason = `Phone "${dbPhoneHit}" already exists (${ex.party_name})`;
        existingPartyId = String(ex._id);
      } else {
        const batchPhoneHit = derived.normalized_phones.find((p) => seenPhoneInBatch.has(p));
        if (batchPhoneHit) {
          skipReason = `Duplicate phone "${batchPhoneHit}" in upload`;
        }
      }
    }

    if (skipReason) {
      skipped.push({
        index: idx,
        party_name: name,
        gst_no: derived.gst_no,
        mobile: payload.mobile,
        reason: skipReason,
        ...(existingPartyId ? { existingPartyId } : {}),
      });
      continue;
    }

    if (user) {
      payload.created_by = user._id;
    }

    try {
      const doc = await Party.create(payload);
      const plain = toPlain(doc.toObject());
      if (itemBody.zone_id) {
        await syncPartyZoneMembership(plain._id, itemBody.zone_id);
      }
      createdParties.push(plain);
      if (derived.gst_no) seenGstInBatch.add(derived.gst_no);
      if (derived.party_name_normalized) seenNameInBatch.add(derived.party_name_normalized);
      for (const p of derived.normalized_phones) seenPhoneInBatch.add(p);
    } catch (err) {
      if (err && (err.code === 11000 || err.code === 11001)) {
        skipped.push({
          index: idx,
          party_name: name,
          gst_no: derived.gst_no,
          mobile: payload.mobile,
          reason: `Duplicate key (${Object.keys(err.keyValue || {}).join(', ') || 'record'})`,
        });
      } else {
        throw err;
      }
    }
  }

  if (createdParties.length > 0 && user) {
    await activityService.create({
      actor: user._id,
      entity_type: 'party',
      entity_id: createdParties[0]._id,
      action: 'created',
      message: `Bulk uploaded ${createdParties.length} parties (skipped ${skipped.length})`,
    });
  }

  return {
    created: createdParties,
    skipped,
    summary: {
      total: items.length,
      createdCount: createdParties.length,
      skippedCount: skipped.length,
    },
  };
}

async function bulkDelete(ids, user) {
  if (!Array.isArray(ids) || ids.length === 0) {
    return { count: 0, deletedIds: [] };
  }

  const { Party } = getModels();

  const docs = await Party.find({
    _id: { $in: ids },
    deletedAt: null,
  });

  const deletedIds = [];
  const deletedNames = [];

  for (const doc of docs) {
    await doc.softDelete();
    deletedIds.push(doc._id.toString());
    deletedNames.push(doc.party_name);
  }

  if (deletedIds.length > 0 && user) {
    await activityService.create({
      actor: user._id,
      entity_type: "party",
      entity_id: deletedIds[0],
      action: "deleted",
      message: `Bulk soft-deleted ${deletedIds.length} parties: ${deletedNames.join(", ")}`,
    });
  }

  return {
    count: deletedIds.length,
    deletedIds,
  };
}

async function syncFromGoogleSheet(row) {
  const { Party } = getModels();
  const mongoose = require('mongoose');

  if (!row || typeof row !== 'object') {
    throw new ApiError(400, 'Invalid row payload');
  }

  // Find by ID or GSTIN
  const rawId = row._id || row.id || row.party_id;
  const isMongoId = rawId && mongoose.Types.ObjectId.isValid(rawId);

  let doc = null;
  if (isMongoId) {
    doc = await Party.findOne({ _id: rawId, deletedAt: null });
  }

  const gstVal = row.gst_no ? String(row.gst_no).trim().toUpperCase() : '';
  if (!doc && gstVal) {
    doc = await Party.findOne({ gst_no: gstVal, deletedAt: null });
  }

  // Parse attributes
  const typeRaw = row.party_type ? String(row.party_type).trim().toLowerCase() : undefined;
  const activeRaw = row.is_active ?? row.active;
  const isActive = activeRaw !== undefined ? (String(activeRaw).toLowerCase() === 'true' || activeRaw === true || activeRaw === '1' || activeRaw === 1) : undefined;
  const featuredRaw = row.is_featured ?? row.featured;
  const isFeatured = featuredRaw !== undefined
    ? (String(featuredRaw).toLowerCase() === 'true' || featuredRaw === true || featuredRaw === '1' || featuredRaw === 1)
    : undefined;
  const sraRaw = row.sra;
  const isSra = sraRaw !== undefined ? (String(sraRaw).toLowerCase() === 'true' || sraRaw === true || sraRaw === '1' || sraRaw === 1) : undefined;

  const payload = {};
  if (row.party_name || row.name) payload.party_name = String(row.party_name || row.name).trim();
  if (typeRaw && ['customer', 'supplier', 'both', 'leads', 'lead', 'quotation', 'quotations', 'visits', 'visit'].includes(typeRaw)) payload.party_type = typeRaw;
  
  if (row.contact_person || row.contact) payload.contact_person = String(row.contact_person || row.contact).trim();
  if (row.mobile || row.phone) payload.mobile = String(row.mobile || row.phone).trim();
  if (row.email) payload.email = String(row.email).trim().toLowerCase();
  if (gstVal) payload.gst_no = gstVal;
  if (row.drug_license_no || row.drug_license) payload.drug_license_no = String(row.drug_license_no || row.drug_license).trim();
  
  if (row.district) payload.district = String(row.district).trim();
  if (row.state) payload.state = String(row.state).trim();
  if (row.city) payload.city = String(row.city).trim();
  if (row.country_id) payload.country_id = String(row.country_id).trim();
  if (row.state_id) payload.state_id = String(row.state_id).trim();
  if (row.district_id) payload.district_id = String(row.district_id).trim();
  if (row.city_id) payload.city_id = String(row.city_id).trim();
  if (row.zone_id) payload.zone_id = String(row.zone_id).trim();
  const zoneNameRaw = row.zone_name ?? row.zone ?? row.operational_zone;
  if (zoneNameRaw != null && String(zoneNameRaw).trim()) {
    payload.zone_name = String(zoneNameRaw).trim();
  }
  if (row.category_id) payload.category_id = String(row.category_id).trim();
  const catNameRaw = row.category_name ?? row.party_category ?? row.category;
  if (catNameRaw != null && String(catNameRaw).trim()) {
    payload.category_name = String(catNameRaw).trim();
  }
  if (row.payment_terms) payload.payment_terms = String(row.payment_terms).trim();
  const rawSheetAssignedUsers = row.assigned_users ?? row.assigned_user ?? row.portal_users;
  if (rawSheetAssignedUsers !== undefined) {
    payload.assigned_users = await resolveSheetAssignedUsers(rawSheetAssignedUsers);
  }

  const billingPatch = {};
  if (row.country) billingPatch.country = String(row.country).trim();
  if (row.state) billingPatch.state = String(row.state).trim();
  if (row.district) billingPatch.district = String(row.district).trim();
  if (row.city) billingPatch.city = String(row.city).trim();
  if (Object.keys(billingPatch).length > 0) {
    payload.billing_address = {
      ...(doc?.billing_address && typeof doc.billing_address === 'object' ? doc.billing_address : {}),
      ...billingPatch,
    };
  }

  if (isActive !== undefined) payload.is_active = isActive;
  if (isFeatured !== undefined) payload.is_featured = isFeatured;
  if (isSra !== undefined) payload.sra = isSra;
  
  const sraFromDateRaw = row.sra_from_date || row.sra_start || row.sra_start_date;
  const sraToDateRaw = row.sra_to_date || row.sra_end || row.sra_end_date;
  if (sraFromDateRaw !== undefined) payload.sra_from_date = parseDateOrNull(sraFromDateRaw);
  if (sraToDateRaw !== undefined) payload.sra_to_date = parseDateOrNull(sraToDateRaw);

  // Contacts handling
  if (payload.contact_person || payload.mobile || payload.email) {
    const mainContact = {
      name: payload.contact_person || (doc ? doc.contact_person : ''),
      phone: payload.mobile || (doc ? doc.mobile : ''),
      email: payload.email || (doc ? doc.email : ''),
      department: doc && doc.contacts && doc.contacts[0] ? doc.contacts[0].department : 'Main'
    };
    payload.contacts = [mainContact];
  }

  if (Array.isArray(payload.contacts) && payload.contacts.length > 0) {
    assertUniquePartyContacts(payload.contacts);
  }

  await resolvePartyGeoFields(payload);
  await applyPartyZoneField(payload);
  delete payload.zone_name;
  await applyPartyCategoryField(payload);
  delete payload.category_name;

  const persistPayload = { ...payload };
  delete persistPayload.city;

  if (!doc && (persistPayload.party_name || persistPayload.gst_no)) {
    const dupCheck = await findDuplicateParties(Party, persistPayload, { includeDeleted: false });
    const match = dupCheck.matches.find((m) =>
      m.matchReasons.some((r) => r === 'gst_exact' || r === 'name_geo' || r === 'name_exact')
    );
    if (match) {
      doc = await Party.findOne({ _id: match._id, deletedAt: null });
    }
  }

  if (doc) {
    for (const [k, v] of Object.entries(persistPayload)) {
      doc.set(k, v);
    }
    const mergedForDup = {
      party_name: doc.party_name,
      gst_no: doc.gst_no,
      mobile: doc.mobile,
      contacts: doc.contacts,
    };
    const derived = buildDuplicateFields(mergedForDup);
    doc.set('party_name_normalized', derived.party_name_normalized);
    doc.set('normalized_phones', derived.normalized_phones);
    if (derived.gst_no) doc.set('gst_no', derived.gst_no);
    await doc.save();
    await doc.populate('assigned_users', ASSIGNED_USER_SELECT);
    const plain = toPlain(doc.toObject());
    if (
      Object.prototype.hasOwnProperty.call(payload, 'zone_id') ||
      zoneNameRaw != null
    ) {
      await syncPartyZoneMembership(plain._id, payload.zone_id || null);
    }
    return plain;
  }

  // defaults
  if (!persistPayload.party_name) persistPayload.party_name = 'New Sheet Party';
  if (persistPayload.party_type === undefined) persistPayload.party_type = 'customer';
  Object.assign(persistPayload, buildDuplicateFields(persistPayload));

  const newDoc = await Party.create(persistPayload);
  await newDoc.populate('assigned_users', ASSIGNED_USER_SELECT);
  const plain = toPlain(newDoc.toObject());
  if (payload.zone_id) {
    await syncPartyZoneMembership(plain._id, payload.zone_id);
  }
  return plain;
}

async function bulkAssignUsers({ partyIds, assigned_users = [], mode = 'replace' }, user) {
  const { Party } = getModels();
  const userIds = await resolveAssignedUsers(assigned_users);
  const objectUserIds = userIds.map((id) => new mongoose.Types.ObjectId(id));
  const targetIds = partyIds.map((id) => new mongoose.Types.ObjectId(String(id).trim()));

  let updateOp;
  if (mode === 'add') {
    updateOp = { $addToSet: { assigned_users: { $each: objectUserIds } } };
  } else if (mode === 'remove') {
    updateOp = { $pull: { assigned_users: { $in: objectUserIds } } };
  } else {
    updateOp = { $set: { assigned_users: objectUserIds } };
  }

  const res = await Party.updateMany({ _id: { $in: targetIds }, deletedAt: null }, updateOp);

  await activityService.create({
    actor: user._id,
    entity_type: 'party',
    action: 'bulk_assigned_users',
    message: `Bulk ${mode} ${userIds.length} user(s) across ${res.modifiedCount || 0} party record(s)`,
  });

  return {
    matchedCount: res.matchedCount || 0,
    modifiedCount: res.modifiedCount || 0,
    mode,
    assigned_users: userIds,
  };
}

const fs = require('fs');
const path = require('path');

function getPartyCache() {
  const dockerPath = '/proto-contracts';
  const contracts = require(
    fs.existsSync(dockerPath) ? dockerPath : path.resolve(__dirname, '../../../../proto-contracts')
  );
  return contracts.createNamespaceCache('party', () => process.env.CACHE_GRPC_ADDR || '');
}

async function invalidatePartyCache({ id, ids } = {}) {
  const cache = getPartyCache();
  const keys = [];
  if (id) keys.push(`item:${id}`);
  if (Array.isArray(ids)) {
    for (const i of ids) if (i) keys.push(`item:${i}`);
  }
  await Promise.all([
    keys.length ? cache.delMany(keys) : Promise.resolve(0),
    cache.invalidatePrefix('list:'),
  ]);
}

module.exports = {
  list: async (query = {}) => {
    const cache = getPartyCache();
    return cache.getOrSet(`list:${cache.hashQuery(query)}`, () => list(query), 60);
  },
  get: async (id) => {
    const cache = getPartyCache();
    return cache.getOrSet(`item:${id}`, () => get(id), 300);
  },
  checkDuplicate,
  create: async (body, user) => {
    const res = await create(body, user);
    void invalidatePartyCache({ id: res?._id || res?.id });
    return res;
  },
  update: async (id, patch, user) => {
    const res = await update(id, patch, user);
    void invalidatePartyCache({ id });
    return res;
  },
  listDeleted,
  softDelete: async (id, user) => {
    const res = await softDelete(id, user);
    void invalidatePartyCache({ id });
    return res;
  },
  restore: async (id, user) => {
    const res = await restore(id, user);
    void invalidatePartyCache({ id });
    return res;
  },
  bulkCreate: async (items, user) => {
    const res = await bulkCreate(items, user);
    const createdIds = Array.isArray(res?.created) ? res.created.map((p) => p?._id || p?.id).filter(Boolean) : [];
    void invalidatePartyCache({ ids: createdIds });
    return res;
  },
  bulkDelete: async (ids, user) => {
    const res = await bulkDelete(ids, user);
    void invalidatePartyCache({ ids: Array.isArray(ids) ? ids : [] });
    return res;
  },
  bulkAssignUsers: async (args, user) => {
    const res = await bulkAssignUsers(args, user);
    void invalidatePartyCache({ ids: Array.isArray(args?.partyIds) ? args.partyIds : [] });
    return res;
  },
  syncFromGoogleSheet: async (row) => {
    const res = await syncFromGoogleSheet(row);
    void invalidatePartyCache({ id: res?._id || res?.id });
    return res;
  },
};

