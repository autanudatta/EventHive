import { Router } from "express";
import auth from "../../middleware/auth.middleware.js";
import { eventController } from "./event.controller.js";

const eventRoute = Router();

eventRoute.get("/", eventController.getAllEvents);
eventRoute.get("/:id", eventController.getSingleEvent);

eventRoute.post("/", auth("organizer"), eventController.createEvent);
eventRoute.patch("/:id", auth("organizer"), eventController.updateEvent);
eventRoute.delete("/:id", auth("organizer"), eventController.deleteEvent);

export default eventRoute;