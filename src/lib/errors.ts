export type AppErrorCode =
  | 'PERMISSION_DENIED'
  | 'MEDIA_QUERY_FAILED'
  | 'DELETE_FAILED'
  /** A system confirmation is already showing; not a user-facing failure. */
  | 'BUSY'
  | 'NATIVE_UNAVAILABLE'
  /** The AI model files are missing, damaged or can't be loaded. */
  | 'MODEL_UNAVAILABLE'
  | 'MODEL_DOWNLOAD_FAILED'
  | 'INSUFFICIENT_STORAGE'
  | 'CLASSIFY_FAILED'
  | 'UNKNOWN';

const USER_MESSAGES: Record<AppErrorCode, string> = {
  PERMISSION_DENIED: 'Picwise needs access to your photos to continue.',
  MEDIA_QUERY_FAILED: "We couldn't read your photo library. Please try again.",
  DELETE_FAILED: "We couldn't delete those photos. Please try again.",
  BUSY: 'Finish the request that is already open first.',
  NATIVE_UNAVAILABLE: 'This feature is not available on your device.',
  MODEL_UNAVAILABLE:
    "The AI model couldn't be loaded. Try deleting and downloading it again in Settings.",
  MODEL_DOWNLOAD_FAILED:
    "The AI model couldn't be downloaded. Please try again.",
  INSUFFICIENT_STORAGE:
    'Not enough free space for the AI model. Free up about 1 GB and try again.',
  CLASSIFY_FAILED: "We couldn't analyze this photo. Please try again.",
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
