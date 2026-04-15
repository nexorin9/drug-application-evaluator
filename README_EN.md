# AI Assistant for New Drug Application Feasibility Evaluation

**drug-application-evaluator** — Building a "Drug Efficacy-Cost-Insurance Restrictions" Triangular Evaluation Framework. When the pharmacy department receives a new drug application, the system automatically searches for similar drugs already in the hospital, insurance restriction conditions, and cost impacts, generating an evaluation draft via LLM for the Pharmacy Committee's reference.

## Core Features

- **Similar Drug Identification**: Three matching rules — generic name matching, ATC classification matching, and cost range matching
- **Insurance Restriction Matching**: Automatically detects conflicts between the applied drug and insurance restrictions
- **Cost Comparative Analysis**: Daily cost, treatment course cost, and annual budget impact estimation
- **Comprehensive Feasibility Score**: 0–100 points, mapped to three tiers: [Recommend Admission / Use with Caution / Not Recommended]
- **LLM Evaluation Summary**: Mock mode with built-in templates; supports switching to real OpenAI API
- **HTML Evaluation Report**: Professional evaluation report page, viewable directly in browser

## Tech Stack

- Node.js / TypeScript
- Commander.js (CLI)
- Built-in lightweight CSV parser (no external library dependencies)

## Directory Structure

```
drug-application-evaluator/
├── src/
│   ├── models/        # Data model definitions
│   ├── engines/       # Evaluation engines (similar drug identification, insurance matching, cost calculation)
│   ├── loaders/        # Data loaders (JSON/CSV)
│   ├── llm/            # LLM evaluation generator
│   ├── reports/        # HTML report generator
│   └── cli/            # CLI interactive interface
├── data/               # Mock drug catalog, insurance restrictions, application samples
├── templates/          # HTML report templates
├── tests/              # Unit tests
└── scripts/            # Validation scripts
```

## Quick Start

```bash
# Install dependencies
npm install

# List drug catalog
npm start -- list --type formulary

# Evaluate drug (specify drug ID and application ID)
npm start -- evaluate --drug-id D001 --application-id APP001

# Interactive evaluation (enters selection mode when IDs are omitted)
npm start -- evaluate
```

## Installation

```bash
npm install
```

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
