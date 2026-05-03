# supabase-poc

Proof of concept for transcript semantic search and lightweight RAG using Supabase and local Ollama models.

## What This Repo Does

- Reads transcript chunks that already exist in Supabase.
- Generates embeddings for chunks whose `embedding` column is still `null`.
- Runs semantic search against Supabase to find the most relevant chunks for a question.
- Optionally sends those retrieved chunks to a local Ollama chat model to generate a grounded answer.

This repo is currently script-driven. It does not include a UI, a chunking pipeline, or Supabase schema/migration files.

## Repository Layout

- `scripts/embedChunks.mjs`
  - Fetches unembedded rows from `episode_chunks`
  - Calls Ollama `/api/embed`
  - Writes embeddings back to Supabase
- `scripts/askTranscript.mjs`
  - Embeds a user question
  - Calls the Supabase RPC `match_episode_chunks`
  - Prints the best matching transcript chunks
- `scripts/answerQuestion.mjs`
  - Retrieves relevant chunks the same way as `askTranscript.mjs`
  - Builds a prompt from those chunks
  - Calls Ollama `/api/generate` to produce a final answer

## Prerequisites

- Node.js 18 or newer
- A Supabase project
- A local Ollama instance running
- Transcript chunks already loaded into Supabase

Install dependencies:

```bash
npm install
```

Pull the local models used by default:

```bash
ollama pull all-minilm
ollama pull gemma3:4b
```

No Ollama API key is required for the local setup used in this repo.

## Required Environment Variables

Create a local `.env` file with:

```bash
SUPABASE_URL=your_supabase_project_url
SUPABASE_SECRET_KEY=your_supabase_secret_key
# or use SUPABASE_SERVICE_ROLE_KEY instead of SUPABASE_SECRET_KEY

OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_EMBED_MODEL=all-minilm
OLLAMA_CHAT_MODEL=gemma3:4b
```

Notes:

- The scripts use a privileged Supabase key. Keep it server-side only.
- `OLLAMA_CHAT_MODEL` is only used by `scripts/answerQuestion.mjs`.

## Required Supabase Objects

This repo assumes the database is already set up. At minimum, the scripts expect:

- A table named `episode_chunks`
- Columns named `id`, `episode_id`, `chunk_index`, `chunk_text`, `embedding`, and `created_at`
- An RPC function named `match_episode_chunks`

Behavior expected by the scripts:

- `embedChunks.mjs` reads rows from `episode_chunks` where `embedding` is `null`
- `embedChunks.mjs` orders rows by `created_at`
- `askTranscript.mjs` and `answerQuestion.mjs` call:
  - `match_episode_chunks(query_embedding, match_count)`
  - or `match_episode_chunks(query_embedding, match_count, min_similarity)`
- The RPC result is expected to include at least:
  - `id`
  - `episode_id`
  - `chunk_index`
  - `chunk_text`
  - `similarity`

## How To Run

1. Insert transcript chunks into `episode_chunks`.

The repository does not currently include chunk creation or transcript ingestion. The input data must already exist in Supabase.

2. Generate embeddings for stored chunks:

```bash
node scripts/embedChunks.mjs
```

Important: `embedChunks.mjs` processes one batch of up to `20` rows per run. If you have more rows with `embedding = null`, run it again until all rows are embedded.

3. Retrieve the most relevant chunks for a question:

```bash
node scripts/askTranscript.mjs "What strategy was discussed in the episode?"
```

4. Generate a final answer from retrieved chunks:

```bash
node scripts/answerQuestion.mjs "What strategy was discussed in the episode?"
```

## End-to-End Flow

1. Store transcript chunks in Supabase.
2. Run `embedChunks.mjs` to generate vector embeddings with Ollama.
3. Ask a question.
4. Embed the question with the same embedding model.
5. Use Supabase similarity search through `match_episode_chunks`.
6. Either inspect the retrieved chunks directly or pass them to `answerQuestion.mjs` for a generated answer.

## Current Limitations

- No Supabase schema or SQL migration files are included.
- No chunking or transcript ingestion pipeline is included.
- No automated tests are included.
- No `package.json` script aliases are defined yet.
- The embedding script handles only one batch per execution.

## License

MIT
