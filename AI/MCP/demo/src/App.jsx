import { useState } from 'react'

function App() {
  const [input, setInput] = useState('你好，帮我列出../src目录下的文件')
  const [result, setResult] = useState('')

  const send = async() => {
    setResult('思考中...')

    const response = await fetch('http://localhost:3000/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        msg: input,
      })
    })
    const data = await response.json()
    console.log(data);
    // 把模型的回复显示在界面上
    setResult(data.msg)
  }

  return (
    <div className="app">

      <div>
        <input type="text" defaultValue={input} onChange={(e) => setInput(e.target.value)} />
        <button onClick={send}>发送</button>
      </div>

      <div className="output">{result}</div>
    </div>
  )
}

export default App