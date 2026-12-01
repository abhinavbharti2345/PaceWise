import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { StickyNote, Plus, Search, Pin, Trash2, ArrowLeft, X } from 'lucide-react';
import { useStore, type Note, type NoteColor } from '../store/useStore';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { NoteModal } from '../components/modals/NoteModal';
import { cn } from '../utils/cn';
import { formatDistanceToNow } from 'date-fns';

const CARD_COLOR_STYLES: Record<NoteColor, string> = {
  default: 'bg-[var(--color-surface)] border-[var(--color-gray-light)]',
  amber: 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/50',
  blue: 'bg-blue-50/70 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800/50',
  emerald: 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/50',
  rose: 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/50',
};

export function Notes() {
  const notes = useStore((state) => state.notes) || [];
  const togglePinNote = useStore((state) => state.togglePinNote);
  const deleteNote = useStore((state) => state.deleteNote);

  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<Note | null>(null);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? notes.filter(
          (n) =>
            n.title.toLowerCase().includes(q) ||
            n.content.toLowerCase().includes(q)
        )
      : notes;

    return [...list].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [notes, searchQuery]);

  const pinnedNotes = filteredNotes.filter((n) => n.isPinned);
  const otherNotes = filteredNotes.filter((n) => !n.isPinned);

  const openNewNote = () => {
    setEditingNote(null);
    setIsModalOpen(true);
  };

  const openEditNote = (note: Note) => {
    setEditingNote(note);
    setIsModalOpen(true);
  };

  const renderNoteCard = (note: Note) => {
    const colorClass = CARD_COLOR_STYLES[note.color || 'default'] || CARD_COLOR_STYLES.default;
    let timeAgo = '';
    try {
      timeAgo = formatDistanceToNow(new Date(note.updatedAt), { addSuffix: true });
    } catch {
      timeAgo = '';
    }

    return (
      <Card
        key={note.id}
        onClick={() => openEditNote(note)}
        className={cn(
          'p-4 sm:p-5 border rounded-2xl shadow-sm hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-3 group min-h-[140px]',
          colorClass
        )}
      >
        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-extrabold text-sm sm:text-base text-[var(--color-dark)] line-clamp-2">
              {note.title || 'Untitled Note'}
            </h3>
            <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => togglePinNote(note.id)}
                className={cn(
                  'p-1.5 rounded-lg transition-colors cursor-pointer',
                  note.isPinned
                    ? 'text-amber-600 dark:text-amber-400 bg-amber-500/15'
                    : 'text-[var(--color-gray-dark)] opacity-60 sm:opacity-0 group-hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10'
                )}
                title={note.isPinned ? 'Unpin' : 'Pin'}
              >
                <Pin size={14} className={cn(note.isPinned && 'fill-current')} />
              </button>
              <button
                type="button"
                onClick={() => deleteNote(note.id)}
                className="p-1.5 rounded-lg text-[var(--color-gray-dark)] hover:text-red-500 hover:bg-red-500/10 opacity-60 sm:opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
                title="Delete note"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>

          {note.content && (
            <p className="text-xs sm:text-sm text-[var(--color-gray-dark)] whitespace-pre-line line-clamp-5 leading-relaxed">
              {note.content}
            </p>
          )}
        </div>

        {timeAgo && (
          <div className="pt-2 border-t border-black/5 dark:border-white/5 flex items-center justify-between text-[10px] font-semibold text-[var(--color-gray-dark)]">
            <span>Edited {timeAgo}</span>
          </div>
        )}
      </Card>
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 w-full pb-24 sm:pb-12">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[var(--color-surface)] p-5 sm:p-6 rounded-3xl border border-[var(--color-gray-light)] shadow-sm">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <StickyNote size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-extrabold text-[var(--color-dark)] tracking-tight">
                Notes
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[var(--color-surface-light)] text-[var(--color-gray-dark)] border border-[var(--color-gray-light)]">
                {notes.length}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--color-gray-dark)] mt-0.5">
              Personal scratchpad — synced across your devices, completely separate from your budget.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/">
            <Button variant="outline" size="sm" className="font-bold gap-1.5 text-xs">
              <ArrowLeft size={14} /> Dashboard
            </Button>
          </Link>
          <Button onClick={openNewNote} size="sm" className="font-bold gap-1.5 text-xs">
            <Plus size={15} /> New Note
          </Button>
        </div>
      </header>

      {/* Search Bar */}
      {notes.length > 0 && (
        <div className="relative max-w-md">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-gray-dark)]" />
          <input
            type="text"
            placeholder="Search notes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-8 py-2.5 text-xs sm:text-sm font-medium bg-[var(--color-surface)] border border-[var(--color-gray-light)] rounded-xl text-[var(--color-dark)] placeholder-[var(--color-gray-dark)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--color-gray-dark)] hover:text-[var(--color-dark)] p-1 cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>
      )}

      {/* Pinned Notes */}
      {pinnedNotes.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--color-gray-dark)] flex items-center gap-1.5">
            <Pin size={12} className="text-amber-500 fill-amber-500" /> Pinned
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {pinnedNotes.map(renderNoteCard)}
          </div>
        </section>
      )}

      {/* Other Notes */}
      {otherNotes.length > 0 && (
        <section className="space-y-3">
          {pinnedNotes.length > 0 && (
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--color-gray-dark)]">
              Others
            </h2>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {otherNotes.map(renderNoteCard)}
          </div>
        </section>
      )}

      {/* Empty State */}
      {filteredNotes.length === 0 && (
        <div className="text-center py-16 px-4 bg-[var(--color-surface)] rounded-3xl border border-[var(--color-gray-light)] space-y-3 shadow-sm">
          <StickyNote size={36} className="mx-auto text-amber-500 opacity-50" />
          <h3 className="font-extrabold text-base text-[var(--color-dark)]">
            {searchQuery ? 'No matching notes found' : 'No notes yet'}
          </h3>
          <p className="text-xs text-[var(--color-gray-dark)] max-w-sm mx-auto leading-relaxed">
            {searchQuery
              ? `Nothing matched "${searchQuery}". Try another keyword.`
              : 'Jot down reminders, shopping checklists, or trip plans. Notes stay completely separate from your budget math.'}
          </p>
          <div className="pt-2">
            {searchQuery ? (
              <Button variant="outline" size="sm" onClick={() => setSearchQuery('')} className="font-bold text-xs">
                Clear Search
              </Button>
            ) : (
              <Button onClick={openNewNote} size="sm" className="font-bold text-xs gap-1.5">
                <Plus size={15} /> Create First Note
              </Button>
            )}
          </div>
        </div>
      )}

      <NoteModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        note={editingNote}
      />
    </div>
  );
}
