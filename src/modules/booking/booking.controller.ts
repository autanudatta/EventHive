import type { Request, Response } from "express";
import sendResponse from "../../utils/sendResponse.js";
import { bookingService } from "./booking.service.js";

const createBooking = async (req: Request, res: Response): Promise<void> => {
  const result = await bookingService.createBooking(req.user!.id, req.body);

  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: "Booking confirmed successfully",
    data: result,
  });
};

const getMyBookings = async (req: Request, res: Response): Promise<void> => {
  const result = await bookingService.getMyBookings(req.user!.id);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Bookings retrieved successfully",
    data: result,
  });
};

const cancelBooking = async (req: Request, res: Response): Promise<void> => {
  const bookingId = Number(req.params.id);
  const result = await bookingService.cancelBooking(bookingId, req.user!.id);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Booking cancelled successfully",
    data: result,
  });
};

export const bookingController = {
  createBooking,
  getMyBookings,
  cancelBooking,
};