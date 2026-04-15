/**
 * 费用比较计算器
 * 计算日均用药成本、同类替代药品费用对比、年度预算影响
 */

import { DrugItem, DrugCostInfo } from '../models/drug-item';
import { CostComparison } from '../models/evaluation-result';

/**
 * 费用对比行（用于报告展示）
 */
export interface CostComparisonRow {
  drugId: string;
  genericName: string;
  brandName: string;
  spec: string;
  unitPrice: number;
  dailyCost: number;
  /** 14天疗程费用 */
  treatmentCost14d: number;
  insuranceCategory: string;
  costRank: number;
  isTarget: boolean;
}

/**
 * 费用摘要
 */
export interface CostSummary {
  targetDrug: DrugItem;
  targetCostInfo: DrugCostInfo;
  alternatives: Array<DrugItem & { costInfo: DrugCostInfo }>;
  rows: CostComparisonRow[];
  cheapestAlternative: (DrugItem & { costInfo: DrugCostInfo }) | null;
  mostExpensiveAlternative: (DrugItem & { costInfo: DrugCostInfo }) | null;
  /** 申请药品 vs 最便宜替代的日均成本差额（元） */
  dailyCostDiffVsCheapest: number;
  /** 差额百分比（负数表示申请药更便宜） */
  costDiffPercent: number;
  advantage: string;
  disadvantage: string;
}

/**
 * 年度预算影响
 */
export interface AnnualBudgetEstimate {
  drugId: string;
  genericName: string;
  estimatedPatientCount: number;
  dailyCost: number;
  /** 平均疗程天数（默认14天） */
  avgTreatmentDays: number;
  annualCostPerPatient: number;
  totalAnnualBudget: number;
  comparedWithCheapest?: {
    cheapestDrugName: string;
    cheapestTotalAnnualBudget: number;
    budgetDiff: number;
    budgetDiffPercent: number;
  };
}

/**
 * 解析药品规格，提取单位剂量和包装数量
 * 例：「0.5g*10片」→ { dosePerUnit: 0.5, unitsPerPkg: 10, unit: 'g' }
 */
function parseSpec(spec: string): { dosePerUnit: number; unitsPerPkg: number } {
  // 支持格式：0.5g*10片 / 10mg*7粒 / 100ml*1瓶 / 5mg/片（无*时视为单片）
  const match = spec.match(/[\d.]+[a-zA-Z]*\s*[*×x]\s*(\d+)/i);
  const unitsPerPkg = match ? parseInt(match[1], 10) : 1;
  return { dosePerUnit: 1, unitsPerPkg };
}

/**
 * 从dailyDosage字符串中推断日用量（单位：包装单元数）
 * 例："2片/次，3次/天" → 6；无法解析时返回默认值2
 */
function parseDailyUnits(dailyDosage?: string): number {
  if (!dailyDosage) return 2; // 默认每日2单元
  const match = dailyDosage.match(/(\d+)\s*[片粒支次瓶]/);
  const perDose = match ? parseInt(match[1], 10) : 1;
  const timesMatch = dailyDosage.match(/(\d+)\s*次/);
  const timesPerDay = timesMatch ? parseInt(timesMatch[1], 10) : 1;
  return perDose * timesPerDay;
}

export class CostCalculator {
  /**
   * 计算日均用药成本（元/天）
   * 公式：单价 / 包装数量 * 日用量
   */
  calcDailyCost(drug: DrugItem): number {
    const { unitsPerPkg } = parseSpec(drug.spec);
    const dailyUnits = parseDailyUnits(drug.dailyDosage);
    if (unitsPerPkg <= 0) return drug.unitPrice;
    const costPerUnit = drug.unitPrice / unitsPerPkg;
    return Math.round(costPerUnit * dailyUnits * 100) / 100;
  }

  /**
   * 获取药品费用信息对象
   */
  getDrugCostInfo(drug: DrugItem, rank = 0): DrugCostInfo {
    const dailyCost = this.calcDailyCost(drug);
    return {
      drugId: drug.id,
      unitPrice: drug.unitPrice,
      dailyCost,
      treatmentCost: Math.round(dailyCost * 14 * 100) / 100, // 14天疗程
      costRank: rank,
    };
  }

  /**
   * 生成费用对比表
   * 返回目标药品和替代药品的完整费用对比，按日均成本升序排列
   */
  compareWithAlternatives(
    drug: DrugItem,
    alternatives: DrugItem[]
  ): Array<DrugItem & { costInfo: DrugCostInfo }> {
    const all = [drug, ...alternatives].map((d, idx) => ({
      ...d,
      costInfo: this.getDrugCostInfo(d, idx),
    }));

    // 按日均成本升序排列后，赋予正式排名
    all.sort((a, b) => a.costInfo.dailyCost - b.costInfo.dailyCost);
    all.forEach((item, idx) => {
      item.costInfo.costRank = idx + 1;
    });

    return all;
  }

