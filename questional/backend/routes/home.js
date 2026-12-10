// 问卷调查首页需要的接口
import Router from '@koa/router';
const router = new Router();
import db from '../config/db.js';


router.get('/test', async(ctx) => {
  // 从questions表中找出第一条数据
  const [rows] = await db.query('SELECT * FROM questions LIMIT 1')
  ctx.body = rows[0];
})

router.get('/home', async(ctx) => {  // 定义首页接口
  // 查询questions表中有多少条数据
  const [rows] = await db.query('SELECT COUNT(*) AS total FROM questions')
  console.log(rows);
  
  ctx.body = {
    total: rows[0].total,
    question_list_count: 5 
  }
})

export default router;
