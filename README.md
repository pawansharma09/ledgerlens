# LedgerLens — AI Document & Invoice Intelligence Platform

**Live Demo:** [https://ledgerlens-demo.vercel.app](https://ledgerlens-demo.vercel.app) *(replace with your deployed Vercel URL)*

LedgerLens is a B2B Accounts Payable & Document Intelligence platform that converts unstructured vendor invoices and receipts (PDF, PNG, JPG, WebP) into validated, audit-ready accounting records.

## Problem Statement

Finance and accounts-payable teams spend hours manually keying invoice line items into ERPs while still missing subtle billing errors—overcharged subtotals, mismatched line-item arithmetic, overdue vendor terms, and duplicate invoice submissions. Relying purely on an LLM to "fix" numbers hides real vendor errors, while brittle regex templates break across varying vendor layouts.

LedgerLens combines **multimodal structured AI extraction** with a **deterministic financial verification engine** and a **split-screen human-in-the-loop approval studio**—requiring zero external database provisioning to deploy and run immediately.

## Key Features

- **Zero-Friction Live Workspace:** One-click entry (`Launch Live Workspace`) pre-populated with 6 realistic enterprise invoices (including an arithmetic discrepancy and an overdue vendor invoice) plus 3 one-click sample PDFs in the uploader for live end-to-end AI extraction.
- **Multimodal PDF & Image Capture:** Server-side extraction via `@google/genai` (`responseMimeType: "application/json"` + strict `responseSchema`) returning vendor metadata, line items, spend category, and per-field confidence scores.
- **Deterministic Validation & Anomaly Engine:** Independent TypeScript rule engine checking row-level arithmetic (`qty * unitPrice === amount`), subtotal reconciliation (`sum(lineItems) === subtotal`), grand total math (`subtotal + tax === total`), cross-workspace duplicate invoice numbers, overdue payment terms, and low-confidence fields.
- **Split-Screen Review & Approval Studio:** Side-by-side PDF/image viewer with editable structured fields, live line-item editing, one-click total recalculation, approval status controls (`Approved` / `Pending` / `Flagged`), and a timestamped audit trail.
- **Executive Analytics & Export:** KPI summary cards, Spend-by-Category and Monthly Trend charts, instant search/filtering/sorting, and one-click CSV (RFC-4180) and JSON exports.

## System Architecture

```mermaid
flowchart LR
    User["Finance Reviewer (Browser)"] -->|PDF / Image Upload| NextClient["Next.js App Router UI"]
    NextClient -->|multipart/form-data| ApiExtract["POST /api/extract"]
    ApiExtract -->|Sliding-Window Check| RateLimiter["In-Memory IP Rate Limiter"]
    ApiExtract -->|Server-Only GEMINI_API_KEY| Gemini["@google/genai (Structured JSON)"]
    Gemini -->|Raw JSON| ZodParser["Zod Extraction Schema"]
    ZodParser -->|Normalized Invoice| Engine["Deterministic Validation Engine"]
    Engine -->|Verified / Needs Review / Flagged| NextClient
    NextClient <-->|Async Repository Interface| Storage["IndexedDB + localStorage Adapter"]
```

## Key Engineering Decisions

1. **Server-Side API Key Isolation:** `GEMINI_API_KEY` is read strictly inside the Node.js Route Handler (`src/app/api/extract/route.ts`) and never exposed via `NEXT_PUBLIC_` variables or client bundles.
2. **Schema-Enforced AI Output + Zod Defense-in-Depth:** Gemini is constrained with `responseMimeType: "application/json"` and a strict `responseSchema`, then parsed and normalized through `GeminiExtractionSchema` (`src/lib/schemas/extraction.ts`) to guarantee type safety on currency codes, ISO dates, and category enums.
3. **Deterministic Verification on Top of LLM Output:** The Gemini system prompt explicitly forbids silently correcting arithmetic errors on printed invoices. Instead, `validateDocument` (`src/lib/validation/engine.ts`) performs deterministic currency-rounded math checks (`±0.02` tolerance), cross-document duplicate detection, and overdue term checks so genuine billing discrepancies surface to reviewers.
4. **Free-Tier Quota Protection:** A sliding-window IP rate limiter (`src/lib/server/rate-limit.ts`) caps burst traffic (`12 req/min/IP`) and returns `429` with `Retry-After` headers, paired with graceful upstream `429` handling and a UI retry countdown.
5. **Swappable Repository Layer:** Client persistence uses an async `DocumentRepository` contract (`src/lib/repository/document-repository.ts`) backed by IndexedDB (for binary PDF/image previews) with `localStorage` fallback, allowing a clean swap to PostgreSQL/Supabase without touching UI components.

## Local Development Setup

### Prerequisites
- Node.js 20+
- A free-tier Google Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey)

### Steps

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env.local
# Edit .env.local and set GEMINI_API_KEY=your_key_here

# 3. Run unit tests
npm test

# 4. Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and click **Launch Live Workspace**.

## Deploying to Vercel

1. Push this repository to GitHub.
2. Import the repository in **Vercel** (`Framework Preset: Next.js`).
3. Add the environment variable in Vercel Project Settings:
   - `GEMINI_API_KEY` = your Google AI Studio API key
4. Deploy. No external database or Redis setup is required.

## Verification Commands

```bash
npm run lint    # ESLint + Next.js rules
npm test        # Vitest unit tests (Zod parser, validation engine, rate limiter, exporters)
npm run build   # Production Next.js build & TypeScript check
```
