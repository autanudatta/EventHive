import { Router } from "express";
import auth from "../../middleware/auth.middleware.js";
import { bookingController } from "./booking.controller.js";

const bookingRoute = Router();

bookingRoute.post("/", auth(), bookingController.createBooking);
bookingRoute.get("/", auth(), bookingController.getMyBookings);
bookingRoute.patch(
  "/:id/cancel",
  auth(),
  bookingController.cancelBooking
);

export default bookingRoute;