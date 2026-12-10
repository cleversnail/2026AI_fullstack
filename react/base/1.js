let arr = [1, 2, 3, 4, 5]

let newArr = arr.map((item, index, array) => {
  return item * 10
})

console.log(newArr);
