/**
 * Store Provider Layer
 * 
 * Defines the common interface that all store adapters must implement.
 * Each provider returns a standard result object with a status field.
 * 
 * Status codes:
 *   'success'                 - Data retrieved successfully
 *   'provider_not_configured' - API credentials not set in environment
 *   'rate_limited'            - Too many requests to the store API
 *   'product_not_found'       - URL does not resolve to a valid product
 *   'parse_error'             - Unexpected response format
 *   'network_error'           - Connection failure
 */

import {
  isAmazonPaApiConfigured,
  extractAsinFromUrl,
  searchAmazonItems,
  getAmazonItemByAsin,
} from './amazonPaApi.js';
import {
  isFlipkartApiConfigured,
  extractFlipkartPidFromUrl,
  getFlipkartItemByPid,
  searchFlipkartItems,
} from './flipkartApi.js';
import {
  isSerpApiConfigured,
  searchSerpApiShopping,
} from './serpApiProvider.js';
import { parseEcommerceUrl } from '../utils/urlParser.js';

export const PROVIDER_STATUS = {
  SUCCESS: 'success',
  NOT_CONFIGURED: 'provider_not_configured',
  RATE_LIMITED: 'rate_limited',
  NOT_FOUND: 'product_not_found',
  PARSE_ERROR: 'parse_error',
  NETWORK_ERROR: 'network_error',
};

function mapProviderErrorStatus(errorType) {
  switch (errorType) {
    case 'not_configured':
      return PROVIDER_STATUS.NOT_CONFIGURED;
    case 'rate_limited':
      return PROVIDER_STATUS.RATE_LIMITED;
    case 'not_found':
      return PROVIDER_STATUS.NOT_FOUND;
    case 'parse_error':
      return PROVIDER_STATUS.PARSE_ERROR;
    default:
      return PROVIDER_STATUS.NETWORK_ERROR;
  }
}

async function lookupViaSerpApi(productUrl, store, options = {}) {
  const parsed = parseEcommerceUrl(productUrl);
  const query = options.query || parsed.inferredName || parsed.externalProductId || productUrl;
  const res = await searchSerpApiShopping(query, {
    ...options,
    store,
    storeDomain: parsed.storeDomain || '',
  });
  if (!res.ok) {
    return {
      status: mapProviderErrorStatus(res.errorType),
      message: res.message,
      data: null,
    };
  }
  return {
    status: PROVIDER_STATUS.SUCCESS,
    data: {
      ...res.items[0],
      productUrl: productUrl || res.items[0].productUrl,
    },
  };
}

/**
 * Amazon India Provider
 * 
 * Uses the official Amazon Product Advertising API 5.0 (PA-API 5.0)
 * with AWS Signature Version 4 request signing.
 * Set in .env: AMAZON_ACCESS_KEY, AMAZON_SECRET_KEY, AMAZON_PARTNER_TAG
 * Optional in .env: AMAZON_HOST (default webservices.amazon.in),
 *   AMAZON_REGION (default eu-west-1), AMAZON_MARKETPLACE (default www.amazon.in)
 * 
 * NOTE: Amazon does NOT permit web scraping. This adapter uses the official
 * Product Advertising API only. Without credentials, it returns NOT_CONFIGURED.
 */
