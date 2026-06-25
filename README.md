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

## This is how it runs

running scripts/embedChunks.mjs to embed chunks
```
MacBook-Pro:supabase-poc rbhatt22$ node scripts/embedChunks.mjs
⚠️  Node.js 18 and below are deprecated and will no longer be supported in future versions of @supabase/supabase-js. Please upgrade to Node.js 20 or later. For more information, visit: https://github.com/orgs/supabase/discussions/37217
Using local Ollama model: all-minilm
Fetching chunks without embeddings...
Found 3 chunk(s). Generating embeddings...
Updated chunk 1/3: 3315bad4-50a1-47c5-8bb8-7e23680e6755
Updated chunk 2/3: d19c7f07-0b8b-42b9-a639-eda35847f399
Updated chunk 3/3: fc430562-126a-4f1f-b166-579122fa51f0
Done.
```

running scripts/answerQuestion.mjs to retrieve most relevant chunks and then generate the asnwer
```
MacBook-Pro:supabase-poc rbhatt22$ node scripts/answerQuestion.mjs "what investing strategy is being explained?"
⚠️  Node.js 18 and below are deprecated and will no longer be supported in future versions of @supabase/supabase-js. Please upgrade to Node.js 20 or later. For more information, visit: https://github.com/orgs/supabase/discussions/37217
Embedding model: all-minilm
Chat model: gemma3:4b
Retrieving relevant chunks...


==============================
Question: what investing strategy is being explained?
==============================

Answer:
The investing strategy being explained is to buy a house every two to three years, fix it up, move out, and repeat this process four to five times. It involves saving 3.5% for the first property and focuses on cash flow, equity building, and tax benefits.

==============================
Retrieved Chunks Used
==============================

Chunk 1
Chunk Index : 0
Similarity  : 0.4439
This is the most boring way to get rich with rentals. It is not flashy. It’s not sexy, but it really works and it actually doesn’t even take that long. In fact, this might be one of the quickest episodes we’ve done just because of how easy this strategy is to explain. And the good thing is that it works for people who have never owned a property and it works for those who own entire portfolios. The reality is that anyone, yes, even you watching or listening to this right now can copy the same steps I’m going to outline to build wealth through real estate. I’ll walk through each step and I’ll show you the math behind how this under the radar boring investing strategy turns average Americans into millionaires. I know it does sound almost too good to be true, but savvy investors have been using this strategy for decades. This is the most boring way to get rich with rentals.

----------------------------------------

Chunk 2
Chunk Index : 1
Similarity  : 0.4095
Hey everyone. Welcome to the xxx Podcast. I’m xxx, chief investment officer at xxx. And today we’re talking about one of my favorite strategies and one of my fundamental beliefs about investing in real estate, which is that boring is better. I’m going to lay it out for you and stay with me because before you decide that it’s overly simple or this is not something that you can achieve, I’m also going to share with you and I’m actually going to walk you through steps and examples about how most average people, average Americans can actually pull this off. So here it is. Buy a house every two to three years, move into it, fix it up a little bit, move out and repeat that four to five times. I know it might not sound that impressive compared to these influencers claiming that they own thousands of units.
```

## What's next
Build an ingestion pipeline to fetch transcripts/documents/articales safely and chunk/embed them and then store in Supabase.
That will populate Supbase with chunks.

## License

MIT
