import assert from 'node:assert/strict';
import test from 'node:test';
import { MediaItem } from '../types/metadata';
import {
  applyExtensionOverride,
  autoFixCsvItems,
  buildCsvRows,
  checkPlatformCsvReadiness,
  checkShutterstockCsvReadiness,
  generateCsvString,
  normalizeAdobeCategory,
  normalizeShutterstockCategory,
  OFFICIAL_SHUTTERSTOCK_VIDEO_CATEGORIES,
  platformAllowsAiColumn,
  platformAllowsBom,
  platformCsvDelimiter,
  sanitizeStockFilename,
} from './csvExporter';

function makeItem(overrides: Partial<MediaItem> = {}): MediaItem {
  return {
    id: 'test-1',
    filename: 'golden-hour-ocean.jpg',
    fileSize: 1024,
    format: 'JPG',
    width: 4000,
    height: 3000,
    dimensionUnit: 'px',
    previewUrl: null,
    previewIsEmbedded: false,
    isVector: false,
    title: 'Golden hour ocean waves over sandy coastline',
    description: 'Golden hour ocean waves gently rolling over a sandy beach at sunset',
    keywords:
      'ocean, waves, sunset, golden hour, beach, coastline, nature, water, sea, travel, serene, scenic',
    category: 'Nature',
    secondaryCategory: 'Parks/Outdoor',
    editorial: false,
    illustration: false,
    generativeAi: false,
    matureContent: false,
    releases: '',
    prompt: '',
    selected: false,
    addedAt: 1,
    ...overrides,
  };
}

test('Shutterstock CSV emits exact official 7 headers in order with pure UTF-8 (no BOM), LF line endings, and quoted metadata columns', () => {
  const item = makeItem({
    editorial: true,
    matureContent: true,
    illustration: true,
    generativeAi: true,
  });

  const csv = generateCsvString([item], 'shutterstock', true, true, 'keep');
  assert.equal(csv.startsWith('\uFEFF'), false, 'Shutterstock CSV must NOT start with UTF-8 BOM');
  assert.equal(csv.includes('\r'), false, 'Shutterstock CSV should use pure LF to avoid trailing CR');

  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.equal(
    lines[0],
    'Filename,Description,Keywords,Categories,Illustration,Mature Content,Editorial'
  );
  assert.equal(
    lines[1],
    'golden-hour-ocean.jpg,"Golden hour ocean waves gently rolling over a sandy beach at sunset","ocean,waves,sunset,golden hour,beach,coastline,nature,water,sea,travel,serene,scenic","Nature,Parks/Outdoor",yes,yes,yes'
  );

  const rows = buildCsvRows([item], 'shutterstock', true, 'keep');
  assert.equal(rows[0].length, 7);
});

test('Shutterstock video CSV forces Illustration=no, maps photo-only Abstract to Backgrounds/Textures, and preserves video extension', () => {
  const video = makeItem({
    filename: 'abstract-blue-loop-4k.mp4',
    format: 'VIDEO',
    isVideo: true,
    illustration: true,
    editorial: false,
    matureContent: false,
    category: 'Backgrounds/Textures',
    secondaryCategory: 'Abstract',
  });

  const rows = buildCsvRows([video], 'shutterstock', true, 'jpg');
  assert.equal(rows[1][0], 'abstract-blue-loop-4k.mp4');
  assert.equal(rows[1][3], 'Backgrounds/Textures');
  assert.equal(rows[1][4], 'no', 'VIDEO assets must export Illustration=no on Shutterstock');
  assert.equal(rows[1][5], 'no');
  assert.equal(rows[1][6], 'no');

  assert.equal(applyExtensionOverride('clip.mp4', 'mov', 'VIDEO'), 'clip.mov');
  assert.equal(applyExtensionOverride('photo.jpg', 'mp4', 'JPG'), 'photo.jpg');
});