export const amazonProvider = {
  name: 'amazon_in',
  displayName: 'Amazon India',

  isConfigured() {
    return isAmazonPaApiConfigured() || isSerpApiConfigured();
  },

  validateProductUrl(url) {
    try {
      const parsed = new URL(url);
      return (
        parsed.hostname.includes('amazon.in') ||
        parsed.hostname.includes('amzn.in') ||
        parsed.hostname.includes('amzn.to')
      );
    } catch {
      return false;
    }
  },

  async searchProducts(query, options = {}) {
    if (isAmazonPaApiConfigured()) {
      const res = await searchAmazonItems(query, options);
      if (!res.ok) {
        return {
          status: mapProviderErrorStatus(res.errorType),
          message: res.message,
          data: [],
        };
      }
      return { status: PROVIDER_STATUS.SUCCESS, data: res.items };
    }

    if (isSerpApiConfigured()) {
      const res = await searchSerpApiShopping(query, { ...options, store: 'amazon_in', storeDomain: 'amazon.in' });
      if (!res.ok) {
        return { status: mapProviderErrorStatus(res.errorType), message: res.message, data: [] };
      }
      return { status: PROVIDER_STATUS.SUCCESS, data: res.items };
    }

    return {
      status: PROVIDER_STATUS.NOT_CONFIGURED,
      message: 'Amazon PA-API 5.0 (or SERPAPI_KEY) credentials are not configured in .env.',
      data: [],
    };
  },

  async getProductDetails(productUrl, options = {}) {
    if (isAmazonPaApiConfigured()) {
      const asin = extractAsinFromUrl(productUrl);
      if (!asin) {
        return {
          status: PROVIDER_STATUS.NOT_FOUND,
          message: 'Could not extract a valid 10-character ASIN from the Amazon URL.',
          data: null,
        };
      }

      const res = await getAmazonItemByAsin(asin, options);
      if (!res.ok) {
        return {
          status: mapProviderErrorStatus(res.errorType),
          message: res.message,
          data: null,
        };
      }
      return { status: PROVIDER_STATUS.SUCCESS, data: res.item };
    }

    if (isSerpApiConfigured()) {
      return lookupViaSerpApi(productUrl, 'amazon_in', options);
    }

    return {
      status: PROVIDER_STATUS.NOT_CONFIGURED,
      message: 'Amazon PA-API 5.0 (or SERPAPI_KEY) credentials not configured.',
      data: null,
    };
  },

  async getCurrentPrice(productUrl, options = {}) {
    const details = await this.getProductDetails(productUrl, options);
    if (details.status !== PROVIDER_STATUS.SUCCESS || !details.data) {
      return {
        status: details.status,
        message: details.message,
        price: null,
        currency: null,
      };
    }

    if (details.data.price === null) {
      return {
        status: PROVIDER_STATUS.PARSE_ERROR,
        message: 'Amazon PA-API returned the item without an active offer price.',
        price: null,
        currency: details.data.currency || 'INR',
        data: details.data,
      };
    }

    return {
      status: PROVIDER_STATUS.SUCCESS,
      price: details.data.price,
      currency: details.data.currency || 'INR',
      inStock: details.data.inStock,
      data: details.data,
    };
  },
};

/**
 * Flipkart Provider
 *
 * Uses official Flipkart Affiliate Product API v1.0 when FLIPKART_AFFILIATE_ID
 * and FLIPKART_AFFILIATE_TOKEN are set, or falls back to SerpApi when SERPAPI_KEY
 * is configured. Never scrapes Flipkart directly.
 */
