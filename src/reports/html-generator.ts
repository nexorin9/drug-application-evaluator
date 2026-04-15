/**
 * HTML评估报告生成器
 * 生成专业的HTML格式评估报告页面
 */

import { EvaluationResult } from '../models/evaluation-result';
import { ScoreDetail } from '../engines/evaluation-engine';

export class HtmlReportGenerator {
  /**
   * 生成完整HTML评估报告
   */
  generateReport(result: EvaluationResult, outputPath: string): string {
    const html = this.buildHtml(result);
    // 如果需要写入文件，可以在外部调用 fs
    return html;
  }

  /**
   * 构建HTML文档
   */
  private buildHtml(result: EvaluationResult): string {
    const { drug, application, alternatives, costComparison, insuranceConflicts, feasibilityScore, grade, llmSummary, evaluatedAt } = result;

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>新药进院申请评估报告 - ${drug.genericName}</title>
  <style>
    ${this.getCss()}
  </style>
</head>
<body>
  <div class="report-container">
    ${this.renderHeader(drug, application, evaluatedAt)}
    ${this.renderFeasibilityScore(feasibilityScore, grade)}
    ${this.renderAlternatives(alternatives, drug)}
    ${this.renderCostComparison(costComparison)}
    ${this.renderInsuranceConflicts(insuranceConflicts)}
    ${this.renderLLMSummary(llmSummary)}
  </div>
</body>
</html>`;
  }

  /**
   * 获取内联CSS样式
   */
  private getCss(): string {
    return `
      * {
        margin: 0;
        padding: 0;
        box-sizing: border-box;
      }
      body {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
        font-size: 14px;
        line-height: 1.6;
        color: #333;
        background: #f5f5f5;
        padding: 20px;
      }
      .report-container {
        max-width: 900px;
        margin: 0 auto;
        background: #fff;
        box-shadow: 0 2px 8px rgba(0,0,0,0.1);
        border-radius: 8px;
        overflow: hidden;
      }
      .header {
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        color: #fff;
        padding: 30px;
      }
      .header h1 {
        font-size: 24px;
        margin-bottom: 10px;
      }
      .header .drug-name {
        font-size: 20px;
        margin-bottom: 5px;
      }
      .header .drug-brand {
        font-size: 16px;
        opacity: 0.9;
      }
      .header .meta {
        margin-top: 15px;
        font-size: 13px;
        opacity: 0.85;
      }
      .section {
        padding: 25px 30px;
        border-bottom: 1px solid #eee;
      }
      .section:last-child {
        border-bottom: none;
      }
      .section-title {
        font-size: 16px;
        font-weight: 600;
        color: #667eea;
        margin-bottom: 15px;
        padding-bottom: 8px;
        border-bottom: 2px solid #667eea;
      }
      .info-grid {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 12px;
      }
      .info-item {
        display: flex;
        padding: 8px 12px;
        background: #f8f9fa;
        border-radius: 6px;
      }
      .info-item .label {
        color: #666;
        min-width: 100px;
      }
      .info-item .value {
        font-weight: 500;
        color: #333;
      }
      .score-section {
        background: linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%);
        padding: 30px;
        text-align: center;
      }
      .score-circle {
        display: inline-flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        width: 120px;
        height: 120px;
        border-radius: 50%;
        font-size: 36px;
        font-weight: 700;
        color: #fff;
        margin-bottom: 10px;
      }
      .score-circle.high {
        background: linear-gradient(135deg, #28a745 0%, #20c997 100%);
      }
      .score-circle.medium {
        background: linear-gradient(135deg, #ffc107 0%, #fd7e14 100%);
      }
      .score-circle.low {
        background: linear-gradient(135deg, #dc3545 0%, #c82333 100%);
      }
      .grade-badge {
        display: inline-block;
        padding: 6px 20px;
        border-radius: 20px;
        font-size: 16px;
        font-weight: 600;
      }
      .grade-badge.high {
        background: #d4edda;
        color: #155724;
      }
      .grade-badge.medium {
        background: #fff3cd;
        color: #856404;
      }
      .grade-badge.low {
        background: #f8d7da;
        color: #721c24;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 10px;
      }
      th, td {
        padding: 12px 15px;
        text-align: left;
        border-bottom: 1px solid #eee;
      }
      th {
        background: #f8f9fa;
        font-weight: 600;
        color: #555;
      }
      tr:hover {
        background: #f8f9fa;
      }
      tr.target-drug {
        background: #e8f0fe;
      }
      tr.target-drug:hover {
        background: #d4e2ff;
      }
      .cost-bar {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .cost-bar-inner {
        height: 20px;
        background: #667eea;
        border-radius: 10px;
        transition: width 0.3s;
      }
      .cost-value {
        min-width: 80px;
        text-align: right;
      }
      .conflict-list {
        list-style: none;
      }
      .conflict-item {
        padding: 12px 15px;
        margin-bottom: 10px;
        border-radius: 6px;
        border-left: 4px solid;
      }
      .conflict-item.high {
        background: #fff5f5;
        border-color: #dc3545;
      }
      .conflict-item.medium {
        background: #fffbf0;
        border-color: #ffc107;
      }
      .conflict-item.low {
        background: #f8f9fa;
        border-color: #17a2b8;
      }
      .conflict-item .conflict-type {
        font-size: 12px;
        font-weight: 600;
        text-transform: uppercase;
        margin-bottom: 4px;
      }
      .conflict-item.high .conflict-type { color: #dc3545; }
      .conflict-item.medium .conflict-type { color: #856404; }
      .conflict-item.low .conflict-type { color: #17a2b8; }
      .conflict-item .conflict-desc {
        color: #333;
        margin-bottom: 4px;
      }
      .conflict-item .conflict-restriction {
        font-size: 12px;
        color: #666;
      }
      .conflict-item .conflict-suggestion {
        margin-top: 6px;
        font-size: 12px;
        color: #555;
        font-style: italic;
      }
      .llm-summary {
        background: #f8f9fa;
        padding: 20px;
        border-radius: 8px;
        line-height: 1.8;
      }
      .llm-summary h3 {
        color: #667eea;
        margin-bottom: 10px;
      }
      .llm-summary p {
        margin-bottom: 8px;
      }
      .advantage-tag {
        display: inline-block;
        background: #d4edda;
        color: #155724;
        padding: 2px 8px;
        border-radius: 4px;
        font-size: 12px;
        margin-left: 5px;
      }
      .footer {
        background: #f8f9fa;
        padding: 15px 30px;
        text-align: center;
        color: #666;
        font-size: 12px;
      }
      @media print {
        body { background: #fff; padding: 0; }
        .report-container { box-shadow: none; }
      }
    `;
  }

  /**
   * 渲染报告头部
   */
  private renderHeader(drug: any, application: any, evaluatedAt: string): string {
    const date = new Date(evaluatedAt).toLocaleString('zh-CN');
    return `
    <div class="header">
      <h1>新药进院申请评估报告</h1>
      <div class="drug-name">${drug.genericName}</div>
      <div class="drug-brand">商品名：${drug.brandName} | 规格：${drug.spec}</div>
      <div class="meta">
        申请人：${application.applicant} | 科室：${application.dept} | 申请日期：${application.date}<br>
        评估时间：${date}
      </div>
    </div>`;
  }

  /**
   * 渲染可行性评分
   */
  private renderFeasibilityScore(score: number, grade: string): string {
    const scoreClass = score >= 75 ? 'high' : score >= 45 ? 'medium' : 'low';
    const gradeClass = score >= 75 ? 'high' : score >= 45 ? 'medium' : 'low';
    return `
    <div class="section score-section">
      <div class="score-circle ${scoreClass}">${score}</div>
      <div>可行性评分</div>
      <div style="margin-top: 15px;">
        <span class="grade-badge ${gradeClass}">${grade}</span>
      </div>
    </div>`;
  }

  /**
   * 渲染同类药品对比
   */
  private renderAlternatives(alternatives: any[], targetDrug: any): string {
    if (!alternatives || alternatives.length === 0) {
      return `
      <div class="section">
        <h2 class="section-title">同类替代药品分析</h2>
        <p>未找到同类替代药品，该药品具有一定唯一性。</p>
      </div>`;
    }

    const rows = alternatives.slice(0, 10).map((alt: any) => `
      <tr>
        <td>${alt.genericName}</td>
        <td>${alt.brandName}</td>
        <td>${alt.spec}</td>
        <td>¥${alt.unitPrice}</td>
        <td>${alt.insuranceCategory}</td>
      </tr>
    `).join('');

    return `
    <div class="section">
      <h2 class="section-title">同类替代药品分析</h2>
      <p>找到 ${alternatives.length} 种同类药品，主要替代品包括：</p>
      <table>
        <thead>
          <tr>
            <th>通用名</th>
            <th>商品名</th>
            <th>规格</th>
            <th>单价</th>
            <th>医保分类</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
    </div>`;
  }

  /**
   * 渲染费用对比
   */
  private renderCostComparison(costComparison: any): string {
    const { rows, advantage, disadvantage } = costComparison;
    if (!rows || rows.length === 0) {
      return `
      <div class="section">
        <h2 class="section-title">费用比较分析</h2>
        <p>暂无费用对比数据。</p>
      </div>`;
    }

    const maxCost = Math.max(...rows.map((r: any) => r.dailyCost));

    const costRows = rows.map((r: any) => {
      const barWidth = maxCost > 0 ? (r.dailyCost / maxCost * 100) : 0;
      const isTarget = r.isTarget ? 'target-drug' : '';
      const targetTag = r.isTarget ? '<span class="advantage-tag">申请药品</span>' : '';
      return `
      <tr class="${isTarget}">
        <td>${r.genericName} ${targetTag}</td>
        <td>¥${r.unitPrice}</td>
        <td>
          <div class="cost-bar">
            <div class="cost-bar-inner" style="width: ${barWidth}%"></div>
            <span class="cost-value">¥${r.dailyCost}/日</span>
          </div>
        </td>
        <td>¥${r.treatmentCost14d}（14天）</td>
        <td>${r.costRank > 0 ? `第${r.costRank}低` : '-'}</td>
      </tr>`;
    }).join('');

    return `
    <div class="section">
      <h2 class="section-title">费用比较分析</h2>
      ${advantage ? `<p><strong>优势：</strong>${advantage}</p>` : ''}
      ${disadvantage ? `<p><strong>劣势：</strong>${disadvantage}</p>` : ''}
      <table>
        <thead>
          <tr>
            <th>药品</th>
            <th>单价</th>
            <th>日均费用</th>
            <th>14天疗程</th>
            <th>费用排名</th>
          </tr>
        </thead>
        <tbody>
          ${costRows}
        </tbody>
      </table>
    </div>`;
  }

  /**
   * 渲染医保冲突
   */
  private renderInsuranceConflicts(conflicts: any[]): string {
    if (!conflicts || conflicts.length === 0) {
      return `
      <div class="section">
        <h2 class="section-title">医保限制评估</h2>
        <p style="color: #28a745;">✓ 未发现明显医保限制冲突</p>
      </div>`;
    }

    const conflictItems = conflicts.map((c: any) => `
      <li class="conflict-item ${c.severity === '高' ? 'high' : c.severity === '中' ? 'medium' : 'low'}">
        <div class="conflict-type">${c.severity}风险 · ${c.type}</div>
        <div class="conflict-desc">${c.description}</div>
        <div class="conflict-restriction">涉及限制：${c.restriction}</div>
        ${c.suggestion ? `<div class="conflict-suggestion">建议：${c.suggestion}</div>` : ''}
      </li>
    `).join('');

    const highCount = conflicts.filter((c: any) => c.severity === '高').length;
    const mediumCount = conflicts.filter((c: any) => c.severity === '中').length;

    let summary = '';
    if (highCount > 0) summary += `<span style="color: #dc3545;">⚠️ ${highCount}项高风险；</span>`;
    if (mediumCount > 0) summary += `<span style="color: #856404;">⚡ ${mediumCount}项中风险</span>`;

    return `
    <div class="section">
      <h2 class="section-title">医保限制评估</h2>
      ${summary ? `<p style="margin-bottom: 15px;">${summary}</p>` : ''}
      <ul class="conflict-list">
        ${conflictItems}
      </ul>
    </div>`;
  }

  /**
   * 渲染LLM评估摘要
   */
  private renderLLMSummary(llmSummary: string): string {
    // 将markdown转换为简单的HTML
    const htmlContent = llmSummary
      .replace(/^## (.+)$/gm, '<h2>$1</h2>')
      .replace(/^### (.+)$/gm, '<h3>$1</h3>')
      .replace(/^\*\*(.+?)\*\*：(.+)$/gm, '<p><strong>$1：</strong>$2</p>')
      .replace(/^- (.+)$/gm, '<li>$1</li>')
      .replace(/^(\d+\. .+)$/gm, '<li>$1</li>')
      .replace(/\n\n/g, '</p><p>')
      .replace(/\n/g, '<br>');

    return `
    <div class="section">
      <h2 class="section-title">LLM评估摘要</h2>
      <div class="llm-summary">
        ${htmlContent}
      </div>
    </div>`;
  }
}
