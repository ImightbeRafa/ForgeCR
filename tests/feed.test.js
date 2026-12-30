import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCatalog, readConfig, PRICE, PRODUCT, SITE } from '../shared/catalog.js';
import { buildFeedXml, escapeXml, feedItems, productJsonLd } from '../shared/feed.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseRssItems(xml) {
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /xmlns:g="http:\/\/base\.google\.com\/ns\/1\.0"/);
  assert.match(xml, /<rss version="2\.0"/);
  const items = [];
  const itemRe = /<item>([\s\S]*?)<\/item>/g;
  let match;
  while ((match = itemRe.exec(xml))) {
    const body = match[1];
    const tag = (name) => {
      const m = body.match(new RegExp(`<g:${name}>([\\s\\S]*?)</g:${name}>`));
      assert.ok(m, `missing g:${name}`);
      return m[1];
    };
    items.push({
      id: tag('id'),
      itemGroupId: tag('item_group_id'),
      title: tag('title'),
      description: tag('description'),
      link: tag('link'),
      imageLink: tag('image_link'),
      availability: tag('availability'),
      price: tag('price'),
      brand: tag('brand'),
      size: tag('size')
    });
  }
  return items;
}

test('escapeXml escapes markup-sensitive characters', () => {
  assert.equal(escapeXml(`A & B <C> "x" 'y'`), 'A &amp; B &lt;C&gt; &quot;x&quot; &apos;y&apos;');
});

test('feed has one item per size and matches catalog price/availability', () => {
  const cat = buildCatalog(readConfig({}));
  const xml = buildFeedXml(cat);
  const items = parseRssItems(xml);
  const variants = cat.sizes();

  assert.equal(items.length, variants.length);
  assert.equal(items.length, 5);

  for (let i = 0; i < variants.length; i++) {
    const v = variants[i];
    const item = items[i];
    assert.equal(item.id, v.key);
    assert.equal(item.itemGroupId, PRODUCT.slug);
    assert.equal(item.title, v.name);
    assert.equal(item.description, PRODUCT.tagline);
    assert.equal(item.link, `${SITE.url}${PRODUCT.path}`);
    assert.equal(item.imageLink, `${SITE.url}/images/product/pack-back-1200.webp`);
    assert.equal(item.price, `${PRICE} CRC`);
    assert.equal(item.brand, SITE.name);
    assert.equal(item.size, v.size);
    assert.equal(item.availability, cat.isSoldOut(v.key) ? 'out_of_stock' : 'in_stock');
    assert.equal(item.availability, v.stock > 0 ? 'in_stock' : 'out_of_stock');
  }
});

test('feed availability follows VITE_SOLD_OUT and zero stock', () => {
  const cat = buildCatalog(readConfig({ VITE_SOLD_OUT: 'arnes-xl,arnes-4xl' }));
  const byId = Object.fromEntries(feedItems(cat).map((i) => [i.id, i]));
  assert.equal(byId['arnes-ml'].availability, 'in_stock');
  assert.equal(byId['arnes-xl'].availability, 'out_of_stock');
  assert.equal(byId['arnes-4xl'].availability, 'out_of_stock');
  assert.equal(byId['arnes-2xl'].availability, 'in_stock');
});

test('product JSON-LD offers one Offer per size with real availability', () => {
  const cat = buildCatalog(readConfig({ VITE_SOLD_OUT: 'arnes-3xl' }));
  const ld = productJsonLd(cat);
  assert.equal(ld['@type'], 'Product');
  assert.equal(ld.offers.length, cat.sizes().length);
  const bySku = Object.fromEntries(ld.offers.map((o) => [o.sku, o]));
  assert.equal(bySku['arnes-ml'].availability, 'https://schema.org/InStock');
  assert.equal(bySku['arnes-3xl'].availability, 'https://schema.org/OutOfStock');
  assert.equal(bySku['arnes-ml'].price, String(PRICE));
  assert.equal(bySku['arnes-ml'].priceCurrency, 'CRC');
});

test('build-pages writes public/feed.xml that matches the catalog', async () => {
  const { generatePages } = await import('../scripts/build-pages.js');
  generatePages('production');
  const xml = fs.readFileSync(path.join(root, 'public/feed.xml'), 'utf8');
  const cat = buildCatalog(readConfig({ ...process.env }));
  const expected = parseRssItems(buildFeedXml(cat));
  const actual = parseRssItems(xml);
  assert.deepEqual(actual, expected);

  const home = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(
    home,
    /<link rel="alternate" type="application\/rss\+xml" title="Product feed" href="https:\/\/www\.forge\.shopping\/feed\.xml">/
  );

  const pdp = fs.readFileSync(path.join(root, 'producto/arnes-forgecr/index.html'), 'utf8');
  assert.match(pdp, /"sku":"arnes-ml"/);
  assert.match(pdp, /"availability":"https:\/\/schema\.org\/InStock"/);
  assert.doesNotMatch(pdp, /"offers":\s*\{\s*"@type":\s*"Offer"/);
});
