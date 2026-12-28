import { chatClient, streamClient } from "../lib/stream.js";
import Session from "../models/Session.js";

// what other people may see of a user
const PUBLIC_PROFILE = "name profilePicture";

export async function createSession(req, res) {
    try {
        const { problem, difficulty } = req.body;
        const userId = req.user._id;

        if (!problem || !difficulty) {
            return res.status(400).json({ message: "Problem and difficulty are required." });
        }

        //generate a unique callId for stream video call
        const callId = `session_${Date.now()}_${Math.random().toString(36).substring(7)}`;

        //create session in db
        const session = await Session.create({
            problem,
            difficulty,
            host: userId,
            callId
        });

        //create a stream video call here
        await streamClient.video.call("default", callId).getOrCreate({
            data: {
                created_by_id: req.user.id,
                custom: { problem, difficulty, sessionId: session._id.toString() }
            }
        });

        //chat messaging
        const channel = chatClient.channel("messaging", callId, {
            name: `${problem} Session`,
            created_by_id: req.user.id,
            members: [req.user.id],
        });

        await channel.create();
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
        const sessions = await Session.find({
            status: "completed",
            $or: [{ host: userId }, { participant: userId }]
        }).sort({ createdAt: -1 })
            .limit(20);

        res.status(200).json({ sessions });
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

        const session = await Session.findById(id);


        if (!session) {
            return res.status(404).json({ message: "Session not found." });
        }
        if (session.status !== "active") {
            return res.status(400).json({ message: "Cannot join a completed session." });
        }
        if (session.host.toString() === userId.toString()) {
            return res.status(400).json({ message: "Host cannot join as participant." });
        }
        //check if session is already full
        if (session.participant) {
            if (session.participant.toString() === userId.toString()) {
                return res.status(200).json({ session, alreadyJoined: true });
            }

            return res.status(409).json({ message: "Session is already full." });
        }
        session.participant = userId;
        await session.save();

        const channel = chatClient.channel("messaging", session.callId);
        await channel.addMembers([req.user.id]);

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
        if (session.host.toString() !== userId.toString()) {
            return res.status(403).json({ message: "Only the host can end the session." });
        }

        //check if session is already completed
        if (session.status === "completed") {
            return res.status(400).json({ message: "Session is already completed." });
        }




        //delete video call
        const call = streamClient.video.call("default", session.callId);
        await call.delete({ hard: true });


        //delete chat channel
        const channel = chatClient.channel("messaging", session.callId);
        await channel.delete();

        session.status = "completed";
        await session.save();

        res.status(200).json({ session, message: "Session ended successfully." });

    } catch (error) {
        console.log("Error in joinSession controller", error.message);
        res.status(500).json({ message: "Internal Server Error" });
    }
}
