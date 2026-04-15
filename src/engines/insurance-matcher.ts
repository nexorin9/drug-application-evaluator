import { DrugItem } from '../models/drug-item';
import { DrugApplication } from '../models/drug-application';
import { InsuranceConflict } from '../models/evaluation-result';

/**
 * 医保限制条件条目（来自JSON）
 */
export interface InsuranceRestriction {
  id: string;
  drugKeywords: string[];
  description: string;
  severity: 'high' | 'medium' | 'low';
  conflictDetection: {
    type: string;
    requiredDoc?: string | string[];
    requiredDiagnosis?: string | string[];
    requiredCondition?: string;
    requiredLab?: string | string[];
    requiredHistory?: string;
    requiredComorbidity?: string[];
    requiredProcedure?: string;
  };
}

/**
 * 医保限制条件匹配器
 * 检测申请药品与医保限制的冲突点
 */
export class InsuranceMatcher {
  /**
   * 关键词匹配：查找与药品相关的医保限制条件
   */
  matchRestrictions(drug: DrugItem, restrictions: InsuranceRestriction[]): InsuranceRestriction[] {
    const matched: InsuranceRestriction[] = [];
    const searchText = `${drug.genericName} ${drug.brandName} ${drug.atcName}`.toLowerCase();

    for (const restriction of restrictions) {
      for (const keyword of restriction.drugKeywords) {
        if (searchText.includes(keyword.toLowerCase())) {
          matched.push(restriction);
          break;
        }
      }
    }

    return matched;
  }

  /**
   * 检测申请理由与医保限制的语义冲突
   */
  detectConflicts(drug: DrugItem, application: DrugApplication): InsuranceConflict[] {
    const conflicts: InsuranceConflict[] = [];

    // 从data目录加载的限制条件（需要外部传入或加载）
    // 这里根据申请理由中的关键词与已知限制类型进行语义检测
    const reason = application.reason.toLowerCase();
    const clinicalBasis = application.clinicalBasis?.toLowerCase() || '';

    // 检测敏感关键词与限制类型的映射
    const sensitivityChecks: Array<{
      keywords: string[];
      restrictionType: InsuranceConflict['type'];
      description: string;
      severity: InsuranceConflict['severity'];
      suggestion: string;
    }> = [
      {
        keywords: ['耐药', '多重耐药', '耐甲氧西林'],
        restrictionType: 'indication',
        description: '药品可能涉及特殊抗感染适应症，需确认是否符合医保支付条件',
        severity: '高',
        suggestion: '提供细菌培养和药敏结果证明'
      },
      {
        keywords: ['急性冠脉综合征', 'acs', '心梗', '冠心病'],
        restrictionType: 'diagnosis',
        description: '涉及心血管疾病适应症，需确认诊断依据完备性',
        severity: '高',
        suggestion: '提供心电图和心肌酶检查结果'
      },
      {
        keywords: ['高血脂', '血脂异常', '胆固醇', 'ldl-c'],
        restrictionType: 'dosage',
        description: '涉及调脂适应症，需提供血脂检查报告',
        severity: '中',
        suggestion: '提供近期血脂检查报告'
      },
      {
        keywords: ['糖尿病', '血糖控制不佳', '胰岛素'],
        restrictionType: 'treatment_history',
        description: '涉及糖尿病治疗，需确认既往用药史',
        severity: '中',
        suggestion: '提供既往降糖药物使用记录'
      },
      {
        keywords: ['心力衰竭', '心衰', '慢性肾脏病', '肾衰'],
        restrictionType: 'indication',
        description: '涉及心肾合并症，需确认是否符合医保支付条件',
        severity: '高',
        suggestion: '提供心功能和肾功能评估报告'
      },
      {
        keywords: ['消化性溃疡', '胃食管反流', '胃炎'],
        restrictionType: 'diagnosis',
        description: '涉及消化系统适应症，需确认诊断依据',
        severity: '低',
        suggestion: '提供胃镜或相关检查报告'
      },
      {
        keywords: ['肺炎', '社区获得性肺炎', '感染'],
        restrictionType: 'diagnosis',
        description: '涉及感染性疾病，需确认细菌学依据',
        severity: '中',
        suggestion: '提供细菌培养结果（如有）'
      },
      {
        keywords: ['pci', '介入', '支架', '冠状动脉介入'],
        restrictionType: 'procedure_required',
        description: '涉及心血管介入治疗，需确认手术记录或诊断',
        severity: '高',
        suggestion: '提供PCI手术记录或相关诊断证明'
      }
    ];

    const allText = `${reason} ${clinicalBasis}`;

    for (const check of sensitivityChecks) {
      for (const keyword of check.keywords) {
        if (allText.includes(keyword.toLowerCase())) {
          conflicts.push({
            type: check.restrictionType,
            description: check.description,
            restriction: `涉及"${keyword}"相关适应症`,
            severity: check.severity,
            suggestion: check.suggestion
          });
          break;
        }
      }
    }

    return conflicts;
  }

