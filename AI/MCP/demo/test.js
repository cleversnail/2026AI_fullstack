// function A() {
//   return new Promise((resolve, reject) => {
//     setTimeout(() => {
//       console.log('A')
//       resolve('yes')
//     }, 1000)
//   })
// }
// function B() {
//   console.log('B');
// }

// A()
// .then((res) => {
//   console.log('A 成功', res)
//   B()
// })
// .catch((err) => {
//   console.log('A 失败', err)
// })

// Foo.prototype.age = function() {
//   return 18
// }
// function Foo() {
//   this.name = 'foo'
// }
// let f = new Foo()
// console.log(f.age);

class Foo {
  constructor() {
    this.name = 'foo'
  }

  get age() {
    return 18
  }
}

let f = new Foo()
console.log(f.age);
