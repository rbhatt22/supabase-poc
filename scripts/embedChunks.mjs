import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.SUPABASE_URL
const supabaseKey =
  process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY

const ollamaBaseUrl = process.env.OLLAMA_BASE_URL || 'http://localhost:11434'
const embeddingModel = process.env.OLLAMA_EMBED_MODEL || 'all-minilm'
const BATCH_SIZE = 20

if (!supabaseUrl || !supabaseKey) {
  console.error(
    'Missing SUPABASE_URL or SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY'
  )
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseKey)

async function fetchChunksWithoutEmbeddings(limit = BATCH_SIZE) {
  const { data, error } = await supabase
    .from('episode_chunks')
    .select('id, chunk_text')
    .is('embedding', null)
    .order('created_at', { ascending: true })
    .limit(limit)

  if (error) {
    throw new Error(`Failed to fetch chunks: ${error.message}`)
  }

  return data ?? []
}

async function getEmbeddings(texts) {
  const cleanedTexts = texts.map((text) =>
    (text || '').replace(/\s+/g, ' ').trim()
  )

  const response = await fetch(`${ollamaBaseUrl}/api/embed`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: embeddingModel,
      input: cleanedTexts,
    }),
  })

  if (!response.ok) {
    const errText = await response.text()
    throw new Error(`Ollama embed failed: ${response.status} ${errText}`)
  }

  const data = await response.json()

  if (!data.embeddings || !Array.isArray(data.embeddings)) {
    throw new Error('Ollama response missing embeddings array')
  }

  return data.embeddings
}

async function updateChunkEmbedding(id, embedding) {
  const { error } = await supabase
    .from('episode_chunks')
    .update({ embedding })
    .eq('id', id)

  if (error) {
    throw new Error(`Failed to update chunk ${id}: ${error.message}`)
  }
}

async function main() {
  console.log(`Using local Ollama model: ${embeddingModel}`)
  console.log('Fetching chunks without embeddings...')

  const chunks = await fetchChunksWithoutEmbeddings()

  if (chunks.length === 0) {
    console.log('No chunks found without embeddings.')
    return
  }

  console.log(`Found ${chunks.length} chunk(s). Generating embeddings...`)
  const embeddings = await getEmbeddings(chunks.map((c) => c.chunk_text))

  if (embeddings.length !== chunks.length) {
    throw new Error(
      `Embedding count mismatch. Got ${embeddings.length}, expected ${chunks.length}`
    )
  }

  for (let i = 0; i < chunks.length; i++) {
    await updateChunkEmbedding(chunks[i].id, embeddings[i])
    console.log(`Updated chunk ${i + 1}/${chunks.length}: ${chunks[i].id}`)
  }

  console.log('Done.')
}

main().catch((err) => {
  console.error('Script failed:')
  console.error(err)
  process.exit(1)
})