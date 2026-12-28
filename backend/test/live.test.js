// Real connections on a local port. Only the database is replaced.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { connect as connectRaw } from "node:net";
import { after, afterEach, before, beforeEach, mock, test } from "node:test";
import jwt from "jsonwebtoken";
import { Types } from "mongoose";
import { WebSocket } from "ws";
import * as Y from "yjs";

// set before the imports below, so the real secret from .env is never used here
Object.assign(process.env, { CLIENT_URL: "http://page.test", SESSION_SECRET: "a-secret-of-more-than-32-characters" });

const { default: Session } = await import("../src/models/Session.js");
const { ENV } = await import("../src/lib/env.js");
const { closeRoom, startLive } = await import("../src/lib/live.js");

const [ann, bob, eve] = ["Ann", "Bob", "Eve"].map((name) => ({ _id: new Types.ObjectId(), name }));
const server = createServer();
const open = [];
let row; // the stored session

before(async () => {
    startLive(server);
    await once(server.listen(0, "127.0.0.1"), "listening");
});
after(() => server.close());

beforeEach(() => {
    row = { _id: new Types.ObjectId().toString(), status: "active", host: ann, participant: bob };
    const isStored = ({ _id, status }) => _id === row._id && status === row.status;

    mock.method(Session, "findOne", (filter) => {
        const query = Promise.resolve(isStored(filter) ? { ...row } : null);
        query.select = query.populate = () => query;
        return query;
    });
    mock.method(Session, "updateOne", async (filter, update) => void (isStored(filter) && Object.assign(row, update)));
    mock.method(console, "warn", () => {});
});
afterEach(async () => {
    for (const socket of open.splice(0)) socket.terminate();
    await new Promise((resolve) => setTimeout(resolve, 20));
    mock.restoreAll();
});

// What a page sends when somebody types, and what it reads from the changes that arrive.
const typed = (text) => {
    const doc = new Y.Doc();
    doc.getText("code").insert(0, text);
    return Y.encodeStateAsUpdate(doc);
};
const read = (change) => {
    const doc = new Y.Doc();
    Y.applyUpdate(doc, change);
    return doc.getText("code").toString();
};

// One person's page. next("change") waits for the next message of that type.
const connect = (user, { origin = "http://page.test", login = jwt.sign({ userId: user._id }, process.env.SESSION_SECRET) } = {}) => {
    const url = `ws://127.0.0.1:${server.address().port}/api/sessions/${row._id}/live`;
    const socket = new WebSocket(url, { origin, headers: { cookie: `evalo_login=${login}` } });
    const inbox = [];
    let wake = () => {};
    socket.on("message", (data, isChange) => {
        inbox.push(isChange ? { type: "change", text: read(data) } : JSON.parse(data));
        wake();
    });
    socket.on("error", () => {});
    open.push(socket);

    return {
        say: (message) => socket.send(message),
        leave: () => socket.close(),
        closed: new Promise((resolve) => socket.on("close", resolve)),
        async next(type) {
            for (;;) {
                const at = inbox.findIndex((message) => message.type === type);
                if (at >= 0) return inbox.splice(0, at + 1).at(-1);
                await new Promise((resolve) => (wake = resolve));
            }
        },
    };
};

test("only the two people of a running session get in, and only from our own page", { timeout: 5000 }, async () => {
    assert.equal(await connect(ann, { login: "forged" }).closed, 1006);
    assert.equal(await connect(ann, { origin: "http://evil.test" }).closed, 1006);
    assert.equal(await connect(eve).closed, 4001);

    assert.equal((await connect(ann).next("welcome")).type, "welcome");
    row.status = "completed";
    assert.equal(await connect(bob).closed, 4001);
});

test("a refused visitor who hangs up at once does not stop the server", { timeout: 5000 }, async () => {
    for (let visitor = 0; visitor < 5; visitor += 1) {
        const socket = connectRaw(server.address().port, "127.0.0.1");
        socket.on("error", () => {});
        await once(socket, "connect");
        socket.write("GET /nowhere HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n");
        await once(socket, "data");
        socket.resetAndDestroy();
    }
    assert.equal((await connect(ann).next("welcome")).type, "welcome");
});

