export interface OfferHeadlineModel {
  kicker: string;
  prefix: string;
  highlight: string;
  suffix: string;
  badgeLines: string[];
  ctaLabel: string;
  isPreset: boolean;
}

export const OFFER_HEADLINE_DEFAULTS = {
  kicker: 'এক্সক্লুসিভ ঘোষণা:',
  prefix: 'সদস্যদের জন্য ',
  highlight: 'অতিরিক্ত ১৫% ছাড়',
  suffix: '',
  badgeLabel: 'LIMITED OFFER',
  ctaLabel: 'Claim Now',
} as const;

export const DEFAULT_MARKER_NOTICE_TEXT =
  `${OFFER_HEADLINE_DEFAULTS.kicker}\n${OFFER_HEADLINE_DEFAULTS.prefix}[[${OFFER_HEADLINE_DEFAULTS.highlight}]]`;

const LEGACY_BADGES = new Set(['বিশেষ অফার', 'রেগুলার মূল্য']);

export function isLegacySiteNotice(text: string, badgeLabel: string): boolean {
  const trimmedText = text.trim();
  const trimmedBadge = badgeLabel.trim();

  if (!trimmedText) return true;
  if (LEGACY_BADGES.has(trimmedBadge)) return true;

  if (
    trimmedText.includes('মেটাডাটা এবং ভিডিও একসাথে নিলে') ||
    trimmedText.includes('মেটাডাটা আনলিমিটেড') ||
    trimmedText.includes('২৫০ টাকায় পাচ্ছেন') ||
    trimmedText.includes('৯৯/-') ||
    trimmedText === 'বিশেষ অফার'
  ) {
    return true;
  }

  return false;
}

export function splitStampBadgeLines(badgeLabel: string): string[] {
  const clean = badgeLabel.trim() || OFFER_HEADLINE_DEFAULTS.badgeLabel;
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return [clean];
  }
  if (parts.length === 2) {
    return [parts[0], parts[1]];
  }
  const mid = Math.ceil(parts.length / 2);
  return [parts.slice(0, mid).join(' '), parts.slice(mid).join(' ')];
}

function splitLineWithMarkers(line: string): {
  prefix: string;
  highlight: string;
  suffix: string;
} {
  const markerMatch = line.match(/^(.*?)\[\[(.+?)\]\](.*)$/);
  if (markerMatch) {
    return {
      prefix: markerMatch[1],
      highlight: markerMatch[2].trim(),
      suffix: markerMatch[3],
    };
  }

  // Auto-highlight common Bengali discount/price callouts if no explicit [[...]] marker was typed
  const discountMatch = line.match(
    /^(.*?)((?:অতিরিক্ত\s*)?[০-৯0-9]+%\s*ছাড়|[০-৯0-9]+\s*টাকা\s*ছাড়|[০-৯0-9]+\/-\s*টাকা)(.*)$/
  );
  if (discountMatch) {
    return {
      prefix: discountMatch[1],
      highlight: discountMatch[2].trim(),
      suffix: discountMatch[3],
    };
  }

  return {
    prefix: '',
    highlight: line.trim(),
    suffix: '',
  };
}

export function parseOfferHeadline(notice: {
  text: string;
  badgeLabel: string;
}): OfferHeadlineModel {
  if (isLegacySiteNotice(notice.text, notice.badgeLabel)) {
    return {
      kicker: OFFER_HEADLINE_DEFAULTS.kicker,
      prefix: OFFER_HEADLINE_DEFAULTS.prefix,
      highlight: OFFER_HEADLINE_DEFAULTS.highlight,
      suffix: OFFER_HEADLINE_DEFAULTS.suffix,
      badgeLines: splitStampBadgeLines(OFFER_HEADLINE_DEFAULTS.badgeLabel),
      ctaLabel: OFFER_HEADLINE_DEFAULTS.ctaLabel,
      isPreset: true,
    };
  }

  const lines = notice.text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const badgeLines = splitStampBadgeLines(notice.badgeLabel);

  if (lines.length >= 2) {
    const kicker = lines[0];
    const mainRaw = lines.slice(1).join(' ');
    const { prefix, highlight, suffix } = splitLineWithMarkers(mainRaw);
    return {
      kicker,
      prefix,
      highlight,
      suffix,
      badgeLines,
      ctaLabel: OFFER_HEADLINE_DEFAULTS.ctaLabel,
      isPreset: false,
    };
  }

  const singleLine = lines[0] || '';
  const { prefix, highlight, suffix } = splitLineWithMarkers(singleLine);

  return {
    kicker: '',
    prefix,
    highlight,
    suffix,
    badgeLines,
    ctaLabel: OFFER_HEADLINE_DEFAULTS.ctaLabel,
    isPreset: false,
  };
}
