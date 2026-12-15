// 工具函数(辅助函数)
import ollama from 'ollama'

function splitText(text, chunkSize = 300, overlap = 50) {
  const chunks = [];
  let i = 0
  while (i < text.length) {
    const chunk = text.slice(i, i + chunkSize)  // 750 1050
    i += chunkSize - overlap   // 750
    chunks.push(chunk)
  }
  return chunks
}

function getEmbedding(text) {
  return ollama.embeddings({
    model: 'nomic-embed-text',
    prompt: text
  })
}

export async function getEmbeddings(text) {
  // 对文本进行切割
  const chunks = splitText(text)  // ['xxx', 'yyy', 'zzz']
  const embeddings = await Promise.all(chunks.map((chunk) => getEmbedding(chunk)))
  // console.log(embeddings);
  return embeddings.map((embedding, index) => ({
    vector: embedding.embedding,
    metadata: { text: chunks[index] }
  }))

  // [
  //   {
  //     vector: [
  //        0.37471580505371094,   0.49782684445381165,   -4.059045314788818,
  //        -0.33150413632392883,   0.32779189944267273,  0.05401631444692612,
  //       0.2870660722255707,   -1.3586950302124023, -0.37498152256011963,
  //      0.8282275795936584,   -0.4462010860443115,   1.0128564834594727,...
  //   ]
  //     metadata: { text: chunks[index] }
  //   },
  //   {
  //     vector: embedding.embedding,
  //     metadata: { text: chunks[index] }
  //   }
  // ]

}

export async function getVector(text) {
  return (await getEmbedding(text)).embedding
}

