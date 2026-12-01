import type { ReactNode } from "react";

// Turns inline markers inside a single line into React nodes:
// **bold**, *italic* / _italic_, and `inline code`. Keeps it to the
// non-nested cases the reference notes actually use.
function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|_[^_]+_)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${i++}`;
    if (token.startsWith("**")) {
      nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("`")) {
      nodes.push(
        <code key={key} className="rounded bg-gray-100 px-1 py-0.5 text-sm">
          {token.slice(1, -1)}
        </code>
      );
    } else {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    }
    lastIndex = pattern.lastIndex;
  }
  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

// Walks the markdown line by line and builds block elements: headings,
// fenced code blocks, bullet lists, and paragraphs.
export function renderMarkdown(source: string): ReactNode {
  const lines = source.split("\n");
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];
  let key = 0;
  let i = 0;

  function flushList() {
    if (listItems.length === 0) return;
    const items = listItems;
    const listKey = key++;
    blocks.push(
      <ul key={`ul-${listKey}`} className="my-2 list-disc pl-6">
        {items.map((item, idx) => (
          <li key={idx}>{renderInline(item, `li-${listKey}-${idx}`)}</li>
        ))}
      </ul>
    );
    listItems = [];
  }

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block: ``` opens and the next ``` closes it.
    if (line.trim().startsWith("```")) {
      flushList();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip the closing fence
      blocks.push(
        <pre
          key={`pre-${key++}`}
          className="my-2 overflow-x-auto rounded-lg bg-[#252B45] p-3 text-sm text-gray-100"
        >
          <code>{codeLines.join("\n")}</code>
        </pre>
      );
      continue;
    }

    if (line.startsWith("### ")) {
      flushList();
      blocks.push(
        <h3 key={`h-${key++}`} className="mt-3 text-lg font-semibold">
          {renderInline(line.slice(4), `h3-${key}`)}
        </h3>
      );
      i++;
      continue;
    }
    if (line.startsWith("## ")) {
      flushList();
      blocks.push(
        <h2 key={`h-${key++}`} className="mt-3 text-xl font-semibold">
          {renderInline(line.slice(3), `h2-${key}`)}
        </h2>
      );
      i++;
      continue;
    }
    if (line.startsWith("# ")) {
      flushList();
      blocks.push(
        <h1 key={`h-${key++}`} className="mt-3 text-2xl font-bold">
          {renderInline(line.slice(2), `h1-${key}`)}
        </h1>
      );
      i++;
      continue;
    }

    if (line.startsWith("- ") || line.startsWith("* ")) {
      listItems.push(line.slice(2));
      i++;
      continue;
    }

    if (line.trim() === "") {
      flushList();
      i++;
      continue;
    }

    flushList();
    blocks.push(
      <p key={`p-${key++}`} className="my-2">
        {renderInline(line, `p-${key}`)}
      </p>
    );
    i++;
  }
  flushList();

  return <div className="text-[#252B45]">{blocks}</div>;
}