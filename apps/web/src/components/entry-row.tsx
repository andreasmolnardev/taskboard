import { offlineCollection, offlineRecurrence } from '../offline';
import { CalendarDays, Check, MoreHorizontal, Trash2 } from 'lucide-react';
import type { Entry } from '../data';
import { useState } from 'react';
import { MarkdownContent } from './markdown';

export function EntryRow({
  entry,
  onEdit,
  onChanged,
}: {
  entry: Entry;
  onEdit?: (entry: Entry) => void;
  onChanged?: () => void;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const checklist = Array.isArray(entry.fields?.checklist) ? entry.fields.checklist as { completed?: boolean }[] : [];
  const collection = entry.type === 'task' ? 'todos' : 'events';
  const toggleComplete = async () => {
    if (entry.type !== 'task' || busy) return;
    const completed = !entry.done;
    setBusy(true);
    setError('');
    try {
      await offlineCollection(collection).update(entry.masterId ?? entry.id, {
        completed,
        status: completed ? 'COMPLETED' : 'NEEDS-ACTION',
        completed_at: completed ? new Date().toISOString() : '',
      });
      onChanged?.();
    } catch {
      setError('Could not update this entry.');
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (busy) return;
    const occurrence = Boolean(entry.masterId);
    if (
      !window.confirm(
        occurrence
          ? `Delete only this occurrence of “${entry.title}”?`
          : `Delete “${entry.title}”?`,
      )
    )
      return;
    setBusy(true);
    setError('');
    try {
      if (occurrence) {
        const recurrenceId = String(entry.fields?.recurrence_id);
        await offlineRecurrence(entry.masterId!, 'cancel', recurrenceId);
      } else {
        await offlineCollection(collection).delete(entry.id);
      }
      onChanged?.();
    } catch {
      setError(occurrence ? 'Could not delete this occurrence.' : 'Could not delete this entry.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <article className={`entry-row ${entry.type === 'task' && entry.done ? 'is-done' : ''}`}>
      <div className="entry-time">{entry.time ?? 'All day'}</div>
      {error && (
        <p className="entry-error" role="alert">
          {error}
        </p>
      )}
      <button
        className={`entry-icon ${entry.type === 'task' ? 'entry-checkbox' : ''} ${entry.type === 'task' && entry.done ? 'is-checked' : ''}`}
        style={{ color: entry.color }}
        onClick={() => void toggleComplete()}
        disabled={entry.type !== 'task' || busy}
        role={entry.type === 'task' ? 'checkbox' : undefined}
        aria-checked={entry.type === 'task' ? Boolean(entry.done) : undefined}
        aria-label={
          entry.type === 'task' ? `${entry.done ? 'Reopen' : 'Complete'} ${entry.title}` : undefined
        }
      >
        {entry.type === 'event' ? (
          <CalendarDays size={18} />
        ) : (
          <span className="entry-checkbox-box" aria-hidden="true">
            {entry.done && <Check size={13} strokeWidth={2.75} />}
          </span>
        )}
      </button>
      <div className="entry-copy">
        <strong>{entry.title}</strong>
        <MarkdownContent value={entry.description} />
        {entry.type === 'task' && checklist.length > 0 && (
          <small className="checklist-progress">
            {checklist.filter((item) => item.completed).length} of {checklist.length} checklist items complete
          </small>
        )}
        {(() => {
          const meta: string[] = [];
          const location = entry.fields?.location;
          if (typeof location === 'string' && location.trim()) meta.push(location.trim());
          const priority = entry.fields?.priority;
          if (typeof priority === 'string' && priority.trim() && priority !== '0') {
            meta.push(`Priority ${priority.trim()}`);
          } else if (typeof priority === 'number' && priority > 0) {
            meta.push(`Priority ${priority}`);
          }
          const rrule = entry.fields?.rrule;
          if (typeof rrule === 'string' && rrule.trim()) meta.push('Repeats');
          return meta.length > 0 ? <small className="entry-meta">{meta.join(' · ')}</small> : null;
        })()}
      </div>
      <span className="entry-list">
        <i style={{ background: entry.color }} />
        {entry.list}
      </span>
      <button
        className="icon-button row-more"
        aria-label={`Edit ${entry.title}`}
        onClick={() => onEdit?.(entry)}
      >
        <MoreHorizontal size={18} />
      </button>
      <button
        className="icon-button row-delete"
        aria-label={`Delete ${entry.title}`}
        onClick={() => void remove()}
      >
        <Trash2 size={17} />
      </button>
    </article>
  );
}
