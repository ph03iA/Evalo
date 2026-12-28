import express from "express";
import { finishGoogleSignIn, getMe, signOut, startGoogleSignIn } from "../controllers/authController.js";
import { protectRoute } from "../middleware/protectRoute.js";

const router = express.Router();

router.get("/google", startGoogleSignIn);
router.get("/google/callback", finishGoogleSignIn);
router.get("/me", protectRoute, getMe);
router.post("/sign-out", signOut);

export default router;
