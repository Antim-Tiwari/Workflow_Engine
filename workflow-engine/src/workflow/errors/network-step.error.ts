export class NetworkStepError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NetworkStepError';
  }

  get isRetryable(): boolean {
    return true;
  }
}
