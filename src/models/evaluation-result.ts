import { DrugItem, DrugCostInfo } from './drug-item';
import { DrugApplication } from './drug-application';

/**
 * 医保冲突项
 */
export interface InsuranceConflict {
  /** 冲突类型 */
  type: 'keyword' | 'semantic' | 'dosage' | 'indication' | 'diagnosis' | 'documentation' | 'procedure_required' | 'treatment_history' | 'lab_result' | 'condition_required' | 'comorbidity_required';
  /** 冲突描述 */
  description: string;
  /** 涉及的限制条件 */
  restriction: string;
  /** 严重程度：高/中/低 */
  severity: '高' | '中' | '低';
  /** 建议处理方式 */
  suggestion?: string;
}

/**
 * 费用比较结果
 */
export interface CostComparison {
  /** 申请药品 */
  drug: DrugItem;
  /** 替代药品列表 */
  alternatives: Array<DrugItem & { costInfo: DrugCostInfo }>;
  /** 费用优势说明 */
  advantage: string;
  /** 费用劣势说明 */
  disadvantage: string;
  /** 相比最低价替代品的成本差异百分比 */
  costDiffPercent?: number;
}

/**
 * 同类药品判定结果
 */
export interface EquivalenceResult {
  /** 原始药品 */
  sourceDrug: DrugItem;
  /** 判定规则类型 */
  ruleType: 'generic_name' | 'atc' | 'cost_range' | 'combined';
  /** 匹配的替代药品 */
  matches: DrugItem[];
  /** 判定置信度 */
  confidence: number;
}

/**
 * 综合评估结果
 */
export interface EvaluationResult {
  /** 申请记录 */
  application: DrugApplication;
  /** 目标药品 */
  drug: DrugItem;
  /** 同类药品列表 */
  alternatives: DrugItem[];
  /** 费用比较结果 */
  costComparison: CostComparison;
  /** 医保冲突列表 */
  insuranceConflicts: InsuranceConflict[];
  /** 可行性评分（0-100） */
  feasibilityScore: number;
  /** 评分等级 */
  grade: '建议进院' | '谨慎考虑' | '不建议';
  /** LLM评估摘要 */
  llmSummary: string;
  /** 评估时间 */
  evaluatedAt: string;
  /** 医保报销信息 */
  reimbursementInfo: {
    category: string;
    reimbursementPercent: number;
    restrictions: string;
  };
}

/**
 * 评估引擎内部使用的完整数据结构
 */
export interface FullEvaluation {
  application: DrugApplication;
  drug: DrugItem;
  equivalenceResult: EquivalenceResult;
  costComparison: CostComparison;
  insuranceConflicts: InsuranceConflict[];
  reimbursementInfo: EvaluationResult['reimbursementInfo'];
  feasibilityScore: number;
  grade: EvaluationResult['grade'];
}
