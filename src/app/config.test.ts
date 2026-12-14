/**
 * Tests for src/app/config.ts
 *
 * vi.stubEnv() replaces import.meta.env values for the current test.
 * This works because getApiUrl() reads the env on every call instead of
 * caching it when the module first loads.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { getApiUrl, ConfigError } from './config';

describe('getApiUrl', () => {
  afterEach(() => {
    // Put back the default from src/test/setup.ts for the next test
    vi.stubEnv('VITE_API_URL', 'https://test-api.example.com');
  });

  it('returns the configured URL', () => {
    vi.stubEnv('VITE_API_URL', 'https://api.example.com/common-era');
    expect(getApiUrl()).toBe('https://api.example.com/common-era');
  });

  it('strips trailing slashes so paths can be appended safely', () => {
    vi.stubEnv('VITE_API_URL', 'https://api.example.com/common-era//');
    expect(getApiUrl()).toBe('https://api.example.com/common-era');
  });

  it('throws ConfigError when the variable is missing', () => {
    vi.stubEnv('VITE_API_URL', undefined);
    expect(() => getApiUrl()).toThrow(ConfigError);
  });

  it('throws ConfigError when the variable is blank', () => {
    vi.stubEnv('VITE_API_URL', '   ');
    expect(() => getApiUrl()).toThrow(/VITE_API_URL is not set/);
  });
});
