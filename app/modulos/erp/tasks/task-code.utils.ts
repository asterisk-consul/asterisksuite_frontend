import type { ShjLanguage } from '@speed-highlight/core'

export const taskCodeLanguages = {
  auto: 'Automático',
  plain: 'Texto plano',
  js: 'JavaScript',
  ts: 'TypeScript',
  sql: 'SQL',
  py: 'Python',
  json: 'JSON',
  html: 'HTML',
  css: 'CSS',
  bash: 'Bash',
  yaml: 'YAML',
  xml: 'XML',
  c: 'C',
  java: 'Java',
  go: 'Go',
  rs: 'Rust',
} as const satisfies Partial<Record<ShjLanguage | 'auto', string>>

export type TaskCodeLanguage = keyof typeof taskCodeLanguages

export function taskCodeLanguage(block: Element): TaskCodeLanguage {
  const code = block.querySelector('code')
  const hint = block.getAttribute('data-language') ?? code?.getAttribute('data-language')
    ?? [block.className, code?.className].join(' ').match(/(?:^|\s)language-([\w-]+)/i)?.[1]
  const candidate = (hint ?? 'auto').toLowerCase()
  const aliases: Record<string, TaskCodeLanguage> = { javascript: 'js', typescript: 'ts', python: 'py', text: 'plain', shell: 'bash', sh: 'bash', yml: 'yaml', rust: 'rs' }
  if (Object.hasOwn(aliases, candidate)) return aliases[candidate]!
  return Object.hasOwn(taskCodeLanguages, candidate) ? candidate as TaskCodeLanguage : 'auto'
}

export function readTaskCode(block: Node): string {
  let result = ''
  let previousWasBlock = false
  for (const child of block.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      if (previousWasBlock) result += '\n'
      result += child.textContent ?? ''
      previousWasBlock = false
      continue
    }
    if (child.nodeType !== Node.ELEMENT_NODE) continue
    const element = child as Element
    if (['SCRIPT', 'STYLE', 'TEMPLATE', 'IFRAME', 'SVG', 'MATH'].includes(element.tagName)) continue
    const isBlock = element.tagName === 'DIV' || element.tagName === 'P'
    if (previousWasBlock || (isBlock && result && !result.endsWith('\n'))) result += '\n'
    const emptyLine = isBlock && element.childNodes.length === 1 && element.firstChild?.nodeName === 'BR'
    result += element.tagName === 'BR' ? '\n' : emptyLine ? '' : readTaskCode(element)
    previousWasBlock = isBlock
  }
  return result.replaceAll('\u00a0', ' ')
}

function detectTaskCode(source: string, detect: (code: string) => ShjLanguage): ShjLanguage {
  if (/^\s*(?:(?:export\s+)?interface\s+\w+\s*\{|(?:const|let|var)\s+\w+\s*:\s*[\w[\]<>]+(?:\s*[=;]))/m.test(source)) return 'ts'
  if (/^\s*(?:select\b[\s\S]*?\bfrom\b|insert\s+into\b|update\s+\S+\s+set\b|delete\s+from\b|create\s+table\b)/i.test(source)) return 'sql'
  const language = detect(source)
  if (language === 'plain' && /^\s*(?:const|let|var)\s+\w+\s*=/m.test(source)) return 'js'
  if (language === 'plain' && /^\s*(?:async\s+)?def\s+\w+\s*\([^)]*\)\s*:/m.test(source)) return 'py'
  return language
}

export async function highlightTaskCode(blocks: HTMLPreElement[]) {
  if (!blocks.length) return
  const [{ tokenize }, { detectLanguage }] = await Promise.all([
    import('@speed-highlight/core'),
    import('@speed-highlight/core/detect'),
  ])
  for (const block of blocks) {
    const code = block.querySelector('code')
    const source = code?.textContent ?? ''
    if (!code || source.length > 10_000) continue
    const configured = taskCodeLanguage(block)
    const detected = configured === 'auto' ? detectTaskCode(source, detectLanguage) : configured
    const language = Object.hasOwn(taskCodeLanguages, detected) ? detected as Exclude<TaskCodeLanguage, 'auto'> : 'plain'
    block.dataset.displayLanguage = taskCodeLanguages[language]
    if (language === 'plain') continue
    const fragment = block.ownerDocument.createDocumentFragment()
    let length = 0
    await tokenize(source, language, (text, token) => {
      length += text.length
      if (!token) {
        fragment.append(text)
        return
      }
      const span = block.ownerDocument.createElement('span')
      span.className = 'task-syntax-' + token
      span.textContent = text
      fragment.append(span)
    })
    if (length === source.length && fragment.textContent === source) code.replaceChildren(fragment)
  }
}
