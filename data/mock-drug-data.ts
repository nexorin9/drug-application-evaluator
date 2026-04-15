import * as fs from 'fs';
import * as path from 'path';

/**
 * 数据验证结果
 */
export interface ValidationResult {
  valid: boolean;
  errors: string[];
  summary: {
    formularyCount: number;
    atcCategories: Set<string>;
    insuranceRestrictionsCount: number;
    applicationsCount: number;
  };
}

/**
 * 验证药品目录数据
 */
function validateFormulary(data: any): string[] {
  const errors: string[] = [];

  if (!Array.isArray(data)) {
    errors.push('formulary.json 必须是数组格式');
    return errors;
  }

  if (data.length < 30) {
    errors.push(`formulary.json 药品数量不足：当前${data.length}条，需要至少30条`);
  }

  const requiredFields = ['id', 'genericName', 'brandName', 'spec', 'manufacturer', 'unitPrice', 'atcCode', 'insuranceCategory'];
  const validCategories = ['甲类', '乙类', '丙类'];

  data.forEach((drug: any, index: number) => {
    for (const field of requiredFields) {
      if (drug[field] === undefined || drug[field] === null || drug[field] === '') {
        errors.push(`药品[${index}] 缺少必填字段: ${field}`);
      }
    }

    if (drug.unitPrice !== undefined && (typeof drug.unitPrice !== 'number' || drug.unitPrice < 0)) {
      errors.push(`药品[${index}] 单价格式错误: ${drug.unitPrice}`);
    }

    if (drug.insuranceCategory && !validCategories.includes(drug.insuranceCategory)) {
      errors.push(`药品[${index}] 医保分类无效: ${drug.insuranceCategory}`);
    }
  });

  return errors;
}

/**
 * 验证ATC分类覆盖
 */
function validateATCCoverage(data: any[]): string[] {
  const errors: string[] = [];

  // 抗生素：J01开头
  const antibiotics = data.filter(d => d.atcCode && d.atcCode.startsWith('J01'));
  // 心血管：C开头（排除C01BA=C01BD=C01BG等）
  const cardiovascular = data.filter(d => d.atcCode && d.atcCode.startsWith('C') && !d.atcCode.startsWith('C01'));
  // 代谢药：A10开头
  const metabolic = data.filter(d => d.atcCode && d.atcCode.startsWith('A10'));

  if (antibiotics.length < 8) {
    errors.push(`抗生素类药品不足：当前${antibiotics.length}个，需要至少8个`);
  }
  if (cardiovascular.length < 8) {
    errors.push(`心血管类药品不足：当前${cardiovascular.length}个，需要至少8个`);
  }
  if (metabolic.length < 8) {
    errors.push(`代谢类药品不足：当前${metabolic.length}个，需要至少8个`);
  }

  return errors;
}

/**
 * 验证医保限制数据
 */
function validateRestrictions(data: any): string[] {
  const errors: string[] = [];

  if (!Array.isArray(data)) {
    errors.push('insurance-restrictions.json 必须是数组格式');
    return errors;
  }

  if (data.length < 10) {
    errors.push(`insurance-restrictions.json 限制条件不足：当前${data.length}条，需要至少10条`);
  }

  const requiredFields = ['id', 'drugKeywords', 'description', 'severity'];

  data.forEach((restriction: any, index: number) => {
    for (const field of requiredFields) {
      if (restriction[field] === undefined || restriction[field] === null) {
        errors.push(`限制条件[${index}] 缺少必填字段: ${field}`);
      }
    }

    if (!Array.isArray(restriction.drugKeywords) || restriction.drugKeywords.length === 0) {
      errors.push(`限制条件[${index}] drugKeywords 必须是非空数组`);
    }

    const validSeverities = ['low', 'medium', 'high'];
    if (restriction.severity && !validSeverities.includes(restriction.severity)) {
      errors.push(`限制条件[${index}] severity 无效: ${restriction.severity}`);
    }
  });

  return errors;
}

/**
 * 验证申请数据
 */
function validateApplications(data: any): string[] {
  const errors: string[] = [];

  if (!Array.isArray(data)) {
    errors.push('applications.json 必须是数组格式');
    return errors;
  }

  if (data.length < 3) {
    errors.push(`applications.json 申请数量不足：当前${data.length}条，需要至少3条`);
  }

  const requiredFields = ['id', 'drugId', 'applicant', 'dept', 'date', 'reason', 'expectedCost'];

  data.forEach((app: any, index: number) => {
    for (const field of requiredFields) {
      if (app[field] === undefined || app[field] === null || app[field] === '') {
        errors.push(`申请[${index}] 缺少必填字段: ${field}`);
      }
    }
  });

  return errors;
}

/**
 * 验证所有mock数据
 */
export function validateMockData(dataDir: string): ValidationResult {
  const errors: string[] = [];
  const atcCategories = new Set<string>();

  // 读取数据文件
  const formularyPath = path.join(dataDir, 'formulary.json');
  const restrictionsPath = path.join(dataDir, 'insurance-restrictions.json');
  const applicationsPath = path.join(dataDir, 'applications.json');

  let formularyData: any[] = [];
  let restrictionsData: any[] = [];
  let applicationsData: any[] = [];

  try {
    const formularyContent = fs.readFileSync(formularyPath, 'utf-8');
    formularyData = JSON.parse(formularyContent);
    formularyData.forEach(d => {
      if (d.atcCode) {
        atcCategories.add(d.atcCode.charAt(0)); // 取ATC第一位
      }
    });
  } catch (e: any) {
    errors.push(`读取 formulary.json 失败: ${e.message}`);
  }

  try {
    const restrictionsContent = fs.readFileSync(restrictionsPath, 'utf-8');
    restrictionsData = JSON.parse(restrictionsContent);
  } catch (e: any) {
    errors.push(`读取 insurance-restrictions.json 失败: ${e.message}`);
  }

  try {
    const applicationsContent = fs.readFileSync(applicationsPath, 'utf-8');
    applicationsData = JSON.parse(applicationsContent);
  } catch (e: any) {
    errors.push(`读取 applications.json 失败: ${e.message}`);
  }

  // 执行验证
  errors.push(...validateFormulary(formularyData));
  errors.push(...validateATCCoverage(formularyData));
  errors.push(...validateRestrictions(restrictionsData));
  errors.push(...validateApplications(applicationsData));

  return {
    valid: errors.length === 0,
    errors,
    summary: {
      formularyCount: formularyData.length,
      atcCategories,
      insuranceRestrictionsCount: restrictionsData.length,
      applicationsCount: applicationsData.length,
    },
  };
}

/**
 * 主函数：验证data目录下的所有mock数据
 */
export function main(): void {
  const dataDir = path.join(__dirname, '..');
  const result = validateMockData(dataDir);

  console.log('=== Mock数据验证结果 ===');
  console.log(`formulary.json: ${result.summary.formularyCount} 条药品记录`);
  console.log(`ATC大类覆盖: ${Array.from(result.summary.atcCategories).sort().join(', ')}`);
  console.log(`insurance-restrictions.json: ${result.summary.insuranceRestrictionsCount} 条限制条件`);
  console.log(`applications.json: ${result.summary.applicationsCount} 条申请记录`);

  if (result.valid) {
    console.log('\n✓ 所有验证通过！');
  } else {
    console.log('\n✗ 验证失败：');
    result.errors.forEach(err => console.log(`  - ${err}`));
    process.exit(1);
  }
}

// 如果直接运行此脚本
if (require.main === module) {
  main();
}