export const flipkartProvider = {
  name: 'flipkart',
  displayName: 'Flipkart',

  isConfigured() {
    return isFlipkartApiConfigured() || isSerpApiConfigured();
  },

  validateProductUrl(url) {
    try {
      const parsed = new URL(url);
      return parsed.hostname.includes('flipkart.com') || parsed.hostname.includes('fkrt.it');
    } catch {
      return false;
    }
  },

  async searchProducts(query, options = {}) {
    if (isFlipkartApiConfigured()) {
      const res = await searchFlipkartItems(query, options);
      if (!res.ok) {
        return { status: mapProviderErrorStatus(res.errorType), message: res.message, data: [] };
      }
      return { status: PROVIDER_STATUS.SUCCESS, data: res.items };
    }

    if (isSerpApiConfigured()) {
      const res = await searchSerpApiShopping(query, { ...options, store: 'flipkart', storeDomain: 'flipkart.com' });
      if (!res.ok) {
        return { status: mapProviderErrorStatus(res.errorType), message: res.message, data: [] };
      }
      return { status: PROVIDER_STATUS.SUCCESS, data: res.items };
    }

    return {
      status: PROVIDER_STATUS.NOT_CONFIGURED,
      message: 'Flipkart Affiliate API (or SERPAPI_KEY) credentials are not configured in .env.',
      data: [],
    };
  },

  async getProductDetails(productUrl, options = {}) {
    if (isFlipkartApiConfigured()) {
      const pid = extractFlipkartPidFromUrl(productUrl);
      if (!pid) {
        return {
          status: PROVIDER_STATUS.NOT_FOUND,
          message: 'Could not extract a Flipkart product ID (pid) from URL.',
          data: null,
        };
      }
      const res = await getFlipkartItemByPid(pid, options);
      if (!res.ok) {
        return { status: mapProviderErrorStatus(res.errorType), message: res.message, data: null };
      }
      return { status: PROVIDER_STATUS.SUCCESS, data: res.item };
    }

    if (isSerpApiConfigured()) {
      return lookupViaSerpApi(productUrl, 'flipkart', options);
    }

    return {
      status: PROVIDER_STATUS.NOT_CONFIGURED,
      message: 'Flipkart Affiliate API (or SERPAPI_KEY) credentials are not configured in .env.',
      data: null,
    };
  },

  async getCurrentPrice(productUrl, options = {}) {
    const details = await this.getProductDetails(productUrl, options);
    if (details.status !== PROVIDER_STATUS.SUCCESS || !details.data) {
      return {
        status: details.status,
        message: details.message,
        price: null,
        currency: null,
      };
    }

    if (details.data.price === null) {
      return {
        status: PROVIDER_STATUS.PARSE_ERROR,
        message: 'Flipkart returned the item without an active selling price.',
        price: null,
        currency: details.data.currency || 'INR',
        data: details.data,
      };
    }

    return {
      status: PROVIDER_STATUS.SUCCESS,
      price: details.data.price,
      currency: details.data.currency || 'INR',
      inStock: details.data.inStock,
      data: details.data,
    };
  },
};

export const serpApiProvider = {
  name: 'serpapi',
  displayName: 'Multi-Store (SerpApi)',

  isConfigured() {
    return isSerpApiConfigured();
  },

  validateProductUrl(url) {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  },

  async searchProducts(query, options = {}) {
    if (!this.isConfigured()) {
      return {
        status: PROVIDER_STATUS.NOT_CONFIGURED,
        message: 'SERPAPI_KEY is not configured in .env.',
        data: [],
      };
    }
    const res = await searchSerpApiShopping(query, options);
    if (!res.ok) {
      return { status: mapProviderErrorStatus(res.errorType), message: res.message, data: [] };
    }
    return { status: PROVIDER_STATUS.SUCCESS, data: res.items };
  },

  async getProductDetails(productUrl, options = {}) {
    if (!this.isConfigured()) {
      return {
        status: PROVIDER_STATUS.NOT_CONFIGURED,
        message: 'SERPAPI_KEY is not configured in .env.',
        data: null,
      };
    }
    const parsed = parseEcommerceUrl(productUrl);
    return lookupViaSerpApi(productUrl, parsed.store || 'other', options);
  },

  async getCurrentPrice(productUrl, options = {}) {
    const details = await this.getProductDetails(productUrl, options);
    if (details.status !== PROVIDER_STATUS.SUCCESS || !details.data) {
      return {
        status: details.status,
        message: details.message,
        price: null,
        currency: null,
      };
    }
    if (details.data.price === null) {
      return {
        status: PROVIDER_STATUS.PARSE_ERROR,
        message: 'Provider returned product info without an active price.',
        price: null,
        currency: details.data.currency || 'INR',
        data: details.data,
      };
    }
    return {
      status: PROVIDER_STATUS.SUCCESS,
      price: details.data.price,
      currency: details.data.currency || 'INR',
      inStock: details.data.inStock,
      data: details.data,
    };
  },
};

export const providers = {
  amazon_in: amazonProvider,
  flipkart: flipkartProvider,
  serpapi: serpApiProvider,
};

export function getProvider(store) {
  if (providers[store]) return providers[store];
  return serpApiProvider;
}
