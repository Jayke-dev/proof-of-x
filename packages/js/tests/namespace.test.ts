import { describe, expect, it } from 'vitest'
import { isValidNamespace, validateNamespace } from '../src/namespace.js'

describe('namespace', () => {
  describe('isValidNamespace — accepts', () => {
    it.each([
      'a',
      'tmm-proof',
      'sk-proof',
      'atl-proof',
      'abcdefghij012345', // exactly 16 chars
      '0',
      'a0',
      'a-b',
      '1a2b3c',
    ])('accepts %s', (ns) => {
      expect(isValidNamespace(ns)).toBe(true)
    })
  })

  describe('isValidNamespace — rejects', () => {
    it.each([
      '', // empty
      '-leading', // leading hyphen
      'UPPER', // uppercase
      'Mixed', // mixed case
      'too_long_underscore', // underscore
      'has.dot', // dot
      'has space', // space
      'abcdefghij0123456', // 17 chars — too long
      'has/slash',
      'café', // unicode
    ])('rejects %s', (ns) => {
      expect(isValidNamespace(ns)).toBe(false)
    })
  })

  describe('validateNamespace', () => {
    it('does not throw for valid namespace', () => {
      expect(() => validateNamespace('sk-proof')).not.toThrow()
    })

    it('throws for invalid namespace', () => {
      expect(() => validateNamespace('UPPER')).toThrowError(/Invalid namespace/)
    })

    it('error message includes the offending input', () => {
      expect(() => validateNamespace('-bad')).toThrowError(/"-bad"/)
    })
  })
})
