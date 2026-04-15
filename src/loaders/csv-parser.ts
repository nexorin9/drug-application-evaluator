/**
 * 轻量级CSV解析器（不依赖外部库）
 * 支持标准CSV格式：逗号分隔、引号包裹、换行符
 */

export interface ParseOptions {
  /** 第一行是否为表头 */
  hasHeader: boolean;
  /** 自定义分隔符，默认逗号 */
  delimiter?: string;
  /** 是否trim每个字段 */
  trim?: boolean;
}

/**
 * 解析CSV行为:
 * - 双引号包裹的字段内可以包含逗号和换行
 * - 字段内的双引号用两个双引号转义
 */
function parseCSVLine(line: string, delimiter: string = ','): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;
  let i = 0;

  while (i < line.length) {
    const ch = line[i];
    const nextCh = line[i + 1];

    if (inQuotes) {
      if (ch === '"') {
        if (nextCh === '"') {
          // 转义的双引号
          current += '"';
          i += 2;
          continue;
        } else {
          // 结束引号
          inQuotes = false;
          i++;
          continue;
        }
      } else {
        current += ch;
        i++;
        continue;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
        i++;
        continue;
      } else if (ch === delimiter) {
        fields.push(current);
        current = '';
        i++;
        continue;
      } else {
        current += ch;
        i++;
        continue;
      }
    }
  }

  // 最后一个字段
  fields.push(current);
  return fields;
}

/**
 * 解析CSV文本为字符串数组
 */
export function parseCSV(content: string, options: ParseOptions = { hasHeader: true }): { headers: string[]; rows: string[][] } {
  const lines = content.split(/\r?\n/).filter(line => line.trim().length > 0);
  const delimiter = options.delimiter ?? ',';

  if (lines.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = parseCSVLine(lines[0], delimiter).map(h => options.trim ? h.trim() : h);

  if (!options.hasHeader) {
    // 无表头时生成虚拟列名
    const firstRow = parseCSVLine(lines[0], delimiter);
    const syntheticHeaders = firstRow.map((_, idx) => `column${idx}`);
    return {
      headers: syntheticHeaders,
      rows: lines.map(line => parseCSVLine(line, delimiter).map(f => options.trim ? f.trim() : f))
    };
  }

  const rows = lines.slice(1).map(line => parseCSVLine(line, delimiter).map(f => options.trim ? f.trim() : f));

  return { headers, rows };
}

/**
 * 将CSV解析为对象数组
 */
export function parseCSVToObjects<T = Record<string, string>>(content: string, options: ParseOptions = { hasHeader: true }): T[] {
  const { headers, rows } = parseCSV(content, options);
  return rows.map(row => {
    const obj: Record<string, string> = {};
    headers.forEach((header, idx) => {
      obj[header] = row[idx] ?? '';
    });
    return obj as T;
  });
}

/**
 * 将CSV内容转换为指定类型数组
 */
export function parseCSVToTypedArray<T>(content: string, options: ParseOptions = { hasHeader: true }): T[] {
  const objects = parseCSVToObjects<Record<string, string>>(content, options);
  return objects as unknown as T[];
}
