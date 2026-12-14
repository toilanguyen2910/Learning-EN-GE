import React from 'react';

function renderInline(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#111827] dark:text-[#F8FAFC]">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={idx}
          className="font-mono text-[0.875em] bg-[#EFF2F7] dark:bg-[#1E293B] text-[#111827] dark:text-[#F1F5F9] px-1.5 py-0.5 rounded"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      return (
        <em key={idx} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

export function MarkdownView({ content, className = '' }: { content: string; className?: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyBase: number) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`list-${keyBase}`} className="list-disc pl-5 space-y-1.5 text-[15px] text-[#374151] dark:text-[#CBD5E1]">
        {listItems.map((item, i) => (
          <li key={i} className="leading-relaxed">
            {renderInline(item)}
          </li>
        ))}
      </ul>,
    );
    listItems = [];
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(index);
      return;
    }

    if (line.startsWith('### ')) {
      flushList(index);
      blocks.push(
        <h4 key={index} className="font-display text-base font-semibold text-[#111827] dark:text-[#F8FAFC] pt-2">
          {renderInline(line.slice(4))}
        </h4>,
      );
      return;
    }

    if (line.startsWith('## ')) {
      flushList(index);
      blocks.push(
        <h3 key={index} className="font-display text-lg font-semibold text-[#111827] dark:text-[#F8FAFC] pt-3">
          {renderInline(line.slice(3))}
        </h3>,
      );
      return;
    }

    if (line.startsWith('# ')) {
      flushList(index);
      blocks.push(
        <h3 key={index} className="font-display text-xl font-semibold text-[#111827] dark:text-[#F8FAFC] pt-2">
          {renderInline(line.slice(2))}
        </h3>,
      );
      return;
    }

    if (/^[-*•]\s+/.test(line)) {
      listItems.push(line.replace(/^[-*•]\s+/, ''));
      return;
    }

    if (/^\d+\.\s+/.test(line)) {
      listItems.push(line.replace(/^\d+\.\s+/, ''));
      return;
    }

    flushList(index);
    blocks.push(
      <p key={index} className="text-[15px] text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
        {renderInline(line)}
      </p>,
    );
  });

  flushList(lines.length);

  return <div className={`space-y-2.5 ${className}`}>{blocks}</div>;
}
