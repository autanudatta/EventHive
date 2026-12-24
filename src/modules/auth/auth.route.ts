import { Router } from "express";
import { authController } from "./auth.controller.js";

const authRoute = Router();

authRoute.post("/signup", authController.signup);
authRoute.post("/login", authController.login);

export default authRoute;