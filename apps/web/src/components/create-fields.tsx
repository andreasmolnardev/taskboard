import { lazy, Suspense, type ReactNode } from 'react';
import { Palette } from 'lucide-react';
import { accentColors, entries } from '../data';

const RichMarkdownEditor = lazy(() => import('./rich-markdown-editor'));

type CreateFieldsProps = {
  title: string;
  setTitle: (value: string) => void;
  titleTrailing?: ReactNode;
  description: string;
  setDescription: (value: string) => void;
  placeholder: string;
  color?: string;
  setColor?: (value: string) => void;
  showColor?: boolean;
  onOpenTask?: (taskId: string) => void;
};

export function CreateFields({
  title,
  setTitle,
  titleTrailing,
  description,
  setDescription,
  placeholder,
  color,
  setColor,
  showColor = false,
  onOpenTask,
}: CreateFieldsProps) {
  const mentionTasks = entries
    .filter((entry) => entry.type === 'task')
    .map((entry) => ({
      id: entry.masterId ?? entry.id,
      title: entry.title,
      list: entry.list,
      color: entry.color,
    }));
  return (
    <div className="create-fields">
      <div className="composer-title-row">
        <input
          autoFocus
          className="composer-title"
          placeholder={placeholder}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        {titleTrailing}
      </div>
      <Suspense
        fallback={
          <textarea
            className="composer-description"
            placeholder="Loading editor…"
            rows={4}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        }
      >
        <RichMarkdownEditor
          value={description}
          onChange={setDescription}
          tasks={mentionTasks}
          onOpenTask={onOpenTask}
        />
      </Suspense>
      {showColor && color && setColor && (
        <div className="create-color-picker" role="group" aria-label="Color">
          <span>Color</span>
          <div className="accent-picker">
            {accentColors.map((accent) => (
              <button
                key={accent.value}
                type="button"
                className={color === accent.value ? 'active' : ''}
                style={{ backgroundColor: accent.value }}
                onClick={() => setColor(accent.value)}
                aria-label={accent.name}
                aria-pressed={color === accent.value}
              />
            ))}
            <label
              className={`custom-color-picker ${!accentColors.some((accent) => accent.value === color) ? 'active' : ''}`}
              style={{ backgroundColor: color }}
              aria-label="Custom color"
            >
              <Palette size={14} aria-hidden="true" />
              <input
                type="color"
                value={color}
                onChange={(event) => setColor(event.target.value)}
                aria-label="Choose a custom color"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
