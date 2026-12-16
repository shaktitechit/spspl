/**
 * @fileoverview Sales Analytics & Pipeline-to-Sales Reporting Service.
 * @module modules/sales/saleReports.service
 */
const mongoose = require('mongoose');
const { getModels } = require('../../data/mongoRegistry');
const { isLeadAdmin } = require('../leads/lead.service');
const { getVisibleLeadUserIds } = require('../team/teamVisibility.service');

function toObjectId(id) {
  if (!id) return null;
  return mongoose.Types.ObjectId.isValid(id) ? new mongoose.Types.ObjectId(id) : id;
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function resolveDateRange(query = {}) {
  if (query.from || query.to) {
    const c = {};
    if (query.from) c.$gte = new Date(`${query.from}T00:00:00.000Z`);
    if (query.to) c.$lte = new Date(`${query.to}T23:59:59.999Z`);
    return c;
  }
  const period = query.period || 'this_year';
  if (period === 'all_time') return null;

  const now = new Date();
  const c = {};
  if (period === 'today') {
    c.$gte = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    c.$lte = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  } else if (period === 'this_week') {
    const day = now.getDay() || 7;
    const mon = new Date(now);
    mon.setDate(now.getDate() - day + 1);
    mon.setHours(0, 0, 0, 0);
    c.$gte = mon;
    c.$lte = now;
  } else if (period === 'this_month') {
    c.$gte = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1, 0, 0, 0));
    c.$lte = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999));
  } else if (period === 'last_month') {
    c.$gte = new Date(Date.UTC(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0));
    c.$lte = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999));
  } else if (period === 'this_quarter') {
    const qMonth = Math.floor(now.getMonth() / 3) * 3;
    c.$gte = new Date(Date.UTC(now.getFullYear(), qMonth, 1, 0, 0, 0));
    c.$lte = new Date(Date.UTC(now.getFullYear(), qMonth + 3, 0, 23, 59, 59, 999));
  } else if (period === 'this_year') {
    const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    c.$gte = new Date(Date.UTC(startYear, 3, 1, 0, 0, 0));
    c.$lte = new Date(Date.UTC(startYear + 1, 2, 31, 23, 59, 59, 999));
  }
  return Object.keys(c).length > 0 ? c : null;
}

async function getVisibleUserIds(user) {
  if (!user || isLeadAdmin(user)) return null;
  const visible = await getVisibleLeadUserIds(user);
  const ids = visible && visible.length > 0 ? visible : [user._id];
  return ids.map(toObjectId);
}

async function getSummaryReport(query = {}, user) {
  const { Lead, LeadQuotation, Sale } = getModels();
  const visibleIds = await getVisibleUserIds(user);
  const dateCond = resolveDateRange(query);

  const leadMatch = { deletedAt: null };
  const quoteMatch = { deletedAt: null };
  const saleMatch = { deletedAt: null, status: { $ne: 'cancelled' } };

  if (visibleIds) {
    leadMatch.$or = [{ assigned_to: { $in: visibleIds } }, { created_by: { $in: visibleIds } }];
    quoteMatch.$or = [
      { sales_person_user: { $in: visibleIds } },
      { created_by: { $in: visibleIds } },
      { signatory_user: { $in: visibleIds } },
    ];
    saleMatch.$or = [{ sales_person_user: { $in: visibleIds } }, { created_by: { $in: visibleIds } }];
  }

  if (query.sales_person && query.sales_person !== 'all') {
    const spId = toObjectId(query.sales_person);
    leadMatch.assigned_to = spId;
    quoteMatch.sales_person_user = spId;
    saleMatch.sales_person_user = spId;
  }

  if (dateCond) {
    leadMatch.createdAt = dateCond;
    quoteMatch.createdAt = dateCond;
    saleMatch.sale_date = dateCond;
  }

  const [leadsCount, quoteAgg, saleAgg] = await Promise.all([
    Lead.countDocuments(leadMatch),
    LeadQuotation.aggregate([
      { $match: quoteMatch },
      {
        $group: {
          _id: null,
          total_quotes: { $sum: 1 },
          total_quoted_value: { $sum: '$grand_total' },
          accepted_count: {
            $sum: { $cond: [{ $in: ['$status', ['accepted', 'converted']] }, 1, 0] },
          },
          accepted_value: {
            $sum: { $cond: [{ $in: ['$status', ['accepted', 'converted']] }, '$grand_total', 0] },
          },
        },
      },
    ]),
    Sale.aggregate([
      { $match: saleMatch },
      {
        $group: {
          _id: null,
          total_sales: { $sum: 1 },
          total_sales_value: { $sum: '$grand_total' },
          total_collected: { $sum: '$paid_amount' },
          total_balance: { $sum: '$balance_amount' },
          avg_deal_size: { $avg: '$grand_total' },
        },
      },
    ]),
  ]);

  const q = quoteAgg[0] || { total_quotes: 0, total_quoted_value: 0, accepted_count: 0, accepted_value: 0 };
  const s = saleAgg[0] || { total_sales: 0, total_sales_value: 0, total_collected: 0, total_balance: 0, avg_deal_size: 0 };

  const leadToSaleRate = leadsCount > 0 ? round2((s.total_sales / leadsCount) * 100) : 0;
  const quoteToSaleRate = q.total_quotes > 0 ? round2((s.total_sales / q.total_quotes) * 100) : 0;
  const collectionRate = s.total_sales_value > 0 ? round2((s.total_collected / s.total_sales_value) * 100) : 0;

  return {
    leads_count: leadsCount,
    total_quotes: q.total_quotes,
    total_quoted_value: round2(q.total_quoted_value),
    accepted_quotes_count: q.accepted_count,
    accepted_quotes_value: round2(q.accepted_value),
    total_sales_count: s.total_sales,
    total_sales_value: round2(s.total_sales_value),
    total_collected: round2(s.total_collected),
    total_balance: round2(s.total_balance),
    avg_deal_size: round2(s.avg_deal_size),
    lead_to_sale_rate: leadToSaleRate,
    quote_to_sale_rate: quoteToSaleRate,
    collection_rate: collectionRate,
  };
}

