/**
 * 同类药品判定规则相关类型定义
 */

/**
 * ATC分类级别
 */
export enum ATCLevel {
  L1 = 1, // 解剖学分类（如：A-消化系统）
  L2 = 2, // 治疗学分类（如：A02-抗酸药）
  L3 = 3, // 药理学分类（如：A02B-治疗消化性溃疡药）
  L4 = 4, // 化学分类（如：A02BC-质子泵抑制剂）
}

/**
 * 费用范围配置
 */
export interface CostRange {
  /** 下限百分比（相对于参考药品价格） */
  lowerPercent: number;
  /** 上限百分比（相对于参考药品价格） */
  upperPercent: number;
}

/**
 * 同类药品判定规则配置
 */
export interface EquivalenceRule {
  /** 规则名称 */
  name: string;
  /** 规则类型 */
  type: 'generic_name' | 'atc' | 'cost_range';
  /** 启用状态 */
  enabled: boolean;
  /** 规则参数 */
  params: {
    atcLevel?: ATCLevel;
    costRange?: CostRange;
  };
}

/**
 * 判定结果排序配置
 */
export interface SortConfig {
  /** 排序字段 */
  field: 'price' | 'costRank' | 'confidence';
  /** 升序/降序 */
  order: 'asc' | 'desc';
}

/**
 * 同类药品查找选项
 */
export interface FindAlternativesOptions {
  /** 是否启用通用名匹配 */
  enableGenericName?: boolean;
  /** 是否启用ATC匹配 */
  enableATC?: boolean;
  /** ATC匹配级别 */
  atcLevel?: ATCLevel;
  /** 是否启用费用范围匹配 */
  enableCostRange?: boolean;
  /** 费用范围上下限百分比 */
  costRangePercent?: number;
  /** 排序配置 */
  sortBy?: SortConfig;
  /** 最大返回数量 */
  limit?: number;
}

/**
 * 预定义的判定规则常量
 */
export const DEFAULT_EQUIVALENCE_RULES: EquivalenceRule[] = [
  {
    name: '同通用名',
    type: 'generic_name',
    enabled: true,
    params: {},
  },
  {
    name: '同ATC四级分类',
    type: 'atc',
    enabled: true,
    params: { atcLevel: ATCLevel.L4 },
  },
  {
    name: '费用范围20%以内',
    type: 'cost_range',
    enabled: true,
    params: { costRange: { lowerPercent: -20, upperPercent: 20 } },
  },
];

/**
 * 费用范围默认值（药品价格±20%）
 */
export const DEFAULT_COST_RANGE: CostRange = {
  lowerPercent: -20,
  upperPercent: 20,
};
