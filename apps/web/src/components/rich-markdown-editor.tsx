import { useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Mention from '@tiptap/extension-mention';
import { Markdown } from 'tiptap-markdown';

export type MentionTask = {
  id: string;
  title: string;
  list?: string;
  color?: string;
};

const MENTION_LINK_RE = /\[@([^\]]+)\]\(task:([^)]+)\)/g;

export function markdownWithMentionsToHtml(markdown: string): string {
  return markdown.replace(
    MENTION_LINK_RE,
    (_, label: string, id: string) =>
      `<span data-type="mention" data-id="${id.replace(/"/g, '&quot;')}" data-label="${label.replace(/"/g, '&quot;')}">@${label}</span>`,
  );
}

export function serializeMentionsToMarkdown(markdown: string, tasks: MentionTask[]): string {
  return markdown.replace(/@\[([^\]]+)\]\(task:([^)]+)\)/g, '[@$1](task:$2)').replace(
    /(^|\s)@([A-Za-z0-9][^@\n]*)/g,
    (match, prefix: string, rest: string) => {
      const found = tasks.find((t) => rest.startsWith(t.title));
      if (!found) return match;
      const tail = rest.slice(found.title.length);
      return `${prefix}[@${found.title}](task:${found.id})${tail}`;
    },
  );
}

type SuggestionState = {
  query: string;
  items: MentionTask[];
  selectedIndex: number;
  command: (item: { id: string; label: string }) => void;
  rect: DOMRect | null;
} | null;

export function RichMarkdownEditor({
  value,
  onChange,
  placeholder = 'Add notes (Markdown & @task mentions supported)',
  tasks = [],
  onOpenTask,
}: {
  value: string;
  onChange: (markdown: string) => void;
  placeholder?: string;
  tasks?: MentionTask[];
  onOpenTask?: (taskId: string) => void;
}) {
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const lastEmittedRef = useRef(value);
  const [suggestion, setSuggestion] = useState<SuggestionState>(null);

  const extensions = useMemo(
    () => [
      StarterKit,
      Markdown.configure({
        html: true,
        transformPastedText: true,
        transformCopiedText: true,
      }),
      Mention.configure({
        HTMLAttributes: { class: 'mention-chip' },
        renderText({ node }) {
          return `[@${String(node.attrs.label ?? node.attrs.id)}](task:${String(node.attrs.id)})`;
        },
        suggestion: {
          char: '@',
          items: ({ query }) => {
            const q = query.trim().toLowerCase();
            return tasksRef.current
              .filter((t) => !q || t.title.toLowerCase().includes(q) || (t.list ?? '').toLowerCase().includes(q))
              .slice(0, 8);
          },
          render: () => ({
            onStart: (props) => {
              setSuggestion({
                query: props.query,
                items: props.items as MentionTask[],
                selectedIndex: 0,
                command: (item) => props.command(item),
                rect: props.clientRect?.() ?? null,
              });
            },
            onUpdate: (props) => {
              setSuggestion((prev) => ({
                query: props.query,
                items: props.items as MentionTask[],
                selectedIndex: Math.min(prev?.selectedIndex ?? 0, Math.max(0, props.items.length - 1)),
                command: (item) => props.command(item),
                rect: props.clientRect?.() ?? null,
              }));
            },
            onKeyDown: ({ event }) => {
              if (event.key === 'Escape') {
                setSuggestion(null);
                return true;
              }
              if (event.key === 'ArrowDown') {
                setSuggestion((prev) =>
                  prev && prev.items.length
                    ? { ...prev, selectedIndex: (prev.selectedIndex + 1) % prev.items.length }
                    : prev,
                );
                return true;
              }
              if (event.key === 'ArrowUp') {
                setSuggestion((prev) =>
                  prev && prev.items.length
                    ? {
                        ...prev,
                        selectedIndex: (prev.selectedIndex - 1 + prev.items.length) % prev.items.length,
                      }
                    : prev,
                );
                return true;
              }
              if (event.key === 'Enter') {
                setSuggestion((prev) => {
                  const chosen = prev?.items[prev.selectedIndex];
                  if (chosen) {
                    prev.command({ id: chosen.id, label: chosen.title });
                  }
                  return null;
                });
                return true;
              }
              return false;
            },
            onExit: () => {
              setSuggestion(null);
            },
          }),
        },
      }),
    ],
    [],
  );

  const editor = useEditor({
    extensions,
    content: markdownWithMentionsToHtml(value),
    editorProps: {
      attributes: {
        class: 'rich-markdown-content',
        'data-placeholder': placeholder,
        'aria-label': 'Notes',
      },
      handleClick: (_view, _pos, event) => {
        const target = event.target as HTMLElement | null;
        const mentionEl = target?.closest?.('[data-type="mention"]') as HTMLElement | null;
        const taskId = mentionEl?.getAttribute('data-id');
        if (taskId && onOpenTask) {
          event.preventDefault();
          onOpenTask(taskId);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: current }) => {
      const storage = current.storage as unknown as { markdown?: { getMarkdown: () => string } };
      const md = storage.markdown?.getMarkdown() ?? current.getText();
      lastEmittedRef.current = md;
      onChange(md);
    },
  });

  useEffect(() => {
    if (!editor) return;
    if (value === lastEmittedRef.current) return;
    lastEmittedRef.current = value;
    editor.commands.setContent(markdownWithMentionsToHtml(value), { emitUpdate: false });
  }, [editor, value]);

  return (
    <div className="rich-markdown-editor">
      {editor && (
        <div className="markdown-editor-toolbar" role="toolbar" aria-label="Markdown formatting">
          <button
            type="button"
            className={editor.isActive('bold') ? 'is-active' : ''}
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            Bold
          </button>
          <button
            type="button"
            className={editor.isActive('italic') ? 'is-active' : ''}
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            Italic
          </button>
          <button
            type="button"
            className={editor.isActive('heading', { level: 2 }) ? 'is-active' : ''}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          >
            H2
          </button>
          <button
            type="button"
            className={editor.isActive('bulletList') ? 'is-active' : ''}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          >
            List
          </button>
          <button
            type="button"
            className={editor.isActive('codeBlock') ? 'is-active' : ''}
            onClick={() => editor.chain().focus().toggleCodeBlock().run()}
          >
            Code
          </button>
        </div>
      )}
      <EditorContent editor={editor} />
      {suggestion && suggestion.items.length > 0 && (
        <div
          className="mention-popover"
          role="listbox"
          aria-label="Mention a task"
          style={
            suggestion.rect
              ? {
                  position: 'fixed',
                  top: suggestion.rect.bottom + 6,
                  left: Math.min(suggestion.rect.left, window.innerWidth - 260),
                }
              : undefined
          }
        >
          {suggestion.items.map((item, index) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={index === suggestion.selectedIndex}
              className={`mention-popover-item ${index === suggestion.selectedIndex ? 'is-selected' : ''}`}
              onMouseDown={(event) => {
                event.preventDefault();
                suggestion.command({ id: item.id, label: item.title });
                setSuggestion(null);
              }}
            >
              {item.color && <i style={{ background: item.color }} />}
              <span>{item.title}</span>
              {item.list && <small>{item.list}</small>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default RichMarkdownEditor;
