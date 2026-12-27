export class CsvParseError extends Error {
  constructor(
    message: string,
    public readonly row: number,
  ) {
    super(message);
    this.name = 'CsvParseError';
  }
}

export type CsvRecord = {
  fields: string[];
  lineNumber: number;
};

/**
 * Parses RFC 4180 compliant CSV text into records with 1-based line numbers.
 * Handles quoted fields, escaped `""`, CRLF/LF, and newlines inside quoted fields.
 */
export function parseCsv(text: string): CsvRecord[] {
  const records: CsvRecord[] = [];
  let currentFields: string[] = [];
  let currentField = '';
  let inQuotes = false;
  let recordStartLine = 1;
  let currentLine = 1;
  let i = 0;
  const len = text.length;

  while (i < len) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < len && text[i + 1] === '"') {
          // Escaped double-quote: "" -> "
          currentField += '"';
          i += 2;
          continue;
        }
        // End of quoted field
        inQuotes = false;
        i++;
        // Verify no unexpected trailing characters before next delimiter or line break
        while (i < len && text[i] !== ',' && text[i] !== '\r' && text[i] !== '\n') {
          if (text[i] !== ' ' && text[i] !== '\t') {
            throw new CsvParseError(
              `Malformed CSV: unexpected character "${text[i]}" after closing quote at row ${currentLine}`,
              currentLine,
            );
          }
          i++;
        }
        continue;
      }
      if (ch === '\n') {
        currentLine++;
      }
      currentField += ch;
      i++;
    } else {
      // Outside of quotes
      if (ch === '"') {
        if (currentField.trim().length > 0) {
          throw new CsvParseError(
            `Malformed CSV: quote appeared inside unquoted field at row ${currentLine}`,
            currentLine,
          );
        }
        inQuotes = true;
        currentField = '';
        i++;
      } else if (ch === ',') {
        currentFields.push(currentField);
        currentField = '';
        i++;
      } else if (ch === '\r') {
        if (i + 1 < len && text[i + 1] === '\n') {
          i++;
        }
        currentFields.push(currentField);
        records.push({ fields: currentFields, lineNumber: recordStartLine });
        currentFields = [];
        currentField = '';
        currentLine++;
        recordStartLine = currentLine;
        i++;
      } else if (ch === '\n') {
        currentFields.push(currentField);
        records.push({ fields: currentFields, lineNumber: recordStartLine });
        currentFields = [];
        currentField = '';
        currentLine++;
        recordStartLine = currentLine;
        i++;
      } else {
        currentField += ch;
        i++;
      }
    }
  }

  if (inQuotes) {
    throw new CsvParseError(
      `Malformed CSV: unclosed quote starting at row ${recordStartLine}`,
      recordStartLine,
    );
  }

  // Push final record if there are fields or a non-empty field
  if (currentFields.length > 0 || currentField.length > 0) {
    currentFields.push(currentField);
    records.push({ fields: currentFields, lineNumber: recordStartLine });
  }

  // Filter out a single trailing empty record (e.g. from a trailing newline)
  if (
    records.length > 0 &&
    records[records.length - 1]?.fields.length === 1 &&
    records[records.length - 1]?.fields[0]?.trim() === ''
  ) {
    records.pop();
  }

  return records;
}

/**
 * Serializes rows of string fields into an RFC 4180 compliant CSV string with CRLF line breaks.
 */
export function serializeCsv(rows: ReadonlyArray<ReadonlyArray<string>>): string {
  const lines: string[] = [];
  for (const row of rows) {
    const formatted = row.map((field) => {
      if (
        field.includes('"') ||
        field.includes(',') ||
        field.includes('\n') ||
        field.includes('\r') ||
        field.startsWith(' ') ||
        field.endsWith(' ')
      ) {
        return `"${field.replace(/"/g, '""')}"`;
      }
      return field;
    });
    lines.push(formatted.join(','));
  }
  return lines.length > 0 ? `${lines.join('\r\n')}\r\n` : '';
}
