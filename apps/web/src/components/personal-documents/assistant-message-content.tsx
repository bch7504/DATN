import type { ReactElement, ReactNode } from "react";
import { MathText } from "@/components/quiz/math-text";

const INLINE = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|`[^`\n]+`|\*\*[^\n]+?\*\*|__[^\n]+?__|\*[^*\n]+?\*|_[^_\n]+?_)/g;
// Both bracketed chunk IDs and provider citation envelopes are internal metadata.
const INTERNAL_CITATION = /[\[【［]chunk:[^\]】］\n]{1,160}[\]】］]|\uE200cite\uE202[^\uE200\uE201]*\uE201/gi;

/** Args: Markdown fragment and optional recursion depth/default 0 (max 6).
 * Input: untrusted model text; only explicit math, emphasis and code are interpreted.
 * Output: escaped React nodes/KaTeX, never raw model HTML. Errors: invalid math displays as source. */
function inline(text: string, depth = 0): ReactNode {
  if (depth >= 6) return text;
  return text.split(INLINE).map((part, index) => {
    if (part.startsWith("$") && part.endsWith("$") && part.length > 2) return <MathText key={index} text={part} />;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) return <code key={index} className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.9em]">{part.slice(1, -1)}</code>;
    if ((part.startsWith("**") && part.endsWith("**")) || (part.startsWith("__") && part.endsWith("__"))) return <strong key={index}>{inline(part.slice(2, -2), depth + 1)}</strong>;
    if ((part.startsWith("*") && part.endsWith("*")) || (part.startsWith("_") && part.endsWith("_"))) return <em key={index}>{inline(part.slice(1, -1), depth + 1)}</em>;
    return part;
  });
}

// Split only structural pipes. Keep absolute values in formulas and literal pipes in code.
function cells(line: string): string[] {
  return line.trim().replace(/^\||(?<!\\)\|$/g, "")
    .split(/(\$[^$\n]+\$|`[^`\n]+`|\\\||\|)/g)
    .reduce<string[]>((row, token) => {
      if (token === "|") row.push("");
      else row[row.length - 1] += token === "\\|" ? "|" : token;
      return row;
    }, [""]).map(cell => cell.trim());
}

function startsTable(lines: string[], index: number): boolean {
  const separator = lines[index + 1];
  return !!separator && lines[index].includes("|") && separator.includes("|")
    && /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)+\|?\s*$/.test(separator);
}

/** Args: required answer text; input is untrusted assistant output, not executable HTML.
 * Output: headings, paragraphs, lists, code and delimited LaTeX; internal chunk markers hidden.
 * Citation buttons remain rendered from Java's structured citations by the parent.
 * Errors: unsupported Markdown remains escaped text; malformed math uses MathText fallback. */
export function AssistantMessageContent({ text }: { text: string }): ReactElement {
  const lines = text.replace(/\r\n?/g, "\n").replace(INTERNAL_CITATION, "")
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, math: string) => `$$${math}$$`)
    .replace(/\\\((.*?)\\\)/g, (_, math: string) => `$${math}$`).split("\n");
  const blocks: ReactNode[] = [];
  let cursor = 0;
  while (cursor < lines.length) {
    const line = lines[cursor].trim();
    if (!line) { cursor++; continue; }
    if (line.startsWith("```")) {
      const code: string[] = [];
      cursor++;
      while (cursor < lines.length && !lines[cursor].trim().startsWith("```")) code.push(lines[cursor++]);
      if (cursor < lines.length) cursor++;
      blocks.push(<pre key={blocks.length} className="overflow-x-auto rounded-xl bg-slate-100 p-3 text-xs"><code>{code.join("\n")}</code></pre>);
      continue;
    }
    if (line.startsWith("$$")) {
      const math = [line];
      cursor++;
      if (line.length < 4 || !line.slice(2).includes("$$")) {
        while (cursor < lines.length) {
          const next = lines[cursor++]; math.push(next);
          if (next.includes("$$")) break;
        }
      }
      blocks.push(<div key={blocks.length} className="max-w-full overflow-x-auto"><MathText text={math.join("\n")} /></div>);
      continue;
    }
    if (startsTable(lines, cursor)) {
      const headers = cells(line);
      const rows: string[][] = [];
      cursor += 2;
      while (cursor < lines.length && lines[cursor].includes("|")) {
        const row = cells(lines[cursor]);
        if (row.length !== headers.length) break;
        rows.push(row);
        cursor++;
      }
      blocks.push(
        <div key={blocks.length} className="max-w-full overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100 text-slate-900">
              <tr>{headers.map((cell, i) => <th key={i} scope="col" className="min-w-24 px-3 py-2">{inline(cell)}</th>)}</tr>
            </thead>
            <tbody>{rows.map((row, i) => (
              <tr key={i} className="border-t border-slate-200 even:bg-slate-50">
                {row.map((cell, j) => <td key={j} className="px-3 py-2 align-top">{inline(cell)}</td>)}
              </tr>
            ))}</tbody>
          </table>
        </div>
      );
      continue;
    }
    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (heading) {
      const Heading = `h${Math.min(heading[1].length + 1, 6)}` as "h2" | "h3" | "h4" | "h5" | "h6";
      blocks.push(<Heading key={blocks.length} className="pt-1 text-base font-bold text-slate-900">{inline(heading[2])}</Heading>);
      cursor++; continue;
    }
    const list = /^(?:[-+*]|\d+[.)])\s+(.+)$/.exec(line);
    if (list) {
      const ordered = /^\d/.test(line);
      const List = ordered ? "ol" : "ul";
      const items: string[] = [];
      const pattern = ordered ? /^\d+[.)]\s+(.+)$/ : /^[-+*]\s+(.+)$/;
      while (cursor < lines.length) {
        const item = pattern.exec(lines[cursor].trim());
        if (!item) break;
        items.push(item[1]); cursor++;
      }
      blocks.push(<List key={blocks.length} start={ordered ? Number.parseInt(line, 10) : undefined} className={`${ordered ? "list-decimal" : "list-disc"} space-y-1 pl-5`}>{items.map((item, index) => <li key={index}>{inline(item)}</li>)}</List>);
      continue;
    }
    const paragraph = [lines[cursor++]];
    while (cursor < lines.length && lines[cursor].trim() && !startsTable(lines, cursor) && !/^(#{1,6}\s|```|\$\$|[-+*]\s|\d+[.)]\s)/.test(lines[cursor].trim())) paragraph.push(lines[cursor++]);
    blocks.push(<p key={blocks.length} className="whitespace-pre-line">{inline(paragraph.join("\n"))}</p>);
  }
  return <div className="min-w-0 space-y-3 break-words">{blocks}</div>;
}