test('Shutterstock video CSV regression: exact failing rows from shutterstock_csv_errors export only valid video categories', () => {
  const row2 = makeItem({
    filename: 'charcoal-and-glass-intersecting-geometry-4k-50mbps-10s.mp4',
    format: 'VIDEO',
    isVideo: true,
    category: 'Abstract',
    secondaryCategory: 'Backgrounds/Textures',
  });
  const row3 = makeItem({
    filename: 'eco-glass-atrium-morning-light-4k-50mbps-10s.mp4',
    format: 'VIDEO',
    isVideo: true,
    category: 'Nature',
    secondaryCategory: 'Abstract',
  });
  const emptyCatVideo = makeItem({
    filename: 'empty-category-clip.mp4',
    format: 'VIDEO',
    isVideo: true,
    category: '',
    secondaryCategory: '',
  });

  const rows = buildCsvRows([row2, row3, emptyCatVideo], 'shutterstock', true, 'keep');
  assert.equal(rows[1][3], 'Backgrounds/Textures');
  assert.equal(rows[2][3], 'Nature,Backgrounds/Textures');
  assert.equal(rows[3][3], 'Backgrounds/Textures');

  const validVideoSet = new Set<string>(OFFICIAL_SHUTTERSTOCK_VIDEO_CATEGORIES);
  const photoOnlyInputs = [
    'Abstract',
    'Arts',
    'Art',
    'The Arts',
    'Beauty/Fashion',
    'Celebrities',
    'Healthcare/Medical',
    'Health care',
    'Interiors',
    'Miscellaneous',
    'Parks/Outdoor',
    'Science',
    'Sports/Recreation',
    'Vintage',
    'unknown-category',
  ];

  for (const input of photoOnlyInputs) {
    const row = buildCsvRows(
      [
        makeItem({
          filename: 'check-cat.mp4',
          format: 'VIDEO',
          isVideo: true,
          category: input,
          secondaryCategory: '',
        }),
      ],
      'shutterstock'
    );
    const cats = row[1][3].split(',');
    assert.ok(cats.length >= 1 && cats.length <= 2, `Invalid category count for "${input}"`);
    for (const c of cats) {
      assert.ok(
        validVideoSet.has(c),
        `Video CSV category "${c}" (mapped from "${input}") is NOT valid for Shutterstock Video`
      );
    }
  }

  // Image/vector items retain full photo category names
  assert.equal(normalizeShutterstockCategory('Abstract', true), 'Backgrounds/Textures');
  assert.equal(normalizeShutterstockCategory('Abstract', false), 'Abstract');
  assert.equal(normalizeShutterstockCategory('Parks/Outdoor', true), 'Nature');
  assert.equal(normalizeShutterstockCategory('Parks/Outdoor', false), 'Parks/Outdoor');
});

test('normalizeShutterstockCategory maps casing, deprecated Celebrities, Adobe IDs, and falls back to Miscellaneous', () => {
  assert.equal(normalizeShutterstockCategory('Food and Drink'), 'Food and drink');
  assert.equal(normalizeShutterstockCategory('Celebrities'), 'People');
  assert.equal(normalizeShutterstockCategory('19'), 'Technology');
  assert.equal(normalizeShutterstockCategory('Vectors'), 'Arts');
  assert.equal(normalizeShutterstockCategory('unknown-category'), '');

  const rows = buildCsvRows(
    [
      makeItem({
        category: 'Food and Drink',
        secondaryCategory: 'food and drink',
      }),
      makeItem({
        category: 'completely-invalid',
        secondaryCategory: '',
      }),
    ],
    'shutterstock'
  );
  assert.equal(rows[1][3], 'Food and drink');
  assert.equal(rows[2][3], 'Miscellaneous');
});

