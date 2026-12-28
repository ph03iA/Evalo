import { WebSocketServer } from "ws";
import * as Y from "yjs";
import Session from "../models/Session.js";
import { ENV } from "./env.js";
import { iceServers } from "./iceServers.js";
import { readLogin } from "./login.js";

// frontend/src/lib/live.js knows these numbers too
const ENDED = 4001;
const REPLACED = 4002;

const PING_MS = 20_000;
const MAX_SHARED_BYTES = 5_000_000; // a long interview needs a few hundred thousand

// session id -> { shared: Yjs document, size, people: Map(user id -> person) }
// shortcut: this memory belongs to one server process, share it through Redis when several are running
const rooms = new Map();
const sockets = new WebSocketServer({ noServer: true, maxPayload: 1_000_000 });

const tell = (people, message) => {
    const text = JSON.stringify(message);
    for (const { socket } of people) socket.send(text);
};
const tellWhoIsHere = ({ people }) => {
    const everybody = [...people.values()];
    tell(everybody, { type: "people", people: everybody.map(({ id, name, cursor }) => ({ id, name, cursor })) });
};

/** Lets the two people of a session talk to each other through this server. */
export function startLive(server) {
    server.on("upgrade", (req, socket, head) => {
        const sessionId = req.url.match(/^\/api\/sessions\/([0-9a-f]{24})\/live$/)?.[1];
        const userId = readLogin(req);
        // browsers send the login cookie even when another website opens the connection
        const ourPages = [ENV.CLIENT_URL, `https://${req.headers.host}`, `http://${req.headers.host}`];

        if (!sessionId || !userId || !ourPages.includes(req.headers.origin)) {
            socket.on("error", () => {}); // without this, a visitor who hangs up too early stops the server
            return socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
        }
        sockets.handleUpgrade(req, socket, head, (live) => {
            live.on("error", () => {}); // "close" follows and does the work
            enter(live, sessionId, userId).catch((error) => {
                console.error("Error in live connection", error);
                live.close(1011);
            });
        });
    });

    // the page answers a ping, so silence means that the connection is dead
    setInterval(() => {
        for (const socket of sockets.clients) {
            if (socket.isSilent) {
                socket.terminate();
                continue;
            }
            socket.isSilent = true;
            socket.send('{"type":"ping"}');
        }
    }, PING_MS).unref();
}

async function enter(socket, sessionId, userId) {
    const roomBefore = rooms.get(sessionId); // maybe it is still on the way to the database
    const session = await Session.findOne({ _id: sessionId, status: "active" })
        .select("+shared")
        .populate("host participant", "name");
    const profile = [session?.host, session?.participant].find((member) => member?._id.equals(userId));

    if (!profile) return socket.close(ENDED);
    if (socket.readyState !== socket.OPEN) return;

    const room = rooms.get(sessionId) ?? roomBefore ?? { shared: new Y.Doc(), size: 0, people: new Map() };
    if (session.shared) Y.applyUpdate(room.shared, session.shared); // what the room knows already changes nothing
    rooms.set(sessionId, room);

    const person = { id: userId, name: profile.name, socket };
    room.people.get(userId)?.socket.close(REPLACED);
    room.people.set(userId, person);

    socket.on("message", (data, isChange) => {
        socket.isSilent = false;
        try {
            if (isChange) receiveChange(room, person, data);
            else receive(room, person, JSON.parse(data));
        } catch (error) {
            console.warn("Ignored a broken live message:", error.message);
        }
    });
    socket.on("close", () => {
        if (room.people.get(userId) !== person) return; // a newer tab took over
        room.people.delete(userId);
        tellWhoIsHere(room);
        if (!room.people.size) putAway(sessionId, room);
    });

    socket.send(Y.encodeStateAsUpdate(room.shared));
    tell([person], { type: "welcome", iceServers: iceServers(userId) });
    tellWhoIsHere(room);
}

const others = (room, person) => [...room.people.values()].filter((other) => other !== person);

function receiveChange(room, person, change) {
    room.size += change.length;
    if (room.size > MAX_SHARED_BYTES) return person.socket.close(1009);

    Y.applyUpdate(room.shared, change);
    for (const { socket } of others(room, person)) socket.send(change);
}

function receive(room, person, message) {
    if (message.type === "cursor") {
        person.cursor = message.cursor;
        tell(others(room, person), { type: "cursor", id: person.id, name: person.name, cursor: person.cursor });
    }
    if (message.type === "call") tell(others(room, person), message); // how the two browsers find each other
}

// the last person left: their work waits in the database until somebody comes back
async function putAway(sessionId, room) {
    if (rooms.get(sessionId) !== room) return; // the session has ended
    try {
        const shared = Buffer.from(Y.encodeStateAsUpdate(room.shared));
        await Session.updateOne({ _id: sessionId, status: "active" }, { shared });
    } catch (error) {
        console.error("Could not save the work of session", sessionId, error);
        return; // keep it in memory instead
    }
    if (!room.people.size && rooms.get(sessionId) === room) rooms.delete(sessionId);
}

export function closeRoom(sessionId) {
    const room = rooms.get(sessionId);
    rooms.delete(sessionId);
    for (const { socket } of room?.people.values() ?? []) socket.close(ENDED);
}
