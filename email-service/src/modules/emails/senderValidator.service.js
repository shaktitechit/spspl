/**
 * @fileoverview Strict tenant sender validation — blocks any non-tenant or inactive `from` address.
 * @module modules/emails/senderValidator.service
 */
const TenantUser = require('../../models/TenantUser');
const { ApiError } = require('../../utils/ApiError');

/**
 * Parses a "From" value like `"Alice <alice@domain.com>"` or `"alice@domain.com"`.
 * @param {string} fromVal
 * @returns {{ name?: string, address: string } | null}
 */
function parseFromAddress(fromVal) {
  if (!fromVal || typeof fromVal !== 'string') return null;
  const str = fromVal.trim();
  if (!str) return null;

  const match = str.match(/^(?:["']?([^"']+)["']?\s+<)?([^<>\s]+@[^<>\s]+)>?$/);
  if (match) {
    return {
      name: match[1] ? match[1].trim() : undefined,
      address: match[2].trim().toLowerCase(),
    };
  }
  return null;
}

/**
 * Strictly validates that `from` belongs to an active user (or alias) in the Microsoft Graph tenant.
 * Never falls back to a default sender.
 *
 * @param {string} fromVal
 * @returns {Promise<{ address: string, name?: string, graphId: string, primaryMail: string }>}
 */
async function validateTenantSender(fromVal) {
  const parsed = parseFromAddress(fromVal);
  if (!parsed || !parsed.address) {
    throw new ApiError(400, 'A valid "from" email address is required.', undefined, 'INVALID_FROM_ADDRESS');
  }

  const email = parsed.address;
  const user = await TenantUser.findOne({
    $or: [
      { primaryMail: email },
      { userPrincipalName: email },
      { aliases: email },
    ],
  }).lean();

  if (!user) {
    throw new ApiError(
      403,
      `Sender "${email}" is not part of the Microsoft Graph tenant and is blocked.`,
      { from: email },
      'SENDER_NOT_IN_TENANT'
    );
  }

  if (!user.isActive) {
    throw new ApiError(
      403,
      `Sender "${email}" exists in the tenant but is inactive or has no active mailbox.`,
      {
        from: email,
        accountEnabled: user.accountEnabled,
        hasMailbox: user.hasMailbox,
      },
      'SENDER_INACTIVE'
    );
  }

  return {
    address: email,
    name: parsed.name || user.displayName || undefined,
    graphId: user.graphId,
    primaryMail: user.primaryMail || user.userPrincipalName,
  };
}

module.exports = {
  parseFromAddress,
  validateTenantSender,
};
