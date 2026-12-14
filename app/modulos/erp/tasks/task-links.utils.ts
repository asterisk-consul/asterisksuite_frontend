import { find } from 'linkifyjs'

export type TaskTextPart = { text: string; href?: string }

export function taskLinkHref(value: string) {
  const href = value.trim()
  if (!/^(https?:\/\/|mailto:)/i.test(href) || /[\s\u0000-\u001f\u007f]/.test(href)) return null
  try {
    const url = new URL(href)
    return url.protocol === 'mailto:' ? (url.pathname ? href : null) : (url.hostname ? href : null)
  } catch {
    return null
  }
}

export function taskLinkInputHref(value: string) {
  const text = value.trim()
  if (!text) return null
  return taskLinkHref(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : 'https://' + text)
}

export function formatNamedTaskLink(href: string, label: string) {
  if (!label || label === href) return href
  const escapedLabel = label.replace(/\s+/g, ' ').trim().replace(/[\\[\]]/g, '\\$&')
  const destination = /[()]/.test(href) ? '<' + href.replaceAll('<', '%3C').replaceAll('>', '%3E') + '>' : href
  return '[' + escapedLabel + '](' + destination + ')'
}

export function splitTaskLinks(value: string): TaskTextPart[] {
  const parts: TaskTextPart[] = []

  function appendPlainText(text: string) {
    let start = 0
    for (const link of find(text, { defaultProtocol: 'https' })) {
      if (!/^(https?:\/\/|mailto:|www\.)/i.test(link.value)) continue
      const href = taskLinkHref(link.href)
      if (!href) continue
      if (link.start > start) parts.push({ text: text.slice(start, link.start) })
      parts.push({ text: link.value, href })
      start = link.end
    }
    if (start < text.length) parts.push({ text: text.slice(start) })
  }

  let start = 0
  const namedLink = /\[((?:\\[\\[\]]|[^\]\\\n])+)\]\((?:<([^<>\s]+)>|((?:https?:\/\/|mailto:)(?:[^\s()]|\([^\s()]*\))+))\)/gi
  for (const match of value.matchAll(namedLink)) {
    const [, label, wrapped, destination] = match
    const href = taskLinkHref(wrapped ?? destination ?? '')
    if (!href || !label) continue
    appendPlainText(value.slice(start, match.index))
    parts.push({ text: label.replace(/\\([\\[\]])/g, '$1'), href })
    start = match.index + match[0].length
  }
  appendPlainText(value.slice(start))
  return parts
}
