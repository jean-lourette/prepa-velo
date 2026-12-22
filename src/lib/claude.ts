import type { Donnees } from '../types'
import { CONSIGNES, contexte, SCHEMA, type Operation } from './assistant'

// La clé reste dans ce navigateur : elle n'entre ni dans la base, ni dans les sauvegardes, ni dans le dépôt.
const CLE = 'prepa-cle-claude'
export const lireCle = () => localStorage.getItem(CLE)
export const garderCle = (c: string | null) => (c ? localStorage.setItem(CLE, c) : localStorage.removeItem(CLE))
export interface Tour { role: 'user' | 'assistant'; texte: string }

export async function demander(cle: string, d: Donnees, auj: string, tours: Tour[]): Promise<{ message: string; operations: Operation[] }> {
  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  const client = new Anthropic({ apiKey: cle, dangerouslyAllowBrowser: true, timeout: 90_000, maxRetries: 1 })
  try {
    const r = await client.beta.messages.create({
      model: 'claude-opus-5-6', max_tokens: 16000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system: [{ type: 'text', text: CONSIGNES }, { type: 'text', text: contexte(d, auj), cache_control: { type: 'ephemeral' } }],
      messages: tours.map(t => ({ role: t.role, content: t.texte })),
    })
    if (r.stop_reason === 'refusal') throw new Error("Claude n'a pas pu répondre à cette demande. Reformule-la.")
    const bloc = r.content.findLast(b => b.type === 'text')
    if (r.stop_reason !== 'end_turn' || bloc?.type !== 'text') throw new Error('La réponse est arrivée incomplète. Réessaie.')
    let j: any
    try { j = JSON.parse(bloc.text) } catch { throw new Error('La réponse est illisible. Réessaie.') }
    if (typeof j?.message !== 'string' || !Array.isArray(j.operations)) throw new Error('La réponse est illisible. Réessaie.')
    return j
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error("Ta clé Claude n'est pas acceptée. Vérifie-la ou crées-en une nouvelle.")
    if (e instanceof Anthropic.PermissionDeniedError) throw new Error("Ta clé n'a pas accès à ce modèle. Vérifie ses droits dans la console Claude.")
    if (e instanceof Anthropic.RateLimitError) throw new Error('Trop de demandes ou plafond atteint. Réessaie dans un moment.')
    if (e instanceof Anthropic.BadRequestError) throw new Error(/credit balance/i.test(e.message) ? "Ton compte Claude n'a plus de crédit. Recharge-le dans la console." : `Claude a refusé la demande : ${e.message}`)
    if (e instanceof Anthropic.APIConnectionError) throw new Error("Pas de connexion. L'échange a besoin d'internet, le reste de l'appli non.")
    if (e instanceof Anthropic.APIError) throw new Error('Claude est indisponible pour le moment. Réessaie dans une minute.')
    throw e
  }
}
