import { describe, expect, it } from 'vitest'
import { loginEmail, MEMBER_DOMAIN, normalizeUsername, USERNAME_RE, usernameProblem } from './username'

describe('Benutzernamen', () => {
  it('macht aus Namen gültige Benutzernamen', () => {
    expect(normalizeUsername('Anna Müller')).toBe('anna.mueller')
    expect(normalizeUsername('  Jörg  Groß ')).toBe('joerg.gross')
    expect(normalizeUsername('René O’Neill')).toBe('rene.oneill')
    expect(normalizeUsername('..max__!!')).toBe('max')
    expect(normalizeUsername('a'.repeat(40))).toHaveLength(30)
  })
  it('prüft die Regeln wie die Datenbank', () => {
    expect(usernameProblem('ab')).toMatch(/3 Zeichen/)
    expect(usernameProblem('anna.mueller')).toBeNull()
    expect(USERNAME_RE.test('.anna')).toBe(false)
    expect(USERNAME_RE.test('Anna')).toBe(false)
  })
  it('Anmeldefeld: E-Mail bleibt E-Mail, Benutzername wird zur internen Adresse', () => {
    expect(loginEmail(' Admin@Example.org ')).toBe('admin@example.org')
    expect(loginEmail('Anna Müller')).toBe(`anna.mueller@${MEMBER_DOMAIN}`)
    expect(loginEmail('anna.mueller')).toBe(`anna.mueller@${MEMBER_DOMAIN}`)
  })
})
