import { AppError, toAppError } from '@/lib/errors';

describe('toAppError', () => {
  it('passes AppErrors through unchanged', () => {
    const error = new AppError('PERMISSION_DENIED');
    expect(toAppError(error)).toBe(error);
  });

  it('wraps Errors, keeping the message and cause', () => {
    const cause = new Error('boom');
    const result = toAppError(cause, 'MEDIA_QUERY_FAILED');
    expect(result.code).toBe('MEDIA_QUERY_FAILED');
    expect(result.message).toBe('boom');
    expect(result.cause).toBe(cause);
    expect(result.userMessage).toMatch(/photo library/);
  });

  it('handles non-Error throwables', () => {
    expect(toAppError('nope').message).toBe('nope');
    expect(toAppError({ weird: true }).code).toBe('UNKNOWN');
  });
});
