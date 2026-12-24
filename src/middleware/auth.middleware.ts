import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import config from "../config/env.js";
import AppError from "../utils/appError.js";
import type { TJwtPayload, TUserRole } from "../types/index.js";

const auth = (...allowedRoles: TUserRole[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      throw new AppError(401, "Unauthorized: No token provided");
    }
    
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.split(" ")[1]
      : authHeader;

    if (!token) {
      throw new AppError(401, "Unauthorized: Invalid token format");
    }

    let decoded: TJwtPayload;
    try {
      decoded = jwt.verify(token, config.jwt_secret as string) as TJwtPayload;
    } catch {
      throw new AppError(401, "Unauthorized: Invalid or expired token");
    }

    req.user = decoded;

    if (allowedRoles.length > 0 && !allowedRoles.includes(decoded.role)) {
      throw new AppError(403, "Forbidden: You do not have permission");
    }

    next();
  };
};

export default auth;