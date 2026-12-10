const http = require('node:http');
const fs = require('node:fs');  // 引入文件模块

// 创建一个HTTP服务器
const server = http.createServer((req, res) => {  // req: 请求对象，res: 响应对象
  // fs.readFile('./avatar.png', (err, data) => {
  //   res.end(data)
  // })

  if (req.url == '/avatar') {
    const data = fs.readFileSync('./avatar.png');
    res.end(data);
  } else if (req.url == '/info') {
    res.writeHead(200, {'Content-Type': 'text/plain;charset=utf-8'});
    const info = fs.readFileSync('./info.txt');
    res.end(info);
  } else {
    res.end('404 Not Found');
  }

  
  
});

// 监听端口3000
server.listen(3000, () => {
  console.log('Server is running on port 3000');
});