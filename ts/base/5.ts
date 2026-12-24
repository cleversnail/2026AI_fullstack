// interface 接口
interface Person {
  name: string
  age: number
  readonly gender: 'male' | 'female'
  girlFriend?: boolean
}

const c: Person = {
  name: '曹老板',
  age: 18,
  gender: 'male',
}

// c.gender = 'female'


function formate(obj: Person) {
  obj.age = obj.age + 1
  // obj.height = 1.88
}
formate(c)
console.log(c);
