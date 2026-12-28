import mongoose from "mongoose";

const sessionSchema = new mongoose.Schema({
    problem: {
        type: String,
        required: true,
        maxlength: 100 // shown to everyone in the lobby
    },
    difficulty: {
        type: String,
        enum: ["easy", "medium", "hard"],
        required: true
    },
    host: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    participant: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null
    },
    status: {
        type: String,
        enum: ["active", "completed"],
        default: "active"
    },
    //what the two people share (a Yjs document) while nobody is in the session, see lib/live.js
    shared: {
        type: Buffer,
        select: false
    },
    //stream video call id 
    callId: {
        type: String,
        default: ""
    },
},
    { timestamps: true }
);

const Session = mongoose.model("Session", sessionSchema);

export default Session;