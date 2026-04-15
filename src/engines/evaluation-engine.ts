/**
 * 综合评估引擎
 * 整合同类药品判定、医保匹配、费用比较的结果，执行完整的新药申请评估流程
 */

import { DrugItem } from '../models/drug-item';
import { DrugApplication } from '../models/drug-application';
import { EvaluationResult, FullEvaluation } from '../models/evaluation-result';
import { InsuranceRestriction } from './insurance-matcher';
import { EquivalenceEngine } from './equivalence-engine';
import { InsuranceMatcher } from './insurance-matcher';
import { CostCalculator } from './cost-calculator';

/**
 * 评估选项
 */
export interface EvaluationOptions {
  /** 同类药品查找选项 */
  equivalenceOptions?: {
    enableGenericName?: boolean;
    enableATC?: boolean;
    atcLevel?: number;
    enableCostRange?: boolean;
    costRangePercent?: number;
    limit?: number;
  };
  /** 是否生成LLM摘要（Mock模式） */
  generateLLMSummary?: boolean;
  /** 预估患者数量（用于年度预算计算） */
  estimatedPatientCount?: number;
}

/**
 * 评分详情
 */
export interface ScoreDetail {
  /** 费用优势得分（0-30） */
  costScore: number;
  /** 医保合规得分（0-30） */
  insuranceScore: number;
  /** 临床必要性得分（0-25） */
  clinicalScore: number;
  /** 同类替代优势得分（0-15） */
  alternativeScore: number;
  /** 总分（0-100） */
  total: number;
  /** 评分说明 */
  reasons: string[];
}

export class EvaluationEngine {
  private equivalenceEngine: EquivalenceEngine;
  private insuranceMatcher: InsuranceMatcher;
  private costCalculator: CostCalculator;

  constructor() {
    this.equivalenceEngine = new EquivalenceEngine();
    this.insuranceMatcher = new InsuranceMatcher();
    this.costCalculator = new CostCalculator();
  }

  /**
   * 执行完整评估流程
   */
  runFullEvaluation(
    drug: DrugItem,
    application: DrugApplication,
    formulary: DrugItem[],
    restrictions: InsuranceRestriction[],
    options: EvaluationOptions = {}
  ): FullEvaluation {
    const {
      equivalenceOptions = {},
      estimatedPatientCount = 100,
    } = options;

    // 1. 查找同类替代药品
    const equivalenceResult = this.equivalenceEngine.findAlternatives(drug, formulary, {
      enableGenericName: equivalenceOptions.enableGenericName ?? true,
      enableATC: equivalenceOptions.enableATC ?? true,
      enableCostRange: equivalenceOptions.enableCostRange ?? true,
      costRangePercent: equivalenceOptions.costRangePercent ?? 20,
      limit: equivalenceOptions.limit ?? 10,
    });
    const alternatives = equivalenceResult.matches;

    // 2. 医保限制条件匹配
    const insuranceResult = this.insuranceMatcher.fullMatch(drug, application, restrictions);
    const { conflicts, matchedRestrictions, reimbursementInfo } = insuranceResult;

    // 3. 费用比较
    const costSummary = this.costCalculator.buildCostSummary(drug, alternatives);

    // 4. 计算可行性评分
    const { total: score, reasons } = this.calcFeasibilityScoreDetailed({
      drug,
      application,
      alternatives,
      conflicts,
      matchedRestrictions,
      costSummary,
      estimatedPatientCount,
    });

    // 5. 映射评分等级
    const grade = this.scoreToGrade(score);

    return {
      application,
      drug,
      equivalenceResult,
      costComparison: {
        drug,
        alternatives: costSummary.alternatives,
        advantage: costSummary.advantage,
        disadvantage: costSummary.disadvantage,
        costDiffPercent: costSummary.costDiffPercent,
      },
      insuranceConflicts: conflicts,
      reimbursementInfo,
      feasibilityScore: score,
      grade,
    };
  }

  /**
   * 生成结构化评估结果（用于报告）
   */
  generateEvaluationResult(fullEvaluation: FullEvaluation): EvaluationResult {
    const { grade } = fullEvaluation;

    // Mock LLM摘要（实际由LLM模块生成）
    const llmSummary = this.generateMockSummary(fullEvaluation);

    return {
      application: fullEvaluation.application,
      drug: fullEvaluation.drug,
      alternatives: fullEvaluation.equivalenceResult.matches,
      costComparison: fullEvaluation.costComparison,
      insuranceConflicts: fullEvaluation.insuranceConflicts,
      feasibilityScore: fullEvaluation.feasibilityScore,
      grade,
      llmSummary,
      evaluatedAt: new Date().toISOString(),
      reimbursementInfo: fullEvaluation.reimbursementInfo,
    };
  }

