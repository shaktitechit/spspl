/**
 * @fileoverview Ensure Product indexes allow shared HSN codes and non-unique legacy SKUs.
 * @module modules/products/product.bootstrap
 */
const { getModels } = require('../../data/mongoRegistry');

async function bootstrapProductIndexes() {
  const { Product } = getModels();
  if (!Product) return;

  let indexes = [];
  try {
    indexes = await Product.collection.indexes();
  } catch (err) {
    // Collection does not exist yet (NamespaceNotFound = 26)
    if (err && (err.code === 26 || err.codeName === 'NamespaceNotFound')) {
      try {
    await Product.createIndexes();
  } catch (err) {
    if (err && (err.code === 11000 || err.code === 85 || err.code === 86)) {
      console.warn(
        `[product-service] Warning: scoped unique index on (company_id, sku) deferred (${err.message}). Service-level validation remains active.`
      );
      return;
    }
    throw err;
  }
      return;
    }
    throw err;
  }

  for (const idx of indexes) {
    const key = idx.key || {};
    const keys = Object.keys(key);

    // Drop legacy unique index on sku so multiple products cannot hit E11000
    if (idx.unique && keys.length === 1 && keys[0] === 'sku') {
      await Product.collection.dropIndex(idx.name);
      console.log(`[product-service] Dropped legacy unique index: ${idx.name}`);
      continue;
    }

    // Drop any unique index on hsn_code if one was ever created externally
    if (idx.unique && keys.length === 1 && keys[0] === 'hsn_code') {
      await Product.collection.dropIndex(idx.name);
      console.log(`[product-service] Dropped unique index on hsn_code: ${idx.name}`);
      continue;
    }

    // Drop legacy subgroup indexes after ProductSubgroup module removal
    if (keys.includes('product_subgroup')) {
      await Product.collection.dropIndex(idx.name);
      console.log(`[product-service] Dropped legacy subgroup index: ${idx.name}`);
      continue;
    }

    // Replace outdated text index so hsn_code is included in text search
    const isTextIndex = Object.values(key).includes('text') || Boolean(idx.weights);
    if (isTextIndex && (!idx.weights || !Object.prototype.hasOwnProperty.call(idx.weights, 'hsn_code'))) {
      await Product.collection.dropIndex(idx.name);
      console.log(`[product-service] Dropped outdated Product text index: ${idx.name}`);
    }
  }

  try {
    await Product.createIndexes();
  } catch (err) {
    if (err && (err.code === 11000 || err.code === 85 || err.code === 86)) {
      console.warn(
        `[product-service] Warning: scoped unique index on (company_id, sku) deferred (${err.message}). Service-level validation remains active.`
      );
      return;
    }
    throw err;
  }
}

module.exports = {
  bootstrapProductIndexes,
};
