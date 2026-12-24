interface BatchProgressBarProps {
  label: string;
  current: number;
  total: number;
  currentFile?: string;
}

export function BatchProgressBar({
  label,
  current,
  total,
  currentFile,
}: BatchProgressBarProps) {
  const safeTotal = Math.max(1, total);
  const clamped = Math.min(safeTotal, Math.max(0, current));
  const pct = Math.round((clamped / safeTotal) * 100);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`${label}: ${clamped} of ${total}`}
      className="rounded-lg bg-surface border border-accent/55 px-4 py-3 flex flex-col gap-2"
    >
      <div className="flex items-center justify-between gap-3 text-xs">
        <div className="min-w-0 flex items-center gap-2">
          <span className="font-semibold text-ink whitespace-nowrap">{label}</span>
          {currentFile && (
            <span className="text-ink-muted font-mono truncate">{currentFile}</span>
          )}
        </div>
        <span className="font-mono tabular-nums text-accent-text font-semibold whitespace-nowrap shrink-0">
          {clamped} / {total} · {pct}%
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-surface-subtle overflow-hidden">
        <div
          className="h-full rounded-full bg-accent transition-all duration-150"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
