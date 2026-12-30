import { memo } from 'react';
import GrooveLock from './GrooveLock.js';

export type CountMode = 'step' | 'beat';
export type SizeKey = 'sm' | 'md' | 'lg';
const SIZE_CYCLE: SizeKey[] = ['sm', 'md', 'lg'];
const SIZE_LABELS: Record<SizeKey, string> = { sm: 'S', md: 'M', lg: 'L' };

interface GridToolsProps {
  countMode: CountMode;
  countSize: SizeKey;
  onSetCountMode: (mode: CountMode) => void;
  onSetCountSize: (size: SizeKey) => void;
  deleteMode: boolean;
  onToggleDeleteMode?: () => void;
  canCopy: boolean;
  canPaste: boolean;
  onCopyCell?: () => void;
  onCutCell?: () => void;
  onPasteCell?: () => void;
}

/** The buttons above the track names. */
function GridTools({
  countMode, countSize, onSetCountMode, onSetCountSize, deleteMode, onToggleDeleteMode,
  canCopy, canPaste, onCopyCell, onCutCell, onPasteCell,
}: GridToolsProps) {
  return (
    <>
      <GrooveLock>
        {onCopyCell && (
          <button
            className={`cell-copy-btn w-9 h-9 md:w-7 md:h-7 lg:w-8 lg:h-8 rounded-lg flex items-center justify-center transition-all
              ${canCopy ? 'bg-gray-100 text-muted hover:bg-sky/15 hover:text-sky cursor-pointer' : 'bg-gray-50 text-muted/40 cursor-not-allowed'}`}
            onClick={canCopy ? onCopyCell : undefined}
            disabled={!canCopy}
            title="Copy active cell (⌘C)"
          >
            <svg className="grid-tool-icon w-4 h-4 md:w-3.5 md:h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="5" y="5" width="9" height="9" rx="1.5" />
              <path d="M3 11V3.5a1 1 0 0 1 1-1H11" />
            </svg>
          </button>
        )}
        {onCutCell && (
          <button
            className={`cell-cut-btn w-9 h-9 md:w-7 md:h-7 lg:w-8 lg:h-8 rounded-lg flex items-center justify-center transition-all
              ${canCopy ? 'bg-gray-100 text-muted hover:bg-coral/15 hover:text-coral cursor-pointer' : 'bg-gray-50 text-muted/40 cursor-not-allowed'}`}
            onClick={canCopy ? onCutCell : undefined}
            disabled={!canCopy}
            title="Cut active cell (⌘X)"
          >
            <svg className="grid-tool-icon w-4 h-4 md:w-3.5 md:h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="4" cy="12" r="2" />
              <circle cx="12" cy="12" r="2" />
              <line x1="5.5" y1="10.5" x2="13" y2="2" />
              <line x1="10.5" y1="10.5" x2="3" y2="2" />
            </svg>
          </button>
        )}
        {onPasteCell && (
          <button
            className={`cell-paste-btn w-9 h-9 md:w-7 md:h-7 lg:w-8 lg:h-8 rounded-lg flex items-center justify-center transition-all
              ${canPaste ? 'bg-gray-100 text-muted hover:bg-mint/15 hover:text-mint cursor-pointer' : 'bg-gray-50 text-muted/40 cursor-not-allowed'}`}
            onClick={canPaste ? onPasteCell : undefined}
            disabled={!canPaste}
            title="Paste into active cell (⌘V)"
          >
            <svg className="grid-tool-icon w-4 h-4 md:w-3.5 md:h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4" y="3" width="8" height="11" rx="1" />
              <rect x="6" y="1.5" width="4" height="2.5" rx="0.5" fill="currentColor" stroke="none" />
            </svg>
          </button>
        )}
        {(onCopyCell || onCutCell || onPasteCell) && onToggleDeleteMode && (
          <div className="grid-count-toggle-divider w-px h-6 self-center bg-border mx-0.5" />
        )}
        {onToggleDeleteMode && (
          <button
            className={`track-delete-toggle-btn w-9 h-9 md:w-7 md:h-7 lg:w-8 lg:h-8 rounded-lg flex items-center justify-center cursor-pointer transition-all
              ${deleteMode
                ? 'bg-coral text-white'
                : 'bg-gray-100 text-muted hover:bg-coral/15 hover:text-coral'
              }`}
            onClick={onToggleDeleteMode}
            title={deleteMode ? 'Cancel delete' : 'Delete a track'}
          >
            <svg className="grid-tool-icon w-4 h-4 md:w-3.5 md:h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2.5 4h11" />
              <path d="M6 4V2.5h4V4" />
              <path d="M3.5 4l.7 9a1 1 0 0 0 1 1h5.6a1 1 0 0 0 1-1l.7-9" />
              <path d="M6.5 7v5M9.5 7v5" />
            </svg>
          </button>
        )}
      </GrooveLock>
      <button
        className="count-mode-btn h-9 md:h-auto px-3 md:px-2.5 md:py-1 rounded-lg text-sm md:text-xs lg:text-sm font-mono font-medium cursor-pointer transition-colors bg-gray-100 text-muted hover:bg-gray-200"
        onClick={() => onSetCountMode(countMode === 'step' ? 'beat' : 'step')}
        title={countMode === 'step' ? 'Switch to beat count' : 'Switch to step count'}
      >
        {countMode === 'step' ? 'Steps' : 'Count'}
      </button>
      <button
        className="count-size-btn h-9 md:h-auto px-3 md:px-2.5 md:py-1 rounded-lg text-sm md:text-xs lg:text-sm font-mono font-medium cursor-pointer transition-colors bg-gray-100 text-muted hover:bg-gray-200"
        onClick={() => onSetCountSize(SIZE_CYCLE[(SIZE_CYCLE.indexOf(countSize) + 1) % SIZE_CYCLE.length]!)}
        title={`Count size: ${countSize}`}
      >
        {SIZE_LABELS[countSize]}
      </button>
    </>
  );
}

export default memo(GridTools);
