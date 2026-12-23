import { errorHandler as sharedErrorHandler, type ErrorKinds, type Logger } from '@mcp-commons/worker';

import { ApiNotAllowedError } from '../api-policy.ts';
import { MpgError, MpgTransportError } from '../mpg/errors.ts';

export { HttpError, jsonError } from '@mcp-commons/worker';

/** How the shared error handler recognises mPG's errors, so it answers with the right status. */
const kinds: ErrorKinds = {
  isApiError: (error) => error instanceof MpgError,
  isTransportError: (error) => error instanceof MpgTransportError,
  isNotAllowedError: (error) => error instanceof ApiNotAllowedError,
};

/** Turns thrown errors into JSON error responses; unexpected ones are logged and reported opaquely. */
export const errorHandler = (logger: Logger) => sharedErrorHandler(logger, kinds);
