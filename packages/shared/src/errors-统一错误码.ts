export const ERROR_CODES = {
  BAD_REQUEST: 'RS_4000',
  VALIDATION_ERROR: 'RS_4001',
  UNAUTHORIZED: 'RS_4010',
  INVALID_API_KEY: 'RS_4011',
  FORBIDDEN: 'RS_4030',
  NOT_FOUND: 'RS_4040',
  CONFLICT: 'RS_4090',
  PAYLOAD_TOO_LARGE: 'RS_4130',
  RATE_LIMITED: 'RS_4290',
  UPSTREAM_ERROR: 'RS_5020',
  INTERNAL_ERROR: 'RS_5000',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[number extends never ? keyof typeof ERROR_CODES : keyof typeof ERROR_CODES];

export class RiskShieldError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'RiskShieldError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}