test('Shutterstock CSV normalizes smart punctuation, strips emojis/symbols/bullets, caps keywords at 50 and description at 200', () => {
  const manyKeywords = Array.from({ length: 65 }, (_, idx) => `kw${idx + 1}`).join(', ');
  const longDesc =
    '“Luminous” abstract golden light — flowing smoothly across a dark studio background ✨ with soft bokeh particles drifting upward endlessly forever and ever beyond the frame.';
  const dirty = makeItem({
    filename: 'C:\\exports\\stock\\video_01.mov\n',
    format: 'VIDEO',
    description: `${longDesc}\r\nExtra line`,
    keywords: `1. sky, - ocean, ${manyKeywords}, "quoted"!, 1234, a, kw1, café`,
  });

  const rows = buildCsvRows([dirty], 'shutterstock');
  assert.equal(rows[1][0], 'video_01.mov');
  assert.ok(!rows[1][1].includes('\n') && !rows[1][1].includes('\r'));
  assert.ok(!/[^\x20-\x7E]/.test(rows[1][1]), 'Description must contain clean ASCII only');
  assert.ok(!rows[1][1].includes('"'), 'Stray quotes should be cleaned');
  assert.ok(rows[1][1].length <= 200);

  const kws = rows[1][2].split(',');
  assert.equal(kws.length, 50);
  assert.equal(kws[0], 'sky');
  assert.equal(kws[1], 'ocean');
  assert.ok(kws.every((k) => /^[a-z0-9 -]+$/.test(k) && k.length >= 2));
});

test('checkShutterstockCsvReadiness reports exact filenames for low keywords, short description, duplicate names, and unsupported formats', () => {
  const dup1 = makeItem({ filename: 'same.jpg' });
  const dup2 = makeItem({ filename: 'same.jpg' });
  const badPng = makeItem({
    filename: 'banner.png',
    format: 'PNG',
    title: 'Hi',
    description: '',
    keywords: 'one, two, 123, @@@',
  });

  const report = checkShutterstockCsvReadiness([dup1, dup2, badPng]);
  assert.equal(report.duplicateFilenameCount, 1);
  assert.equal(report.unsupportedFormatCount, 1);
  assert.equal(report.emptyDescriptionCount, 1);
  assert.equal(report.lowKeywordCount, 1);
  assert.equal(report.rowIssues.length, 2);
  assert.equal(report.rowIssues[0].filename, 'same.jpg');
  assert.equal(report.rowIssues[1].filename, 'banner.png');
  assert.ok(report.rowIssues[1].reasons.length >= 3);

  const cleanReport = checkShutterstockCsvReadiness([makeItem()]);
  assert.equal(cleanReport.rowIssues.length, 0);
});

test('Adobe Stock CSV emits exact official 5 headers (with Releases), blocks unknown Generative AI column, and sanitizes placeholder releases', () => {
  const item = makeItem({ category: '11', generativeAi: true, releases: 'None' });
  const csv = generateCsvString([item], 'adobe', true, true, 'keep');
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.equal(platformAllowsAiColumn('adobe'), false);
  const lines = csv.replace(/^\uFEFF/, '').split('\n');
  assert.equal(lines[0], 'Filename,Title,Keywords,Category,Releases');
  assert.ok(!lines[0].includes('Generative AI'));
  assert.ok(lines[1].endsWith(',11,'), 'Placeholder "None" release must become blank');

  const withRelease = makeItem({ category: '3', releases: 'model-release-john.jpg' });
  const rows = buildCsvRows([withRelease], 'adobe', true, 'keep');
  assert.equal(rows[0].length, 5);
  assert.equal(rows[1][4], 'model-release-john.jpg');
});

test('Vecteezy CSV regression: NEVER includes UTF-8 BOM or extra columns so Filename header parses cleanly for JPG, PNG, EPS, and Video', () => {
  const batch = [
    makeItem({
      filename: 'eco-glass-atrium-morning-light-4k-50mbps-10s.mp4',
      format: 'VIDEO',
      isVideo: true,
      generativeAi: true,
    }),
    makeItem({
      filename: 'modern-vector-badge.eps',
      format: 'EPS',
      isVector: true,
    }),
    makeItem({
      filename: 'transparent-icon.png',
      format: 'PNG',
    }),
    makeItem({
      filename: 'office-desk.jpg',
      format: 'JPG',
    }),
  ];

  // Even if caller passes includeBom=true & includeAiColumn=true, Vecteezy strips BOTH
  const csv = generateCsvString(batch, 'vecteezy', true, true, 'keep');
  assert.equal(csv.startsWith('\uFEFF'), false, 'Vecteezy rejects BOM-prefixed Filename header');
  assert.equal(csv.includes('\r'), false, 'Use pure LF line endings');
  const lines = csv.split('\n');
  assert.equal(lines[0], 'Filename,Title,Description,Keywords');
  assert.equal(lines.length, 5);
  assert.ok(lines[1].startsWith('eco-glass-atrium-morning-light-4k-50mbps-10s.mp4,"'));
  assert.ok(!lines[0].includes('Generative AI'));

  const report = checkPlatformCsvReadiness(batch, 'vecteezy');
  assert.equal(report.rowIssues.length, 0);
  assert.equal(platformAllowsBom('vecteezy'), false);
  assert.equal(platformAllowsAiColumn('vecteezy'), false);
});

