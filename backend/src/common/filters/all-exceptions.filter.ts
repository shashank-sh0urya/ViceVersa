import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { StructuredLoggerService } from '../logger/structured-logger.service';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly logger: StructuredLoggerService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let code = 'INTERNAL_ERROR';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (typeof body === 'object' && body !== null) {
        const obj = body as Record<string, unknown>;
        message = (obj.message as string | string[]) || exception.message;
        code = String(obj.error || HttpStatus[status] || 'HTTP_ERROR');
      }
    } else if (exception instanceof Error) {
      this.logger.error(exception.message, exception.stack, 'UnhandledException');
    }

    const traceId = String(req.headers['x-request-id'] || req.headers['x-cloud-trace-context'] || '');

    res.status(status).json({
      statusCode: status,
      errorCode: code,
      message,
      path: req.url,
      traceId: traceId || undefined,
      timestamp: new Date().toISOString(),
    });
  }
}
