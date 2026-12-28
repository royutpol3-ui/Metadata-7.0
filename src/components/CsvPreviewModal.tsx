import { Check, Copy, Download, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PLATFORM_PRESETS } from '../data/presets';
import { MediaItem, PlatformId } from '../types/metadata';
import {
  buildCsvRows,
  checkPlatformCsvReadiness,
  copyTextToClipboard,
  generateCsvString,
  getCsvFilename,
  platformAllowsBom,
  platformCsvDelimiter,
} from '../utils/csvExporter';

interface CsvPreviewModalProps {
  open: boolean;
  items: MediaItem[];
  platform: PlatformId;
  includeBom: boolean;
  includeAiColumn: boolean;
  extensionMode?: string;
  onClose: () => void;
  onDownload: () => void;
  onAutoFixIssues?: () => void;
}

export function CsvPreviewModal({
  open,
  items,
  platform,
  includeBom,
  includeAiColumn,
  extensionMode = 'keep',
  onClose,
  onDownload,
  onAutoFixIssues,
}: CsvPreviewModalProps) {
  const [view, setView] = useState<'table' | 'raw'>('table');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const preset = PLATFORM_PRESETS[platform];
  const rows = buildCsvRows(items, platform, includeAiColumn, extensionMode);
  const headers = rows[0] ?? [];
  const dataRows = rows.slice(1);
  const rawCsv = generateCsvString(items, platform, false, includeAiColumn, extensionMode);
  const filename = getCsvFilename(platform);
  const readinessReport = checkPlatformCsvReadiness(items, platform, extensionMode);
  const allowBom = platformAllowsBom(platform);

  const handleCopy = async () => {
    const csvToCopy = includeBom && allowBom ? `\uFEFF${rawCsv}` : rawCsv;
    const ok = await copyTextToClipboard(csvToCopy);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 dark:bg-black/70 p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-preview-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[85vh] rounded-lg bg-surface border border-line flex flex-col overflow-hidden animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 id="csv-preview-title" className="text-base font-semibold text-ink">
              CSV Preview — {preset.name}
            </h2>
            <p className="text-xs font-mono text-ink-muted mt-0.5 truncate">
              {filename} · {dataRows.length} {dataRows.length === 1 ? 'row' : 'rows'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 p-0.5 rounded-md bg-surface-subtle">
              <button
                type="button"
                onClick={() => setView('table')}
                className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer transition-colors ${
                  view === 'table' ? 'bg-accent-soft text-ink' : 'text-ink-muted hover:text-ink'
                }`}
              >
                Table
              </button>
              <button
                type="button"
                onClick={() => setView('raw')}
                className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer transition-colors ${
                  view === 'raw' ? 'bg-accent-soft text-ink' : 'text-ink-muted hover:text-ink'
                }`}
              >
                Raw CSV
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close CSV preview"
              className="w-8 h-8 rounded-md border border-line flex items-center justify-center text-ink-muted hover:text-ink hover:border-accent cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          className={`px-5 py-2.5 border-b border-line text-xs space-y-1.5 ${
            readinessReport.rowIssues.length > 0
              ? 'bg-amber-500/10 text-amber-800 dark:text-amber-200'
              : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          <p className="font-medium">
            {readinessReport.rowIssues.length > 0
              ? `${readinessReport.rowIssues.length}টি ফাইলে ${preset.shortName} ইরোর আসতে পারে:`
              : `${preset.shortName} CSV প্রস্তুত: Pure UTF-8${allowBom && includeBom ? ' (BOM)' : ' (no BOM)'}, LF, ${platformCsvDelimiter(platform) === ';' ? 'Semicolon (;), ' : ''}সঠিক ${headers.length}টি কলাম ও ভ্যালিড ফরম্যাট।`}
          </p>
          {readinessReport.rowIssues.length > 0 && (
            <div className="space-y-2">
              <ul className="space-y-0.5 text-[11px] max-h-24 overflow-y-auto pl-3 list-disc">
                {readinessReport.rowIssues.slice(0, 8).map((rowIssue, idx) => (
                  <li key={`${rowIssue.filename}-${idx}`}>
                    <span className="font-mono font-semibold">{rowIssue.filename}</span> —{' '}
                    {rowIssue.reasons.join(', ')}
                  </li>
                ))}
                {readinessReport.rowIssues.length > 8 && (
                  <li>…আরো {readinessReport.rowIssues.length - 8}টি ফাইল</li>
                )}
              </ul>
              {onAutoFixIssues && (
                <button
                  type="button"
                  onClick={onAutoFixIssues}
                  className="inline-flex items-center justify-center h-7 px-3 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer transition-colors"
                >
                  সব সমস্যা অটো-ঠিক করুন
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-auto p-5 bg-surface-subtle">
          {view === 'table' ? (
            <div className="overflow-x-auto border border-line rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-surface border-b border-line">
                    {headers.map((col) => (
                      <th
                        key={col}
                        className="px-3 py-2.5 font-semibold text-accent-text font-mono whitespace-nowrap"
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {dataRows.map((row, rowIdx) => (
                    <tr key={rowIdx} className="hover:bg-surface-subtle/80">
                      {row.map((cell, cellIdx) => (
                        <td
                          key={cellIdx}
                          className="px-3 py-2.5 text-ink/90 align-top max-w-[280px] truncate"
                          title={cell}
                        >
                          {cell || <span className="text-ink-muted/50">—</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <pre className="p-4 rounded-md bg-surface border border-line text-xs font-mono text-ink/90 whitespace-pre-wrap break-all leading-relaxed">
              {rawCsv}
            </pre>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-line flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-line bg-surface-subtle text-xs font-medium text-ink hover:border-accent transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
                Copy CSV
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              onDownload();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-accent text-xs font-semibold text-accent-ink hover:bg-accent-hover transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Download CSV
          </button>
        </div>
      </div>
    </div>
  );
}
