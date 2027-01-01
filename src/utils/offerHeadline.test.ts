import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MARKER_NOTICE_TEXT,
  OFFER_HEADLINE_DEFAULTS,
  isLegacySiteNotice,
  parseOfferHeadline,
  splitStampBadgeLines,
} from './offerHeadline';

test('parseOfferHeadline returns exact reference headline for legacy Firestore notices', () => {
  const legacyCases = [
    {
      text: 'বিশেষ অফার! মেটাডাটা এবং ভিডিও একসাথে নিলে ২৫০ টাকায় পাচ্ছেন — ৪০% ছাড়!',
      badgeLabel: 'বিশেষ অফার',
    },
    {
      text: 'মেটাডাটা আনলিমিটেড-৯৯/-মাস মাত্র',
      badgeLabel: 'রেগুলার মূল্য',
    },
    {
      text: '',
      badgeLabel: 'LIMITED OFFER',
    },
  ];

  for (const item of legacyCases) {
    assert.equal(isLegacySiteNotice(item.text, item.badgeLabel), true);
    const parsed = parseOfferHeadline(item);
    assert.equal(parsed.isPreset, true);
    assert.equal(parsed.kicker, 'এক্সক্লুসিভ ঘোষণা:');
    assert.equal(parsed.prefix, 'সদস্যদের জন্য ');
    assert.equal(parsed.highlight, 'অতিরিক্ত ১৫% ছাড়');
    assert.deepEqual(parsed.badgeLines, ['LIMITED', 'OFFER']);
    assert.equal(parsed.ctaLabel, 'Claim Now');
  }
});

test('parseOfferHeadline parses default marker template cleanly', () => {
  const parsed = parseOfferHeadline({
    text: DEFAULT_MARKER_NOTICE_TEXT,
    badgeLabel: OFFER_HEADLINE_DEFAULTS.badgeLabel,
  });

  assert.equal(parsed.isPreset, false);
  assert.equal(parsed.kicker, 'এক্সক্লুসিভ ঘোষণা:');
  assert.equal(parsed.prefix, 'সদস্যদের জন্য ');
  assert.equal(parsed.highlight, 'অতিরিক্ত ১৫% ছাড়');
  assert.equal(parsed.suffix, '');
  assert.deepEqual(parsed.badgeLines, ['LIMITED', 'OFFER']);
});

test('parseOfferHeadline supports custom multi-line and auto-highlighted admin edits', () => {
  const customBracketed = parseOfferHeadline({
    text: 'ঈদ ধামাকা:\nসকল প্রো প্ল্যানে [[২০% ছাড়]] সীমিত সময়ের জন্য',
    badgeLabel: 'FLASH SALE',
  });

  assert.equal(customBracketed.isPreset, false);
  assert.equal(customBracketed.kicker, 'ঈদ ধামাকা:');
  assert.equal(customBracketed.prefix, 'সকল প্রো প্ল্যানে ');
  assert.equal(customBracketed.highlight, '২০% ছাড়');
  assert.equal(customBracketed.suffix, ' সীমিত সময়ের জন্য');
  assert.deepEqual(customBracketed.badgeLines, ['FLASH', 'SALE']);

  const autoDiscount = parseOfferHeadline({
    text: 'আজকের জন্য অতিরিক্ত ২৫% ছাড় পাচ্ছেন',
    badgeLabel: 'HOT DEAL',
  });
  assert.equal(autoDiscount.kicker, '');
  assert.equal(autoDiscount.prefix, 'আজকের জন্য ');
  assert.equal(autoDiscount.highlight, 'অতিরিক্ত ২৫% ছাড়');
  assert.equal(autoDiscount.suffix, ' পাচ্ছেন');
});

test('splitStampBadgeLines wraps two words cleanly for tilted stamp box', () => {
  assert.deepEqual(splitStampBadgeLines('LIMITED OFFER'), ['LIMITED', 'OFFER']);
  assert.deepEqual(splitStampBadgeLines('NEW'), ['NEW']);
  assert.deepEqual(splitStampBadgeLines('SPECIAL VIP OFFER'), ['SPECIAL VIP', 'OFFER']);
});