test('Freepik CSV omits BOM & extra column, caps title at 100 chars, strips file-extension spam tags, and accepts JPG/PNG/EPS/Video', () => {
  const longTitle =
    'Minimalist modern geometric technology background with glowing blue gradient lines and futuristic abstract waves everywhere across canvas';
  const batch = [
    makeItem({
      filename: 'hero-loop.mp4',
      format: 'VIDEO',
      isVideo: true,
      title: longTitle,
      keywords: 'jpg, png, eps, abstract, gradient, blue, technology, wave, background, modern',
      prompt: 'Abstract blue lines\nwith soft glow',
    }),
    makeItem({
      filename: 'leaf-icon.eps',
      format: 'EPS',
      isVector: true,
    }),
    makeItem({
      filename: 'sticker.png',
      format: 'PNG',
    }),
  ];

  const csv = generateCsvString(batch, 'freepik', true, true, 'keep');
  assert.equal(csv.startsWith('\uFEFF'), false, 'Freepik must omit BOM');
  assert.equal(csv.includes('\r'), false);
  assert.equal(platformCsvDelimiter('freepik'), ';');
  const lines = csv.split('\n');
  assert.equal(lines[0], 'File name;Title;Keywords;Prompt');

  const rows = buildCsvRows(batch, 'freepik', true, 'keep');
  assert.ok(rows[1][1].length <= 100);
  assert.ok(!rows[1][2].split(', ').includes('jpg'));
  assert.ok(!rows[1][2].split(', ').includes('png'));
  assert.ok(!rows[1][2].split(', ').includes('eps'));
  assert.ok(rows[1][2].split(', ').includes('abstract'));
  assert.equal(rows[1][3], 'Abstract blue lines with soft glow');

  assert.equal(checkPlatformCsvReadiness(batch, 'freepik').rowIssues.length, 0);
});

test('Adobe Stock auto-maps text categories to numeric IDs (1-21) and accepts JPG, PNG, EPS, and Video without BOM by default', () => {
  assert.equal(normalizeAdobeCategory('11'), '11');
  assert.equal(normalizeAdobeCategory('19 — Technology'), '19');
  assert.equal(normalizeAdobeCategory('Nature'), '11');
  assert.equal(normalizeAdobeCategory('Abstract'), '8');
  assert.equal(normalizeAdobeCategory('Backgrounds/Textures'), '8');
  assert.equal(normalizeAdobeCategory('Business/Finance'), '3');
  assert.equal(normalizeAdobeCategory('Videos'), '8');
  assert.equal(normalizeAdobeCategory('unknown-stuff'), '');

  const batch = [
    makeItem({ filename: 'clip.mp4', format: 'VIDEO', isVideo: true, category: 'Backgrounds/Textures' }),
    makeItem({ filename: 'art.eps', format: 'EPS', isVector: true, category: 'Abstract' }),
    makeItem({ filename: 'cutout.png', format: 'PNG', category: 'Technology' }),
    makeItem({ filename: 'photo.jpg', format: 'JPG', category: 'Nature' }),
  ];

  const csv = generateCsvString(batch, 'adobe');
  assert.equal(csv.startsWith('\uFEFF'), false, 'Default Adobe CSV should be pure UTF-8 (no BOM)');
  assert.equal(csv.includes('\r'), false);
  const rows = buildCsvRows(batch, 'adobe');
  assert.equal(rows[1][3], '8');
  assert.equal(rows[2][3], '8');
  assert.equal(rows[3][3], '19');
  assert.equal(rows[4][3], '11');
  assert.equal(checkPlatformCsvReadiness(batch, 'adobe').rowIssues.length, 0);
});

