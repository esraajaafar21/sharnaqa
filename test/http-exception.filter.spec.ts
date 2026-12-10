import { describe, it, expect, vi } from 'vitest';
import { BadRequestException, Logger } from '@nestjs/common';

import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter.js';
import {
  getPrismaErrorCode,
  mapPrismaError,
} from '../src/common/filters/prisma-error.js';

const createHost = () => {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });

  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ method: 'GET', url: '/api/test' }),
    }),
  };

  return { host: host as any, status, json };
};

describe('mapPrismaError', () => {
  it.each([
    ['P2002', 409, 'Already exists'],
    ['P2003', 409, 'Record is in use'],
    ['P2025', 404, 'Not found'],
    ['P2034', 409, 'Please retry'],
  ])('maps %s to %i "%s"', (code, status, message) => {
    expect(mapPrismaError({ code })).toEqual({ status, message });
  });

  it('returns null for unknown Prisma codes', () => {
    expect(mapPrismaError({ code: 'P2000' })).toBeNull();
  });

  it('ignores codes that are not Prisma codes', () => {
    expect(getPrismaErrorCode({ code: 'ECONNREFUSED' })).toBeNull();
    expect(getPrismaErrorCode(new Error('boom'))).toBeNull();
    expect(getPrismaErrorCode(null)).toBeNull();
  });
});

describe('HttpExceptionFilter', () => {
  it('keeps the status and message of HTTP exceptions', () => {
    const { host, status, json } = createHost();

    new HttpExceptionFilter().catch(
      new BadRequestException(['a is wrong', 'b is wrong']),
      host,
    );

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      success: false,
      message: 'a is wrong, b is wrong',
      data: null,
    });
  });

  it('maps a Prisma unique violation to 409', () => {
    const { host, status, json } = createHost();
    const error = Object.assign(new Error('Unique constraint failed'), {
      code: 'P2002',
    });

    new HttpExceptionFilter().catch(error, host);

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith({
      success: false,
      message: 'Already exists',
      data: null,
    });
  });

  it('logs unknown errors and returns 500', () => {
    const { host, status, json } = createHost();
    const logSpy = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    new HttpExceptionFilter().catch(new Error('boom'), host);

    expect(logSpy).toHaveBeenCalledTimes(1);
    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      success: false,
      message: 'Internal server error',
      data: null,
    });

    logSpy.mockRestore();
  });
});
