/**
 * @fileoverview Sales Service — manages commercial sales created from accepted quotations.
 * @module modules/sales/sale.service
 */
const mongoose = require('mongoose');
const { getModels } = require('../../data/mongoRegistry');
const { ApiError } = require('../../utils/ApiError');
const generateSaleNo = require('../../utils/generateSaleNo');
const generateOrderNo = require('../../utils/generateOrderNo');
const activityService = require('../activity/activity.service');
const notificationHelper = require('../../utils/notificationHelper');
const cacheService = require('../../services/cache.service');
const { isLeadAdmin, isLeadManagerElevated } = require('../leads/lead.service');
const { getVisibleLeadUserIds } = require('../team/teamVisibility.service');
const quotationService = require('../quotations/quotation.service');

function toObjectId(id) {
  if (!id) return null;
  return mongoose.Types.ObjectId.isValid(id) ? new mongoose.Types.ObjectId(id) : id;
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

async function buildScopeFilter(user, query = {}) {
  const andConditions = [{ deletedAt: null }];

  if (user && !isLeadAdmin(user)) {
    const visibleIds = await getVisibleLeadUserIds(user);
    if (visibleIds && Array.isArray(visibleIds) && visibleIds.length > 0) {
      const objIds = visibleIds.map(toObjectId);
      andConditions.push({
        $or: [
          { created_by: { $in: objIds } },
          { sales_person_user: { $in: objIds } },
        ],
      });
    } else {
      const userId = toObjectId(user._id);
      andConditions.push({
        $or: [{ created_by: userId }, { sales_person_user: userId }],
      });
    }
  }

  if (query.sales_person && query.sales_person !== 'all') {
    const spId = toObjectId(query.sales_person);
    andConditions.push({
      $or: [{ sales_person_user: spId }, { created_by: spId }],
    });
  }

  if (query.status && query.status !== 'all') {
    andConditions.push({ status: query.status });
  }

  if (query.payment_status && query.payment_status !== 'all') {
    andConditions.push({ payment_status: query.payment_status });
  }

  if (query.department && query.department !== 'all') {
    andConditions.push({
      $or: [{ department: query.department }, { departments: query.department }],
    });
  }

  if (query.from || query.to) {
    const dateCond = {};
    if (query.from) dateCond.$gte = new Date(`${query.from}T00:00:00.000Z`);
    if (query.to) dateCond.$lte = new Date(`${query.to}T23:59:59.999Z`);
    andConditions.push({ sale_date: dateCond });
  }

  if (query.search && String(query.search).trim()) {
    const rx = new RegExp(String(query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    andConditions.push({
      $or: [
        { sale_no: rx },
        { customer_name: rx },
        { customer_po_number: rx },
        { sales_person_name: rx },
        { gstin: rx },
      ],
    });
  }

  return andConditions.length === 1 ? andConditions[0] : { $and: andConditions };
}

async function resolveOrCreateParty(quotation, body, user, Party) {
  let targetPartyId = body.party_id || quotation.party_id || (quotation.lead ? quotation.lead.party_id : null);
  let existingParty = null;

  if (targetPartyId && mongoose.Types.ObjectId.isValid(targetPartyId)) {
    existingParty = await Party.findOne({ _id: targetPartyId, deletedAt: null });
  }

  if (!existingParty) {
    const partyData = body.party_data || {};
    const partyName =
      partyData.party_name ||
      body.party_name ||
      quotation.customer_name ||
      (quotation.lead ? quotation.lead.company_name || quotation.lead.name : '');
    const cleanGst = (partyData.gst_no || body.gst_no || quotation.gstin || '').toUpperCase().trim();
    const cleanPhone =
      quotation.phone ||
      quotation.cell ||
      (quotation.lead ? quotation.lead.phone : '') ||
      '';

    if (cleanGst) {
      existingParty = await Party.findOne({ gst_no: cleanGst, deletedAt: null });
    }
    if (!existingParty && partyName && cleanPhone) {
      existingParty = await Party.findOne({
        party_name: { $regex: new RegExp(`^${partyName.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
        mobile: cleanPhone.trim(),
        deletedAt: null,
      });
    }

    if (existingParty) {
      targetPartyId = existingParty._id;
    } else if (partyName) {
      const billingAddr = body.billing_address || {
        address_line_1: quotation.address?.address_line_1 || '',
        city: quotation.address?.city || '',
        district: quotation.address?.district || '',
        state: quotation.address?.state || '',
        pincode: quotation.address?.pincode || '',
        country: quotation.address?.country || 'India',
      };
      const newParty = await Party.create({
        company_id: user.company_id,
        party_type: partyData.party_type || 'customer',
        party_name: partyName,
        contact_person: quotation.kind_attn || quotation.customer_name || '',
        mobile: cleanPhone,
        email: quotation.email || '',
        gst_no: cleanGst || undefined,
        payment_terms: body.payment_terms || 'Advance',
        billing_address: billingAddr,
        shipping_address: body.shipping_address || billingAddr,
        created_by: user._id,
        is_active: true,
      });
      existingParty = newParty;
      targetPartyId = newParty._id;
    }
  }

  return { party: existingParty, partyId: targetPartyId };
}

/**
 * Create a Sale from an accepted Quotation.
 * Optionally also creates an OPMS Order if body.create_opms_order === true.
 */
async function createFromQuotation(quotationId, body = {}, user) {
  const { Sale, LeadQuotation, Lead, Party, User } = getModels();

  const quotation = await LeadQuotation.findOne({ _id: quotationId, deletedAt: null }).populate('lead');
  if (!quotation) throw new ApiError(404, 'Quotation not found');

  if (quotation.status === 'converted' && quotation.conversion?.sale_id) {
    throw new ApiError(400, 'This quotation has already been sent to Sales');
  }
  if (quotation.status === 'expired') {
    throw new ApiError(400, 'This quotation has expired. Please extend its validity first.');
  }
  if (quotation.status !== 'accepted') {
    throw new ApiError(400, 'Quotation must be accepted by the client before sending to Sales');
  }

  const existingSale = await Sale.findOne({
    quotation: quotation._id,
    deletedAt: null,
    status: { $ne: 'cancelled' },
  }).lean();
  if (existingSale) {
    throw new ApiError(400, `A sale (${existingSale.sale_no}) already exists for this quotation`);
  }

  let linkedOrderId = null;
  let targetPartyId = body.party_id || quotation.party_id || (quotation.lead ? quotation.lead.party_id : null);
  let resolvedParty = null;

  // Optionally create OPMS Order first while quotation.status is still 'accepted'
  if (body.create_opms_order === true) {
    const convResult = await quotationService.convert(quotationId, body, user);
    linkedOrderId = convResult?.order?._id || convResult?.quotation?.conversion?.order_id || null;
    targetPartyId = convResult?.party_id || convResult?.quotation?.conversion?.party_id || targetPartyId;
    if (targetPartyId) {
      resolvedParty = await Party.findById(targetPartyId).lean();
    }
  } else {
    const resolved = await resolveOrCreateParty(quotation, body, user, Party);
    resolvedParty = resolved.party;
    targetPartyId = resolved.partyId;
  }

  const saleDate = body.sale_date ? new Date(body.sale_date) : new Date();
  const saleNo = await generateSaleNo(saleDate);

  const sourceItems = Array.isArray(body.items) && body.items.length > 0 ? body.items : quotation.items || [];
  let subtotal = 0;
  let totalDiscount = 0;
  let totalGst = 0;
  let grandTotal = 0;

  const saleItems = sourceItems.map((it) => {
    const qty = Number(it.quantity || 1);
    const rate = Number(it.rate || 0);
    const gross = round2(qty * rate);
    const discPct = Number(it.discount_percent || 0);
    const discAmt =
      it.discount_amount !== undefined && it.discount_amount !== null
        ? round2(it.discount_amount)
        : round2((gross * discPct) / 100);
    const taxable = round2(Math.max(0, gross - discAmt));
    const gstEnabled = it.gst_enabled !== false;
    const gstRate = gstEnabled ? Number(it.gst_rate || 0) : 0;
    const gstAmt =
      it.total_gst_amount !== undefined && it.total_gst_amount !== null && !body.items
        ? round2(it.total_gst_amount)
        : round2((taxable * gstRate) / 100);
    const lineTotal = round2(taxable + gstAmt);

    subtotal = round2(subtotal + gross);
    totalDiscount = round2(totalDiscount + discAmt);
    totalGst = round2(totalGst + gstAmt);
    grandTotal = round2(grandTotal + lineTotal);

    return {
      product: it.product || null,
      product_name: it.product_name || 'Item',
      description: it.description || '',
      hsn_code: it.hsn_code || '',
      quantity: qty,
      unit: it.unit || 'Nos',
      mrp: Number(it.mrp || 0),
      rate,
      discount_percent: discPct,
      discount_amount: discAmt,
      taxable_amount: taxable,
      gst_enabled: gstEnabled,
      gst_text: it.gst_text || '',
      gst_rate: gstRate,
      cgst_rate: Number(it.cgst_rate || 0),
      cgst_amount: round2(it.cgst_amount || 0),
      sgst_rate: Number(it.sgst_rate || 0),
      sgst_amount: round2(it.sgst_amount || 0),
      igst_rate: Number(it.igst_rate || 0),
      igst_amount: round2(it.igst_amount || 0),
      total_gst_amount: gstAmt,
      line_total: lineTotal,
    };
  });

  const roundOff = body.round_off !== undefined ? round2(body.round_off) : round2(quotation.round_off || 0);
  const finalGrandTotal =
    body.grand_total !== undefined && body.grand_total !== null
      ? round2(body.grand_total)
      : round2(grandTotal + roundOff);

  const advanceAmount = Math.max(0, round2(body.advance_amount ?? quotation.advance_amount ?? 0));
  const initialPayments = [];
  if (advanceAmount > 0) {
    initialPayments.push({
      amount: advanceAmount,
      payment_date: saleDate,
      payment_mode: String(body.payment_mode || quotation.payment_mode || 'Bank Transfer').trim(),
      reference_no: String(body.payment_reference || quotation.payment_reference || '').trim(),
      remarks: 'Advance received at sale booking',
      recorded_by: user._id,
      recorded_at: new Date(),
    });
  }

  const paidAmount = Math.min(finalGrandTotal, advanceAmount);
  const balanceAmount = round2(Math.max(0, finalGrandTotal - paidAmount));
  const paymentStatus = balanceAmount <= 0.01 && finalGrandTotal > 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';

  const salesPersonId = body.sales_person_user || quotation.sales_person_user || quotation.created_by || user._id;
  let salesPersonName = body.sales_person_name || quotation.sales_person_name || '';
  if (!salesPersonName && salesPersonId) {
    const spUser = await User.findById(salesPersonId).select('name').lean();
    salesPersonName = spUser?.name || '';
  }

  const billingAddress = body.billing_address || resolvedParty?.billing_address || quotation.address || {};
  const shippingAddress = body.shipping_address || resolvedParty?.shipping_address || billingAddress;

  const secondaryRepsSource = Array.isArray(body.secondary_sales_persons)
    ? body.secondary_sales_persons
    : Array.isArray(quotation.secondary_sales_persons)
    ? quotation.secondary_sales_persons
    : [];

  const sale = await Sale.create({
    company_id: user.company_id || null,
    sale_no: saleNo,
    sale_date: saleDate,
    quotation: quotation._id,
    lead: quotation.lead?._id || quotation.lead || null,
    party_id: targetPartyId || null,
    order_id: linkedOrderId,
    customer_name: body.customer_name ?? (quotation.customer_name || resolvedParty?.party_name || ''),
    kind_attn: body.kind_attn ?? (quotation.kind_attn || ''),
    phone: body.phone ?? (quotation.phone || quotation.cell || ''),
    cell: body.cell ?? (quotation.cell || ''),
    email: body.email ?? (quotation.email || ''),
    gstin: body.gstin ?? (quotation.gstin || resolvedParty?.gst_no || ''),
    ref_no: body.ref_no ?? (quotation.ref_no || ''),
    customer_ref: body.customer_ref ?? (quotation.customer_ref || ''),
    subject: body.subject ?? (quotation.subject || ''),
    message: body.message ?? (quotation.message || ''),
    quotation_message: body.quotation_message ?? (quotation.quotation_message || ''),
    billing_address: billingAddress,
    shipping_address: shippingAddress,
    items: saleItems,
    quoted_total: round2(quotation.grand_total || finalGrandTotal),
    subtotal,
    total_discount: totalDiscount,
    gst_enabled: body.gst_enabled !== undefined ? Boolean(body.gst_enabled) : quotation.gst_enabled !== false,
    gst_text: body.gst_text ?? (quotation.gst_text || ''),
    total_gst: totalGst,
    round_off: roundOff,
    grand_total: finalGrandTotal,
    amount_in_words: body.amount_in_words ?? (quotation.amount_in_words || ''),
    terms_and_conditions: Array.isArray(body.terms_and_conditions)
      ? body.terms_and_conditions
      : Array.isArray(quotation.terms_and_conditions)
      ? quotation.terms_and_conditions
      : [],
    catalogs: Array.isArray(body.catalogs)
      ? body.catalogs
      : Array.isArray(quotation.catalogs)
      ? quotation.catalogs
      : [],
    branch_code: quotation.branch_code || '',
    company_branch_name: quotation.company_branch_name || '',
    company_name: quotation.company_name || '',
    company_regd_address: quotation.company_regd_address || '',
    company_phone: quotation.company_phone || '',
    company_email: quotation.company_email || '',
    company_gstin: quotation.company_gstin || '',
    bank_name: quotation.bank_name || '',
    account_name: quotation.account_name || '',
    account_number: quotation.account_number || '',
    ifsc_code: quotation.ifsc_code || '',
    branch_name: quotation.branch_name || '',
    account_type: quotation.account_type || '',
    signatory_name: quotation.signatory_name || '',
    signatory_phone: quotation.signatory_phone || '',
    signatory_email: quotation.signatory_email || '',
    signatory_designation: quotation.signatory_designation || '',
    signatory_user: quotation.signatory_user || null,
    customer_po_number: String(body.customer_po_number || quotation.customer_po_number || '').trim(),
    customer_po_date: body.customer_po_date ? new Date(body.customer_po_date) : quotation.customer_po_date || null,
    payment_terms: String(body.payment_terms || resolvedParty?.payment_terms || 'Advance').trim(),
    payment_status: paymentStatus,
    paid_amount: paidAmount,
    balance_amount: balanceAmount,
    payments: initialPayments,
    sales_person_user: salesPersonId,
    sales_person_name: salesPersonName,
    sales_person_phone: body.sales_person_phone ?? (quotation.sales_person_phone || ''),
    sales_person_email: body.sales_person_email ?? (quotation.sales_person_email || ''),
    sales_person_designation: body.sales_person_designation ?? (quotation.sales_person_designation || ''),
    secondary_sales_persons: secondaryRepsSource.map((s) => ({
      user: s.user?._id || s.user || null,
      name: s.name || s.user?.name || '',
      phone: s.phone || s.user?.phone || '',
      email: s.email || s.user?.email || '',
      designation: s.designation || s.user?.designation || '',
    })),
    department: body.department ?? (quotation.department || 'UPS/Batteries'),
    departments: Array.isArray(body.departments)
      ? body.departments
      : Array.isArray(quotation.departments)
      ? quotation.departments
      : [],
    branch_id: quotation.branch_id || null,
    status: 'active',
    notes: String(body.notes || '').trim(),
    created_by: user._id,
    updated_by: user._id,
  });

  // Update quotation conversion & status
  await LeadQuotation.updateOne(
    { _id: quotation._id },
    {
      $set: {
        status: 'converted',
        party_id: targetPartyId || quotation.party_id,
        'conversion.converted_at': new Date(),
        'conversion.converted_by': user._id,
        'conversion.party_id': targetPartyId || null,
        'conversion.sale_id': sale._id,
        ...(linkedOrderId ? { 'conversion.order_id': linkedOrderId } : {}),
        'conversion.customer_po_number': sale.customer_po_number,
        'conversion.customer_po_date': sale.customer_po_date,
        'conversion.advance_amount': advanceAmount,
        'conversion.payment_mode': String(body.payment_mode || '').trim(),
        'conversion.payment_reference': String(body.payment_reference || '').trim(),
        'conversion.notes': sale.notes,
        updated_by: user._id,
      },
    }
  );

  // Update linked Lead status to 'converted'
  if (quotation.lead) {
    const leadId = quotation.lead._id || quotation.lead;
    await Lead.updateOne(
      { _id: leadId, deletedAt: null },
      {
        $set: {
          status: 'converted',
          ...(targetPartyId ? { party_id: targetPartyId } : {}),
          updated_by: user._id,
        },
      }
    );
    await cacheService.invalidateLead(leadId);
  }

  await cacheService.invalidateQuotation(quotation._id, quotation.lead?._id || quotation.lead);
  await cacheService.invalidateReports();

  await activityService.create({
    actor: user._id,
    entity_type: 'sale',
    entity_id: sale._id,
    action: 'created',
    message: `Sale #${sale.sale_no} created from Quotation #${quotation.quotation_no} (₹${sale.grand_total.toLocaleString('en-IN')})`,
  });

  if (salesPersonId && String(salesPersonId) !== String(user._id)) {
    await notificationHelper.createForUser(salesPersonId, {
      title: 'Quotation Converted to Sale',
      message: `Quotation #${quotation.quotation_no} has been booked as Sale #${sale.sale_no}.`,
      type: 'success',
      entity_type: 'sale',
      entity_id: sale._id,
    });
  }

  return getById(sale._id, user);
}

async function listAll(query = {}, user) {
  const { Sale } = getModels();
  const filter = await buildScopeFilter(user, query);
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const [sales, total] = await Promise.all([
    Sale.find(filter)
      .sort({ sale_date: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('quotation', 'quotation_no quotation_date grand_total')
      .populate('lead', 'lead_no name company_name')
      .populate('party_id', 'party_name gst_no')
      .populate('order_id', 'order_no status')
      .populate('sales_person_user', 'name email department')
      .populate('secondary_sales_persons.user', 'name email department')
      .populate('created_by', 'name email')
      .lean(),
    Sale.countDocuments(filter),
  ]);

  return {
    sales,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit) || 1,
    },
  };
}

async function listPendingQuotations(query = {}, user) {
  const { LeadQuotation } = getModels();
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const andConditions = [
    { deletedAt: null },
    { status: 'accepted' },
    {
      $or: [
        { 'conversion.sale_id': null },
        { 'conversion.sale_id': { $exists: false } },
      ],
    },
  ];

  if (user && !isLeadAdmin(user)) {
    const visibleIds = await getVisibleLeadUserIds(user);
    const objIds = (visibleIds && visibleIds.length > 0 ? visibleIds : [user._id]).map(toObjectId);
    andConditions.push({
      $or: [
        { created_by: { $in: objIds } },
        { sales_person_user: { $in: objIds } },
        { signatory_user: { $in: objIds } },
      ],
    });
  }

  if (query.search && String(query.search).trim()) {
    const rx = new RegExp(String(query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    andConditions.push({
      $or: [{ quotation_no: rx }, { customer_name: rx }, { sales_person_name: rx }],
    });
  }

  const filter = { $and: andConditions };
  const [quotations, total] = await Promise.all([
    LeadQuotation.find(filter)
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('lead', 'lead_no name company_name')
      .populate('sales_person_user', 'name email department phone designation')
      .populate('secondary_sales_persons.user', 'name email department phone designation')
      .populate('catalogs')
      .lean(),
    LeadQuotation.countDocuments(filter),
  ]);

  return {
    quotations,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  };
}

async function getById(id, _user) {
  const { Sale } = getModels();
  if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(400, 'Invalid sale ID');

  const sale = await Sale.findOne({ _id: id, deletedAt: null })
    .populate('quotation', 'quotation_no quotation_date grand_total status version')
    .populate('lead', 'lead_no name company_name phone email status')
    .populate('party_id', 'party_name gst_no mobile email billing_address shipping_address')
    .populate('order_id', 'order_no status workflow_stage dispatch_status delivery_status grand_total')
    .populate('sales_person_user', 'name email phone department designation')
    .populate('secondary_sales_persons.user', 'name email phone department designation')
    .populate('signatory_user', 'name email phone department designation')
    .populate('catalogs')
    .populate('created_by', 'name email')
    .populate('payments.recorded_by', 'name email')
    .lean();

  if (!sale) throw new ApiError(404, 'Sale not found');
  return sale;
}

async function update(id, body = {}, user) {
  const { Sale } = getModels();
  const sale = await Sale.findOne({ _id: id, deletedAt: null });
  if (!sale) throw new ApiError(404, 'Sale not found');

  const allowedFields = [
    'customer_po_number',
    'customer_po_date',
    'payment_terms',
    'notes',
    'billing_address',
    'shipping_address',
    'sales_person_user',
    'sales_person_name',
  ];
  for (const field of allowedFields) {
    if (body[field] !== undefined) {
      sale[field] = body[field];
    }
  }
  sale.updated_by = user._id;
  await sale.save();

  await activityService.create({
    actor: user._id,
    entity_type: 'sale',
    entity_id: sale._id,
    action: 'updated',
    message: `Sale #${sale.sale_no} details updated`,
  });

  return getById(sale._id, user);
}

async function updateStatus(id, body = {}, user) {
  const { Sale } = getModels();
  const sale = await Sale.findOne({ _id: id, deletedAt: null });
  if (!sale) throw new ApiError(404, 'Sale not found');

  const validStatuses = ['active', 'cancelled'];
  if (!validStatuses.includes(body.status)) {
    throw new ApiError(400, `Invalid status. Allowed: ${validStatuses.join(', ')}`);
  }

  const prevStatus = sale.status;
  sale.status = body.status;
  if (body.status === 'cancelled') {
    sale.cancellation_reason = String(body.reason || body.cancellation_reason || '').trim();
    sale.cancelled_at = new Date();
    sale.cancelled_by = user._id;
  }
  sale.updated_by = user._id;
  await sale.save();

  await activityService.create({
    actor: user._id,
    entity_type: 'sale',
    entity_id: sale._id,
    action: 'status_changed',
    message: `Sale #${sale.sale_no} status changed from ${prevStatus} to ${body.status}`,
  });

  return getById(sale._id, user);
}

async function recordPayment(id, body = {}, user) {
  const { Sale } = getModels();
  const sale = await Sale.findOne({ _id: id, deletedAt: null });
  if (!sale) throw new ApiError(404, 'Sale not found');
  if (sale.status === 'cancelled') {
    throw new ApiError(400, 'Cannot record payment for a cancelled sale');
  }

  const amount = round2(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new ApiError(400, 'Payment amount must be greater than zero');
  }

  sale.payments.push({
    amount,
    payment_date: body.payment_date ? new Date(body.payment_date) : new Date(),
    payment_mode: String(body.payment_mode || 'Bank Transfer').trim(),
    reference_no: String(body.reference_no || '').trim(),
    remarks: String(body.remarks || '').trim(),
    recorded_by: user._id,
    recorded_at: new Date(),
  });

  const totalPaid = round2(sale.payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0));
  sale.paid_amount = totalPaid;
  sale.balance_amount = round2(Math.max(0, Number(sale.grand_total || 0) - totalPaid));
  sale.payment_status =
    sale.balance_amount <= 0.01 && sale.grand_total > 0
      ? 'paid'
      : totalPaid > 0
      ? 'partial'
      : 'unpaid';
  sale.updated_by = user._id;
  await sale.save();

  await activityService.create({
    actor: user._id,
    entity_type: 'sale',
    entity_id: sale._id,
    action: 'payment_recorded',
    message: `Recorded payment of ₹${amount.toLocaleString('en-IN')} on Sale #${sale.sale_no}`,
  });

  return getById(sale._id, user);
}

async function createOrderFromSale(id, body = {}, user) {
  const { Sale, LeadQuotation, Order, Product } = getModels();
  const sale = await Sale.findOne({ _id: id, deletedAt: null });
  if (!sale) throw new ApiError(404, 'Sale not found');
  if (sale.order_id) throw new ApiError(400, 'An OPMS Order is already linked to this sale');
  if (!sale.party_id) throw new ApiError(400, 'A customer Party is required to create an OPMS Order');

  const orderNo = await generateOrderNo(sale.party_id, new Date());
  const orderItems = [];

  for (const item of sale.items || []) {
    let productId = item.product;
    if (!productId && item.product_name) {
      const pDoc = await Product.findOne({ product_name: item.product_name, deletedAt: null }).lean();
      if (pDoc) productId = pDoc._id;
    }
    if (!productId) {
      const createdProduct = await Product.create({
        company_id: user.company_id,
        product_name: item.product_name || 'Product',
        unit: item.unit || 'Nos',
        base_price: item.rate || 0,
        minimum_sale_rate: item.rate || 0,
        mrp: item.rate || 0,
        gst_percent: item.gst_rate || 18,
        created_by: user._id,
      });
      productId = createdProduct._id;
    }
    orderItems.push({
      product: productId,
      product_name: item.product_name,
      hsn_code: item.hsn_code || undefined,
      unit: item.unit || 'Nos',
      ordered_quantity: item.quantity,
      approved_quantity: item.quantity,
      unit_price: item.rate,
      applied_rate_type: 'MANUAL',
      manual_price_override: true,
      discount_percent: item.discount_percent || 0,
      discount_amount: item.discount_amount || 0,
      gst_percent: item.gst_rate || 0,
      taxable_amount: item.taxable_amount || 0,
      gst_amount: item.total_gst_amount || 0,
      total_amount: item.line_total || 0,
      line_status: 'active',
    });
  }

  const createdOrder = await Order.create({
    company_id: user.company_id,
    order_no: orderNo,
    order_date: new Date(),
    customer_po_number: sale.customer_po_number || undefined,
    customer_po_date: sale.customer_po_date || undefined,
    advance_amount: sale.paid_amount || 0,
    party: sale.party_id,
    customer: sale.party_id,
    lead: sale.lead || undefined,
    quotation: sale.quotation || undefined,
    billing_address: sale.billing_address,
    shipping_address: sale.shipping_address,
    assigned_sales_user: sale.sales_person_user || user._id,
    current_assignee: sale.sales_person_user || user._id,
    current_department: 'admin',
    pending_with_role: 'admin',
    order_items: orderItems,
    subtotal: sale.subtotal,
    discount_amount: sale.total_discount,
    taxable_amount: round2(sale.subtotal - sale.total_discount),
    gst_amount: sale.total_gst,
    total_amount: sale.grand_total,
    grand_total: sale.grand_total,
    remarks: body.remarks || sale.notes || undefined,
    status: 'submitted',
    lifecycle_status: 'active',
    workflow_stage: 'admin_review',
    process_stage: 'pending_admin_approval',
    current_action: 'submitted',
    created_by: user._id,
    updated_by: user._id,
  });

  sale.order_id = createdOrder._id;
  sale.updated_by = user._id;
  await sale.save();

  if (sale.quotation) {
    await LeadQuotation.updateOne(
      { _id: sale.quotation },
      { $set: { 'conversion.order_id': createdOrder._id } }
    );
    await cacheService.invalidateQuotation(sale.quotation, sale.lead);
  }

  await activityService.create({
    actor: user._id,
    entity_type: 'sale',
    entity_id: sale._id,
    action: 'order_created',
    message: `Created OPMS Order #${createdOrder.order_no} from Sale #${sale.sale_no}`,
  });

  return getById(sale._id, user);
}

async function getDashboardStats(query = {}, user) {
  const { Sale, LeadQuotation } = getModels();
  const filter = await buildScopeFilter(user, query);
  const nonCancelledFilter = { $and: [filter, { status: { $ne: 'cancelled' } }] };

  const [agg, pendingQuotesAgg] = await Promise.all([
    Sale.aggregate([
      { $match: nonCancelledFilter },
      {
        $group: {
          _id: null,
          total_sales_count: { $sum: 1 },
          total_sales_value: { $sum: '$grand_total' },
          total_collected: { $sum: '$paid_amount' },
          total_balance: { $sum: '$balance_amount' },
          paid_count: { $sum: { $cond: [{ $eq: ['$payment_status', 'paid'] }, 1, 0] } },
          partial_count: { $sum: { $cond: [{ $eq: ['$payment_status', 'partial'] }, 1, 0] } },
          unpaid_count: { $sum: { $cond: [{ $eq: ['$payment_status', 'unpaid'] }, 1, 0] } },
        },
      },
    ]),
    LeadQuotation.aggregate([
      {
        $match: {
          deletedAt: null,
          status: 'accepted',
          $or: [{ 'conversion.sale_id': null }, { 'conversion.sale_id': { $exists: false } }],
        },
      },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          value: { $sum: '$grand_total' },
        },
      },
    ]),
  ]);

  const s = agg[0] || {
    total_sales_count: 0,
    total_sales_value: 0,
    total_collected: 0,
    total_balance: 0,
    paid_count: 0,
    partial_count: 0,
    unpaid_count: 0,
  };
  const pq = pendingQuotesAgg[0] || { count: 0, value: 0 };

  return {
    total_sales_count: s.total_sales_count,
    total_sales_value: round2(s.total_sales_value),
    total_collected: round2(s.total_collected),
    total_balance: round2(s.total_balance),
    paid_count: s.paid_count,
    partial_count: s.partial_count,
    unpaid_count: s.unpaid_count,
    pending_accepted_quotes_count: pq.count,
    pending_accepted_quotes_value: round2(pq.value),
  };
}

async function remove(id, user) {
  if (!isLeadManagerElevated(user)) {
    throw new ApiError(403, 'Only administrators, managers, or coordinators can delete sales');
  }
  const { Sale } = getModels();
  const sale = await Sale.findOne({ _id: id, deletedAt: null });
  if (!sale) throw new ApiError(404, 'Sale not found');

  sale.deletedAt = new Date();
  sale.updated_by = user._id;
  await sale.save();
  return { deleted: true };
}

module.exports = {
  buildScopeFilter,
  createFromQuotation,
  listAll,
  listPendingQuotations,
  getById,
  update,
  updateStatus,
  recordPayment,
  createOrderFromSale,
  getDashboardStats,
  remove,
};
