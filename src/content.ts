import raw from '../content.md?raw';

const sections = new Map<string, string[]>();
let key = '';
for (const line of raw.replace(/<!--[\s\S]*?-->/g, '').split('\n')) {
  const head = /^##\s+(\S+)\s*$/.exec(line);
  if (head) { key = head[1]; sections.set(key, []); } else if (key && line.trim()) sections.get(key)!.push(line.trim());
}

export function text(name: string): string[] {
  const lines = sections.get(name);
  if (!lines?.length) throw new Error(`content.md has no text under "## ${name}"`);
  return lines;
}
