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

const DATE_YMD_STRICT_RE = /^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;
const DATE_YMD_LOOSE_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const MONTH_YM_STRICT_RE = /^[0-9]{4}-(0[1-9]|1[0-2])$/;
const PASS_KEY_RE = /^[A-Z0-9-]+$/;

function isValidPassKeyString(val: unknown): boolean {
  return typeof val === 'string' && val.length >= 6 && val.length <= 32 && PASS_KEY_RE.test(val);
}

function isFirestoreInt(v?: FirestoreRawValue): boolean {
  if (!v || v.integerValue === undefined) return false;
  const n = Number(v.integerValue);
  return Number.isInteger(n);
}

function isFirestoreNonNegInt(v?: FirestoreRawValue): boolean {
  if (!isFirestoreInt(v)) return false;
  return Number(v!.integerValue) >= 0;
}

function isFirestoreTimestamp(v?: FirestoreRawValue): boolean {
  return Boolean(v && typeof v.timestampValue === 'string' && Number.isFinite(Date.parse(v.timestampValue)));
}

/**
 * Inspects raw Firestore document fields for missing required defaults or
 * malformed legacy values that would cause `firestore.rules` `isValidUser()`
 * or `allow update` predicates to reject otherwise legitimate quota updates.
 * Strictly preserves valid plans, expiries, and usage counters.
 */
export function buildLegacyProfileRepairWrite(params: {
  docName: string;
  rawFields: Record<string, FirestoreRawValue>;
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

  if (!('displayName' in f) || typeof f.displayName?.stringValue !== 'string' || f.displayName.stringValue.length > 120) {
    const rawName = typeof f.displayName?.stringValue === 'string' ? f.displayName.stringValue.trim() : '';
    const fallbackName = (params.email?.split('@')[0] || 'Contributor').slice(0, 120);
    setField('displayName', { stringValue: (rawName || fallbackName).slice(0, 120) });
  }

  if (!('plan' in f)) {
    setField('plan', { stringValue: 'free' });
  }

  if (!('proExpiresAt' in f)) {
    setField('proExpiresAt', { nullValue: null });
  }

  if (
    !('dailyUsageDate' in f) ||
    typeof f.dailyUsageDate?.stringValue !== 'string' ||
    !DATE_YMD_STRICT_RE.test(f.dailyUsageDate.stringValue)
  ) {
    setField('dailyUsageDate', { stringValue: params.todayDhaka });
  }

  if (!('dailyUsageCount' in f) || !isFirestoreNonNegInt(f.dailyUsageCount)) {
    setField('dailyUsageCount', { integerValue: '0' });
  }

  if (!('lastUsageResetAt' in f) || !isFirestoreTimestamp(f.lastUsageResetAt)) {
    transforms.push({ fieldPath: 'lastUsageResetAt', setToServerValue: 'REQUEST_TIME' });
  }

  if (!('totalJobsCompleted' in f) || !isFirestoreNonNegInt(f.totalJobsCompleted)) {
    setField('totalJobsCompleted', { integerValue: '0' });
  }

  if (
    !('lastPassKeyCode' in f) ||
    (f.lastPassKeyCode?.nullValue === undefined && !isValidPassKeyString(f.lastPassKeyCode?.stringValue))
  ) {
    setField('lastPassKeyCode', { nullValue: null });
  }

  if (
    'lastVideoPassKeyCode' in f &&
    f.lastVideoPassKeyCode?.nullValue === undefined &&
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

  if (!('createdAt' in f) || !isFirestoreTimestamp(f.createdAt)) {
    transforms.push({ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' });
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
    update: { name: params.docName, fields },
    updateMask: { fieldPaths },
    updateTransforms: transforms,
  };
}

export function buildActivityFieldsAndTransforms(
  currentActivityDate: string,
  todayDhaka: string,
  tool: ActivityToolKey,
  delta = 1
): {
  fields: Record<string, FirestoreRawValue>;
  fieldPaths: string[];
  transforms: Array<Record<string, unknown>>;
} {
  const safeDelta = Math.max(1, Math.min(50, Math.round(delta)));
  const activeField = ACTIVITY_TOOL_FIELD_MAP_SHARED[tool];
  if (currentActivityDate === todayDhaka) {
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
}): FirestoreWritePayload {
  const scopeField = DAILY_SCOPE_FIELD_NAME[params.scope];
  const act = params.includeActivity
    ? buildActivityFieldsAndTransforms(params.currentActivityDate, params.todayDhaka, params.scope, 1)
    : { fields: {}, fieldPaths: [], transforms: [] };

  if (!params.isNewDay) {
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
    };
  }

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
        ...act.fieldPaths,
      ],
    },
    updateTransforms: [
      { fieldPath: 'totalJobsCompleted', increment: { integerValue: '1' } },
      { fieldPath: 'lastUsageResetAt', setToServerValue: 'REQUEST_TIME' },
      ...act.transforms,
      { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
    ],
  };
}

export function buildVideoQuotaCommitWrite(params: {
  docName: string;
  currentMonthDhaka: string;
  todayDhaka: string;
  currentActivityDate: string;
  isNewMonth: boolean;
  includeActivity: boolean;
}): FirestoreWritePayload {
  const act = params.includeActivity
    ? buildActivityFieldsAndTransforms(params.currentActivityDate, params.todayDhaka, 'motion', 1)
    : { fields: {}, fieldPaths: [], transforms: [] };

  if (!params.isNewMonth) {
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
    };
  }

  return {
    update: {
      name: params.docName,
      fields: {
        monthlyVideoMonth: { stringValue: params.currentMonthDhaka },
        monthlyVideoCount: { integerValue: '1' },
        ...act.fields,
      },
    },
    updateMask: {
      fieldPaths: ['monthlyVideoMonth', 'monthlyVideoCount', ...act.fieldPaths],
    },
    updateTransforms: [
      { fieldPath: 'totalJobsCompleted', increment: { integerValue: '1' } },
      { fieldPath: 'lastVideoResetAt', setToServerValue: 'REQUEST_TIME' },
      ...act.transforms,
      { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
    ],
  };
}