test("what one person types reaches the other one", { timeout: 5000 }, async () => {
    const [a, b] = [connect(ann), connect(bob)];
    await Promise.all([a.next("welcome"), b.next("welcome")]);

    a.say(typed("from ann"));
    assert.equal((await b.next("change")).text, "from ann");
    b.say(typed("from bob"));
    assert.equal((await a.next("change")).text, "from bob"); // and not her own change
});

test("the code is still there when both left and one comes back", { timeout: 5000 }, async () => {
    const a = connect(ann);
    await a.next("welcome");
    a.say(typed("keep me"));
    a.leave();
    await a.closed;
    await new Promise((resolve) => setTimeout(resolve, 20));

    assert.equal(read(row.shared), "keep me");
    assert.equal((await connect(ann).next("change")).text, "keep me");
});

test("who comes back while the code is still being saved gets the newest code", { timeout: 5000 }, async () => {
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const a = connect(ann);
    await a.next("welcome");
    a.say(typed("newest"));

    // reading starts before the write has arrived, and ends after it
    const { findOne, updateOne } = Session;
    mock.method(Session, "updateOne", (...args) => wait(60).then(() => updateOne(...args)));
    mock.method(Session, "findOne", (filter) => {
        const stored = findOne(filter);
        const query = stored.then((found) => wait(120).then(() => found));
        query.select = query.populate = () => query;
        return query;
    });
    a.leave();
    await a.closed;

    assert.equal((await connect(ann).next("change")).text, "newest");
});

test("a message about the video call goes to the other person only", { timeout: 5000 }, async () => {
    const [a, b] = [connect(ann), connect(bob)];
    await Promise.all([a.next("welcome"), b.next("welcome")]);

    a.say(JSON.stringify({ type: "call", wanted: true }));
    b.say(JSON.stringify({ type: "call", id: 1 }));

    assert.deepEqual(await b.next("call"), { type: "call", wanted: true });
    assert.deepEqual(await a.next("call"), { type: "call", id: 1 }); // and not her own
});

test("our own relay gets a password that it can check and that runs out", { timeout: 5000 }, async () => {
    Object.assign(ENV, { TURN_URLS: "turn:relay.test:3478,turn:relay.test:3478?transport=tcp", TURN_SECRET: "north" });
    try {
        const [{ urls, username, credential }] = (await connect(ann).next("welcome")).iceServers;
        const [until, id] = username.split(":");

        assert.deepEqual(urls, ["turn:relay.test:3478", "turn:relay.test:3478?transport=tcp"]);
        assert.equal(id, ann._id.toString());
        assert.ok(until * 1000 > Date.now() + 3_600_000);
        // the rule of coturn: base64(hmac(secret, username))
        assert.equal(credential, createHmac("sha1", "north").update(username).digest("base64"));
    } finally {
        Object.assign(ENV, { TURN_URLS: undefined, TURN_SECRET: undefined });
    }
});

test("a second tab takes over from the first", { timeout: 5000 }, async () => {
    const first = connect(ann);
    await first.next("welcome");
    const second = connect(ann);

    assert.equal(await first.closed, 4002);
    assert.deepEqual((await second.next("people")).people.map(({ name }) => name), ["Ann"]);
});

test("broken messages are ignored and nobody is thrown out", { timeout: 5000 }, async () => {
    const [a, b] = [connect(ann), connect(bob)];
    await Promise.all([a.next("welcome"), b.next("welcome")]);

    for (const message of ["{", "null", "[]", Buffer.from("not from Yjs")]) a.say(message);
    a.say(typed("good"));

    assert.equal((await b.next("change")).text, "good");
});

test("nobody can fill the memory of the server", { timeout: 5000 }, async () => {
    const a = connect(ann);
    await a.next("welcome");
    for (let part = 0; part < 6; part += 1) a.say(Buffer.alloc(900_000));

    assert.equal(await a.closed, 1009);
});

test("ending the session closes every connection", { timeout: 5000 }, async () => {
    const people = [connect(ann), connect(bob)];
    await Promise.all(people.map((person) => person.next("welcome")));
    closeRoom(row._id);

    assert.deepEqual(await Promise.all(people.map((person) => person.closed)), [4001, 4001]);
});
