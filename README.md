# 新药申请可行性AI评估助手

**drug-application-evaluator** — 构建「药品疗效-费用-医保限制」三角评估框架。当药剂科收到新药申请时，系统自动检索已在院的同类药品、医保限制条件、费用影响，用LLM生成评估初稿，供药事委员会参考。

## 核心功能

- **同类药品判定**：通用名匹配、ATC分类匹配、费用范围匹配三种规则
- **医保限制匹配**：自动检测申请药品与医保限制的冲突点
- **费用比较分析**：日均成本、疗程成本、年度预算影响估算
- **综合可行性评分**：0-100分，映射为【建议进院/谨慎考虑/不建议】三级
- **LLM评估摘要**：Mock模式内置模板，支持切换真实OpenAI API
- **HTML评估报告**：专业的评估报告页面，支持浏览器直接打开

## 技术栈

- Node.js / TypeScript
- Commander.js (CLI)
- 内置轻量CSV解析器（无外部库依赖）

## 目录结构

```
drug-application-evaluator/
├── src/
│   ├── models/        # 数据模型定义
│   ├── engines/       # 评估引擎（同类药品判定、医保匹配、费用计算）
│   ├── loaders/        # 数据加载器（JSON/CSV）
│   ├── llm/            # LLM评估生成器
│   ├── reports/        # HTML报告生成器
│   └── cli/            # CLI交互界面
├── data/               # Mock药品目录、医保限制、申请样例
├── templates/          # HTML报告模板
├── tests/              # 单元测试
└── scripts/            # 验证脚本
```

## 快速开始

```bash
# 安装依赖
npm install

# 列出药品目录
npm start -- list --type formulary

# 评估药品（指定药品ID和申请ID）
npm start -- evaluate --drug-id D001 --application-id APP001

# 交互式评估（省略ID时进入选择模式）
npm start -- evaluate
```

## 安装

```bash
npm install
```

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
