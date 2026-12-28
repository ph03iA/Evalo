import jwt from "jsonwebtoken";
import { ENV } from "./env.js";

const LOGIN_COOKIE = "evalo_login";
const WEEK_IN_SECONDS = 7 * 24 * 60 * 60;

// lax: another website cannot send requests in the name of a signed-in person
export const cookieOptions = (req) => ({ httpOnly: true, sameSite: "lax", secure: req.secure });

export const readCookie = (req, name) => {
    const pair = req.headers.cookie?.split("; ").find((cookie) => cookie.startsWith(`${name}=`));
    return pair && decodeURIComponent(pair.slice(name.length + 1));
};

// shortcut: signing out only deletes the cookie, so a stolen copy works until it expires; store logins in MongoDB if that matters
export const startLogin = (req, res, userId) => {
    const login = jwt.sign({ userId }, ENV.SESSION_SECRET, { expiresIn: WEEK_IN_SECONDS });
    res.cookie(LOGIN_COOKIE, login, { ...cookieOptions(req), maxAge: WEEK_IN_SECONDS * 1000 });
};

export const endLogin = (req, res) => res.clearCookie(LOGIN_COOKIE, cookieOptions(req));

// null when there is no cookie, it is older than a week, or this server did not make it
export const readLogin = (req) => {
    try {
        return jwt.verify(readCookie(req, LOGIN_COOKIE), ENV.SESSION_SECRET).userId;
    } catch {
        return null;
    }
};
