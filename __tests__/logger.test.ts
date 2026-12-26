import { logger, MAX_LOG_ENTRIES } from '@/lib/logger';

describe('logger', () => {
  beforeEach(() => {
    logger.clear();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'info').mockImplementation(() => {});
  });

  afterEach(() => jest.restoreAllMocks());

  it('persists only warn and error entries', () => {
    logger.debug('d');
    logger.info('i');
    logger.warn('w');
    logger.error('e');
    expect(logger.entries().map(e => e.level)).toEqual(['warn', 'error']);
  });

  it('serialises Error context', () => {
    logger.error('failed', { error: new Error('boom') });
    const [entry] = logger.entries();
    expect(entry?.context?.error).toMatchObject({ message: 'boom' });
  });

  it('keeps a bounded ring buffer (newest kept)', () => {
    for (let i = 0; i < MAX_LOG_ENTRIES + 25; i++) {
      logger.warn(`entry ${i}`);
    }
    const entries = logger.entries();
    expect(entries).toHaveLength(MAX_LOG_ENTRIES);
    expect(entries.at(-1)?.message).toBe(`entry ${MAX_LOG_ENTRIES + 24}`);
  });
});
