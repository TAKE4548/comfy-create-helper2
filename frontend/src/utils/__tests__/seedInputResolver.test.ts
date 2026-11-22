// @vitest-environment node
import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import type { WorkflowMapping } from '../../api/types'
import { resolveSeedInputKey } from '../seedInputResolver'

const mapping = (overrides: Partial<WorkflowMapping> = {}): Pick<WorkflowMapping, 'param_name' | 'fallback_param_names'> => ({
  param_name: 'seed',
  ...overrides,
})

describe('resolveSeedInputKey', () => {
  it('prefers primary when primary and fallback inputs both exist', () => {
    expect(resolveSeedInputKey(mapping({ fallback_param_names: ['noise_seed'] }), { seed: 0, noise_seed: 2 })).toBe('seed')
  })

  it('uses fallback registration order', () => {
    expect(resolveSeedInputKey(mapping({ fallback_param_names: ['noise_seed', 'value'] }), { value: 3, noise_seed: 4 })).toBe('noise_seed')
  })

  it('ignores duplicate, empty, and non-string candidates', () => {
    expect(resolveSeedInputKey(mapping({ param_name: '', fallback_param_names: ['', 1 as unknown as string, 'noise_seed', 'noise_seed'] }), { noise_seed: 1 })).toBe('noise_seed')
  })

  it('accepts zero and null as present values', () => {
    expect(resolveSeedInputKey(mapping(), { seed: 0 })).toBe('seed')
    expect(resolveSeedInputKey(mapping(), { seed: null })).toBe('seed')
  })

  it('does not infer unregistered keys such as value or noise_seed', () => {
    expect(resolveSeedInputKey(mapping({ param_name: 'custom' }), { value: 1, noise_seed: 2 })).toBeNull()
  })

  it('skips registered keys whose value is undefined', () => {
    expect(resolveSeedInputKey(mapping({ fallback_param_names: ['noise_seed'] }), { seed: undefined, noise_seed: 4 })).toBe('noise_seed')
  })

  it('handles missing inputs and null fallback registrations', () => {
    expect(resolveSeedInputKey(mapping(), undefined)).toBeNull()
    expect(resolveSeedInputKey(mapping({ fallback_param_names: null }), {})).toBeNull()
  })

  it('does not resolve inherited properties', () => {
    const inputs = Object.create({ seed: 7 }) as Record<string, unknown>
    expect(resolveSeedInputKey(mapping(), inputs)).toBeNull()
  })

  it('returns the primary key even when its value is an array', () => {
    expect(resolveSeedInputKey(mapping({ fallback_param_names: ['noise_seed'] }), { seed: ['1', '2'], noise_seed: 4 })).toBe('seed')
  })

  it('[REQ-438/AC-1] falls back from missing input_name to existing fallback_param_names (SamplerCustom)', () => {
    expect(
      resolveSeedInputKey(
        mapping({ input_name: 'seed', param_name: 'seed', fallback_param_names: ['noise_seed'] }),
        { noise_seed: 123 },
      ),
    ).toBe('noise_seed')
  })

  it('[REQ-438/AC-1] prioritizes trimmed input_name when present on inputs and keeps wired input_name', () => {
    expect(
      resolveSeedInputKey(
        mapping({ input_name: ' noise_seed ', param_name: 'seed', fallback_param_names: ['value'] }),
        { seed: 1, noise_seed: 2, value: 3 },
      ),
    ).toBe('noise_seed')
    expect(
      resolveSeedInputKey(
        mapping({ input_name: 'seed', param_name: 'seed', fallback_param_names: ['noise_seed'] }),
        { seed: ['3', 0], noise_seed: 123 },
      ),
    ).toBe('seed')
  })

  it('[REQ-438/AC-1] rejects prototype-inherited properties and invalid inputs even when input_name is set', () => {
    const inherited = Object.create({ seed: 7, noise_seed: 8 }) as Record<string, unknown>
    expect(
      resolveSeedInputKey(
        mapping({ input_name: 'seed', param_name: 'seed', fallback_param_names: ['noise_seed'] }),
        inherited,
      ),
    ).toBeNull()
    expect(resolveSeedInputKey(mapping({ input_name: 'seed' }), null)).toBeNull()
    expect(resolveSeedInputKey(mapping({ input_name: 'seed' }), [] as unknown as Record<string, unknown>)).toBeNull()
    expect(resolveSeedInputKey(mapping({ input_name: 'seed' }), 'not-an-object' as unknown as Record<string, unknown>)).toBeNull()
  })

  it('[REQ-438/AC-1][PBT] always resolves the first own non-undefined candidate across arbitrary input spaces', () => {
    const keyArb = fc.oneof(
      fc.constantFrom('seed', 'noise_seed', 'value', 'custom_seed', ' ', ' seed '),
      fc.string({ maxLength: 12 }),
    )
    const valueArb = fc.oneof(
      fc.constant(undefined),
      fc.constant(null),
      fc.integer({ min: 0, max: 100000 }),
      fc.constant(['3', 0]),
    )
    fc.assert(
      fc.property(
        fc.option(keyArb, { nil: undefined }),
        fc.option(keyArb, { nil: null }),
        fc.option(fc.array(keyArb, { maxLength: 4 }), { nil: null }),
        fc.dictionary(fc.constantFrom('seed', 'noise_seed', 'value', 'custom_seed', 'other'), valueArb),
        fc.boolean(),
        (inputName, paramName, fallbacks, ownDict, withProto) => {
          const inputs: Record<string, unknown> = withProto
            ? Object.assign(Object.create({ seed: 99, noise_seed: 88, value: 77 }), ownDict)
            : { ...ownDict }
          const m = { input_name: inputName, param_name: paramName, fallback_param_names: fallbacks }
          const resolved = resolveSeedInputKey(m, inputs)

          const rawCandidates = [
            typeof inputName === 'string' ? inputName.trim() : null,
            paramName,
            ...(fallbacks ?? []),
          ]
          const seen = new Set<string>()
          let expected: string | null = null
          for (const c of rawCandidates) {
            if (typeof c !== 'string' || c.length === 0 || seen.has(c)) continue
            seen.add(c)
            if (Object.prototype.hasOwnProperty.call(inputs, c) && inputs[c] !== undefined) {
              expected = c
              break
            }
          }
          expect(resolved).toBe(expected)
          if (resolved !== null) {
            expect(Object.prototype.hasOwnProperty.call(inputs, resolved)).toBe(true)
            expect(inputs[resolved]).not.toBeUndefined()
          }
          return true
        },
      ),
      { numRuns: 100 },
    )
  })
})
