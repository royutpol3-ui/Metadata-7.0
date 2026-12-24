// server.ts
import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import { initializeApp, getApps, getApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

// src/utils/adobeTrackerParser.ts
function parseAdobeTrackerQuery(rawInput, mode = "auto") {
  const input = rawInput.trim();
  if (!input) return null;
  const creatorPrefix = input.match(/^creator\s*:\s*(\d{4,15})$/i);
  if (creatorPrefix) {
    return {
      kind: "creator",
      creatorId: creatorPrefix[1],
      displayLabel: `creator:${creatorPrefix[1]}`
    };
  }
  const contributorUrl = input.match(/stock\.adobe\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?contributor\/(\d{4,15})/i);
  if (contributorUrl) {
    return {
      kind: "creator",
      creatorId: contributorUrl[1],
      displayLabel: `creator:${contributorUrl[1]}`
    };
  }
  if (mode === "creator") {
    const digits = input.replace(/[^\d]/g, "");
    if (digits.length >= 4 && digits.length <= 15) {
      return {
        kind: "creator",
        creatorId: digits,
        displayLabel: `creator:${digits}`
      };
    }
    return null;
  }
  if (/^https?:\/\/(?:[a-z0-9-]+\.)?stock\.adobe\.com\//i.test(input)) {
    const assetInUrl = input.match(/\/(?:images|video|vectors|illustrations|templates)\/(?:[^/]+\/)?(\d{6,14})(?:[/?#]|$)/i);
    if (assetInUrl && mode !== "url") {
      return {
        kind: "asset",
        assetId: assetInUrl[1],
        url: input,
        displayLabel: assetInUrl[1]
      };
    }
    return {
      kind: "url",
      url: input,
      displayLabel: input.replace(/^https?:\/\/(?:www\.)?/i, "").slice(0, 48)
    };
  }
  if (mode === "asset" || mode === "auto" && /^\d{6,14}$/.test(input)) {
    const digits = input.replace(/[^\d]/g, "");
    if (digits.length >= 6 && digits.length <= 14) {
      return {
        kind: "asset",
        assetId: digits,
        url: `https://stock.adobe.com/images/id/${digits}`,
        displayLabel: digits
      };
    }
    return null;
  }
  if (mode === "url") {
    return null;
  }
  return {
    kind: "keyword",
    keyword: input,
    displayLabel: input
  };
}
function toFiniteNumberOrNull(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const cleaned = value.replace(/,/g, "").trim();
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
function toKeywordsArray(raw) {
  if (Array.isArray(raw)) {
    return raw.map((item) => {
      if (typeof item === "string") return item.trim();
      if (item && typeof item === "object" && "name" in item) {
        return String(item.name ?? "").trim();
      }
      return "";
    }).filter(Boolean).slice(0, 60);
  }
  if (typeof raw === "string") {
    return raw.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 60);
  }
  return [];
}
function normalizeApifyAdobeAsset(raw, fallbackCreatorId = "") {
  const idRaw = raw.id ?? raw.assetId ?? raw.asset_id ?? raw.mediaId ?? raw.media_id ?? "";
  const id = String(idRaw).trim();
  const title = String(raw.title ?? raw.name ?? raw.description ?? (id ? `Adobe Asset #${id}` : "Untitled Asset")).trim();
  const thumbnailUrl = String(
    raw.thumbnailUrl ?? raw.thumbnail_url ?? raw.thumbnail_500_url ?? raw.thumbnail_1000_url ?? raw.thumbnail ?? raw.previewUrl ?? raw.preview_url ?? raw.imageUrl ?? ""
  ).trim();
  const detailsUrlRaw = String(
    raw.detailsUrl ?? raw.details_url ?? raw.url ?? raw.link ?? raw.assetUrl ?? ""
  ).trim();
  const detailsUrl = detailsUrlRaw || (id ? `https://stock.adobe.com/images/id/${encodeURIComponent(id)}` : "https://stock.adobe.com");
  const downloads = toFiniteNumberOrNull(
    raw.downloads ?? raw.nbDownloads ?? raw.nb_downloads ?? raw.downloadCount ?? raw.download_count
  );
  const views = toFiniteNumberOrNull(
    raw.views ?? raw.nbViews ?? raw.nb_views ?? raw.viewCount ?? raw.view_count
  );
  const creatorId = String(
    raw.creatorId ?? raw.creator_id ?? raw.authorId ?? fallbackCreatorId ?? ""
  ).trim();
  const creatorName = String(
    raw.creatorName ?? raw.creator_name ?? raw.authorName ?? raw.author ?? raw.contributor ?? ""
  ).trim();
  const contentTypeRaw = String(
    raw.contentType ?? raw.content_type ?? raw.mediaType ?? raw.media_type ?? raw.assetType ?? raw.type ?? "Image"
  ).trim();
  let isAi = null;
  if (typeof raw.isGenerativeAI === "boolean") isAi = raw.isGenerativeAI;
  else if (typeof raw.isGenerativeAi === "boolean") isAi = raw.isGenerativeAi;
  else if (typeof raw.is_gentech === "boolean") isAi = raw.is_gentech;
  else if (typeof raw.isAI === "boolean") isAi = raw.isAI;
  else if (typeof raw.aiGenerated === "boolean") isAi = raw.aiGenerated;
  const rawDateCandidate = raw.createdAt ?? raw.creation_date ?? raw.creationDate ?? raw.uploadDate ?? raw.upload_date ?? raw.publishedAt ?? raw.publishDate ?? raw.date_created ?? raw.date ?? "";
  let creationDate = "";
  if (typeof rawDateCandidate === "number" && Number.isFinite(rawDateCandidate) && rawDateCandidate > 0) {
    const ms = rawDateCandidate < 1e12 ? rawDateCandidate * 1e3 : rawDateCandidate;
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) creationDate = d.toISOString().slice(0, 10);
  } else {
    const dateStr = String(rawDateCandidate ?? "").trim();
    if (dateStr) {
      const parsedMs = Date.parse(dateStr);
      if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
        creationDate = dateStr.slice(0, 10);
      } else if (!Number.isNaN(parsedMs)) {
        creationDate = new Date(parsedMs).toISOString().slice(0, 10);
      }
    }
  }
  const keywords = toKeywordsArray(raw.keywords ?? raw.tags ?? raw.keywordList);
  const premium = String(raw.premiumLevel ?? raw.premium ?? raw.license ?? "").trim();
  return {
    id,
    title,
    thumbnailUrl,
    detailsUrl,
    downloads,
    views,
    creatorId,
    creatorName,
    contentType: contentTypeRaw,
    isAi,
    creationDate,
    keywords,
    premium
  };
}
function sortLiveAdobeAssets(assets, sortBy) {
  const copy = [...assets];
  if (sortBy === "most_downloaded") {
    copy.sort((a, b) => (b.downloads ?? -1) - (a.downloads ?? -1));
  } else if (sortBy === "most_recent") {
    copy.sort((a, b) => (b.creationDate || "").localeCompare(a.creationDate || ""));
  } else if (sortBy === "popularity") {
    copy.sort((a, b) => (b.views ?? b.downloads ?? -1) - (a.views ?? a.downloads ?? -1));
  }
  return copy;
}
function buildApifyActorInput(opts) {
  const { actorId, parsed, sortBy, contentType, aiFilter } = opts;
  const maxItems = parsed.kind === "asset" ? 1 : Math.max(1, Math.min(100, Math.floor(opts.limit || 20)));
  const normalizedActor = actorId.toLowerCase().replace("/", "~");
  if (normalizedActor.includes("clearpath")) {
    const sortMap2 = {
      most_downloaded: "downloads",
      most_recent: "newest",
      popularity: "featured",
      relevance: "relevance"
    };
    const input2 = {
      maxItems,
      sortBy: sortMap2[sortBy],
      aiGenerated: aiFilter
    };
    if (contentType !== "all") input2.contentTypes = [contentType];
    if (parsed.kind === "creator" && parsed.creatorId) input2.creatorIds = [parsed.creatorId];
    else if (parsed.kind === "asset" && parsed.assetId) input2.assetIds = [parsed.assetId];
    else if (parsed.kind === "url" && parsed.url) input2.startUrls = [parsed.url];
    else if (parsed.keyword) input2.searchQueries = [parsed.keyword];
    return input2;
  }
  if (normalizedActor.includes("hyperbach")) {
    const orderMap = {
      most_downloaded: "downloads",
      most_recent: "newest",
      popularity: "popularity",
      relevance: "relevance"
    };
    const input2 = {
      maxItems,
      order: orderMap[sortBy],
      assetType: contentType,
      aiFilter
    };
    if (parsed.kind === "creator" && parsed.creatorId) input2.creators = [parsed.creatorId];
    else if (parsed.kind === "asset" && parsed.assetId) input2.assetIds = [parsed.assetId];
    else if (parsed.kind === "url" && parsed.url) input2.startUrls = [parsed.url];
    else if (parsed.keyword) input2.queries = [parsed.keyword];
    return input2;
  }
  const sortMap = {
    most_downloaded: "downloads",
    most_recent: "newest",
    popularity: "popularity",
    relevance: "relevance"
  };
  const aiMap = {
    all: "include",
    exclude: "exclude",
    only: "only"
  };
  const input = {
    maxItems,
    sortBy: sortMap[sortBy],
    contentType,
    aiGenerated: aiMap[aiFilter],
    includeKeywords: true
  };
  if (parsed.kind === "creator" && parsed.creatorId) {
    input.creatorIds = [parsed.creatorId];
  } else if ((parsed.kind === "asset" || parsed.kind === "url") && parsed.url) {
    input.startUrls = [{ url: parsed.url }];
  } else if (parsed.keyword) {
    input.searchQueries = [parsed.keyword];
  }
  return input;
}

// src/utils/motionEngine.ts
var ALL_MOTION_ARCHETYPES = [
  "landscape",
  "tunnel",
  "rain",
  "mandala",
  "dna",
  "ocean",
  "aurora",
  "matrix_grid",
  "fireworks",
  "leaves_petals",
  "geometric",
  "liquid_silk"
];
var ALL_HERO_SUBJECTS = [
  "none",
  "crescent_lantern",
  "heart_pulse",
  "globe_wireframe",
  "clock_gears",
  "soundwave_eq",
  "christmas_tree",
  "lotus_flower",
  "sunburst_rays",
  "radar_hud"
];
var TWO_PI = Math.PI * 2;
function hashPromptSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % 9e4 + 1e3;
}
function detectArchetypeFromText(text, seed = 0) {
  const p = text.toLowerCase();
  if (/mandala|lotus|sacred|kaleido|ornament|ramadan|eid|islamic|arabesque|pattern|zen|chakra|floral ring/.test(p)) {
    return "mandala";
  }
  if (/dna|helix|gene|medical|bio|science|molecule|atom|virus|health|protein|pharma/.test(p)) {
    return "dna";
  }
  if (/tunnel|vortex|portal|wormhole|hyperspace|corridor|zoom|hexagon|infinite|warp/.test(p)) {
    return "tunnel";
  }
  if (/firework|burst|celebrat|new year|diwali|spark fountain|festival|confetti|party/.test(p)) {
    return "fireworks";
  }
  if (/rain|matrix|code|storm|meteor|shower|drop|drizzle|falling line|stream|waterfall/.test(p)) {
    return "rain";
  }
  if (/petal|leaf|leaves|autumn|cherry|blossom|sakura|flower|feather|botanical|spring|fall/.test(p)) {
    return "leaves_petals";
  }
  if (/ocean|water|underwater|sea|bubble|caustic|aqua|coral|pool|deep blue|ripple|marine/.test(p)) {
    return "ocean";
  }
  if (/aurora|northern light|polar|night sky|galaxy|nebula|cosmos|space|star|milky way|midnight/.test(p)) {
    return "aurora";
  }
  if (/grid|synthwave|retrowave|vaporwave|cyber|blockchain|network|circuit|ai |data|tech|hud|digital/.test(p)) {
    return "matrix_grid";
  }
  if (/mountain|valley|forest|pine|sunset|sunrise|golden hour|desert|dune|hill|nature|landscape|horizon/.test(p)) {
    return "landscape";
  }
  if (/triangle|prism|crystal|shard|polygon|geometric|cube|glass|diamond|low poly|abstract shape|minimalist/.test(p)) {
    return "geometric";
  }
  if (/silk|gold|luxury|champagne|liquid|satin|ribbon|velvet|cream|wedding|elegance/.test(p)) {
    return "liquid_silk";
  }
  return ALL_MOTION_ARCHETYPES[Math.abs(seed) % ALL_MOTION_ARCHETYPES.length];
}
function detectHeroSubjectFromText(text) {
  const p = text.toLowerCase();
  if (/ramadan|eid|crescent|lantern|fanous|islamic moon|mosque|hilal/.test(p)) {
    return "crescent_lantern";
  }
  if (/heartbeat|ecg|ekg|cardio|pulse line|heart rate|love heart|valentine|heart/.test(p)) {
    return "heart_pulse";
  }
  if (/globe|earth|world map|planet|global|international|satellite orbit/.test(p)) {
    return "globe_wireframe";
  }
  if (/clock|gear|watch|cog|mechanical|countdown|timepiece|timer/.test(p)) {
    return "clock_gears";
  }
  if (/equalizer|soundwave|sound wave|audio spectrum|music beat|podcast|waveform|dj /.test(p)) {
    return "soundwave_eq";
  }
  if (/christmas|xmas|pine tree|holiday tree|fir tree|santa/.test(p)) {
    return "christmas_tree";
  }
  if (/lotus|blooming flower|water lily|floral bloom/.test(p)) {
    return "lotus_flower";
  }
  if (/sunburst|promo|discount|flash sale|big sale|mega sale|black friday|spotlight burst/.test(p)) {
    return "sunburst_rays";
  }
  if (/radar|sonar|scanner|target lock|hud scope|tactical/.test(p)) {
    return "radar_hud";
  }
  return "none";
}
function detectCopySpaceFromText(text) {
  const p = text.toLowerCase();
  if (/copy ?space (on the )?left|left copy ?space|empty left|space left|text on (the )?left/.test(p)) {
    return "left";
  }
  if (/copy ?space (on the )?right|right copy ?space|empty right|space right|text on (the )?right/.test(p)) {
    return "right";
  }
  if (/copy ?space (in the )?center|center copy ?space|empty center|frame border/.test(p)) {
    return "center";
  }
  return "none";
}
function computeFocalXForCopySpace(side, fallback = 50) {
  if (side === "left") return 71;
  if (side === "right") return 29;
  return clamp(fallback, 15, 85);
}
function normalizeHeroSubject(raw, fallbackText) {
  if (typeof raw === "string") {
    const cleaned = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (ALL_HERO_SUBJECTS.includes(cleaned)) return cleaned;
  }
  return detectHeroSubjectFromText(fallbackText);
}
function normalizeCopySpaceSide(raw, fallbackText) {
  if (raw === "left" || raw === "right" || raw === "center" || raw === "none") {
    return raw;
  }
  return detectCopySpaceFromText(fallbackText);
}
function normalizeArchetype(raw, fallbackText, seed) {
  if (typeof raw === "string") {
    const cleaned = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (ALL_MOTION_ARCHETYPES.includes(cleaned)) return cleaned;
  }
  return detectArchetypeFromText(fallbackText, seed);
}
function clamp(n, min, max) {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}
function safeHex(input, fallback) {
  if (typeof input === "string" && /^#[0-9a-fA-F]{3,8}$/.test(input.trim())) {
    return input.trim();
  }
  return fallback;
}
function normalizeStyle(raw) {
  if (raw === "smooth" || raw === "pulse" || raw === "parallax" || raw === "ambient" || raw === "auto") {
    return raw;
  }
  return "smooth";
}
function sanitizeMotionScene(raw, fallbackStyle = "smooth") {
  const obj = raw && typeof raw === "object" ? raw : {};
  const title = String(obj.title || "Seamless Motion Loop").trim().slice(0, 80);
  const description = String(obj.description || "").trim().slice(0, 220);
  const seed = Math.abs(Math.floor(Number(obj.seed))) || hashPromptSeed(`${title} ${description}`);
  const archetype = normalizeArchetype(obj.archetype, `${title} ${description}`, seed);
  const heroSubject = normalizeHeroSubject(obj.heroSubject, `${title} ${description}`);
  const copySpaceSide = normalizeCopySpaceSide(obj.copySpaceSide, `${title} ${description}`);
  const rawFocalX = Number(obj.focalX);
  const focalX = computeFocalXForCopySpace(copySpaceSide, Number.isFinite(rawFocalX) ? rawFocalX : 50);
  const focalY = clamp(Number(obj.focalY ?? 50), 20, 80);
  const focalScale = clamp(Number(obj.focalScale ?? 1), 0.4, 1.8);
  const promptMatchScore = obj.promptMatchScore !== void 0 && Number.isFinite(Number(obj.promptMatchScore)) ? Math.round(clamp(Number(obj.promptMatchScore), 0, 100)) : void 0;
  const matchedElements = Array.isArray(obj.matchedElements) ? obj.matchedElements.map((e) => String(e || "").trim().slice(0, 32)).filter(Boolean).slice(0, 6) : void 0;
  const rawPalette = Array.isArray(obj.palette) ? obj.palette.map((c) => safeHex(c, "")).filter(Boolean).slice(0, 5) : [];
  const palette = rawPalette.length >= 2 ? rawPalette : ["#0b1220", "#163056", "#0099e5"];
  const style = normalizeStyle(obj.style ?? fallbackStyle);
  const rawOrb = obj.orb && typeof obj.orb === "object" ? obj.orb : null;
  const orb = rawOrb ? {
    color: safeHex(rawOrb.color, "#fde68a"),
    glowColor: safeHex(rawOrb.glowColor, palette[palette.length - 1]),
    x: clamp(Number(rawOrb.x ?? 50), 0, 100),
    y: clamp(Number(rawOrb.y ?? 35), 0, 100),
    radiusPercent: clamp(Number(rawOrb.radiusPercent ?? 12), 2, 40),
    pulseAmount: clamp(Number(rawOrb.pulseAmount ?? 0.08), 0, 0.35),
    driftX: clamp(Number(rawOrb.driftX ?? 1.5), -8, 8),
    driftY: clamp(Number(rawOrb.driftY ?? 1), -8, 8),
    opacity: clamp(Number(rawOrb.opacity ?? 0.9), 0, 1)
  } : null;
  const rawRays = obj.lightRays && typeof obj.lightRays === "object" ? obj.lightRays : null;
  const lightRays = rawRays ? {
    color: safeHex(rawRays.color, "#fef3c7"),
    opacity: clamp(Number(rawRays.opacity ?? 0.2), 0.02, 0.65),
    count: Math.round(clamp(Number(rawRays.count ?? 7), 3, 16)),
    originX: clamp(Number(rawRays.originX ?? 20), -20, 120),
    originY: clamp(Number(rawRays.originY ?? -10), -30, 120),
    spreadDeg: clamp(Number(rawRays.spreadDeg ?? 80), 15, 180),
    angleDeg: clamp(Number(rawRays.angleDeg ?? 55), -180, 180),
    swayDeg: clamp(Number(rawRays.swayDeg ?? 6), 0, 25),
    widthRatio: clamp(Number(rawRays.widthRatio ?? 0.08), 0.02, 0.22)
  } : null;
  const rawGrid = obj.grid && typeof obj.grid === "object" ? obj.grid : null;
  const grid = rawGrid ? {
    color: safeHex(rawGrid.color, "#38bdf8"),
    opacity: clamp(Number(rawGrid.opacity ?? 0.25), 0.03, 0.7),
    horizonY: clamp(Number(rawGrid.horizonY ?? 58), 25, 90),
    perspective: rawGrid.perspective !== false,
    spacing: clamp(Number(rawGrid.spacing ?? 60), 24, 140)
  } : null;
  const rawBurst = obj.speedBurst && typeof obj.speedBurst === "object" ? obj.speedBurst : null;
  const speedBurst = rawBurst ? {
    color: safeHex(rawBurst.color, "#facc15"),
    count: Math.round(clamp(Number(rawBurst.count ?? 36), 10, 90)),
    centerX: clamp(Number(rawBurst.centerX ?? 50), 0, 100),
    centerY: clamp(Number(rawBurst.centerY ?? 50), 0, 100),
    opacity: clamp(Number(rawBurst.opacity ?? 0.55), 0.05, 0.95),
    thickness: clamp(Number(rawBurst.thickness ?? 3), 1, 12),
    seed: Math.abs(Math.floor(Number(rawBurst.seed ?? seed))) || 42
  } : null;
  const rawConst = obj.constellation && typeof obj.constellation === "object" ? obj.constellation : null;
  const constellation = rawConst ? {
    color: safeHex(rawConst.color, "#7dd3fc"),
    lineColor: safeHex(rawConst.lineColor, "#38bdf8"),
    count: Math.round(clamp(Number(rawConst.count ?? 28), 10, 55)),
    connectDistPercent: clamp(Number(rawConst.connectDistPercent ?? 18), 8, 30),
    opacity: clamp(Number(rawConst.opacity ?? 0.55), 0.1, 0.95),
    seed: Math.abs(Math.floor(Number(rawConst.seed ?? seed + 17))) || 71
  } : null;
  const rawStars = obj.stars && typeof obj.stars === "object" ? obj.stars : null;
  const stars = rawStars ? {
    color: safeHex(rawStars.color, "#f8fafc"),
    count: Math.round(clamp(Number(rawStars.count ?? 80), 20, 180)),
    opacity: clamp(Number(rawStars.opacity ?? 0.78), 0.15, 1),
    flareCount: Math.round(clamp(Number(rawStars.flareCount ?? 6), 0, 16)),
    seed: Math.abs(Math.floor(Number(rawStars.seed ?? seed + 31))) || 303
  } : null;
  const meshBlobs = (Array.isArray(obj.meshBlobs) ? obj.meshBlobs : []).slice(0, 6).map((b, idx) => {
    const bb = b && typeof b === "object" ? b : {};
    return {
      color: safeHex(bb.color, palette[idx % palette.length]),
      x: clamp(Number(bb.x ?? (idx % 2 === 0 ? 28 : 72)), 0, 100),
      y: clamp(Number(bb.y ?? 30 + idx % 3 * 20), 0, 100),
      radiusPercent: clamp(Number(bb.radiusPercent ?? 36), 16, 70),
      opacity: clamp(Number(bb.opacity ?? 0.34), 0.08, 0.85),
      orbitX: clamp(Number(bb.orbitX ?? 9), 0, 22),
      orbitY: clamp(Number(bb.orbitY ?? 7), 0, 22),
      phase: clamp(Number(bb.phase ?? idx * 0.27), 0, 1),
      cycles: Math.max(1, Math.round(clamp(Number(bb.cycles ?? 1), 1, 2)))
    };
  });
  const clouds = (Array.isArray(obj.clouds) ? obj.clouds : []).slice(0, 4).map((c, idx) => {
    const cc = c && typeof c === "object" ? c : {};
    return {
      color: safeHex(cc.color, "#ffffff"),
      yPercent: clamp(Number(cc.yPercent ?? 30 + idx * 18), 10, 94),
      count: Math.round(clamp(Number(cc.count ?? 5), 2, 12)),
      scale: clamp(Number(cc.scale ?? 1), 0.4, 2.2),
      opacity: clamp(Number(cc.opacity ?? 0.2), 0.04, 0.65),
      driftCycles: Math.round(clamp(Number(cc.driftCycles ?? 1), -1, 1)) || 1,
      seed: Math.abs(Math.floor(Number(cc.seed ?? seed + idx * 19))) || 50
    };
  });
  const rings = (Array.isArray(obj.rings) ? obj.rings : []).slice(0, 4).map((r, idx) => {
    const rr = r && typeof r === "object" ? r : {};
    return {
      color: safeHex(rr.color, palette[palette.length - 1]),
      x: clamp(Number(rr.x ?? 50), 0, 100),
      y: clamp(Number(rr.y ?? 50), 0, 100),
      count: Math.round(clamp(Number(rr.count ?? 4), 1, 10)),
      baseRadiusPercent: clamp(Number(rr.baseRadiusPercent ?? 12 + idx * 5), 4, 42),
      spacingPercent: clamp(Number(rr.spacingPercent ?? 6), 2, 16),
      thickness: clamp(Number(rr.thickness ?? 2.4), 1, 12),
      opacity: clamp(Number(rr.opacity ?? 0.35), 0.06, 0.9),
      arcDegrees: clamp(Number(rr.arcDegrees ?? 300), 60, 360),
      pulseAmount: clamp(Number(rr.pulseAmount ?? 0.05), 0, 0.18),
      rotationCycles: Math.round(clamp(Number(rr.rotationCycles ?? (idx % 2 === 0 ? 1 : -1)), -2, 2))
    };
  });
  const mountains = (Array.isArray(obj.mountains) ? obj.mountains : []).slice(0, 6).map((m, idx) => {
    const mm = m && typeof m === "object" ? m : {};
    return {
      color: safeHex(mm.color, palette[Math.min(idx, palette.length - 1)]),
      yPercent: clamp(Number(mm.yPercent ?? 65 + idx * 7), 30, 98),
      heightPercent: clamp(Number(mm.heightPercent ?? 18 - idx * 2), 3, 45),
      peaks: Math.round(clamp(Number(mm.peaks ?? 5 + idx), 2, 12)),
      seed: Math.abs(Number(mm.seed ?? seed + idx * 7)) || 11,
      driftX: clamp(Number(mm.driftX ?? 1.2 + idx * 0.6), 0, 8),
      trees: Boolean(mm.trees)
    };
  });
  const waves = (Array.isArray(obj.waves) ? obj.waves : []).slice(0, 6).map((w, idx) => {
    const ww = w && typeof w === "object" ? w : {};
    return {
      color: safeHex(ww.color, palette[idx % palette.length]),
      opacity: clamp(Number(ww.opacity ?? 0.45), 0.05, 1),
      yPercent: clamp(Number(ww.yPercent ?? 60 + idx * 7), 10, 96),
      amplitude: clamp(Number(ww.amplitude ?? 4.5), 0.5, 22),
      frequency: clamp(Number(ww.frequency ?? 1.6), 0.5, 6),
      phase: clamp(Number(ww.phase ?? idx * 0.2), 0, 1),
      cycles: Math.max(1, Math.round(clamp(Number(ww.cycles ?? 1), 1, 3))),
      fillToBottom: ww.fillToBottom !== false,
      strokeWidth: ww.strokeWidth ? clamp(Number(ww.strokeWidth), 1, 14) : void 0
    };
  });
  const ribbons = (Array.isArray(obj.ribbons) ? obj.ribbons : []).slice(0, 6).map((r, idx) => {
    const rr = r && typeof r === "object" ? r : {};
    return {
      colorA: safeHex(rr.colorA, "#00e5ff"),
      colorB: safeHex(rr.colorB, "#a855f7"),
      opacity: clamp(Number(rr.opacity ?? 0.65), 0.08, 1),
      yPercent: clamp(Number(rr.yPercent ?? 45 + (idx - 1) * 9), 8, 92),
      amplitude: clamp(Number(rr.amplitude ?? 12), 2, 32),
      thickness: clamp(Number(rr.thickness ?? 6), 1.5, 28),
      frequency: clamp(Number(rr.frequency ?? 1.5), 0.5, 5),
      phase: clamp(Number(rr.phase ?? idx * 0.23), 0, 1),
      glow: rr.glow !== false
    };
  });
  const particles = (Array.isArray(obj.particles) ? obj.particles : []).slice(0, 4).map((p, idx) => {
    const pp = p && typeof p === "object" ? p : {};
    const kindRaw = String(pp.kind || "bokeh");
    const kind = kindRaw === "sparkle" || kindRaw === "dust" || kindRaw === "ember" || kindRaw === "snow" ? kindRaw : "bokeh";
    return {
      kind,
      color: safeHex(pp.color, "#ffffff"),
      count: Math.round(clamp(Number(pp.count ?? 32), 6, 120)),
      minSize: clamp(Number(pp.minSize ?? 3), 1, 40),
      maxSize: clamp(Number(pp.maxSize ?? 22), 2, 120),
      opacity: clamp(Number(pp.opacity ?? 0.45), 0.05, 0.95),
      driftX: Math.round(clamp(Number(pp.driftX ?? 1), -2, 2)),
      driftY: Math.round(clamp(Number(pp.driftY ?? (kind === "snow" ? 1 : -1)), -2, 2)),
      seed: Math.abs(Number(pp.seed ?? seed + idx * 31)) || 100
    };
  });
  return {
    title,
    description,
    archetype,
    heroSubject,
    focalX,
    focalY,
    focalScale,
    copySpaceSide,
    ...promptMatchScore !== void 0 ? { promptMatchScore } : {},
    ...matchedElements && matchedElements.length > 0 ? { matchedElements } : {},
    seed,
    polygonSides: Math.round(clamp(Number(obj.polygonSides ?? 6), 3, 12)),
    directionAngleDeg: clamp(Number(obj.directionAngleDeg ?? 102), -180, 180),
    style,
    palette,
    backgroundAngleDeg: clamp(Number(obj.backgroundAngleDeg ?? 155), 0, 360),
    vignetteOpacity: clamp(Number(obj.vignetteOpacity ?? 0.36), 0, 0.85),
    filmGrain: clamp(Number(obj.filmGrain ?? 0.055), 0, 0.18),
    cameraZoom: clamp(Number(obj.cameraZoom ?? 0.045), 0, 0.14),
    cameraPanX: clamp(Number(obj.cameraPanX ?? 0.015), -0.06, 0.06),
    cameraPanY: clamp(Number(obj.cameraPanY ?? 0.01), -0.06, 0.06),
    orb,
    lightRays,
    grid,
    speedBurst,
    constellation,
    stars,
    meshBlobs,
    clouds,
    rings,
    mountains,
    waves,
    ribbons,
    particles
  };
}
function enrichMotionSceneFromPrompt(base, prompt, exactImageOverlay = false) {
  const scene = {
    ...base,
    meshBlobs: [...base.meshBlobs],
    clouds: [...base.clouds],
    rings: [...base.rings],
    mountains: [...base.mountains],
    waves: [...base.waves],
    ribbons: [...base.ribbons],
    particles: [...base.particles]
  };
  if (exactImageOverlay) {
    if (scene.particles.length === 0) {
      scene.particles.push({
        kind: "dust",
        color: scene.palette[scene.palette.length - 1] || "#fef3c7",
        count: 34,
        minSize: 2,
        maxSize: 7,
        opacity: 0.45,
        driftX: 1,
        driftY: -1,
        seed: scene.seed + 11
      });
    }
    return scene;
  }
  if (prompt.trim()) {
    const detected = detectArchetypeFromText(prompt, scene.seed);
    if (/mandala|dna|tunnel|firework|rain|matrix|petal|leaf|leaves|autumn|cherry|ocean|underwater|aurora|grid|synthwave|mountain|valley|crystal|prism|triangle/.test(
      prompt.toLowerCase()
    )) {
      scene.archetype = detected;
    }
    const detectedHero = detectHeroSubjectFromText(prompt);
    if (scene.heroSubject === "none" && detectedHero !== "none") {
      scene.heroSubject = detectedHero;
    }
    const detectedCopy = detectCopySpaceFromText(prompt);
    if (scene.copySpaceSide === "none" && detectedCopy !== "none") {
      scene.copySpaceSide = detectedCopy;
      scene.focalX = computeFocalXForCopySpace(detectedCopy, scene.focalX);
    }
  }
  const pSeed = scene.seed;
  const accent = scene.palette[scene.palette.length - 1] || "#38bdf8";
  const mid = scene.palette[Math.floor(scene.palette.length / 2)] || "#1e40af";
  if (scene.filmGrain < 0.045) scene.filmGrain = 0.055;
  switch (scene.archetype) {
    case "landscape":
      if (scene.mountains.length === 0) {
        scene.mountains = [
          { color: mid, yPercent: 68, heightPercent: 21, peaks: 4 + pSeed % 4, seed: pSeed + 5, driftX: 0.7 },
          { color: scene.palette[0], yPercent: 81, heightPercent: 16, peaks: 5 + pSeed % 4, seed: pSeed + 19, driftX: 1.5, trees: true }
        ];
      }
      if (!scene.orb) {
        scene.orb = {
          color: "#fef08a",
          glowColor: accent,
          x: 28 + pSeed % 44,
          y: 34 + pSeed % 16,
          radiusPercent: 11,
          pulseAmount: 0.07,
          driftX: 1,
          driftY: 0.5,
          opacity: 0.92
        };
      }
      if (scene.clouds.length === 0) {
        scene.clouds.push({ color: accent, yPercent: 32, count: 5, scale: 1.2, opacity: 0.18, driftCycles: 1, seed: pSeed + 29 });
      }
      break;
    case "matrix_grid":
      if (!scene.grid) {
        scene.grid = { color: accent, opacity: 0.42, horizonY: 54 + pSeed % 12, perspective: true, spacing: 56 + pSeed % 28 };
      }
      if (!scene.constellation) {
        scene.constellation = { color: "#f8fafc", lineColor: accent, count: 24, connectDistPercent: 18, opacity: 0.42, seed: pSeed + 41 };
      }
      break;
    case "aurora":
      if (!scene.stars) {
        scene.stars = { color: "#f0f9ff", count: 130, opacity: 0.9, flareCount: 10, seed: pSeed + 7 };
      }
      break;
    case "fireworks":
      if (!scene.stars) {
        scene.stars = { color: "#fef9c3", count: 70, opacity: 0.65, flareCount: 4, seed: pSeed + 13 };
      }
      break;
    case "liquid_silk":
      if (scene.ribbons.length === 0 && scene.waves.length === 0) {
        scene.waves = [
          { color: mid, opacity: 0.48, yPercent: 56, amplitude: 8, frequency: 1.4, phase: 0.1, cycles: 1, fillToBottom: true },
          { color: accent, opacity: 0.35, yPercent: 72, amplitude: 6, frequency: 2, phase: 0.5, cycles: 1, fillToBottom: true }
        ];
      }
      break;
    default:
      break;
  }
  return scene;
}
var STARTER_MOTION_SCENES = [
  {
    id: "starter-golden-valley",
    prompt: "Golden hour misty mountain valley with warm glowing sun, drifting clouds and pines",
    scene: sanitizeMotionScene({
      title: "Golden Hour Misty Valley",
      archetype: "landscape",
      description: "Warm sunset sky over layered mountain silhouettes with drifting mist and clouds.",
      style: "parallax",
      palette: ["#2e1065", "#c2410c", "#fbbf24"],
      orb: { color: "#fef08a", glowColor: "#fb923c", x: 52, y: 42, radiusPercent: 13, pulseAmount: 0.08, driftX: 1, driftY: 0.6, opacity: 0.95 },
      clouds: [{ color: "#fed7aa", yPercent: 34, count: 6, scale: 1.2, opacity: 0.18, driftCycles: 1, seed: 22 }],
      lightRays: { color: "#fde68a", opacity: 0.18, count: 8, originX: 52, originY: 42, spreadDeg: 112, angleDeg: -26, swayDeg: 5, widthRatio: 0.085 },
      mountains: [
        { color: "#7c2d12", yPercent: 68, heightPercent: 20, peaks: 5, seed: 12, driftX: 0.7 },
        { color: "#431407", yPercent: 78, heightPercent: 17, peaks: 6, seed: 31, driftX: 1.4, trees: true },
        { color: "#1c0a04", yPercent: 88, heightPercent: 12, peaks: 7, seed: 55, driftX: 2.2, trees: true }
      ],
      particles: [{ kind: "dust", color: "#fef3c7", count: 40, minSize: 2, maxSize: 7, opacity: 0.6, driftX: 1, driftY: -1, seed: 19 }]
    })
  },
  {
    id: "starter-neon-tunnel",
    prompt: "Infinite 3D glowing neon hexagon portal tunnel rushing forward in hyperspace",
    scene: sanitizeMotionScene({
      title: "Neon Hex Portal Tunnel",
      archetype: "tunnel",
      polygonSides: 6,
      description: "Hypnotic 3D zooming hexagonal portal tunnel with cyan and violet neon glow.",
      style: "pulse",
      palette: ["#030712", "#a855f7", "#22d3ee"],
      vignetteOpacity: 0.48
    })
  },
  {
    id: "starter-sacred-mandala",
    prompt: "Rotating golden sacred geometry lotus mandala for Ramadan and luxury intros",
    scene: sanitizeMotionScene({
      title: "Golden Sacred Mandala",
      archetype: "mandala",
      polygonSides: 8,
      description: "Symmetrical golden rotating lotus geometry with luminous ambient glow.",
      style: "ambient",
      palette: ["#140802", "#b45309", "#fde047"],
      vignetteOpacity: 0.5,
      particles: [{ kind: "sparkle", color: "#fef9c3", count: 28, minSize: 2, maxSize: 8, opacity: 0.7, driftX: 0, driftY: -1, seed: 44 }]
    })
  },
  {
    id: "starter-dna-helix",
    prompt: "Medical 3D rotating glowing cyan DNA double helix strand for science backgrounds",
    scene: sanitizeMotionScene({
      title: "3D Glowing DNA Helix",
      archetype: "dna",
      description: "Rotating futuristic molecular DNA strand with connected base pairs and nodes.",
      style: "smooth",
      palette: ["#020617", "#0284c7", "#2dd4bf"],
      constellation: { color: "#e0f2fe", lineColor: "#38bdf8", count: 22, connectDistPercent: 18, opacity: 0.35, seed: 91 }
    })
  },
  {
    id: "starter-ocean-caustics",
    prompt: "Deep underwater turquoise ocean sunlight caustics with rising crystal bubbles",
    scene: sanitizeMotionScene({
      title: "Ocean Sun Caustics",
      archetype: "ocean",
      description: "Sunlit underwater light rays with rippling surface caustics and rising bubbles.",
      style: "smooth",
      palette: ["#041c2c", "#0e7490", "#67e8f9"],
      vignetteOpacity: 0.32
    })
  },
  {
    id: "starter-aurora-night",
    prompt: "Northern lights emerald aurora borealis curtains over snowy mountain night sky",
    scene: sanitizeMotionScene({
      title: "Aurora Borealis Night",
      archetype: "aurora",
      description: "Shimmering vertical emerald and cyan aurora curtains under twinkling stars.",
      style: "ambient",
      palette: ["#020617", "#0ea5e9", "#34d399"],
      stars: { color: "#f0f9ff", count: 130, opacity: 0.9, flareCount: 10, seed: 317 },
      mountains: [
        { color: "#0f172a", yPercent: 78, heightPercent: 14, peaks: 5, seed: 91, driftX: 0.6 },
        { color: "#020617", yPercent: 88, heightPercent: 10, peaks: 7, seed: 47, driftX: 1.2 }
      ],
      particles: [{ kind: "snow", color: "#e0f2fe", count: 44, minSize: 2, maxSize: 6, opacity: 0.55, driftX: 1, driftY: 1, seed: 112 }]
    })
  }
];

// src/utils/metadataQuality.ts
var BANNED_SPAM_KEYWORDS = /* @__PURE__ */ new Set([
  // Resolution & technical junk
  "4k",
  "5k",
  "6k",
  "8k",
  "hd",
  "uhd",
  "fhd",
  "full hd",
  "4k video",
  "8k video",
  "hd video",
  "full hd video",
  "ultra hd",
  "high resolution",
  "high res",
  "hi res",
  "high quality",
  "hq",
  "fps",
  "60fps",
  "30fps",
  "24fps",
  "1080p",
  "2160p",
  "720p",
  "hdr",
  "raw",
  "dpi",
  "300dpi",
  "cmyk",
  "rgb",
  // File extensions & format clutter
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "tiff",
  "tif",
  "bmp",
  "psd",
  "eps",
  "eps10",
  "ai file",
  "svg",
  "pdf",
  "mp4",
  "mov",
  "avi",
  "mkv",
  "webm",
  "wmv",
  "file",
  "download",
  "free download",
  "digital file",
  // Commercial / agency / licensing spam
  "free",
  "royalty free",
  "royalty-free",
  "copyright free",
  "no copyright",
  "stock",
  "stock photo",
  "stock image",
  "stock video",
  "stock footage",
  "stock illustration",
  "stock vector",
  "watermark",
  "no watermark",
  "shutterstock",
  "adobe stock",
  "adobestock",
  "getty",
  "getty images",
  "istock",
  "istockphoto",
  "freepik",
  "vecteezy",
  "dreamstime",
  "depositphotos",
  "123rf",
  "alamy",
  "pond5",
  "envato",
  "canva",
  "unsplash",
  "pexels",
  "pixabay",
  "pinterest",
  "instagram",
  "youtube",
  "tiktok",
  "facebook",
  // AI / tool / software / camera brand spam
  "ai generated",
  "ai art",
  "generative ai",
  "midjourney",
  "dalle",
  "dall-e",
  "stable diffusion",
  "firefly",
  "imagen",
  "gemini",
  "chatgpt",
  "sora",
  "veo",
  "runway",
  "photoshop",
  "illustrator",
  "after effects",
  "premiere pro",
  "blender",
  "figma",
  "canon",
  "nikon",
  "sony",
  "fujifilm",
  "panasonic",
  "leica",
  "gopro",
  "iphone",
  "apple",
  "samsung",
  "nike",
  "adidas",
  "gucci",
  "coca cola",
  "pepsi",
  "starbucks",
  "mcdonalds",
  // Meaningless subjective fluff / empty words
  "image",
  "photo",
  "picture",
  "pic",
  "pics",
  "asset",
  "media",
  "clip",
  "video clip",
  "footage",
  "best",
  "nice",
  "good",
  "great",
  "awesome",
  "amazing",
  "stunning",
  "beautiful",
  "gorgeous",
  "wonderful",
  "fantastic",
  "cool",
  "perfect",
  "professional",
  "top",
  "new",
  "trending",
  "popular",
  "viral",
  "sale",
  "buy",
  "cheap",
  "premium",
  "exclusive",
  "pro",
  "ultra",
  "mega",
  "super",
  "mockup",
  "wallpaper",
  "wallpapers",
  "screensaver",
  "desktop background",
  "phone wallpaper",
  "zoom background"
]);
var PHOTO_CONFLICT_KEYWORDS = /* @__PURE__ */ new Set([
  "vector",
  "vector art",
  "vector graphic",
  "vector illustration",
  "vectors",
  "clipart",
  "clip art",
  "flat vector",
  "editable vector",
  "scalable vector",
  "eps vector"
]);
var VECTOR_CONFLICT_KEYWORDS = /* @__PURE__ */ new Set([
  "photograph",
  "photography",
  "photorealistic",
  "raw photo",
  "dslr",
  "camera shot",
  "candid photo",
  "film grain",
  "bokeh photo",
  "real photo",
  "real life photo"
]);
var VIDEO_CONFLICT_KEYWORDS = /* @__PURE__ */ new Set([
  "vector",
  "vector art",
  "vector graphic",
  "vectors",
  "clipart",
  "clip art",
  "photograph",
  "photography",
  "still image",
  "still photo",
  "dslr",
  "printable",
  "print ready",
  "poster print"
]);
var WEAK_TOP5_FILLERS = /* @__PURE__ */ new Set([
  "background",
  "backdrop",
  "concept",
  "conceptual",
  "design",
  "modern",
  "creative",
  "contemporary",
  "style",
  "stylish",
  "view",
  "shot",
  "angle",
  "element",
  "elements",
  "template",
  "templates",
  "copy space",
  "copyspace",
  "empty space",
  "negative space",
  "space",
  "empty",
  "blank",
  "color",
  "colors",
  "colour",
  "colorful",
  "colourful",
  "bright",
  "light",
  "dark",
  "decoration",
  "decorative",
  "horizontal",
  "vertical",
  "banner",
  "graphic",
  "graphics",
  "art",
  "artwork",
  "digital",
  "abstract",
  "texture",
  "textured",
  "pattern",
  "elegant",
  "simple",
  "minimal",
  "minimalist",
  "closeup",
  "close up",
  "detail",
  "details",
  "macro",
  "wide",
  "isolated",
  "symbol",
  "symbolic",
  "object",
  "objects",
  "scene",
  "visual",
  "illustration",
  "video",
  "motion",
  "loop",
  "animation"
]);
var PLURAL_SAFE_EXCEPTIONS = /* @__PURE__ */ new Set([
  "news",
  "glass",
  "grass",
  "brass",
  "lens",
  "dress",
  "boss",
  "canvas",
  "cactus",
  "focus",
  "status",
  "series",
  "species",
  "fitness",
  "business",
  "happiness",
  "wellness",
  "darkness",
  "christmas",
  "atlas",
  "campus",
  "chorus",
  "genius",
  "radius",
  "virus",
  "tennis",
  "paris",
  "texas",
  "vegas",
  "lotus",
  "citrus",
  "compass",
  "cypress",
  "express",
  "process",
  "success",
  "address",
  "access",
  "analysis",
  "oasis",
  "basis",
  "axis",
  "cosmos",
  "chaos",
  "class",
  "cross",
  "gloss",
  "moss",
  "pass",
  "press",
  "swiss",
  "across",
  "outdoors",
  "indoors",
  "upstairs",
  "downstairs",
  "graphics",
  "electronics",
  "analytics",
  "logistics",
  "athletics",
  "cosmetics",
  "economics",
  "politics",
  "physics",
  "mathematics",
  "robotics",
  "clothes",
  "stairs",
  "scissors",
  "glasses",
  "sunglasses",
  "headphones",
  "jeans",
  "shorts",
  "pants",
  "flowers",
  "leaves",
  "trees"
]);
var TRAILING_STOP_WORDS = /* @__PURE__ */ new Set([
  "a",
  "an",
  "the",
  "of",
  "in",
  "on",
  "at",
  "to",
  "for",
  "with",
  "and",
  "or",
  "by",
  "from",
  "into",
  "over",
  "under",
  "near",
  "as",
  "is",
  "are",
  "that",
  "this"
]);
function isMeaninglessFilename(filename) {
  const base = String(filename || "").replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_\-\s]+/g, " ").trim();
  if (!base || base.length < 3) return true;
  if (/^whatsapp\s+(image|video|audio|photo)\b/i.test(base)) return true;
  if (/^(img|dsc|dscf|dscn|pxl|vid|mov|mvi|clip|video|audio|photo|image|pic|picture|file|asset|export|output|render|untitled|capture|screenshot|screen shot|download|temp|tmp|copy|final|draft|scene|frame|seq|sequence|generated|gen|ai)(\s*(at|am|pm|\d|[a-z]{1,2}\d|[0-9.]+))*$/i.test(
    base
  )) {
    return true;
  }
  if (/^[0-9a-f]{8,}$/i.test(base.replace(/\s+/g, ""))) return true;
  if (/^\d{4}\s*\d{2}\s*\d{2}/.test(base)) return true;
  const letters = base.replace(/[^a-z]/gi, "");
  if (letters.length < 3) return true;
  return false;
}
function sanitizeStockTitle(raw, maxLen) {
  const safeMax = Math.min(200, Math.max(30, Math.round(maxLen) || 75));
  let title = String(raw || "").replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014\u2212]/g, "-").replace(/\u2026/g, " ").replace(/[\u00A0\u2000-\u200B\uFEFF\r\n\t]+/g, " ").replace(/[^\x20-\x7E]/g, " ").replace(/[|#*_~`^]+/g, " ").replace(/\s+/g, " ").replace(/^["'`.,;:\-\s]+|["'`.,;:\-\s]+$/g, "").trim();
  title = title.replace(
    /\s*(?:[,|\-–]\s*|\s+)(?:4k|5k|6k|8k|hd|uhd|fhd|full\s*hd|ultra\s*hd|royalty[\s\-]*free|stock\s*(?:photo|image|video|footage|vector|illustration)|free\s*download|no\s*copyright|high\s*quality|high\s*resolution|300\s*dpi|eps\s*10|ai\s*generated)\b.*$/i,
    ""
  ).trim();
  title = title.replace(/\b(?:4k|5k|6k|8k|uhd|fhd|full\s*hd|royalty[\s\-]*free|free\s*download|watermark)\b/gi, " ").replace(/\s+/g, " ").trim();
  const words = title.split(" ").filter(Boolean);
  const deduped = [];
  for (const w of words) {
    const cleanW = w.toLowerCase().replace(/[^a-z0-9]/g, "");
    const prev = deduped.length > 0 ? deduped[deduped.length - 1].toLowerCase().replace(/[^a-z0-9]/g, "") : "";
    if (cleanW && cleanW === prev) continue;
    deduped.push(w);
  }
  title = deduped.join(" ").replace(/[\s.,;:\-]+$/, "").trim();
  if (title.length > safeMax) {
    const sliced = title.slice(0, safeMax);
    const lastSpace = sliced.lastIndexOf(" ");
    title = (lastSpace > safeMax * 0.55 ? sliced.slice(0, lastSpace) : sliced).replace(/[\s.,;:\-]+$/, "").trim();
    const parts = title.split(" ");
    while (parts.length > 2 && TRAILING_STOP_WORDS.has(parts[parts.length - 1].toLowerCase())) {
      parts.pop();
    }
    title = parts.join(" ").replace(/[\s.,;:\-]+$/, "").trim();
  }
  title = title.replace(/[\s.,;:\-]+$/, "").trim();
  if (title.length > 0 && /^[a-z]/.test(title)) {
    title = title[0].toUpperCase() + title.slice(1);
  }
  return title;
}
function sanitizeStockDescription(raw, fallbackTitle, maxLen = 200) {
  const cleaned = sanitizeStockTitle(raw || "", maxLen);
  if (cleaned.length >= 20) return cleaned;
  return sanitizeStockTitle(fallbackTitle || "", maxLen);
}
function normalizeKeywordToken(item) {
  return String(item ?? "").toLowerCase().replace(/[\u2018\u2019']/g, "").replace(/\b(jpg|jpeg|png|eps|svg|mp4|mov|webp|gif|psd|http|https|www)\b/g, " ").replace(/[^a-z0-9\s\-]/g, " ").replace(/\s*\-\s*/g, "-").replace(/^-+|-+$/g, "").replace(/\s+/g, " ").trim();
}
function singularKey(kw) {
  if (kw.includes(" ")) return kw;
  if (kw.length <= 4 || PLURAL_SAFE_EXCEPTIONS.has(kw)) return kw;
  if (kw.endsWith("ies") && kw.length > 5) return kw.slice(0, -3) + "y";
  if (kw.endsWith("es") && /(s|x|z|ch|sh)es$/.test(kw) && kw.length > 5) return kw.slice(0, -2);
  if (kw.endsWith("s") && !kw.endsWith("ss")) return kw.slice(0, -1);
  return kw;
}
function parseRawList(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") return raw.split(/[,;\n]+/);
  return [];
}
function isKeywordAllowed(kw, assetType, banned, titleLower) {
  if (!kw || kw.length < 2 || kw.length > 38) return false;
  if (/^\d+$/.test(kw)) return false;
  if (kw.split(" ").length > 3) return false;
  if (BANNED_SPAM_KEYWORDS.has(kw) || banned.has(kw)) return false;
  const tokens = kw.split(/[\s\-]+/);
  for (const t of tokens) {
    if (t === "4k" || t === "8k" || t === "hd" || t === "uhd" || t === "fps" || t === "watermark" || t === "royalty" || t === "shutterstock" || t === "freepik" || t === "vecteezy" || t === "midjourney" || t === "dalle") {
      return false;
    }
    if (banned.has(t) && tokens.length <= 2) {
      return false;
    }
  }
  if (!titleLower.includes(kw)) {
    if (assetType === "photo" && PHOTO_CONFLICT_KEYWORDS.has(kw)) return false;
    if (assetType === "vector" && VECTOR_CONFLICT_KEYWORDS.has(kw)) return false;
    if (assetType === "video" && VIDEO_CONFLICT_KEYWORDS.has(kw)) return false;
  }
  return true;
}
function sanitizeAndRankKeywords(opts) {
  const cap = Math.min(50, Math.max(5, Math.round(opts.targetCount) || 40));
  const banned = new Set(
    (opts.bannedList ?? []).map((b) => normalizeKeywordToken(b)).filter(Boolean)
  );
  const titleLower = String(opts.title || "").toLowerCase();
  const seenExact = /* @__PURE__ */ new Set();
  const seenStem = /* @__PURE__ */ new Set();
  const cleanedTopCandidates = [];
  const cleanedRestCandidates = [];
  const pushUnique = (raw, dest) => {
    const kw = normalizeKeywordToken(raw);
    if (!isKeywordAllowed(kw, opts.assetType, banned, titleLower)) return;
    if (seenExact.has(kw)) return;
    const stem = singularKey(kw);
    if (seenStem.has(stem)) return;
    seenExact.add(kw);
    seenStem.add(stem);
    dest.push(kw);
  };
  for (const item of parseRawList(opts.topKeywords)) {
    pushUnique(item, cleanedTopCandidates);
    if (cleanedTopCandidates.length >= 5) break;
  }
  for (const item of parseRawList(opts.keywords)) {
    pushUnique(item, cleanedRestCandidates);
  }
  const merged = [...cleanedTopCandidates, ...cleanedRestCandidates];
  const isStrongForTop5 = (kw) => !WEAK_TOP5_FILLERS.has(kw);
  const top5 = [];
  const deferredWeak = [];
  const tail = [];
  for (const kw of merged) {
    if (top5.length < 5 && isStrongForTop5(kw)) {
      top5.push(kw);
    } else if (top5.length < 5) {
      deferredWeak.push(kw);
    } else {
      tail.push(kw);
    }
  }
  while (top5.length < 5 && deferredWeak.length > 0) {
    top5.push(deferredWeak.shift());
  }
  const ordered = [...top5, ...deferredWeak, ...tail];
  return ordered.slice(0, cap);
}

// src/utils/trendingNiches.ts
function parseTrendWindow(raw) {
  const n = Number(raw);
  if (n === 60) return 60;
  if (n === 180) return 180;
  return 30;
}
function parseTrendAssetFilter(raw) {
  if (raw === "photo" || raw === "vector" || raw === "video") return raw;
  return "all";
}
function parseNicheAssetType(raw) {
  if (raw === "vector" || raw === "video") return raw;
  return "photo";
}
function extractJsonBlockFromText(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    return fenceMatch[1].trim();
  }
  const firstObj = trimmed.indexOf("{");
  const firstArr = trimmed.indexOf("[");
  let start = -1;
  let openChar = "";
  let closeChar = "";
  if (firstObj >= 0 && (firstArr < 0 || firstObj < firstArr)) {
    start = firstObj;
    openChar = "{";
    closeChar = "}";
  } else if (firstArr >= 0) {
    start = firstArr;
    openChar = "[";
    closeChar = "]";
  }
  if (start < 0) return trimmed;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\" && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === openChar) depth++;
    else if (ch === closeChar) {
      depth--;
      if (depth === 0) {
        return trimmed.slice(start, i + 1);
      }
    }
  }
  const lastClose = trimmed.lastIndexOf(closeChar);
  if (lastClose > start) {
    return trimmed.slice(start, lastClose + 1);
  }
  return trimmed.slice(start);
}
function slugifyId(text, fallbackIdx) {
  const slug = text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
  return slug || `niche-${fallbackIdx + 1}`;
}
function sanitizeAssetTypes(raw) {
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(",") : [];
  const valid = [];
  for (const item of list) {
    const s = String(item || "").trim().toLowerCase();
    if (s.includes("video") || s.includes("footage") || s.includes("motion")) {
      if (!valid.includes("video")) valid.push("video");
    } else if (s.includes("vector") || s.includes("illustrat") || s.includes("icon")) {
      if (!valid.includes("vector")) valid.push("vector");
    } else if (s.includes("photo") || s.includes("image")) {
      if (!valid.includes("photo")) valid.push("photo");
    }
  }
  return valid.length > 0 ? valid : ["photo"];
}
function sanitizeDemand(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "rising" || s.includes("rise") || s.includes("grow") || s.includes("fast")) {
    return "rising";
  }
  if (s === "steady" || s.includes("stable") || s.includes("medium") || s.includes("evergreen")) {
    return "steady";
  }
  return "high";
}
function sanitizeCompetition(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "low" || s.includes("low")) return "low";
  if (s === "high" || s.includes("high") || s.includes("saturated")) return "high";
  return "medium";
}
function sanitizeTrendingNiches(raw, maxCount = 12) {
  const arr = Array.isArray(raw) ? raw : [];
  const seenNames = /* @__PURE__ */ new Set();
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    const entry = arr[i];
    if (!entry || typeof entry !== "object") continue;
    const obj = entry;
    const name = String(obj.name || obj.niche || "").replace(/\s+/g, " ").trim().slice(0, 90);
    if (name.length < 3) continue;
    const key = name.toLowerCase();
    if (seenNames.has(key)) continue;
    seenNames.add(key);
    const nameBn = String(obj.nameBn || obj.bengaliTitle || "").replace(/\s+/g, " ").trim().slice(0, 120);
    const category = String(obj.category || "General").replace(/\s+/g, " ").trim().slice(0, 40) || "General";
    const marketSignal = String(obj.marketSignal || obj.reason || "").replace(/\s+/g, " ").trim().slice(0, 260);
    const rawKw = Array.isArray(obj.keywords) ? obj.keywords : typeof obj.keywords === "string" ? obj.keywords.split(",") : [];
    const seenKw = /* @__PURE__ */ new Set();
    const keywords = [];
    for (const k of rawKw) {
      const cleaned = String(k || "").toLowerCase().replace(/[^a-z0-9\s\-]/g, " ").replace(/\s+/g, " ").trim();
      if (cleaned.length < 2 || cleaned.length > 36 || seenKw.has(cleaned)) continue;
      seenKw.add(cleaned);
      keywords.push(cleaned);
      if (keywords.length >= 6) break;
    }
    out.push({
      id: `${slugifyId(name, i)}-${out.length + 1}`,
      name,
      nameBn,
      category,
      demandLevel: sanitizeDemand(obj.demandLevel),
      competitionLevel: sanitizeCompetition(obj.competitionLevel),
      bestAssetTypes: sanitizeAssetTypes(obj.bestAssetTypes),
      marketSignal,
      keywords
    });
    if (out.length >= maxCount) break;
  }
  return out;
}
var VALID_ASPECT_RATIOS = /* @__PURE__ */ new Set(["16:9", "9:16", "3:2", "2:3", "4:3", "4:5", "1:1", "21:9"]);
function sanitizeNichePrompts(raw, fallbackAssetType = "photo", exactMax = 5) {
  const arr = Array.isArray(raw) ? raw : [];
  const seenPrompts = /* @__PURE__ */ new Set();
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    const entry = arr[i];
    if (!entry || typeof entry !== "object") continue;
    const obj = entry;
    const prompt = String(obj.prompt || "").replace(/\s+/g, " ").replace(/^["']+|["']+$/g, "").trim().slice(0, 750);
    if (prompt.length < 20) continue;
    const fingerprint = prompt.toLowerCase().slice(0, 90);
    if (seenPrompts.has(fingerprint)) continue;
    seenPrompts.add(fingerprint);
    const title = String(obj.title || `Concept ${out.length + 1}`).replace(/\s+/g, " ").trim().slice(0, 80);
    const styleNote = String(obj.styleNote || "").replace(/\s+/g, " ").trim().slice(0, 100);
    const rawAr = String(obj.aspectRatio || "").trim();
    const aspectRatio = VALID_ASPECT_RATIOS.has(rawAr) ? rawAr : fallbackAssetType === "video" ? "16:9" : fallbackAssetType === "vector" ? "1:1" : "3:2";
    const rawType = String(obj.assetType || fallbackAssetType).trim().toLowerCase();
    const assetType = rawType === "vector" || rawType === "video" || rawType === "photo" ? rawType : fallbackAssetType;
    out.push({
      id: `p-${out.length + 1}-${slugifyId(title, i).slice(0, 20)}`,
      title,
      prompt,
      assetType,
      styleNote,
      aspectRatio
    });
    if (out.length >= exactMax) break;
  }
  return out;
}
function getWindowStartDateIso(referenceDateIso, windowDays) {
  const parsed = Date.parse(`${referenceDateIso}T00:00:00Z`);
  const baseMs = Number.isFinite(parsed) ? parsed : Date.now();
  const startMs = baseMs - windowDays * 24 * 60 * 60 * 1e3;
  return new Date(startMs).toISOString().slice(0, 10);
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var ADMIN_EMAIL = "royutpol3@gmail.com";
var DAILY_FREE_LIMIT = 10;
var MONTHLY_FREE_VIDEO_LIMIT = 5;
var GEMINI_MODEL = "gemini-3.5-flash-lite";
var TREND_CACHE_TTL_MS = 2 * 60 * 60 * 1e3;
var trendAnalysisCache = /* @__PURE__ */ new Map();
var MAX_BATCH_SIZE = 5;
var PORT = Number(process.env.PORT) || 3e3;
var firebaseConfigCandidates = [
  path.resolve(__dirname, "firebase-applet-config.json"),
  path.resolve(__dirname, "..", "firebase-applet-config.json"),
  path.resolve(process.cwd(), "firebase-applet-config.json")
];
var firebaseConfigPath = firebaseConfigCandidates.find((candidate) => fs.existsSync(candidate)) ?? firebaseConfigCandidates[0];
var firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, "utf8"));
var adminApp = getApps().length ? getApp() : initializeApp({ projectId: firebaseConfig.projectId });
var adminAuth = getAuth(adminApp);
var cachedGeminiClient = null;
var cachedGeminiKey = "";
function readUserApiKey(req) {
  const raw = req.headers["x-user-gemini-key"];
  const key = Array.isArray(raw) ? raw[0] : raw;
  if (typeof key !== "string") return null;
  const trimmed = key.trim();
  if (trimmed.length < 20 || trimmed.length > 200) return null;
  if (/\s/.test(trimmed)) return null;
  return trimmed;
}
function getGeminiClientForKey(userKey) {
  if (userKey) {
    return new GoogleGenAI({
      apiKey: userKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });
  }
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("SERVER_API_KEY_MISSING");
  }
  if (!cachedGeminiClient || cachedGeminiKey !== apiKey) {
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });
    cachedGeminiKey = apiKey;
  }
  return cachedGeminiClient;
}
var PRO_CACHE_TTL_MS = 15e3;
var activeProCache = /* @__PURE__ */ new Map();
var ADOBE_CATEGORY_IDS = /* @__PURE__ */ new Set([
  1,
  2,
  3,
  4,
  5,
  6,
  7,
  8,
  9,
  10,
  11,
  12,
  13,
  14,
  15,
  16,
  17,
  18,
  19,
  20,
  21
]);
var ADOBE_CATEGORY_NAMES = {
  1: "Animals",
  2: "Buildings and Architecture",
  3: "Business",
  4: "Drinks",
  5: "The Environment",
  6: "States of Mind",
  7: "Food",
  8: "Graphic Resources",
  9: "Hobbies and Leisure",
  10: "Industry",
  11: "Landscape",
  12: "Lifestyle",
  13: "People",
  14: "Plants and Flowers",
  15: "Culture and Religion",
  16: "Science",
  17: "Social Issues",
  18: "Sports",
  19: "Technology",
  20: "Transport",
  21: "Travel"
};
var SHUTTERSTOCK_CATEGORIES = [
  "Abstract",
  "Animals/Wildlife",
  "Arts",
  "Backgrounds/Textures",
  "Beauty/Fashion",
  "Buildings/Landmarks",
  "Business/Finance",
  "Education",
  "Food and drink",
  "Healthcare/Medical",
  "Holidays",
  "Industrial",
  "Interiors",
  "Miscellaneous",
  "Nature",
  "Objects",
  "Parks/Outdoor",
  "People",
  "Religion",
  "Science",
  "Signs/Symbols",
  "Sports/Recreation",
  "Technology",
  "Transportation",
  "Vintage"
];
var SHUTTERSTOCK_VIDEO_CATEGORIES = [
  "Animals/Wildlife",
  "Backgrounds/Textures",
  "Buildings/Landmarks",
  "Business/Finance",
  "Education",
  "Food and drink",
  "Holidays",
  "Industrial",
  "Nature",
  "Objects",
  "People",
  "Religion",
  "Signs/Symbols",
  "Technology",
  "Transportation"
];
var SHUTTERSTOCK_VIDEO_CATEGORY_FALLBACK_MAP = {
  Abstract: "Backgrounds/Textures",
  Arts: "Backgrounds/Textures",
  "Beauty/Fashion": "People",
  "Healthcare/Medical": "People",
  Interiors: "Buildings/Landmarks",
  Miscellaneous: "Backgrounds/Textures",
  "Parks/Outdoor": "Nature",
  Science: "Technology",
  "Sports/Recreation": "People",
  Vintage: "Objects"
};
var FREEPIK_CATEGORIES = [
  "Vectors",
  "Photos",
  "Illustrations",
  "Backgrounds",
  "Textures",
  "Icons",
  "Patterns",
  "Business",
  "Technology",
  "Nature",
  "Food",
  "Abstract",
  "Social Media",
  "Mockups"
];
function getTodayDhaka() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(/* @__PURE__ */ new Date());
}
function getCurrentMonthDhaka() {
  return getTodayDhaka().slice(0, 7);
}
function isAdminUser(decoded) {
  return decoded.email_verified === true && typeof decoded.email === "string" && decoded.email.toLowerCase() === ADMIN_EMAIL;
}
var FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents`;
function parseFirestoreUser(doc) {
  const f = doc.fields ?? {};
  const proRaw = f.proExpiresAt?.timestampValue;
  const resetRaw = f.lastUsageResetAt?.timestampValue;
  const videoResetRaw = f.lastVideoResetAt?.timestampValue;
  return {
    uid: f.uid?.stringValue ?? "",
    email: f.email?.stringValue ?? "",
    displayName: f.displayName?.stringValue ?? "",
    plan: f.plan?.stringValue === "pro" ? "pro" : "free",
    proExpiresAtMs: proRaw ? Date.parse(proRaw) : null,
    dailyUsageDate: f.dailyUsageDate?.stringValue ?? "",
    dailyUsageCount: Number(f.dailyUsageCount?.integerValue ?? "0"),
    lastUsageResetAtMs: resetRaw ? Date.parse(resetRaw) : 0,
    monthlyVideoMonth: f.monthlyVideoMonth?.stringValue ?? "",
    monthlyVideoCount: Number(f.monthlyVideoCount?.integerValue ?? "0"),
    lastVideoResetAtMs: videoResetRaw ? Date.parse(videoResetRaw) : 0,
    totalJobsCompleted: Number(f.totalJobsCompleted?.integerValue ?? "0")
  };
}
async function fetchUserProfileWithToken(uid, idToken) {
  const res = await fetch(`${FIRESTORE_BASE}/users/${encodeURIComponent(uid)}`, {
    headers: { Authorization: `Bearer ${idToken}` }
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`FIRESTORE_READ_FAILED:${res.status}:${text.slice(0, 200)}`);
  }
  const json = await res.json();
  return parseFirestoreUser(json);
}
async function recordJobUsageWithToken(user, idToken, isProActive, todayDhaka, shouldResetDay) {
  const docName = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/users/${encodeURIComponent(user.uid)}`;
  if (isProActive) {
    const res2 = await fetch(`${FIRESTORE_BASE}:commit`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        writes: [
          {
            transform: {
              document: docName,
              fieldTransforms: [
                { fieldPath: "totalJobsCompleted", increment: { integerValue: "1" } },
                { fieldPath: "updatedAt", setToServerValue: "REQUEST_TIME" }
              ]
            }
          }
        ]
      })
    });
    if (!res2.ok) {
      const text = await res2.text().catch(() => "");
      throw new Error(`FIRESTORE_COMMIT_FAILED:${res2.status}:${text.slice(0, 200)}`);
    }
    const json2 = await res2.json().catch(() => ({}));
    const totalFromServer2 = Number(
      json2.writeResults?.[0]?.transformResults?.[0]?.integerValue ?? user.totalJobsCompleted + 1
    );
    return {
      dailyUsageDate: user.dailyUsageDate,
      dailyUsageCount: user.dailyUsageCount,
      totalJobsCompleted: totalFromServer2
    };
  }
  if (!shouldResetDay) {
    const res2 = await fetch(`${FIRESTORE_BASE}:commit`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        writes: [
          {
            transform: {
              document: docName,
              fieldTransforms: [
                { fieldPath: "dailyUsageCount", increment: { integerValue: "1" } },
                { fieldPath: "totalJobsCompleted", increment: { integerValue: "1" } },
                { fieldPath: "updatedAt", setToServerValue: "REQUEST_TIME" }
              ]
            }
          }
        ]
      })
    });
    if (!res2.ok) {
      const text = await res2.text().catch(() => "");
      throw new Error(`FIRESTORE_COMMIT_FAILED:${res2.status}:${text.slice(0, 200)}`);
    }
    const json2 = await res2.json().catch(() => ({}));
    const transforms = json2.writeResults?.[0]?.transformResults ?? [];
    return {
      dailyUsageDate: user.dailyUsageDate,
      dailyUsageCount: Number(transforms[0]?.integerValue ?? user.dailyUsageCount + 1),
      totalJobsCompleted: Number(transforms[1]?.integerValue ?? user.totalJobsCompleted + 1)
    };
  }
  const res = await fetch(`${FIRESTORE_BASE}:commit`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${idToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: docName,
            fields: {
              dailyUsageDate: { stringValue: todayDhaka },
              dailyUsageCount: { integerValue: "1" }
            }
          },
          updateMask: { fieldPaths: ["dailyUsageDate", "dailyUsageCount"] },
          updateTransforms: [
            { fieldPath: "totalJobsCompleted", increment: { integerValue: "1" } },
            { fieldPath: "lastUsageResetAt", setToServerValue: "REQUEST_TIME" },
            { fieldPath: "updatedAt", setToServerValue: "REQUEST_TIME" }
          ]
        }
      ]
    })
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`FIRESTORE_COMMIT_FAILED:${res.status}:${text.slice(0, 200)}`);
  }
  const json = await res.json().catch(() => ({}));
  const totalFromServer = Number(
    json.writeResults?.[0]?.transformResults?.[0]?.integerValue ?? user.totalJobsCompleted + 1
  );
  return {
    dailyUsageDate: todayDhaka,
    dailyUsageCount: 1,
    totalJobsCompleted: totalFromServer
  };
}
async function recordVideoUsageWithToken(user, idToken, isProActive, currentMonthDhaka, shouldResetMonth) {
  const docName = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/users/${encodeURIComponent(user.uid)}`;
  if (isProActive) {
    const res2 = await fetch(`${FIRESTORE_BASE}:commit`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        writes: [
          {
            transform: {
              document: docName,
              fieldTransforms: [
                { fieldPath: "totalJobsCompleted", increment: { integerValue: "1" } },
                { fieldPath: "updatedAt", setToServerValue: "REQUEST_TIME" }
              ]
            }
          }
        ]
      })
    });
    if (!res2.ok) {
      const text = await res2.text().catch(() => "");
      throw new Error(`FIRESTORE_COMMIT_FAILED:${res2.status}:${text.slice(0, 200)}`);
    }
    const json2 = await res2.json().catch(() => ({}));
    const totalFromServer2 = Number(
      json2.writeResults?.[0]?.transformResults?.[0]?.integerValue ?? user.totalJobsCompleted + 1
    );
    return {
      dailyUsageDate: user.dailyUsageDate,
      dailyUsageCount: user.dailyUsageCount,
      monthlyVideoMonth: user.monthlyVideoMonth,
      monthlyVideoCount: user.monthlyVideoCount,
      totalJobsCompleted: totalFromServer2
    };
  }
  if (!shouldResetMonth && user.monthlyVideoMonth === currentMonthDhaka) {
    const res2 = await fetch(`${FIRESTORE_BASE}:commit`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        writes: [
          {
            transform: {
              document: docName,
              fieldTransforms: [
                { fieldPath: "monthlyVideoCount", increment: { integerValue: "1" } },
                { fieldPath: "totalJobsCompleted", increment: { integerValue: "1" } },
                { fieldPath: "updatedAt", setToServerValue: "REQUEST_TIME" }
              ]
            }
          }
        ]
      })
    });
    if (!res2.ok) {
      const text = await res2.text().catch(() => "");
      throw new Error(`FIRESTORE_COMMIT_FAILED:${res2.status}:${text.slice(0, 200)}`);
    }
    const json2 = await res2.json().catch(() => ({}));
    const transforms = json2.writeResults?.[0]?.transformResults ?? [];
    return {
      dailyUsageDate: user.dailyUsageDate,
      dailyUsageCount: user.dailyUsageCount,
      monthlyVideoMonth: user.monthlyVideoMonth,
      monthlyVideoCount: Number(transforms[0]?.integerValue ?? user.monthlyVideoCount + 1),
      totalJobsCompleted: Number(transforms[1]?.integerValue ?? user.totalJobsCompleted + 1)
    };
  }
  const res = await fetch(`${FIRESTORE_BASE}:commit`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${idToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: docName,
            fields: {
              monthlyVideoMonth: { stringValue: currentMonthDhaka },
              monthlyVideoCount: { integerValue: "1" }
            }
          },
          updateMask: { fieldPaths: ["monthlyVideoMonth", "monthlyVideoCount"] },
          updateTransforms: [
            { fieldPath: "totalJobsCompleted", increment: { integerValue: "1" } },
            { fieldPath: "lastVideoResetAt", setToServerValue: "REQUEST_TIME" },
            { fieldPath: "updatedAt", setToServerValue: "REQUEST_TIME" }
          ]
        }
      ]
    })
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`FIRESTORE_COMMIT_FAILED:${res.status}:${text.slice(0, 200)}`);
  }
  const json = await res.json().catch(() => ({}));
  const totalFromServer = Number(
    json.writeResults?.[0]?.transformResults?.[0]?.integerValue ?? user.totalJobsCompleted + 1
  );
  return {
    dailyUsageDate: user.dailyUsageDate,
    dailyUsageCount: user.dailyUsageCount,
    monthlyVideoMonth: currentMonthDhaka,
    monthlyVideoCount: 1,
    totalJobsCompleted: totalFromServer
  };
}
async function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    res.status(401).json({
      code: "AUTH_REQUIRED",
      message: "\u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u09AA\u09CD\u09B0\u09A5\u09AE\u09C7 \u0986\u09AA\u09A8\u09BE\u09B0 \u0987\u09AE\u09C7\u0987\u09B2/Google \u09A6\u09BF\u09DF\u09C7 \u09B2\u0997\u0987\u09A8 \u0995\u09B0\u09C1\u09A8\u0964"
    });
    return;
  }
  const token = header.slice(7).trim();
  if (!token) {
    res.status(401).json({
      code: "AUTH_REQUIRED",
      message: "\u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u09AA\u09CD\u09B0\u09A5\u09AE\u09C7 \u09B2\u0997\u0987\u09A8 \u0995\u09B0\u09C1\u09A8\u0964"
    });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({
        code: "EMAIL_NOT_VERIFIED",
        message: "\u09AD\u09C7\u09B0\u09BF\u09AB\u09BE\u0987\u09A1 Google/\u0987\u09AE\u09C7\u0987\u09B2 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0 \u0995\u09B0\u09C1\u09A8\u0964"
      });
      return;
    }
    req.authUser = decoded;
    req.idToken = token;
    next();
  } catch {
    res.status(401).json({
      code: "INVALID_TOKEN",
      message: "\u09B2\u0997\u0987\u09A8 \u09B8\u09C7\u09B6\u09A8 \u09AE\u09C7\u09DF\u09BE\u09A6\u09CB\u09A4\u09CD\u09A4\u09C0\u09B0\u09CD\u09A3 \u09B9\u09DF\u09C7\u099B\u09C7\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u0986\u09AC\u09BE\u09B0 \u09B2\u0997\u0987\u09A8 \u0995\u09B0\u09C1\u09A8\u0964"
    });
  }
}
async function enforceQuotaOrReject(req, res, userKey, quotaKind = "daily") {
  const decoded = req.authUser;
  const idToken = req.idToken;
  const todayDhaka = getTodayDhaka();
  const currentMonthDhaka = getCurrentMonthDhaka();
  if (userKey) {
    return {
      allowed: true,
      usingUserKey: true,
      isAdmin: isAdminUser(decoded),
      isProActive: true,
      shouldResetDay: false,
      shouldResetMonth: false,
      todayDhaka,
      currentMonthDhaka,
      userDoc: null
    };
  }
  const admin = isAdminUser(decoded);
  if (admin) {
    return {
      allowed: true,
      usingUserKey: false,
      isAdmin: true,
      isProActive: true,
      shouldResetDay: false,
      shouldResetMonth: false,
      todayDhaka,
      currentMonthDhaka,
      userDoc: null
    };
  }
  const nowMs = Date.now();
  const cachedPro = activeProCache.get(decoded.uid);
  if (cachedPro && cachedPro.expiresAtMs > nowMs && cachedPro.state.proExpiresAtMs !== null && cachedPro.state.proExpiresAtMs > nowMs) {
    return {
      allowed: true,
      usingUserKey: false,
      isAdmin: false,
      isProActive: true,
      shouldResetDay: false,
      shouldResetMonth: false,
      todayDhaka,
      currentMonthDhaka,
      userDoc: cachedPro.state
    };
  }
  const userDoc = await fetchUserProfileWithToken(decoded.uid, idToken);
  if (!userDoc) {
    res.status(403).json({
      code: "PROFILE_MISSING",
      message: "\u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u09AA\u09CD\u09B0\u09CB\u09AB\u09BE\u0987\u09B2 \u09A4\u09C8\u09B0\u09BF \u09B9\u09DF\u09A8\u09BF\u0964 \u09AA\u09C7\u099C\u099F\u09BF \u09B0\u09BF\u09B2\u09CB\u09A1 \u0995\u09B0\u09C7 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964"
    });
    return {
      allowed: false,
      usingUserKey: false,
      isAdmin: false,
      isProActive: false,
      shouldResetDay: false,
      shouldResetMonth: false,
      todayDhaka,
      currentMonthDhaka,
      userDoc: null
    };
  }
  const proActive = userDoc.plan === "pro" && userDoc.proExpiresAtMs !== null && userDoc.proExpiresAtMs > nowMs;
  if (proActive) {
    activeProCache.set(decoded.uid, {
      expiresAtMs: nowMs + PRO_CACHE_TTL_MS,
      state: userDoc
    });
    return {
      allowed: true,
      usingUserKey: false,
      isAdmin: false,
      isProActive: true,
      shouldResetDay: false,
      shouldResetMonth: false,
      todayDhaka,
      currentMonthDhaka,
      userDoc
    };
  }
  activeProCache.delete(decoded.uid);
  if (quotaKind === "video") {
    const isMissingMonth = !userDoc.monthlyVideoMonth;
    const isNewMonth = currentMonthDhaka > userDoc.monthlyVideoMonth;
    const resetEligible2 = isMissingMonth || isNewMonth && (userDoc.lastVideoResetAtMs === 0 || nowMs >= userDoc.lastVideoResetAtMs + 27 * 24 * 60 * 60 * 1e3);
    const effectiveVideoUsed = resetEligible2 ? 0 : userDoc.monthlyVideoCount;
    if (effectiveVideoUsed >= MONTHLY_FREE_VIDEO_LIMIT) {
      res.status(402).json({
        code: "QUOTA_EXCEEDED",
        quotaType: "video",
        message: "\u098F\u0987 \u09AE\u09BE\u09B8\u09C7\u09B0 \u09EB\u099F\u09BF \u09AB\u09CD\u09B0\u09BF \u09AD\u09BF\u09A1\u09BF\u0993 \u09B6\u09C7\u09B7 \u09B9\u09DF\u09C7 \u0997\u09C7\u099B\u09C7! \u09A8\u09BF\u099C\u09C7\u09B0 Google API Key \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0 \u0995\u09B0\u09C1\u09A8 \u0985\u09A5\u09AC\u09BE \u09AA\u09CD\u09B0\u09CB \u09AA\u09BE\u09B8-\u0995\u09BF \u09A8\u09BF\u09A8\u0964",
        usedThisMonth: effectiveVideoUsed,
        limit: MONTHLY_FREE_VIDEO_LIMIT
      });
      return {
        allowed: false,
        usingUserKey: false,
        isAdmin: false,
        isProActive: false,
        shouldResetDay: false,
        shouldResetMonth: false,
        todayDhaka,
        currentMonthDhaka,
        userDoc
      };
    }
    return {
      allowed: true,
      usingUserKey: false,
      isAdmin: false,
      isProActive: false,
      shouldResetDay: false,
      shouldResetMonth: resetEligible2,
      todayDhaka,
      currentMonthDhaka,
      userDoc
    };
  }
  const isNewDay = todayDhaka > userDoc.dailyUsageDate;
  const resetEligible = isNewDay && nowMs >= userDoc.lastUsageResetAtMs + 18 * 60 * 60 * 1e3;
  const effectiveUsed = resetEligible ? 0 : userDoc.dailyUsageCount;
  if (effectiveUsed >= DAILY_FREE_LIMIT) {
    res.status(402).json({
      code: "QUOTA_EXCEEDED",
      quotaType: "daily",
      message: "\u0986\u099C\u0995\u09C7\u09B0 \u09E7\u09E6\u099F\u09BF \u09AB\u09CD\u09B0\u09BF \u0995\u09BE\u099C \u09B6\u09C7\u09B7 \u09B9\u09DF\u09C7 \u0997\u09C7\u099B\u09C7! \u09A8\u09BF\u099C\u09C7\u09B0 Google API Key \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0 \u0995\u09B0\u09C1\u09A8 \u0985\u09A5\u09AC\u09BE \u09AA\u09CD\u09B0\u09CB \u09AA\u09BE\u09B8-\u0995\u09BF \u09A8\u09BF\u09A8\u0964",
      usedToday: effectiveUsed,
      limit: DAILY_FREE_LIMIT
    });
    return {
      allowed: false,
      usingUserKey: false,
      isAdmin: false,
      isProActive: false,
      shouldResetDay: false,
      shouldResetMonth: false,
      todayDhaka,
      currentMonthDhaka,
      userDoc
    };
  }
  return {
    allowed: true,
    usingUserKey: false,
    isAdmin: false,
    isProActive: false,
    shouldResetDay: resetEligible,
    shouldResetMonth: false,
    todayDhaka,
    currentMonthDhaka,
    userDoc
  };
}
function parseJsonSafe(rawText) {
  const cleaned = rawText.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  return JSON.parse(cleaned);
}
function isDailyQuotaMessage(msg) {
  return /requests per day|per day on free tier|retry in \d+h|daily quota/i.test(msg);
}
async function withTimeout(promise, ms) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("AI_REQUEST_TIMEOUT")), ms);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
async function callGeminiWithRetry(fn, opts) {
  const timeoutMs = opts?.timeoutMs ?? 25e3;
  const maxAttempts = opts?.maxAttempts ?? 2;
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await withTimeout(fn(), timeoutMs);
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (isDailyQuotaMessage(msg)) {
        throw err;
      }
      const isRetryable = /500|502|503|504|overloaded|timeout|AI_REQUEST_TIMEOUT|ECONNRESET|ETIMEDOUT|fetch failed|UNAVAILABLE/i.test(
        msg
      );
      if (!isRetryable || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 700 + Math.random() * 250));
    }
  }
  throw lastError;
}
function isAllowedImageMime(mime) {
  return mime === "image/jpeg" || mime === "image/png" || mime === "image/webp";
}
function normalizeShutterstockCategoryForAsset(raw, assetType) {
  const value = String(raw || "").trim();
  if (!value) return "";
  const lower = value.toLowerCase();
  const matched = SHUTTERSTOCK_CATEGORIES.find((c) => c.toLowerCase() === lower);
  if (!matched) {
    if (lower === "celebrities") return "People";
    if (lower === "art" || lower === "the arts") {
      return assetType === "video" ? "Backgrounds/Textures" : "Arts";
    }
    if (lower === "health care") {
      return assetType === "video" ? "People" : "Healthcare/Medical";
    }
    return "";
  }
  if (assetType === "video") {
    if (SHUTTERSTOCK_VIDEO_CATEGORIES.includes(matched)) return matched;
    return SHUTTERSTOCK_VIDEO_CATEGORY_FALLBACK_MAP[matched] || "";
  }
  return matched;
}
function normalizeMetadata(parsed, assetType, maxTitleLength, keywordCount, bannedList) {
  const title = sanitizeStockTitle(parsed.title ?? "", maxTitleLength);
  const description = sanitizeStockDescription(parsed.description || "", title, 200);
  const keywords = sanitizeAndRankKeywords({
    topKeywords: parsed.topKeywords,
    keywords: parsed.keywords,
    title,
    assetType,
    bannedList,
    targetCount: keywordCount
  });
  const rawAdobeId = Math.round(Number(parsed.adobeCategoryId) || 8);
  const adobeCategoryId = ADOBE_CATEGORY_IDS.has(rawAdobeId) ? rawAdobeId : 8;
  const defaultShutterstockCat = assetType === "video" ? "Backgrounds/Textures" : "Abstract";
  const shutterstockCategory = normalizeShutterstockCategoryForAsset(parsed.shutterstockCategory, assetType) || defaultShutterstockCat;
  const mappedSecondary = normalizeShutterstockCategoryForAsset(
    parsed.shutterstockSecondaryCategory,
    assetType
  );
  const shutterstockSecondaryCategory = mappedSecondary && mappedSecondary !== shutterstockCategory ? mappedSecondary : "";
  const freepikCategory = FREEPIK_CATEGORIES.includes(String(parsed.freepikCategory || "")) ? String(parsed.freepikCategory) : assetType === "vector" ? "Vectors" : "Photos";
  return {
    title,
    description,
    keywords,
    adobeCategoryId,
    adobeCategoryName: ADOBE_CATEGORY_NAMES[adobeCategoryId] || "Graphic Resources",
    shutterstockCategory,
    shutterstockSecondaryCategory,
    freepikCategory,
    isIllustration: Boolean(parsed.isIllustration || assetType === "vector")
  };
}
function formatGeminiErrorMessage(err, usingUserKey) {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw === "SERVER_API_KEY_MISSING") {
    return {
      status: 503,
      code: "SERVER_KEY_MISSING",
      message: "\u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7 AI \u09B8\u09C7\u09AC\u09BE \u0985\u09A8\u09C1\u09AA\u09B8\u09CD\u09A5\u09BF\u09A4\u0964 \u09A8\u09BF\u099C\u09C7\u09B0 Google API Key \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0 \u0995\u09B0\u09C7 \u09B8\u09BE\u09A5\u09C7 \u09B8\u09BE\u09A5\u09C7 \u0995\u09BE\u099C \u09B6\u09C1\u09B0\u09C1 \u0995\u09B0\u09C1\u09A8\u0964"
    };
  }
  if (/FIRESTORE_READ_FAILED|FIRESTORE_COMMIT_FAILED/i.test(raw)) {
    const statusMatch = raw.match(/:(\d{3}):/);
    const dbStatus = statusMatch ? Number(statusMatch[1]) : 500;
    if (dbStatus === 401) {
      return {
        status: 401,
        code: "AUTH_EXPIRED",
        message: "\u0986\u09AA\u09A8\u09BE\u09B0 \u09B2\u0997\u0987\u09A8 \u09B8\u09C7\u09B6\u09A8\u09C7\u09B0 \u09AE\u09C7\u09DF\u09BE\u09A6 \u09B6\u09C7\u09B7 \u09B9\u09DF\u09C7\u099B\u09C7\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u0986\u09AC\u09BE\u09B0 \u09B2\u0997\u0987\u09A8 \u0995\u09B0\u09C1\u09A8\u0964"
      };
    }
    if (dbStatus === 429) {
      return {
        status: 429,
        code: "DB_BUSY",
        message: "\u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7 \u098F\u0987 \u09AE\u09C1\u09B9\u09C2\u09B0\u09CD\u09A4\u09C7 \u0985\u09A8\u09C7\u0995 \u099A\u09BE\u09AA \u0986\u099B\u09C7\u0964 \u0995\u09DF\u09C7\u0995 \u09B8\u09C7\u0995\u09C7\u09A8\u09CD\u09A1 \u09AA\u09B0 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964"
      };
    }
    if (dbStatus === 403) {
      return {
        status: 403,
        code: "PROFILE_ACCESS_DENIED",
        message: "\u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u09AA\u09CD\u09B0\u09CB\u09AB\u09BE\u0987\u09B2\u09C7 \u0985\u09CD\u09AF\u09BE\u0995\u09CD\u09B8\u09C7\u09B8 \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964 \u09AA\u09C7\u099C\u099F\u09BF \u09B0\u09BF\u09B2\u09CB\u09A1 \u0995\u09B0\u09C7 \u0986\u09AC\u09BE\u09B0 \u09B2\u0997\u0987\u09A8 \u0995\u09B0\u09C1\u09A8\u0964"
      };
    }
    return {
      status: 503,
      code: "DB_UNAVAILABLE",
      message: "\u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u09A1\u09BE\u099F\u09BE\u09AC\u09C7\u099C\u09C7 \u09B8\u09BE\u09AE\u09DF\u09BF\u0995 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964 \u098F\u0995\u099F\u09C1 \u09AA\u09B0 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964"
    };
  }
  if (/API_KEY_INVALID|API key not valid|403|PERMISSION_DENIED/i.test(raw)) {
    return {
      status: 401,
      code: "API_KEY_INVALID",
      message: usingUserKey ? "\u0986\u09AA\u09A8\u09BE\u09B0 \u09A6\u09C7\u0993\u09DF\u09BE Google API Key \u099F\u09BF \u09B8\u09A0\u09BF\u0995 \u09A8\u09DF \u09AC\u09BE \u09AC\u09A8\u09CD\u09A7 \u0986\u099B\u09C7\u0964 \u09A8\u09A4\u09C1\u09A8 Key \u09A6\u09BF\u09DF\u09C7 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964" : "\u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7\u09B0 AI \u0995\u09A8\u09AB\u09BF\u0997\u09BE\u09B0\u09C7\u09B6\u09A8\u09C7 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964 \u09A8\u09BF\u099C\u09C7\u09B0 Google API Key \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0 \u0995\u09B0\u09C1\u09A8\u0964"
    };
  }
  if (isDailyQuotaMessage(raw)) {
    return {
      status: 429,
      code: "DAILY_QUOTA_EXCEEDED",
      message: usingUserKey ? "\u0986\u09AA\u09A8\u09BE\u09B0 Google API Key-\u098F\u09B0 \u0986\u099C\u0995\u09C7\u09B0 \u09AB\u09CD\u09B0\u09BF \u09B2\u09BF\u09AE\u09BF\u099F \u09B6\u09C7\u09B7 \u09B9\u09DF\u09C7\u099B\u09C7\u0964 \u0985\u09A8\u09CD\u09AF Key \u0985\u09A5\u09AC\u09BE \u09AA\u09C7\u0987\u09A1 Key \u09A6\u09BF\u09A8\u0964" : '\u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7\u09B0 \u0986\u099C\u0995\u09C7\u09B0 \u09AB\u09CD\u09B0\u09BF AI \u09B2\u09BF\u09AE\u09BF\u099F \u09B6\u09C7\u09B7 \u09B9\u09DF\u09C7 \u0997\u09C7\u099B\u09C7! \u0989\u09AA\u09B0\u09C7\u09B0 "\u09A8\u09BF\u099C\u09C7\u09B0 Google API Key" \u0985\u09AA\u09B6\u09A8\u09C7 \u09A8\u09BF\u099C\u09C7\u09B0 Key \u09A6\u09BF\u09A8\u0964'
    };
  }
  if (/429|RESOURCE_EXHAUSTED/i.test(raw)) {
    return {
      status: 429,
      code: "RATE_LIMIT",
      message: "\u098F\u0995\u09B8\u09BE\u09A5\u09C7 \u0985\u09A8\u09C7\u0995 \u09B0\u09BF\u0995\u09CB\u09DF\u09C7\u09B8\u09CD\u099F \u0997\u09C7\u099B\u09C7\u0964 \u0995\u09DF\u09C7\u0995 \u09B8\u09C7\u0995\u09C7\u09A8\u09CD\u09A1 \u09AA\u09B0\u09C7 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964"
    };
  }
  if (/AI_REQUEST_TIMEOUT|timeout|ETIMEDOUT/i.test(raw)) {
    return {
      status: 504,
      code: "TIMEOUT",
      message: "AI \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0 \u09A5\u09C7\u0995\u09C7 \u0989\u09A4\u09CD\u09A4\u09B0 \u0986\u09B8\u09A4\u09C7 \u09A6\u09C7\u09B0\u09BF \u09B9\u09DF\u09C7\u099B\u09C7\u0964 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964"
    };
  }
  return {
    status: 502,
    code: "AI_ERROR",
    message: `AI \u09AA\u09CD\u09B0\u09B8\u09C7\u09B8\u09BF\u0982\u09DF\u09C7 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE \u09B9\u09DF\u09C7\u099B\u09C7 (${raw.slice(0, 120)})\u0964 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964`
  };
}
var app = express();
app.use(express.json({ limit: "16mb" }));
app.use((err, _req, res, next) => {
  if (err && typeof err === "object") {
    const e = err;
    if (e.type === "entity.too.large" || e.status === 413) {
      res.status(413).json({
        code: "PAYLOAD_TOO_LARGE",
        message: "\u0987\u09AE\u09C7\u099C \u09AB\u09BE\u0987\u09B2\u099F\u09BF \u0985\u09A8\u09C7\u0995 \u09AC\u09DC\u0964 \u099B\u09CB\u099F \u099B\u09AC\u09BF \u09A6\u09BF\u09DF\u09C7 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964"
      });
      return;
    }
    if (err instanceof SyntaxError && e.status === 400) {
      res.status(400).json({
        code: "INVALID_JSON",
        message: "\u09B0\u09BF\u0995\u09CB\u09DF\u09C7\u09B8\u09CD\u099F \u09A1\u09C7\u099F\u09BE \u09AA\u09DC\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964"
      });
      return;
    }
  }
  next(err);
});
app.get("/api/ai/status", (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
    model: GEMINI_MODEL,
    dailyFreeLimit: DAILY_FREE_LIMIT,
    monthlyFreeVideoLimit: MONTHLY_FREE_VIDEO_LIMIT,
    maxBatchSize: MAX_BATCH_SIZE,
    todayDhaka: getTodayDhaka(),
    currentMonthDhaka: getCurrentMonthDhaka()
  });
});
app.post("/api/ai/verify-key", requireAuth, async (req, res) => {
  const userKey = readUserApiKey(req);
  if (!userKey) {
    res.status(400).json({
      code: "INVALID_KEY_FORMAT",
      message: "\u09B8\u09A0\u09BF\u0995 Google Gemini API Key \u09B2\u09BF\u0996\u09C1\u09A8\u0964"
    });
    return;
  }
  const startedAt = Date.now();
  try {
    const ai = getGeminiClientForKey(userKey);
    await withTimeout(
      ai.interactions.create({
        model: GEMINI_MODEL,
        input: "ok",
        store: false,
        generation_config: { max_output_tokens: 8 }
      }),
      15e3
    );
    res.json({
      ok: true,
      model: GEMINI_MODEL,
      latencyMs: Date.now() - startedAt,
      message: "\u0986\u09AA\u09A8\u09BE\u09B0 Google API Key \u09B8\u09AB\u09B2\u09AD\u09BE\u09AC\u09C7 \u09B8\u0982\u09AF\u09C1\u0995\u09CD\u09A4 \u09B9\u09DF\u09C7\u099B\u09C7!"
    });
  } catch (err) {
    const { status, code, message } = formatGeminiErrorMessage(err, true);
    res.status(status).json({ code, message });
  }
});
app.post("/api/ai/metadata", requireAuth, async (req, res) => {
  const userKey = readUserApiKey(req);
  try {
    const quota = await enforceQuotaOrReject(req, res, userKey);
    if (!quota.allowed) return;
    const body = req.body;
    const filename = String(body.filename || "asset").slice(0, 180);
    const assetType = body.assetType === "vector" || body.assetType === "video" ? body.assetType : "photo";
    const maxTitleLength = Math.min(200, Math.max(40, Number(body.maxTitleLength) || 75));
    const keywordCount = Math.min(50, Math.max(15, Number(body.keywordCount) || 40));
    const styleHint = String(body.styleHint || "").trim().slice(0, 240);
    const bannedList = String(body.bannedKeywords || "").slice(0, 500).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    const hasImage = typeof body.imageBase64 === "string" && body.imageBase64.length > 100 && body.imageBase64.length < 1e7 && typeof body.mimeType === "string" && isAllowedImageMime(body.mimeType);
    const assetLabel = assetType === "vector" ? "vector graphic" : assetType === "video" ? "video frame" : "stock photo/artwork";
    const shutterstockAllowedCategories = assetType === "video" ? SHUTTERSTOCK_VIDEO_CATEGORIES : SHUTTERSTOCK_CATEGORIES;
    const mediumRule = assetType === "vector" ? "This is a VECTOR/ILLUSTRATION graphic. Do NOT output photography terms (photo, photograph, dslr, camera shot)." : assetType === "video" ? "This is a VIDEO frame preview. Describe only the clearly visible subject, setting, lighting, and apparent visual composition without inventing off-screen events or camera cuts. Do NOT output 4k, 8k, hd, uhd, fps, mp4, mov, stock video, vector, or eps." : "This is a PHOTO/RASTER image. Do NOT output vector terms (vector, vector art, eps, svg, clipart) unless literally visible.";
    const cleanFileHint = filename.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_.\-]+/g, " ").trim();
    const useFilenameHint = !hasImage && !isMeaninglessFilename(filename);
    const remainingKwCount = Math.max(10, keywordCount - 5);
    const promptText = [
      `You are a senior Adobe Stock, Shutterstock & Freepik SEO Reviewer. Analyze this ${assetLabel} carefully and produce strictly accurate, rejection-proof English metadata.`,
      hasImage ? "GROUNDING RULE: Base EVERY word of the title, description, and keywords ONLY on what is clearly visible in the image pixels. Do NOT guess brands, celebrities, exact cities/countries (unless unmistakably identifiable landmarks/flags), unseen objects, fake seasons, or random filenames." : useFilenameHint ? `No image pixels provided. Use only this meaningful filename hint conservatively without inventing unseen details: "${cleanFileHint}".` : "No image pixels provided and filename is generic. Output safe, neutral descriptive metadata based strictly on asset type.",
      mediumRule,
      styleHint ? `Creator context hint (use only if consistent with the visual): ${styleHint}` : "",
      bannedList.length ? `Strictly exclude these banned terms: ${bannedList.join(", ")}` : "",
      `TITLE RULES: Natural, literal, buyer-ready English sentence describing WHO/WHAT + ACTION/STATE + SETTING/KEY VISUAL DETAIL. Length <= ${maxTitleLength} chars. No keyword stuffing, no trailing period, no "4K/HD/free/royalty-free/stock/brand names".`,
      `DESCRIPTION RULES: Clear factual English sentence (90-175 chars) expanding naturally on the visible subject, lighting, mood, and commercial context.`,
      `TOP 5 KEYWORDS ("topKeywords"): Provide EXACTLY 5 single-word or tight 2-word lowercase English terms with the HIGHEST buyer search value, strictly matching the visible image/video:`,
      `  1) Exact primary subject (e.g. "golden retriever", "coffee cup", "businesswoman")`,
      `  2) Core visible action/state/pose (e.g. "running", "pouring", "smiling") or defining trait`,
      `  3) Secondary key visible object/detail (e.g. "autumn leaves", "ceramic mug", "laptop")`,
      `  4) Visible setting/environment (e.g. "city park", "wooden table", "modern office")`,
      `  5) Most specific visible topic/mood/style (e.g. "morning light", "flat design", "aerial view")`,
      `  NEVER put weak fillers ("background", "concept", "design", "modern", "color", "colorful", "beautiful", "nice", "image", "photo", "stock", "wallpaper", "template", "view", "shot") in topKeywords unless literally no more specific subject exists.`,
      `REMAINING KEYWORDS ("keywords"): Provide ${remainingKwCount} ADDITIONAL unique lowercase English terms (1-2 words each, no singular/plural repeats of topKeywords, no spam, no extensions, no brands, no 4k/hd/free/ai generated). Cover visible colors, lighting, mood, angle, composition, synonyms, and realistic commercial use cases.`,
      `CATEGORIES: adobeCategoryId integer 1-21. shutterstockCategory & shutterstockSecondaryCategory ONLY from [${shutterstockAllowedCategories.join(", ")}]. freepikCategory ONLY from [${FREEPIK_CATEGORIES.join(", ")}]. Set isIllustration=true only for vectors/drawings/3D/digital illustrations.`
    ].filter(Boolean).join("\n");
    const inputContent = hasImage ? [
      {
        type: "image",
        mime_type: body.mimeType,
        data: body.imageBase64
      },
      { type: "text", text: promptText }
    ] : promptText;
    const ai = getGeminiClientForKey(userKey);
    const interaction = await callGeminiWithRetry(
      () => ai.interactions.create({
        model: GEMINI_MODEL,
        input: inputContent,
        store: false,
        generation_config: { temperature: 0.2 },
        system_instruction: "You are a strict microstock metadata auditor. Accuracy beats creativity: describe ONLY what is visibly present in the image or video frame. Zero hallucinations, zero spam, zero irrelevant tags. Prioritize the 5 most exact, searchable, subject-matching keywords in topKeywords.",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string" },
              description: { type: "string" },
              topKeywords: {
                type: "array",
                items: { type: "string" },
                description: "Exactly 5 highest-priority, concrete, pixel-grounded English keywords in rank order."
              },
              keywords: {
                type: "array",
                items: { type: "string" },
                description: "Additional unique relevant English keywords ordered by relevance."
              },
              adobeCategoryId: { type: "integer" },
              shutterstockCategory: { type: "string" },
              shutterstockSecondaryCategory: { type: "string" },
              freepikCategory: { type: "string" },
              isIllustration: { type: "boolean" }
            },
            required: [
              "title",
              "description",
              "topKeywords",
              "keywords",
              "adobeCategoryId",
              "shutterstockCategory",
              "freepikCategory",
              "isIllustration"
            ]
          }
        }
      })
    );
    const rawText = interaction.output_text?.trim() || "";
    if (!rawText) throw new Error("Empty response from AI model");
    const parsed = parseJsonSafe(rawText);
    const metadata = normalizeMetadata(parsed, assetType, maxTitleLength, keywordCount, bannedList);
    let updatedUsage = null;
    if (!quota.usingUserKey && !quota.isAdmin && quota.userDoc && req.idToken) {
      try {
        updatedUsage = await recordJobUsageWithToken(
          quota.userDoc,
          req.idToken,
          quota.isProActive,
          quota.todayDhaka,
          quota.shouldResetDay
        );
      } catch (usageErr) {
        console.error("Usage update error:", usageErr);
      }
    }
    res.json({
      metadata,
      model: GEMINI_MODEL,
      quota: updatedUsage ? {
        dailyUsageDate: updatedUsage.dailyUsageDate,
        dailyUsageCount: updatedUsage.dailyUsageCount,
        totalJobsCompleted: updatedUsage.totalJobsCompleted,
        limit: DAILY_FREE_LIMIT,
        unlimited: quota.isAdmin || quota.isProActive || quota.usingUserKey
      } : null
    });
  } catch (err) {
    const { status, code, message } = formatGeminiErrorMessage(err, Boolean(userKey));
    res.status(status).json({ code, message });
  }
});
app.post("/api/ai/metadata-batch", requireAuth, async (req, res) => {
  const userKey = readUserApiKey(req);
  try {
    const quota = await enforceQuotaOrReject(req, res, userKey);
    if (!quota.allowed) return;
    const body = req.body;
    const rawItems = Array.isArray(body.items) ? body.items.slice(0, MAX_BATCH_SIZE) : [];
    if (rawItems.length === 0) {
      res.status(400).json({ code: "EMPTY_BATCH", message: "\u0995\u09CB\u09A8\u09CB \u09AB\u09BE\u0987\u09B2 \u09AA\u09BE\u09A0\u09BE\u09A8\u09CB \u09B9\u09DF\u09A8\u09BF\u0964" });
      return;
    }
    if (!quota.usingUserKey && !quota.isAdmin && !quota.isProActive && rawItems.length > 1) {
      res.status(400).json({
        code: "FREE_BATCH_LIMIT",
        message: "\u09AB\u09CD\u09B0\u09BF \u09AA\u09CD\u09B2\u09CD\u09AF\u09BE\u09A8\u09C7 \u098F\u0995\u09AC\u09BE\u09B0\u09C7 \u09E7\u099F\u09BF \u09AB\u09BE\u0987\u09B2 \u09AA\u09CD\u09B0\u09B8\u09C7\u09B8 \u09B9\u09DF\u0964 \u09AB\u09BE\u09B8\u09CD\u099F \u09AC\u09CD\u09AF\u09BE\u099A\u09C7\u09B0 \u099C\u09A8\u09CD\u09AF \u09A8\u09BF\u099C\u09C7\u09B0 Google API Key \u09A6\u09BF\u09A8 \u0985\u09A5\u09AC\u09BE \u09AA\u09CD\u09B0\u09CB \u09A8\u09BF\u09A8\u0964"
      });
      return;
    }
    const maxTitleLength = Math.min(200, Math.max(40, Number(body.maxTitleLength) || 75));
    const keywordCount = Math.min(50, Math.max(15, Number(body.keywordCount) || 40));
    const styleHint = String(body.styleHint || "").trim().slice(0, 240);
    const bannedList = String(body.bannedKeywords || "").slice(0, 500).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    const normalizedInputs = rawItems.map((it, idx) => {
      const assetType = it.assetType === "vector" || it.assetType === "video" ? it.assetType : "photo";
      const hasImage = typeof it.imageBase64 === "string" && it.imageBase64.length > 100 && it.imageBase64.length < 4e6 && typeof it.mimeType === "string" && isAllowedImageMime(it.mimeType);
      return {
        index: idx,
        id: String(it.id || idx),
        filename: String(it.filename || `asset-${idx}`).slice(0, 180),
        assetType,
        hasImage,
        mimeType: hasImage ? it.mimeType : "",
        imageBase64: hasImage ? it.imageBase64 : ""
      };
    });
    const hasVideo = normalizedInputs.some((i) => i.assetType === "video");
    const hasNonVideo = normalizedInputs.some((i) => i.assetType !== "video");
    const shutterstockCategoryRule = hasVideo && !hasNonVideo ? `shutterstockCategory & shutterstockSecondaryCategory from [${SHUTTERSTOCK_VIDEO_CATEGORIES.join(", ")}].` : hasVideo && hasNonVideo ? `For type=video pick shutterstockCategory & shutterstockSecondaryCategory ONLY from [${SHUTTERSTOCK_VIDEO_CATEGORIES.join(", ")}]. For photo/vector pick from [${SHUTTERSTOCK_CATEGORIES.join(", ")}].` : `shutterstockCategory & shutterstockSecondaryCategory from [${SHUTTERSTOCK_CATEGORIES.join(", ")}].`;
    const remainingKwCount = Math.max(10, keywordCount - 5);
    const contentParts = [
      {
        type: "text",
        text: [
          `You are a senior Adobe Stock, Shutterstock & Freepik SEO Reviewer. Analyze ALL ${normalizedInputs.length} assets below INDEPENDENTLY and return a JSON array with EXACTLY ${normalizedInputs.length} objects matching "index" 0..${normalizedInputs.length - 1}.`,
          "ISOLATION RULE: NEVER copy or bleed titles or keywords from one asset index into another asset index.",
          "GROUNDING RULE: For every asset with an image/video frame, describe ONLY what is visibly present in THAT specific image/frame. Do NOT guess brands, celebrities, exact cities/countries (unless unmistakable landmarks/flags), unseen actions, or fake details.",
          styleHint ? `Creator context hint (use only where visually true): ${styleHint}` : "",
          bannedList.length ? `Strictly exclude these banned terms: ${bannedList.join(", ")}` : "",
          `TITLE RULES: Natural literal English sentence describing visible subject + action/detail + setting. <= ${maxTitleLength} chars. No keyword stuffing, no trailing dot, no 4K/HD/free/royalty-free/stock/brands.`,
          `DESCRIPTION RULES: Clear factual English sentence (90-175 chars) matching that asset.`,
          `TOP 5 KEYWORDS ("topKeywords"): EXACTLY 5 concrete, highest-value lowercase English terms (1-2 words) strictly matching THAT asset's primary subject, action/trait, key visible object, setting, and specific topic. NEVER waste slots 1-5 on generic fillers (background, concept, design, modern, color, colorful, beautiful, nice, image, photo, stock, template, wallpaper, view, shot) unless literally no concrete subject exists.`,
          `REMAINING KEYWORDS ("keywords"): ${remainingKwCount} ADDITIONAL unique lowercase English terms (no singular/plural echoes of topKeywords, no spam, no 4k/hd/free/extensions/brands). Match the asset medium: no "vector/eps/clipart" on photo, no "photo/dslr" on vector, no "vector/photo/4k/mp4" on video.`,
          `CATEGORIES: adobeCategoryId 1-21. ${shutterstockCategoryRule} freepikCategory from [${FREEPIK_CATEGORIES.join(", ")}].`
        ].filter(Boolean).join("\n")
      }
    ];
    for (const item of normalizedInputs) {
      const cleanName = item.filename.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_.\-]+/g, " ").trim();
      const hintLine = item.hasImage || isMeaninglessFilename(item.filename) ? `ASSET index=${item.index} type=${item.assetType}${item.hasImage ? " (analyze attached pixels ONLY, ignore filename)" : ""}` : `ASSET index=${item.index} type=${item.assetType} filename_hint="${cleanName}"`;
      contentParts.push({
        type: "text",
        text: hintLine
      });
      if (item.hasImage) {
        contentParts.push({
          type: "image",
          mime_type: item.mimeType,
          data: item.imageBase64
        });
      }
    }
    const ai = getGeminiClientForKey(userKey);
    const interaction = await callGeminiWithRetry(
      () => ai.interactions.create({
        model: GEMINI_MODEL,
        input: contentParts,
        store: false,
        generation_config: { temperature: 0.2 },
        system_instruction: "Output ONLY a JSON array matching every asset index in order. Strictly isolate each asset \u2014 zero cross-image leakage, zero hallucinations, zero spam. Select the 5 most exact visible-content keywords in topKeywords for every single asset.",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "array",
            items: {
              type: "object",
              properties: {
                index: { type: "integer" },
                title: { type: "string" },
                description: { type: "string" },
                topKeywords: {
                  type: "array",
                  items: { type: "string" },
                  description: "Exactly 5 highest-priority concrete English keywords strictly matching this asset index."
                },
                keywords: {
                  type: "array",
                  items: { type: "string" },
                  description: "Additional unique relevant English keywords ordered by relevance."
                },
                adobeCategoryId: { type: "integer" },
                shutterstockCategory: { type: "string" },
                shutterstockSecondaryCategory: { type: "string" },
                freepikCategory: { type: "string" },
                isIllustration: { type: "boolean" }
              },
              required: [
                "index",
                "title",
                "description",
                "topKeywords",
                "keywords",
                "adobeCategoryId",
                "shutterstockCategory",
                "freepikCategory",
                "isIllustration"
              ]
            }
          }
        }
      })
    );
    const rawText = interaction.output_text?.trim() || "[]";
    const parsedList = parseJsonSafe(rawText);
    if (!Array.isArray(parsedList) || parsedList.length === 0) {
      throw new Error("Batch AI returned empty array");
    }
    const results = normalizedInputs.map((inp) => {
      const match = parsedList.find((r) => Math.round(Number(r.index)) === inp.index) ?? parsedList[inp.index];
      if (!match) {
        return { id: inp.id, ok: false, message: "\u098F\u0987 \u09AB\u09BE\u0987\u09B2\u09C7\u09B0 \u0989\u09A4\u09CD\u09A4\u09B0 \u0986\u09B8\u09C7\u09A8\u09BF\u0964" };
      }
      return {
        id: inp.id,
        ok: true,
        metadata: normalizeMetadata(match, inp.assetType, maxTitleLength, keywordCount, bannedList)
      };
    });
    let updatedUsage = null;
    if (!quota.usingUserKey && !quota.isAdmin && quota.userDoc && req.idToken) {
      try {
        updatedUsage = await recordJobUsageWithToken(
          quota.userDoc,
          req.idToken,
          quota.isProActive,
          quota.todayDhaka,
          quota.shouldResetDay
        );
      } catch (usageErr) {
        console.error("Usage update error:", usageErr);
      }
    }
    res.json({
      results,
      model: GEMINI_MODEL,
      quota: updatedUsage ? {
        dailyUsageDate: updatedUsage.dailyUsageDate,
        dailyUsageCount: updatedUsage.dailyUsageCount,
        totalJobsCompleted: updatedUsage.totalJobsCompleted,
        limit: DAILY_FREE_LIMIT,
        unlimited: quota.isAdmin || quota.isProActive || quota.usingUserKey
      } : null
    });
  } catch (err) {
    const { status, code, message } = formatGeminiErrorMessage(err, Boolean(userKey));
    res.status(status).json({ code, message });
  }
});
app.post("/api/ai/prompt", requireAuth, async (req, res) => {
  const userKey = readUserApiKey(req);
  try {
    const quota = await enforceQuotaOrReject(req, res, userKey);
    if (!quota.allowed) return;
    const body = req.body;
    if (typeof body.imageBase64 !== "string" || body.imageBase64.length < 100 || body.imageBase64.length > 1e7 || typeof body.mimeType !== "string" || !isAllowedImageMime(body.mimeType)) {
      res.status(400).json({
        code: "INVALID_IMAGE",
        message: "\u09B8\u09A0\u09BF\u0995 JPG, PNG \u0985\u09A5\u09AC\u09BE WebP \u0987\u09AE\u09C7\u099C \u0986\u09AA\u09B2\u09CB\u09A1 \u0995\u09B0\u09C1\u09A8\u0964"
      });
      return;
    }
    const aspectRatio = String(body.aspectRatio || "auto").slice(0, 16);
    const detailLevel = body.detailLevel === "concise" || body.detailLevel === "vector" ? body.detailLevel : "detailed";
    const styleGuidance = detailLevel === "vector" ? "Focus on flat vector illustration styling, clean shapes, solid colors, isolated composition, commercial icon/graphic feel." : detailLevel === "concise" ? "Keep both prompts crisp, focused, and concise (25-45 words each)." : "Write rich, commercial, high-detail prompts covering subject, action, lighting, color palette, lens/composition, mood, and texture.";
    const arInstruction = aspectRatio !== "auto" ? `Target aspect ratio hint: ${aspectRatio}.` : "";
    const ai = getGeminiClientForKey(userKey);
    const interaction = await callGeminiWithRetry(
      () => ai.interactions.create({
        model: GEMINI_MODEL,
        input: [
          {
            type: "image",
            mime_type: body.mimeType,
            data: body.imageBase64
          },
          {
            type: "text",
            text: `Reverse-engineer this image into two clean, ready-to-paste commercial AI image generation prompts:
- "googleFlow": optimized for Google Flow / Imagen 3.
- "adobeFirefly": optimized for Adobe Firefly commercial stock generation (avoid brand names and celebrity names).
${styleGuidance}
${arInstruction}`
          }
        ],
        store: false,
        system_instruction: "You are an expert prompt engineer who accurately reverse-engineers visual assets for commercial stock generation.",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              googleFlow: { type: "string" },
              adobeFirefly: { type: "string" }
            },
            required: ["googleFlow", "adobeFirefly"]
          }
        }
      })
    );
    const rawText = interaction.output_text?.trim() || "";
    const parsed = parseJsonSafe(rawText);
    let updatedUsage = null;
    if (!quota.usingUserKey && !quota.isAdmin && quota.userDoc && req.idToken) {
      try {
        updatedUsage = await recordJobUsageWithToken(
          quota.userDoc,
          req.idToken,
          quota.isProActive,
          quota.todayDhaka,
          quota.shouldResetDay
        );
      } catch (usageErr) {
        console.error("Usage update error:", usageErr);
      }
    }
    res.json({
      prompts: {
        googleFlow: String(parsed.googleFlow || "").trim(),
        adobeFirefly: String(parsed.adobeFirefly || "").trim()
      },
      quota: updatedUsage ? {
        dailyUsageDate: updatedUsage.dailyUsageDate,
        dailyUsageCount: updatedUsage.dailyUsageCount,
        totalJobsCompleted: updatedUsage.totalJobsCompleted,
        limit: DAILY_FREE_LIMIT,
        unlimited: quota.isAdmin || quota.isProActive || quota.usingUserKey
      } : null
    });
  } catch (err) {
    const { status, code, message } = formatGeminiErrorMessage(err, Boolean(userKey));
    res.status(status).json({ code, message });
  }
});
app.post("/api/ai/motion-scene", requireAuth, async (req, res) => {
  const userKey = readUserApiKey(req);
  try {
    const quota = await enforceQuotaOrReject(req, res, userKey, "video");
    if (!quota.allowed) return;
    const body = req.body || {};
    const mode = body.mode === "image" ? "image" : "text";
    const visualMatch = body.visualMatch === "exact" ? "exact" : "remix";
    const motionStyle = body.motionStyle === "smooth" || body.motionStyle === "pulse" || body.motionStyle === "parallax" || body.motionStyle === "ambient" ? body.motionStyle : "auto";
    const archetypePreference = typeof body.archetypePreference === "string" && ALL_MOTION_ARCHETYPES.includes(body.archetypePreference) ? body.archetypePreference : null;
    const heroSubjectPreference = typeof body.heroSubjectPreference === "string" && ALL_HERO_SUBJECTS.includes(body.heroSubjectPreference) ? body.heroSubjectPreference : null;
    const requestedCopySpace = body.copySpaceSide === "left" || body.copySpaceSide === "right" || body.copySpaceSide === "center" || body.copySpaceSide === "none" ? body.copySpaceSide : null;
    const avoidArchetypes = Array.isArray(body.avoidArchetypes) ? body.avoidArchetypes.filter((a) => typeof a === "string").slice(0, 6) : [];
    const recentTitles = Array.isArray(body.recentTitles) ? body.recentTitles.filter((t) => typeof t === "string").slice(0, 6) : [];
    const creativeSeed = Math.abs(Math.floor(Number(body.nonce) || Math.floor(Math.random() * 89999) + 1e3)) || 4242;
    const prompt = String(body.prompt || "").trim().slice(0, 600);
    const notes = String(body.notes || "").trim().slice(0, 300);
    const variationHint = String(body.variationHint || "").trim().slice(0, 120);
    const hasImage = typeof body.imageBase64 === "string" && body.imageBase64.length > 100 && body.imageBase64.length < 1e7 && typeof body.mimeType === "string" && isAllowedImageMime(body.mimeType);
    if (mode === "image" && !hasImage) {
      res.status(400).json({
        code: "INVALID_IMAGE",
        message: "\u09B8\u09A0\u09BF\u0995 JPG, PNG \u0985\u09A5\u09AC\u09BE WebP \u09B0\u09C7\u09AB\u09BE\u09B0\u09C7\u09A8\u09CD\u09B8 \u0987\u09AE\u09C7\u099C \u0986\u09AA\u09B2\u09CB\u09A1 \u0995\u09B0\u09C1\u09A8\u0964"
      });
      return;
    }
    if (mode === "text" && !prompt) {
      res.status(400).json({
        code: "EMPTY_PROMPT",
        message: "\u09AE\u09CB\u09B6\u09A8 \u09AD\u09BF\u09A1\u09BF\u0993 \u09A4\u09C8\u09B0\u09BF\u09B0 \u099C\u09A8\u09CD\u09AF \u098F\u0995\u099F\u09BF \u099B\u09CB\u099F \u09AA\u09CD\u09B0\u09AE\u09CD\u09AA\u099F \u09B2\u09BF\u0996\u09C1\u09A8\u0964"
      });
      return;
    }
    const instructionLines = [
      "You are a senior 4K commercial stock motion-graphics director. Your #1 priority is ~90% literal fidelity to the user prompt (exact colors, exact subject, mood, and composition) while keeping every video unique for Adobe Stock / Shutterstock (zero Similar Content rejections).",
      `1. Pick EXACTLY ONE hero background "archetype" from: ${ALL_MOTION_ARCHETYPES.join(", ")}.`,
      archetypePreference ? `REQUIRED archetype (user chose it): "${archetypePreference}".` : avoidArchetypes.length > 0 ? `DIVERSITY RULE: Avoid repeating (${avoidArchetypes.join(", ")}) unless the prompt explicitly asks for that exact style.` : "",
      `2. Pick EXACTLY ONE focal "heroSubject" from: ${ALL_HERO_SUBJECTS.join(", ")}. Use "none" for pure abstract/landscape/tunnel/rain scenes; use a concrete focal subject (e.g. crescent_lantern for Ramadan/Eid, heart_pulse for medical/heartbeat/love, globe_wireframe for earth/global/news, clock_gears for time/countdown/mechanical, soundwave_eq for music/audio/podcast, christmas_tree for Xmas/holiday, lotus_flower for floral/zen, sunburst_rays for promo/sale, radar_hud for scanner/tactical) whenever the prompt mentions one.`,
      heroSubjectPreference ? `REQUIRED heroSubject (user chose it): "${heroSubjectPreference}".` : "",
      requestedCopySpace ? `REQUIRED copySpaceSide (user chose it): "${requestedCopySpace}". Place focalX around 71 if left, 29 if right, 50 otherwise.` : 'Set copySpaceSide to "left", "right", "center", or "none" depending on prompt instructions (default "none").',
      recentTitles.length > 0 ? `ANTI-SIMILAR RULE: Do NOT reuse similar titles, palettes, or angles from: ${recentTitles.join(" | ")}.` : "",
      `Creative uniqueness seed: ${creativeSeed}. Vary backgroundAngleDeg, polygonSides (3-12), directionAngleDeg, focalX (20-80), focalY (30-70), and focalScale (0.7-1.35).`,
      "COLOR FIDELITY RULE: Extract the EXACT colors named in the prompt (e.g., if user asks for emerald green & gold, red & black, pastel pink, navy & cyan, white minimalist \u2014 palette MUST faithfully reflect those exact colors!).",
      'MATCH REPORT: Return "promptMatchScore" (integer 75..98 honestly estimating visual alignment with the prompt) and "matchedElements" (array of 3-5 short tags listing what the scene literally matches, e.g. ["Golden Palette","Crescent Moon","Hanging Lantern","Left Copy Space"]).',
      mode === "image" ? visualMatch === "exact" ? 'EXACT MATCH mode: The user reference photo is rendered behind your overlays with gentle camera Ken Burns drift. Extract its dominant hex palette and output ONLY subtle complementary ambient overlays (particles, lightRays). Set heroSubject to "none".' : "CREATIVE REMIX mode: Closely analyze the reference image subject & colors and pick the MOST visually faithful archetype, heroSubject, and matching palette." : `TEXT TO MOTION mode: Design a stunning 4K commercial motion loop faithfully depicting: "${prompt}".`,
      "Archetype guide: landscape (mountains/sunset/valley/desert), tunnel (zooming 3D polygon portal), rain (falling rain/matrix/meteors), mandala (rotating sacred lotus geometry), dna (3D double helix/medical), ocean (underwater caustics/bubbles), aurora (northern lights curtains + stars), matrix_grid (3D synthwave grid + network), fireworks (celebratory night bursts), leaves_petals (tumbling petals/autumn leaves), geometric (floating 3D glass shards/triangles), liquid_silk (luxury gold silk waves/bokeh).",
      `Motion style: ${motionStyle}.`,
      notes ? `Extra motion notes: ${notes}.` : "",
      variationHint ? `Variation direction: ${variationHint}.` : "",
      "All colors MUST be valid #RRGGBB hex strings. Keep particle counts 20-70. Output concise title (<=50 chars) and 1-sentence visual description."
    ].filter(Boolean);
    const inputContent = hasImage ? [
      {
        type: "image",
        mime_type: body.mimeType,
        data: body.imageBase64
      },
      { type: "text", text: instructionLines.join("\n") }
    ] : instructionLines.join("\n");
    const ai = getGeminiClientForKey(userKey);
    const interaction = await callGeminiWithRetry(
      () => ai.interactions.create({
        model: GEMINI_MODEL,
        input: inputContent,
        store: false,
        generation_config: { temperature: 1 },
        system_instruction: "Output ONLY valid JSON. Make every single scene visually distinct in archetype, color palette, angle, and geometry from previous scenes.",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string" },
              description: { type: "string" },
              archetype: { type: "string" },
              heroSubject: { type: "string" },
              focalX: { type: "number" },
              focalY: { type: "number" },
              focalScale: { type: "number" },
              copySpaceSide: { type: "string" },
              promptMatchScore: { type: "integer" },
              matchedElements: { type: "array", items: { type: "string" } },
              seed: { type: "integer" },
              polygonSides: { type: "integer" },
              directionAngleDeg: { type: "number" },
              style: { type: "string" },
              palette: { type: "array", items: { type: "string" } },
              backgroundAngleDeg: { type: "number" },
              vignetteOpacity: { type: "number" },
              filmGrain: { type: "number" },
              cameraZoom: { type: "number" },
              cameraPanX: { type: "number" },
              cameraPanY: { type: "number" },
              orb: {
                type: "object",
                nullable: true,
                properties: {
                  color: { type: "string" },
                  glowColor: { type: "string" },
                  x: { type: "number" },
                  y: { type: "number" },
                  radiusPercent: { type: "number" },
                  pulseAmount: { type: "number" },
                  driftX: { type: "number" },
                  driftY: { type: "number" },
                  opacity: { type: "number" }
                }
              },
              stars: {
                type: "object",
                nullable: true,
                properties: {
                  color: { type: "string" },
                  count: { type: "integer" },
                  opacity: { type: "number" },
                  flareCount: { type: "integer" },
                  seed: { type: "integer" }
                }
              },
              constellation: {
                type: "object",
                nullable: true,
                properties: {
                  color: { type: "string" },
                  lineColor: { type: "string" },
                  count: { type: "integer" },
                  connectDistPercent: { type: "number" },
                  opacity: { type: "number" },
                  seed: { type: "integer" }
                }
              },
              lightRays: {
                type: "object",
                nullable: true,
                properties: {
                  color: { type: "string" },
                  opacity: { type: "number" },
                  count: { type: "integer" },
                  originX: { type: "number" },
                  originY: { type: "number" },
                  spreadDeg: { type: "number" },
                  angleDeg: { type: "number" },
                  swayDeg: { type: "number" },
                  widthRatio: { type: "number" }
                }
              },
              grid: {
                type: "object",
                nullable: true,
                properties: {
                  color: { type: "string" },
                  opacity: { type: "number" },
                  horizonY: { type: "number" },
                  perspective: { type: "boolean" },
                  spacing: { type: "number" }
                }
              },
              speedBurst: {
                type: "object",
                nullable: true,
                properties: {
                  color: { type: "string" },
                  count: { type: "integer" },
                  centerX: { type: "number" },
                  centerY: { type: "number" },
                  opacity: { type: "number" },
                  thickness: { type: "number" },
                  seed: { type: "integer" }
                }
              },
              meshBlobs: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    color: { type: "string" },
                    x: { type: "number" },
                    y: { type: "number" },
                    radiusPercent: { type: "number" },
                    opacity: { type: "number" },
                    orbitX: { type: "number" },
                    orbitY: { type: "number" },
                    phase: { type: "number" },
                    cycles: { type: "integer" }
                  }
                }
              },
              clouds: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    color: { type: "string" },
                    yPercent: { type: "number" },
                    count: { type: "integer" },
                    scale: { type: "number" },
                    opacity: { type: "number" },
                    driftCycles: { type: "integer" },
                    seed: { type: "integer" }
                  }
                }
              },
              rings: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    color: { type: "string" },
                    x: { type: "number" },
                    y: { type: "number" },
                    count: { type: "integer" },
                    baseRadiusPercent: { type: "number" },
                    spacingPercent: { type: "number" },
                    thickness: { type: "number" },
                    opacity: { type: "number" },
                    arcDegrees: { type: "number" },
                    pulseAmount: { type: "number" },
                    rotationCycles: { type: "integer" }
                  }
                }
              },
              mountains: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    color: { type: "string" },
                    yPercent: { type: "number" },
                    heightPercent: { type: "number" },
                    peaks: { type: "integer" },
                    seed: { type: "integer" },
                    driftX: { type: "number" },
                    trees: { type: "boolean" }
                  }
                }
              },
              waves: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    color: { type: "string" },
                    opacity: { type: "number" },
                    yPercent: { type: "number" },
                    amplitude: { type: "number" },
                    frequency: { type: "number" },
                    phase: { type: "number" },
                    cycles: { type: "integer" },
                    fillToBottom: { type: "boolean" },
                    strokeWidth: { type: "number" }
                  }
                }
              },
              ribbons: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    colorA: { type: "string" },
                    colorB: { type: "string" },
                    opacity: { type: "number" },
                    yPercent: { type: "number" },
                    amplitude: { type: "number" },
                    thickness: { type: "number" },
                    frequency: { type: "number" },
                    phase: { type: "number" },
                    glow: { type: "boolean" }
                  }
                }
              },
              particles: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    kind: { type: "string" },
                    color: { type: "string" },
                    count: { type: "integer" },
                    minSize: { type: "number" },
                    maxSize: { type: "number" },
                    opacity: { type: "number" },
                    driftX: { type: "integer" },
                    driftY: { type: "integer" },
                    seed: { type: "integer" }
                  }
                }
              }
            },
            required: ["title", "description", "archetype", "palette"]
          }
        }
      })
    );
    const rawText = interaction.output_text?.trim() || "{}";
    const parsed = parseJsonSafe(rawText);
    const normalizedInput = {
      ...parsed,
      seed: creativeSeed,
      ...archetypePreference ? { archetype: archetypePreference } : {},
      ...heroSubjectPreference ? { heroSubject: heroSubjectPreference } : {},
      ...requestedCopySpace ? { copySpaceSide: requestedCopySpace } : {},
      ...mode === "image" && visualMatch === "exact" ? { heroSubject: "none" } : {}
    };
    const scene = enrichMotionSceneFromPrompt(
      sanitizeMotionScene(normalizedInput, motionStyle),
      archetypePreference ? "" : prompt,
      mode === "image" && visualMatch === "exact"
    );
    let updatedUsage = null;
    if (!quota.usingUserKey && !quota.isAdmin && quota.userDoc && req.idToken) {
      try {
        updatedUsage = await recordVideoUsageWithToken(
          quota.userDoc,
          req.idToken,
          quota.isProActive,
          quota.currentMonthDhaka,
          quota.shouldResetMonth
        );
      } catch (usageErr) {
        console.error("Video usage update error:", usageErr);
      }
    }
    res.json({
      ok: true,
      scene,
      quota: updatedUsage ? {
        dailyUsageDate: updatedUsage.dailyUsageDate,
        dailyUsageCount: updatedUsage.dailyUsageCount,
        monthlyVideoMonth: updatedUsage.monthlyVideoMonth,
        monthlyVideoCount: updatedUsage.monthlyVideoCount,
        monthlyVideoLimit: MONTHLY_FREE_VIDEO_LIMIT,
        totalJobsCompleted: updatedUsage.totalJobsCompleted,
        limit: DAILY_FREE_LIMIT,
        unlimited: quota.isAdmin || quota.isProActive || quota.usingUserKey
      } : null
    });
  } catch (err) {
    const { status, code, message } = formatGeminiErrorMessage(err, Boolean(userKey));
    res.status(status).json({ code, message });
  }
});
app.post("/api/ai/trending-niches", requireAuth, async (req, res) => {
  const userKey = readUserApiKey(req);
  try {
    const body = req.body || {};
    const windowDays = parseTrendWindow(body.windowDays);
    const assetFilter = parseTrendAssetFilter(body.assetFilter);
    const focusTopic = String(body.focusTopic || "").replace(/\s+/g, " ").trim().slice(0, 100);
    const forceRefresh = Boolean(body.forceRefresh);
    const todayDhaka = getTodayDhaka();
    const startDate = getWindowStartDateIso(todayDhaka, windowDays);
    const cacheKey = `${todayDhaka}|${windowDays}|${assetFilter}|${focusTopic.toLowerCase()}`;
    const cached = trendAnalysisCache.get(cacheKey);
    if (!forceRefresh && cached && cached.expiresAtMs > Date.now()) {
      res.json({
        ...cached.payload,
        cached: true,
        quota: null
      });
      return;
    }
    const quota = await enforceQuotaOrReject(req, res, userKey);
    if (!quota.allowed) return;
    const assetFocusLine = assetFilter === "all" ? "Cover the full microstock market across Photo, Vector/Illustration, and Stock Video." : `Focus strongly on microstock demand for ${assetFilter.toUpperCase()} assets.`;
    const refreshNonce = forceRefresh ? Date.now() % 1e4 : 0;
    const promptText = [
      `Date: ${todayDhaka}. Analyze global microstock market trends (Adobe Stock, Shutterstock, Freepik, iStock, Vecteezy) for the recent ${windowDays}-day window (${startDate} to ${todayDhaka}), accounting for exact seasonal demand, upcoming global holidays, commercial ad campaigns, business/tech themes, and underserved evergreen niches.`,
      assetFocusLine,
      focusTopic ? `Special focus topic: "${focusTopic}". Keep every niche directly relevant to this topic.` : "",
      forceRefresh ? `Refresh angle seed: ${refreshNonce} \u2014 highlight fresh underserved opportunities.` : "",
      `Return 10 distinct, high-commercial-value trending niches. Keep marketSummary (1-2 short Bengali sentences), nameBn (3-6 Bengali words), and marketSignal (1 short Bengali sentence) crisp and accurate.`
    ].filter(Boolean).join("\n");
    const ai = getGeminiClientForKey(userKey);
    const interaction = await callGeminiWithRetry(
      () => ai.interactions.create({
        model: GEMINI_MODEL,
        input: promptText,
        store: false,
        generation_config: {
          thinking_level: "minimal",
          temperature: forceRefresh ? 0.65 : 0.4
        },
        system_instruction: "You are a senior Microstock Market Research Analyst for Adobe Stock, Shutterstock, and Freepik. Return strictly valid JSON with accurate, high-demand commercial niches tailored to the exact date and time window.",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              marketSummary: { type: "string" },
              niches: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    name: { type: "string" },
                    nameBn: { type: "string" },
                    category: { type: "string" },
                    demandLevel: { type: "string" },
                    competitionLevel: { type: "string" },
                    bestAssetTypes: { type: "array", items: { type: "string" } },
                    marketSignal: { type: "string" },
                    keywords: { type: "array", items: { type: "string" } }
                  },
                  required: [
                    "name",
                    "nameBn",
                    "category",
                    "demandLevel",
                    "competitionLevel",
                    "bestAssetTypes",
                    "marketSignal",
                    "keywords"
                  ]
                }
              }
            },
            required: ["marketSummary", "niches"]
          }
        }
      }),
      { timeoutMs: 2e4, maxAttempts: 2 }
    );
    const rawText = interaction.output_text?.trim() || "";
    if (!rawText) throw new Error("Empty trend response from AI model");
    const jsonBlock = extractJsonBlockFromText(rawText);
    const parsed = parseJsonSafe(jsonBlock);
    const niches = sanitizeTrendingNiches(parsed.niches, 12);
    if (niches.length === 0) {
      throw new Error("Could not parse trending niches from AI response");
    }
    const marketSummary = String(parsed.marketSummary || "").replace(/\s+/g, " ").trim().slice(0, 320);
    const payload = {
      windowDays,
      assetFilter,
      focusTopic,
      analyzedAt: (/* @__PURE__ */ new Date()).toISOString(),
      marketSummary,
      niches,
      sources: [],
      model: GEMINI_MODEL
    };
    trendAnalysisCache.set(cacheKey, {
      expiresAtMs: Date.now() + TREND_CACHE_TTL_MS,
      payload
    });
    if (trendAnalysisCache.size > 40) {
      const oldestKey = trendAnalysisCache.keys().next().value;
      if (oldestKey) trendAnalysisCache.delete(oldestKey);
    }
    let updatedUsage = null;
    if (!quota.usingUserKey && !quota.isAdmin && quota.userDoc && req.idToken) {
      try {
        updatedUsage = await recordJobUsageWithToken(
          quota.userDoc,
          req.idToken,
          quota.isProActive,
          quota.todayDhaka,
          quota.shouldResetDay
        );
      } catch (usageErr) {
        console.error("Usage update error:", usageErr);
      }
    }
    res.json({
      ...payload,
      cached: false,
      quota: updatedUsage ? {
        dailyUsageDate: updatedUsage.dailyUsageDate,
        dailyUsageCount: updatedUsage.dailyUsageCount,
        totalJobsCompleted: updatedUsage.totalJobsCompleted,
        limit: DAILY_FREE_LIMIT,
        unlimited: quota.isAdmin || quota.isProActive || quota.usingUserKey
      } : null
    });
  } catch (err) {
    const { status, code, message } = formatGeminiErrorMessage(err, Boolean(userKey));
    res.status(status).json({ code, message });
  }
});
app.post("/api/ai/niche-prompts", requireAuth, async (req, res) => {
  const userKey = readUserApiKey(req);
  try {
    const quota = await enforceQuotaOrReject(req, res, userKey);
    if (!quota.allowed) return;
    const body = req.body || {};
    const nicheName = String(body.nicheName || "").replace(/\s+/g, " ").trim().slice(0, 120);
    if (nicheName.length < 3) {
      res.status(400).json({
        code: "INVALID_NICHE",
        message: "\u09B8\u09A0\u09BF\u0995 \u098F\u0995\u099F\u09BF \u099F\u09CD\u09B0\u09C7\u09A8\u09CD\u09A1\u09BF\u0982 \u09A8\u09BF\u09B8 \u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09A8 \u0995\u09B0\u09C1\u09A8\u0964"
      });
      return;
    }
    const nicheCategory = String(body.nicheCategory || "").trim().slice(0, 50);
    const marketSignal = String(body.marketSignal || "").trim().slice(0, 260);
    const assetType = parseNicheAssetType(body.assetType);
    const windowDays = parseTrendWindow(body.windowDays);
    const keywords = Array.isArray(body.keywords) ? body.keywords.map((k) => String(k || "").trim()).filter(Boolean).slice(0, 8) : [];
    const previousTitles = Array.isArray(body.previousTitles) ? body.previousTitles.map((t) => String(t || "").trim().slice(0, 80)).filter(Boolean).slice(0, 15) : [];
    const variationNonce = Math.abs(Math.floor(Number(body.variationNonce) || Date.now())) % 99999;
    const mediumGuidance = assetType === "vector" ? "All 5 prompts must describe clean commercial VECTOR/FLAT/ISOMETRIC illustrations with crisp shapes, balanced color palettes, scalable geometry, zero garbled text, and clear copy space options." : assetType === "video" ? "All 5 prompts must describe smooth, slow, loop-friendly commercial STOCK VIDEO shots including camera movement (slow dolly, gentle pan, aerial glide, macro rack focus), subtle real motion, clean lighting, and buyer copy space." : "All 5 prompts must describe authentic, high-commercial-value PHOTOGRAPHY scenes with realistic natural lighting, exact camera framing/lens feel, authentic textures, diverse styling, zero AI-plastic look, and buyer copy space.";
    const promptText = [
      `Create EXACTLY 5 completely distinct, ready-to-paste commercial microstock generation prompts for this trending niche (last ${windowDays} days):`,
      `Niche: "${nicheName}"`,
      nicheCategory ? `Category: ${nicheCategory}` : "",
      marketSignal ? `Market trend context: ${marketSignal}` : "",
      keywords.length ? `Target keywords: ${keywords.join(", ")}` : "",
      `Asset medium: ${assetType.toUpperCase()}`,
      mediumGuidance,
      previousTitles.length ? `UNIQUENESS: Do NOT repeat or closely resemble any of these previous concepts: ${previousTitles.join(" | ")}` : "",
      `Variation seed: ${variationNonce}`,
      `RULES FOR ALL 5 PROMPTS:`,
      `- Each prompt must have a DIFFERENT camera angle/perspective, subject arrangement, lighting mood, color harmony, and commercial use-case so a contributor never gets a "Similar Content" rejection on Adobe Stock or Shutterstock.`,
      `- Strictly ZERO trademarked brand names, logos, celebrity names, copyrighted characters, watermarks, or gibberish text inside the scene.`,
      `- Include concrete subject, environment, lighting, composition/copy space, and quality cues suitable for Google Flow / Adobe Firefly / Imagen / Veo.`,
      `- Keep each prompt 28-48 crisp English words.`,
      `- "title": short English concept label (3-5 words).`,
      `- "styleNote": brief framing/lighting note.`,
      `- "aspectRatio": one of "16:9", "3:2", "4:3", "1:1", "4:5", "9:16".`
    ].filter(Boolean).join("\n");
    const ai = getGeminiClientForKey(userKey);
    const interaction = await callGeminiWithRetry(
      () => ai.interactions.create({
        model: GEMINI_MODEL,
        input: promptText,
        store: false,
        generation_config: { temperature: 0.85, thinking_level: "minimal" },
        system_instruction: "Output 5 distinct, brand-safe commercial microstock prompts as valid JSON.",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              prompts: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    title: { type: "string" },
                    prompt: { type: "string" },
                    styleNote: { type: "string" },
                    aspectRatio: { type: "string" },
                    assetType: { type: "string" }
                  },
                  required: ["title", "prompt", "styleNote", "aspectRatio"]
                }
              }
            },
            required: ["prompts"]
          }
        }
      }),
      { timeoutMs: 16e3, maxAttempts: 2 }
    );
    const rawText = interaction.output_text?.trim() || "";
    if (!rawText) throw new Error("Empty niche prompts response from AI model");
    const parsed = parseJsonSafe(rawText);
    const prompts = sanitizeNichePrompts(parsed.prompts, assetType, 5);
    if (prompts.length === 0) {
      throw new Error("Could not generate valid prompts for this niche");
    }
    let updatedUsage = null;
    if (!quota.usingUserKey && !quota.isAdmin && quota.userDoc && req.idToken) {
      try {
        updatedUsage = await recordJobUsageWithToken(
          quota.userDoc,
          req.idToken,
          quota.isProActive,
          quota.todayDhaka,
          quota.shouldResetDay
        );
      } catch (usageErr) {
        console.error("Usage update error:", usageErr);
      }
    }
    res.json({
      nicheName,
      assetType,
      prompts,
      model: GEMINI_MODEL,
      quota: updatedUsage ? {
        dailyUsageDate: updatedUsage.dailyUsageDate,
        dailyUsageCount: updatedUsage.dailyUsageCount,
        totalJobsCompleted: updatedUsage.totalJobsCompleted,
        limit: DAILY_FREE_LIMIT,
        unlimited: quota.isAdmin || quota.isProActive || quota.usingUserKey
      } : null
    });
  } catch (err) {
    const { status, code, message } = formatGeminiErrorMessage(err, Boolean(userKey));
    res.status(status).json({ code, message });
  }
});
app.post("/api/admin/invalidate-pro-cache", requireAuth, (req, res) => {
  if (!req.authUser || !isAdminUser(req.authUser)) {
    res.status(403).json({ code: "FORBIDDEN", message: "Admin access required." });
    return;
  }
  const uid = req.body?.uid;
  if (typeof uid !== "string" || !/^[A-Za-z0-9_-]{4,128}$/.test(uid)) {
    res.status(400).json({ code: "INVALID_UID", message: "Valid user uid is required." });
    return;
  }
  activeProCache.delete(uid);
  res.json({ ok: true });
});
var DEFAULT_APIFY_ACTOR_ID = "apimy~adobe-stock-scraper";
function extractApifyToken(req) {
  const headerVal = req.headers["x-apify-token"];
  const fromHeader = typeof headerVal === "string" ? headerVal.trim() : "";
  if (fromHeader) return fromHeader;
  return process.env.APIFY_API_TOKEN?.trim() || "";
}
function sanitizeActorId(raw) {
  const candidate = typeof raw === "string" ? raw.trim().replace("/", "~") : "";
  if (candidate && /^[a-zA-Z0-9._~-]{3,120}$/.test(candidate)) {
    return candidate;
  }
  return DEFAULT_APIFY_ACTOR_ID;
}
app.post("/api/adobe-tracker/apify-status", requireAuth, async (req, res) => {
  const token = extractApifyToken(req);
  if (!token) {
    res.json({ ok: true, configured: false, usingServerKey: false });
    return;
  }
  const headerProvided = typeof req.headers["x-apify-token"] === "string" && req.headers["x-apify-token"].trim().length > 0;
  try {
    const authHeaders = { Authorization: `Bearer ${token}` };
    const [meRes, limitsRes] = await Promise.all([
      fetch("https://api.apify.com/v2/users/me", { headers: authHeaders }),
      fetch("https://api.apify.com/v2/users/me/limits", { headers: authHeaders })
    ]);
    if (meRes.status === 401 || meRes.status === 403) {
      res.status(401).json({
        ok: false,
        configured: false,
        message: "Apify API Token \u099F\u09BF \u09B8\u09A0\u09BF\u0995 \u09A8\u09DF \u09AC\u09BE \u09AE\u09C7\u09DF\u09BE\u09A6 \u09B6\u09C7\u09B7 \u09B9\u09DF\u09C7\u099B\u09C7\u0964"
      });
      return;
    }
    const meJson = await meRes.json().catch(() => ({}));
    const limitsJson = await limitsRes.json().catch(() => ({}));
    const maxUsd = Number(limitsJson.data?.limits?.maxMonthlyUsageUsd ?? 0);
    const usedUsd = Number(limitsJson.data?.current?.monthlyUsageUsd ?? 0);
    const remainingUsd = Number.isFinite(maxUsd - usedUsd) ? Math.max(0, maxUsd - usedUsd) : null;
    res.json({
      ok: true,
      configured: true,
      usingServerKey: !headerProvided,
      username: meJson.data?.username || "",
      planName: meJson.data?.plan?.name || meJson.data?.plan?.id || "Apify",
      maxMonthlyUsageUsd: Number.isFinite(maxUsd) ? maxUsd : null,
      usedUsd: Number.isFinite(usedUsd) ? usedUsd : null,
      remainingUsd
    });
  } catch {
    res.status(502).json({
      ok: false,
      configured: true,
      message: "Apify \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7 \u09B8\u0982\u09AF\u09CB\u0997 \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964 \u098F\u0995\u099F\u09C1 \u09AA\u09B0 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964"
    });
  }
});
app.post("/api/adobe-tracker/search", requireAuth, async (req, res) => {
  const token = extractApifyToken(req);
  if (!token) {
    res.status(400).json({
      code: "APIFY_TOKEN_REQUIRED",
      message: '\u09B2\u09BE\u0987\u09AD \u09A1\u09BE\u0989\u09A8\u09B2\u09CB\u09A1 \u09B8\u0982\u0996\u09CD\u09AF\u09BE \u09A6\u09C7\u0996\u09A4\u09C7 \u0989\u09AA\u09B0\u09C7 "Apify API" \u09AC\u09BE\u099F\u09A8\u09C7 \u0995\u09CD\u09B2\u09BF\u0995 \u0995\u09B0\u09C7 \u0986\u09AA\u09A8\u09BE\u09B0 Apify API Token \u09AF\u09C1\u0995\u09CD\u09A4 \u0995\u09B0\u09C1\u09A8\u0964'
    });
    return;
  }
  const body = req.body || {};
  const rawQuery = typeof body.query === "string" ? body.query.trim() : "";
  const mode = body.mode === "creator" || body.mode === "asset" || body.mode === "url" || body.mode === "keyword" ? body.mode : "auto";
  const parsed = parseAdobeTrackerQuery(rawQuery, mode);
  if (!parsed) {
    res.status(400).json({
      code: "INVALID_QUERY",
      message: "\u09B8\u09A0\u09BF\u0995 Contributor ID (\u09AF\u09C7\u09AE\u09A8 creator:213371976), Asset ID, Adobe URL \u09AC\u09BE Keyword \u09A6\u09BF\u09A8\u0964"
    });
    return;
  }
  const sortBy = body.sortBy === "most_recent" || body.sortBy === "popularity" || body.sortBy === "relevance" ? body.sortBy : "most_downloaded";
  const contentType = body.contentType === "photo" || body.contentType === "vector" || body.contentType === "illustration" || body.contentType === "video" || body.contentType === "template" ? body.contentType : "all";
  const aiFilter = body.aiFilter === "exclude" || body.aiFilter === "only" ? body.aiFilter : "all";
  const limitNum = Math.max(1, Math.min(100, Math.floor(Number(body.limit) || 20)));
  const actorId = sanitizeActorId(body.actorId);
  const actorInput = buildApifyActorInput({
    actorId,
    parsed,
    sortBy,
    contentType,
    aiFilter,
    limit: limitNum
  });
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), 95e3);
  try {
    const endpoint = `https://api.apify.com/v2/acts/${encodeURIComponent(actorId)}/run-sync-get-dataset-items?timeout=90&memory=512`;
    const apifyRes = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(actorInput),
      signal: controller.signal
    });
    if (apifyRes.status === 401 || apifyRes.status === 403) {
      res.status(401).json({
        code: "APIFY_UNAUTHORIZED",
        message: "\u0986\u09AA\u09A8\u09BE\u09B0 Apify API Token \u099F\u09BF \u09B8\u09A0\u09BF\u0995 \u09A8\u09DF \u09AC\u09BE \u098F\u0987 Actor \u099A\u09BE\u09B2\u09BE\u09A8\u09CB\u09B0 \u0985\u09A8\u09C1\u09AE\u09A4\u09BF \u09A8\u09C7\u0987\u0964"
      });
      return;
    }
    if (apifyRes.status === 402) {
      res.status(402).json({
        code: "APIFY_INSUFFICIENT_CREDIT",
        message: "\u0986\u09AA\u09A8\u09BE\u09B0 Apify \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F\u09C7 \u09AA\u09B0\u09CD\u09AF\u09BE\u09AA\u09CD\u09A4 \u0995\u09CD\u09B0\u09C7\u09A1\u09BF\u099F \u09A8\u09C7\u0987\u0964 \u0995\u09CD\u09B0\u09C7\u09A1\u09BF\u099F \u09B0\u09BF\u099A\u09BE\u09B0\u09CD\u099C \u0995\u09B0\u09C7 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964"
      });
      return;
    }
    if (!apifyRes.ok) {
      const errText = await apifyRes.text().catch(() => "");
      let detail = errText.slice(0, 180);
      try {
        const parsedErr = JSON.parse(errText);
        detail = parsedErr.error?.message || parsedErr.message || detail;
      } catch {
      }
      res.status(502).json({
        code: "APIFY_ERROR",
        message: `Apify \u09A5\u09C7\u0995\u09C7 \u09A1\u09BE\u099F\u09BE \u0986\u09A8\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF (HTTP ${apifyRes.status}): ${detail}`.trim()
      });
      return;
    }
    const rawItems = await apifyRes.json();
    const list = Array.isArray(rawItems) ? rawItems : [];
    const normalized = list.filter((item) => Boolean(item && typeof item === "object")).map((item) => normalizeApifyAdobeAsset(item, parsed.creatorId || "")).filter((asset) => Boolean(asset.id || asset.title));
    const sorted = sortLiveAdobeAssets(normalized, sortBy);
    let totalDownloads = 0;
    let downloadsAvailableCount = 0;
    let totalViews = 0;
    let aiCount = 0;
    let humanCount = 0;
    let topDownloads = 0;
    for (const a of sorted) {
      if (typeof a.downloads === "number") {
        totalDownloads += a.downloads;
        downloadsAvailableCount += 1;
        if (a.downloads > topDownloads) topDownloads = a.downloads;
      }
      if (typeof a.views === "number") totalViews += a.views;
      if (a.isAi === true) aiCount += 1;
      else if (a.isAi === false) humanCount += 1;
    }
    res.json({
      ok: true,
      query: parsed,
      actorId,
      assets: sorted,
      summary: {
        totalAssets: sorted.length,
        downloadsAvailableCount,
        totalDownloads,
        totalViews,
        avgDownloads: downloadsAvailableCount > 0 ? Math.round(totalDownloads / downloadsAvailableCount * 10) / 10 : 0,
        topDownloads,
        aiCount,
        humanCount
      }
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      res.status(504).json({
        code: "TIMEOUT",
        message: '\u09B8\u09BE\u09B0\u09CD\u099A \u099F\u09BE\u0987\u09AE\u0986\u0989\u099F \u09B9\u09DF\u09C7\u099B\u09C7\u0964 "Files to load" \u0995\u09AE\u09BF\u09DF\u09C7 (\u09AF\u09C7\u09AE\u09A8 10 \u09AC\u09BE 20) \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964'
      });
      return;
    }
    res.status(502).json({
      code: "NETWORK_ERROR",
      message: "Apify \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7 \u09B8\u0982\u09AF\u09CB\u0997 \u0995\u09B0\u09A4\u09C7 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964 \u0987\u09A8\u09CD\u099F\u09BE\u09B0\u09A8\u09C7\u099F \u099A\u09C7\u0995 \u0995\u09B0\u09C7 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964"
    });
  } finally {
    clearTimeout(timeoutHandle);
  }
});
var ALLOWED_ADOBE_IMAGE_HOST_SUFFIXES = ["ftcdn.net", "stock.adobe.com", "adobestock.com", "adobe.com"];
function isAllowedAdobeImageUrl(raw) {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    const ok = ALLOWED_ADOBE_IMAGE_HOST_SUFFIXES.some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`)
    );
    return ok ? parsed : null;
  } catch {
    return null;
  }
}
app.get("/api/adobe-tracker/image-download", requireAuth, async (req, res) => {
  const rawUrl = String(req.query.url || "").trim();
  const safeId = String(req.query.id || "asset").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || "asset";
  const targetUrl = isAllowedAdobeImageUrl(rawUrl);
  if (!targetUrl) {
    res.status(400).json({ code: "INVALID_IMAGE_URL", message: "\u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09BF\u09A4 Adobe Stock \u0987\u09AE\u09C7\u099C URL \u09A8\u09DF\u0964" });
    return;
  }
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), 15e3);
  try {
    const imgRes = await fetch(targetUrl.toString(), {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; RoyMetadataPro/1.0)",
        Accept: "image/webp,image/png,image/jpeg,image/*;q=0.8"
      }
    });
    if (!imgRes.ok) {
      res.status(502).json({
        code: "UPSTREAM_IMAGE_ERROR",
        message: `\u0987\u09AE\u09C7\u099C \u09A1\u09BE\u0989\u09A8\u09B2\u09CB\u09A1 \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF (HTTP ${imgRes.status})\u0964`
      });
      return;
    }
    const contentType = (imgRes.headers.get("content-type") || "image/jpeg").split(";")[0].trim().toLowerCase();
    if (!contentType.startsWith("image/")) {
      res.status(400).json({ code: "NOT_AN_IMAGE", message: "URL-\u099F\u09BF \u09AC\u09C8\u09A7 \u0987\u09AE\u09C7\u099C \u09AB\u09BE\u0987\u09B2 \u09A8\u09DF\u0964" });
      return;
    }
    const contentLength = Number(imgRes.headers.get("content-length") || 0);
    if (contentLength > 15 * 1024 * 1024) {
      res.status(413).json({ code: "IMAGE_TOO_LARGE", message: "\u0987\u09AE\u09C7\u099C \u09AB\u09BE\u0987\u09B2\u099F\u09BF \u0985\u09A8\u09C7\u0995 \u09AC\u09DC (\u09B8\u09B0\u09CD\u09AC\u09CB\u099A\u09CD\u099A \u09E7\u09EB MB)\u0964" });
      return;
    }
    const buf = Buffer.from(await imgRes.arrayBuffer());
    if (buf.length > 15 * 1024 * 1024) {
      res.status(413).json({ code: "IMAGE_TOO_LARGE", message: "\u0987\u09AE\u09C7\u099C \u09AB\u09BE\u0987\u09B2\u099F\u09BF \u0985\u09A8\u09C7\u0995 \u09AC\u09DC (\u09B8\u09B0\u09CD\u09AC\u09CB\u099A\u09CD\u099A \u09E7\u09EB MB)\u0964" });
      return;
    }
    const ext = contentType.includes("png") ? "png" : contentType.includes("webp") ? "webp" : contentType.includes("gif") ? "gif" : "jpg";
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", `attachment; filename="adobe-stock-${safeId}.${ext}"`);
    res.setHeader("Cache-Control", "private, max-age=300");
    res.send(buf);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      res.status(504).json({ code: "TIMEOUT", message: "\u0987\u09AE\u09C7\u099C \u09A1\u09BE\u0989\u09A8\u09B2\u09CB\u09A1 \u099F\u09BE\u0987\u09AE\u0986\u0989\u099F \u09B9\u09DF\u09C7\u099B\u09C7\u0964" });
      return;
    }
    res.status(502).json({ code: "IMAGE_DOWNLOAD_FAILED", message: "\u0987\u09AE\u09C7\u099C \u09A1\u09BE\u0989\u09A8\u09B2\u09CB\u09A1 \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
  } finally {
    clearTimeout(timeoutHandle);
  }
});
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false, watch: null },
      appType: "spa"
    });
    app.get("/@vite/client", async (req, res, next) => {
      try {
        const result = await vite.transformRequest(req.originalUrl);
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code.replace(
          /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
          "const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });"
        );
        res.setHeader("Content-Type", "application/javascript; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Roy Metadata Pro server listening on http://localhost:${PORT} (model: ${GEMINI_MODEL})`);
  });
}
var server_default = app;
if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
  });
}
export {
  app,
  server_default as default
};
