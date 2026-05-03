import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.SUPABASE_URL
const supabaseKey =
  process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY

const ollamaBaseUrl = process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434'
const embeddingModel = process.env.OLLAMA_EMBED_MODEL || 'all-minilm'

if (!supabaseUrl || !supabaseKey) {
  console.error(
    'Missing SUPABASE_URL or SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY'
  )
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseKey)

async function getQueryEmbedding(text) {
  const cleanedText = (text || '').replace(/\s+/g, ' ').trim()

  const response = await fetch(`${ollamaBaseUrl}/api/embed`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: embeddingModel,
      input: cleanedText,
    }),
  })

  if (!response.ok) {
    const errText = await response.text()
    throw new Error(`Ollama embed failed: ${response.status} ${errText}`)
  }

  const data = await response.json()

  if (!data.embeddings || !Array.isArray(data.embeddings) || !data.embeddings[0]) {
    throw new Error('Ollama response missing embedding')
  }

  return data.embeddings[0]
}

async function searchChunks(question, matchCount = 5) {
  const queryEmbedding = await getQueryEmbedding(question)

  const { data, error } = await supabase.rpc('match_episode_chunks', {
    query_embedding: queryEmbedding,
    match_count: matchCount,
  })

  if (error) {
    throw new Error(`Supabase RPC failed: ${error.message}`)
  }

  return data ?? []
}

function printResults(question, results) {
  console.log('\n==============================')
  console.log(`Question: ${question}`)
  console.log('==============================\n')

  if (!results.length) {
    console.log('No matching chunks found.')
    return
  }

  results.forEach((result, index) => {
    console.log(`Result #${index + 1}`)
    console.log(`Chunk ID     : ${result.id}`)
    console.log(`Episode ID   : ${result.episode_id}`)
    console.log(`Chunk Index  : ${result.chunk_index}`)
    console.log(`Similarity   : ${Number(result.similarity).toFixed(4)}`)
    console.log('Chunk Text:')
    console.log(result.chunk_text)
    console.log('\n----------------------------------------\n')
  })
}

async function main() {
  const question = process.argv.slice(2).join(' ').trim()

  if (!question) {
    console.error('Usage: node scripts/askTranscript.mjs "your question here"')
    process.exit(1)
  }

  console.log(`Using local Ollama model: ${embeddingModel}`)
  console.log('Generating query embedding and searching...\n')

  const results = await searchChunks(question, 5)
  printResults(question, results)
}

main().catch((err) => {
  console.error('Script failed:')
  console.error(err)
  process.exit(1)
})