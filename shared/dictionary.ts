/**
 * Parse dictionary text (one word per line). Req 1.2, 1.3.
 * Keeps non-empty lines that are exactly five letters a-z (lowercased, in order).
 * Every other non-empty line yields a warning that includes its 1-based line number.
 */
export function parseDictionary(text: string): { words: string[]; warnings: string[] } {
  const words: string[] = [];
  const warnings: string[] = [];
  const lines = text.split(/\r\n|\n|\r/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === '') continue;
    const candidate = line.trim();
    if (/^[a-zA-Z]{5}$/.test(candidate)) {
      words.push(candidate.toLowerCase());
    } else {
      warnings.push(`Skipping invalid dictionary line ${i + 1}: ${JSON.stringify(line)}`);
    }
  }
  return { words, warnings };
}
