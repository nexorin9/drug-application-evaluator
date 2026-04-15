import { FullEvaluation } from '../models/evaluation-result';
import { buildPrompt, TemplateType, buildContext } from './prompt-templates';

/**
 * LLM 调用选项
 */
export interface LLMOptions {
  /** 模板类型，默认 concise */
  templateType?: TemplateType;
  /** 是否强制使用 mock 模式（不读取真实 API key） */
  mock?: boolean;
  /** 是否启用流式输出（预留接口，当前 mock 模式不实现） */
  streaming?: boolean;
}

/**
 * LLM 响应
 */
export interface LLMResponse {
  summary: string;
  /** 使用的模板 */
  template: TemplateType;
  /** 是否为 mock 模式输出 */
  isMock: boolean;
  /** 实际发送的 Prompt（调试用） */
  prompt?: string;
}

/**
 * LLM 评估摘要生成器
 *
 * 默认使用 Mock 模式（模板 + 关键词注入），无需真实 API key。
 * 若设置了 OPENAI_API_KEY 环境变量且 mock 选项未强制为 true，
 * 则切换到真实 OpenAI API 调用（需安装 openai 包）。
 */
export class LLMEvaluator {
  private apiKey: string | undefined;

  constructor() {
    this.apiKey = process.env.OPENAI_API_KEY;
  }

  /**
   * 生成评估摘要
   * @param evaluation 综合评估数据
   * @param options 调用选项
   */
  async generateSummary(evaluation: FullEvaluation, options: LLMOptions = {}): Promise<LLMResponse> {
    const templateType = options.templateType ?? 'concise';
    const useMock = options.mock === true || !this.apiKey;

    const prompt = buildPrompt(templateType, evaluation);

    if (useMock) {
      const summary = this.callLLMMock(prompt, evaluation, templateType);
      return { summary, template: templateType, isMock: true, prompt };
    }

    // 真实 API 模式（需安装 openai 包）
    const summary = await this.callLLMReal(prompt);
    return { summary, template: templateType, isMock: false, prompt };
  }

