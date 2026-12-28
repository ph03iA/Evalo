import { closeRoom } from "../lib/live.js";
import Session from "../models/Session.js";

// what other people may see of a user
const PUBLIC_PROFILE = "name profilePicture";

export async function createSession(req, res) {
    try {
        const { problem, difficulty } = req.body ?? {};
        const userId = req.user._id;

        if (!problem || !difficulty) {
            return res.status(400).json({ message: "Problem and difficulty are required." });
        }

        const session = new Session({ problem, difficulty, host: userId });

        const invalid = session.validateSync();
        if (invalid) return res.status(400).json({ message: invalid.message });

        await session.save();
        res.status(201).json({ session });
    } catch (error) {
        console.log("Error in createSession controller", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
}

export async function getActiveSessions(_, res) {
    try {
        const sessions = await Session.find({ status: "active" })
            .populate("host", PUBLIC_PROFILE)
            .populate("participant", PUBLIC_PROFILE)
            .sort({ createdAt: -1 })
            .limit(20);

        res.status(200).json({ sessions });
    } catch (error) {
        console.log("Error in getActiveSessions controller", error.message);
        res.status(500).json({ message: "Internal Server Error" });
    }
}

export async function getMyRecentSessions(req, res) {
    try {

        const userId = req.user._id;
        //get sessions where user is host or participant
        const mine = {
            status: "completed",
            $or: [{ host: userId }, { participant: userId }]
        };
        const [sessions, total] = await Promise.all([
            Session.find(mine)
                .populate("host", PUBLIC_PROFILE)
                .populate("participant", PUBLIC_PROFILE)
                .sort({ createdAt: -1 })
                .limit(20),
            Session.countDocuments(mine),
        ]);

        res.status(200).json({ sessions, total });
    } catch (error) {
        console.log("Error in getMyRecentSessions controller", error.message);
        res.status(500).json({ message: "Internal Server Error" });
    }
}

export async function getSessionById(req, res) {
    try {
        const { id } = req.params;
        const session = await Session.findById(id)
            .populate("host", PUBLIC_PROFILE)
            .populate("participant", PUBLIC_PROFILE);

        if (!session) {
            return res.status(404).json({ message: "Session not found." });
        }

        res.status(200).json({ session });
    } catch (error) {
        console.log("Error in getSessionById controller", error.message);
        res.status(500).json({ message: "Internal Server Error" });
    }
}

export async function joinSession(req, res) {
    try {
        const { id } = req.params;
        const userId = req.user._id;

        //check and take the seat in one step, so two people joining together cannot both get it
        const session = await Session.findOneAndUpdate(
            { _id: id, status: "active", participant: null, host: { $ne: userId } },
            { participant: userId },
            { new: true }
        );

        if (!session) {
            const current = await Session.findById(id);

            if (!current) {
                return res.status(404).json({ message: "Session not found." });
            }
            if (current.status !== "active") {
                return res.status(400).json({ message: "Cannot join a completed session." });
            }
            if (current.host.equals(userId)) {
                return res.status(400).json({ message: "Host cannot join as participant." });
            }
            if (current.participant?.equals(userId)) {
                return res.status(200).json({ session: current, alreadyJoined: true });
            }
            return res.status(409).json({ message: "Session is already full." });
        }

        res.status(200).json({ session });
    } catch (error) {
        console.log("Error in joinSession controller", error.message);
        res.status(500).json({ message: "Internal Server Error" });
    }
}

export async function endSession(req, res) {
    try {
        const { id } = req.params;
        const userId = req.user._id;

        const session = await Session.findById(id);

        if (!session) {
            return res.status(404).json({ message: "Session not found." });
        }

        //check if user is the host
        if (!session.host.equals(userId)) {
            return res.status(403).json({ message: "Only the host can end the session." });
        }

        //check if session is already completed
        if (session.status === "completed") {
            return res.status(400).json({ message: "Session is already completed." });
        }

        session.status = "completed";
        await Session.updateOne({ _id: id }, { status: "completed", $unset: { shared: 1 } });
        closeRoom(id);

        res.status(200).json({ session, message: "Session ended successfully." });

    } catch (error) {
        console.log("Error in endSession controller", error.message);
        res.status(500).json({ message: "Internal Server Error" });
    }
}
