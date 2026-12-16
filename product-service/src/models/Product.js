/**
 * @fileoverview Product master schema for OPMS commercial engine
 * @module models/Product
 */

import mongoose from "mongoose";

const PRODUCT_TYPE_ENUM = ["individual", "kit"];

const productSchema = new mongoose.Schema(
  {
    company_id: { type: mongoose.Schema.Types.ObjectId, ref: "CompanyInfo", index: true },
    /* -------------------------------------------------------
     * BASIC INFO
     * ----------------------------------------------------- */

    product_name: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },

    /**
     * Product type: sold as a single item or as a kit.
     * Kit composition (multiple individuals) lives in ProductKitItem.items.
     */
    product_type: {
      type: String,
      enum: PRODUCT_TYPE_ENUM,
      default: "individual",
      index: true,
    },

    generic_name: {
      type: String,
      trim: true,
    },

    /**
     * Alternative searchable names
     * Example:
     * ["EX150", "Exide 150Ah", "Battery 150"]
     */
    aliases: [
      {
        type: String,
        trim: true,
        lowercase: true,
      },
    ],

    sku: {
      type: String,
      uppercase: true,
      trim: true,
      index: true,
    },

    hsn_code: {
      type: String,
      uppercase: true,
      trim: true,
      index: true,
    },

    /* -------------------------------------------------------
     * GROUPING
     * ----------------------------------------------------- */

    /**
     * Commercial grouping
     * Example:
     * Battery
     * Solar Panel
     * UPS
     * Inverter
     */
    product_group: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProductGroup",
      index: true,
    },

    /**
     * Product categories (many-to-many)
     */
    product_categories: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "ProductCategory",
      },
    ],

    /**
     * Brand name
     */
    brand: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProductBrand",
      index: true,
    },

    /**
     * Manufacturer name
     */
    manufacturer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProductManufacturer",
      index: true,
    },

    /* -------------------------------------------------------
     * COMMERCIAL
     * ----------------------------------------------------- */

    unit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProductUnit",
      index: true,
    },

    /**
     * Fallback/default rate
     */
    base_price: {
      type: Number,
      required: true,
      min: 0,
    },

    /**
     * Approval threshold
     */
    minimum_sale_rate: {
      type: Number,
      required: true,
      min: 0,
    },

    /**
     * Compliance/reference price
     */
    mrp: {
      type: Number,
      min: 0,
    },

    gst_percent: {
      type: Number,
      default: 18,
      min: 0,
      max: 100,
    },

    warranty_months: {
      type: Number,
      default: 0,
      min: 0,
    },

    /** Net weight of one sale unit (kg). Used for transport planning. */
    unit_weight_kg: {
      type: Number,
      min: 0,
    },

    /** Sale units per packed box. Used for transport package counts. */
    units_per_box: {
      type: Number,
      min: 1,
    },

    /* -------------------------------------------------------
     * META
     * ----------------------------------------------------- */

    description: {
      type: String,
      trim: true,
    },

    tags: [
      {
        type: String,
        trim: true,
        lowercase: true,
      },
    ],

    searchable_text: {
      type: String,
      select: false,
    },

    is_active: {
      type: Boolean,
      default: true,
      index: true,
    },

    /**
     * Highlighted / featured product for catalogs and dashboards
     */
    is_featured: {
      type: Boolean,
      default: false,
      index: true,
    },

    /** null = inherit group; explicit boolean overrides. */
    show_in_unbilled_order_list: {
      type: Boolean,
      default: null,
      index: true,
    },

    deletedAt: {
      type: Date,
      default: null,
      index: true,
    },

    created_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    updated_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  {
    timestamps: true,
  },
);

/* -------------------------------------------------------
 * TEXT SEARCH
 * ----------------------------------------------------- */

productSchema.index({
  product_name: "text",
  generic_name: "text",
  aliases: "text",
  sku: "text",
  hsn_code: "text",
  brand: "text",
  manufacturer: "text",
  product_group: "text",
});

/* -------------------------------------------------------
 * FILTER INDEXES
 * ----------------------------------------------------- */

productSchema.index({
  brand: 1,
  manufacturer: 1,
});

productSchema.index({
  is_active: 1,
  deletedAt: 1,
});

productSchema.index({
  is_featured: 1,
  is_active: 1,
});

productSchema.index({
  product_categories: 1,
});

productSchema.index(
  { company_id: 1, sku: 1 },
  {
    unique: true,
    partialFilterExpression: {
      deletedAt: null,
      sku: { $type: "string", $gt: "" },
    },
  }
);

/* -------------------------------------------------------
 * EXPORT
 * ----------------------------------------------------- */

export default mongoose.models.Product ||
  mongoose.model("Product", productSchema);
