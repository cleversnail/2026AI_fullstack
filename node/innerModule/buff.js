// const { Buffer } = require('node:buffer');  // 引入Buffer类

// const buf = Buffer.from('hello world', 'utf-8');  // 创建一个Buffer对象

// console.log(buf.toString());


const { Blob } = require('node:buffer');  // 引入Blob类

const blob = new Blob(['hello there']);  // 创建一个Blob对象

console.log(blob);