  /**
   * 生成结构化冲突报告
   */
  buildConflictReport(conflicts: InsuranceConflict[]): {
    summary: string;
    highSeverity: InsuranceConflict[];
    mediumSeverity: InsuranceConflict[];
    lowSeverity: InsuranceConflict[];
    totalCount: number;
  } {
    const highSeverity = conflicts.filter(c => c.severity === '高');
    const mediumSeverity = conflicts.filter(c => c.severity === '中');
    const lowSeverity = conflicts.filter(c => c.severity === '低');

    let summary = '';
    if (highSeverity.length > 0) {
      summary += `存在 ${highSeverity.length} 项高风险冲突，需重点关注；`;
    }
    if (mediumSeverity.length > 0) {
      summary += `存在 ${mediumSeverity.length} 项中风险冲突，建议补充材料；`;
    }
    if (lowSeverity.length > 0) {
      summary += `存在 ${lowSeverity.length} 项低风险提示，可作为参考。`;
    }
    if (conflicts.length === 0) {
      summary = '未发现明显医保限制冲突';
    }

    return {
      summary,
      highSeverity,
      mediumSeverity,
      lowSeverity,
      totalCount: conflicts.length
    };
  }

  /**
   * 获取药品医保报销信息摘要
   */
  getReimbursementInfo(drug: DrugItem): {
    category: string;
    reimbursementPercent: number;
    restrictions: string;
    categoryDescription: string;
  } {
    // 医保分类对应的报销比例（示例值，实际以当地医保局为准）
    const categoryReimbursement: Record<string, { percent: number; description: string }> = {
      '甲类': { percent: 100, description: '全额纳入医保支付范围' },
      '乙类': { percent: 70, description: '先自付一定比例后纳入医保' },
      '丙类': { percent: 0, description: '不纳入医保支付范围' }
    };

    const info = categoryReimbursement[drug.insuranceCategory] || { percent: 0, description: '信息未知' };

    return {
      category: drug.insuranceCategory,
      reimbursementPercent: info.percent,
      restrictions: drug.restrictions || '无明确限制条件',
      categoryDescription: info.description
    };
  }

  /**
   * 综合匹配：结合药品信息和申请信息进行完整冲突检测
   */
  fullMatch(
    drug: DrugItem,
    application: DrugApplication,
    restrictions: InsuranceRestriction[]
  ): {
    matchedRestrictions: InsuranceRestriction[];
    conflicts: InsuranceConflict[];
    conflictReport: ReturnType<InsuranceMatcher['buildConflictReport']>;
    reimbursementInfo: ReturnType<InsuranceMatcher['getReimbursementInfo']>;
  } {
    // 1. 匹配相关限制条件
    const matchedRestrictions = this.matchRestrictions(drug, restrictions);

    // 2. 检测语义冲突
    const conflicts = this.detectConflicts(drug, application);

    // 3. 如有限制条件描述，也作为冲突点添加
    if (drug.restrictions && drug.restrictions.trim()) {
      conflicts.push({
        type: 'keyword',
        description: `药品本身存在限制条件：${drug.restrictions}`,
        restriction: drug.restrictions,
        severity: '中',
        suggestion: '请确认申请理由是否与该限制条件匹配'
      });
    }

    // 4. 生成冲突报告
    const conflictReport = this.buildConflictReport(conflicts);

    // 5. 获取报销信息
    const reimbursementInfo = this.getReimbursementInfo(drug);

    return {
      matchedRestrictions,
      conflicts,
      conflictReport,
      reimbursementInfo
    };
  }
}
