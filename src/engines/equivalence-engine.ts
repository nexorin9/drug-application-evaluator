/**
 * 同类药品判定引擎
 * 支持三种判定规则：通用名匹配、ATC分类匹配、费用范围匹配
 */

import { DrugItem } from '../models/drug-item';
import { EquivalenceResult } from '../models/evaluation-result';
import {
  ATCLevel,
  CostRange,
  FindAlternativesOptions,
  SortConfig,
  DEFAULT_EQUIVALENCE_RULES,
  DEFAULT_COST_RANGE,
} from '../models/drug-equivalence';

/**
 * 匹配项详细信息（内部使用）
 */
interface MatchDetail extends DrugItem {
  matchTypes: Set<string>;
  confidence: number;
  ruleType: 'generic_name' | 'atc' | 'cost_range' | 'combined';
}

export class EquivalenceEngine {
  private defaultRules = DEFAULT_EQUIVALENCE_RULES;
  private defaultCostRange = DEFAULT_COST_RANGE;

  /**
   * 通过通用名查找同类药品（同一化学名）
   */
  findByGenericName(drug: DrugItem, formulary: DrugItem[]): DrugItem[] {
    if (!drug.genericName) return [];
    return formulary.filter(
      (d) =>
        d.id !== drug.id &&
        d.genericName.toLowerCase() === drug.genericName.toLowerCase()
    );
  }

  /**
   * 通过ATC分类查找同类药品
   * @param drug 参考药品
   * @param formulary 药品目录
   * @param level ATC匹配级别（默认L4）
   */
  findByATC(drug: DrugItem, formulary: DrugItem[], level: ATCLevel = ATCLevel.L4): DrugItem[] {
    if (!drug.atcCode) return [];

    const prefixLength = this.getATCPrefixLength(level);
    const atcPrefix = drug.atcCode.substring(0, prefixLength);

    return formulary.filter(
      (d) =>
        d.id !== drug.id &&
        d.atcCode &&
        d.atcCode.substring(0, prefixLength) === atcPrefix
    );
  }

  /**
   * 根据ATC级别获取前缀长度
   */
  private getATCPrefixLength(level: ATCLevel): number {
    switch (level) {
      case ATCLevel.L1:
        return 1;
      case ATCLevel.L2:
        return 3;
      case ATCLevel.L3:
        return 4;
      case ATCLevel.L4:
        return 5;
      default:
        return 5;
    }
  }

  /**
   * 通过费用范围查找同类药品
   * @param drug 参考药品
   * @param formulary 药品目录
   * @param range 费用范围（默认±20%）
   */
  findByCostRange(
    drug: DrugItem,
    formulary: DrugItem[],
    range: CostRange = this.defaultCostRange
  ): DrugItem[] {
    const lowerBound = drug.unitPrice * (1 + range.lowerPercent / 100);
    const upperBound = drug.unitPrice * (1 + range.upperPercent / 100);

    return formulary.filter(
      (d) =>
        d.id !== drug.id &&
        d.unitPrice >= lowerBound &&
        d.unitPrice <= upperBound
    );
  }

