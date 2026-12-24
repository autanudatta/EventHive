import app from "../dist/app.js";
import { initDB } from "../dist/config/db.js";

let dbReady;

export default async function handler(req, res) {
  if (!dbReady) {
    dbReady = initDB().catch((err) => {
      dbReady = undefined;
      throw err;
    });
  }
  await dbReady;
  return app(req, res);
}