  /**
   * 基于多维度数据计算可行性评分（详细版）
   */
  calcFeasibilityScoreDetailed(params: {
    drug: DrugItem;
    application: DrugApplication;
    alternatives: DrugItem[];
    conflicts: import('../models/evaluation-result').InsuranceConflict[];
    matchedRestrictions: InsuranceRestriction[];
    costSummary: import('./cost-calculator').CostSummary;
    estimatedPatientCount: number;
  }): ScoreDetail {
    const { drug, application, alternatives, conflicts, matchedRestrictions, costSummary, estimatedPatientCount } = params;

    const reasons: string[] = [];
    let costScore = 0;
    let insuranceScore = 0;
    let clinicalScore = 0;
    let alternativeScore = 0;

    // === 费用优势得分（0-30分）===
    const costDiffPercent = costSummary.costDiffPercent;
    if (alternatives.length === 0) {
      costScore = 20; // 无替代药品，中等分数
      reasons.push('无同类替代药品，无法进行费用对比（+20）');
    } else if (costDiffPercent <= 0) {
      costScore = 30; // 比最便宜替代品还便宜或持平
      reasons.push(`费用优势明显：日均费用低于最便宜替代品（+30）`);
    } else if (costDiffPercent <= 10) {
      costScore = 25;
      reasons.push(`费用略高于最便宜替代品（+${costDiffPercent}%），但在合理范围（+25）`);
    } else if (costDiffPercent <= 30) {
      costScore = 18;
      reasons.push(`费用高于最便宜替代品${costDiffPercent}%，需说明合理性（+18）`);
    } else {
      costScore = 10;
      reasons.push(`费用显著高于最便宜替代品${costDiffPercent}%，需充分论证（+10）`);
    }

    // === 医保合规得分（0-30分）===
    const highSeverityCount = conflicts.filter(c => c.severity === '高').length;
    const mediumSeverityCount = conflicts.filter(c => c.severity === '中').length;

    if (highSeverityCount >= 2) {
      insuranceScore = 5;
      reasons.push(`存在${highSeverityCount}项高风险医保冲突，建议补充材料后再审（+5）`);
    } else if (highSeverityCount === 1) {
      insuranceScore = 15;
      reasons.push(`存在${highSeverityCount}项高风险医保冲突，建议重点关注（+15）`);
    } else if (mediumSeverityCount >= 3) {
      insuranceScore = 18;
      reasons.push(`存在${mediumSeverityCount}项中风险提示，需补充说明（+18）`);
    } else if (mediumSeverityCount > 0) {
      insuranceScore = 22;
      reasons.push(`存在${mediumSeverityCount}项中风险提示，可补充材料后审批（+22）`);
    } else {
      insuranceScore = 30;
      reasons.push('未发现明显医保限制冲突（+30）');
    }

    // === 临床必要性得分（0-25分）===
    const hasClinicalBasis = application.clinicalBasis && application.clinicalBasis.trim().length > 0;
    const hasDetailedReason = application.reason && application.reason.trim().length > 20;

    if (hasClinicalBasis && hasDetailedReason) {
      clinicalScore = 25;
      reasons.push('申请理由充分，临床依据完整（+25）');
    } else if (hasClinicalBasis || hasDetailedReason) {
      clinicalScore = 18;
      reasons.push('申请理由较充分，建议补充说明（+18）');
    } else {
      clinicalScore = 10;
      reasons.push('申请理由较简略，建议补充临床依据和详细说明（+10）');
    }

    // === 同类替代优势得分（0-15分）===
    if (alternatives.length === 0) {
      alternativeScore = 15; // 无替代，唯一性好
      reasons.push('无同类替代药品，具有唯一性优势（+15）');
    } else if (drug.insuranceCategory === '甲类') {
      alternativeScore = 12;
      reasons.push('属于甲类医保，报销比例高（+12）');
    } else if (drug.insuranceCategory === '乙类') {
      alternativeScore = 8;
      reasons.push('属于乙类医保，有一定报销（+8）');
    } else {
      alternativeScore = 5;
      reasons.push('属于丙类医保，自费药品（+5）');
    }

    const total = costScore + insuranceScore + clinicalScore + alternativeScore;

    return {
      costScore,
      insuranceScore,
      clinicalScore,
      alternativeScore,
      total: Math.min(100, Math.max(0, total)),
      reasons,
    };
  }

  /**
   * 计算可行性评分（简单版，返回0-100分数）
   */
  calcFeasibilityScore(fullEvaluation: FullEvaluation): number {
    const { drug, application, equivalenceResult, costComparison, insuranceConflicts, reimbursementInfo } = fullEvaluation;

    const alternatives = equivalenceResult.matches;
    const scoreDetail = this.calcFeasibilityScoreDetailed({
      drug,
      application,
      alternatives,
      conflicts: insuranceConflicts,
      matchedRestrictions: [],
      costSummary: {
        targetDrug: drug,
        targetCostInfo: costComparison.alternatives[0]?.costInfo || { drugId: drug.id, unitPrice: drug.unitPrice, dailyCost: 0, treatmentCost: 0, costRank: 0 },
        alternatives: costComparison.alternatives,
        rows: [],
        cheapestAlternative: costComparison.alternatives[0] || null,
        mostExpensiveAlternative: costComparison.alternatives[costComparison.alternatives.length - 1] || null,
        dailyCostDiffVsCheapest: costComparison.costDiffPercent || 0,
        costDiffPercent: costComparison.costDiffPercent || 0,
        advantage: costComparison.advantage,
        disadvantage: costComparison.disadvantage,
      },
      estimatedPatientCount: 100,
    });

    return scoreDetail.total;
  }

