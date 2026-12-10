// 创建连接池
import mysql from 'mysql2/promise';

const pool = mysql.createPool({
  host: 'localhost',
  user: 'root',
  password: '12345678',
  database: 'survey_db',
  port: 3306,
});

export default pool;