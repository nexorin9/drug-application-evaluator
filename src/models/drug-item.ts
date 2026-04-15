/**
 * 药品项目数据结构
 * 定义已在院药品的完整信息
 */
export interface DrugItem {
  /** 药品唯一标识 */
  id: string;
  /** 通用名称（化学名） */
  genericName: string;
  /** 商品名称（品牌名） */
  brandName: string;
  /** 规格（如：0.5g*10片） */
  spec: string;
  /** 生产厂家 */
  manufacturer: string;
  /** 单价（元） */
  unitPrice: number;
  /** ATC分类编码 */
  atcCode: string;
  /** ATC分类名称 */
  atcName: string;
  /** 医保分类：甲类/乙类/丙类 */
  insuranceCategory: '甲类' | '乙类' | '丙类';
  /** 医保限制条件描述 */
  restrictions: string;
  /** 批准日期 */
  approvalDate: string;
  /** 日均剂量（用于成本计算） */
  dailyDosage?: string;
  /** 包装单位 */
  packaging?: string;
}

/**
 * 药品费用信息
 */
export interface DrugCostInfo {
  drugId: string;
  unitPrice: number;
  dailyCost: number;
  treatmentCost: number;
  costRank: number;
}
