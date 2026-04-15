/**
 * 新药申请记录加载器
 * 支持 JSON / CSV / XLSX 三种格式
 */

import * as fs from 'fs';
import * as path from 'path';
import { DrugApplication } from '../models/drug-application';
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

function loadFromJSON(filePath: string): DrugApplication[] {
  const content = readFile(filePath);
  try {
    const data = JSON.parse(content);
    if (!Array.isArray(data)) {
      throw new Error('JSON格式错误：根元素应为数组');
    }
    return data as DrugApplication[];
  } catch (e: any) {
    throw new Error(`JSON解析失败: ${e.message}`);
  }
}

function loadFromCSV(filePath: string): DrugApplication[] {
  const content = readFile(filePath);
  const fieldMap: Record<string, keyof DrugApplication> = {
    'id': 'id',
    '药品ID': 'drugId',
    'drug_id': 'drugId',
    '申请人': 'applicant',
    'applicant': 'applicant',
    '科室': 'dept',
    'dept': 'dept',
    '申请日期': 'date',
    'date': 'date',
    '申请理由': 'reason',
    'reason': 'reason',
    '预期成本': 'expectedCost',
    'expected_cost': 'expectedCost',
    '临床依据': 'clinicalBasis',
    'clinical_basis': 'clinicalBasis',
    '预计患者数': 'expectedPatients',
    'expected_patients': 'expectedPatients',
    '申请状态': 'status',
    'status': 'status',
  };

  const raw = parseCSVToTypedArray<Record<string, string>>(content, { hasHeader: true });

  return raw.map(row => {
    const item: any = {};
    for (const [csvCol, field] of Object.entries(fieldMap)) {
      if (row[csvCol] !== undefined && row[csvCol] !== '') {
        if (field === 'expectedCost') {
          // 预期成本可能是纯数字或带文字说明
          const numStr = String(row[csvCol]).replace(/[^0-9.]/g, '');
          item[field] = parseFloat(numStr) || 0;
        } else if (field === 'expectedPatients') {
          item[field] = parseInt(row[csvCol], 10) || undefined;
        } else if (field === 'status') {
          const val = row[csvCol].trim();
          if (['pending', 'approved', 'rejected'].includes(val)) {
            item[field] = val;
          } else if (['待审批', 'pending'].includes(val)) {
            item[field] = 'pending';
          } else if (['已批准', 'approved'].includes(val)) {
            item[field] = 'approved';
          } else if (['已拒绝', 'rejected'].includes(val)) {
            item[field] = 'rejected';
          }
        } else {
          item[field] = row[csvCol];
        }
      }
    }
    return item as DrugApplication;
  }).filter(item => item.id && item.drugId);
}

async function loadFromXLSX(filePath: string): Promise<DrugApplication[]> {
  const XLSX = await getXlsxModule();
  const workbook = XLSX.readFile(filePath);
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  const jsonData: Array<Record<string, unknown>> = XLSX.utils.sheet_to_json(worksheet) as Array<Record<string, unknown>>;

  return jsonData.map((row: any) => {
    let expectedCost = 0;
    const costStr = String(row['预期成本'] || row['expected_cost'] || '0');
    const numStr = costStr.replace(/[^0-9.]/g, '');
    expectedCost = parseFloat(numStr) || 0;

    let status: DrugApplication['status'] = 'pending';
    const statusStr = String(row['申请状态'] || row['status'] || 'pending').toLowerCase();
    if (statusStr === 'approved' || statusStr === '已批准') status = 'approved';
    else if (statusStr === 'rejected' || statusStr === '已拒绝') status = 'rejected';

    return {
      id: String(row['id'] || ''),
      drugId: String(row['药品ID'] || row['drug_id'] || ''),
      applicant: String(row['申请人'] || row['applicant'] || ''),
      dept: String(row['科室'] || row['dept'] || ''),
      date: String(row['申请日期'] || row['date'] || ''),
      reason: String(row['申请理由'] || row['reason'] || ''),
      expectedCost,
      clinicalBasis: String(row['临床依据'] || row['clinical_basis'] || ''),
      expectedPatients: parseInt(String(row['预计患者数'] || row['expected_patients'] || ''), 10) || undefined,
      status,
    } as DrugApplication;
  }).filter((item: DrugApplication) => item.id && item.drugId);
}

function validateApplication(item: DrugApplication, index: number): string[] {
  const errors: string[] = [];
  if (!item.id) errors.push(`第${index + 1}条：缺少id`);
  if (!item.drugId) errors.push(`第${index + 1}条（id=${item.id || '?'}）：缺少drugId`);
  if (!item.applicant) errors.push(`第${index + 1}条（id=${item.id || '?'}）：缺少applicant`);
  if (!item.dept) errors.push(`第${index + 1}条（id=${item.id || '?'}）：缺少dept`);
  if (!item.reason) errors.push(`第${index + 1}条（id=${item.id || '?'}）：缺少reason`);
  return errors;
}

/**
 * 加载新药申请记录
 * @param filePath 文件路径，支持 .json / .csv / .xlsx
 */
export async function loadApplications(filePath: string): Promise<DrugApplication[]> {
  const format = detectFormat(filePath);
  let items: DrugApplication[];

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
    const errors = validateApplication(item, idx);
    allErrors.push(...errors);
  });

  if (allErrors.length > 0) {
    throw new Error(`申请记录验证失败:\n  ${allErrors.join('\n  ')}`);
  }

  return items;
}

/**
 * 同步版本（仅支持JSON/CSV）
 */
export function loadApplicationsSync(filePath: string): DrugApplication[] {
  const format = detectFormat(filePath);
  if (format === 'xlsx') {
    throw new Error('XLSX格式需要使用异步方法 loadApplications()');
  }
  switch (format) {
    case 'json':
      return loadFromJSON(filePath);
    case 'csv':
      return loadFromCSV(filePath);
  }
}
