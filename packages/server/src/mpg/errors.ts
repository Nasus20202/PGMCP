/** An error reported by the mPG API. Its message is safe to show to the user. */
export class MpgError extends Error {
  override name = 'MpgError';

  /** The HTTP status the API answered with. */
  readonly status: number;
  /** The endpoint that failed, for the log. */
  readonly endpoint: string;

  constructor(status: number, endpoint: string, message: string) {
    super(message);
    this.status = status;
    this.endpoint = endpoint;
  }
}

/** Anything that stopped us from getting a usable answer from mPG (network, redirect, unreadable body). */
export class MpgTransportError extends Error {
  override name = 'MpgTransportError';
}
