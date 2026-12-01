import logger from './logger';

/**
 * Logs unhandled promise rejections and keeps the process running.
 *
 * Deliberately not exiting: a rejected promise in a background sweeper must
 * not take the dashboard down with it. uncaughtException is left alone on
 * purpose — a synchronous throw leaves the process in an unknown state, so it
 * still crashes and lets Docker restart it.
 */
export function installProcessHandlers(proc: NodeJS.Process = process): void {
  proc.on('unhandledRejection', (reason: unknown) => {
    const error = reason instanceof Error ? reason : undefined;
    logger.error('Unhandled promise rejection', {
      error: {
        message: error ? error.message : String(reason),
        stack: error?.stack,
      },
    });
  });
}
