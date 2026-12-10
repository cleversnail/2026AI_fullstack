const Router = require('@koa/router')
const router = new Router()
const fs = require('node:fs')


router.get('/home', (ctx) => {
  const page = fs.readFileSync('./template/home.html', 'utf-8')
  console.log(page);
  
  ctx.body = page
})

router.get('/about', (ctx) => {
  const page = fs.readFileSync('./template/about.html', 'utf-8')
  console.log(page);

  ctx.body = page
})



module.exports = router