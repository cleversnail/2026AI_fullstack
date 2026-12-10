// 答题页面需要的接口
import Router from '@koa/router';
const router = new Router();
import db from '../config/db.js';

// 1. 先到数据库表 questions 随机获取一道题， 
// 同时拿着这道题的id到 options 表中获取跟这道题相关的选项，返回给前端
router.get('/question', async(ctx) => {
  // 从questions表中找出一条随机数据
  const [rows] = await db.query('SELECT * FROM questions ORDER BY RAND() LIMIT 1')
  const data = rows[0]
  const [optionsRows] = await db.query('SELECT * FROM options WHERE question_id = ?', [data.id])
  data.options = optionsRows
  ctx.body = data;
})



// 2. 当前端点击下一题时，
// 将当前前端回答的题的答案提交到数据库表 response_answers 中，并记录是否回答正确
// 需要到数据库表 questions 中随机获取下一道题，但是不能重复获取已经回答过的题
// 同时到 options 表中获取跟这道题相关的选项，返回给前端
router.get('/answer', async(ctx) => {
  // 从ctx.query中获取answer
  const answer = ctx.query.answer
  // 先去options表中根据answer确定用户的回答隶属于哪一道题
  const [optionRows] = await db.query('SELECT * FROM options WHERE id = ?', [answer])
  console.log(optionRows);
  // 将用户的回答记录在response_answers表中
  const isCorrect = optionRows[0].is_correct
  const [result] = await db.query('INSERT INTO response_answers (question_id, is_correct) VALUES (?, ?)', [optionRows[0].question_id, isCorrect])
  console.log(result);
  if (result.affectedRows > 0) {
    ctx.body = {
      code: 200,
      msg: '回答成功'
    }
  } else {
    ctx.body = {
      code: 500,
      msg: '回答失败'
    }
  }
})


// 3. 当前端提交完了所有题的答案时，根据 response_answers 表中的数据，计算出用户回答的得分
// 并将得分返回给前端


export default router;