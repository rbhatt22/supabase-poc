import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.SUPABASE_URL
const supabaseKey =
  process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY

const ollamaBaseUrl = process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434'
const embeddingModel = process.env.OLLAMA_EMBED_MODEL || 'all-minilm'
const chatModel = process.env.OLLAMA_CHAT_MODEL || 'gemma3:4b'

if (!supabaseUrl || !supabaseKey) {
  console.error(
    'Missing SUPABASE_URL or SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY'
  )
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseKey)

async function getEmbedding(text) {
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

async function retrieveChunks(question, matchCount = 3, minSimilarity = 0.0) {
  const queryEmbedding = await getEmbedding(question)

  const { data, error } = await supabase.rpc('match_episode_chunks', {
    query_embedding: queryEmbedding,
    match_count: matchCount,
    min_similarity: minSimilarity,
  })

  if (error) {
    throw new Error(`Supabase RPC failed: ${error.message}`)
  }

  return data ?? []
}

function buildPrompt(question, chunks) {
  const context = chunks
    .map(
      (chunk, index) => `
[Chunk ${index + 1}]
Chunk Index: ${chunk.chunk_index}
Similarity: ${Number(chunk.similarity).toFixed(4)}
Text:
${chunk.chunk_text}
`
    )
    .join('\n')

  return `You are answering questions using only the provided podcast transcript excerpts.

Question:
${question}

Context:
${context}

Instructions:
- Answer only from the context above.
- Be concise and direct.
- Include the key steps of the strategy if they are present in the context.
- Do not omit important details.
- If the answer is not clearly supported by the context, say "I don't know based on the provided transcript."
- Do not invent facts.`
}

async function generateAnswer(prompt) {
  const response = await fetch(`${ollamaBaseUrl}/api/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: chatModel,
      prompt,
      stream: false,
    }),
  })

  if (!response.ok) {
    const errText = await response.text()
    throw new Error(`Ollama generate failed: ${response.status} ${errText}`)
  }

  const data = await response.json()

  if (!data.response) {
    throw new Error('Ollama response missing generated text')
  }

  return data.response.trim()
}

async function main() {
  const question = process.argv.slice(2).join(' ').trim()

  if (!question) {
    console.error('Usage: node scripts/answerQuestion.mjs "your question here"')
    process.exit(1)
  }

  console.log(`Embedding model: ${embeddingModel}`)
  console.log(`Chat model: ${chatModel}`)
  console.log('Retrieving relevant chunks...\n')

  const chunks = await retrieveChunks(question, 4, 0.0)

  if (!chunks.length) {
    console.log("No relevant chunks found.")
    return
  }

  const prompt = buildPrompt(question, chunks)
  const answer = await generateAnswer(prompt)

  console.log('\n==============================')
  console.log(`Question: ${question}`)
  console.log('==============================\n')

  console.log('Answer:')
  console.log(answer)

  console.log('\n==============================')
  console.log('Retrieved Chunks Used')
  console.log('==============================\n')

  chunks.forEach((chunk, index) => {
    console.log(`Chunk ${index + 1}`)
    console.log(`Chunk Index : ${chunk.chunk_index}`)
    console.log(`Similarity  : ${Number(chunk.similarity).toFixed(4)}`)
    console.log(chunk.chunk_text)
    console.log('\n----------------------------------------\n')
  })
}

main().catch((err) => {
  console.error('Script failed:')
  console.error(err)
  process.exit(1)
})