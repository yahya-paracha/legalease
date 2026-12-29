---
name: rag-knowledgebase
description: Ingest Pakistani statutes, Constitutional articles, and FBR Active Taxpayers List (ATL) datasets into PostgreSQL pgvector, and evaluate RAG retrieval accuracy. Use when updating legal documents, embeddings, prompts, or lawyer recommendation logic.
---

# RAG Knowledge Base & FBR ATL Operations

## Pipeline Architecture
- **Source corpus**: `Knowledgebase/` (Pakistan Code, Constitution, Provincial Acts, FBR ATL spreadsheets)
- **Embeddings**: Gemini `text-embedding-004` (1536 dims) with deterministic local fallback (`lib/ai/embeddings.ts`)
- **Vector Search**: PostgreSQL `pgvector` via `public.match_legal_chunks(...)` RPC (`lib/rag/retrieval.ts`)
- **Lawyer Intent & Matching**: `lib/lawyers/lawyer-intent.ts` + `lib/lawyers/recommend-lawyers.ts`

## Essential Commands
```bash
# Ingest statutory PDFs into legal_documents & legal_chunks
npm run ingest:legal -- ./Knowledgebase/laws --verify

# Ingest FBR Active Taxpayers List (ATL)
npm run ingest:atl

# Evaluate RAG retrieval & grounded answers
npm run evaluate:rag
npm run test:rag
npm run test:recommendations
```

## Grounding Rules
1. Only `verification_status = 'verified'`, `processing_status = 'ready'`, `is_active = true`, `is_repealed = false` documents are eligible for retrieval.
2. Always include statutory citations (Act title, section/article number) returned from `match_legal_chunks`.
