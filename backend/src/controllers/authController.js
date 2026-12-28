import { randomBytes } from "crypto";
import jwt from "jsonwebtoken";
import { ENV } from "../lib/env.js";
import { cookieOptions, endLogin, readCookie, startLogin } from "../lib/login.js";
import { chatClient } from "../lib/stream.js";
import User from "../models/User.js";

const STATE_COOKIE = "evalo_google_state";
const STATE_LENGTH = 32;

const serverUrl = (req) => `${req.protocol}://${req.get("host")}`;
// Google only accepts this address if it is registered there, see the README
const callbackUrl = (req) => `${serverUrl(req)}/api/auth/google/callback`;

// Always an address of our own page, whatever path the sign-in link carried.
const pageUrl = (req, path) => {
    // in production this server also serves the page
    const home = new URL(ENV.NODE_ENV === "production" ? serverUrl(req) : ENV.CLIENT_URL);
    const url = new URL(path, home);
    return url.origin === home.origin ? url.href : home.href;
};

const saveUser = async ({ sub: googleId, email, email_verified, name, picture }) => {
    const user =
        (await User.findOne({ googleId })) ||
        // an account from before Google sign-in: the same address keeps its history
        (email_verified && (await User.findOne({ email, googleId: null }).collation({ locale: "en", strength: 2 }))) ||
        new User();

    user.set({ googleId, email, name: name || "User", profilePicture: picture || "" });
    await user.save();
    await chatClient.upsertUser({ id: user.id, name: user.name, image: user.profilePicture });
    return user;
};

// Step 1: send the person to Google.
export function startGoogleSignIn(req, res) {
    const state = randomBytes(STATE_LENGTH / 2).toString("hex");

    res.cookie(STATE_COOKIE, state + (req.query.returnTo || "/"), { ...cookieOptions(req), maxAge: 10 * 60 * 1000 });
    res.redirect(
        `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
            client_id: ENV.GOOGLE_CLIENT_ID,
            redirect_uri: callbackUrl(req),
            response_type: "code",
            scope: "openid email profile",
            prompt: "select_account", // or nobody could switch to another account after signing out
            state,
        })}`
    );
}

// Step 2: Google sends the person back with a code, and this server trades it for their name and address.
export async function finishGoogleSignIn(req, res) {
    try {
        const saved = readCookie(req, STATE_COOKIE) ?? "";
        res.clearCookie(STATE_COOKIE, cookieOptions(req));

        // the state must come from this browser, or a prepared link could sign someone in to a stranger's account
        const state = saved.slice(0, STATE_LENGTH);
        if (!state || req.query.state !== state) throw new Error("The sign-in was not started in this browser, or it is too old.");
        if (!req.query.code) throw new Error(`Google sent no code: ${req.query.error}`);

        const response = await fetch("https://oauth2.googleapis.com/token", {
            method: "POST",
            body: new URLSearchParams({
                code: req.query.code,
                client_id: ENV.GOOGLE_CLIENT_ID,
                client_secret: ENV.GOOGLE_CLIENT_SECRET,
                redirect_uri: callbackUrl(req),
                grant_type: "authorization_code",
            }),
            signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) throw new Error(`Google answered ${response.status}: ${await response.text()}`);

        // decode is enough: the token comes straight from Google over https, not through the browser
        const user = await saveUser(jwt.decode((await response.json()).id_token));

        startLogin(req, res, user.id);
        res.redirect(pageUrl(req, saved.slice(STATE_LENGTH)));
    } catch (error) {
        console.error("Error in finishGoogleSignIn controller", error);
        res.redirect(pageUrl(req, "/?signin=failed"));
    }
}

export function getMe(req, res) {
    const { _id, name, email, profilePicture } = req.user;
    res.status(200).json({ user: { _id, name, email, profilePicture } });
}

export function signOut(req, res) {
    endLogin(req, res);
    res.status(204).end();
}
