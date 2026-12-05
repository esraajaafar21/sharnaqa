
import { describe, it, expect, vi } from 'vitest';
import { Reflector } from '@nestjs/core';

import { RolesGuard } from '../src/common/guards/guards.roles.js';
import { enumRoles } from '../src/common/enums/enumRoles.js';
import { ROLES_KEY } from '../src/common/decoraters/Roles.decorater.js';

describe('RolesGuard', () => {
  const createGuard = (user: { role: string }) => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue([
        enumRoles.PARENT,
      ]),
    };

    const guard = new RolesGuard(reflector as unknown as Reflector);

    const context = {
      getHandler: vi.fn(),
      getClass: vi.fn(),
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    };

    return {
      guard,
      context: context as any,
      reflector,
    };
  };

  it('should allow PARENT role', () => {
    const { guard, context } = createGuard({
      role: enumRoles.PARENT,
    });

    expect(guard.canActivate(context)).toBe(true);
  });

  it('should reject unauthorized role', () => {
    const { guard, context } = createGuard({
      role: 'UNAUTHORIZED',
    });

    expect(guard.canActivate(context)).toBe(false);
  });

  it('should always allow ADMIN role', () => {
    const { guard, context } = createGuard({
      role: enumRoles.ADMIN,
    });

    expect(guard.canActivate(context)).toBe(true);
  });
});
