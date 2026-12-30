import Product from '../models/Product.js';
import StoreListing from '../models/StoreListing.js';
import PriceHistory from '../models/PriceHistory.js';
import User from '../models/User.js';
import TrackedProduct from '../models/TrackedProduct.js';
import PriceAlert from '../models/PriceAlert.js';
import Notification from '../models/Notification.js';

export const DEMO_PRODUCTS = [
  {
    name: 'Samsung Galaxy S24 5G',
    brand: 'Samsung',
    category: 'mobile',
    imageUrl: 'https://images.samsung.com/is/image/samsung/p6pim/in/2401/gallery/in-galaxy-s24-s921-sm-s921bzkdins-thumb-539573401',
    description: 'Samsung Galaxy S24 5G with 6.2" FHD+ display, Snapdragon 8 Gen 3, 50MP camera',
    listings: [
      {
        store: 'amazon_in',
        productUrl: 'https://www.amazon.in/Samsung-Galaxy-S24-Smartphone-Titanium/dp/B0CWLW9MBD',
        externalProductId: 'B0CWLW9MBD',
        basePrices: [79999, 79999, 78999, 78999, 77999, 75999, 74999, 73999, 73999, 74999, 75999, 74999],
      },
      {
        store: 'flipkart',
        productUrl: 'https://www.flipkart.com/samsung-galaxy-s24-5g-cobalt-violet-256-gb/p/itmffe01cf19b16d',
        basePrices: [79990, 79990, 78990, 77990, 76490, 74990, 74990, 73490, 73490, 74990, 76490, 74990],
      },
    ],
  },
  {
    name: 'Sony WH-1000XM5 Wireless Headphones',
    brand: 'Sony',
    category: 'electronics',
    imageUrl: 'https://www.sony.co.in/image/5d02da5df552836db8bb2a2f1f7f6302?fmt=pjpeg&wid=330&bgcolor=FFFFFF&bgc=FFFFFF',
    description: 'Sony WH-1000XM5 noise cancelling headphones with 30hr battery, Hi-Res Audio',
    listings: [
      {
        store: 'amazon_in',
        productUrl: 'https://www.amazon.in/Sony-WH-1000XM5-Cancelling-Headphones-Microphone/dp/B09XS7JWHH',
        externalProductId: 'B09XS7JWHH',
        basePrices: [29990, 28990, 27990, 27990, 26990, 25990, 24990, 24990, 25990, 26990, 24990, 24990],
      },
      {
        store: 'flipkart',
        productUrl: 'https://www.flipkart.com/sony-wh-1000xm5-bluetooth-headset/p/itm7f27f92daecd4',
        basePrices: [29990, 29490, 28490, 27990, 26990, 25490, 24990, 24490, 25490, 26490, 24990, 24490],
      },
    ],
  },
  {
    name: 'Apple MacBook Air M2 (2022)',
    brand: 'Apple',
    category: 'laptop',
    imageUrl: 'https://store.storeimages.cdn-apple.com/4668/as-images.apple.com/is/macbook-air-midnight-config-20220606',
    description: 'Apple MacBook Air M2 chip, 13.6" Liquid Retina, 8GB RAM, 256GB SSD',
    listings: [
      {
        store: 'amazon_in',
        productUrl: 'https://www.amazon.in/Apple-MacBook-Laptop-chip-Starlight/dp/B0B3BVWJ6Y',
        externalProductId: 'B0B3BVWJ6Y',
        basePrices: [114900, 114900, 112900, 109900, 109900, 108900, 107900, 107900, 109900, 112900, 109900, 107900],
      },
      {
        store: 'flipkart',
        productUrl: 'https://www.flipkart.com/apple-macbook-air-m2-8-gb-256-gb-ssd-mac-os-monterey-mlxw3hn-a/p/itmb0fa0d2c90f54',
        basePrices: [114900, 112900, 110900, 108900, 108900, 107900, 106900, 106900, 108900, 110900, 107900, 106900],
      },
    ],
  },
  {
    name: 'Logitech MX Master 3S Wireless Mouse',
    brand: 'Logitech',
    category: 'electronics',
    imageUrl: 'https://resource.logitechg.com/w_386,ar_1.0,c_limit,f_auto,q_auto,dpr_1.0/d_transparent.gif/content/dam/gaming/en/products/mx-master-3s/mx-master-3s-top-view-graphite',
    description: 'Logitech MX Master 3S with 8K DPI sensor, Quiet Clicks, multi-device',
    listings: [
      {
        store: 'amazon_in',
        productUrl: 'https://www.amazon.in/Logitech-Master-Advanced-Wireless-Mouse/dp/B09HM94VDS',
        externalProductId: 'B09HM94VDS',
        basePrices: [9995, 9495, 8995, 8795, 8995, 9295, 8995, 8495, 8495, 8995, 8795, 8495],
      },
    ],
  },
  {
    name: 'boAt Airdopes 141 TWS Earbuds',
    brand: 'boAt',
    category: 'electronics',
    imageUrl: 'https://www.boat-lifestyle.com/cdn/shop/products/Airdopes141_BoldBlack_1_grande.jpg',
    description: 'boAt Airdopes 141 true wireless earbuds, 42H playback, ENx technology',
    listings: [
      {
        store: 'flipkart',
        productUrl: 'https://www.flipkart.com/boat-airdopes-141-bluetooth-headset/p/itm6ac36e3c2b18c',
        basePrices: [1799, 1699, 1599, 1499, 1399, 1299, 1199, 1199, 1299, 1399, 1299, 1199],
      },
    ],
  },
  {
    name: 'Kindle Paperwhite (11th Gen)',
    brand: 'Amazon',
    category: 'electronics',
    imageUrl: 'https://images-na.ssl-images-amazon.com/images/I/61l7eFoe5aL._AC_SL1000_.jpg',
    description: 'Kindle Paperwhite 6.8" display, 300 ppi, adjustable warm light, IPX8 waterproof',
    listings: [
      {
        store: 'amazon_in',
        productUrl: 'https://www.amazon.in/Kindle-Paperwhite-adjustable-warm-light/dp/B08N2QK2TG',
        externalProductId: 'B08N2QK2TG',
        basePrices: [13999, 13499, 12999, 12499, 11999, 11999, 11999, 12499, 12999, 12499, 11999, 11499],
      },
    ],
  },
];

