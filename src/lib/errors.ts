export type AppErrorCode =
  | 'PERMISSION_DENIED'
  | 'MEDIA_QUERY_FAILED'
  | 'DELETE_FAILED'
  /** A system confirmation is already showing; not a user-facing failure. */
  | 'BUSY'
  | 'NATIVE_UNAVAILABLE'
  | 'UNKNOWN';

const USER_MESSAGES: Record<AppErrorCode, string> = {
  PERMISSION_DENIED: 'Picwise needs access to your photos to continue.',
  MEDIA_QUERY_FAILED: "We couldn't read your photo library. Please try again.",
  DELETE_FAILED: "We couldn't delete those photos. Please try again.",
  BUSY: 'Finish the request that is already open first.',
  NATIVE_UNAVAILABLE: 'This feature is not available on your device.',
  // Shown under a "Something went wrong" title, so it must not repeat it.
  UNKNOWN: 'Picwise ran into an unexpected problem.',
};

/**
 * The only error type that crosses feature boundaries. `code` is for logic,
 * `userMessage` is safe to show in UI, `cause` keeps the original for logs.
 */
export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly userMessage: string;
  override readonly cause?: unknown;

  constructor(
    code: AppErrorCode,
    options: { message?: string; userMessage?: string; cause?: unknown } = {},
  ) {
    super(options.message ?? code);
    this.name = 'AppError';
    this.code = code;
    this.userMessage = options.userMessage ?? USER_MESSAGES[code];
    this.cause = options.cause;
  }
}

/** Normalises anything thrown (Error, string, native rejection, …) into an AppError. */
export function toAppError(
  error: unknown,
  fallback: AppErrorCode = 'UNKNOWN',
): AppError {
  if (error instanceof AppError) {
    return error;
  }
  if (error instanceof Error) {
    return new AppError(fallback, { message: error.message, cause: error });
  }
  return new AppError(fallback, {
    message: typeof error === 'string' ? error : 'Non-Error value thrown',
    cause: error,
  });
}
