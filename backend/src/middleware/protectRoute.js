import User from '../models/User.js'
import { readLogin } from '../lib/login.js'


export const protectRoute = async (req, res, next) => {
    try {
        const userId = readLogin(req);
        const user = userId && (await User.findById(userId));
        if (!user) return res.status(401).json({ message: "Please sign in." });

        // Attach user to req
        req.user = user;
        next();
    }
    catch (error) {
        console.error("Error in protectRoute middleware", error);
        res.status(500).json({ message: "Internal Server Error." })
    }
};
