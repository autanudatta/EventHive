import { Router } from "express";
import auth from "../../middleware/auth.middleware.js";
import { bookingController } from "./booking.controller.js";

const bookingRoute = Router();

bookingRoute.post("/", auth("attendee"), bookingController.createBooking);
bookingRoute.get("/my-bookings", auth("attendee"), bookingController.getMyBookings);
bookingRoute.patch(
  "/:id/cancel",
  auth("attendee"),
  bookingController.cancelBooking
);

export default bookingRoute;