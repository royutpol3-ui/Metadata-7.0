import {
  ChevronDown,
  ChevronRight,
  Download,
  FileCode,
  Import,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { MediaItem } from '../types/metadata';
import { formatFileSize } from '../utils/fileParser';

interface InspectMetadataModalProps {
  item: MediaItem | null;
  onClose: () => void;
  onApplyFromXmp: (item: MediaItem) => void;
  onEmbedAndDownload: (item: MediaItem) => void;
}

function CollapsibleSection({
  title,
  meta,
  defaultOpen = true,
  children,
}: {
  title: string;
  meta?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="rounded-md bg-surface-subtle border border-line overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-surface-subtle transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          {open ? (
            <ChevronDown className="w-4 h-4 text-accent-text shrink-0" aria-hidden="true" />
          ) : (
            <ChevronRight className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
          )}
          <span className="text-[13px] font-semibold text-ink truncate">{title}</span>
        </div>
        {meta && (
          <span className="text-[11px] font-mono tabular-nums text-ink-muted whitespace-nowrap shrink-0">
            {meta}
          </span>
        )}
      </button>
      {open && <div className="px-3.5 py-3 border-t border-line">{children}</div>}
    </section>
  );
}

export function InspectMetadataModal({
  item,
  onClose,
  onApplyFromXmp,
  onEmbedAndDownload,
}: InspectMetadataModalProps) {
  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item) return null;

  const meta = item.jpegMeta;
  const exifEntries = meta ? Object.entries(meta.exif) : [];
  const hasAnyXmpData =
    meta?.xmp &&
    (meta.xmp.title ||
      meta.xmp.description ||
      meta.xmp.keywords.length > 0 ||
      meta.xmp.creators.length > 0 ||
      meta.xmp.rights ||
      meta.xmp.creatorTool ||
      meta.xmp.rating !== null);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 dark:bg-black/70 p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inspect-meta-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[86vh] rounded-lg bg-surface border border-line flex flex-col overflow-hidden animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 id="inspect-meta-title" className="text-base font-semibold text-ink truncate">
              Inspect Metadata — {item.filename}
            </h2>
            <p className="text-xs font-mono tabular-nums text-ink-muted mt-0.5">
              {item.format} ·{' '}
              {item.width && item.height
                ? `${item.width} × ${item.height} ${item.dimensionUnit}`
                : 'Unknown dimensions'}{' '}
              · {formatFileSize(item.fileSize)}
              {meta?.hasIptc ? ' · IPTC APP13 detected' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close metadata inspector"
            className="w-8 h-8 rounded-md border border-line flex items-center justify-center text-ink-muted hover:text-ink hover:border-accent cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-3">
          {!meta || !meta.isValidJpeg ? (
            <div className="rounded-md bg-surface-subtle border border-line p-4 text-sm text-ink-muted">
              {meta?.error ??
                'No JPEG APP1/XMP/COM header data available for this file format.'}
            </div>
          ) : (
            <>
              {/* XMP Section */}
              <CollapsibleSection
                title="XMP Dublin Core (APP1)"
                meta={meta.hasXmp ? `${meta.xmpByteLength} bytes` : 'Not found'}
                defaultOpen={true}
              >
                {hasAnyXmpData && meta.xmp ? (
                  <div className="flex flex-col gap-2.5 text-xs">
                    <div>
                      <span className="block text-ink-muted mb-0.5">dc:title</span>
                      <p className="text-ink">{meta.xmp.title || '—'}</p>
                    </div>
                    <div>
                      <span className="block text-ink-muted mb-0.5">dc:description</span>
                      <p className="text-ink">{meta.xmp.description || '—'}</p>
                    </div>
                    <div>
                      <span className="block text-ink-muted mb-0.5">
                        dc:subject ({meta.xmp.keywords.length})
                      </span>
                      <p className="text-ink leading-relaxed">
                        {meta.xmp.keywords.length > 0
                          ? meta.xmp.keywords.join(', ')
                          : '—'}
                      </p>
                    </div>
                    {(meta.xmp.creators.length > 0 ||
                      meta.xmp.rights ||
                      meta.xmp.creatorTool ||
                      meta.xmp.rating !== null) && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-line">
                        {meta.xmp.creators.length > 0 && (
                          <div>
                            <span className="block text-ink-muted">dc:creator</span>
                            <span className="text-ink">{meta.xmp.creators.join(', ')}</span>
                          </div>
                        )}
                        {meta.xmp.rights && (
                          <div>
                            <span className="block text-ink-muted">dc:rights</span>
                            <span className="text-ink">{meta.xmp.rights}</span>
                          </div>
                        )}
                        {meta.xmp.creatorTool && (
                          <div>
                            <span className="block text-ink-muted">xmp:CreatorTool</span>
                            <span className="text-ink">{meta.xmp.creatorTool}</span>
                          </div>
                        )}
                        {meta.xmp.rating !== null && (
                          <div>
                            <span className="block text-ink-muted">xmp:Rating</span>
                            <span className="text-amber-700 dark:text-amber-300 font-semibold">
                              {'★'.repeat(meta.xmp.rating)}
                              {'☆'.repeat(Math.max(0, 5 - meta.xmp.rating))} ({meta.xmp.rating}/5
                              {meta.xmp.ratingPercent !== null
                                ? ` · ${meta.xmp.ratingPercent}%`
                                : ''}
                              )
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                    <div className="pt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          onApplyFromXmp(item);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent-soft border border-accent/55 text-xs font-semibold text-ink hover:bg-accent-soft-hover transition-colors cursor-pointer"
                      >
                        <Import className="w-3.5 h-3.5 text-accent-text" aria-hidden="true" />
                        Load XMP Tags into Card
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-ink-muted">
                    No existing XMP packet was found inside this JPG. Clicking{' '}
                    <span className="text-ink font-medium">Embed &amp; Download JPG</span>{' '}
                    will insert a new APP1 XMP packet cleanly.
                  </p>
                )}
              </CollapsibleSection>

              {/* Exif Summary */}
              <CollapsibleSection
                title="Exif Text Tags (APP1)"
                meta={exifEntries.length > 0 ? `${exifEntries.length} tags` : meta.hasExif ? 'Header only' : 'Not found'}
                defaultOpen={exifEntries.length > 0}
              >
                {exifEntries.length > 0 ? (
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
                    {exifEntries.map(([key, val]) => (
                      <div key={key} className="min-w-0">
                        <dt className="text-ink-muted font-mono">{key}</dt>
                        <dd className="text-ink break-words">{val}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="text-xs text-ink-muted">
                    {meta.hasExif
                      ? 'An Exif APP1 header is present, with no standard ASCII summary tags in IFD0.'
                      : 'No Exif APP1 segment detected.'}
                  </p>
                )}
              </CollapsibleSection>

              {/* Comments */}
              <CollapsibleSection
                title="JPEG Comments (COM)"
                meta={meta.comments.length > 0 ? `${meta.comments.length}` : 'None'}
                defaultOpen={meta.comments.length > 0}
              >
                {meta.comments.length > 0 ? (
                  <ul className="flex flex-col gap-2 text-xs text-ink">
                    {meta.comments.map((comment, idx) => (
                      <li
                        key={idx}
                        className="rounded bg-surface px-3 py-2 font-mono whitespace-pre-wrap break-words"
                      >
                        {comment}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-ink-muted">No COM (0xFFFE) comment segments found.</p>
                )}
              </CollapsibleSection>

              {/* JPEG Marker Segment Map */}
              <CollapsibleSection
                title="Segment Map"
                meta={`${meta.segments.length} markers`}
                defaultOpen={false}
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-line text-ink-muted font-mono">
                        <th className="py-1.5 pr-3">Marker</th>
                        <th className="py-1.5 pr-3">Type</th>
                        <th className="py-1.5 pr-3 text-right">Offset</th>
                        <th className="py-1.5 pr-3 text-right">Bytes</th>
                        <th className="py-1.5">Detail</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/50 font-mono tabular-nums">
                      {meta.segments.map((seg, i) => (
                        <tr key={`${seg.offset}-${i}`}>
                          <td className="py-1.5 pr-3 text-accent-text whitespace-nowrap">
                            {seg.markerHex}
                          </td>
                          <td className="py-1.5 pr-3 text-ink whitespace-nowrap">
                            {seg.name}
                          </td>
                          <td className="py-1.5 pr-3 text-right text-ink-muted">
                            {seg.offset}
                          </td>
                          <td className="py-1.5 pr-3 text-right text-ink-muted">
                            {seg.length}
                          </td>
                          <td className="py-1.5 text-ink-muted font-sans truncate max-w-[220px]">
                            {seg.detail}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CollapsibleSection>

              {/* Raw XMP XML */}
              {meta.xmp?.rawXml && (
                <CollapsibleSection
                  title="Raw XMP Packet XML"
                  meta={`${meta.xmp.rawXml.length} chars`}
                  defaultOpen={false}
                >
                  <pre className="max-h-60 overflow-auto rounded bg-surface p-3 text-[11px] font-mono text-accent-text/90 whitespace-pre-wrap break-all leading-relaxed">
                    {meta.xmp.rawXml}
                  </pre>
                </CollapsibleSection>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-line flex flex-wrap items-center justify-between gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] text-ink-muted">
            <FileCode className="w-3.5 h-3.5 text-accent-text" aria-hidden="true" />
            Lossless APP1 XMP patching — pixels are never re-encoded
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-md border border-line text-xs font-medium text-ink hover:border-line-strong transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              disabled={!item.sourceFile || item.format !== 'JPG'}
              onClick={() => onEmbedAndDownload(item)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-accent text-xs font-semibold text-accent-ink hover:bg-accent-hover transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Embed &amp; Download JPG
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
