// // function A() {
// //   return new Promise((resolve, reject) => {
// //     setTimeout(() => {
// //       console.log('A')
// //       resolve('A')
// //     }, 2000)
// //   })
// // }

// // function B() {
// //   return new Promise((resolve, reject) => {
// //     setTimeout(() => {
// //       console.log('B')
// //       resolve('B')
// //     }, 1000)
// //   })
// // }

// // function C() {
// //   console.log('C');
// // }

// // // A().then(() => {
// // //   B().then(() => {
// // //     C()
// // //   })
// // // })

// // // const res = await Promise.all([A(), B()])
// // // console.log(res);

// // Person.prototype.sayName = function () {
// //   return this.name
// // }
// // Person.sex = '男'
// // function Person(name, age) {
// //   // let obj = {}        // 1
// //   // Person.call(obj)    // 2
// //   this.name = name
// //   this.age = age
// //   // obj.__proto__ = Person.prototype  // 4
// //   // return obj   // 5
// // }
// // let p = new Person('张三', 18)
// // console.log(Person.sex);

// // 函数有二义性


// class Person {
//   static sex = '男'

//   constructor(name, age) {
//     this.name = name
//     this.age = age
//   }

//   static sayName() {
//     return this.name
//   }
// }
// let p = new Person('张三', 18)
// console.log(p.sayName());


let arr = ['a', 'b', 'c']

// for (let i = 0; i < arr.length; i++) {
//   console.log(arr[i]);
// }

for (const item of arr) {
  console.log(item);
}