  /**
   * 综合三种规则查找替代药品
   * 返回按规则类型分组的替代药品列表
   */
  findAlternatives(
    drug: DrugItem,
    formulary: DrugItem[],
    options: FindAlternativesOptions = {}
  ): EquivalenceResult {
    const {
      enableGenericName = true,
      enableATC = true,
      atcLevel = ATCLevel.L4,
      enableCostRange = true,
      costRangePercent = 20,
      sortBy,
      limit,
    } = options;

    const costRange: CostRange = {
      lowerPercent: -costRangePercent,
      upperPercent: costRangePercent,
    };

    const genericMatches = enableGenericName ? this.findByGenericName(drug, formulary) : [];
    const atcMatches = enableATC ? this.findByATC(drug, formulary, atcLevel) : [];
    const costMatches = enableCostRange ? this.findByCostRange(drug, formulary, costRange) : [];

    // 合并结果，使用Map去重
    const matchMap = new Map<string, MatchDetail>();

    genericMatches.forEach((d) => {
      const existing = matchMap.get(d.id);
      if (existing) {
        existing.matchTypes.add('generic_name');
      } else {
        matchMap.set(d.id, { ...d, matchTypes: new Set(['generic_name']), confidence: 0, ruleType: 'generic_name' });
      }
    });

    atcMatches.forEach((d) => {
      const existing = matchMap.get(d.id);
      if (existing) {
        existing.matchTypes.add('atc');
      } else {
        matchMap.set(d.id, { ...d, matchTypes: new Set(['atc']), confidence: 0, ruleType: 'atc' });
      }
    });

    costMatches.forEach((d) => {
      const existing = matchMap.get(d.id);
      if (existing) {
        existing.matchTypes.add('cost_range');
      } else {
        matchMap.set(d.id, { ...d, matchTypes: new Set(['cost_range']), confidence: 0, ruleType: 'cost_range' });
      }
    });

    // 转换为数组并计算置信度和ruleType
    let results: MatchDetail[] = Array.from(matchMap.values()).map((item) => {
      const matchTypes = Array.from(item.matchTypes);
      let confidence = 0;

      if (matchTypes.includes('generic_name')) confidence += 0.5;
      if (matchTypes.includes('atc')) confidence += 0.3;
      if (matchTypes.includes('cost_range')) confidence += 0.2;

      let ruleType: MatchDetail['ruleType'];
      if (matchTypes.length >= 2) {
        ruleType = 'combined';
      } else {
        ruleType = matchTypes[0] as MatchDetail['ruleType'];
      }

      return {
        ...item,
        ruleType,
        confidence,
      };
    });

    // 排序
    if (sortBy) {
      results = this.sortResults(results, sortBy);
    } else {
      results.sort((a, b) => {
        if (b.confidence !== a.confidence) return b.confidence - a.confidence;
        return a.unitPrice - b.unitPrice;
      });
    }

    // 限制数量
    if (limit && limit > 0) {
      results = results.slice(0, limit);
    }

    // 计算最高置信度
    const maxConfidence = results.length > 0 ? results[0].confidence : 0;

    // 返回符合 EquivalenceResult 接口的结果（matches 只包含 DrugItem）
    return {
      sourceDrug: drug,
      ruleType: 'combined',
      matches: results,
      confidence: maxConfidence,
    };
  }

  /**
   * 排序替代药品列表
   */
  private sortResults(
    results: MatchDetail[],
    sortConfig: SortConfig
  ): MatchDetail[] {
    const { field, order } = sortConfig;
    const multiplier = order === 'asc' ? 1 : -1;

    return [...results].sort((a, b) => {
      switch (field) {
        case 'price':
          return (a.unitPrice - b.unitPrice) * multiplier;
        case 'confidence':
          return (a.confidence - b.confidence) * multiplier;
        default:
          return 0;
      }
    });
  }

  /**
   * 获取药品在同类药品中的费用排名
   * @param drug 目标药品
   * @param alternatives 替代药品列表（已排序）
   * @returns 排名（从1开始），最低价排名靠前
   */
  getCostRank(
    drug: DrugItem,
    alternatives: DrugItem[]
  ): { rank: number; total: number; isLowest: boolean; isHighest: boolean } {
    const allDrugs = [drug, ...alternatives];
    const sortedByPrice = [...allDrugs].sort((a, b) => a.unitPrice - b.unitPrice);

    const rank = sortedByPrice.findIndex((d) => d.id === drug.id) + 1;
    const total = sortedByPrice.length;

    return {
      rank,
      total,
      isLowest: rank === 1,
      isHighest: rank === total,
    };
  }

  /**
   * 获取费用排名描述
   */
  getCostRankDescription(rank: { rank: number; total: number; isLowest: boolean; isHighest: boolean }): string {
    if (rank.isLowest) {
      return `最低价（${rank.rank}/${rank.total}）`;
    } else if (rank.isHighest) {
      return `最高价（${rank.rank}/${rank.total}）`;
    } else {
      return `中价位（${rank.rank}/${rank.total}）`;
    }
  }

  /**
   * 计算药品费用在同类中的百分比位置
   */
  getCostPercentile(drug: DrugItem, alternatives: DrugItem[]): number {
    const allPrices = [drug.unitPrice, ...alternatives.map((d) => d.unitPrice)];
    const sortedPrices = [...allPrices].sort((a, b) => a - b);
    const index = sortedPrices.indexOf(drug.unitPrice);
    return Math.round((index / (sortedPrices.length - 1)) * 100);
  }
}
