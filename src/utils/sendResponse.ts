import type { Response } from "express";

type TErrorDetail = {
  field: string;
  message: string;
};

type TResponse<T> = {
  statusCode: number;
  success: boolean;
  message: string;
  data?: T;
  errors?: TErrorDetail[];
};

const sendResponse = <T>(res: Response, payload: TResponse<T>): void => {
  const responseBody: {
    success: boolean;
    message: string;
    data?: T;
    errors?: TErrorDetail[];
  } = {
    success: payload.success,
    message: payload.message,
  };

  if (payload.data !== undefined) {
    responseBody.data = payload.data;
  }

  if (payload.errors !== undefined) {
    responseBody.errors = payload.errors;
  }

  res.status(payload.statusCode).json(responseBody);
};

export default sendResponse;