import { useState } from 'react';
import JSZip from 'jszip';
import { Archive, Download, FileCode2, FileImage, Trash2, Upload } from 'lucide-react';
import { MediaItem } from '../types/metadata';
import { parseKeywords } from '../utils/fileParser';
import { downloadBlob } from '../utils/jpegMetadata';
import {
  buildXmpSidecarBlob,
  embedFullSeoIntoFile,
  getSidecarFilename,
  isOfflineSeoFormat,
} from '../utils/seoEmbedder';

interface SeoEmbedTabProps {
  items: MediaItem[];
  onAddJpgFiles: (files: File[]) => void;
  onClearFiles?: () => void;
  onRecordActivity?: (count?: number) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type FormatFilter = 'all' | 'jpg' | 'vector';

export function SeoEmbedTab({ items, onAddJpgFiles, onClearFiles, onRecordActivity, onToast }: SeoEmbedTabProps) {
  const [author, setAuthor] = useState('');
  const [copyright, setCopyright] = useState('');
  const [rating, setRating] = useState(5);
  const [includeSidecarInZip, setIncludeSidecarInZip] = useState(false);
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [zipBusy, setZipBusy] = useState(false);
  const [zipProgress, setZipProgress] = useState<{ done: number; total: number } | null>(null);

  const seoItems = items.filter((i) => isOfflineSeoFormat(i.format) && Boolean(i.sourceFile));
  const jpgCount = seoItems.filter((i) => i.format === 'JPG').length;
  const vectorCount = seoItems.length - jpgCount;

  const visibleItems = seoItems.filter((item) => {
    if (formatFilter === 'jpg') return item.format === 'JPG';
    if (formatFilter === 'vector') return item.format !== 'JPG';
    return true;
  });

  const hasClearable = Boolean(
    seoItems.length > 0 || author.trim() || copyright.trim() || rating !== 5 || includeSidecarInZip || formatFilter !== 'all'
  );

  const handleClearSeo = () => {
    setAuthor('');
    setCopyright('');
    setRating(5);
    setIncludeSidecarInZip(false);
    setFormatFilter('all');
    if (onClearFiles && items.length > 0) {
      onClearFiles();
    } else {
      onToast('SEO ফিল্ড ও ফিল্টার ক্লিয়ার হয়েছে!', 'info');
    }
  };

  const handleDownloadSingle = async (item: MediaItem) => {
    if (!item.sourceFile || !isOfflineSeoFormat(item.format)) return;
    setBusyId(item.id);
    try {
      const kwList = parseKeywords(item.keywords).uniqueList;
      const res = await embedFullSeoIntoFile(
        item.sourceFile,
        item.filename,
        {
          title: item.title,
          description: item.description,
          keywords: kwList,
          author,
          copyright,
          rating,
          generativeAi: item.generativeAi,
        },
        item.format
      );
      downloadBlob(res.blob, item.filename);
      if (res.sidecarRequired && res.sidecarBlob && res.sidecarFilename) {
        downloadBlob(res.sidecarBlob, res.sidecarFilename);
      }
      onRecordActivity?.(1);
      onToast(`${item.filename}: ${res.message}`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'SEO এম্বেড ব্যর্থ হয়েছে।', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadSidecar = (item: MediaItem) => {
    const kwList = parseKeywords(item.keywords).uniqueList;
    const blob = buildXmpSidecarBlob({
      title: item.title,
      description: item.description,
      keywords: kwList,
      author,
      copyright,
      rating,
      generativeAi: item.generativeAi,
    });
    const sidecarName = getSidecarFilename(item.filename);
    downloadBlob(blob, sidecarName);
    onRecordActivity?.(1);
    onToast(`${sidecarName} সাইডকার ডাউনলোড হয়েছে (Adobe Bridge/Illustrator-এর জন্য)।`, 'success');
  };

  const handleDownloadAllZip = async () => {
    const targets = visibleItems.length > 0 ? visibleItems : seoItems;
    if (targets.length === 0) return;
    setZipBusy(true);
    setZipProgress({ done: 0, total: targets.length });
    try {
      const zip = new JSZip();
      let embeddedCount = 0;
      let sidecarCount = 0;
      let skippedCount = 0;
      for (let idx = 0; idx < targets.length; idx++) {
        const item = targets[idx];
        if (!item.sourceFile || !isOfflineSeoFormat(item.format)) continue;
        try {
          const kwList = parseKeywords(item.keywords).uniqueList;
          const res = await embedFullSeoIntoFile(
            item.sourceFile,
            item.filename,
            {
              title: item.title,
              description: item.description,
              keywords: kwList,
              author,
              copyright,
              rating,
              generativeAi: item.generativeAi,
            },
            item.format
          );
          zip.file(item.filename, res.blob, { compression: 'STORE' });
          embeddedCount += 1;

          if (
            (includeSidecarInZip || res.sidecarRequired) &&
            res.sidecarBlob &&
            res.sidecarFilename
          ) {
            zip.file(res.sidecarFilename, res.sidecarBlob, { compression: 'STORE' });
            sidecarCount += 1;
          }
        } catch {
          skippedCount += 1;
        }
        setZipProgress({ done: idx + 1, total: targets.length });
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      }
      const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
      downloadBlob(zipBlob, `roy-seo-files-${new Date().toISOString().slice(0, 10)}.zip`);
      if (embeddedCount > 0) onRecordActivity?.(embeddedCount);
      const sidecarNote = sidecarCount > 0 ? ` + ${sidecarCount}টি .XMP` : '';
      onToast(
        skippedCount > 0
          ? `${embeddedCount}টি ফাইল${sidecarNote} ZIP হয়েছে (${skippedCount}টি স্কিপ)।`
          : `${embeddedCount}টি SEO-এম্বেডেড ফাইল${sidecarNote} ZIP আকারে ডাউনলোড হয়েছে!`,
        'success'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ZIP তৈরি করা যায়নি।', 'error');
    } finally {
      setZipBusy(false);
      setZipProgress(null);
    }
  };

  return (
    <div className="space-y-5">
      <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-ink">
              Offline SEO Embedder — JPG &amp; Illustrator (.EPS, .AI, .SVG)
            </h2>
            <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
              মূল ফাইল ও ভেক্টর কোয়ালিটি নষ্ট না করেই JPG-তে EXIF + XMP এবং Illustrator (.EPS, .AI, .SVG) ফাইলে Adobe XMP + DSC (Title, Keywords, Author, Copyright, 5★ Rating) এম্বেড করে।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadAllZip}
              disabled={visibleItems.length === 0 || zipBusy}
              className="cosmic-cta flex items-center justify-center gap-2 h-[38px] px-4 rounded-xl disabled:opacity-45 text-white text-xs font-bold cursor-pointer whitespace-nowrap transition-all"
            >
              <Archive className="w-4 h-4" />
              {zipBusy
                ? `ZIP তৈরি হচ্ছে (${zipProgress?.done ?? 0}/${zipProgress?.total ?? visibleItems.length})...`
                : `Download All SEO Files (${visibleItems.length})`}
            </button>
            <button
              type="button"
              onClick={handleClearSeo}
              disabled={!hasClearable || zipBusy}
              title="সব লোড করা ফাইল ও SEO তথ্য ক্লিয়ার করুন"
              className="inline-flex items-center justify-center gap-1.5 h-[38px] px-3 rounded-xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-600 hover:text-white disabled:opacity-40 text-rose-700 dark:text-rose-300 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              সব ক্লিয়ার
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-line">
          <div>
            <label className="block text-[11px] font-semibold text-ink-secondary mb-1">
              Author / Artist Name
            </label>
            <input
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="যেমন: Utpal Roy"
              className="cosmic-input w-full rounded-xl px-3 py-2 text-xs text-ink placeholder:text-ink-muted/75"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-ink-secondary mb-1">
              Copyright Notice
            </label>
            <input
              type="text"
              value={copyright}
              onChange={(e) => setCopyright(e.target.value)}
              placeholder="© 2026 All Rights Reserved"
              className="cosmic-input w-full rounded-xl px-3 py-2 text-xs text-ink placeholder:text-ink-muted/75"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-ink-secondary mb-1">
              Star Rating
            </label>
            <select
              value={rating}
              onChange={(e) => setRating(Number(e.target.value))}
              className="cosmic-input w-full rounded-xl px-3 py-2 text-xs font-semibold text-amber-600 dark:text-amber-300 border-amber-400/40"
            >
              <option value={5}>★★★★★ (5 Stars)</option>
              <option value={4}>★★★★☆ (4 Stars)</option>
              <option value={3}>★★★☆☆ (3 Stars)</option>
              <option value={0}>None</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line/70">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${seoItems.length})` },
                { id: 'jpg', label: `JPG (${jpgCount})` },
                { id: 'vector', label: `EPS / AI / SVG (${vectorCount})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFormatFilter(opt.id)}
                className={`px-3 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                  formatFilter === opt.id
                    ? 'cosmic-pill-violet border border-cyan-300/40'
                    : 'text-ink-muted hover:text-ink border border-line bg-surface-subtle/70 hover:bg-surface-hover'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-[11px] text-ink-muted cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeSidecarInZip}
              onChange={(e) => setIncludeSidecarInZip(e.target.checked)}
              className="w-3.5 h-3.5 accent-indigo-500 cursor-pointer"
            />
            ZIP-এ সাথে <span className="font-mono font-semibold text-ink">.xmp</span> সাইডকার যুক্ত করুন (Adobe Bridge)
          </label>
        </div>
      </section>

      <label className="cosmic-dropzone block rounded-2xl p-8 text-center cursor-pointer transition-all hover:border-cyan-400/60">
        <input
          type="file"
          multiple
          accept="image/jpeg,.jpg,.jpeg,.eps,.ai,.svg,application/postscript,image/x-eps,application/illustrator,image/svg+xml"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) {
              onAddJpgFiles(Array.from(e.target.files));
            }
            e.target.value = '';
          }}
        />
        <div className="cosmic-icon-glow w-12 h-12 rounded-2xl flex items-center justify-center mx-auto mb-3">
          <Upload className="w-5 h-5 text-cyan-600 dark:text-cyan-300" />
        </div>
        <span className="text-sm sm:text-[15px] font-semibold text-ink block">
          JPG, EPS, AI বা SVG ফাইল যোগ করতে এখানে ক্লিক করুন
        </span>
        <span className="text-xs text-ink-muted mt-1 block">
          Tab 1-এর সব JPG ও Illustrator (.eps, .ai, .svg) ফাইল স্বয়ংক্রিয়ভাবে এখানে দেখাবে।
        </span>
      </label>

      {visibleItems.length === 0 ? (
        <div className="surface-card rounded-2xl py-10 text-center text-xs text-ink-muted">
          <FileImage className="w-8 h-8 text-ink-muted/60 mx-auto mb-2" />
          {seoItems.length === 0
            ? 'কোনো JPG, EPS, AI বা SVG ফাইল এখনো লোড করা হয়নি।'
            : 'এই ফিল্টারে কোনো ফাইল পাওয়া যায়নি।'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleItems.map((item) => {
            const kwCount = parseKeywords(item.keywords).uniqueList.length;
            const isVector = item.format !== 'JPG';
            return (
              <div
                key={item.id}
                className="surface-card flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl p-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {item.previewUrl ? (
                    <img
                      src={item.previewUrl}
                      alt={item.filename}
                      loading="lazy"
                      decoding="async"
                      className="w-14 h-14 rounded-lg object-cover border border-line shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-lg border border-line bg-surface-subtle flex flex-col items-center justify-center shrink-0">
                      <FileCode2 className="w-4 h-4 text-accent-text" />
                      <span className="text-[10px] font-mono font-bold text-ink mt-0.5">
                        {item.format}
                      </span>
                    </div>
                  )}
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <p className="text-xs font-mono font-semibold text-ink truncate">
                        {item.filename}
                      </p>
                      <span className="text-[10px] font-mono font-semibold text-ink-muted shrink-0">
                        {isVector ? `${item.format} · XMP/DSC` : 'JPG · EXIF+XMP'}
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-muted truncate">
                      {item.title || '(Title empty)'}
                    </p>
                    <p className="text-[10px] text-accent-text font-medium">
                      {kwCount} keywords ready to embed
                      {item.format === 'AI' ? ' · PDF/PS Safe' : ''}
                      {item.format === 'EPS' ? ' · DOS/ASCII Safe' : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {isVector && (
                    <button
                      type="button"
                      onClick={() => handleDownloadSidecar(item)}
                      title="Download Adobe Bridge / Illustrator .XMP sidecar file"
                      className="px-2.5 py-2 rounded-lg border border-line bg-surface-subtle hover:bg-surface-hover text-[11px] font-mono font-semibold text-ink-muted hover:text-ink cursor-pointer"
                    >
                      .XMP
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDownloadSingle(item)}
                    disabled={busyId === item.id}
                    className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-accent-soft hover:bg-accent-soft-hover disabled:opacity-50 text-xs font-semibold text-ink cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-accent-text" />
                    {busyId === item.id ? 'এম্বেড হচ্ছে...' : `Download SEO ${item.format}`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
