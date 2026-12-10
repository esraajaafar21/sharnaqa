import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';

import type { Request, Response } from 'express';
import { mapPrismaError } from './prisma-error.js';

@Catch()
export class HttpExceptionFilter
  implements ExceptionFilter
{
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(
    exception: unknown,
    host: ArgumentsHost,
  ): void {
    const context = host.switchToHttp();

    const response =
      context.getResponse<Response>();

    const request =
      context.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();

      const exceptionResponse =
        exception.getResponse();

      if (
        typeof exceptionResponse === 'string'
      ) {
        message = exceptionResponse;
      } else if (
        typeof exceptionResponse === 'object' &&
        exceptionResponse !== null &&
        'message' in exceptionResponse
      ) {
        const exceptionMessage =
          (exceptionResponse as {
            message?: string | string[];
          }).message;

        if (Array.isArray(exceptionMessage)) {
          message = exceptionMessage.join(', ');
        } else if (exceptionMessage) {
          message = exceptionMessage;
        }
      }
    } else {
      const mapped = mapPrismaError(exception);

      if (mapped) {
        status = mapped.status;
        message = mapped.message;
      } else {
        this.logger.error(
          `${request.method} ${request.url} failed`,
          exception instanceof Error
            ? exception.stack
            : String(exception),
        );
      }
    }

    response.status(status).json({
      success: false,
      message,
      data: null,
    });
  }
}
