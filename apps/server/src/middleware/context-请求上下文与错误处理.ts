import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { ERROR_CODES, RiskShieldError, type ApiResponse } from '@riskshield/shared';
import { genId, nowIso } from '../utils/id-标识与哈希工具.js';

declare global {
  namespace Express {
    interface Request {
      requestId: string;
    }
  }
}

export function attachRequestContext(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.headers['x-request-id'];
  req.requestId = typeof incoming === 'string' && incoming.trim() ? incoming.trim() : genId('req');
  res.setHeader('X-Request-Id', req.requestId);
  next();
}

export function ok<T>(req: Request, res: Response, data: T, statusCode = 200): void {
  const payload: ApiResponse<T> = {
    success: true,
    data,
    requestId: req.requestId,
    timestamp: nowIso(),
  };
  res.status(statusCode).json(payload);
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const requestId = req.requestId ?? genId('req');

  if (err instanceof RiskShieldError) {
    const body: ApiResponse<never> = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
      requestId,
      timestamp: nowIso(),
    };
    res.status(err.statusCode).json(body);
    return;
  }

  if (err instanceof ZodError) {
    const body: ApiResponse<never> = {
      success: false,
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: '请求参数校验失败',
        details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
      requestId,
      timestamp: nowIso(),
    };
    res.status(400).json(body);
    return;
  }

  const errObj = err as { type?: string; status?: number } | null;
  if (errObj && typeof errObj === 'object') {
    if (errObj.type === 'entity.too.large') {
      const body: ApiResponse<never> = {
        success: false,
        error: {
          code: ERROR_CODES.PAYLOAD_TOO_LARGE,
          message: '请求体大小超过系统限制 (2MB)',
        },
        requestId,
        timestamp: nowIso(),
      };
      res.status(413).json(body);
      return;
    }
    if (errObj.type === 'entity.parse.failed') {
      const body: ApiResponse<never> = {
        success: false,
        error: {
          code: ERROR_CODES.BAD_REQUEST,
          message: '请求 JSON 格式非法',
        },
        requestId,
        timestamp: nowIso(),
      };
      res.status(400).json(body);
      return;
    }
  }

  const message = err instanceof Error ? err.message : '服务器内部错误';
  const body: ApiResponse<never> = {
    success: false,
    error: {
      code: ERROR_CODES.INTERNAL_ERROR,
      message,
    },
    requestId,
    timestamp: nowIso(),
  };
  res.status(500).json(body);
}
