/**
 * 医保限制条件加载器
 * 支持 JSON / CSV / XLSX 三种格式
 */

import * as fs from 'fs';
import * as path from 'path';
import { parseCSVToTypedArray } from './csv-parser';

// xlsx 模块类型声明
interface XLSXModule {
  readFile(path: string): { SheetNames: string[]; Sheets: Record<string, unknown> };
  utils: {
    sheet_to_json<T>(sheet: unknown): T[];
  };
}

// 动态导入 xlsx（可选依赖）
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let xlsxModule: XLSXModule | null = null;
async function getXlsxModule(): Promise<XLSXModule> {
  if (xlsxModule) return xlsxModule!;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const mod = await import('xlsx') as XLSXModule;
    xlsxModule = mod;
    return xlsxModule!;
  } catch {
    throw new Error('xlsx 模块未安装，请运行: npm install xlsx');
  }
}

/**
 * 医保限制条件数据结构（对应 insurance-restrictions.json）
 */
export interface InsuranceRestriction {
  id: string;
  drugKeywords: string[];
  description: string;
  severity: 'high' | 'medium' | 'low';
  conflictDetection: {
    type: string;
    requiredDoc?: string;
    requiredDiagnosis?: string[];
    requiredCondition?: string;
  };
}

function detectFormat(filePath: string): 'json' | 'csv' | 'xlsx' {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.json') return 'json';
  if (ext === '.csv') return 'csv';
  if (ext === '.xlsx' || ext === '.xls') return 'xlsx';
  throw new Error(`不支持的文件格式: ${ext}，仅支持 .json/.csv/.xlsx`);
}

function readFile(filePath: string): string {
  if (!fs.existsSync(filePath)) {
    throw new Error(`文件不存在: ${filePath}`);
  }
  return fs.readFileSync(filePath, 'utf-8');
}

function loadFromJSON(filePath: string): InsuranceRestriction[] {
  const content = readFile(filePath);
  try {
    const data = JSON.parse(content);
    if (!Array.isArray(data)) {
      throw new Error('JSON格式错误：根元素应为数组');
    }
    return data as InsuranceRestriction[];
  } catch (e: any) {
    throw new Error(`JSON解析失败: ${e.message}`);
  }
}

function loadFromCSV(filePath: string): InsuranceRestriction[] {
  const content = readFile(filePath);
  // CSV字段映射
  const fieldMap: Record<string, keyof InsuranceRestriction> = {
    'id': 'id',
    '关键词': 'drugKeywords',
    'drug_keywords': 'drugKeywords',
    '限制描述': 'description',
    'description': 'description',
    '严重程度': 'severity',
    'severity': 'severity',
  };

  const raw = parseCSVToTypedArray<Record<string, string>>(content, { hasHeader: true });

  return raw.map(row => {
    const item: any = {};
    for (const [csvCol, field] of Object.entries(fieldMap)) {
      if (row[csvCol] !== undefined && row[csvCol] !== '') {
        if (field === 'drugKeywords') {
          // 关键词用分号或逗号分隔
          const kw = row[csvCol].split(/[;,]/).map(s => s.trim()).filter(s => s.length > 0);
          item[field] = kw;
        } else if (field === 'severity') {
          const val = row[csvCol].trim().toLowerCase();
          if (val === '高' || val === 'high') item[field] = 'high';
          else if (val === '中' || val === 'medium') item[field] = 'medium';
          else item[field] = 'low';
        } else {
          item[field] = row[csvCol];
        }
      }
    }
    // 补全conflictDetection默认结构
    if (!item.conflictDetection) {
      item.conflictDetection = { type: 'keyword' };
    }
    return item as InsuranceRestriction;
  }).filter(item => item.id && item.drugKeywords && item.drugKeywords.length > 0);
}

async function loadFromXLSX(filePath: string): Promise<InsuranceRestriction[]> {
  const XLSX = await getXlsxModule();
  const workbook = XLSX.readFile(filePath);
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  const jsonData: Array<Record<string, unknown>> = XLSX.utils.sheet_to_json(worksheet) as Array<Record<string, unknown>>;

  return jsonData.map((row: any) => {
    let keywords: string[] = [];
    if (row['关键词'] || row['drug_keywords']) {
      const kwStr = String(row['关键词'] || row['drug_keywords'] || '');
      keywords = kwStr.split(/[;,]/).map((s: string) => s.trim()).filter((s: string) => s.length > 0);
    }
    let severity: 'high' | 'medium' | 'low' = 'medium';
    const sev = String(row['严重程度'] || row['severity'] || '').toLowerCase();
    if (sev === '高' || sev === 'high') severity = 'high';
    else if (sev === '低' || sev === 'low') severity = 'low';

    return {
      id: String(row['id'] || ''),
      drugKeywords: keywords,
      description: String(row['限制描述'] || row['description'] || ''),
      severity,
      conflictDetection: row['conflictDetection'] || { type: 'keyword' },
    } as InsuranceRestriction;
  }).filter((item: InsuranceRestriction) => item.id && item.drugKeywords && item.drugKeywords.length > 0);
}

function validateRestriction(item: InsuranceRestriction, index: number): string[] {
  const errors: string[] = [];
  if (!item.id) errors.push(`第${index + 1}条：缺少id`);
  if (!item.drugKeywords || item.drugKeywords.length === 0) {
    errors.push(`第${index + 1}条（id=${item.id || '?'}）：缺少drugKeywords`);
  }
  if (!item.description) errors.push(`第${index + 1}条（id=${item.id || '?'}）：缺少description`);
  return errors;
}

/**
 * 加载医保限制条件
 * @param filePath 文件路径，支持 .json / .csv / .xlsx
 */
export async function loadRestrictions(filePath: string): Promise<InsuranceRestriction[]> {
  const format = detectFormat(filePath);
  let items: InsuranceRestriction[];

  switch (format) {
    case 'json':
      items = loadFromJSON(filePath);
      break;
    case 'csv':
      items = loadFromCSV(filePath);
      break;
    case 'xlsx':
      items = await loadFromXLSX(filePath);
      break;
  }

  const allErrors: string[] = [];
  items.forEach((item, idx) => {
    const errors = validateRestriction(item, idx);
    allErrors.push(...errors);
  });

  if (allErrors.length > 0) {
    throw new Error(`医保限制条件验证失败:\n  ${allErrors.join('\n  ')}`);
  }

  return items;
}

/**
 * 同步版本（仅支持JSON/CSV）
 */
export function loadRestrictionsSync(filePath: string): InsuranceRestriction[] {
  const format = detectFormat(filePath);
  if (format === 'xlsx') {
    throw new Error('XLSX格式需要使用异步方法 loadRestrictions()');
  }
  switch (format) {
    case 'json':
      return loadFromJSON(filePath);
    case 'csv':
      return loadFromCSV(filePath);
  }
}
