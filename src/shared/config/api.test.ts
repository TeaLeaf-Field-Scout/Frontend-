import { expect, it } from 'vitest'
import { apiOrigin, identityPaths } from './api'

it('resolves each service independently without imposing a common API version', () => {
  const env = {
    PROD: false,
    VITE_IDENTITY_API_URL: 'http://localhost:3001/api/v1/',
    VITE_CAPTURE_API_URL: 'http://localhost:3002/',
    VITE_REVIEW_API_URL: 'http://localhost:3003',
    VITE_CASES_API_URL: 'http://localhost:3004///',
    VITE_ANALYTICS_API_URL: 'http://localhost:3005',
  }
  const services = ['identity', 'capture', 'review', 'cases', 'analytics'] as const
  services.forEach((service, index) => {
    expect(apiOrigin(service, env)).toBe('http://localhost:' + (3001 + index))
  })
  expect(Object.values(identityPaths).map(path => apiOrigin('identity', env) + path)).toEqual([
    'http://localhost:3001/api/v1/auth/login',
    'http://localhost:3001/api/v1/health',
    'http://localhost:3001/api/v1/health/database',
  ])
})

it.each(['', 'relative', 'ftp://example.org', 'http://example.org:99999', 'https://user@example.org',
  'https://example.org?token', 'https://example.org/#fragment', 'https://example.org/api/v1',
  'http://localhost:3002', 'http://127.0.0.1:3002', 'http://[::1]:3002'])('rejects invalid production origin %s', value => {
  expect(() => apiOrigin('capture', { PROD: true, VITE_CAPTURE_API_URL: value })).toThrow('VITE_CAPTURE_API_URL')
})

it('reports missing settings independently of configured services', () => {
  const env = { PROD: true, VITE_REVIEW_API_URL: 'https://review.example.org/' }
  expect(apiOrigin('review', env)).toBe('https://review.example.org')
  expect(() => apiOrigin('cases', env)).toThrow('VITE_CASES_API_URL')
})
