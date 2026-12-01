import { useState, useEffect } from 'react';
import { X, Pin, Trash2, Check } from 'lucide-react';
import { useStore, type Note, type NoteColor } from '../../store/useStore';
import { Button } from '../ui/Button';
import { cn } from '../../utils/cn';
import { registerModal } from '../../lib/modalStack';

interface NoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  note?: Note | null;
}

const COLOR_OPTIONS: { id: NoteColor; label: string; dotClass: string; bgClass: string }[] = [
  {
    id: 'default',
    label: 'Default',
    dotClass: 'bg-zinc-400 dark:bg-zinc-500',
    bgClass: 'bg-[var(--color-surface)] border-[var(--color-gray-light)]',
  },
  {
    id: 'amber',
    label: 'Amber',
    dotClass: 'bg-amber-400',
    bgClass: 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/60',
  },
  {
    id: 'blue',
    label: 'Blue',
    dotClass: 'bg-blue-400',
    bgClass: 'bg-blue-50/70 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800/60',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    dotClass: 'bg-emerald-400',
    bgClass: 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60',
  },
  {
    id: 'rose',
    label: 'Rose',
    dotClass: 'bg-rose-400',
    bgClass: 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/60',
  },
];

export function NoteModal({ isOpen, onClose, note }: NoteModalProps) {
  const { addNote, updateNote, deleteNote } = useStore();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [color, setColor] = useState<NoteColor>('default');
  const [isPinned, setIsPinned] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (note) {
      setTitle(note.title);
      setContent(note.content);
      setColor(note.color || 'default');
      setIsPinned(!!note.isPinned);
    } else {
      setTitle('');
      setContent('');
      setColor('default');
      setIsPinned(false);
    }
  }, [isOpen, note]);

  useEffect(() => {
    if (!isOpen) return;
    return registerModal(onClose);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const canSave = title.trim().length > 0 || content.trim().length > 0;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;

    if (note) {
      updateNote(note.id, {
        title: title.trim(),
        content,
        color,
        isPinned,
      });
    } else {
      addNote({
        title: title.trim(),
        content,
        color,
        isPinned,
      });
    }
    onClose();
  };

  const handleDelete = () => {
    if (note) {
      deleteNote(note.id);
    }
    onClose();
  };

  const activeColorStyle = COLOR_OPTIONS.find((c) => c.id === color)?.bgClass || COLOR_OPTIONS[0].bgClass;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSave}
        className={cn(
          'w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200',
          activeColorStyle
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-black/5 dark:border-white/10">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--color-gray-dark)]">
              {note ? 'Edit Note' : 'New Note'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsPinned(!isPinned)}
              className={cn(
                'p-2 rounded-xl transition-colors cursor-pointer',
                isPinned
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : 'text-[var(--color-gray-dark)] hover:bg-black/5 dark:hover:bg-white/10'
              )}
              title={isPinned ? 'Unpin note' : 'Pin note'}
            >
              <Pin size={16} className={cn(isPinned && 'fill-current')} />
            </button>

            {note && (
              <button
                type="button"
                onClick={handleDelete}
                className="p-2 rounded-xl text-[var(--color-gray-dark)] hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                title="Delete note"
              >
                <Trash2 size={16} />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-[var(--color-gray-dark)] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
              title="Close"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-3 overflow-y-auto">
          <input
            type="text"
            placeholder="Note title..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
            className="w-full bg-transparent text-lg font-extrabold text-[var(--color-dark)] placeholder-[var(--color-gray-dark)]/60 focus:outline-none"
          />

          <textarea
            placeholder="Write anything — reminders, checklists, trip plans... (not connected to your budget)"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={7}
            className="w-full bg-transparent text-sm text-[var(--color-dark)] placeholder-[var(--color-gray-dark)]/60 focus:outline-none resize-none leading-relaxed"
          />
        </div>

        {/* Footer: Color Picker & Save */}
        <div className="px-5 py-4 border-t border-black/5 dark:border-white/10 flex items-center justify-between gap-3 bg-black/[0.02] dark:bg-white/[0.02]">
          <div className="flex items-center gap-2">
            {COLOR_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setColor(opt.id)}
                className={cn(
                  'w-6 h-6 rounded-full flex items-center justify-center transition-transform cursor-pointer border border-black/10 dark:border-white/20',
                  opt.dotClass,
                  color === opt.id ? 'scale-115 ring-2 ring-offset-2 ring-[var(--color-primary)] ring-offset-[var(--color-surface)]' : 'opacity-75 hover:opacity-100'
                )}
                title={opt.label}
              >
                {color === opt.id && <Check size={12} className="text-white drop-shadow" />}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose} className="font-bold">
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={!canSave} className="font-bold px-5">
              Save Note
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
