/**
 * 新药申请记录数据结构
 * 定义新药入院申请的相关信息
 */
export interface DrugApplication {
  /** 申请记录唯一标识 */
  id: string;
  /** 药品ID（关联DrugItem） */
  drugId: string;
  /** 申请人姓名 */
  applicant: string;
  /** 申请科室 */
  dept: string;
  /** 申请日期 */
  date: string;
  /** 申请理由 */
  reason: string;
  /** 预期年度用药成本（元） */
  expectedCost: number;
  /** 临床依据 */
  clinicalBasis: string;
  /** 预计患者数量 */
  expectedPatients?: number;
  /** 申请状态 */
  status?: 'pending' | 'approved' | 'rejected';
}
