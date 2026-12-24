import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildApifyActorInput,
  filterAndValidateLiveAssets,
  formatUploadAge,
  getAdobeImageFilename,
  normalizeApifyAdobeAsset,
  parseAdobeTrackerQuery,
  sortLiveAdobeAssets,
} from './adobeTrackerParser.ts';

test('parseAdobeTrackerQuery handles creator prefix and contributor URLs', () => {
  const byPrefix = parseAdobeTrackerQuery('creator:213371976');
  assert.deepEqual(byPrefix, {
    kind: 'creator',
    creatorId: '213371976',
    displayLabel: 'creator:213371976',
  });

  const byUrl = parseAdobeTrackerQuery('https://stock.adobe.com/contributor/212319599/sample-name');
  assert.equal(byUrl?.kind, 'creator');
  assert.equal(byUrl?.creatorId, '212319599');
});

test('parseAdobeTrackerQuery handles asset ID, keyword, and empty input', () => {
  assert.equal(parseAdobeTrackerQuery('   '), null);
  const byAsset = parseAdobeTrackerQuery('2259125823');
  assert.equal(byAsset?.kind, 'asset');
  assert.equal(byAsset?.assetId, '2259125823');

  const byKeyword = parseAdobeTrackerQuery('minimalist ramadan lantern');
  assert.equal(byKeyword?.kind, 'keyword');
  assert.equal(byKeyword?.keyword, 'minimalist ramadan lantern');
});

test('normalizeApifyAdobeAsset maps heterogeneous Apify fields reliably', () => {
  const a = normalizeApifyAdobeAsset({
    id: 123456789,
    title: 'Sunset Beach',
    thumbnail_url: 'https://t3.ftcdn.net/test.jpg',
    downloads: '42',
    nb_views: 310,
    creator_id: 213371976,
    isGenerativeAI: true,
    createdAt: '2026-01-15T10:00:00Z',
    keywords: ['sunset', { name: 'beach' }],
  });
  assert.equal(a.id, '123456789');
  assert.equal(a.downloads, 42);
  assert.equal(a.views, 310);
  assert.equal(a.creatorId, '213371976');
  assert.equal(a.isAi, true);
  assert.equal(a.creationDate, '2026-01-15');
  assert.deepEqual(a.keywords, ['sunset', 'beach']);
});

test('sortLiveAdobeAssets orders by most downloaded descending', () => {
  const sorted = sortLiveAdobeAssets(
    [
      normalizeApifyAdobeAsset({ id: '1', downloads: 5 }),
      normalizeApifyAdobeAsset({ id: '2', downloads: 120 }),
      normalizeApifyAdobeAsset({ id: '3', downloads: null }),
    ],
    'most_downloaded'
  );
  assert.deepEqual(
    sorted.map((x) => x.id),
    ['2', '1', '3']
  );
});

test('buildApifyActorInput matches exact schemas for apimy, clearpath, and hyperbach', () => {
  const creatorParsed = parseAdobeTrackerQuery('213444850', 'creator')!;
  const apimyCreator = buildApifyActorInput({
    actorId: 'apimy~adobe-stock-scraper',
    parsed: creatorParsed,
    sortBy: 'most_downloaded',
    contentType: 'all',
    aiFilter: 'all',
    limit: 20,
  });
  assert.deepEqual(apimyCreator, {
    maxItems: 20,
    sortBy: 'downloads',
    contentType: 'all',
    aiGenerated: 'include',
    includeKeywords: true,
    creatorIds: ['213444850'],
  });

  const assetParsed = parseAdobeTrackerQuery('2259125823', 'asset')!;
  const apimyAsset = buildApifyActorInput({
    actorId: 'apimy~adobe-stock-scraper',
    parsed: assetParsed,
    sortBy: 'most_recent',
    contentType: 'photo',
    aiFilter: 'only',
    limit: 20,
  });
  assert.equal(apimyAsset.maxItems, 1);
  assert.equal(apimyAsset.sortBy, 'newest');
  assert.equal(apimyAsset.contentType, 'photo');
  assert.equal(apimyAsset.aiGenerated, 'only');
  assert.deepEqual(apimyAsset.startUrls, ['https://stock.adobe.com/images/id/2259125823']);

  const clearpathCreator = buildApifyActorInput({
    actorId: 'clearpath~adobe-stock-scraper',
    parsed: creatorParsed,
    sortBy: 'popularity',
    contentType: 'vector',
    aiFilter: 'exclude',
    limit: 15,
  });
  assert.deepEqual(clearpathCreator, {
    maxItems: 15,
    sortBy: 'featured',
    aiGenerated: 'exclude',
    contentTypes: ['vector'],
    creatorIds: ['213444850'],
  });

  const hyperbachCreator = buildApifyActorInput({
    actorId: 'hyperbach~adobe-stock-scraper',
    parsed: creatorParsed,
    sortBy: 'most_downloaded',
    contentType: 'all',
    aiFilter: 'all',
    limit: 25,
  });
  assert.deepEqual(hyperbachCreator, {
    maxItems: 25,
    order: 'downloads',
    assetType: 'all',
    aiFilter: 'all',
    creators: ['213444850'],
  });
});

