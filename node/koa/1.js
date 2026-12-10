// const http = require('http')

// // 创建一个http服务器
// const server = http.createServer((req, res) => {
//   if (req.url === '/login') {
//     // 获取前端传递的用户名和密码
//     // 取数据库中检验账号密码
//     // 返回登录成功
    
//   } else if (req.url === '/home') {
//     // 检验当前的请求权限是否合法
//     // 去数据中取数据
//     // 返回数据给前端

//   } else if (req.url === '/userInfo') {
//     // 检验当前的请求权限是否合法
//     // 去数据库中获取用户信息，涉及到多个表的关联查询
//     // 拼接用户信息
//     // 返回用户信息给前端
//   }

// })


// server.listen(3000)



{
  request: {
    method: 'GET',
    url: '/favicon.ico',
    header: {
      host: 'localhost:3000',
      connection: 'keep-alive',
      'sec-ch-ua-platform': '"macOS"',
      'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',
      'sec-ch-ua': '"Chromium";v="158", "Not.A/Brand";v="24", "Google Chrome";v="158"',
      'sec-ch-ua-mobile': '?0',
      accept: 'image/jxl,image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
      'sec-fetch-site': 'same-origin',
      'sec-fetch-mode': 'no-cors',
      'sec-fetch-dest': 'image',
      referer: 'http://localhost:3000/',
      'accept-encoding': 'gzip, deflate, br, zstd',
      'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8,pt;q=0.7,zh-TW;q=0.6'
    }
  },
  response: {
    status: 404,
    message: 'Not Found',
    header: [Object: null prototype] {}
  },
  app: { subdomainOffset: 2, proxy: false, env: 'development' },
  originalUrl: '/favicon.ico',
  req: '<original node req>',
  res: '<original node res>',
  socket: '<original node socket>'
}