async function getSalesPerformance(query = {}, user) {
  const { Sale } = getModels();
  const visibleIds = await getVisibleUserIds(user);
  const dateCond = resolveDateRange(query);

  const match = { deletedAt: null, status: { $ne: 'cancelled' } };
  if (visibleIds) {
    match.$or = [{ sales_person_user: { $in: visibleIds } }, { created_by: { $in: visibleIds } }];
  }
  if (dateCond) match.sale_date = dateCond;

  const rows = await Sale.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$sales_person_user',
        sales_count: { $sum: 1 },
        booked_value: { $sum: '$grand_total' },
        collected_amount: { $sum: '$paid_amount' },
        balance_amount: { $sum: '$balance_amount' },
        avg_deal_size: { $avg: '$grand_total' },
        fallback_name: { $first: '$sales_person_name' },
      },
    },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'userDoc',
      },
    },
    { $unwind: { path: '$userDoc', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 1,
        name: { $ifNull: ['$userDoc.name', { $ifNull: ['$fallback_name', 'Unassigned'] }] },
        department: { $ifNull: ['$userDoc.department', ''] },
        sales_count: 1,
        booked_value: { $round: ['$booked_value', 2] },
        collected_amount: { $round: ['$collected_amount', 2] },
        balance_amount: { $round: ['$balance_amount', 2] },
        avg_deal_size: { $round: ['$avg_deal_size', 2] },
      },
    },
    { $sort: { booked_value: -1 } },
  ]);

  return rows;
}

async function getMonthlyTrends(query = {}, user) {
  const { Sale, LeadQuotation } = getModels();
  const visibleIds = await getVisibleUserIds(user);
  const dateCond = resolveDateRange(query);

  const saleMatch = { deletedAt: null, status: { $ne: 'cancelled' } };
  const quoteMatch = { deletedAt: null };
  if (visibleIds) {
    saleMatch.$or = [{ sales_person_user: { $in: visibleIds } }, { created_by: { $in: visibleIds } }];
    quoteMatch.$or = [{ sales_person_user: { $in: visibleIds } }, { created_by: { $in: visibleIds } }];
  }
  if (dateCond) {
    saleMatch.sale_date = dateCond;
    quoteMatch.createdAt = dateCond;
  }

  const [salesByMonth, quotesByMonth] = await Promise.all([
    Sale.aggregate([
      { $match: saleMatch },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$sale_date' } },
          sales_count: { $sum: 1 },
          booked_value: { $sum: '$grand_total' },
          collected_amount: { $sum: '$paid_amount' },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    LeadQuotation.aggregate([
      { $match: quoteMatch },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
          quotes_count: { $sum: 1 },
          quoted_value: { $sum: '$grand_total' },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);

  const monthMap = new Map();
  for (const q of quotesByMonth) {
    monthMap.set(q._id, {
      month: q._id,
      quotes_count: q.quotes_count,
      quoted_value: round2(q.quoted_value),
      sales_count: 0,
      booked_value: 0,
      collected_amount: 0,
    });
  }
  for (const s of salesByMonth) {
    const existing = monthMap.get(s._id) || {
      month: s._id,
      quotes_count: 0,
      quoted_value: 0,
      sales_count: 0,
      booked_value: 0,
      collected_amount: 0,
    };
    existing.sales_count = s.sales_count;
    existing.booked_value = round2(s.booked_value);
    existing.collected_amount = round2(s.collected_amount);
    monthMap.set(s._id, existing);
  }

  return Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month));
}

async function getProductBreakdown(query = {}, user) {
  const { Sale } = getModels();
  const visibleIds = await getVisibleUserIds(user);
  const dateCond = resolveDateRange(query);

  const match = { deletedAt: null, status: { $ne: 'cancelled' } };
  if (visibleIds) {
    match.$or = [{ sales_person_user: { $in: visibleIds } }, { created_by: { $in: visibleIds } }];
  }
  if (dateCond) match.sale_date = dateCond;

  const rows = await Sale.aggregate([
    { $match: match },
    { $unwind: '$items' },
    {
      $group: {
        _id: '$items.product_name',
        total_quantity: { $sum: '$items.quantity' },
        total_revenue: { $sum: '$items.line_total' },
        sales_count: { $sum: 1 },
        avg_rate: { $avg: '$items.rate' },
      },
    },
    {
      $project: {
        _id: 0,
        product_name: '$_id',
        total_quantity: 1,
        total_revenue: { $round: ['$total_revenue', 2] },
        sales_count: 1,
        avg_rate: { $round: ['$avg_rate', 2] },
      },
    },
    { $sort: { total_revenue: -1 } },
    { $limit: 25 },
  ]);

  return rows;
}

module.exports = {
  getSummaryReport,
  getSalesPerformance,
  getMonthlyTrends,
  getProductBreakdown,
};
