import type { WorkflowMapping } from '../api/types'

/** Collect deduplicated, non-empty candidate input keys in resolution priority order. */
export function collectSeedInputCandidates(
  mapping: Pick<WorkflowMapping, 'input_name' | 'param_name' | 'fallback_param_names'>,
): string[] {
  const raw = [
    typeof mapping.input_name === 'string' ? mapping.input_name.trim() : null,
    mapping.param_name,
    ...(mapping.fallback_param_names ?? []),
  ]
  const candidates: string[] = []
  const seen = new Set<string>()

  for (const candidate of raw) {
    if (typeof candidate !== 'string' || candidate.length === 0 || seen.has(candidate)) continue
    seen.add(candidate)
    candidates.push(candidate)
  }

  return candidates
}

/** Resolve the first explicitly registered seed input present on a workflow node. */
export function resolveSeedInputKey(
  mapping: Pick<WorkflowMapping, 'input_name' | 'param_name' | 'fallback_param_names'>,
  inputs: Record<string, unknown> | null | undefined,
): string | null {
  if (!inputs || typeof inputs !== 'object' || Array.isArray(inputs)) return null

  for (const candidate of collectSeedInputCandidates(mapping)) {
    if (Object.prototype.hasOwnProperty.call(inputs, candidate) && inputs[candidate] !== undefined) {
      return candidate
    }
  }

  return null
}
