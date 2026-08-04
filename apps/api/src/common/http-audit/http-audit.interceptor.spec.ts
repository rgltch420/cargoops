import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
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
  lastValueFrom,
  of,
  throwError,
} from 'rxjs';
import { AuditService } from '../../audit/audit.service';
import { RequestContextService } from '../request-context/request-context.service';
import { HttpAuditInterceptor } from './http-audit.interceptor';

class AppControllerStub {}

function getHelloHandler(): void {}

describe('HttpAuditInterceptor', () => {
  const correlationId =
    '33333333-3333-4333-8333-333333333333';

  const recordSafely = jest.fn();

  const request = {
    method: 'GET',
    originalUrl: '/?token=should-not-be-stored',
    path: '/',
    route: {
      path: '/',
    },
  } as unknown as Request;

  const response = {
    statusCode: 200,
  } as Response;

  const audit = {
    recordSafely,
  } as unknown as AuditService;

  const requestContext = {
    getStore: jest.fn(() => ({
      correlationId,
      method: request.method,
      path: request.path,
      startedAt: Date.now(),
    })),
    getCorrelationId: jest.fn(() => correlationId),
  } as unknown as RequestContextService;

  const context = {
    getType: () => 'http',
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
    getClass: () => AppControllerStub,
    getHandler: () => getHelloHandler,
  } as unknown as ExecutionContext;

  const interceptor = new HttpAuditInterceptor(
    audit,
    requestContext,
  );

  beforeEach(() => {
    jest.clearAllMocks();

    Object.assign(request, {
      method: 'GET',
      originalUrl: '/?token=should-not-be-stored',
      path: '/',
      route: {
        path: '/',
      },
    });

    response.statusCode = 200;
    recordSafely.mockResolvedValue('50');
  });

  it('records a successful request without query parameters', async () => {
    const next = {
      handle: () => of({
        status: 'ok',
      }),
    } as CallHandler;

    await lastValueFrom(
      interceptor.intercept(context, next),
    );

    expect(recordSafely).toHaveBeenCalledWith(
      expect.objectContaining({
        correlationId,
        actorType: ActorType.SYSTEM,
        action: AuditAction.REQUEST,
        status: AuditStatus.SUCCESS,
        metadata: expect.objectContaining({
          method: 'GET',
          path: '/',
          route: '/',
          statusCode: 200,
          durationMs: expect.any(Number),
        }),
      }),
    );

    expect(
      JSON.stringify(
        recordSafely.mock.calls[0][0],
      ),
    ).not.toContain('should-not-be-stored');
  });

  it('records a failed HTTP request', async () => {
    Object.assign(request, {
      originalUrl:
        '/shipments/1191?token=secret',
      path: '/shipments/1191',
      route: {
        path: '/shipments/:id',
      },
    });

    const next = {
      handle: () =>
        throwError(
          () =>
            new BadRequestException(
              'Invalid request',
            ),
        ),
    } as CallHandler;

    await expect(
      lastValueFrom(
        interceptor.intercept(context, next),
      ),
    ).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(recordSafely).toHaveBeenCalledWith(
      expect.objectContaining({
        status: AuditStatus.FAILED,
        errorMessage: 'Invalid request',
        metadata: expect.objectContaining({
          path: '/shipments/1191',
          route: '/shipments/:id',
          statusCode: 400,
        }),
      }),
    );
  });

  it('does not persist health checks', async () => {
    Object.assign(request, {
      originalUrl: '/health/live',
      path: '/health/live',
      route: {
        path: '/health/live',
      },
    });

    const next = {
      handle: () => of({
        status: 'ok',
      }),
    } as CallHandler;

    await lastValueFrom(
      interceptor.intercept(context, next),
    );

    expect(recordSafely).not.toHaveBeenCalled();
  });
});
