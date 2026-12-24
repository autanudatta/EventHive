import express, { Application, Request, Response } from "express";
import authRoute from "./modules/auth/auth.route.js";
import eventRoute from "./modules/event/event.route.js";
import bookingRoute from "./modules/booking/booking.route.js";
import globalErrorHandler from "./middleware/error.middleware.js";

const app: Application = express();

app.use(express.json());

app.get("/", (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "EventHive API is running",
    data: null,
  });
});

// API Routes
app.use("/api/v1/auth", authRoute);
app.use("/api/v1/events", eventRoute);
app.use("/api/v1/bookings", bookingRoute);

app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

app.use(globalErrorHandler);

export default app;