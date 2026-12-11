import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface ScreenshotModalProps {
  src: string | null;
  caption: string;
  onClose: () => void;
}

export function ScreenshotModal({ src, caption, onClose }: ScreenshotModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!src) return;
    closeButtonRef.current?.focus();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [src, onClose]);

  if (!src) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Expanded screenshot preview"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8 bg-[var(--color-ink)]/75"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-lg overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-[var(--color-rule)]">
          <p className="text-sm font-medium text-[var(--color-ink)] truncate">{caption}</p>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close screenshot viewer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] text-xs font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
            <span>Close (Esc)</span>
          </button>
        </div>
        <div className="p-4 bg-[var(--color-paper)] overflow-auto flex items-center justify-center">
          <img
            src={src}
            alt={caption}
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[75vh] object-contain rounded"
          />
        </div>
      </div>
    </div>
  );
}
