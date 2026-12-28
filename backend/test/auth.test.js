// The real sign-in routes on a local port. Google, Stream and the users collection are replaced.
import assert from "node:assert/strict";
import { after, afterEach, before, beforeEach, mock, test } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";

// set before the imports below, so the real keys from .env are never used here
Object.assign(process.env, {
    NODE_ENV: "test",
    CLIENT_URL: "http://page.test",
    STREAM_API_KEY: "test",
    STREAM_API_SECRET: "test",
    GOOGLE_CLIENT_ID: "client-id",
    GOOGLE_CLIENT_SECRET: "client-secret",
    SESSION_SECRET: "a-secret-of-more-than-32-characters",
});

const { default: User } = await import("../src/models/User.js");
const { chatClient } = await import("../src/lib/stream.js");
const { default: authRoutes } = await import("../src/routes/authRoutes.js");

const realFetch = globalThis.fetch;
let server;
let base;
let users; // the stored rows
let google; // what Google says about the person who signs in

before(async () => {
    server = express().use("/api/auth", authRoutes).listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    base = `http://127.0.0.1:${server.address().port}/api/auth`;
});
after(() => server.close());

beforeEach(() => {
    users = [];
    google = { sub: "google-ann", email: "Ann@example.test", email_verified: true, name: "Ann Lee", picture: "https://pic.test/ann" };

    mock.method(globalThis, "fetch", async (url, options) => {
        if (!String(url).startsWith("https://oauth2.googleapis.com/")) return realFetch(url, options);
        return Response.json({ id_token: jwt.sign(google, "only Google knows this") });
    });
    mock.method(chatClient, "upsertUser", async () => {});
    mock.method(console, "error", () => {});

    // like MongoDB: { googleId: null } also finds rows without the field, and the collation ignores upper and lower case
    mock.method(User, "findOne", (filter) => {
        const matches = (row, same) =>
            (!("googleId" in filter) || (row.googleId ?? null) === filter.googleId) && (!filter.email || same(row.email, filter.email));
        const find = (same) => users.find((row) => matches(row, same)) ?? null;
        return Object.assign(Promise.resolve(find((a, b) => a === b)), {
            collation: async () => find((a, b) => a.toLowerCase() === b.toLowerCase()),
        });
    });
    mock.method(User, "findById", async (id) => users.find((row) => row.id === id) ?? null);
    mock.method(User.prototype, "save", async function () {
        await this.validate();
        if (!users.includes(this)) users.push(this);
    });
});
afterEach(() => mock.restoreAll());

const visit = (path, cookie = "") => fetch(base + path, { redirect: "manual", headers: { cookie } });
const cookieOf = (response, name) =>
    response.headers.getSetCookie().map((cookie) => cookie.split(";")[0]).find((cookie) => cookie.startsWith(`${name}=`) && !cookie.endsWith("="));

// both steps, as a browser does them
const signIn = async (returnTo = "/") => {
    const toGoogle = await visit(`/google?returnTo=${encodeURIComponent(returnTo)}`);
    const { state } = Object.fromEntries(new URL(toGoogle.headers.get("location")).searchParams);
    const back = await visit(`/google/callback?code=code&state=${state}`, cookieOf(toGoogle, "evalo_google_state"));
    return { back, login: cookieOf(back, "evalo_login"), location: back.headers.get("location") };
};

test("an invited person signs in with Google and is back on the invite link", async () => {
    const { login, location } = await signIn("/session/42");
    const { user } = await (await visit("/me", login)).json();

    assert.equal(location, "http://page.test/session/42");
    assert.deepEqual(user, { _id: users[0].id, name: "Ann Lee", email: "Ann@example.test", profilePicture: "https://pic.test/ann" });
});

test("the sign-in link cannot send people to another website", async () => {
    for (const elsewhere of ["https://evil.test/", "//evil.test/", "/\\evil.test/", "@evil.test/", ".evil.test/"]) {
        const { location } = await signIn(elsewhere);
        assert.equal(new URL(location).origin, "http://page.test", elsewhere);
    }
});

test("an answer from Google that this browser did not ask for signs nobody in", async () => {
    const other = cookieOf(await visit("/google"), "evalo_google_state");

    for (const cookie of ["", other]) {
        const response = await visit("/google/callback?code=code&state=somebody-elses", cookie);
        assert.equal(response.headers.get("location"), "http://page.test/?signin=failed");
        assert.equal(cookieOf(response, "evalo_login"), undefined);
    }
    assert.equal(users.length, 0);
});

test("nobody is signed in while Stream does not know the person", async () => {
    mock.method(chatClient, "upsertUser", async () => {
        throw new Error("Stream is down");
    });

    assert.equal((await signIn()).login, undefined);
});

test("an account from before Google sign-in is kept, whatever the case of the address", async () => {
    users.push(new User({ name: "Ann", email: "ann@example.test" }));

    await signIn();
    await signIn();

    assert.equal(users.length, 1);
    assert.equal(users[0].googleId, "google-ann");
});

test("nobody gets the account of someone else with the same address", async () => {
    users.push(new User({ name: "Ann", email: "Ann@example.test", googleId: "the-first-ann" }));
    await signIn();
    assert.deepEqual(users.map((row) => row.googleId), ["the-first-ann", "google-ann"]);

    users = [new User({ name: "Ann", email: "Ann@example.test" })];
    google.email_verified = false;
    await signIn();
    assert.deepEqual(users.map((row) => row.googleId), [undefined, "google-ann"]);
});

test("a login that this server did not make, or an old one, is refused", async () => {
    await signIn();
    const userId = users[0].id;
    const cookie = (secret, expiresIn) => `evalo_login=${jwt.sign({ userId }, secret, { expiresIn })}`;

    assert.equal((await visit("/me", cookie(process.env.SESSION_SECRET, 60))).status, 200);
    assert.equal((await visit("/me", cookie("another-secret-of-more-than-32-chars", 60))).status, 401);
    assert.equal((await visit("/me", cookie(process.env.SESSION_SECRET, -60))).status, 401);
    assert.equal((await visit("/me", "evalo_login=%E0%A4%A")).status, 401);
    assert.equal((await visit("/me")).status, 401);
});

test("the unique Google id allows old accounts that have none", () => {
    const [, options] = User.schema.indexes().find(([fields]) => fields.googleId);

    assert.equal(options.unique, true);
    assert.equal(options.sparse, true); // otherwise MongoDB cannot build the index, and the server does not start
});
