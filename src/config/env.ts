import dotenv from "dotenv";
import path from "path";
import type { StringValue } from "ms";

dotenv.config({
  path: path.join(process.cwd(), ".env"),
});

const config = {
  port: process.env.PORT,
  connection_string: process.env.DATABASE_URL as string,
  jwt_secret: process.env.JWT_SECRET as string,
  refresh_secret: process.env.JWT_REFRESH_SECRET as string,
  jwt_expires_in: (process.env.JWT_EXPIRES_IN ?? "7d") as StringValue,
};

export default config;