export const DEMO_USER = {
  name: 'Demo User',
  email: 'demo@pricewatch.app',
  passwordHash: 'Demo@12345',
  role: 'user',
};

function generatePriceHistory(basePrices, storeListingId, productId, isDemoData) {
  const observations = [];
  const now = new Date();
  const daysBack = 90;
  const pricesPerPeriod = Math.floor(daysBack / basePrices.length);

  for (let day = daysBack; day >= 0; day--) {
    const periodIndex = Math.min(
      Math.floor((daysBack - day) / pricesPerPeriod),
      basePrices.length - 1
    );
    const basePrice = basePrices[periodIndex];
    const variation = ((day % 5) - 2) * 0.01 * basePrice;
    const price = Math.round((basePrice + variation) * 100) / 100;

    const observedAt = new Date(now);
    observedAt.setDate(observedAt.getDate() - day);
    observedAt.setHours(12, 0, 0, 0);

    observations.push({
      productId,
      storeListingId,
      price,
      currency: 'INR',
      observedAt,
      source: 'demo',
      verificationStatus: 'demo',
      isDemoData,
    });
  }

  return observations;
}

/**
 * Seeds deterministic demo products, 90-day price history, demo user,
 * and a sample triggered alert + notification.
 */
export async function seedDemoData({ reset = false, quiet = false } = {}) {
  const log = (...args) => {
    if (!quiet) console.log(...args);
  };

  if (reset) {
    await PriceHistory.deleteMany({ isDemoData: true });
    await PriceAlert.deleteMany({});
    await TrackedProduct.deleteMany({});
    await Notification.deleteMany({});
    await StoreListing.deleteMany({ isDemoData: true });
    await Product.deleteMany({ isDemoData: true });
    await User.deleteOne({ email: DEMO_USER.email });
    log('✅ Demo data cleared');
  }

  let demoUser = await User.findOne({ email: DEMO_USER.email });
  if (!demoUser) {
    demoUser = await User.create(DEMO_USER);
    log(`✅ Demo user created: ${DEMO_USER.email} / Demo@12345`);
  }

  let totalHistoryRecords = 0;

  for (const productData of DEMO_PRODUCTS) {
    const { listings: listingData, ...productFields } = productData;

    let product = await Product.findOne({
      normalizedProductName: productFields.name.toLowerCase().trim(),
      isDemoData: true,
    });

    if (!product) {
      product = await Product.create({ ...productFields, isDemoData: true });
      log(`📦 Created product: ${product.name}`);
    }

    for (const listData of listingData) {
      const { basePrices, ...listingFields } = listData;

      let listing = await StoreListing.findOne({ productId: product._id, store: listData.store });
      if (!listing) {
        const lastPrice = basePrices[basePrices.length - 1];
        listing = await StoreListing.create({
          ...listingFields,
          productId: product._id,
          currentPrice: lastPrice,
          lastCheckedAt: new Date(),
          lastSuccessfulCheckAt: new Date(),
          dataSource: 'demo',
          dataStatus: 'fresh',
          isDemoData: true,
        });

        const observations = generatePriceHistory(basePrices, listing._id, product._id, true);
        try {
          await PriceHistory.insertMany(observations, { ordered: false });
          totalHistoryRecords += observations.length;
        } catch {
          // Ignore duplicate key errors on partial re-seed
        }
      }
    }
  }

  const samsungProduct = await Product.findOne({ name: 'Samsung Galaxy S24 5G', isDemoData: true });
  const samsungAmazonListing = samsungProduct
    ? await StoreListing.findOne({ productId: samsungProduct._id, store: 'amazon_in' })
    : null;

  if (samsungProduct && samsungAmazonListing) {
    const existingTracked = await TrackedProduct.findOne({
      userId: demoUser._id,
      productId: samsungProduct._id,
    });

    if (!existingTracked) {
      const tracked = await TrackedProduct.create({
        userId: demoUser._id,
        productId: samsungProduct._id,
        storeListingId: samsungAmazonListing._id,
        targetPrice: 72000,
        isTracking: true,
      });

      const alert = await PriceAlert.create({
        userId: demoUser._id,
        trackedProductId: tracked._id,
        targetPrice: 72000,
        status: 'triggered',
        lastTriggeredAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        lastTriggeredPrice: 73999,
      });

      await Notification.create({
        userId: demoUser._id,
        alertId: alert._id,
        type: 'price_alert',
        title: '🎉 Price Alert Triggered!',
        message: 'Samsung Galaxy S24 5G is now ₹73,999 — your target price was ₹72,000.',
      });
    }
  }

  return {
    products: DEMO_PRODUCTS.length,
    historyRecords: totalHistoryRecords,
    demoEmail: DEMO_USER.email,
  };
}
