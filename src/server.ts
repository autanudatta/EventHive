import app from "./app.js";
import { initDB } from "./config/db.js";
import config from "./config/env.js";

const startServer = async () => {
  try {
    await initDB();

    app.listen(config.port, () => {
      console.log(`The Express server is running on the port ${config.port}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

void startServer();