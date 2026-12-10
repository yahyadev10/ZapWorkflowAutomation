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
  const payloadTooLarge =
    typeof error === 'object' &&
    error !== null &&
    'type' in error &&
    error.type === 'entity.too.large';

  let statusCode = 500;
  let message = 'Internal server error';

  if (error instanceof AppError) {
    statusCode = error.statusCode;
    message = error.message;
  } else if (invalidJsonBody) {
    statusCode = 400;
    message = 'Invalid JSON body';
  } else if (payloadTooLarge) {
    statusCode = 413;
    message = 'Payload too large';
  }

  if (statusCode >= 500) {
    console.error(`Request failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }

  response.status(statusCode).json({ error: message });
};
