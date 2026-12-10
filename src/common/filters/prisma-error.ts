import { HttpStatus } from '@nestjs/common';

export interface MappedError {
  status: number;
  message: string;
}

const PRISMA_ERROR_MAP: Record<string, MappedError> = {
  P2002: { status: HttpStatus.CONFLICT, message: 'Already exists' },
  P2003: { status: HttpStatus.CONFLICT, message: 'Record is in use' },
  P2025: { status: HttpStatus.NOT_FOUND, message: 'Not found' },
  P2034: { status: HttpStatus.CONFLICT, message: 'Please retry' },
};

// Reads the Prisma error code without importing the generated client,
// so the filter also works for errors thrown inside interactive transactions.
export function getPrismaErrorCode(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return null;
  }

  const code = (error as { code: unknown }).code;

  return typeof code === 'string' && /^P\d{4}$/.test(code) ? code : null;
}

export function mapPrismaError(error: unknown): MappedError | null {
  const code = getPrismaErrorCode(error);

  return code ? (PRISMA_ERROR_MAP[code] ?? null) : null;
}
