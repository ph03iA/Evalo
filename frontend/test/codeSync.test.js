import assert from "node:assert/strict";
import { test } from "node:test";
import * as Y from "yjs";
import { SharedCode, diffRange } from "../src/lib/codeSync.js";

const STARTER = { javascript: "one\ntwo\nthree\n", python: "pass\n" };

// The rules of lib/live.js and of the server, with queues in place of the network.
const createSession = (names) => {
  const people = {};
  let server = new Y.Doc();

  const goOffline = (person) => Object.assign(person, { isOnline: false, toServer: [], fromServer: [] });
  const connect = (person) => {
    goOffline(person);
    person.isOnline = true;
    Y.applyUpdate(person.shared, Y.encodeStateAsUpdate(server), "server");
    person.toServer.push(Y.encodeStateAsUpdate(person.shared));
  };
  const send = (person) => {
    const change = person.toServer.shift();
    if (!change) return;
    Y.applyUpdate(server, change);
    for (const other of Object.values(people)) if (other !== person && other.isOnline) other.fromServer.push(change);
  };
  const deliver = (person) => {
    const change = person.fromServer.shift();
    if (change) Y.applyUpdate(person.shared, change, "server");
  };

  for (const name of names) {
    const person = { shared: new Y.Doc(), typed: "" };
    person.code = new SharedCode(person.shared, STARTER);
    person.shared.on("update", (change, origin) => {
      if (origin !== "server" && person.isOnline) person.toServer.push(change);
    });
    people[name] = person;
    connect(person);
  }
  return {
    ...people,
    goOffline,
    connect,
    send,
    deliver,
    restartServer() {
      server = new Y.Doc();
      Object.values(people).forEach(goOffline);
    },
    /** Everybody is online again and all messages have arrived. Returns the code that everybody sees. */
    settle() {
      for (const person of Object.values(people)) if (!person.isOnline) connect(person);
      while (Object.values(people).some(({ toServer, fromServer }) => toServer.length + fromServer.length)) {
        Object.values(people).forEach(send);
        Object.values(people).forEach(deliver);
      }
      const [first, ...others] = Object.values(people).map(({ code }) => code);
      for (const other of others) assert.deepEqual([other.text, other.language], [first.text, first.language]);
      return first.text;
    },
  };
};
const type = (person, line, letter) => {
  const lines = person.code.text.split("\n");
  lines[line] += letter;
  person.typed += letter;
  person.code.edit(lines.join("\n"));
};

test("only the part that differs is replaced, and an emoji is never cut in half", () => {
  assert.deepEqual(diffRange("a = 1;", "a = 25;"), { start: 4, end: 5, text: "25" });
  assert.deepEqual(diffRange("same", "same"), { start: 4, end: 4, text: "" });
  assert.deepEqual(diffRange("x😀y", "x😁y"), { start: 1, end: 3, text: "😁" });
});

test("no letter is lost while both type, connections break and the server restarts", () => {
  let seed = 7;
  const random = (limit) => (seed = (seed * 48271) % 2147483647) % limit;

  for (let run = 0; run < 300; run += 1) {
    const session = createSession(["ann", "bob"]);
    const { ann, bob } = session;
    for (let step = 0; step < 100; step += 1) {
      const person = random(2) ? ann : bob;
      const action = random(20);
      if (action < 7) type(person, person === ann ? 0 : 2, String.fromCharCode(97 + random(26)));
      else if (action < 12) session.send(person);
      else if (action < 17) session.deliver(person);
      else if (action < 18) session.goOffline(person);
      else if (action < 19) session.connect(person);
      else if (!random(4)) session.restartServer();
    }
    assert.equal(session.settle(), `one${ann.typed}\ntwo\nthree${bob.typed}\n`);
  }
});

test("both type in the same line at the same moment: all letters stay", () => {
  const session = createSession(["ann", "bob"]);
  for (const letter of "abc") type(session.ann, 0, letter);
  for (const letter of "XYZ") type(session.bob, 0, letter);

  const [line, ...others] = session.settle().split("\n");
  assert.equal(line.replace(/[A-Z]/g, ""), "oneabc");
  assert.equal(line.replace(/[a-z]/g, ""), "XYZ");
  assert.deepEqual(others, ["two", "three", ""]);
});

test("a reset brings the starter code back once, even when both press it at the same moment", () => {
  const session = createSession(["ann", "bob"]);
  type(session.ann, 0, "!");
  session.settle();
  session.ann.code.reset();
  session.bob.code.reset();
  assert.equal(session.settle(), STARTER.javascript);

  type(session.ann, 0, "a");
  type(session.bob, 2, "b");
  assert.equal(session.settle(), "onea\ntwo\nthreeb\n");
});

test("a language switch reaches the other person and keeps the code of the old language", () => {
  const session = createSession(["ann", "bob"]);
  type(session.ann, 0, "!");
  session.bob.code.changeLanguage("python");
  assert.equal(session.settle(), STARTER.python);

  session.ann.code.changeLanguage("javascript");
  assert.equal(session.settle(), "one!\ntwo\nthree\n");
});

test("a language that does not exist is ignored", () => {
  const session = createSession(["ann", "bob"]);
  session.bob.code.changeLanguage("toString");
  assert.equal(session.settle(), STARTER.javascript);
});
