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

type ListItem = {
  text: string;
  children: ListItem[];
  childKind?: 'ul' | 'ol';
};

type Block =
  | { type: 'h'; level: number; text: string }
  | { type: 'p'; text: string }
  | { type: 'ul'; items: ListItem[] }
  | { type: 'ol'; items: ListItem[] };

function leadingSpaces(raw: string): number {
  const expanded = raw.replace(/\t/g, '  ');
  const match = /^( *)/.exec(expanded);
  return match ? match[1].length : 0;
}

function listMarker(trimmed: string): { kind: 'ul' | 'ol'; text: string } | null {
  const bullet = /^[-*•]\s+(.+)$/.exec(trimmed);
  if (bullet) return { kind: 'ul', text: bullet[1] };
  const ordered = /^\d+[.)]\s+(.+)$/.exec(trimmed);
  if (ordered) return { kind: 'ol', text: ordered[1] };
  return null;
}

function parseListItems(
  lines: string[],
  start: number,
  baseIndent: number,
  kind: 'ul' | 'ol'
): { items: ListItem[]; next: number } {
  const items: ListItem[] = [];
  let i = start;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!trimmed) break;

    const indent = leadingSpaces(raw);
    const marker = listMarker(trimmed);
    if (!marker) break;
    if (indent < baseIndent) break;

    if (indent > baseIndent) {
      if (!items.length) break;
      const nested = parseListItems(lines, i, indent, marker.kind);
      items[items.length - 1].children = nested.items;
      items[items.length - 1].childKind = marker.kind;
      i = nested.next;
      continue;
    }

    if (marker.kind !== kind) break;
    items.push({ text: marker.text, children: [] });
    i += 1;
  }

  return { items, next: i };
}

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
    const raw = lines[i];
    const line = raw.trim();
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

    const marker = listMarker(line);
    if (marker) {
      flushParagraph();
      const parsed = parseListItems(lines, i, leadingSpaces(raw), marker.kind);
      blocks.push({ type: marker.kind, items: parsed.items });
      i = parsed.next - 1;
      continue;
    }

    paragraph.push(line);
  }
  flushParagraph();
  return blocks;
}

function renderList(items: ListItem[], kind: 'ul' | 'ol', keyPrefix: string) {
  const List = kind === 'ul' ? 'ul' : 'ol';
  return (
    <List
      className={kind === 'ul' ? 'list-disc space-y-1 pl-5' : 'list-decimal space-y-1 pl-5'}
    >
      {items.map((item, itemIndex) => (
        <li key={itemIndex}>
          {inline(item.text, `${keyPrefix}-${itemIndex}`)}
          {item.children.length > 0
            ? renderList(item.children, item.childKind ?? 'ul', `${keyPrefix}-${itemIndex}-n`)
            : null}
        </li>
      ))}
    </List>
  );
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
          return <div key={index}>{renderList(block.items, block.type, `l${index}`)}</div>;
        }
        return <p key={index}>{inline(block.text, `p${index}`)}</p>;
      })}
    </div>
  );
}
