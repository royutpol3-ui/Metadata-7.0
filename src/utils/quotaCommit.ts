import type { ActivityToolKey, DailyQuotaScope } from './quotaTracking.ts';

export interface FirestoreRawValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
  nullValue?: null;
}

export interface FirestoreWritePayload {
  update?: {
    name: string;
    fields?: Record<string, FirestoreRawValue>;
  };
  updateMask?: {
    fieldPaths: string[];
  };
  updateTransforms?: Array<Record<string, unknown>>;
  transform?: {
    document: string;
    fieldTransforms: Array<Record<string, unknown>>;
  };
  currentDocument?: {
    updateTime?: string;
    exists?: boolean;
  };
}

export const DAILY_SCOPE_FIELD_NAME: Record<DailyQuotaScope, string> = {
  metadata: 'dailyMetadataCount',
  prompt: 'dailyPromptCount',
  tracker: 'dailyTrackerCount',
  trends: 'dailyTrendsCount',
  checker: 'dailyCheckerCount',
};

export const ACTIVITY_TOOL_FIELD_MAP_SHARED: Record<ActivityToolKey, string> = {
  metadata: 'activityMetadataToday',
  prompt: 'activityPromptToday',
  seo: 'activitySeoToday',
  tracker: 'activityTrackerToday',
  motion: 'activityMotionToday',
  upscale: 'activityUpscaleToday',
  trends: 'activityTrendsToday',
  calendar: 'activityCalendarToday',
  checker: 'activityCheckerToday',
};

const VALID_TOOL_KEYS = new Set<string>(Object.keys(ACTIVITY_TOOL_FIELD_MAP_SHARED));
const DATE_YMD_STRICT_RE = /^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;
const DATE_YMD_LOOSE_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const MONTH_YM_STRICT_RE = /^[0-9]{4}-(0[1-9]|1[0-2])$/;
const PASS_KEY_RE = /^[A-Z0-9-]+$/;

const OPTIONAL_QUOTA_COUNT_FIELDS = [
  'dailyMetadataCount',
  'dailyPromptCount',
  'dailyTrackerCount',
  'dailyTrendsCount',
  'dailyCheckerCount',
  'monthlyVideoCount',
] as const;

const OPTIONAL_TIMESTAMP_FIELDS = [
  'proStartedAt',
  'videoExpiresAt',
  'videoStartedAt',
  'lastVideoResetAt',
  'lastToolUsedAt',
] as const;

const ALLOWED_FIRESTORE_ERROR_CODES = new Set<string>([
  'PERMISSION_DENIED',
  'INVALID_ARGUMENT',
  'FAILED_PRECONDITION',
  'UNAUTHENTICATED',
  'NOT_FOUND',
  'ABORTED',
  'ALREADY_EXISTS',
  'RESOURCE_EXHAUSTED',
  'UNAVAILABLE',
  'DEADLINE_EXCEEDED',
  'INTERNAL',
]);

const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;
const SIMPLE_FIELD_PATH_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

function isValidIdString(val: unknown): boolean {
  return typeof val === 'string' && val.length >= 1 && val.length <= 128 && VALID_ID_RE.test(val);
}

function isValidEmailString(val: unknown): boolean {
  return typeof val === 'string' && val.length >= 3 && val.length <= 200;
}

function formatMaskFieldPath(key: string): string {
  if (SIMPLE_FIELD_PATH_RE.test(key)) return key;
  return `\`${key.replace(/\\/g, '\\\\').replace(/`/g, '\\`')}\``;
}

function isValidPassKeyString(val: unknown): boolean {
  return typeof val === 'string' && val.length >= 6 && val.length <= 32 && PASS_KEY_RE.test(val);
}

function isFirestoreValidIntInRange(v: FirestoreRawValue | undefined, maxVal: number): boolean {
  if (!v || v.integerValue === undefined) return false;
  const n = Number(v.integerValue);
  return Number.isInteger(n) && n >= 0 && n <= maxVal;
}

