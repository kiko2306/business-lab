import { EventEmitter } from 'events';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./logger', () => ({
  default: { error: vi.fn(), info: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}));

import logger from './logger';
import { installProcessHandlers } from './processHandlers';

describe('installProcessHandlers', () => {
  let proc: EventEmitter & { exit: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.clearAllMocks();
    proc = Object.assign(new EventEmitter(), { exit: vi.fn() });
  });

  it('logs an unhandled rejection with its error message and stack', () => {
    installProcessHandlers(proc as unknown as NodeJS.Process);
    const err = new Error('boom');

    proc.emit('unhandledRejection', err, Promise.resolve());

    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledWith('Unhandled promise rejection', {
      error: { message: 'boom', stack: err.stack },
    });
  });

  it('does not exit the process on an unhandled rejection', () => {
    installProcessHandlers(proc as unknown as NodeJS.Process);

    proc.emit('unhandledRejection', new Error('boom'), Promise.resolve());

    expect(proc.exit).not.toHaveBeenCalled();
  });

  it('handles a non-Error rejection reason without throwing', () => {
    installProcessHandlers(proc as unknown as NodeJS.Process);

    proc.emit('unhandledRejection', 'plain string', Promise.resolve());

    expect(logger.error).toHaveBeenCalledWith('Unhandled promise rejection', {
      error: { message: 'plain string', stack: undefined },
    });
    expect(proc.exit).not.toHaveBeenCalled();
  });

  it('does not register an uncaughtException handler (crash-and-restart stays)', () => {
    installProcessHandlers(proc as unknown as NodeJS.Process);

    expect(proc.listenerCount('uncaughtException')).toBe(0);
  });
});
