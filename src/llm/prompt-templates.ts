import { FullEvaluation } from '../models/evaluation-result';

/**
 * Prompt 模板类型
 */
export type TemplateType = 'concise' | 'detailed' | 'comparison';

/**
 * 模板上下文：从 FullEvaluation 中提取的关键字段
 */
export interface PromptContext {
  drugName: string;
  genericName: string;
  dept: string;
  applicant: string;
  reason: string;
  feasibilityScore: number;
  grade: string;
  alternativeCount: number;
  topAlternative: string;
  costDiffPercent: number;
  conflictCount: number;
  conflictSummary: string;
  insuranceCategory: string;
  reimbursementPercent: number;
}

/**
 * 从 FullEvaluation 中提取 Prompt 上下文
 */
export function buildContext(evaluation: FullEvaluation): PromptContext {
  const drug = evaluation.drug;
  const app = evaluation.application;
  const alternatives = evaluation.equivalenceResult.matches;
  const topAlt = alternatives[0];
  const conflictCount = evaluation.insuranceConflicts.length;
  const highSeverity = evaluation.insuranceConflicts.filter(c => c.severity === '高');
  const conflictSummary =
    conflictCount === 0
      ? '无明显冲突'
      : `共${conflictCount}项冲突（${highSeverity.length}项高风险）：${evaluation.insuranceConflicts
          .slice(0, 2)
          .map(c => c.description)
          .join('；')}`;

  return {
    drugName: drug.brandName,
    genericName: drug.genericName,
    dept: app.dept,
    applicant: app.applicant,
    reason: app.reason,
    feasibilityScore: evaluation.feasibilityScore,
    grade: evaluation.grade,
    alternativeCount: alternatives.length,
    topAlternative: topAlt ? `${topAlt.brandName}（${topAlt.genericName}，¥${topAlt.unitPrice}）` : '无',
    costDiffPercent: evaluation.costComparison.costDiffPercent ?? 0,
    conflictCount,
    conflictSummary,
    insuranceCategory: drug.insuranceCategory,
    reimbursementPercent: evaluation.reimbursementInfo.reimbursementPercent,
  };
}

/**
 * 简洁版 Prompt（约200字）
 */
export function conciseTemplate(ctx: PromptContext): string {
  return `你是医院药事委员会的药学顾问，请对以下新药申请出具简洁评估意见（约200字）。

【申请信息】
- 申请药品：${ctx.drugName}（${ctx.genericName}）
- 申请科室：${ctx.dept}，申请人：${ctx.applicant}
- 申请理由：${ctx.reason}

【评估数据摘要】
- 可行性评分：${ctx.feasibilityScore}分（${ctx.grade}）
- 同类在院药品：${ctx.alternativeCount}种，参考替代品：${ctx.topAlternative}
- 医保分类：${ctx.insuranceCategory}，报销比例约${ctx.reimbursementPercent}%
- 费用差异：相比最低价替代品${ctx.costDiffPercent > 0 ? `高出${ctx.costDiffPercent.toFixed(1)}%` : `低${Math.abs(ctx.costDiffPercent).toFixed(1)}%`}
- 医保冲突：${ctx.conflictSummary}

请给出进院可行性结论与主要依据。`;
}

/**
 * 详细版 Prompt（约400字，含建议）
 */
export function detailedTemplate(ctx: PromptContext): string {
  return `你是医院药事委员会的药学顾问，请对以下新药申请出具详细评估报告（约400字）。

【申请信息】
- 申请药品：${ctx.drugName}（${ctx.genericName}）
- 申请科室：${ctx.dept}，申请人：${ctx.applicant}
- 申请理由：${ctx.reason}

【量化评估数据】
1. 综合可行性评分：${ctx.feasibilityScore}分 → ${ctx.grade}
2. 同类在院替代品：${ctx.alternativeCount}种
   参考替代：${ctx.topAlternative}
3. 费用对比：相比最低价替代品${ctx.costDiffPercent > 0 ? `偏高${ctx.costDiffPercent.toFixed(1)}%` : `偏低${Math.abs(ctx.costDiffPercent).toFixed(1)}%`}
4. 医保情况：${ctx.insuranceCategory}，报销比例${ctx.reimbursementPercent}%
5. 医保冲突风险：${ctx.conflictSummary}

请分以下四个维度展开评估：
（一）临床必要性分析
（二）费用-效益评价
（三）医保合规风险
（四）综合建议（是否进院、限制使用范围或替代方案）`;
}

/**
 * 对比版 Prompt（着重替代品对比）
 */
export function comparisonTemplate(ctx: PromptContext): string {
  return `你是医院药事委员会的药学顾问，请重点对比分析申请药品与在院替代品（约350字）。

【待评估药品】${ctx.drugName}（${ctx.genericName}）
【申请科室】${ctx.dept} | 【申请理由】${ctx.reason}

【关键对比数据】
- 在院同类替代品数量：${ctx.alternativeCount}种
- 费用最优替代：${ctx.topAlternative}
- 申请药品费用：${ctx.costDiffPercent > 0 ? `较最低替代品高${ctx.costDiffPercent.toFixed(1)}%` : `较最低替代品低${Math.abs(ctx.costDiffPercent).toFixed(1)}%`}
- 医保分类：${ctx.insuranceCategory}（报销${ctx.reimbursementPercent}%）
- 医保冲突：${ctx.conflictSummary}

请从以下角度对比说明：
1. 与首选替代品的药学差异（适应症、安全性、便利性）
2. 费用影响评估（患者自付比例变化、科室预算影响）
3. 医保合规差异
4. 综合结论：${ctx.grade}的主要依据

评估结论（${ctx.feasibilityScore}分/${ctx.grade}）`;
}

/**
 * 根据模板类型构建 Prompt
 */
export function buildPrompt(templateType: TemplateType, evaluation: FullEvaluation): string {
  const ctx = buildContext(evaluation);
  switch (templateType) {
    case 'concise':
      return conciseTemplate(ctx);
    case 'detailed':
      return detailedTemplate(ctx);
    case 'comparison':
      return comparisonTemplate(ctx);
    default:
      return conciseTemplate(ctx);
  }
}