test('Dreamstime CSV enforces 7-keyword minimum, emits official 15-column template, omits extra Generative AI column, uses LF, and accepts JPG/PNG/EPS/Video', () => {
  const lowKw = makeItem({
    filename: 'few-tags.png',
    format: 'PNG',
    keywords: 'one, two, three, four, five, six',
  });
  const goodVideo = makeItem({
    filename: 'city-night.mov',
    format: 'VIDEO',
    isVideo: true,
    category: 'Business',
    editorial: true,
    releases: 'N/A',
  });
  const report = checkPlatformCsvReadiness([lowKw, goodVideo], 'dreamstime');
  assert.equal(report.lowKeywordCount, 1);
  assert.equal(report.rowIssues.length, 1);
  assert.equal(report.rowIssues[0].filename, 'few-tags.png');

  const csv = generateCsvString([goodVideo], 'dreamstime', false, true, 'keep');
  assert.equal(csv.startsWith('\uFEFF'), false);
  assert.equal(csv.includes('\r'), false);
  assert.equal(
    csv.split('\n')[0],
    'Filename,Image Name,Description,Category 1,Category 2,Category 3,Keywords,Free,W-EL,P-EL,SR-EL,SR-Price,Editorial,MR doc Ids,Pr Docs'
  );
  const rows = buildCsvRows([goodVideo], 'dreamstime', true, 'keep');
  assert.equal(rows[0].length, 15);
  assert.equal(rows[1][3], '', 'Non-numeric category text must not break numeric Category 1');
  assert.equal(rows[1][4], '0');
  assert.equal(rows[1][5], '0');
  assert.equal(rows[1][7], '0');
  assert.equal(rows[1][8], '1');
  assert.equal(rows[1][9], '1');
  assert.equal(rows[1][12], '1');
  assert.equal(rows[1][13], '', 'Placeholder "N/A" release must become blank');
  assert.equal(rows[1][14], '0');
  assert.equal(platformAllowsAiColumn('dreamstime'), false);
  assert.equal(platformAllowsBom('dreamstime'), true);
});

test('Magnific CSV uses semicolon delimiter, exact 5 columns, pure UTF-8 (no BOM), quotes embedded semicolons, and auto-adds _ai_generated capped at 50', () => {
  const fiftyKeywords = Array.from({ length: 50 }, (_, idx) => `tag${idx + 1}`).join(', ');
  const aiItem = makeItem({
    filename: 'neon-city-render.jpg',
    format: 'JPG',
    title: 'Neon futuristic city skyline; night atmosphere',
    keywords: `jpg, png, eps, ${fiftyKeywords}`,
    prompt: 'Cyberpunk skyline; rain reflections, cinematic glow',
    aiModel: 'Magnific AI',
    generativeAi: true,
  });
  const vectorItem = makeItem({
    filename: 'flat-leaf-badge.eps',
    format: 'EPS',
    isVector: true,
    generativeAi: false,
    prompt: '',
    aiModel: '',
  });
  const videoItem = makeItem({
    filename: 'abstract-loop.mp4',
    format: 'VIDEO',
    isVideo: true,
    generativeAi: false,
  });

  assert.equal(platformCsvDelimiter('magnific'), ';');
  assert.equal(platformAllowsBom('magnific'), false);
  assert.equal(platformAllowsAiColumn('magnific'), false);

  const csv = generateCsvString([aiItem, vectorItem, videoItem], 'magnific', true, true, 'keep');
  assert.equal(csv.startsWith('\uFEFF'), false, 'Magnific CSV must omit BOM');
  assert.equal(csv.includes('\r'), false, 'Use pure LF line endings');

  const lines = csv.split('\n');
  assert.equal(lines[0], 'File name;Title;Keywords;Prompt;Model');
  assert.equal(lines.length, 4);
  assert.ok(lines[1].includes('"Neon futuristic city skyline; night atmosphere"'));
  assert.ok(lines[1].includes('"Cyberpunk skyline; rain reflections, cinematic glow"'));
  assert.ok(lines[1].endsWith(';Magnific AI'));

  const rows = buildCsvRows([aiItem, vectorItem, videoItem], 'magnific', true, 'keep');
  const aiKws = rows[1][2].split(', ');
  assert.equal(aiKws.length, 50, 'Total keywords must stay capped at 50 even with _ai_generated');
  assert.equal(aiKws[aiKws.length - 1], '_ai_generated');
  assert.ok(!aiKws.includes('jpg') && !aiKws.includes('png') && !aiKws.includes('eps'));

  const nonAiKws = rows[2][2].split(', ');
  assert.ok(!nonAiKws.includes('_ai_generated'));

  assert.equal(checkPlatformCsvReadiness([aiItem, vectorItem, videoItem], 'magnific').rowIssues.length, 0);
});

