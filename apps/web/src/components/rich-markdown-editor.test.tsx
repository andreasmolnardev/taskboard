import { describe, expect, it } from 'vitest';
import { markdownWithMentionsToHtml, serializeMentionsToMarkdown } from './rich-markdown-editor';

describe('RichMarkdownEditor mention helpers', () => {
  it('converts [@Title](task:id) markdown links to TipTap mention spans', () => {
    const html = markdownWithMentionsToHtml('Follow up on [@Pay rent](task:todo-123) tomorrow.');
    expect(html).toContain('data-type="mention"');
    expect(html).toContain('data-id="todo-123"');
    expect(html).toContain('data-label="Pay rent"');
    expect(html).toContain('>@Pay rent</span>');
  });

  it('serializes task mentions cleanly to markdown links', () => {
    const md = serializeMentionsToMarkdown('Check @Pay rent soon', [
      { id: 'todo-123', title: 'Pay rent', list: 'Errands' },
    ]);
    expect(md).toBe('Check [@Pay rent](task:todo-123) soon');
  });
});
