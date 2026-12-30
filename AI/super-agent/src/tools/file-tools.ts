import { type ToolDefintion } from "./tool-registry.ts"
import { readdirSync, readFileSync, writeFileSync, statSync, existsSync } from 'node:fs'
import { resolve, join, relative } from "node:path"
import fg from 'fast-glob'

export const readFileTool: ToolDefintion = {
  name: 'read_file',
  description: '读取指定路径的文件内容',
  parameters: {
    type: 'object',
    properties: {
      path: { type: 'string', description: '文件路径' },
    },
    required: ['path'],
    additionalProperties: false,   // read_file({path: "./test.txt"})
  },
  isConcurrecySafe: true,
  isReadOnly: true,
  maxResultChars: 50000,   // 生产环境50000+
  execute: async ({ path }: { path: string }) => {
    return readFileSync(resolve(path), 'utf-8')
  },
}

export const writeFileTool: ToolDefintion = {
  name: 'write_file',
  description: '写入内容到指定的文件中',
  parameters: {
    type: 'object',
    properties: {
      path: { type: 'string', description: '文件路径' },
      content: { type: 'string', description: '要写入的内容' },
    },
    required: ['path', 'content'],
    additionalProperties: false
  },
  isConcurrecySafe: false,  // 写入文件时不能并行
  isReadOnly: false,
  execute: async ({ path, content }: { path: string, content: string }) => {
    writeFileSync(resolve(path), content, 'utf-8')
    return `已写入${content.length}个字符到${path}`
  },
}

export const listDirectoryTool: ToolDefintion = {
  name: 'list_directory',
  description: '列出指定目录下的所有文件和子目录',
  parameters: {
    type: 'object',
    properties: {
      path: { type: 'string', description: '目录路径，默认为当前目录' },
    },
    required: [],
    additionalProperties: false
  },
  isConcurrecySafe: true,
  isReadOnly: true,
  execute: async ({ path = '.' }: { path?: string }) => {
    const resolved = resolve(path)
    return readdirSync(resolved).map(name => {
      const stat = statSync(join(resolved, name))  // 获取文件或目录的统计信息
      return `${stat.isDirectory() ? '[DIR]' : '[FILE]'} ${name}`
    }).join('\n')
  }
}

export const editFileTool: ToolDefintion = {
  name: 'edit_file',
  description: '精确替文件中的指定内容，用 old_string 定位要替换的文本，用 new_string 替换它，不是全量覆写，只改你指定的部分',
  parameters: {
    type: 'object',
    properties: {
      path: { type: 'string', description: '文件路径' },
      old_string: { type: 'string', description: '要被替换的文本' },
      new_string: { type: 'string', description: '替换后的新文本' },
    },
    required: ['path', 'old_string', 'new_string'],
    additionalProperties: false
  },
  isConcurrecySafe: false,  // 写入文件时不能并行
  isReadOnly: false,
  execute: async ({ path, old_string, new_string }: { path: string, old_string: string, new_string: string }) => {
    const resolved = resolve(path)  // 解析字符串路径为绝对路径
    if (!existsSync(resolved)) {
      return `文件${path}不存在`
    }

    const content = readFileSync(resolved, 'utf-8')
    const count = content.split(old_string).length - 1

    if (count === 0) {
      return `未找到匹配的内容，请检查 old_string 是否与文件中的文本完全一致（包括空格和换行）`
    }
    if (count > 1) {
      return `找到 ${count} 处匹配，请提供更多上下文让 old_string 唯一`
    }

    const updated = content.replace(old_string, new_string)
    writeFileSync(resolved, updated, 'utf-8')
    return `已替换 ${path} 中的内容（${old_string.length} → ${new_string.length}个字符）`
  }
}

export const globTool: ToolDefintion = {
  name: 'glob',
  description: '按模式搜索文件。支持 * 和 ** 通配符，如"src/**/*.ts" 匹配 src 下的所有 Typescript 文件',
  parameters: {
    type: 'object',
    properties: {
      pattern: { type: 'string', description: '搜索模式，如 "**/*.ts"、"src/*.json"' },
      path: { type: 'string', description: '搜索起始路径，默认为当前目录' },
    },
    required: ['pattern', 'path'],
    additionalProperties: false
  },
  isConcurrecySafe: true,
  isReadOnly: true,
  execute: async ({ pattern, path = '.' }: { pattern: string, path?: string }) => {
    const results = await fg(pattern, {
      cwd: resolve(path),
      ignore: ['node_modules/**', '.git/**'],
      dot: false,
      onlyFiles: true,   // 只返回文件路径，不返回目录路径
      followSymbolicLinks: false,   // 不跟随符号链接
    })
    if (results.length === 0) return `没有找到匹配 ${pattern} 的文件`
    return results.sort().join('\n')
  }
}

export const grepTool: ToolDefintion = {
  name: 'grep',
  description: '在文件中搜索匹配指定模式的内容，返回匹配的行号和内容',
  parameters: {
    type: 'object',
    properties: {
      pattern: { type: 'string', description: '搜索模式（正则表达式）' },
      path: { type: 'string', description: '搜索路径（文件或目录），默认为当前目录' },
    },
    required: ['pattern'],
    additionalProperties: false
  },
  isConcurrecySafe: true,
  isReadOnly: true,
  maxResultChars: 3000,
  execute: async ({ pattern, path = '.' }: { pattern: string, path?: string }) => {
    const baseDir = resolve(path)
    const regex = new RegExp(pattern, 'i')
    const matches: string[] = []
    const SKIP = new Set(['node_modules', '.git', 'dist'])
    const BIN_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.woff', '.woff2', '.ico', '.lock'])

    function searchFile(filePath: string) {
      if (matches.length >= 50) return
      const ext = filePath.slice(filePath.lastIndexOf('.'))  // .ts
      if (BIN_EXT.has(ext)) return

      let content: string
      try { content = readFileSync(filePath, 'utf-8') } catch { return }

      const lines = content.split('\n')
      const rel = relative(baseDir, filePath)  // 相对路径
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i]
        if (regex.test(line)) {
          matches.push(`${rel}:${i + 1}: ${line.trim()}`)  // ['/src/index.ts: 2 : import { grepTool } from "./file-tools.ts"]']
          if (matches.length >= 50) return
        }
      }
    }

    function walk(dir: string) {
      if (matches.length >= 50) return;
      let entries: string[];
      try { entries = readdirSync(dir); } catch { return; }

      for (const name of entries) {
        if (SKIP.has(name)) continue;
        const full = join(dir, name);
        try {
          const stat = statSync(full);
          if (stat.isDirectory()) walk(full);
          else searchFile(full);
        } catch { /* skip */ }
      }
    }

    const stat = statSync(baseDir)  // 读取路径对用的目录统计信息
    if (stat.isFile()) {  // 如果是文件
      searchFile(baseDir)
    } else {
      walk(baseDir)
    }

    if (matches.length === 0) return `没有找到匹配 ${pattern} 的内容`
    const suffix = matches.length >= 50 ? '\n... (结果被截断，共 50+ 条匹配)' : ''
    return matches.join('\n') + suffix
    
  }
}

export const allTools: ToolDefintion[] = [
  readFileTool,
  writeFileTool,
  listDirectoryTool,
  editFileTool,
  globTool,
  grepTool
]