test('formatUploadAge formats relative upload age cleanly across days, months, and years', () => {
  const now = Date.UTC(2026, 11, 22, 10, 0, 0); // 2026-12-22
  assert.equal(formatUploadAge('', now), '');
  assert.equal(formatUploadAge('invalid-date', now), '');
  assert.equal(formatUploadAge('2026-12-22', now), 'আজকে');
  assert.equal(formatUploadAge('2026-12-23', now), 'আজকে');
  assert.equal(formatUploadAge('2026-12-21', now), '1 দিন আগে');
  assert.equal(formatUploadAge('2026-12-10', now), '12 দিন আগে');
  assert.equal(formatUploadAge('2026-11-07', now), '1 মাস আগে (45 দিন)');
  assert.equal(formatUploadAge('2025-11-17', now), '1 বছর 1 মাস আগে');
  assert.equal(formatUploadAge('2024-12-22', now), '2 বছর আগে');
});

test('normalizeApifyAdobeAsset parses Unix timestamps & getAdobeImageFilename sanitizes filenames', () => {
  const bySec = normalizeApifyAdobeAsset({ id: '99', upload_date: 1735689600 }); // 2025-01-01
  assert.equal(bySec.creationDate, '2025-01-01');

  const byPub = normalizeApifyAdobeAsset({ id: '100', publishedAt: '2026-03-04T08:15:00Z' });
  assert.equal(byPub.creationDate, '2026-03-04');

  assert.equal(getAdobeImageFilename({ id: '2259125823', title: 'Test' }, 'image/jpeg'), 'adobe-stock-2259125823.jpg');
  assert.equal(getAdobeImageFilename({ id: '../bad id!', title: 'Test' }, 'image/png'), 'adobe-stock-badid.png');
});

test('parseAdobeTrackerQuery treats bare 9-digit contributor IDs as creator when preferCreator is true', () => {
  const creator = parseAdobeTrackerQuery('213371976', 'auto', { preferCreator: true });
  assert.equal(creator?.kind, 'creator');
  assert.equal(creator?.creatorId, '213371976');

  // 10-digit asset ID stays asset even when preferCreator is true
  const asset = parseAdobeTrackerQuery('2259125823', 'auto', { preferCreator: true });
  assert.equal(asset?.kind, 'asset');
  assert.equal(asset?.assetId, '2259125823');
});

test('normalizeApifyAdobeAsset extracts is_ai_generated, creator_url, and nested creator/stats', () => {
  const a = normalizeApifyAdobeAsset({
    id: '628193452',
    title: 'Tropical beach',
    creator_url: 'https://stock.adobe.com/contributor/204859123/sample-artist',
    contributor: { name: 'Sample Artist' },
    stats: { downloads: 1420, views: 38900 },
    is_ai_generated: true,
    upload_date: '2025-05-14',
  });
  assert.equal(a.creatorId, '204859123');
  assert.equal(a.creatorName, 'Sample Artist');
  assert.equal(a.downloads, 1420);
  assert.equal(a.views, 38900);
  assert.equal(a.isAi, true);
  assert.equal(a.creationDate, '2025-05-14');

  const b = normalizeApifyAdobeAsset({
    id: '628193453',
    creatorId: '',
    creator_url: 'https://stock.adobe.com/contributor/213371976/jane-doe',
    contributor: 'Jane Doe',
  });
  assert.equal(b.creatorId, '213371976');
  assert.equal(b.creatorName, 'Jane Doe');
});

test('filterAndValidateLiveAssets deduplicates, removes wrong creators/errors, filters AI/type, and caps to limit', () => {
  const parsed = parseAdobeTrackerQuery('213371976', 'creator')!;
  const res = filterAndValidateLiveAssets(
    [
      { error: 'rate limit hint' },
      { id: '1', title: 'Mine A', creatorId: '213371976', downloads: 10, type: 'photo', is_ai_generated: false },
      { id: '1', title: 'Mine A Dup', creatorId: '213371976', downloads: 10, type: 'photo', is_ai_generated: false },
      { id: '2', title: 'Wrong Creator', creatorId: '999999999', downloads: 5000, type: 'photo', is_ai_generated: false },
      { id: '3', title: 'Mine B', creatorId: '213371976', downloads: 50, type: 'photo', is_ai_generated: false },
      { id: '4', title: 'Mine AI', creatorId: '213371976', downloads: 80, type: 'photo', is_ai_generated: true },
      { id: '5', title: 'Mine C', creatorId: '213371976', downloads: 30, type: 'photo', is_ai_generated: false },
    ],
    {
      parsed,
      sortBy: 'most_downloaded',
      contentType: 'photo',
      aiFilter: 'exclude',
      limit: 2,
    }
  );
  assert.equal(res.creatorMismatchCount, 1);
  assert.equal(res.assets.length, 2);
  assert.deepEqual(
    res.assets.map((a) => a.id),
    ['3', '5']
  );
  assert.equal(res.downloadsMissingCount, 0);
});


