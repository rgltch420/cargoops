import {
  CallHandler,
  ExecutionContext,
  HttpException,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import {
  ActorType,
  AuditAction,
  AuditStatus,
} from '@logintec/database';
import type {
  Request,
  Response,
} from 'express';
import {
  Observable,
  catchError,
  finalize,
  throwError,
} from 'rxjs';
import { AuditService } from '../../audit/audit.service';
import { RequestContextService } from '../request-context/request-context.service';

@Injectable()
export class HttpAuditInterceptor
  implements NestInterceptor
{
  private readonly logger =
    new Logger(HttpAuditInterceptor.name);

  constructor(
    private readonly audit: AuditService,
    private readonly requestContext: RequestContextService,
  ) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const httpContext = context.switchToHttp();
    const request = httpContext.getRequest<Request>();
    const response = httpContext.getResponse<Response>();

    if (this.shouldSkip(request)) {
      return next.handle();
    }

    const store = this.requestContext.getStore();
    const startedAt = store?.startedAt ?? Date.now();

    let caughtError: unknown;

    return next.handle().pipe(
      catchError((error: unknown) => {
        caughtError = error;

        return throwError(() => error);
      }),
      finalize(() => {
        const durationMs = Date.now() - startedAt;

        const statusCode = this.resolveStatusCode(
          caughtError,
          response.statusCode,
        );

        const correlationId =
          store?.correlationId ??
          this.requestContext.getCorrelationId();

        const auditStatus =
          statusCode >= 400
            ? AuditStatus.FAILED
            : AuditStatus.SUCCESS;

        const errorMessage =
          caughtError === undefined
            ? undefined
            : this.resolveErrorMessage(caughtError);

        this.logger.log(
          `${request.method} ${request.path} ${statusCode} ${durationMs}ms correlationId=${correlationId ?? 'unavailable'}`,
        );

        void this.audit.recordSafely({
          correlationId,
          actorType: ActorType.SYSTEM,
          action: AuditAction.REQUEST,
          entityType: 'HttpRequest',
          entityId: correlationId,
          source: 'api.http',
          status: auditStatus,
          metadata: {
            method: request.method,
            path: request.path,
            route: this.resolveRoute(request),
            controller: context.getClass().name,
            handler: context.getHandler().name,
            statusCode,
            durationMs,
          },
          errorMessage,
        });
      }),
    );
  }

  private shouldSkip(request: Request): boolean {
    return (
      request.path === '/health' ||
      request.path.startsWith('/health/')
    );
  }

  private resolveStatusCode(
    error: unknown,
    fallbackStatusCode: number,
  ): number {
    if (error instanceof HttpException) {
      return error.getStatus();
    }

    if (error !== undefined) {
      return 500;
    }

    return fallbackStatusCode;
  }

  private resolveErrorMessage(
    error: unknown,
  ): string {
    if (error instanceof HttpException) {
      return error.message.slice(0, 500);
    }

    return 'Internal server error';
  }

  private resolveRoute(
    request: Request,
  ): string {
    const routePath = request.route?.path;

    return typeof routePath === 'string'
      ? routePath
      : request.path;
  }
}
