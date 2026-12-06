import { lazy, Suspense, type ReactNode } from 'react';
import { entries } from '../data';
import { ColorPicker } from './color-picker';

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
        <div className="create-color-picker">
          <span>Color</span>
          <ColorPicker value={color} onChange={setColor} />
        </div>
      )}
    </div>
  );
}
