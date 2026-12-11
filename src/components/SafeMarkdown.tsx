import type { ReactNode } from 'react';

/**
 * Small markdown renderer for model text. It emits React text nodes only,
 * so headings, bold, and lists cannot inject HTML.
 */
function stripTags(value: string): string {
  return value.replace(/<\/?[a-z][^>\n]*>/gi, '');
}

function inline(text: string, keyPrefix: string): ReactNode[] {
  const clean = stripTags(text);
  const nodes: ReactNode[] = [];
  const pattern = /\*\*([^*]+)\*\*/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = pattern.exec(clean))) {
    if (match.index > last) nodes.push(clean.slice(last, match.index));
    nodes.push(<strong key={`${keyPrefix}-b${index}`}>{match[1]}</strong>);
    last = match.index + match[0].length;
    index += 1;
  }
  if (last < clean.length) nodes.push(clean.slice(last));
  return nodes.length > 0 ? nodes : [clean];
}

type Block =
  | { type: 'h'; level: number; text: string }
  | { type: 'p'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] };

function parseBlocks(source: string): Block[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let paragraph: string[] = [];

  function flushParagraph() {
    const text = paragraph.join(' ').trim();
    paragraph = [];
    if (text) blocks.push({ type: 'p', text });
  }

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line || line === '---') {
      flushParagraph();
      continue;
    }

    const heading = /^(#{1,4})\s+(.+)$/.exec(line);
    if (heading) {
      flushParagraph();
      blocks.push({ type: 'h', level: heading[1].length, text: heading[2] });
      continue;
    }

    const bullet = /^[-*•]\s+(.+)$/.exec(line);
    const ordered = /^\d+[.)]\s+(.+)$/.exec(line);
    if (bullet || ordered) {
      flushParagraph();
      const items: string[] = [];
      const kind = bullet ? 'ul' : 'ol';
      while (i < lines.length) {
        const current = lines[i].trim();
        const item = kind === 'ul'
          ? /^[-*•]\s+(.+)$/.exec(current)
          : /^\d+[.)]\s+(.+)$/.exec(current);
        if (!item) break;
        items.push(item[1]);
        i += 1;
      }
      i -= 1;
      blocks.push(kind === 'ul' ? { type: 'ul', items } : { type: 'ol', items });
      continue;
    }

    paragraph.push(line);
  }
  flushParagraph();
  return blocks;
}

const headingClass = ['text-xl', 'text-lg', 'text-base', 'text-base'];

export default function SafeMarkdown({ text }: { text: string }) {
  const blocks = parseBlocks(text);
  return (
    <div className="space-y-3 text-base leading-relaxed text-body">
      {blocks.map((block, index) => {
        if (block.type === 'h') {
          const Tag = (`h${Math.min(block.level + 2, 4)}`) as 'h3' | 'h4';
          return (
            <Tag
              key={index}
              className={`font-semibold text-ink ${headingClass[block.level - 1]}`}
            >
              {inline(block.text, `h${index}`)}
            </Tag>
          );
        }
        if (block.type === 'ul' || block.type === 'ol') {
          const List = block.type === 'ul' ? 'ul' : 'ol';
          return (
            <List
              key={index}
              className={block.type === 'ul' ? 'list-disc space-y-1 pl-5' : 'list-decimal space-y-1 pl-5'}
            >
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{inline(item, `l${index}-${itemIndex}`)}</li>
              ))}
            </List>
          );
        }
        return <p key={index}>{inline(block.text, `p${index}`)}</p>;
      })}
    </div>
  );
}