test('Preserves exact Unicode filenames byte-for-byte across all 6 stock portals', () => {
  const unicodeNames = [
    'Minimalist_abstract_editorial_co…_9be303ea.jpg',
    'Autumn_forest—misty_morning–v2.jpg',
    'Café_“latte”_art_’26.jpg',
  ];
  const items = unicodeNames.map((filename, idx) =>
    makeItem({
      id: `uni-${idx}`,
      filename,
      prompt: 'Minimalist studio ceramic vase in warm daylight',
      aiModel: 'Magnific AI',
      generativeAi: idx === 0,
    })
  );

  const platforms = ['adobe', 'shutterstock', 'freepik', 'magnific', 'vecteezy', 'dreamstime'] as const;
  for (const platform of platforms) {
    const rows = buildCsvRows(items, platform, false, 'keep');
    assert.equal(rows.length, items.length + 1, `${platform} must emit one row per uploaded file`);
    for (let i = 0; i < unicodeNames.length; i += 1) {
      assert.equal(
        rows[i + 1][0],
        unicodeNames[i],
        `${platform} must not alter Unicode filename characters`
      );
    }
  }
});

test('Shutterstock falls back to fuller title when description has fewer than 5 words and flags too-short descriptions', () => {
  const shortDescGoodTitle = makeItem({
    id: 'ss-fallback',
    filename: 'vase-studio.jpg',
    title: 'Minimalist ceramic vase resting on warm travertine console table',
    description: 'Ceramic vase',
  });
  const rows = buildCsvRows([shortDescGoodTitle], 'shutterstock', false, 'keep');
  assert.equal(rows[1][1], 'Minimalist ceramic vase resting on warm travertine console table');

  const bothTooShort = makeItem({
    id: 'ss-short',
    filename: 'tiny-icon.jpg',
    title: 'Red icon',
    description: 'Red dot',
  });
  const readiness = checkPlatformCsvReadiness([bothTooShort], 'shutterstock');
  assert.ok(
    readiness.rowIssues.length === 1 &&
      readiness.rowIssues[0].reasons.some((r) => r.includes('৫') || r.includes('5')),
    'Shutterstock readiness must flag descriptions shorter than 5 words'
  );
});

test('Truncates overly long keywords at word boundary instead of silently dropping below minimum count', () => {
  const longKeywords = [
    'minimalist modern scandinavian living room interior architecture photography design',
    'bright warm morning sunlight streaming through sheer linen curtains onto floor',
    'ceramic handmade vase with eucalyptus branches on natural travertine table',
    'clean editorial composition with generous negative space copy background',
    'calm neutral beige cream color palette aesthetic home decor inspiration',
    'sustainable organic lifestyle interior styling contemporary residential space',
    'soft diffused natural shadow patterns cast across textured plaster wall',
  ].join(', ');

  const item = makeItem({
    id: 'long-kw',
    filename: 'long-kw.jpg',
    keywords: longKeywords,
  });

  const ssRows = buildCsvRows([item], 'shutterstock', false, 'keep');
  const ssKws = ssRows[1][2].split(/,\s*/).filter(Boolean);
  assert.equal(ssKws.length, 7, 'Shutterstock must keep all 7 keywords via truncation');
  assert.ok(ssKws.every((kw) => kw.length <= 40), 'Shutterstock keywords must stay <= 40 chars');

  const adobeRows = buildCsvRows([item], 'adobe', false, 'keep');
  const adobeKws = adobeRows[1][2].split(', ').filter(Boolean);
  assert.equal(adobeKws.length, 7, 'Adobe must keep all 7 keywords via truncation');
  assert.ok(adobeKws.every((kw) => kw.length <= 50), 'Adobe keywords must stay <= 50 chars');
});

