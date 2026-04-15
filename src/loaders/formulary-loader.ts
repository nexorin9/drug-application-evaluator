/**
 * 药品目录加载器
 * 支持 JSON / CSV / XLSX 三种格式
 */

import * as fs from 'fs';
import * as path from 'path';
import { DrugItem } from '../models/drug-item';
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
 * 检测文件格式
 */
function detectFormat(filePath: string): 'json' | 'csv' | 'xlsx' {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.json') return 'json';
  if (ext === '.csv') return 'csv';
  if (ext === '.xlsx' || ext === '.xls') return 'xlsx';
  throw new Error(`不支持的文件格式: ${ext}，仅支持 .json/.csv/.xlsx`);
}

/**
 * 读取文件内容
 */
function readFile(filePath: string): string {
  if (!fs.existsSync(filePath)) {
    throw new Error(`文件不存在: ${filePath}`);
  }
  return fs.readFileSync(filePath, 'utf-8');
}

/**
 * JSON格式加载
 */
function loadFromJSON(filePath: string): DrugItem[] {
  const content = readFile(filePath);
  try {
    const data = JSON.parse(content);
    if (!Array.isArray(data)) {
      throw new Error('JSON格式错误：根元素应为数组');
    }
    return data as DrugItem[];
  } catch (e: any) {
    throw new Error(`JSON解析失败: ${e.message}`);
  }
}

/**
 * CSV格式加载
 */
function loadFromCSV(filePath: string): DrugItem[] {
  const content = readFile(filePath);
  // 字段映射：CSV表头 → DrugItem字段
  const fieldMap: Record<string, keyof DrugItem> = {
    'id': 'id',
    '通用名': 'genericName',
    '通用名称': 'genericName',
    'generic_name': 'genericName',
    '商品名': 'brandName',
    '商品名称': 'brandName',
    'brand_name': 'brandName',
    '规格': 'spec',
    'spec': 'spec',
    '厂家': 'manufacturer',
    '生产厂家': 'manufacturer',
    'manufacturer': 'manufacturer',
    '单价': 'unitPrice',
    'unit_price': 'unitPrice',
    '价格': 'unitPrice',
    'ATC编码': 'atcCode',
    'atc_code': 'atcCode',
    'ATC': 'atcCode',
    'ATC分类': 'atcName',
    'atc_name': 'atcName',
    '医保分类': 'insuranceCategory',
    'insurance_category': 'insuranceCategory',
    'insuranceCategory': 'insuranceCategory',
    '限制条件': 'restrictions',
    'restrictions': 'restrictions',
    '审批日期': 'approvalDate',
    'approval_date': 'approvalDate',
    '日均剂量': 'dailyDosage',
    'daily_dosage': 'dailyDosage',
    '包装': 'packaging',
    'packaging': 'packaging',
  };

  const raw = parseCSVToTypedArray<Record<string, string>>(content, { hasHeader: true });

  return raw.map(row => {
    const item: any = {};
    for (const [csvCol, drugField] of Object.entries(fieldMap)) {
      if (row[csvCol] !== undefined && row[csvCol] !== '') {
        if (drugField === 'unitPrice') {
          item[drugField] = parseFloat(row[csvCol]) || 0;
        } else if (drugField === 'insuranceCategory') {
          const val = row[csvCol].trim();
          if (['甲类', '乙类', '丙类'].includes(val)) {
            item[drugField] = val;
          } else {
            item[drugField] = '丙类'; // 默认丙类
          }
        } else {
          item[drugField] = row[csvCol];
        }
      }
    }
    return item as DrugItem;
  }).filter(item => item.id && item.genericName);
}

/**
 * XLSX格式加载
 */
async function loadFromXLSX(filePath: string): Promise<DrugItem[]> {
  const XLSX = await getXlsxModule();
  const workbook = XLSX.readFile(filePath);
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  const jsonData: Array<Record<string, unknown>> = XLSX.utils.sheet_to_json(worksheet) as Array<Record<string, unknown>>;

  // 字段映射（同CSV）
  const fieldMap: Record<string, keyof DrugItem> = {
    'id': 'id',
    '通用名': 'genericName',
    '通用名称': 'genericName',
    'generic_name': 'genericName',
    '商品名': 'brandName',
    '商品名称': 'brandName',
    'brand_name': 'brandName',
    '规格': 'spec',
    'spec': 'spec',
    '厂家': 'manufacturer',
    '生产厂家': 'manufacturer',
    'manufacturer': 'manufacturer',
    '单价': 'unitPrice',
    'unit_price': 'unitPrice',
    '价格': 'unitPrice',
    'ATC编码': 'atcCode',
    'atc_code': 'atcCode',
    'ATC': 'atcCode',
    'ATC分类': 'atcName',
    'atc_name': 'atcName',
    '医保分类': 'insuranceCategory',
    'insurance_category': 'insuranceCategory',
    'insuranceCategory': 'insuranceCategory',
    '限制条件': 'restrictions',
    'restrictions': 'restrictions',
    '审批日期': 'approvalDate',
    'approval_date': 'approvalDate',
    '日均剂量': 'dailyDosage',
    'daily_dosage': 'dailyDosage',
    '包装': 'packaging',
    'packaging': 'packaging',
  };

  return jsonData.map(row => {
    const item: any = {};
    for (const [xlsCol, drugField] of Object.entries(fieldMap)) {
      if (row[xlsCol] !== undefined && row[xlsCol] !== '') {
        if (drugField === 'unitPrice') {
          item[drugField] = parseFloat(String(row[xlsCol])) || 0;
        } else if (drugField === 'insuranceCategory') {
          const val = String(row[xlsCol]).trim();
          if (['甲类', '乙类', '丙类'].includes(val)) {
            item[drugField] = val;
          } else {
            item[drugField] = '丙类';
          }
        } else {
          item[drugField] = String(row[xlsCol]);
        }
      }
    }
    return item as DrugItem;
  }).filter(item => item.id && item.genericName);
}

/**
 * 验证药品数据必填字段
 */
function validateDrugItem(item: DrugItem, index: number): string[] {
  const errors: string[] = [];
  if (!item.id) errors.push(`第${index + 1}条：缺少id`);
  if (!item.genericName) errors.push(`第${index + 1}条（id=${item.id || '?'}）：缺少genericName`);
  if (typeof item.unitPrice !== 'number') errors.push(`第${index + 1}条（id=${item.id || '?'}）：unitPrice应为数字`);
  return errors;
}

/**
 * 加载药品目录
 * @param filePath 文件路径，支持 .json / .csv / .xlsx
 */
export async function loadFormulary(filePath: string): Promise<DrugItem[]> {
  const format = detectFormat(filePath);
  let items: DrugItem[];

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

  // 验证必填字段
  const allErrors: string[] = [];
  items.forEach((item, idx) => {
    const errors = validateDrugItem(item, idx);
    allErrors.push(...errors);
  });

  if (allErrors.length > 0) {
    throw new Error(`药品数据验证失败:\n  ${allErrors.join('\n  ')}`);
  }

  return items;
}

/**
 * 同步版本（仅支持JSON/CSV）
 */
export function loadFormularySync(filePath: string): DrugItem[] {
  const format = detectFormat(filePath);
  if (format === 'xlsx') {
    throw new Error('XLSX格式需要使用异步方法 loadFormulary()');
  }

  switch (format) {
    case 'json':
      return loadFromJSON(filePath);
    case 'csv':
      return loadFromCSV(filePath);
  }
}
