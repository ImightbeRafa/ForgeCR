/**
 * Google Merchant Center RSS 2.0 product feed — built from the same catalog
 * the storefront pages use (buildCatalog + readConfig).
 */
import { PRODUCT, SITE } from './catalog.js';

const IMAGE = `${SITE.url}/images/product/pack-back-1200.webp`;

export function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** One Merchant item per purchasable size variant. */
export function feedItems(cat) {
  return cat.sizes().map((variant) => {
    const available = !cat.isSoldOut(variant.key);
    return {
      id: variant.key,
      itemGroupId: PRODUCT.slug,
      title: variant.name,
      description: PRODUCT.tagline,
      link: `${SITE.url}${PRODUCT.path}`,
      imageLink: IMAGE,
      availability: available ? 'in_stock' : 'out_of_stock',
      price: `${variant.price} CRC`,
      brand: SITE.name,
      size: variant.size
    };
  });
}

export function buildFeedXml(cat) {
  const items = feedItems(cat)
    .map((item) => {
      const lines = [
        '    <item>',
        `      <g:id>${escapeXml(item.id)}</g:id>`,
        `      <g:item_group_id>${escapeXml(item.itemGroupId)}</g:item_group_id>`,
        `      <g:title>${escapeXml(item.title)}</g:title>`,
        `      <g:description>${escapeXml(item.description)}</g:description>`,
        `      <g:link>${escapeXml(item.link)}</g:link>`,
        `      <g:image_link>${escapeXml(item.imageLink)}</g:image_link>`,
        `      <g:availability>${escapeXml(item.availability)}</g:availability>`,
        `      <g:price>${escapeXml(item.price)}</g:price>`,
        `      <g:brand>${escapeXml(item.brand)}</g:brand>`,
        `      <g:size>${escapeXml(item.size)}</g:size>`,
        '    </item>'
      ];
      return lines.join('\n');
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${escapeXml(SITE.name)}</title>
    <link>${escapeXml(SITE.url)}</link>
    <description>${escapeXml(`${PRODUCT.name} — ${PRODUCT.tagline}`)}</description>
${items}
  </channel>
</rss>
`;
}

/** Schema.org Product with one Offer per size, availability from real stock. */
export function productJsonLd(cat, { url = `${SITE.url}${PRODUCT.path}`, description = PRODUCT.tagline } = {}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: PRODUCT.name,
    description,
    image: [IMAGE],
    brand: { '@type': 'Brand', name: SITE.name },
    sku: PRODUCT.slug,
    offers: cat.sizes().map((variant) => ({
      '@type': 'Offer',
      sku: variant.key,
      name: `Talla ${variant.size}`,
      priceCurrency: 'CRC',
      price: String(variant.price),
      availability: cat.isSoldOut(variant.key)
        ? 'https://schema.org/OutOfStock'
        : 'https://schema.org/InStock',
      url
    }))
  };
}
