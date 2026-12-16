/**
 * @fileoverview Utilities (generateSaleNo).
 * @module utils/generateSaleNo
 */
const { getModels } = require('../data/mongoRegistry');

function escapeRegex(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Generates a unique sale number in the format: SAL-YYYYMM-XXXX
 * @param {Date|string} [saleDate]
 * @returns {Promise<string>}
 */
async function generateSaleNo(saleDate) {
  const { Sale } = getModels();
  const dateObj = saleDate ? new Date(saleDate) : new Date();
  const year = dateObj.getUTCFullYear();
  const month = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
  const prefix = `SAL-${year}${month}-`;

  const existing = await Sale.find({
    sale_no: new RegExp(`^${escapeRegex(prefix)}\\d+$`),
  })
    .select('sale_no')
    .lean();

  let maxSerial = 0;
  for (const row of existing) {
    const match = String(row.sale_no || '').match(/-(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxSerial) {
        maxSerial = n;
      }
    }
  }

  const nextSerial = String(maxSerial + 1).padStart(4, '0');
  return `${prefix}${nextSerial}`;
}

module.exports = generateSaleNo;