  /**
   * 估算全年用药预算影响
   * @param drug 目标药品
   * @param patientCount 预计年使用患者数
   * @param avgTreatmentDays 平均疗程天数（默认14天）
   * @param cheapestAlt 最便宜替代药品（可选，用于对比）
   */
  estimateAnnualBudget(
    drug: DrugItem,
    patientCount: number,
    avgTreatmentDays = 14,
    cheapestAlt?: DrugItem
  ): AnnualBudgetEstimate {
    const dailyCost = this.calcDailyCost(drug);
    const annualCostPerPatient = Math.round(dailyCost * avgTreatmentDays * 100) / 100;
    const totalAnnualBudget = Math.round(annualCostPerPatient * patientCount * 100) / 100;

    const result: AnnualBudgetEstimate = {
      drugId: drug.id,
      genericName: drug.genericName,
      estimatedPatientCount: patientCount,
      dailyCost,
      avgTreatmentDays,
      annualCostPerPatient,
      totalAnnualBudget,
    };

    if (cheapestAlt) {
      const cheapDailyCost = this.calcDailyCost(cheapestAlt);
      const cheapAnnualPerPatient = Math.round(cheapDailyCost * avgTreatmentDays * 100) / 100;
      const cheapTotal = Math.round(cheapAnnualPerPatient * patientCount * 100) / 100;
      const budgetDiff = Math.round((totalAnnualBudget - cheapTotal) * 100) / 100;
      const budgetDiffPercent =
        cheapTotal > 0
          ? Math.round(((totalAnnualBudget - cheapTotal) / cheapTotal) * 1000) / 10
          : 0;
      result.comparedWithCheapest = {
        cheapestDrugName: cheapestAlt.genericName,
        cheapestTotalAnnualBudget: cheapTotal,
        budgetDiff,
        budgetDiffPercent,
      };
    }

    return result;
  }

  /**
   * 生成费用摘要对象（供评估引擎和报告使用）
   */
  buildCostSummary(drug: DrugItem, alternatives: DrugItem[]): CostSummary {
    const ranked = this.compareWithAlternatives(drug, alternatives);

    const targetEntry = ranked.find((r) => r.id === drug.id)!;
    const altEntries = ranked.filter((r) => r.id !== drug.id);

    const cheapestAlt = altEntries.length > 0 ? altEntries[0] : null; // 已按dailyCost升序
    const mostExpensiveAlt =
      altEntries.length > 0 ? altEntries[altEntries.length - 1] : null;

    const targetDailyCost = targetEntry.costInfo.dailyCost;
    const cheapestDailyCost = cheapestAlt ? cheapestAlt.costInfo.dailyCost : 0;
    const dailyCostDiffVsCheapest =
      Math.round((targetDailyCost - cheapestDailyCost) * 100) / 100;
    const costDiffPercent =
      cheapestDailyCost > 0
        ? Math.round(((targetDailyCost - cheapestDailyCost) / cheapestDailyCost) * 1000) / 10
        : 0;

    // 生成优劣势描述
    let advantage = '';
    let disadvantage = '';

    if (alternatives.length === 0) {
      advantage = '无同类替代药品，具有唯一性优势';
      disadvantage = '无法进行成本对比';
    } else if (dailyCostDiffVsCheapest <= 0) {
      advantage = `日均费用（¥${targetDailyCost}）低于或等于最便宜替代品（¥${cheapestDailyCost}），具有明显费用优势`;
      disadvantage = '';
    } else {
      advantage =
        targetEntry.costInfo.costRank === 1
          ? '在同类药品中费用最低'
          : '';
      disadvantage = `日均费用（¥${targetDailyCost}）比最便宜替代品（${cheapestAlt?.genericName || ''}，¥${cheapestDailyCost}）高出¥${dailyCostDiffVsCheapest}（+${costDiffPercent}%）`;
    }

    // 医保优势
    if (drug.insuranceCategory === '甲类') {
      advantage += advantage ? '；属甲类医保，报销比例高' : '属甲类医保，报销比例高';
    }

    const rows: CostComparisonRow[] = ranked.map((r) => ({
      drugId: r.id,
      genericName: r.genericName,
      brandName: r.brandName,
      spec: r.spec,
      unitPrice: r.unitPrice,
      dailyCost: r.costInfo.dailyCost,
      treatmentCost14d: r.costInfo.treatmentCost,
      insuranceCategory: r.insuranceCategory,
      costRank: r.costInfo.costRank,
      isTarget: r.id === drug.id,
    }));

    return {
      targetDrug: drug,
      targetCostInfo: targetEntry.costInfo,
      alternatives: altEntries,
      rows,
      cheapestAlternative: cheapestAlt,
      mostExpensiveAlternative: mostExpensiveAlt,
      dailyCostDiffVsCheapest,
      costDiffPercent,
      advantage,
      disadvantage,
    };
  }

  /**
   * 构建 CostComparison 对象（与 EvaluationResult 中的类型对齐）
   */
  buildCostComparison(drug: DrugItem, alternatives: DrugItem[]): CostComparison {
    const summary = this.buildCostSummary(drug, alternatives);
    return {
      drug,
      alternatives: summary.alternatives,
      advantage: summary.advantage,
      disadvantage: summary.disadvantage,
      costDiffPercent: summary.costDiffPercent,
    };
  }
}
