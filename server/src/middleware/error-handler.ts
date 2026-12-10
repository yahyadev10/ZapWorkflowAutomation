import { ErrorRequestHandler } from 'express';

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
  const invalidJsonBody =
    typeof error === 'object' &&
    error !== null &&
    'type' in error &&
    error.type === 'entity.parse.failed';
  const statusCode = invalidJsonBody ? 400 : error instanceof AppError ? error.statusCode : 500;
  const message = invalidJsonBody
    ? 'Invalid JSON body'
    : error instanceof AppError
      ? error.message
      : 'Internal server error';

  if (statusCode >= 500) {
    console.error(`Request failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }

  response.status(statusCode).json({ error: message });
};
