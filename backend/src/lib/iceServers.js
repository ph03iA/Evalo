import { createHmac } from "node:crypto";
import { ENV } from "./env.js";

const VALID_SECONDS = 12 * 60 * 60; // longer than any interview

/** The servers that help two browsers find each other. A password for our own relay (coturn) is made here and runs out. */
export function iceServers(userId) {
    if (!ENV.TURN_URLS) return [{ urls: "stun:stun.l.google.com:19302" }];

    const username = `${Math.floor(Date.now() / 1000) + VALID_SECONDS}:${userId}`;
    const credential = createHmac("sha1", ENV.TURN_SECRET).update(username).digest("base64");
    return [{ urls: ENV.TURN_URLS.split(","), username, credential }];
}
