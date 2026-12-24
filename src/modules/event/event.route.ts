import { Router } from "express";
import auth from "../../middleware/auth.middleware.js";
import { eventController } from "./event.controller.js";

const router = Router();

router.get("/", eventController.getAllEvents);
router.get("/:id", eventController.getSingleEvent);

router.post("/", auth("organizer"), eventController.createEvent);
router.patch("/:id", auth("organizer"), eventController.updateEvent);
router.delete("/:id", auth("organizer"), eventController.deleteEvent);

export default router;