function computeRepairedIntValue(v: FirestoreRawValue | undefined, maxVal: number): string {
  if (v && typeof v.doubleValue === 'number' && Number.isFinite(v.doubleValue)) {
    if (v.doubleValue >= 0 && v.doubleValue <= maxVal) {
      const ceiled = Math.ceil(v.doubleValue);
      return String(Math.min(maxVal, ceiled));
    }
  }
  return '0';
}

function isFirestoreTimestamp(v?: FirestoreRawValue): boolean {
  return Boolean(v && typeof v.timestampValue === 'string' && Number.isFinite(Date.parse(v.timestampValue)));
}

function isFirestoreNullOrTimestamp(v?: FirestoreRawValue): boolean {
  if (!v) return false;
  if ('nullValue' in v) return true;
  return isFirestoreTimestamp(v);
}

/**
 * Safely reads a Firestore integer or double field as a non-negative integer.
 * Returns 0 for missing, null, malformed, or negative values.
 */
export function readFirestoreNonNegInt(v?: FirestoreRawValue): number {
  if (!v) return 0;
  if (v.integerValue !== undefined) {
    const n = Number(v.integerValue);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
  }
  if (typeof v.doubleValue === 'number' && Number.isFinite(v.doubleValue) && v.doubleValue >= 0) {
    return Math.floor(v.doubleValue);
  }
  return 0;
}

/**
 * Produces a short, safe, non-PII diagnostic code from a Firestore commit error string
 * (e.g., "DB_403_PERMISSION_DENIED" or "DB_400_INVALID_ARGUMENT"). Never exposes tokens,
 * emails, UIDs, or document payloads.
 */
const ALLOWED_DOC_DIAG_TAGS = new Set<string>([
  'EXTRA_KEY',
  'MISS_REQ',
  'NO_UID',
  'UID_MISMATCH',
  'NO_EMAIL',
  'BAD_NAME',
  'BAD_PLAN',
  'BAD_EXP',
  'BAD_VPLAN',
  'BAD_KEY',
  'BAD_CREATED',
  'BAD_RESET',
  'BAD_VRESET',
  'BAD_DAY',
  'BAD_MONTH',
  'BAD_DCNT',
  'BAD_SCNT',
  'BAD_TOT',
  'BAD_VCNT',
  'BAD_ACTDT',
  'BAD_TOOL',
  'BAD_ACNT',
  'BAD_TS',
  'REPAIR_403',
  'REPAIR_400',
]);

export function extractSafeFirestoreCommitError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const statusMatch = raw.match(/FIRESTORE_(?:COMMIT|READ)_FAILED:(\d{3}):?/);
  const httpStatus = statusMatch ? statusMatch[1] : '';
  const body = statusMatch ? raw.slice(raw.indexOf(statusMatch[0]) + statusMatch[0].length) : raw;

  let reason = '';
  const statusFieldMatch = body.match(/"status"\s*:\s*"([A-Z_]+)"/);
  if (statusFieldMatch && ALLOWED_FIRESTORE_ERROR_CODES.has(statusFieldMatch[1])) {
    reason = statusFieldMatch[1];
  } else {
    for (const token of ALLOWED_FIRESTORE_ERROR_CODES) {
      if (body.includes(token)) {
        reason = token;
        break;
      }
    }
  }

  let diagSuffix = '';
  const diagMatch = raw.match(/\[([A-Z0-9_,]+)\]\s*$/);
  if (diagMatch) {
    const safeTags = diagMatch[1]
      .split(',')
      .filter((t) => ALLOWED_DOC_DIAG_TAGS.has(t))
      .slice(0, 3);
    if (safeTags.length > 0) diagSuffix = `_${safeTags.join('_')}`;
  }

  const base =
    httpStatus && reason
      ? `DB_${httpStatus}_${reason}`
      : httpStatus
        ? `DB_${httpStatus}`
        : reason
          ? `DB_${reason}`
          : 'DB_COMMIT_ERR';
  return `${base}${diagSuffix}`;
}

