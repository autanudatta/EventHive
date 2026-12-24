import type { Request, Response } from "express";
import sendResponse from "../../utils/sendResponse.js";
import { eventService } from "./event.service.js";

const createEvent = async (req: Request, res: Response): Promise<void> => {
  const result = await eventService.createEvent(req.user!.id, req.body);

  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: "Event created successfully",
    data: result,
  });
};

const getAllEvents = async (req: Request, res: Response): Promise<void> => {
  const result = await eventService.getAllEvents(req.query);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Events retrieved successfully",
    data: result,
  });
};

const getSingleEvent = async (req: Request, res: Response): Promise<void> => {
  const eventId = Number(req.params.id);
  const result = await eventService.getSingleEvent(eventId);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Event retrieved successfully",
    data: result,
  });
};

const updateEvent = async (req: Request, res: Response): Promise<void> => {
  const eventId = Number(req.params.id);
  const result = await eventService.updateEvent(
    eventId,
    req.user!.id,
    req.body
  );

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Event updated successfully",
    data: result,
  });
};

const deleteEvent = async (req: Request, res: Response): Promise<void> => {
  const eventId = Number(req.params.id);
  await eventService.deleteEvent(eventId, req.user!.id);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Event deleted successfully",
    data: null,
  });
};

export const eventController = {
  createEvent,
  getAllEvents,
  getSingleEvent,
  updateEvent,
  deleteEvent,
};