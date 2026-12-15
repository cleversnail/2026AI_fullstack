import { createClient } from './client.js'

const client = await createClient()

console.log('server 提供的 tools:');
console.log(JSON.stringify(await client.listTools(), null, 2));  // 发现工具
 
const result = await client.callTool({  // 客户端指名调用某个工具函数
  name: 'ListFiles',
  arguments: {
    path: '.'
  }
})

console.log('调用 ListFiles 工具返回的结果:');
console.log(result);