const ALLOWED_USER_DOC_KEYS = new Set<string>([
  'uid',
  'email',
  'displayName',
  'plan',
  'proExpiresAt',
  'proStartedAt',
  'videoPlan',
  'videoExpiresAt',
  'videoStartedAt',
  'lastVideoPassKeyCode',
  'dailyUsageDate',
  'dailyUsageCount',
  'dailyMetadataCount',
  'dailyPromptCount',
  'dailyTrackerCount',
  'dailyTrendsCount',
  'dailyCheckerCount',
  'lastUsageResetAt',
  'monthlyVideoMonth',
  'monthlyVideoCount',
  'lastVideoResetAt',
  'totalJobsCompleted',
  'lastPassKeyCode',
  'activityDate',
  'lastToolUsed',
  'lastToolUsedAt',
  'activityMetadataToday',
  'activityPromptToday',
  'activitySeoToday',
  'activityTrackerToday',
  'activityMotionToday',
  'activityUpscaleToday',
  'activityTrendsToday',
  'activityCalendarToday',
  'activityCheckerToday',
  'createdAt',
  'updatedAt',
]);

const REQUIRED_USER_DOC_KEYS = [
  'uid',
  'email',
  'displayName',
  'plan',
  'proExpiresAt',
  'dailyUsageDate',
  'dailyUsageCount',
  'lastUsageResetAt',
  'totalJobsCompleted',
  'lastPassKeyCode',
  'createdAt',
  'updatedAt',
] as const;

/**
 * Returns a short, strictly non-PII diagnostic tag identifying schema defects on a user doc
 * (never exposes field values, emails, UIDs, display names, or pass-key codes).
 */
export function diagnoseUserDocForRules(
  rawFields: Record<string, FirestoreRawValue>,
  expectedUid?: string
): string {
  const flags: string[] = [];
  const push = (tag: string) => {
    if (!flags.includes(tag)) flags.push(tag);
  };

  for (const k of Object.keys(rawFields)) {
    if (!ALLOWED_USER_DOC_KEYS.has(k)) {
      push('EXTRA_KEY');
      break;
    }
  }
  for (const reqKey of REQUIRED_USER_DOC_KEYS) {
    if (!(reqKey in rawFields)) {
      push('MISS_REQ');
      break;
    }
  }

  if (!('uid' in rawFields) || !isValidIdString(rawFields.uid?.stringValue)) {
    push('NO_UID');
  } else if (expectedUid && rawFields.uid.stringValue !== expectedUid) {
    push('UID_MISMATCH');
  }

  if (!('email' in rawFields) || !isValidEmailString(rawFields.email?.stringValue)) {
    push('NO_EMAIL');
  }

  if (
    'displayName' in rawFields &&
    (typeof rawFields.displayName?.stringValue !== 'string' ||
      rawFields.displayName.stringValue.length > 120)
  ) {
    push('BAD_NAME');
  }

  if (
    'plan' in rawFields &&
    rawFields.plan?.stringValue !== 'free' &&
    rawFields.plan?.stringValue !== 'pro'
  ) {
    push('BAD_PLAN');
  }

  if ('proExpiresAt' in rawFields && !isFirestoreNullOrTimestamp(rawFields.proExpiresAt)) {
    push('BAD_EXP');
  }

  if (
    'videoPlan' in rawFields &&
    rawFields.videoPlan?.stringValue !== 'free' &&
    rawFields.videoPlan?.stringValue !== 'pro'
  ) {
    push('BAD_VPLAN');
  }

  for (const tsField of OPTIONAL_TIMESTAMP_FIELDS) {
    if (tsField in rawFields && !isFirestoreNullOrTimestamp(rawFields[tsField])) {
      push(tsField === 'lastVideoResetAt' ? 'BAD_VRESET' : 'BAD_TS');
    }
  }

  if (!('createdAt' in rawFields) || !isFirestoreTimestamp(rawFields.createdAt)) push('BAD_CREATED');
  if (!('lastUsageResetAt' in rawFields) || !isFirestoreTimestamp(rawFields.lastUsageResetAt)) push('BAD_RESET');

  if (
    !('dailyUsageDate' in rawFields) ||
    typeof rawFields.dailyUsageDate?.stringValue !== 'string' ||
    !DATE_YMD_STRICT_RE.test(rawFields.dailyUsageDate.stringValue)
  ) {
    push('BAD_DAY');
  }

  if (
    'monthlyVideoMonth' in rawFields &&
    (typeof rawFields.monthlyVideoMonth?.stringValue !== 'string' ||
      !MONTH_YM_STRICT_RE.test(rawFields.monthlyVideoMonth.stringValue))
  ) {
    push('BAD_MONTH');
  }

  if (!isFirestoreValidIntInRange(rawFields.dailyUsageCount, 10000)) push('BAD_DCNT');
  for (const scopeField of Object.values(DAILY_SCOPE_FIELD_NAME)) {
    if (scopeField in rawFields && !isFirestoreValidIntInRange(rawFields[scopeField], 10000)) {
      push('BAD_SCNT');
      break;
    }
  }
  if (!isFirestoreValidIntInRange(rawFields.totalJobsCompleted, 1000000)) push('BAD_TOT');
  if ('monthlyVideoCount' in rawFields && !isFirestoreValidIntInRange(rawFields.monthlyVideoCount, 10000)) {
    push('BAD_VCNT');
  }

  if (
    'lastPassKeyCode' in rawFields &&
    !('nullValue' in (rawFields.lastPassKeyCode ?? {})) &&
    !isValidPassKeyString(rawFields.lastPassKeyCode?.stringValue)
  ) {
    push('BAD_KEY');
  }
  if (
    'lastVideoPassKeyCode' in rawFields &&
    !('nullValue' in (rawFields.lastVideoPassKeyCode ?? {})) &&
    !isValidPassKeyString(rawFields.lastVideoPassKeyCode?.stringValue)
  ) {
    push('BAD_KEY');
  }

  if (
    'activityDate' in rawFields &&
    (typeof rawFields.activityDate?.stringValue !== 'string' ||
      !DATE_YMD_LOOSE_RE.test(rawFields.activityDate.stringValue))
  ) {
    push('BAD_ACTDT');
  }
  if (
    'lastToolUsed' in rawFields &&
    (typeof rawFields.lastToolUsed?.stringValue !== 'string' ||
      !VALID_TOOL_KEYS.has(rawFields.lastToolUsed.stringValue))
  ) {
    push('BAD_TOOL');
  }
  for (const actField of Object.values(ACTIVITY_TOOL_FIELD_MAP_SHARED)) {
    if (actField in rawFields && !isFirestoreValidIntInRange(rawFields[actField], 100000)) {
      push('BAD_ACNT');
      break;
    }
  }

  return flags.slice(0, 3).join(',');
}

