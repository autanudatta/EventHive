import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import AppError from "../../utils/appError.js";
import { pool } from "../../config/db.js";
import config from "../../config/env.js";
import type { TSignupPayload, TLoginPayload } from "../../types/index.js";

const isPlainObject = (value: unknown): boolean =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

const parseEmail = (email: unknown): string => {
  if (!isText(email)) {
    throw new AppError(400, "Valid email is required");
  }
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new AppError(400, "Invalid email format");
  }
  return normalized;
};

const signup = async (payload: TSignupPayload) => {
  if (!isPlainObject(payload)) {
    throw new AppError(400, "Request body must be an object");
  }

  const { name, email, password, role = "attendee" } = payload;

  if (!isText(name) || typeof password !== "string" || password.length === 0) {
    throw new AppError(400, "Name, email, and password are required");
  }

  const normalizedEmail = parseEmail(email);

  if (role !== "attendee" && role !== "organizer") {
    throw new AppError(400, "Role must be either attendee or organizer");
  }

  const existing = await pool.query(
    "SELECT id FROM users WHERE LOWER(email) = $1",
    [normalizedEmail]
  );
  if (existing.rows.length > 0) {
    throw new AppError(409, "Email already registered");
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  const result = await pool.query(
    `INSERT INTO users (name, email, password, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, email, role, created_at, updated_at`,
    [name.trim(), normalizedEmail, hashedPassword, role]
  );

  return result.rows[0];
};

const login = async (payload: TLoginPayload) => {
  if (!isPlainObject(payload)) {
    throw new AppError(400, "Request body must be an object");
  }

  const { email, password } = payload;

  if (typeof password !== "string" || password.length === 0) {
    throw new AppError(400, "Email and password are required");
  }

  const normalizedEmail = parseEmail(email);

  const result = await pool.query(
    "SELECT id, name, email, password, role FROM users WHERE LOWER(email) = $1",
    [normalizedEmail]
  );
  const user = result.rows[0];

  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw new AppError(401, "Invalid email or password");
  }

  const token = jwt.sign(
    { id: user.id, role: user.role },
    config.jwt_secret as string,
    { expiresIn: config.jwt_expires_in }
  );

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  };
};

export const authService = {
  signup,
  login,
};