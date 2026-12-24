import { PLATFORM_PRESETS } from '../data/presets';
import { downloadTextFile } from './csvExporter';

/**
 * Generates the complete, audited, production-hardened single-file offline
 * HTML/CSS/JS edition of Roy Metadata Pro with zero external dependencies.
 */
export function buildStandaloneHtmlString(): string {
  const presetsJson = JSON.stringify(PLATFORM_PRESETS).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="theme-color" content="#0F172A" />
<meta name="mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
<meta name="apple-mobile-web-app-title" content="RoyMetadata" />
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%230F172A'/%3E%3Crect x='4' y='4' width='56' height='56' rx='11' fill='%230B3B6D' stroke='%230099E5' stroke-width='2'/%3E%3Crect x='14' y='16' width='20' height='20' rx='3' fill='none' stroke='%23F8FAFC' stroke-width='3'/%3E%3Ccircle cx='21' cy='23' r='2.5' fill='%230099E5'/%3E%3Cpath d='M16 33l6-6 4 4 4-3 3 5' fill='none' stroke='%23F8FAFC' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3Cpath d='M39 21h10M39 29h10' stroke='%2394A3B8' stroke-width='3' stroke-linecap='round'/%3E%3Cpath d='M18 45h31' stroke='%230099E5' stroke-width='4' stroke-linecap='round'/%3E%3C/svg%3E" />
<title>Roy Metadata Pro — Offline Stock Metadata Editor</title>
<style>
  :root {
    --bg: #1E293B;
    --panel: #0F172A;
    --border: #334155;
    --navy: #0B3B6D;
    --cyan: #0099E5;
    --text: #F8FAFC;
    --muted: #94A3B8;
    --ok: #22C55E;
    --warn: #F59E0B;
    --err: #EF4444;
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; min-height: 100%;
    background: var(--bg); color: var(--text);
    font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    -webkit-font-smoothing: antialiased;
    overflow-x: hidden;
  }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-variant-numeric: tabular-nums; }
  :focus-visible { outline: 2px solid var(--cyan); outline-offset: 2px; }
  header {
    position: sticky; top: 0; z-index: 30;
    height: 60px; padding: 0 20px;
    background: var(--panel); border-bottom: 1px solid var(--border);
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
  }
  .brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .brand h1 { font-size: 16px; margin: 0; letter-spacing: -0.02em; font-weight: 700; white-space: nowrap; }
  .header-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
  .offline-badge {
    font-size: 11px; font-weight: 600; color: #7DD3FC;
    border: 1px solid rgba(0, 153, 229, 0.45);
    background: rgba(11, 59, 109, 0.5);
    padding: 3px 8px; border-radius: 999px; white-space: nowrap;
  }
  button {
    font: inherit; cursor: pointer; border-radius: 6px;
    border: 1px solid var(--border); background: var(--panel); color: var(--text);
    padding: 8px 13px; font-size: 12.5px; font-weight: 600;
    transition: background 140ms ease, border-color 140ms ease, color 140ms ease;
    white-space: nowrap;
  }
  button:hover:not(:disabled) { border-color: var(--cyan); }
  button:disabled { opacity: 0.45; cursor: not-allowed; }
  .btn-primary { background: var(--cyan); border-color: var(--cyan); color: #06131F; }
  .btn-primary:hover:not(:disabled) { background: #38BDF8; border-color: #38BDF8; }
  .btn-navy { background: var(--navy); border-color: rgba(0, 153, 229, 0.55); color: var(--text); }
  .btn-navy:hover:not(:disabled) { background: #0E4A87; }
  .btn-sm { padding: 5px 9px; font-size: 11px; }
  .btn-danger:hover:not(:disabled) { border-color: var(--err); color: #FCA5A5; }
  .shell {
    display: grid; grid-template-columns: 1fr 316px;
    min-height: calc(100vh - 60px);
  }
  @media (max-width: 960px) {
    .shell { grid-template-columns: 1fr; padding-bottom: 84px; }
    aside {
      position: fixed; bottom: 0; left: 0; right: 0; z-index: 25;
      border-left: none !important; border-top: 1px solid var(--border);
      padding: 10px 14px !important;
    }
    .aside-details { display: none !important; }
    .aside-actions { flex-direction: row !important; }
    .hide-sm { display: none !important; }
  }
  main { padding: 20px; display: flex; flex-direction: column; gap: 16px; min-width: 0; }
  aside {
    background: var(--panel); border-left: 1px solid var(--border);
    padding: 20px; display: flex; flex-direction: column; gap: 16px;
  }
  .panel { background: var(--panel); border: 1px solid var(--border); border-radius: 10px; }
  .dropzone {
    background: var(--panel); border: 1px dashed var(--border); border-radius: 10px;
    padding: 36px 20px; text-align: center; cursor: pointer;
    transition: border-color 140ms ease, background 140ms ease;
  }
  .dropzone.dragover { border-color: var(--cyan); background: rgba(0, 153, 229, 0.1); }
  .dropzone.compact { padding: 13px 18px; display: flex; align-items: center; justify-content: space-between; text-align: left; gap: 12px; }
  .progress-wrap {
    background: var(--panel); border: 1px solid rgba(0, 153, 229, 0.55); border-radius: 8px;
    padding: 10px 14px; display: none; flex-direction: column; gap: 6px;
  }
  .progress-track { height: 7px; border-radius: 999px; background: var(--bg); overflow: hidden; }
  .progress-fill { height: 100%; background: var(--cyan); width: 0%; transition: width 120ms ease; }
  .toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
  .bulk-panel-head {
    padding: 10px 14px; border-bottom: 1px solid rgba(51, 65, 85, 0.7);
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
  }
  .bulk-grid {
    padding: 14px; display: grid; grid-template-columns: repeat(auto-fit, minmax(168px, 1fr));
    gap: 10px; align-items: end;
  }
  input[type="text"], textarea, select {
    width: 100%; background: var(--bg); color: var(--text);
    border: 1px solid var(--border); border-radius: 6px;
    padding: 8px 10px; font-size: 13px; font-family: inherit;
  }
  input[type="text"]:focus, textarea:focus, select:focus { outline: none; border-color: var(--cyan); }
  input.is-warn, textarea.is-warn { border-color: rgba(245, 158, 11, 0.75); }
  input.is-err, textarea.is-err { border-color: rgba(239, 68, 68, 0.85); }
  textarea.is-ok { border-color: rgba(34, 197, 94, 0.55); }
  textarea { resize: vertical; min-height: 66px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 16px; }
  .card {
    background: var(--panel); border: 1px solid var(--border); border-radius: 10px;
    overflow: hidden; display: flex; flex-direction: column;
  }
  .card.selected { border-color: var(--cyan); }
  .thumb {
    position: relative; aspect-ratio: 16/10; background: #09101D;
    display: flex; align-items: center; justify-content: center; overflow: hidden;
  }
  .thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .card-body { padding: 14px; display: flex; flex-direction: column; gap: 10px; flex: 1; }
  .card-meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .filename { font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .submeta { font-size: 11px; color: var(--muted); }
  .badge {
    display: inline-flex; align-items: center; gap: 4px;
    font-size: 10.5px; font-weight: 600; padding: 2px 8px; border-radius: 999px; white-space: nowrap;
  }
  .status-ready { color: #86EFAC; background: rgba(34, 197, 94, 0.14); border: 1px solid rgba(34, 197, 94, 0.4); }
  .status-incomplete { color: #FDE68A; background: rgba(245, 158, 11, 0.14); border: 1px solid rgba(245, 158, 11, 0.4); }
  .status-error { color: #FCA5A5; background: rgba(239, 68, 68, 0.14); border: 1px solid rgba(239, 68, 68, 0.4); }
  .status-mid { color: #7DD3FC; background: rgba(11, 59, 109, 0.55); border: 1px solid rgba(0, 153, 229, 0.4); }
  .warn-line { font-size: 11px; color: #FDE68A; }
  .err-line { font-size: 11px; color: #FCA5A5; }
  label.field { display: flex; flex-direction: column; gap: 4px; font-size: 11px; color: var(--muted); }
  .label-row { display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap; }
  .presets { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; background: var(--bg); padding: 4px; border-radius: 8px; }
  .presets button { border: none; background: transparent; color: var(--muted); font-size: 11px; padding: 7px 4px; }
  .presets button.active { background: var(--navy); color: var(--text); box-shadow: inset 0 0 0 1px var(--cyan); }
  .aside-actions { display: flex; gap: 8px; }
  .stat-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
  .stat { padding: 10px; background: var(--bg); border-radius: 6px; border: 1px solid transparent; text-align: left; }
  .stat.active { background: rgba(11, 59, 109, 0.55); border-color: var(--cyan); }
  .stat .num { font-size: 18px; font-weight: 700; display: block; }
  .stat .lbl { font-size: 11px; color: var(--muted); }
  .row-between { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .check-inline { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); cursor: pointer; }
  .ai-toggle {
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    padding: 5px 10px; border-radius: 999px; font-size: 11px; font-weight: 600;
    border: 1px solid var(--border); background: var(--bg); color: var(--muted);
  }
  .ai-toggle.active { border-color: var(--cyan); background: var(--navy); color: #7DD3FC; }
  .thumb-check { position: absolute; top: 8px; left: 8px; width: 18px; height: 18px; cursor: pointer; accent-color: var(--cyan); }
  .thumb-remove { position: absolute; top: 8px; right: 8px; padding: 3px 8px; font-size: 11px; background: rgba(15, 23, 42, 0.88); }
  .eps-box { text-align: center; padding: 16px; color: var(--muted); }
  .eps-box strong { display: block; font-size: 20px; color: #7DD3FC; letter-spacing: 0.08em; margin-bottom: 4px; }
  .card-footer {
    margin-top: auto; padding-top: 10px; border-top: 1px solid rgba(51, 65, 85, 0.7);
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;
  }
  .modal-bg {
    position: fixed; inset: 0; z-index: 70; background: rgba(2, 6, 23, 0.78);
    display: none; align-items: center; justify-content: center; padding: 16px;
  }
  .modal-bg.open { display: flex; }
  .modal {
    width: 100%; max-width: 720px; max-height: 85vh;
    background: var(--panel); border: 1px solid var(--border); border-radius: 10px;
    display: flex; flex-direction: column; overflow: hidden;
  }
  .modal-head, .modal-foot {
    padding: 14px 16px; border-bottom: 1px solid var(--border);
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
  }
  .modal-foot { border-bottom: none; border-top: 1px solid var(--border); justify-content: flex-end; }
  .modal-body { padding: 16px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; }
  details.acc { background: var(--bg); border: 1px solid var(--border); border-radius: 6px; padding: 8px 12px; }
  details.acc summary { cursor: pointer; font-size: 12.5px; font-weight: 600; color: var(--text); }
  details.acc pre {
    background: var(--panel); padding: 8px; border-radius: 4px; font-size: 11px;
    overflow: auto; max-height: 190px; white-space: pre-wrap; word-break: break-all; margin: 8px 0 0;
  }
  .toast {
    position: fixed; bottom: 20px; left: 20px; z-index: 90;
    background: var(--panel); border: 1px solid var(--cyan); color: var(--text);
    padding: 9px 12px; border-radius: 6px; font-size: 12px;
    display: none; align-items: center; gap: 10px; max-width: calc(100vw - 40px);
    box-shadow: 0 10px 25px rgba(0, 0, 0, 0.45);
  }
  .toast.open { display: flex; }
  .toast.success { border-color: rgba(34, 197, 94, 0.7); }
  .toast.error { border-color: rgba(239, 68, 68, 0.85); color: #FECACA; }
  .toast-close { background: transparent; border: none; color: var(--muted); padding: 0 4px; font-size: 14px; }
  .toast-close:hover { color: var(--text); }
  .empty-filtered { text-align: center; padding: 32px 16px; color: var(--muted); }
  .shortcut-hint { font-size: 11px; color: var(--muted); }
</style>
</head>
<body>
<header>
  <div class="brand">
    <h1>Roy Metadata Pro</h1>
    <span class="offline-badge">Offline Mode</span>
  </div>
  <div class="header-actions">
    <button id="clearDraftsBtn" type="button" class="hide-sm" title="Clear saved localStorage drafts">Clear Drafts</button>
    <button id="clearAllBtn" type="button" class="btn-danger">Reset / Clear All</button>
  </div>
</header>

<div class="shell">
  <main>
    <div id="dropzone" class="dropzone" tabindex="0" role="button" aria-label="Upload JPG, PNG, or EPS files">
      <div id="dropzoneContent"></div>
      <input id="fileInput" type="file" accept=".jpg,.jpeg,.png,.eps,image/jpeg,image/png,application/postscript,image/x-eps" multiple hidden />
    </div>

    <div id="progressBar" class="progress-wrap" role="status" aria-live="polite">
      <div class="row-between" style="font-size:12px">
        <span id="progressLabel" style="font-weight:600">Processing...</span>
        <span id="progressStats" class="mono" style="color:#7DD3FC">0 / 0 · 0%</span>
      </div>
      <div class="progress-track"><div id="progressFill" class="progress-fill"></div></div>
    </div>

    <div id="toolbar" class="toolbar" style="display:none">
      <input id="searchInput" type="text" style="max-width:280px" placeholder="Search filename, title, keywords..." />
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <span class="shortcut-hint mono">Ctrl/Cmd+A select · Esc close</span>
        <button id="selectAllBtn" type="button" class="btn-sm">Select All</button>
        <span id="selectionCount" class="submeta mono"></span>
      </div>
    </div>

    <section id="bulkApplyPanel" class="panel" style="display:none" aria-label="Bulk Apply Panel">
      <div class="bulk-panel-head">
        <div>
          <strong style="font-size:13px">Bulk Apply</strong>
          <span id="bulkScopeHint" class="submeta" style="margin-left:8px"></span>
        </div>
        <div style="display:flex;gap:6px;align-items:center">
          <button id="bulkScopeSelected" type="button" class="btn-sm">Selected</button>
          <button id="bulkScopeAll" type="button" class="btn-sm btn-navy">All</button>
          <button id="undoBulkBtn" type="button" class="btn-sm" style="display:none">Undo</button>
        </div>
      </div>
      <div class="bulk-grid">
        <label class="field">
          <span class="label-row">
            <span>Keywords</span>
            <select id="baKwMode" style="width:auto;padding:2px 6px;font-size:11px">
              <option value="append">Append</option>
              <option value="remove">Remove</option>
            </select>
          </span>
          <input id="baKwText" type="text" placeholder="comma, separated..." />
        </label>
        <label class="field">
          <span class="label-row">
            <span>Title Text</span>
            <select id="baTitleMode" style="width:auto;padding:2px 6px;font-size:11px">
              <option value="prefix">Prepend</option>
              <option value="suffix">Append</option>
            </select>
          </span>
          <input id="baTitleText" type="text" placeholder="Prefix or suffix..." />
        </label>
        <label class="field">
          <span>Category</span>
          <select id="baCat"></select>
        </label>
        <label class="field">
          <span>Generative AI</span>
          <select id="baAi">
            <option value="keep">Keep</option>
            <option value="true">Set Yes</option>
            <option value="false">Set No</option>
          </select>
        </label>
        <button id="baApplyBtn" type="button" class="btn-primary">Bulk Apply</button>
      </div>
    </section>

    <div id="grid" class="grid"></div>
  </main>

  <aside>
    <div class="aside-details" style="display:flex;flex-direction:column;gap:14px">
      <div>
        <div class="submeta" style="margin-bottom:6px">Platform Preset</div>
        <div class="presets" id="presetSwitcher"></div>
        <p id="presetDesc" class="submeta" style="margin:8px 0 0;line-height:1.45"></p>
      </div>
      <div class="panel" style="padding:10px;background:var(--bg)">
        <div class="row-between" style="margin-bottom:6px">
          <span class="submeta" style="font-weight:600">Global AI Disclosure</span>
          <span id="globalAiCount" class="submeta mono" style="color:#7DD3FC">0/0</span>
        </div>
        <button id="globalAiBtn" type="button" style="width:100%" class="ai-toggle">Mark All Generative AI</button>
      </div>
      <div class="stat-grid">
        <button type="button" class="stat" data-filter="all"><span class="num mono" id="statTotal">0</span><span class="lbl">Files</span></button>
        <button type="button" class="stat" data-filter="ready"><span class="num mono" id="statReady" style="color:#86EFAC">0</span><span class="lbl">Ready</span></button>
        <button type="button" class="stat" data-filter="incomplete"><span class="num mono" id="statIncomplete" style="color:#FDE68A">0</span><span class="lbl">Incomplete</span></button>
        <button type="button" class="stat" data-filter="error"><span class="num mono" id="statError" style="color:#FCA5A5">0</span><span class="lbl">Errors</span></button>
      </div>
      <label class="check-inline"><input id="includeAiCol" type="checkbox" /> Include Generative AI column in CSV</label>
      <label class="check-inline"><input id="includeBomCol" type="checkbox" checked /> Include UTF-8 BOM (Excel safe)</label>
    </div>
    <div class="aside-actions">
      <button id="exportCsvBtn" type="button" class="btn-primary" style="flex:1">Download CSV</button>
      <button id="copyCsvBtn" type="button" class="btn-navy" style="flex:1">Copy CSV</button>
    </div>
  </aside>
</div>

<div id="inspectModal" class="modal-bg" role="dialog" aria-modal="true" aria-label="Inspect Metadata">
  <div class="modal">
    <div class="modal-head">
      <strong id="inspectTitle" style="font-size:14px">Inspect Metadata</strong>
      <button id="closeInspectBtn" type="button" class="btn-sm">Close</button>
    </div>
    <div id="inspectBody" class="modal-body"></div>
    <div class="modal-foot">
      <button id="loadXmpBtn" type="button" class="btn-navy" style="display:none">Load XMP into Card</button>
      <button id="inspectEmbedBtn" type="button" class="btn-primary">Embed &amp; Download JPG</button>
    </div>
  </div>
</div>

<div id="toast" class="toast" role="status" aria-live="polite">
  <span id="toastText"></span>
  <button id="toastClose" type="button" class="toast-close" aria-label="Dismiss">&times;</button>
</div>

<script>
(() => {
  'use strict';

  const PRESETS = ${presetsJson};
  const DRAFT_KEY = 'roy-metadata-pro:drafts:v1';
  const PLATFORM_KEY = 'roy-metadata-pro:platform:v1';
  const XMP_HDR = 'http://ns.adobe.com/xap/1.0/\\0';

  const $ = (id) => document.getElementById(id);
  const escHtml = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const escXml = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  const safeRevoke = (url) => { if (url) { try { URL.revokeObjectURL(url); } catch {} } };

  const loadJson = (key, fallback) => {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch { return fallback; }
  };
  const saveJson = (key, value) => {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch {}
  };
  const loadPlatform = () => {
    try {
      const p = window.localStorage.getItem(PLATFORM_KEY);
      if (p === 'adobe' || p === 'shutterstock' || p === 'freepik' || p === 'vecteezy' || p === 'dreamstime') return p;
    } catch {}
    return 'adobe';
  };

  const state = {
    items: [],
    platform: loadPlatform(),
    search: '',
    filter: 'all',
    bulkScope: 'all',
    drafts: loadJson(DRAFT_KEY, {}),
    undoSnapshot: null,
    activeInspect: null,
  };

  let toastTimer = null;
  const toast = (msg, tone = 'info') => {
    const el = $('toast');
    $('toastText').textContent = msg;
    el.className = 'toast open ' + tone;
    el.setAttribute('role', tone === 'error' ? 'alert' : 'status');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = 'toast'; }, tone === 'error' ? 4500 : 2800);
  };
  $('toastClose').onclick = () => { clearTimeout(toastTimer); $('toast').className = 'toast'; };

  const draftKeyFor = (name, size) => name + '::' + size;
  const saveDraft = (it) => {
    state.drafts[draftKeyFor(it.filename, it.size)] = {
      title: it.title, description: it.description, keywords: it.keywords,
      category: it.category, illustration: it.illustration,
      generativeAi: it.generativeAi, prompt: it.prompt, updatedAt: Date.now()
    };
    saveJson(DRAFT_KEY, state.drafts);
    updateDraftButton();
  };
  const updateDraftButton = () => {
    const count = Object.keys(state.drafts).length;
    const btn = $('clearDraftsBtn');
    btn.textContent = count > 0 ? 'Clear Drafts (' + count + ')' : 'Clear Drafts';
    btn.disabled = count === 0;
  };

  const downloadBlobSafe = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => safeRevoke(url), 1000);
  };

  const parseKw = (raw) => {
    const list = String(raw || '').split(/[,;\\n]+/).map(s => s.trim().replace(/\\s+/g, ' ')).filter(Boolean);
    const seen = new Set(), unique = [];
    for (const k of list) {
      const low = k.toLowerCase();
      if (!seen.has(low)) { seen.add(low); unique.push(k); }
    }
    return { list, unique, dupes: list.length - unique.length };
  };

  const validate = (item) => {
    const p = PRESETS[state.platform];
    const kw = parseKw(item.keywords);
    const t = String(item.title || '').trim();
    let titleIssue = null, err = false;
    const issues = [];
    if (!t) { titleIssue = 'empty'; issues.push('Title empty'); }
    else if (t.length > 200) { titleIssue = 'over-200'; issues.push('Title > 200'); err = true; }
    else if (t.length > p.titleMaxLength) { titleIssue = 'over-preset'; issues.push('Title > ' + p.titleMaxLength); err = true; }
    let kwTier = 'mid';
    if (kw.list.length > p.maxKeywords || kw.list.length > 50) { kwTier = 'high'; issues.push('Over max kw'); err = true; }
    else if (kw.list.length < p.minKeywords) { kwTier = 'low'; issues.push('Low keywords'); }
    else if (kw.list.length >= 25 && kw.list.length <= p.maxKeywords) { kwTier = 'optimal'; }
    if (kw.dupes > 0) issues.push(kw.dupes + ' dup');
    if (p.categoryRequired && !item.category) issues.push('No category');
    if (err) return { status: 'error', label: titleIssue === 'over-200' ? 'Title > 200' : 'Limit Exceeded', titleIssue, kwCount: kw.list.length, dupes: kw.dupes, kwTier, tLen: t.length };
    if (issues.length) return { status: 'incomplete', label: issues[0], titleIssue, kwCount: kw.list.length, dupes: kw.dupes, kwTier, tLen: t.length };
    return { status: 'ready', label: kwTier === 'optimal' ? 'Optimal' : 'Ready', titleIssue, kwCount: kw.list.length, dupes: 0, kwTier, tLen: t.length };
  };

  const fileToTitle = (name) => {
    const b = String(name || '').replace(/\\.[^/.]+$/, '').replace(/[_-]+/g, ' ').replace(/\\s+/g, ' ').trim();
    return b ? b.charAt(0).toUpperCase() + b.slice(1) : '';
  };
  const formatSize = (b) => b < 1048576 ? (Math.max(0, b) / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(2) + ' MB';

  const startsAscii = (bytes, off, str) => {
    if (off + str.length > bytes.length) return false;
    for (let i = 0; i < str.length; i++) if (bytes[off + i] !== str.charCodeAt(i)) return false;
    return true;
  };
  const readU16 = (b, o, le) => o + 1 >= b.length ? 0 : (le ? (b[o] | (b[o + 1] << 8)) : ((b[o] << 8) | b[o + 1]));
  const readU32 = (b, o, le) => o + 3 >= b.length ? 0 : (le ? ((b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0) : (((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0));

  function parseExifTags(payload) {
    const tags = {};
    if (!startsAscii(payload, 0, 'Exif\\0\\0')) return tags;
    const t0 = 6;
    if (t0 + 8 > payload.length) return tags;
    const le = payload[t0] === 0x49 && payload[t0 + 1] === 0x49;
    const be = payload[t0] === 0x4D && payload[t0 + 1] === 0x4D;
    if ((!le && !be) || readU16(payload, t0 + 2, le) !== 42) return tags;
    const dir = t0 + readU32(payload, t0 + 4, le);
    if (dir + 2 > payload.length) return tags;
    const count = Math.min(readU16(payload, dir, le), 100);
    const map = { 0x010E: 'ImageDescription', 0x010F: 'Make', 0x0110: 'Model', 0x0131: 'Software', 0x0132: 'DateTime', 0x013B: 'Artist', 0x8298: 'Copyright' };
    for (let i = 0; i < count; i++) {
      const eo = dir + 2 + i * 12;
      if (eo + 12 > payload.length) break;
      const name = map[readU16(payload, eo, le)];
      if (!name) continue;
      if (readU16(payload, eo + 2, le) !== 2) continue;
      const len = readU32(payload, eo + 4, le);
      if (!len || len > 4096) continue;
      const slice = len <= 4 ? payload.slice(eo + 8, eo + 8 + len) : payload.slice(t0 + readU32(payload, eo + 8, le), t0 + readU32(payload, eo + 8, le) + len);
      const val = new TextDecoder('utf-8', { fatal: false }).decode(slice).replace(/\\0+$/g, '').trim();
      if (val) tags[name] = val;
    }
    return tags;
  }

  async function inspectJpg(blob) {
    const out = { valid: false, xmp: null, exif: {}, comments: [], segments: [] };
    try {
      const bytes = new Uint8Array(await blob.slice(0, Math.min(blob.size, 2000000)).arrayBuffer());
      if (bytes.length < 4 || bytes[0] !== 0xFF || bytes[1] !== 0xD8) return out;
      out.valid = true;
      let off = 2;
      while (off + 1 < bytes.length) {
        if (bytes[off] !== 0xFF) break;
        while (off < bytes.length && bytes[off] === 0xFF) off++;
        if (off >= bytes.length) break;
        const m = bytes[off++];
        if (m === 0xD9 || m === 0xDA) break;
        if (m === 0x00 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) continue;
        if (off + 1 >= bytes.length) break;
        const len = (bytes[off] << 8) | bytes[off + 1];
        if (len < 2) break;
        const payload = bytes.slice(off + 2, Math.min(bytes.length, off + len));
        const hex = '0xFF' + m.toString(16).toUpperCase().padStart(2, '0');
        let note = len + ' B';
        if (m === 0xE1 && startsAscii(payload, 0, XMP_HDR)) {
          const xml = new TextDecoder('utf-8', { fatal: false }).decode(payload.slice(XMP_HDR.length)).replace(/\\0+$/g, '').trim();
          const t = (xml.match(/<dc:title[^>]*>[\\s\\S]*?<rdf:li[^>]*>([\\s\\S]*?)<\\/rdf:li>/i) || [])[1] || '';
          const d = (xml.match(/<dc:description[^>]*>[\\s\\S]*?<rdf:li[^>]*>([\\s\\S]*?)<\\/rdf:li>/i) || [])[1] || '';
          const sb = (xml.match(/<dc:subject[^>]*>([\\s\\S]*?)<\\/dc:subject>/i) || [])[1] || '';
          const kws = Array.from(sb.matchAll(/<rdf:li[^>]*>([\\s\\S]*?)<\\/rdf:li>/gi)).map(x => x[1].trim()).filter(Boolean);
          out.xmp = { title: t.trim(), desc: d.trim(), keywords: kws, raw: xml };
          note = 'APP1 XMP';
        } else if (m === 0xE1 && startsAscii(payload, 0, 'Exif\\0\\0')) {
          out.exif = Object.assign(out.exif, parseExifTags(payload));
          note = 'APP1 Exif';
        } else if (m === 0xED) {
          note = 'APP13 IPTC';
        } else if (m === 0xFE) {
          const c = new TextDecoder('utf-8', { fatal: false }).decode(payload).replace(/\\0+$/g, '').trim();
          if (c) out.comments.push(c);
          note = 'Comment';
        }
        out.segments.push({ hex, len: len + 2, note });
        off += len;
      }
    } catch {}
    return out;
  }

  async function embedXmp(item) {
    if (!item || item.format !== 'JPG' || !item.sourceFile) {
      toast('XMP embedding requires an original JPG file.', 'error');
      return;
    }
    const kws = parseKw(item.keywords).unique;
    const kwXml = kws.map(k => '<rdf:li>' + escXml(k) + '</rdf:li>').join('');
    const xml = '<?xpacket begin="\\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>' +
      '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
      '<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:CreatorTool="Roy Metadata Pro">' +
      (item.title.trim() ? '<dc:title><rdf:Alt><rdf:li xml:lang="x-default">' + escXml(item.title.trim()) + '</rdf:li></rdf:Alt></dc:title>' : '') +
      (item.description.trim() ? '<dc:description><rdf:Alt><rdf:li xml:lang="x-default">' + escXml(item.description.trim()) + '</rdf:li></rdf:Alt></dc:description>' : '') +
      (kwXml ? '<dc:subject><rdf:Bag>' + kwXml + '</rdf:Bag></dc:subject>' : '') +
      (item.generativeAi ? '<dc:rights><rdf:Alt><rdf:li xml:lang="x-default">Generative AI Asset</rdf:li></rdf:Alt></dc:rights>' : '') +
      '</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>';

    const saveSidecar = (reason) => {
      const xmpName = item.filename.replace(/\\.jpe?g$/i, '') + '.xmp';
      downloadBlobSafe(new Blob([xml], { type: 'application/rdf+xml;charset=utf-8' }), xmpName);
      toast(reason + ' Saved sidecar ' + xmpName + ' instead.', 'error');
    };

    try {
      const enc = new TextEncoder();
      const hBytes = enc.encode(XMP_HDR), xBytes = enc.encode(xml);
      const segLen = 2 + hBytes.length + xBytes.length;
      if (segLen > 65535) { saveSidecar('XMP exceeds 64 KB APP1 limit.'); return; }
      const seg = new Uint8Array(2 + segLen);
      seg[0] = 0xFF; seg[1] = 0xE1; seg[2] = (segLen >> 8) & 0xFF; seg[3] = segLen & 0xFF;
      seg.set(hBytes, 4); seg.set(xBytes, 4 + hBytes.length);

      const bytes = new Uint8Array(await item.sourceFile.arrayBuffer());
      if (bytes.length < 4 || bytes[0] !== 0xFF || bytes[1] !== 0xD8) { saveSidecar('Invalid JPEG header.'); return; }
      let off = 2, rStart = -1, rEnd = -1, ins = 2;
      while (off + 1 < bytes.length) {
        const mStart = off;
        if (bytes[off] !== 0xFF) break;
        while (off < bytes.length && bytes[off] === 0xFF) off++;
        if (off >= bytes.length) break;
        const m = bytes[off++];
        if (m === 0xD9 || m === 0xDA) break;
        if (m === 0x00 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) continue;
        if (off + 1 >= bytes.length) break;
        const l = (bytes[off] << 8) | bytes[off + 1];
        if (l < 2 || off + l > bytes.length) { saveSidecar('Corrupted JPEG segment.'); return; }
        if (m === 0xE1 && startsAscii(bytes, off + 2, XMP_HDR)) { rStart = mStart; rEnd = off + l; break; }
        if (m === 0xE0 || m === 0xE1) ins = off + l;
        off += l;
      }
      const pre = bytes.subarray(0, rStart !== -1 ? rStart : ins);
      const post = bytes.subarray(rStart !== -1 ? rEnd : ins);
      const out = new Uint8Array(pre.length + seg.length + post.length);
      out.set(pre, 0); out.set(seg, pre.length); out.set(post, pre.length + seg.length);
      const outBlob = new Blob([out], { type: 'image/jpeg' });
      const outName = item.filename.replace(/\\.jpe?g$/i, '') + '-xmp.jpg';
      downloadBlobSafe(outBlob, outName);
      item.jpgMeta = await inspectJpg(outBlob);
      toast('Embedded XMP & downloaded ' + outName, 'success');
    } catch {
      saveSidecar('Unable to patch JPEG.');
    }
  }

  function openInspect(item) {
    state.activeInspect = item;
    const m = item.jpgMeta || { valid: false, segments: [], comments: [], exif: {}, xmp: null };
    const exifEntries = Object.entries(m.exif || {});
    $('inspectTitle').textContent = 'Inspect Metadata — ' + item.filename;
    $('loadXmpBtn').style.display = m.xmp && (m.xmp.title || m.xmp.desc || m.xmp.keywords.length) ? 'inline-block' : 'none';
    $('inspectBody').innerHTML = !m.valid ? '<p class="submeta">No valid JPEG APP1/XMP/COM markers found.</p>' :
      '<details class="acc" open><summary>XMP Dublin Core (APP1)</summary>' + (m.xmp ?
        '<p class="submeta" style="margin:8px 0 0"><strong style="color:#F8FAFC">dc:title:</strong> ' + escHtml(m.xmp.title || '—') +
        '<br/><strong style="color:#F8FAFC">dc:description:</strong> ' + escHtml(m.xmp.desc || '—') +
        '<br/><strong style="color:#F8FAFC">dc:subject:</strong> ' + escHtml(m.xmp.keywords.join(', ') || '—') + '</p>' +
        '<pre>' + escHtml(m.xmp.raw) + '</pre>' : '<p class="submeta" style="margin:8px 0 0">No existing XMP packet found.</p>') + '</details>' +
      '<details class="acc"' + (exifEntries.length ? ' open' : '') + '><summary>Exif Text Tags — ' + exifEntries.length + '</summary>' +
      (exifEntries.length ? '<pre>' + exifEntries.map(([k, v]) => escHtml(k + ': ' + v)).join('\\n') + '</pre>' : '<p class="submeta" style="margin:8px 0 0">No ASCII Exif tags found.</p>') + '</details>' +
      '<details class="acc"' + (m.comments.length ? ' open' : '') + '><summary>Comments (COM) — ' + m.comments.length + '</summary>' +
      (m.comments.length ? '<pre>' + escHtml(m.comments.join('\\n---\\n')) + '</pre>' : '<p class="submeta" style="margin:8px 0 0">No comments found.</p>') + '</details>' +
      '<details class="acc"><summary>JPEG Segments — ' + m.segments.length + ' markers</summary><pre>' +
      m.segments.map(s => s.hex + ' · ' + s.len + ' bytes · ' + s.note).join('\\n') + '</pre></details>';
    $('inspectModal').classList.add('open');
  }
  const closeModals = () => {
    $('inspectModal').classList.remove('open');
    state.activeInspect = null;
  };
  $('closeInspectBtn').onclick = closeModals;
  $('inspectModal').onclick = (e) => { if (e.target === $('inspectModal')) closeModals(); };
  $('inspectEmbedBtn').onclick = () => { if (state.activeInspect) embedXmp(state.activeInspect); };
  $('loadXmpBtn').onclick = () => {
    const it = state.activeInspect;
    if (!it || !it.jpgMeta || !it.jpgMeta.xmp) return;
    if (it.jpgMeta.xmp.title) it.title = it.jpgMeta.xmp.title;
    if (it.jpgMeta.xmp.desc) it.description = it.jpgMeta.xmp.desc;
    if (it.jpgMeta.xmp.keywords.length) it.keywords = it.jpgMeta.xmp.keywords.join(', ');
    saveDraft(it);
    closeModals();
    render();
    toast('Loaded XMP tags into ' + it.filename, 'success');
  };

  async function addFiles(fileList) {
    const all = Array.from(fileList || []);
    const files = all.filter(f => /\\.(jpe?g|png|eps)$/i.test(f.name));
    if (!files.length) { toast('No supported JPG, PNG, or EPS files found.', 'error'); return; }
    $('progressBar').style.display = 'flex';
    let restored = 0;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const pct = Math.round(((i + 1) / files.length) * 100);
      $('progressLabel').textContent = 'Reading ' + file.name;
      $('progressStats').textContent = (i + 1) + ' / ' + files.length + ' · ' + pct + '%';
      $('progressFill').style.width = pct + '%';
      const isEps = /\\.eps$/i.test(file.name);
      const isJpg = /\\.jpe?g$/i.test(file.name);
      const draft = state.drafts[draftKeyFor(file.name, file.size)];
      if (draft) restored++;
      const jpgMeta = isJpg ? await inspectJpg(file) : null;
      const item = {
        id: Date.now() + '-' + Math.random().toString(36).slice(2, 9),
        filename: file.name, size: file.size, sourceFile: file,
        format: isEps ? 'EPS' : (/\\.png$/i.test(file.name) ? 'PNG' : 'JPG'),
        dims: isEps ? 'Vector EPS' : 'Loading...',
        previewUrl: isEps ? null : URL.createObjectURL(file),
        title: (draft && draft.title != null) ? draft.title : ((jpgMeta && jpgMeta.xmp && jpgMeta.xmp.title) || fileToTitle(file.name)),
        description: (draft && draft.description != null) ? draft.description : ((jpgMeta && jpgMeta.xmp && jpgMeta.xmp.desc) || ''),
        keywords: (draft && draft.keywords != null) ? draft.keywords : ((jpgMeta && jpgMeta.xmp && jpgMeta.xmp.keywords.length) ? jpgMeta.xmp.keywords.join(', ') : ''),
        category: (draft && draft.category) || '',
        illustration: draft ? Boolean(draft.illustration) : isEps,
        generativeAi: draft ? Boolean(draft.generativeAi) : false,
        prompt: (draft && draft.prompt) || '',
        selected: false, jpgMeta
      };
      if (isEps) {
        try {
          const text = new TextDecoder('latin1').decode(await file.slice(0, 65536).arrayBuffer());
          const m = text.match(/%%(?:HiRes)?BoundingBox:\\s*(-?[\\d.]+)\\s+(-?[\\d.]+)\\s+(-?[\\d.]+)\\s+(-?[\\d.]+)/);
          if (m) item.dims = Math.round(Math.abs(+m[3]-+m[1])) + ' × ' + Math.round(Math.abs(+m[4]-+m[2])) + ' pt';
        } catch {}
      } else {
        const img = new Image();
        img.onload = () => { item.dims = img.naturalWidth + ' × ' + img.naturalHeight + ' px'; render(); };
        img.onerror = () => { item.dims = 'Preview error'; render(); };
        img.src = item.previewUrl;
      }
      state.items.push(item);
      if (i % 3 === 2) { render(); await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); }
    }
    setTimeout(() => { $('progressBar').style.display = 'none'; }, 350);
    render();
    toast('Added ' + files.length + ' file(s)' + (restored ? ' · ' + restored + ' draft restored' : ''), 'success');
  }

  const getVisibleItems = () => {
    const q = state.search.trim().toLowerCase();
    return state.items.filter(it => {
      if (state.filter !== 'all' && validate(it).status !== state.filter) return false;
      if (!q) return true;
      return (it.filename + ' ' + it.title + ' ' + it.description + ' ' + it.keywords).toLowerCase().includes(q);
    });
  };

  function render() {
    updateDraftButton();
    const preset = PRESETS[state.platform];
    $('presetSwitcher').innerHTML = ['adobe', 'shutterstock', 'freepik', 'vecteezy', 'dreamstime'].map(id =>
      '<button type="button" data-p="' + id + '" class="' + (state.platform === id ? 'active' : '') + '">' + escHtml(id === 'adobe' ? 'Adobe' : PRESETS[id].shortName) + '</button>'
    ).join('');
    $('presetSwitcher').querySelectorAll('button').forEach(btn => {
      btn.onclick = () => {
        state.platform = btn.dataset.p;
        try { window.localStorage.setItem(PLATFORM_KEY, state.platform); } catch {}
        render();
      };
    });
    $('presetDesc').textContent = preset.description;

    const dz = $('dropzone');
    if (state.items.length === 0) {
      dz.classList.remove('compact');
      $('dropzoneContent').innerHTML = '<strong style="font-size:17px">Drop JPG, PNG, or EPS files here</strong><p class="submeta" style="margin:6px 0 0">Processed 100% locally in your browser with zero uploads. Drafts auto-save locally.</p>';
      $('toolbar').style.display = 'none';
      $('bulkApplyPanel').style.display = 'none';
    } else {
      dz.classList.add('compact');
      $('dropzoneContent').innerHTML = '<span><strong>Add more files</strong> <span class="submeta">(JPG, PNG, EPS)</span></span><span class="submeta">Drop or click</span>';
      $('toolbar').style.display = 'flex';
      $('bulkApplyPanel').style.display = 'block';
    }

    let ready = 0, inc = 0, err = 0, sel = 0, ai = 0;
    state.items.forEach(it => {
      const v = validate(it);
      if (v.status === 'ready') ready++;
      else if (v.status === 'error') err++;
      else inc++;
      if (it.selected) sel++;
      if (it.generativeAi) ai++;
    });
    if (sel === 0) state.bulkScope = 'all';
    $('statTotal').textContent = state.items.length;
    $('statReady').textContent = ready;
    $('statIncomplete').textContent = inc;
    $('statError').textContent = err;
    document.querySelectorAll('.stat[data-filter]').forEach(el => {
      el.classList.toggle('active', el.dataset.filter === state.filter);
    });
    $('globalAiCount').textContent = ai + '/' + state.items.length;
    const allAi = state.items.length > 0 && ai === state.items.length;
    $('globalAiBtn').className = 'ai-toggle' + (allAi ? ' active' : '');
    $('globalAiBtn').textContent = allAi ? 'Generative AI Asset: All On' : (ai > 0 ? 'Mark All Generative AI (' + ai + ' On)' : 'Mark All Generative AI');
    $('globalAiBtn').disabled = state.items.length === 0;
    $('selectionCount').textContent = sel ? sel + ' selected' : state.items.length + ' total';
    $('exportCsvBtn').disabled = state.items.length === 0;
    $('copyCsvBtn').disabled = state.items.length === 0;
    $('undoBulkBtn').style.display = state.undoSnapshot ? 'inline-block' : 'none';

    $('bulkScopeSelected').disabled = sel === 0;
    $('bulkScopeSelected').className = 'btn-sm' + (state.bulkScope === 'selected' ? ' btn-navy' : '');
    $('bulkScopeAll').className = 'btn-sm' + (state.bulkScope === 'all' ? ' btn-navy' : '');
    $('bulkScopeSelected').textContent = 'Selected (' + sel + ')';
    $('bulkScopeAll').textContent = 'All (' + state.items.length + ')';
    $('bulkScopeHint').textContent = 'Targeting ' + (state.bulkScope === 'selected' ? sel : state.items.length) + ' item(s)';
    $('baCat').innerHTML = '<option value="">Keep current</option>' + preset.categories.map(c => '<option value="' + escHtml(c.value) + '">' + escHtml(c.label) + '</option>').join('');

    const visible = getVisibleItems();
    const grid = $('grid');
    grid.innerHTML = '';

    if (state.items.length > 0 && visible.length === 0) {
      grid.innerHTML = '<div class="panel empty-filtered" style="grid-column:1/-1">No files match the current search or filter. <button type="button" id="resetFilterBtn" class="btn-sm" style="margin-left:8px">Reset</button></div>';
      $('resetFilterBtn').onclick = () => { state.search = ''; state.filter = 'all'; $('searchInput').value = ''; render(); };
      return;
    }

    visible.forEach(item => {
      const v = validate(item);
      const card = document.createElement('article');
      card.className = 'card' + (item.selected ? ' selected' : '');
      const statusCls = v.status === 'ready' ? 'status-ready' : v.status === 'error' ? 'status-error' : 'status-incomplete';
      const kwCls = v.kwTier === 'high' ? 'status-error' : v.kwTier === 'optimal' ? 'status-ready' : v.kwTier === 'low' ? 'status-incomplete' : 'status-mid';
      const kwLabel = v.kwTier === 'optimal' ? v.kwCount + '/' + preset.maxKeywords + ' Optimal' : v.kwCount + '/' + preset.maxKeywords + ' kw';
      const catOpts = '<option value="">Select category...</option>' + preset.categories.map(c =>
        '<option value="' + escHtml(c.value) + '"' + (item.category === c.value ? ' selected' : '') + '>' + escHtml(c.label) + '</option>'
      ).join('');
      const safeName = escHtml(item.filename);
      const titleInputCls = (v.titleIssue === 'over-200' || v.titleIssue === 'over-preset') ? 'is-err' : (v.titleIssue === 'empty' ? 'is-warn' : '');
      const titleMsg = v.titleIssue === 'empty' ? '<span class="warn-line">Title is empty</span>' : v.titleIssue === 'over-200' ? '<span class="err-line">Title exceeds 200 chars</span>' : v.titleIssue === 'over-preset' ? '<span class="err-line">Exceeds ' + preset.titleMaxLength + ' char limit</span>' : '';
      const kwInputCls = v.kwTier === 'high' ? 'is-err' : v.dupes > 0 ? 'is-warn' : v.kwTier === 'optimal' ? 'is-ok' : '';
      card.innerHTML =
        '<div class="thumb">' +
          (item.previewUrl ? '<img src="' + item.previewUrl + '" alt="' + safeName + '" />' : '<div class="eps-box"><strong>EPS</strong><span>' + escHtml(item.dims) + '</span></div>') +
          '<input type="checkbox" class="thumb-check" ' + (item.selected ? 'checked' : '') + ' aria-label="Select ' + safeName + '" />' +
          '<button type="button" class="thumb-remove" aria-label="Remove">Remove</button>' +
        '</div>' +
        '<div class="card-body">' +
          '<div class="card-meta">' +
            '<div style="min-width:0"><div class="filename" title="' + safeName + '">' + safeName + '</div><div class="submeta mono">' + escHtml(item.dims) + ' · ' + formatSize(item.size) + '</div></div>' +
            '<span class="badge ' + statusCls + '">' + escHtml(v.label) + '</span>' +
          '</div>' +
          '<label class="field"><span class="label-row"><span>Title</span><span class="mono">' + v.tLen + '/' + preset.titleMaxLength + '</span></span><input type="text" data-k="title" class="' + titleInputCls + '" value="' + escHtml(item.title) + '" />' + titleMsg + '</label>' +
          '<label class="field"><span class="label-row"><span>Description</span><span class="mono">' + item.description.length + '/' + preset.descriptionMaxLength + '</span></span><input type="text" data-k="description" value="' + escHtml(item.description) + '" /></label>' +
          '<label class="field"><span class="label-row"><span>Keywords</span><span style="display:flex;gap:4px;align-items:center"><span class="badge ' + kwCls + ' mono">' + kwLabel + '</span>' + (v.dupes > 0 ? '<span class="badge status-incomplete">' + v.dupes + ' dup</span>' : '') + '</span></span><textarea data-k="keywords" class="' + kwInputCls + '" placeholder="keyword one, keyword two, ...">' + escHtml(item.keywords) + '</textarea></label>' +
          '<div class="row-between"><span class="submeta">Optimal: 25–' + Math.min(50, preset.maxKeywords) + '</span><button type="button" class="btn-sm clean-btn">Clean Keywords</button></div>' +
          '<label class="field"><span>Category</span><select data-k="category">' + catOpts + '</select></label>' +
          (state.platform === 'freepik' ? '<label class="field"><span>Prompt (Optional)</span><textarea data-k="prompt" style="min-height:48px" placeholder="Optional Freepik prompt...">' + escHtml(item.prompt) + '</textarea></label>' : '') +
          '<div class="card-footer"><label class="check-inline"><input type="checkbox" class="ill-check"' + (item.illustration ? ' checked' : '') + ' /> Illustration</label><button type="button" class="ai-toggle' + (item.generativeAi ? ' active' : '') + '">Generative AI Asset: ' + (item.generativeAi ? 'Yes' : 'No') + '</button></div>' +
          (item.format === 'JPG' ? '<div style="display:flex;gap:6px"><button type="button" class="btn-sm inspect-btn" style="flex:1">Inspect Metadata</button><button type="button" class="btn-sm btn-navy embed-btn" style="flex:1">Embed &amp; Download JPG</button></div>' : '') +
        '</div>';
      card.querySelector('.thumb-check').onchange = (e) => { item.selected = e.target.checked; render(); };
      card.querySelector('.ill-check').onchange = (e) => { item.illustration = e.target.checked; saveDraft(item); };
      if (item.format === 'JPG') {
        card.querySelector('.inspect-btn').onclick = () => openInspect(item);
        card.querySelector('.embed-btn').onclick = () => embedXmp(item);
      }
      card.querySelector('.thumb-remove').onclick = () => {
        safeRevoke(item.previewUrl);
        state.items = state.items.filter(x => x.id !== item.id);
        render();
      };
      card.querySelector('.clean-btn').onclick = () => {
        const res = parseKw(item.keywords);
        item.keywords = res.unique.join(', ');
        saveDraft(item);
        toast(res.dupes > 0 ? 'Removed ' + res.dupes + ' duplicate keyword(s)' : 'Keywords trimmed and cleaned', 'success');
        render();
      };
      card.querySelector('.ai-toggle').onclick = () => { item.generativeAi = !item.generativeAi; saveDraft(item); render(); };
      card.querySelectorAll('[data-k]').forEach(el => {
        el.oninput = (e) => {
          item[e.target.dataset.k] = e.target.value;
          saveDraft(item);
          if (e.target.dataset.k === 'category') render();
          else {
            const nv = validate(item);
            const badges = card.querySelectorAll('.badge');
            if (badges[0]) { badges[0].textContent = nv.label; badges[0].className = 'badge ' + (nv.status === 'ready' ? 'status-ready' : nv.status === 'error' ? 'status-error' : 'status-incomplete'); }
            if (badges[1]) {
              badges[1].textContent = nv.kwTier === 'optimal' ? nv.kwCount + '/' + preset.maxKeywords + ' Optimal' : nv.kwCount + '/' + preset.maxKeywords + ' kw';
              badges[1].className = 'badge mono ' + (nv.kwTier === 'high' ? 'status-error' : nv.kwTier === 'optimal' ? 'status-ready' : nv.kwTier === 'low' ? 'status-incomplete' : 'status-mid');
            }
          }
        };
      });
      grid.appendChild(card);
    });
  }

  // Prevent browser navigating when dropping files outside the dropzone
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => e.preventDefault());
  window.addEventListener('beforeunload', () => state.items.forEach(i => safeRevoke(i.previewUrl)));

  // Global keyboard shortcuts: Esc closes modals, Ctrl/Cmd+A selects visible cards outside inputs
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeModals(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
      const t = e.target;
      const tag = t && t.tagName ? t.tagName : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
      if ($('inspectModal').classList.contains('open')) return;
      const visible = getVisibleItems();
      if (!visible.length) return;
      e.preventDefault();
      visible.forEach(i => { i.selected = true; });
      render();
      toast('Selected ' + visible.length + ' card(s)', 'info');
    }
  });

  document.querySelectorAll('.stat[data-filter]').forEach(el => {
    el.onclick = () => { state.filter = el.dataset.filter; render(); };
  });
  $('dropzone').onclick = () => $('fileInput').click();
  $('dropzone').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('fileInput').click(); } };
  $('dropzone').ondragover = (e) => { e.preventDefault(); $('dropzone').classList.add('dragover'); };
  $('dropzone').ondragleave = () => $('dropzone').classList.remove('dragover');
  $('dropzone').ondrop = (e) => { e.preventDefault(); $('dropzone').classList.remove('dragover'); addFiles(e.dataTransfer.files); };
  $('fileInput').onchange = (e) => { addFiles(e.target.files); e.target.value = ''; };
  $('searchInput').oninput = (e) => { state.search = e.target.value; render(); };
  $('selectAllBtn').onclick = () => {
    const visible = getVisibleItems();
    if (!visible.length) return;
    const allSel = visible.every(i => i.selected);
    visible.forEach(i => { i.selected = !allSel; });
    render();
  };
  $('bulkScopeSelected').onclick = () => { state.bulkScope = 'selected'; render(); };
  $('bulkScopeAll').onclick = () => { state.bulkScope = 'all'; render(); };
  $('undoBulkBtn').onclick = () => {
    if (!state.undoSnapshot) return;
    state.items = state.undoSnapshot;
    state.undoSnapshot = null;
    state.items.forEach(saveDraft);
    render();
    toast('Restored previous metadata state', 'info');
  };
  $('baApplyBtn').onclick = () => {
    const targets = state.bulkScope === 'selected' ? state.items.filter(i => i.selected) : state.items;
    if (!targets.length) { toast('No items targeted for Bulk Apply.', 'error'); return; }
    state.undoSnapshot = state.items.map(i => Object.assign({}, i));
    const kwMode = $('baKwMode').value, kwText = $('baKwText').value.trim();
    const tMode = $('baTitleMode').value, tText = $('baTitleText').value;
    const cat = $('baCat').value, ai = $('baAi').value;
    targets.forEach(it => {
      if (tText) it.title = tMode === 'prefix' ? (tText + it.title) : (it.title + tText);
      if (kwText) {
        if (kwMode === 'append') it.keywords = parseKw([it.keywords, kwText].filter(Boolean).join(', ')).unique.join(', ');
        else {
          const rm = new Set(parseKw(kwText).list.map(k => k.toLowerCase()));
          it.keywords = parseKw(it.keywords).unique.filter(k => !rm.has(k.toLowerCase())).join(', ');
        }
      }
      if (cat) it.category = cat;
      if (ai !== 'keep') it.generativeAi = ai === 'true';
      saveDraft(it);
    });
    $('baKwText').value = ''; $('baTitleText').value = ''; $('baCat').value = ''; $('baAi').value = 'keep';
    toast('Bulk applied to ' + targets.length + ' item(s)', 'success');
    render();
  };
  $('globalAiBtn').onclick = () => {
    if (!state.items.length) return;
    const allAi = state.items.every(i => i.generativeAi);
    state.items.forEach(i => { i.generativeAi = !allAi; saveDraft(i); });
    toast(!allAi ? 'All items marked as Generative AI' : 'Cleared Generative AI flag on all items', 'info');
    render();
  };
  $('clearDraftsBtn').onclick = () => {
    state.drafts = {};
    try { window.localStorage.removeItem(DRAFT_KEY); } catch {}
    updateDraftButton();
    toast('Cleared saved localStorage drafts', 'info');
  };
  $('clearAllBtn').onclick = () => {
    state.items.forEach(i => safeRevoke(i.previewUrl));
    state.items = [];
    state.undoSnapshot = null;
    state.filter = 'all';
    state.search = '';
    $('searchInput').value = '';
    closeModals();
    state.drafts = {};
    try { window.localStorage.removeItem(DRAFT_KEY); } catch {}
    render();
    toast('Workspace and drafts cleared', 'info');
  };

  const buildCsv = () => {
    const p = PRESETS[state.platform];
    const includeAi = $('includeAiCol').checked;
    const includeBom = $('includeBomCol').checked;
    const esc = (v) => {
      const s = String(v == null ? '' : v);
      return /[",\\r\\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const header = includeAi ? p.csvHeaders.concat(['Generative AI']) : p.csvHeaders;
    const rows = [header];
    const selected = state.items.filter(i => i.selected);
    const list = selected.length ? selected : state.items;
    list.forEach(it => {
      const kws = parseKw(it.keywords).unique.slice(0, p.maxKeywords).join(', ');
      let r;
      if (state.platform === 'adobe') r = [it.filename, it.title.slice(0, p.titleMaxLength), kws, it.category];
      else if (state.platform === 'shutterstock') r = [it.filename, (it.description.trim() || it.title.trim()).slice(0, p.descriptionMaxLength), kws, it.category, 'no', 'no', it.illustration ? 'yes' : 'no'];
      else if (state.platform === 'freepik') r = [it.filename, it.title.slice(0, p.titleMaxLength), kws, it.prompt || ''];
      else r = [it.filename, it.title.slice(0, p.titleMaxLength), (it.description.trim() || it.title.trim()).slice(0, p.descriptionMaxLength), kws];
      if (includeAi) r.push(it.generativeAi ? 'yes' : 'no');
      rows.push(r);
    });
    return {
      csv: (includeBom ? '\\uFEFF' : '') + rows.map(r => r.map(esc).join(',')).join('\\r\\n'),
      count: list.length
    };
  };
  $('exportCsvBtn').onclick = () => {
    if (!state.items.length) { toast('Load at least one file before exporting CSV.', 'error'); return; }
    const { csv, count } = buildCsv();
    const fname = 'roy-metadata-' + state.platform + '-' + new Date().toISOString().slice(0, 10) + '.csv';
    downloadBlobSafe(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), fname);
    toast('Downloaded ' + count + ' row(s) to ' + fname, 'success');
  };
  $('copyCsvBtn').onclick = async () => {
    if (!state.items.length) { toast('Load at least one file before copying CSV.', 'error'); return; }
    const { csv, count } = buildCsv();
    let ok = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try { await navigator.clipboard.writeText(csv); ok = true; } catch {}
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = csv;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.top = '-9999px';
        document.body.appendChild(ta); ta.focus(); ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {}
    }
    toast(ok ? 'Copied ' + count + ' row(s) as RFC 4180 CSV' : 'Clipboard blocked — use Download CSV.', ok ? 'success' : 'error');
  };

  render();
})();
</script>
</body>
</html>`;
}

export function downloadStandaloneHtml(): void {
  downloadTextFile(buildStandaloneHtmlString(), 'roy-metadata-pro.html', 'text/html;charset=utf-8');
}