  /**
   * 将评分映射为等级
   */
  scoreToGrade(score: number): EvaluationResult['grade'] {
    if (score >= 75) {
      return '建议进院';
    } else if (score >= 45) {
      return '谨慎考虑';
    } else {
      return '不建议';
    }
  }

  /**
   * 生成Mock模式的LLM评估摘要
   * 实际项目中，这里会调用真实的LLM API
   */
  private generateMockSummary(fullEvaluation: FullEvaluation): string {
    const { drug, application, equivalenceResult, costComparison, insuranceConflicts, feasibilityScore, grade } = fullEvaluation;
    const alternatives = equivalenceResult.matches;

    const lines: string[] = [];

    lines.push(`## 新药「${drug.genericName}」（${drug.brandName}）进院申请评估`);
    lines.push('');
    lines.push(`**评估时间**：${new Date().toLocaleString('zh-CN')}`);
    lines.push(`**申请人**：${application.applicant} | **科室**：${application.dept}`);
    lines.push('');

    // 1. 基本信息
    lines.push('### 一、药品基本信息');
    lines.push(`- 通用名：${drug.genericName}`);
    lines.push(`- 商品名：${drug.brandName}`);
    lines.push(`- 规格：${drug.spec}`);
    lines.push(`- 厂家：${drug.manufacturer}`);
    lines.push(`- 单价：¥${drug.unitPrice}`);
    lines.push(`- ATC分类：${drug.atcCode || '未知'}（${drug.atcName || ''}）`);
    lines.push(`- 医保分类：${drug.insuranceCategory}（报销比例：${fullEvaluation.reimbursementInfo.reimbursementPercent}%）`);
    lines.push('');

    // 2. 同类替代药品
    lines.push('### 二、同类替代药品分析');
    if (alternatives.length === 0) {
      lines.push('未找到同类替代药品，该药品具有一定唯一性。');
    } else {
      lines.push(`找到 ${alternatives.length} 种同类药品，主要替代品包括：`);
      alternatives.slice(0, 5).forEach((alt, idx) => {
        lines.push(`${idx + 1}. **${alt.genericName}**（${alt.brandName}）- ¥${alt.unitPrice}/${alt.spec}`);
      });
    }
    lines.push('');

    // 3. 费用比较
    lines.push('### 三、费用比较分析');
    lines.push(`**申请药品日均成本**：¥${costComparison.alternatives.find(a => a.id === drug.id)?.costInfo?.dailyCost || 0}`);
    lines.push(`**费用优势**：${costComparison.advantage || '无'}`);
    if (costComparison.disadvantage) {
      lines.push(`**费用劣势**：${costComparison.disadvantage}`);
    }
    lines.push('');

    // 4. 医保限制
    lines.push('### 四、医保限制评估');
    if (insuranceConflicts.length === 0) {
      lines.push('未发现明显医保限制冲突。');
    } else {
      const highSeverity = insuranceConflicts.filter(c => c.severity === '高');
      const mediumSeverity = insuranceConflicts.filter(c => c.severity === '中');
      if (highSeverity.length > 0) {
        lines.push(`⚠️ **高风险冲突**（${highSeverity.length}项）：`);
        highSeverity.forEach(c => {
          lines.push(`  - ${c.description} → ${c.suggestion || '需提供补充材料'}`);
        });
      }
      if (mediumSeverity.length > 0) {
        lines.push(`⚡ **中风险提示**（${mediumSeverity.length}项）：`);
        mediumSeverity.forEach(c => {
          lines.push(`  - ${c.description}`);
        });
      }
    }
    lines.push('');

    // 5. 综合评分
    lines.push('### 五、综合评估结论');
    lines.push(`**可行性评分**：${feasibilityScore}/100`);
    lines.push(`**推荐等级**：${grade}`);
    lines.push('');

    // 6. 建议
    lines.push('### 六、建议');
    if (grade === '建议进院') {
      lines.push('综合评估显示该药品进院可行性较高，建议药事委员会批准进院。');
    } else if (grade === '谨慎考虑') {
      lines.push('建议补充以下材料后重新评估：');
      if (insuranceConflicts.some(c => c.severity === '高')) {
        lines.push('1. 补充与高风险医保冲突相关的临床证据');
      }
      if ((costComparison.costDiffPercent ?? 0) > 20) {
        lines.push('2. 说明费用高于同类替代品的合理性');
      }
      lines.push('3. 完善临床依据和申请理由说明');
    } else {
      lines.push('当前条件下不建议进院，建议：');
      lines.push('1. 重新评估临床必要性');
      lines.push('2. 考虑同类替代药品');
      lines.push('3. 如确需进院，请补充更充分的临床依据');
    }

    return lines.join('\n');
  }
}