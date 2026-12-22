import { describe, it, expect } from 'vitest'
import fc from 'fast-check'
import { findImageIndexByIdentity, imageIdentityKey, toThumbnailUrl } from '../thumbnailUrl'

describe('toThumbnailUrl', () => {
  it('should return empty string for null, undefined, or empty string', () => {
    expect(toThumbnailUrl(null)).toBe('')
    expect(toThumbnailUrl(undefined)).toBe('')
    expect(toThumbnailUrl('')).toBe('')
  })

  it('converts /view to thumbnail URL while preserving image identity metadata', () => {
    const comfyUrl = 'http://localhost:8188/view?filename=ComfyUI_00001_.png&subfolder=sub&type=output&t=12345'
    const result = toThumbnailUrl(comfyUrl)
    expect(result).toBe('/api/comfy/thumbnail?filename=ComfyUI_00001_.png&subfolder=sub&type=output&size=256&t=12345')
  })

  it('should support custom size parameter', () => {
    const comfyUrl = '/view?filename=test.png&type=temp'
    const result = toThumbnailUrl(comfyUrl, 128)
    expect(result).toBe('/api/comfy/thumbnail?filename=test.png&subfolder=&type=temp&size=128')
  })

  it('should preserve non-ComfyUI snapshot URLs without modification', () => {
    const snapshotUrl = '/api/snapshots/images/thumb_test_123.webp'
    expect(toThumbnailUrl(snapshotUrl)).toBe(snapshotUrl)
  })

  it('should preserve external HTTP URLs not matching /view', () => {
    const externalUrl = 'https://example.com/images/sample.jpg'
    expect(toThumbnailUrl(externalUrl)).toBe(externalUrl)
  })
})

describe('imageIdentityKey', () => {
  const prefix = fc.constantFrom('/view', '/api/comfy/view', 'http://127.0.0.1:8188/view')
  const triple = fc.record({
    filename: fc.string({ minLength: 1 }),
    subfolder: fc.string(),
    type: fc.constantFrom('output', 'temp', 'input'),
  })
  const variant = fc.record({ prefix, t: fc.option(fc.string(), { nil: undefined }) })
  const build = (id: { filename: string; subfolder: string; type: string }, v: { prefix: string; t?: string }) => {
    const params = new URLSearchParams({ filename: id.filename, subfolder: id.subfolder, type: id.type })
    if (v.t !== undefined) params.set('t', v.t)
    return `${v.prefix}?${params.toString()}`
  }

  it('[REQ-440/AC-2] treats /view and /api/comfy/view URLs that differ only by t or host as the same image', () => {
    fc.assert(fc.property(triple, variant, variant, (id, a, b) => {
      expect(imageIdentityKey(build(id, a))).toBe(imageIdentityKey(build(id, b)))
    }))
    fc.assert(fc.property(triple, triple, variant, variant, (x, y, a, b) => {
      fc.pre(x.filename !== y.filename || x.subfolder !== y.subfolder || x.type !== y.type)
      expect(imageIdentityKey(build(x, a))).not.toBe(imageIdentityKey(build(y, b)))
    }))
    for (const value of ['/api/snapshots/images/a.webp', 'blob:x', 'not a url']) {
      expect(imageIdentityKey(value)).toBe(value)
    }
  })
})

describe('findImageIndexByIdentity', () => {
  it('[REQ-440/AC-2] prefers exact match and falls back to identity match', () => {
    const plain = '/api/comfy/view?filename=a.png&subfolder=&type=output'
    const stamped = `${plain}&t=p1`
    expect(findImageIndexByIdentity([plain, stamped], stamped)).toBe(1)
    expect(findImageIndexByIdentity(['x.png', plain], `${plain}&t=other`)).toBe(1)
    expect(findImageIndexByIdentity([plain], null)).toBe(-1)
    expect(findImageIndexByIdentity([plain], undefined)).toBe(-1)
    expect(findImageIndexByIdentity([''], '')).toBe(-1)
    expect(findImageIndexByIdentity([plain], '/api/comfy/view?filename=b.png&type=output')).toBe(-1)
  })
})
