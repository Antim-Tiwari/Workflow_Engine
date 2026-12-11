export class HttpStepError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = 'HttpStepError';
  }

  get isRetryable(): boolean {
    return this.statusCode >= 500 && this.statusCode <= 599;
  }
}
