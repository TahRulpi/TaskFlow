import { describe, expect, it } from 'vitest';
import { publicUrl } from '../src/url.js';

describe('publicUrl', () => {
  it('keeps full URLs', () => {
    expect(publicUrl('http://analytics:8000')).toBe('http://analytics:8000');
    expect(publicUrl('https://a.example.com/')).toBe('https://a.example.com');
  });
  it('adds https to a public host', () => {
    expect(publicUrl('taskflow-web.onrender.com')).toBe('https://taskflow-web.onrender.com');
  });
  it('maps a Render private service name to its public address', () => {
    expect(publicUrl('taskflow-api-k3a2')).toBe('https://taskflow-api-k3a2.onrender.com');
  });
});