test('Force-quotes Title & Keywords on Freepik/Magnific and text columns on Dreamstime while leaving Magnific Model unquoted', () => {
  const item = makeItem({
    id: 'quote-check',
    filename: 'simple.jpg',
    title: 'Simple clean studio apple',
    description: 'Simple clean red apple photographed on white studio background',
    keywords: 'apple, red, fruit, food, studio, fresh, healthy, clean',
    prompt: 'Red apple studio photo',
    aiModel: 'Magnific AI',
    generativeAi: true,
  });

  const freepikLine = generateCsvString([item], 'freepik', false, false, 'keep').split('\n')[1];
  assert.ok(
    freepikLine.startsWith('simple.jpg;"Simple clean studio apple";"apple, red, fruit, food, studio, fresh, healthy, clean"'),
    'Freepik must force-quote Title and Keywords'
  );

  const magnificLine = generateCsvString([item], 'magnific', false, false, 'keep').split('\n')[1];
  assert.ok(
    magnificLine.startsWith('simple.jpg;"Simple clean studio apple";"apple, red, fruit, food, studio, fresh, healthy, clean'),
    'Magnific must force-quote Title and Keywords'
  );
  assert.ok(magnificLine.endsWith(';Magnific AI'), 'Magnific Model column must remain unquoted');

  const dreamstimeLine = generateCsvString([item], 'dreamstime', false, false, 'keep').split('\n')[1];
  assert.ok(
    dreamstimeLine.startsWith(
      'simple.jpg,"Simple clean studio apple","Simple clean red apple photographed on white studio background"'
    ),
    'Dreamstime must force-quote Image Name and Description'
  );
  assert.ok(
    dreamstimeLine.includes('"apple, red, fruit, food, studio, fresh, healthy, clean"'),
    'Dreamstime must force-quote Keywords'
  );
});

test('autoFixCsvItems repairs Unicode ellipsis filenames, spaces, and duplicates so readiness clears to 0 issues', () => {
  assert.equal(
    sanitizeStockFilename('Agricultural_water_pump_system_o…_b7f96c0c.jpg'),
    'Agricultural_water_pump_system_o_b7f96c0c.jpg'
  );

  const items = [
    makeItem({
      id: 'fix-1',
      filename: 'Agricultural_water_pump_system_o…_b7f96c0c.jpg',
    }),
    makeItem({
      id: 'fix-2',
      filename: 'Water_sculpted_Christmas_tree_sp…_6b131475.jpg',
    }),
    makeItem({
      id: 'fix-3',
      filename: 'My Photo Clip.jpg',
    }),
    makeItem({
      id: 'fix-4',
      filename: 'My Photo Clip.jpg',
    }),
  ];

  const before = checkPlatformCsvReadiness(items, 'shutterstock');
  assert.ok(before.rowIssues.length >= 3);

  const result = autoFixCsvItems(items, 'shutterstock', 'keep');
  assert.equal(result.filenameChangedCount, 4);
  assert.equal(result.items[0].filename, 'Agricultural_water_pump_system_o_b7f96c0c.jpg');
  assert.equal(result.items[1].filename, 'Water_sculpted_Christmas_tree_sp_6b131475.jpg');
  assert.equal(result.items[2].filename, 'My_Photo_Clip.jpg');
  assert.equal(result.items[3].filename, 'My_Photo_Clip_2.jpg');

  const afterAdobe = checkPlatformCsvReadiness(result.items, 'adobe');
  const afterShutterstock = checkPlatformCsvReadiness(result.items, 'shutterstock');
  const afterVecteezy = checkPlatformCsvReadiness(result.items, 'vecteezy');
  assert.equal(afterAdobe.rowIssues.length, 0);
  assert.equal(afterShutterstock.rowIssues.length, 0);
  assert.equal(afterVecteezy.rowIssues.length, 0);
});

