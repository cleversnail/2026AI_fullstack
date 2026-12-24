// 泛型
function getFirst<T>(arr: T[]):T {
  return arr[0] as T   // 类型断言
}

getFirst(['a', 'b', 'c'])