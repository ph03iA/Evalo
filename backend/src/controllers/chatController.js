import { chatClient } from "../lib/stream.js";

export async function getStreamToken(req, res) {
    try {
        const token = chatClient.createToken(req.user.id);
        res.status(200).json({
            token,
            userId: req.user.id,
            userName: req.user.name,
            userImage: req.user.profilePicture
        });
    } catch (error) {
        console.log("Error in getStreamToken controller", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
}