  /**
   * Mock LLM 调用：基于模板 + 评估数据注入生成结构化摘要
   */
  private callLLMMock(prompt: string, evaluation: FullEvaluation, template: TemplateType): string {
    const ctx = buildContext(evaluation);
    const { feasibilityScore, grade, conflictCount, alternativeCount, costDiffPercent, topAlternative } = ctx;

    const gradeColor = grade === '建议进院' ? '✅' : grade === '谨慎考虑' ? '⚠️' : '❌';

    const costDesc =
      costDiffPercent > 10
        ? `申请药品费用显著高于在院同类替代品（+${costDiffPercent.toFixed(1)}%），需评估额外费用的临床附加价值。`
        : costDiffPercent < -10
        ? `申请药品在费用方面具有明显优势（-${Math.abs(costDiffPercent).toFixed(1)}%），有利于控制药品支出。`
        : `申请药品与在院替代品费用相近（差异${Math.abs(costDiffPercent).toFixed(1)}%以内），费用因素对本次评估影响较小。`;

    const conflictDesc =
      conflictCount === 0
        ? '未检测到医保合规冲突，可行性较高。'
        : conflictCount <= 2
        ? `存在${conflictCount}项医保限制冲突，需在申请材料中补充相关证明文件。`
        : `存在${conflictCount}项医保限制冲突，合规风险较高，建议药事委员会重点审查医保适用条件。`;

    const altDesc =
      alternativeCount === 0
        ? '目前院内暂无同类替代品，临床必要性相对突出。'
        : `院内已有${alternativeCount}种同类替代药品，参考首选替代：${topAlternative}。`;

    if (template === 'concise') {
      return [
        `${gradeColor} **评估结论：${grade}（${feasibilityScore}分）**`,
        '',
        `本次新药申请药品为 ${ctx.drugName}（${ctx.genericName}），由${ctx.dept}${ctx.applicant}提交申请。`,
        '',
        `**费用评估：** ${costDesc}`,
        '',
        `**替代品分析：** ${altDesc}`,
        '',
        `**医保合规：** ${conflictDesc}`,
        '',
        `综合可行性评分 ${feasibilityScore}/100，评定等级：**${grade}**。`,
      ].join('\n');
    }

    if (template === 'detailed') {
      const clinicalBasis = ctx.reason.length > 20 ? ctx.reason.slice(0, 60) + '…' : ctx.reason;
      return [
        `${gradeColor} **新药申请详细评估报告**`,
        `**评估结论：${grade}（${feasibilityScore}分）**`,
        '',
        `**一、临床必要性分析**`,
        `申请科室（${ctx.dept}）提出的申请理由为：${clinicalBasis}。`,
        alternativeCount === 0
          ? '院内目前无同类在院药品，该药品填补了当前治疗选择的空缺，临床必要性明确。'
          : `院内现有${alternativeCount}种同类替代品可供参考，需在申请材料中进一步说明申请药品的临床差异化价值。`,
        '',
        `**二、费用效益评价**`,
        costDesc,
        alternativeCount > 0 ? `费用最优替代参考：${topAlternative}。` : '',
        '',
        `**三、医保合规风险**`,
        conflictDesc,
        `医保分类：${ctx.insuranceCategory}，报销比例约 ${ctx.reimbursementPercent}%。`,
        '',
        `**四、综合建议**`,
        grade === '建议进院'
          ? `综合费用、合规及临床必要性，建议通过本次新药申请，可纳入院内处方目录，建议按适应症分类管理。`
          : grade === '谨慎考虑'
          ? `建议药事委员会进一步核查医保材料，并要求申请科室补充临床差异化使用依据后再行审议。`
          : `根据当前评估数据，不建议纳入本次采购，可引导申请科室优先使用在院替代品，如有特殊临床需求可另行专项申请。`,
      ]
        .filter(l => l !== '')
        .join('\n');
    }

    // comparison template
    return [
      `${gradeColor} **申请药品对比评估：${grade}（${feasibilityScore}分）**`,
      '',
      `**1. 药学差异（与首选替代品对比）**`,
      alternativeCount > 0
        ? `院内首选替代品：${topAlternative}。两者同属${ctx.genericName.slice(0, 4)}类药物，主要差异体现在厂家来源及具体规格，临床适应症高度重叠。`
        : '当前院内无可直接比较的替代品，药学差异分析以同类文献为参考。',
      '',
      `**2. 费用影响**`,
      costDesc,
      `医保${ctx.insuranceCategory}类，患者自付比例约 ${100 - ctx.reimbursementPercent}%。`,
      '',
      `**3. 医保合规差异**`,
      conflictDesc,
      '',
      `**4. 综合结论（${feasibilityScore}分/${grade}）**`,
      grade === '建议进院'
        ? '费用与合规因素均在可接受范围，建议纳入院内采购目录。'
        : grade === '谨慎考虑'
        ? '存在一定合规或费用障碍，建议补充材料后再行审议。'
        : '综合评分不足，建议优先采用现有在院替代品。',
    ].join('\n');
  }

  /**
   * 真实 OpenAI API 调用（预留接口）
   * 需安装：npm install openai
   * 并在 .env 中设置 OPENAI_API_KEY
   */
  private async callLLMReal(prompt: string): Promise<string> {
    try {
      // 动态 require，避免未安装时报错
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { OpenAI } = require('openai') as { OpenAI: new (opts: { apiKey: string }) => { chat: { completions: { create: (params: Record<string, unknown>) => Promise<{ choices: Array<{ message: { content: string | null } }> }> } } } };
      const client = new OpenAI({ apiKey: this.apiKey! });
      const response = await client.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 800,
        temperature: 0.3,
      });
      return response.choices[0]?.message?.content ?? '（LLM未返回内容）';
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`调用OpenAI API失败：${msg}。请检查OPENAI_API_KEY或切换为--mock模式。`);
    }
  }

  /**
   * 流式输出占位接口（预留）
   * 真实实现时可替换为 openai streaming
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async *generateSummaryStream(_evaluation: FullEvaluation, _options: LLMOptions = {}): AsyncGenerator<string> {
    const result = await this.generateSummary(_evaluation, _options);
    // mock 模式直接分段 yield
    const lines = result.summary.split('\n');
    for (const line of lines) {
      yield line + '\n';
    }
  }
}