/**
 * Returns a Firestore write payload that deletes obsolete unknown fields not present
 * in `ALLOWED_USER_DOC_KEYS`, or null if the document has no extra fields.
 */
export function buildUnknownKeyCleanupWrite(params: {
  docName: string;
  rawFields: Record<string, FirestoreRawValue>;
}): FirestoreWritePayload | null {
  const unknownKeys = Object.keys(params.rawFields).filter((k) => !ALLOWED_USER_DOC_KEYS.has(k));
  if (unknownKeys.length === 0) return null;
  return {
    update: { name: params.docName, fields: {} },
    updateMask: { fieldPaths: unknownKeys.map(formatMaskFieldPath) },
    updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
  };
}

/**
 * Inspects raw Firestore document fields for missing required defaults or
 * malformed legacy values (including float/null optional fields) that would cause
 * `firestore.rules` `isValidUser()` or `allow update` predicates to reject otherwise
 * legitimate quota updates. Strictly preserves valid plans, expiries, and usage counters.
 */
export function buildLegacyProfileRepairWrite(params: {
  docName: string;
  rawFields: Record<string, FirestoreRawValue>;
  uid?: string;
  email?: string;
  todayDhaka: string;
  currentMonthDhaka: string;
}): FirestoreWritePayload | null {
  const f = params.rawFields;
  const fields: Record<string, FirestoreRawValue> = {};
  const fieldPaths: string[] = [];
  const transforms: Array<Record<string, unknown>> = [];

  const setField = (key: string, value: FirestoreRawValue) => {
    fields[key] = value;
    fieldPaths.push(key);
  };

  if ((!('uid' in f) || !isValidIdString(f.uid?.stringValue)) && params.uid && isValidIdString(params.uid)) {
    setField('uid', { stringValue: params.uid });
  }

  if ((!('email' in f) || !isValidEmailString(f.email?.stringValue)) && params.email) {
    const normalizedEmail = params.email.trim().toLowerCase();
    if (isValidEmailString(normalizedEmail)) {
      setField('email', { stringValue: normalizedEmail });
    }
  }

  if (!('displayName' in f) || typeof f.displayName?.stringValue !== 'string' || f.displayName.stringValue.length > 120) {
    const rawName = typeof f.displayName?.stringValue === 'string' ? f.displayName.stringValue.trim() : '';
    const fallbackName = (params.email?.split('@')[0] || 'Contributor').slice(0, 120);
    setField('displayName', { stringValue: (rawName || fallbackName).slice(0, 120) });
  }

  if (!('plan' in f) || (f.plan?.stringValue !== 'free' && f.plan?.stringValue !== 'pro')) {
    setField('plan', { stringValue: 'free' });
  }

  if (!('proExpiresAt' in f) || !isFirestoreNullOrTimestamp(f.proExpiresAt)) {
    setField('proExpiresAt', { nullValue: null });
  }

  if ('videoPlan' in f && f.videoPlan?.stringValue !== 'free' && f.videoPlan?.stringValue !== 'pro') {
    setField('videoPlan', { stringValue: 'free' });
  }

  for (const tsField of OPTIONAL_TIMESTAMP_FIELDS) {
    if (tsField in f && !isFirestoreNullOrTimestamp(f[tsField])) {
      setField(tsField, { nullValue: null });
    }
  }

  if (
    !('dailyUsageDate' in f) ||
    typeof f.dailyUsageDate?.stringValue !== 'string' ||
    !DATE_YMD_STRICT_RE.test(f.dailyUsageDate.stringValue)
  ) {
    setField('dailyUsageDate', { stringValue: params.todayDhaka });
  }

  if (!('dailyUsageCount' in f) || !isFirestoreValidIntInRange(f.dailyUsageCount, 10000)) {
    setField('dailyUsageCount', { integerValue: computeRepairedIntValue(f.dailyUsageCount, 10000) });
  }

  for (const countField of OPTIONAL_QUOTA_COUNT_FIELDS) {
    if (countField in f && !isFirestoreValidIntInRange(f[countField], 10000)) {
      setField(countField, { integerValue: computeRepairedIntValue(f[countField], 10000) });
    }
  }

  if (!('lastUsageResetAt' in f) || !isFirestoreTimestamp(f.lastUsageResetAt)) {
    transforms.push({ fieldPath: 'lastUsageResetAt', setToServerValue: 'REQUEST_TIME' });
  }

  if (!('totalJobsCompleted' in f) || !isFirestoreValidIntInRange(f.totalJobsCompleted, 1000000)) {
    setField('totalJobsCompleted', { integerValue: computeRepairedIntValue(f.totalJobsCompleted, 1000000) });
  }

  if (
    !('lastPassKeyCode' in f) ||
    (!('nullValue' in (f.lastPassKeyCode ?? {})) && !isValidPassKeyString(f.lastPassKeyCode?.stringValue))
  ) {
    setField('lastPassKeyCode', { nullValue: null });
  }

  if (
    'lastVideoPassKeyCode' in f &&
    !('nullValue' in (f.lastVideoPassKeyCode ?? {})) &&
    !isValidPassKeyString(f.lastVideoPassKeyCode?.stringValue)
  ) {
    setField('lastVideoPassKeyCode', { nullValue: null });
  }

  if (
    'monthlyVideoMonth' in f &&
    (typeof f.monthlyVideoMonth?.stringValue !== 'string' ||
      !MONTH_YM_STRICT_RE.test(f.monthlyVideoMonth.stringValue))
  ) {
    setField('monthlyVideoMonth', { stringValue: params.currentMonthDhaka });
  }

  if (
    'activityDate' in f &&
    (typeof f.activityDate?.stringValue !== 'string' ||
      !DATE_YMD_LOOSE_RE.test(f.activityDate.stringValue))
  ) {
    setField('activityDate', { stringValue: params.todayDhaka });
  }

  if ('lastToolUsed' in f && (typeof f.lastToolUsed?.stringValue !== 'string' || !VALID_TOOL_KEYS.has(f.lastToolUsed.stringValue))) {
    setField('lastToolUsed', { stringValue: 'metadata' });
  }

  for (const actField of Object.values(ACTIVITY_TOOL_FIELD_MAP_SHARED)) {
    if (actField in f && !isFirestoreValidIntInRange(f[actField], 100000)) {
      setField(actField, { integerValue: computeRepairedIntValue(f[actField], 100000) });
    }
  }

  if (!('createdAt' in f) || !isFirestoreTimestamp(f.createdAt)) {
    transforms.push({ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' });
  }

  const unknownKeys = Object.keys(f).filter((k) => !ALLOWED_USER_DOC_KEYS.has(k));
  for (const uk of unknownKeys) {
    fieldPaths.push(formatMaskFieldPath(uk));
  }

  if (fieldPaths.length === 0 && transforms.length === 0) {
    return null;
  }

  transforms.push({ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' });

  if (fieldPaths.length === 0) {
    return {
      transform: {
        document: params.docName,
        fieldTransforms: transforms,
      },
    };
  }

  return {
    update: {
      name: params.docName,
      ...(Object.keys(fields).length > 0 ? { fields } : {}),
    },
    updateMask: { fieldPaths },
    updateTransforms: transforms,
  };
}

/**
 * Splits a single `update` + `updateTransforms` write into a 2-write atomic commit
 * (`[update, transform]`) for compatibility with Firestore REST API `documents:commit`
 * servers that evaluate `update` and `transform` separately.
 */
export function expandCommitWrites(
  write: FirestoreWritePayload,
  separateTransform: boolean
): FirestoreWritePayload[] {
  if (
    !separateTransform ||
    !write.update ||
    !write.updateTransforms ||
    write.updateTransforms.length === 0
  ) {
    return [write];
  }
  const updateWrite: FirestoreWritePayload = {
    update: write.update,
    ...(write.updateMask ? { updateMask: write.updateMask } : {}),
    ...(write.currentDocument ? { currentDocument: write.currentDocument } : {}),
  };
  const transformWrite: FirestoreWritePayload = {
    transform: {
      document: write.update.name,
      fieldTransforms: write.updateTransforms,
    },
  };
  return [updateWrite, transformWrite];
}

export function buildActivityFieldsAndTransforms(
  currentActivityDate: string,
  todayDhaka: string,
  tool: ActivityToolKey,
  delta = 1,
  currentActivityCount?: number
): {
  fields: Record<string, FirestoreRawValue>;
  fieldPaths: string[];
  transforms: Array<Record<string, unknown>>;
} {
  const safeDelta = Math.max(1, Math.min(50, Math.round(delta)));
  const activeField = ACTIVITY_TOOL_FIELD_MAP_SHARED[tool];
  if (currentActivityDate === todayDhaka) {
    if (typeof currentActivityCount === 'number' && Number.isFinite(currentActivityCount)) {
      const nextCount = Math.max(0, Math.floor(currentActivityCount)) + safeDelta;
      return {
        fields: {
          activityDate: { stringValue: todayDhaka },
          lastToolUsed: { stringValue: tool },
          [activeField]: { integerValue: String(nextCount) },
        },
        fieldPaths: ['activityDate', 'lastToolUsed', activeField],
        transforms: [{ fieldPath: 'lastToolUsedAt', setToServerValue: 'REQUEST_TIME' }],
      };
    }
    return {
      fields: {
        activityDate: { stringValue: todayDhaka },
        lastToolUsed: { stringValue: tool },
      },
      fieldPaths: ['activityDate', 'lastToolUsed'],
      transforms: [
        { fieldPath: activeField, increment: { integerValue: String(safeDelta) } },
        { fieldPath: 'lastToolUsedAt', setToServerValue: 'REQUEST_TIME' },
      ],
    };
  }

  const fields: Record<string, FirestoreRawValue> = {
    activityDate: { stringValue: todayDhaka },
    lastToolUsed: { stringValue: tool },
  };
  const fieldPaths = ['activityDate', 'lastToolUsed'];
  for (const fieldName of Object.values(ACTIVITY_TOOL_FIELD_MAP_SHARED)) {
    fields[fieldName] = { integerValue: fieldName === activeField ? String(safeDelta) : '0' };
    fieldPaths.push(fieldName);
  }
  return {
    fields,
    fieldPaths,
    transforms: [{ fieldPath: 'lastToolUsedAt', setToServerValue: 'REQUEST_TIME' }],
  };
}

export function buildDailyQuotaCommitWrite(params: {
  docName: string;
  scope: DailyQuotaScope;
  todayDhaka: string;
  currentActivityDate: string;
  isNewDay: boolean;
  includeActivity: boolean;
  currentDailyUsageCount?: number;
  currentScopeCount?: number;
  currentTotalJobsCompleted?: number;
  currentActivityCount?: number;
  docUpdateTime?: string;
}): FirestoreWritePayload {
  const scopeField = DAILY_SCOPE_FIELD_NAME[params.scope];
  const hasExactCounts =
    typeof params.currentDailyUsageCount === 'number' &&
    typeof params.currentScopeCount === 'number' &&
    typeof params.currentTotalJobsCompleted === 'number';
  const act = params.includeActivity
    ? buildActivityFieldsAndTransforms(
        params.currentActivityDate,
        params.todayDhaka,
        params.scope,
        1,
        hasExactCounts ? (params.currentActivityCount ?? 0) : undefined
      )
    : { fields: {}, fieldPaths: [], transforms: [] };
  const precondition = params.docUpdateTime
    ? { currentDocument: { updateTime: params.docUpdateTime } }
    : {};

  if (!params.isNewDay) {
    if (hasExactCounts) {
      const nextDaily = Math.max(0, Math.floor(params.currentDailyUsageCount!)) + 1;
      const nextScope = Math.max(0, Math.floor(params.currentScopeCount!)) + 1;
      const nextTotal = Math.max(0, Math.floor(params.currentTotalJobsCompleted!)) + 1;
      return {
        update: {
          name: params.docName,
          fields: {
            dailyUsageCount: { integerValue: String(nextDaily) },
            [scopeField]: { integerValue: String(nextScope) },
            totalJobsCompleted: { integerValue: String(nextTotal) },
            ...act.fields,
          },
        },
        updateMask: {
          fieldPaths: ['dailyUsageCount', scopeField, 'totalJobsCompleted', ...act.fieldPaths],
        },
        updateTransforms: [
          ...act.transforms,
          { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        ],
        ...precondition,
      };
    }

    const transforms: Array<Record<string, unknown>> = [
      { fieldPath: 'dailyUsageCount', increment: { integerValue: '1' } },
      { fieldPath: scopeField, increment: { integerValue: '1' } },
      { fieldPath: 'totalJobsCompleted', increment: { integerValue: '1' } },
      ...act.transforms,
      { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
    ];
    if (act.fieldPaths.length === 0) {
      return {
        transform: {
          document: params.docName,
          fieldTransforms: transforms,
        },
      };
    }
    return {
      update: { name: params.docName, fields: act.fields },
      updateMask: { fieldPaths: act.fieldPaths },
      updateTransforms: transforms,
      ...precondition,
    };
  }

  const nextTotal =
    typeof params.currentTotalJobsCompleted === 'number'
      ? Math.max(0, Math.floor(params.currentTotalJobsCompleted)) + 1
      : null;

  return {
    update: {
      name: params.docName,
      fields: {
        dailyUsageDate: { stringValue: params.todayDhaka },
        dailyUsageCount: { integerValue: '1' },
        dailyMetadataCount: { integerValue: params.scope === 'metadata' ? '1' : '0' },
        dailyPromptCount: { integerValue: params.scope === 'prompt' ? '1' : '0' },
        dailyTrackerCount: { integerValue: params.scope === 'tracker' ? '1' : '0' },
        dailyTrendsCount: { integerValue: params.scope === 'trends' ? '1' : '0' },
        dailyCheckerCount: { integerValue: params.scope === 'checker' ? '1' : '0' },
        ...(nextTotal !== null ? { totalJobsCompleted: { integerValue: String(nextTotal) } } : {}),
        ...act.fields,
      },
    },
    updateMask: {
      fieldPaths: [
        'dailyUsageDate',
        'dailyUsageCount',
        'dailyMetadataCount',
        'dailyPromptCount',
        'dailyTrackerCount',
        'dailyTrendsCount',
        'dailyCheckerCount',
        ...(nextTotal !== null ? ['totalJobsCompleted'] : []),
        ...act.fieldPaths,
      ],
    },
    updateTransforms: [
      ...(nextTotal === null
        ? [{ fieldPath: 'totalJobsCompleted', increment: { integerValue: '1' } }]
        : []),
      { fieldPath: 'lastUsageResetAt', setToServerValue: 'REQUEST_TIME' },
      ...act.transforms,
      { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
    ],
    ...precondition,
  };
}

export function buildVideoQuotaCommitWrite(params: {
  docName: string;
  currentMonthDhaka: string;
  todayDhaka: string;
  currentActivityDate: string;
  isNewMonth: boolean;
  includeActivity: boolean;
  currentMonthlyVideoCount?: number;
  currentTotalJobsCompleted?: number;
  currentActivityCount?: number;
  docUpdateTime?: string;
}): FirestoreWritePayload {
  const hasExactCounts =
    typeof params.currentMonthlyVideoCount === 'number' &&
    typeof params.currentTotalJobsCompleted === 'number';
  const act = params.includeActivity
    ? buildActivityFieldsAndTransforms(
        params.currentActivityDate,
        params.todayDhaka,
        'motion',
        1,
        hasExactCounts ? (params.currentActivityCount ?? 0) : undefined
      )
    : { fields: {}, fieldPaths: [], transforms: [] };
  const precondition = params.docUpdateTime
    ? { currentDocument: { updateTime: params.docUpdateTime } }
    : {};

  if (!params.isNewMonth) {
    if (hasExactCounts) {
      const nextVideoCount = Math.max(0, Math.floor(params.currentMonthlyVideoCount!)) + 1;
      const nextTotal = Math.max(0, Math.floor(params.currentTotalJobsCompleted!)) + 1;
      return {
        update: {
          name: params.docName,
          fields: {
            monthlyVideoCount: { integerValue: String(nextVideoCount) },
            totalJobsCompleted: { integerValue: String(nextTotal) },
            ...act.fields,
          },
        },
        updateMask: {
          fieldPaths: ['monthlyVideoCount', 'totalJobsCompleted', ...act.fieldPaths],
        },
        updateTransforms: [
          ...act.transforms,
          { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        ],
        ...precondition,
      };
    }

    const transforms: Array<Record<string, unknown>> = [
      { fieldPath: 'monthlyVideoCount', increment: { integerValue: '1' } },
      { fieldPath: 'totalJobsCompleted', increment: { integerValue: '1' } },
      ...act.transforms,
      { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
    ];
    if (act.fieldPaths.length === 0) {
      return {
        transform: {
          document: params.docName,
          fieldTransforms: transforms,
        },
      };
    }
    return {
      update: { name: params.docName, fields: act.fields },
      updateMask: { fieldPaths: act.fieldPaths },
      updateTransforms: transforms,
      ...precondition,
    };
  }

  const nextTotal =
    typeof params.currentTotalJobsCompleted === 'number'
      ? Math.max(0, Math.floor(params.currentTotalJobsCompleted)) + 1
      : null;

  return {
    update: {
      name: params.docName,
      fields: {
        monthlyVideoMonth: { stringValue: params.currentMonthDhaka },
        monthlyVideoCount: { integerValue: '1' },
        ...(nextTotal !== null ? { totalJobsCompleted: { integerValue: String(nextTotal) } } : {}),
        ...act.fields,
      },
    },
    updateMask: {
      fieldPaths: [
        'monthlyVideoMonth',
        'monthlyVideoCount',
        ...(nextTotal !== null ? ['totalJobsCompleted'] : []),
        ...act.fieldPaths,
      ],
    },
    updateTransforms: [
      ...(nextTotal === null
        ? [{ fieldPath: 'totalJobsCompleted', increment: { integerValue: '1' } }]
        : []),
      { fieldPath: 'lastVideoResetAt', setToServerValue: 'REQUEST_TIME' },
      ...act.transforms,
      { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
    ],
    ...precondition,
  };
}
