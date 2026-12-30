/**
 * CSV Import Service
 * 
 * Validates and imports historical price observations from CSV files.
 * 
 * Expected CSV columns:
 *   product_name, store, product_url, price, currency, observed_at, source
 * 
 * Optional:
 *   brand, category, external_product_id
 */

import { parse } from 'csv-parse';
import Product from '../models/Product.js';
import StoreListing from '../models/StoreListing.js';
import { recordPriceObservation } from './priceService.js';

const VALID_STORES = ['amazon_in', 'flipkart'];
const VALID_CURRENCIES = ['INR'];
const REQUIRED_COLUMNS = ['product_name', 'store', 'price', 'observed_at'];
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Parse and validate a CSV buffer.
 * 
 * @param {Buffer} fileBuffer - The uploaded CSV file content
 * @param {string} originalName - Original filename for logging
 * @returns {Object} { accepted, rejected, errors }
 */
export async function importHistoricalPricesFromCSV(fileBuffer, originalName) {
  const results = {
    filename: originalName,
    totalRows: 0,
    accepted: 0,
    rejected: 0,
    skipped: 0,
    errors: [],
    rejectedRows: [],
  };

  if (fileBuffer.length > MAX_FILE_SIZE_BYTES) {
    return {
      ...results,
      errors: [`File too large. Maximum size is ${MAX_FILE_SIZE_BYTES / 1024 / 1024} MB.`],
    };
  }

  let rows;
  try {
    rows = await parseCSV(fileBuffer);
  } catch (err) {
    return { ...results, errors: [`Failed to parse CSV: ${err.message}`] };
  }

  if (rows.length === 0) {
    return { ...results, errors: ['CSV file is empty.'] };
  }

  // Validate headers
  const headers = Object.keys(rows[0]).map((h) => h.trim().toLowerCase());
  const missingColumns = REQUIRED_COLUMNS.filter((col) => !headers.includes(col));
  if (missingColumns.length > 0) {
    return {
      ...results,
      errors: [`Missing required columns: ${missingColumns.join(', ')}. Required: ${REQUIRED_COLUMNS.join(', ')}`],
    };
  }

  results.totalRows = rows.length;

  for (let i = 0; i < rows.length; i++) {
    const rowNum = i + 2; // +2 for 1-indexed + header row
    const row = normalizeRow(rows[i]);
    const rowErrors = validateRow(row, rowNum);

    if (rowErrors.length > 0) {
      results.rejected++;
      results.rejectedRows.push({ row: rowNum, errors: rowErrors, data: row });
      continue;
    }

    try {
      const { product, listing } = await findOrCreateProductAndListing(row);
      const saveResult = await recordPriceObservation({
        storeListingId: listing._id,
        productId: product._id,
        price: parseFloat(row.price),
        source: row.source || 'csv_import',
        observedAt: new Date(row.observed_at),
        currency: row.currency || 'INR',
        verificationStatus: 'unverified',
        isDemoData: false,
      });

      if (saveResult.success) {
        if (saveResult.isNew) results.accepted++;
        else results.skipped++;
      } else {
        results.rejected++;
        results.rejectedRows.push({ row: rowNum, errors: [saveResult.message], data: row });
      }
    } catch (err) {
      results.rejected++;
      results.rejectedRows.push({ row: rowNum, errors: [err.message], data: row });
    }
  }

  return results;
}

function parseCSV(buffer) {
  return new Promise((resolve, reject) => {
    parse(
      buffer,
      {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        cast: false,
      },
      (err, records) => {
        if (err) reject(err);
        else resolve(records);
      }
    );
  });
}

function normalizeRow(row) {
  const normalized = {};
  for (const [key, value] of Object.entries(row)) {
    normalized[key.trim().toLowerCase()] = typeof value === 'string' ? value.trim() : value;
  }
  return normalized;
}

function validateRow(row, rowNum) {
  const errors = [];

  if (!row.product_name) errors.push('product_name is required');
  
  if (!row.store) {
    errors.push('store is required');
  } else if (!VALID_STORES.includes(row.store.toLowerCase())) {
    errors.push(`Invalid store "${row.store}". Supported: ${VALID_STORES.join(', ')}`);
  }

  if (!row.price) {
    errors.push('price is required');
  } else {
    const price = parseFloat(row.price);
    if (!Number.isFinite(price) || price < 0) {
      errors.push(`Invalid price "${row.price}". Must be a non-negative number.`);
    }
  }

  if (!row.observed_at) {
    errors.push('observed_at is required');
  } else {
    const date = new Date(row.observed_at);
    if (isNaN(date.getTime())) {
      errors.push(`Invalid date "${row.observed_at}". Use ISO 8601 format (e.g., 2024-01-15T10:30:00Z)`);
    } else if (date > new Date()) {
      errors.push(`Observation date "${row.observed_at}" is in the future.`);
    }
  }

  if (row.currency && !VALID_CURRENCIES.includes(row.currency.toUpperCase())) {
    errors.push(`Invalid currency "${row.currency}". Supported: ${VALID_CURRENCIES.join(', ')}`);
  }

  return errors;
}

async function findOrCreateProductAndListing(row) {
  const normalizedName = row.product_name.toLowerCase().trim();

  // Find existing product or create new one
  let product = await Product.findOne({ normalizedProductName: normalizedName });
  if (!product) {
    product = await Product.create({
      name: row.product_name,
      normalizedProductName: normalizedName,
      brand: row.brand || undefined,
      category: row.category || 'other',
    });
  }

  // Find existing listing or create new one
  const store = row.store.toLowerCase();
  let listing = await StoreListing.findOne({ productId: product._id, store });
  if (!listing) {
    listing = await StoreListing.create({
      productId: product._id,
      store,
      productUrl: row.product_url || `https://${store === 'amazon_in' ? 'amazon.in' : 'flipkart.com'}/product`,
      externalProductId: row.external_product_id || undefined,
      dataSource: 'csv_import',
      dataStatus: 'unverified',
    });
  }

  return { product, listing };
}
