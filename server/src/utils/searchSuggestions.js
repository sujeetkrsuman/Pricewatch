const POPULAR_PRODUCTS = [
  { name: 'Apple iPhone 15', category: 'mobile', brand: 'Apple' },
  { name: 'Apple iPhone 16', category: 'mobile', brand: 'Apple' },
  { name: 'Apple iPhone 15 Pro', category: 'mobile', brand: 'Apple' },
  { name: 'Samsung Galaxy S24', category: 'mobile', brand: 'Samsung' },
  { name: 'Samsung Galaxy S24 Ultra', category: 'mobile', brand: 'Samsung' },
  { name: 'Samsung Galaxy A55', category: 'mobile', brand: 'Samsung' },
  { name: 'OnePlus 12', category: 'mobile', brand: 'OnePlus' },
  { name: 'OnePlus Nord CE 4', category: 'mobile', brand: 'OnePlus' },
  { name: 'Google Pixel 8a', category: 'mobile', brand: 'Google' },
  { name: 'Redmi Note 13 Pro', category: 'mobile', brand: 'Xiaomi' },
  { name: 'Realme Narzo 70 Pro', category: 'mobile', brand: 'Realme' },
  { name: 'Apple MacBook Air M2', category: 'laptop', brand: 'Apple' },
  { name: 'Apple MacBook Air M3', category: 'laptop', brand: 'Apple' },
  { name: 'HP Pavilion 15 Laptop', category: 'laptop', brand: 'HP' },
  { name: 'Lenovo IdeaPad Slim 5', category: 'laptop', brand: 'Lenovo' },
  { name: 'ASUS ROG Strix G16', category: 'laptop', brand: 'ASUS' },
  { name: 'Dell Inspiron 15', category: 'laptop', brand: 'Dell' },
  { name: 'Sony WH-1000XM5 Headphones', category: 'electronics', brand: 'Sony' },
  { name: 'Sony WH-1000XM4 Headphones', category: 'electronics', brand: 'Sony' },
  { name: 'Apple AirPods Pro 2nd Gen', category: 'electronics', brand: 'Apple' },
  { name: 'boAt Rockerz 450', category: 'electronics', brand: 'boAt' },
  { name: 'JBL Tune 770NC', category: 'electronics', brand: 'JBL' },
  { name: 'Samsung 55 inch 4K Smart TV', category: 'electronics', brand: 'Samsung' },
  { name: 'LG 43 inch 4K Smart TV', category: 'electronics', brand: 'LG' },
  { name: 'Apple iPad Air M2', category: 'electronics', brand: 'Apple' },
  { name: 'Apple Watch Series 9', category: 'electronics', brand: 'Apple' },
  { name: 'Samsung Galaxy Watch 6', category: 'electronics', brand: 'Samsung' },
  { name: 'PlayStation 5 Slim', category: 'electronics', brand: 'Sony' },
  { name: 'Logitech MX Master 3S', category: 'electronics', brand: 'Logitech' },
  { name: 'Kindle Paperwhite', category: 'electronics', brand: 'Amazon' },
  { name: 'Dyson V12 Vacuum Cleaner', category: 'appliances', brand: 'Dyson' },
  { name: 'LG 7 kg Front Load Washing Machine', category: 'appliances', brand: 'LG' },
  { name: 'Nike Air Max Shoes', category: 'fashion', brand: 'Nike' },
  { name: 'Adidas Ultraboost', category: 'fashion', brand: 'Adidas' },
];

export function getCatalogSuggestions(query, limit = 6) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];

  const tokens = q.split(/\s+/).filter(Boolean);
  const scored = [];

  for (const item of POPULAR_PRODUCTS) {
    const hay = `${item.name} ${item.brand} ${item.category}`.toLowerCase();
    if (!tokens.every((t) => hay.includes(t))) continue;

    const startsWith = item.name.toLowerCase().startsWith(q) ? 0 : 1;
    scored.push({ ...item, score: startsWith });
  }

  scored.sort((a, b) => a.score - b.score || a.name.localeCompare(b.name));
  return scored.slice(0, limit).map(({ score, ...rest }) => rest);
}

export function buildStoreSearchLinks(query) {
  const q = String(query || '').trim();
  if (!q) return [];
  const encoded = encodeURIComponent(q);

  return [
    {
      store: 'amazon_in',
      label: 'Amazon India',
      searchUrl: `https://www.amazon.in/s?k=${encoded}`,
    },
    {
      store: 'flipkart',
      label: 'Flipkart',
      searchUrl: `https://www.flipkart.com/search?q=${encoded}`,
    },
    {
      store: 'croma',
      label: 'Croma',
      searchUrl: `https://www.croma.com/searchB?q=${encoded}%3Arelevance&text=${encoded}`,
    },
    {
      store: 'reliancedigital',
      label: 'Reliance Digital',
      searchUrl: `https://www.reliancedigital.in/search?q=${encoded}:relevance`,
    },
    {
      store: 'tatacliq',
      label: 'Tata CLiQ',
      searchUrl: `https://www.tatacliq.com/search/?searchCategory=all&text=${encoded}`,
    },
    {
      store: 'myntra',
      label: 'Myntra',
      searchUrl: `https://www.myntra.com/${encodeURIComponent(q.replace(/\s+/g, '-').toLowerCase())}`,
    },
  ];
}
