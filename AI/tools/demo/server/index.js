import express from 'express'
const app = express()
import cors from 'cors'
import axios from 'axios'
import { DirFiles } from './tools.js'

// 跨域
app.use(cors())

app.use(express.json())  // 解析post请求体为 JSON 格式

app.post('/chat', async (req, res) => {
  // 获取前端传过来的参数
  const { question } = req.body
  // 将任务传给模型
  const messages = [
    { role: 'system', content: '你是一个AI助手，如果有需要，你可以调用DirFiles工具来查找当前目录下的文件和文件夹' },
    { role: 'user', content: question }
  ]

  const response = await axios.post('http://localhost:11434/api/chat', {
    headers: {
      'Content-Type': 'application/json'
    },
    model: 'qwen3.5:0.8b',
    messages,
    stream: false,
    tools: [
      {
        type: 'function',
        function: {
          name: 'DirFiles',
          description: '列出当前目录下的文件和文件夹',
          parameters: {}  // 描述这个工具函数中的参数长什么样，干什么用的
        }
      }
    ]
  })

  // console.log(response.data.message.tool_calls[0].function.name);
  const reply = response.data.message.thinking  // 模型思考的内容

  if (response.data.message.tool_calls && 
    response.data.message.tool_calls.length > 0) {  // 模型有没有说它要调用工具
    const toolCall = response.data.message.tool_calls[0].function.name
    if (toolCall === 'DirFiles') {
      await DirFiles(res, messages)

      const result = await axios.post('http://localhost:11434/api/chat', {
        headers: {
          'Content-Type': 'application/json'
        },
        model: 'qwen3.5:0.8b',
        messages,
        stream: false
      })
      // console.log(result.data.message.content);
      
      res.json({
        reply: reply,  // 模型第一次思考的内容
        msg: result.data.message.content
      })
    }
    return
  }

  // 模型没有调用工具，直接返回结果
  res.json({
    reply: reply,  // 模型第一次思考的内容
    msg: response.data.message.content  // 模型第一次返回的内容
  })

})



app.listen(3000, () => {
  console.log('server is running on port 3000')
})