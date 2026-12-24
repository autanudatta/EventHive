import bcrypt from "bcrypt";
import jwt, { type SignOptions } from "jsonwebtoken";
import AppError from "../../utils/appError.js";
import { pool } from "../../config/db.js";
import config from "../../config/env.js";
import type { TSignupPayload, TLoginPayload } from "../../types/index.js";

const signup = async (payload: TSignupPayload) => {
  const { name, email, password, role = "attendee" } = payload;

  if (!name || !email || !password) {
    throw new AppError(400, "Name, email, and password are required");
  }

  if (role !== "attendee" && role !== "organizer") {
    throw new AppError(400, "Role must be either attendee or organizer");
  }

  const existingUser = await pool.query(
    "SELECT id FROM users WHERE email = $1",
    [email]
  );

  if (existingUser.rows.length > 0) {
    throw new AppError(409, "Email already registered");
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  const result = await pool.query(
    `INSERT INTO users (name, email, password, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, email, role, created_at, updated_at`,
    [name, email, hashedPassword, role]
  );

  return result.rows[0];
};

const login = async (payload: TLoginPayload) => {
  const { email, password } = payload;

  if (!email || !password) {
    throw new AppError(400, "Email and password are required");
  }

  const result = await pool.query(
    `SELECT id, name, email, password, role
     FROM users
     WHERE email = $1`,
    [email]
  );

  const user = result.rows[0];

  if (!user) {
    throw new AppError(401, "Invalid email or password");
  }

  const isPasswordMatch = await bcrypt.compare(password, user.password);

  if (!isPasswordMatch) {
    throw new AppError(401, "Invalid email or password");
  }

  const token = jwt.sign(
    { id: user.id, role: user.role },
    config.jwt_secret as string,
    {
      expiresIn: config.jwt_expires_in,
    }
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