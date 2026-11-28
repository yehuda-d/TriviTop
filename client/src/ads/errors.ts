export class AdCancelledError extends Error {
  constructor() {
    super('ad closed before reward');
    this.name = 'AdCancelledError';
  }
}
