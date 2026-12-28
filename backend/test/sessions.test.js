// No database: the models are replaced, the rules in the controllers are the real ones.
import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { Types } from "mongoose";
import { createSession, endSession, joinSession } from "../src/controllers/sessionController.js";
import Session from "../src/models/Session.js";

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

beforeEach(() => mock.method(console, "log", () => {}));
afterEach(() => mock.restoreAll());

// One stored session. Like MongoDB, findOneAndUpdate checks and writes in one step.
const storeSession = () => {
    const row = { _id: new Types.ObjectId(), status: "active", host: new Types.ObjectId(), participant: null };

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

test("only a complete session with a known difficulty is saved", async () => {
    const save = mock.method(Session.prototype, "save", async () => {});
    const create = async (body) => (await send(createSession, { body, user: person() })).code;

    assert.equal(await create({ problem: "Two Sum", difficulty: "easy" }), 201);
    assert.equal(await create({ problem: "Two Sum" }), 400);
    assert.equal(await create({ problem: "Two Sum", difficulty: "impossible" }), 400);
    assert.equal(save.mock.callCount(), 1);
});

test("only the host can end a session", async () => {
    const row = storeSession();
    const end = async (_id) => (await send(endSession, { params: { id: row._id.toString() }, user: { _id } })).code;

    assert.equal(await end(new Types.ObjectId()), 403);
    assert.equal(row.status, "active");
    assert.equal(await end(row.host), 200);
    assert.equal(row.status, "completed");
});
