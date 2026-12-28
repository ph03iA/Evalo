import express from "express";
import { isValidObjectId } from "mongoose";
import { 
    createSession, 
    getActiveSessions, 
    getMyRecentSessions, 
    getSessionById, 
    joinSession, 
    endSession 
} from "../controllers/sessionController.js";
import { protectRoute } from "../middleware/protectRoute.js";

const router = express.Router();

// a mistyped link is a missing session, not a server error
router.param("id", (req, res, next, id) =>
    isValidObjectId(id) ? next() : res.status(404).json({ message: "Session not found." })
);

router.post("/", protectRoute, createSession);
router.get("/active", protectRoute, getActiveSessions);
router.get("/my-recent", protectRoute, getMyRecentSessions);


router.get("/:id", protectRoute, getSessionById);
router.post("/:id/join", protectRoute, joinSession);
router.post("/:id/end", protectRoute, endSession);


export default router;