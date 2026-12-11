import type { TaskRelation } from './tasks.service'

export function taskDescriptionPreview(value: string) {
  return value
    .replace(/<\/(p|li|h[1-6]|blockquote|pre)>|<br\s*\/?\s*>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;|&#0*160;|&#x0*a0;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim()
}

export function taskRelationLabel(relation: TaskRelation) {
  if (relation.relation_type === 'BLOCKS') return relation.direction === 'OUTGOING' ? 'Bloquea' : 'Bloqueada por'
  return relation.relation_type === 'COMPLEMENTS' ? 'Complementa' : 'Relacionada con'
}
