import app from "./app.js";
import { initDB } from "./config/db.js";
import config from "./config/env.js";


const main = async () => {
  initDB();
  app.listen(config.port, () => {
    console.log(`The Express server is running on the port ${config.port}`);
  });
};

main();