import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import AppError from "../utils/appError.js";

const isMalformedJsonError = (err: unknown): boolean =>
  err instanceof SyntaxError &&
  "status" in err &&
  err.status === 400 &&
  "type" in err &&
  err.type === "entity.parse.failed";

const getPostgresErrorCode = (err: unknown): string | undefined => {
  if (typeof err !== "object" || err === null || !("code" in err)) {
    return undefined;
  }

  return typeof err.code === "string" ? err.code : undefined;
};

const globalErrorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.errors ? { errors: err.errors } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: "Validation Error",
      errors: err.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
    return;
  }

  if (isMalformedJsonError(err)) {
    res.status(400).json({
      success: false,
      message: "Malformed JSON",
    });
    return;
  }

  switch (getPostgresErrorCode(err)) {
    case "23505":
      res.status(409).json({
        success: false,
        message: "A record with these values already exists",
      });
      return;
    case "22P02":
      res.status(400).json({
        success: false,
        message: "Invalid input format",
      });
      return;
    case "23503":
      res.status(400).json({
        success: false,
        message: "Referenced resource does not exist",
      });
      return;
  }

  console.error(err);
  res.status(500).json({
    success: false,
    message: "Internal server error",
  });
};

export default globalErrorHandler;