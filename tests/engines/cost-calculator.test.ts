/**
 * CostCalculator 单元测试
 * 使用 ts-node 直接运行验证费用计算逻辑
 * Jest 集成在 Task 13 完成
 */

import { CostCalculator } from '../../src/engines/cost-calculator';
import { DrugItem } from '../../src/models/drug-item';

// ─── 测试工具 ────────────────────────────────────────────────
let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string): void {
  if (condition) {
    console.log(`  ✓ ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

function assertClose(actual: number, expected: number, message: string, tolerance = 0.01): void {
  assert(Math.abs(actual - expected) <= tolerance, `${message} (actual=${actual}, expected=${expected})`);
}

// ─── Mock 数据 ────────────────────────────────────────────────
function makeDrug(overrides: Partial<DrugItem> & Pick<DrugItem, 'id' | 'unitPrice' | 'spec'>): DrugItem {
  return {
    genericName: '测试药品',
    brandName: '测试牌',
    manufacturer: '测试药厂',
    atcCode: 'J01CA04',
    atcName: '氨苄西林',
    insuranceCategory: '甲类',
    restrictions: '',
    approvalDate: '2020-01-01',
    ...overrides,
  };
}

const drugA = makeDrug({
  id: 'D001',
  genericName: '阿莫西林',
  unitPrice: 10.0,
  spec: '0.5g*20片',
  dailyDosage: '2片/次，3次/天', // 6片/天 → 6/20 * 10 = 3.0 元/天
});

const drugB = makeDrug({
  id: 'D002',
  genericName: '头孢呋辛',
  unitPrice: 20.0,
  spec: '0.25g*12片',
  dailyDosage: '1片/次，2次/天', // 2片/天 → 2/12 * 20 = 3.33 元/天
});

const drugC = makeDrug({
  id: 'D003',
  genericName: '青霉素',
  unitPrice: 5.0,
  spec: '0.5g*10片',
  // 无dailyDosage → 默认2单元 → 2/10 * 5 = 1.0 元/天
});

const calculator = new CostCalculator();

// ─── 测试 calcDailyCost ───────────────────────────────────────
console.log('\n[calcDailyCost]');
const dailyA = calculator.calcDailyCost(drugA);
assertClose(dailyA, 3.0, 'drugA: 6片/天, unitPrice=10, 20片/包 → 3.0元/天');

const dailyB = calculator.calcDailyCost(drugB);
assertClose(dailyB, 3.33, 'drugB: 2片/天, unitPrice=20, 12片/包 → 3.33元/天');

const dailyC = calculator.calcDailyCost(drugC);
assertClose(dailyC, 1.0, 'drugC: 默认2单元/天, unitPrice=5, 10片/包 → 1.0元/天');

// ─── 测试 getDrugCostInfo ─────────────────────────────────────
console.log('\n[getDrugCostInfo]');
const costInfoA = calculator.getDrugCostInfo(drugA, 1);
assert(costInfoA.drugId === 'D001', 'costInfo.drugId 正确');
assertClose(costInfoA.dailyCost, 3.0, 'costInfo.dailyCost 正确');
assertClose(costInfoA.treatmentCost, 42.0, 'costInfo.treatmentCost = dailyCost * 14');
assert(costInfoA.costRank === 1, 'costInfo.costRank 正确');

// ─── 测试 compareWithAlternatives ────────────────────────────
console.log('\n[compareWithAlternatives]');
const ranked = calculator.compareWithAlternatives(drugA, [drugB, drugC]);
assert(ranked.length === 3, '返回3条记录（目标+2替代）');
// 按dailyCost升序：drugC(1.0) < drugA(3.0) < drugB(3.33)
assert(ranked[0].id === 'D003', '最便宜排第1: drugC');
assert(ranked[1].id === 'D001', '中间排第2: drugA（目标）');
assert(ranked[2].id === 'D002', '最贵排第3: drugB');
assert(ranked[0].costInfo.costRank === 1, '排名1正确');
assert(ranked[2].costInfo.costRank === 3, '排名3正确');

// 无替代品
const rankedAlone = calculator.compareWithAlternatives(drugA, []);
assert(rankedAlone.length === 1, '无替代品时返回1条记录');

// ─── 测试 estimateAnnualBudget ────────────────────────────────
console.log('\n[estimateAnnualBudget]');
const budget = calculator.estimateAnnualBudget(drugA, 100, 14, drugC);
assert(budget.estimatedPatientCount === 100, 'patientCount 正确');
assertClose(budget.dailyCost, 3.0, 'dailyCost 正确');
assertClose(budget.annualCostPerPatient, 42.0, 'annualCostPerPatient = 3.0 * 14');
assertClose(budget.totalAnnualBudget, 4200.0, 'totalAnnualBudget = 42.0 * 100');
assert(budget.comparedWithCheapest !== undefined, 'comparedWithCheapest 存在');
// drugC 日均1.0 → 14天=14 → 1400
assertClose(budget.comparedWithCheapest!.cheapestTotalAnnualBudget, 1400.0, 'cheapest总预算=1400');
assertClose(budget.comparedWithCheapest!.budgetDiff, 2800.0, 'budgetDiff=2800');
assertClose(budget.comparedWithCheapest!.budgetDiffPercent, 200.0, 'budgetDiffPercent=200%');

// 无替代品预算
const budgetAlone = calculator.estimateAnnualBudget(drugC, 50);
assert(budgetAlone.comparedWithCheapest === undefined, '无cheapestAlt时comparedWithCheapest不存在');

// ─── 测试 buildCostSummary ────────────────────────────────────
console.log('\n[buildCostSummary]');
const summary = calculator.buildCostSummary(drugA, [drugB, drugC]);
assert(summary.targetDrug.id === 'D001', 'targetDrug 正确');
assert(summary.alternatives.length === 2, 'alternatives 长度正确');
assert(summary.rows.length === 3, 'rows 长度正确');
assert(summary.rows.filter(r => r.isTarget).length === 1, '只有1条 isTarget=true');
// drugA 比 drugC 贵，应有劣势描述
assert(summary.disadvantage.includes('比最便宜替代品') || summary.disadvantage.length > 0,
  'disadvantage 描述非空（目标药比最便宜替代品贵）');
assert(summary.cheapestAlternative?.id === 'D003', 'cheapestAlternative = drugC');
assert(summary.mostExpensiveAlternative?.id === 'D002', 'mostExpensiveAlternative = drugB');
assertClose(summary.dailyCostDiffVsCheapest, 2.0, 'dailyCostDiffVsCheapest = 3.0 - 1.0 = 2.0');
assertClose(summary.costDiffPercent, 200.0, 'costDiffPercent = 200%');

// 无替代品时
const summaryAlone = calculator.buildCostSummary(drugA, []);
assert(summaryAlone.advantage.includes('唯一'), 'advantage 含唯一性描述');
assert(summaryAlone.cheapestAlternative === null, 'cheapestAlternative = null');

// 甲类医保优势
assert(summary.advantage.includes('甲类'), 'advantage 包含甲类医保说明');

// ─── 测试 buildCostComparison ─────────────────────────────────
console.log('\n[buildCostComparison]');
const comparison = calculator.buildCostComparison(drugA, [drugB, drugC]);
assert(comparison.drug.id === 'D001', 'comparison.drug 正确');
assert(comparison.alternatives.length === 2, 'comparison.alternatives 长度正确');
assert(typeof comparison.costDiffPercent === 'number', 'costDiffPercent 为数字');

// ─── 汇总 ────────────────────────────────────────────────────
console.log(`\n测试结果: ${passed} 通过 / ${failed} 失败\n`);
if (failed > 0) {
  process.exit(1);
}
