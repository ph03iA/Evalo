// No network and no database: Stream and the models are replaced, the rules in the controllers are the real ones.
import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { Types } from "mongoose";

// set before the imports below, so the real keys from .env are never used here
process.env.STREAM_API_KEY = "test";
process.env.STREAM_API_SECRET = "test";

const { default: Session } = await import("../src/models/Session.js");
const { chatClient, streamClient } = await import("../src/lib/stream.js");
const { createSession, endSession, joinSession } = await import("../src/controllers/sessionController.js");

const streamIsDown = async () => {
    throw new Error("Stream is down");
};
const person = () => {
    const _id = new Types.ObjectId();
    return { _id, id: _id.toString() };
};
const send = async (handler, req) => {
    const res = {
        status(code) {
            this.code = code;
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        },
    };
    await handler(req, res);
    return res;
};

let channel;
let call;

beforeEach(() => {
    channel = { create: async () => {}, addMembers: async () => {}, delete: async () => {} };
    call = { getOrCreate: async () => {}, delete: async () => {} };
    mock.method(chatClient, "channel", () => channel);
    mock.method(streamClient.video, "call", () => call);
    mock.method(console, "log", () => {});
    mock.method(console, "error", () => {});
});
afterEach(() => mock.restoreAll());

// One stored session. Like MongoDB, findOneAndUpdate checks and writes in one step.
const storeSession = () => {
    const row = { _id: new Types.ObjectId(), callId: "call", status: "active", host: new Types.ObjectId(), participant: null };

    mock.method(Session, "findById", async () => ({ ...row }));
    mock.method(Session, "updateOne", async (_filter, update) => void Object.assign(row, update));
    mock.method(Session, "findOneAndUpdate", async (filter, update) => {
        const isFree = row.status === filter.status && row.participant === filter.participant;
        if (!isFree || row.host.equals(filter.host.$ne)) return null;
        return { ...Object.assign(row, update) };
    });
    return row;
};

test("two people join at once: one gets the seat, the other hears it is full", async () => {
    const row = storeSession();
    const [ann, bob] = [person(), person()];

    const answers = await Promise.all([ann, bob].map((user) => send(joinSession, { params: { id: row._id }, user })));

    assert.deepEqual(answers.map((res) => res.code), [200, 409]);
    assert.equal(row.participant, ann._id);
});

test("the seat is given back when Stream does not let the person in", async () => {
    const row = storeSession();
    channel.addMembers = streamIsDown;

    const res = await send(joinSession, { params: { id: row._id }, user: person() });

    assert.equal(res.code, 500);
    assert.equal(row.participant, null);
});

test("no session is saved when Stream fails, or it would stay in the lobby without a call", async () => {
    const save = mock.method(Session.prototype, "save", async () => {});
    const req = { body: { problem: "Two Sum", difficulty: "easy" }, user: person() };

    assert.equal((await send(createSession, req)).code, 201);
    call.getOrCreate = streamIsDown;
    assert.equal((await send(createSession, req)).code, 500);

    assert.equal(save.mock.callCount(), 1);
});

test("a session ends even when Stream fails", async () => {
    const host = person();
    const session = new Session({ problem: "Two Sum", difficulty: "easy", host: host._id, callId: "call" });
    const save = mock.method(session, "save", async () => {});
    mock.method(Session, "findById", async () => session);
    call.delete = streamIsDown;

    const res = await send(endSession, { params: { id: session._id }, user: host });

    assert.equal(res.code, 200);
    assert.equal(session.status, "completed");
    assert.equal(save.mock.callCount(), 1);
});
