import assert from "node:assert/strict";
import { test } from "node:test";
import { SharedCode, diffRange, mergeCode } from "../src/lib/codeSync.js";

const STARTER = "one\ntwo\nthree\n";
const twoPeople = () => {
  const ann = new SharedCode("a");
  const bob = new SharedCode("b");
  ann.load(STARTER);
  bob.load(STARTER);
  return [ann, bob];
};
// both sides send what they have until nobody has anything new
const settle = (ann, bob) => {
  while (ann.unsent || bob.unsent) {
    const fromAnn = ann.unsent && ann.publish();
    const fromBob = bob.unsent && bob.publish();
    if (fromAnn) bob.receive(fromAnn);
    if (fromBob) ann.receive(fromBob);
  }
};

test("only the part that differs is replaced, and an emoji is never cut in half", () => {
  assert.deepEqual(diffRange("a = 1;", "a = 25;"), { start: 4, end: 5, text: "25" });
  assert.deepEqual(diffRange("same", "same"), { start: 4, end: 4, text: "" });
  assert.deepEqual(diffRange("x😀y", "x😁y"), { start: 1, end: 3, text: "😁" });
});

test("edits in different places are both kept, on the same spot theirs wins", () => {
  assert.equal(mergeCode(STARTER, "ONE\ntwo\nthree\n", "one\ntwo\nthree four\n"), "ONE\ntwo\nthree four\n");
  assert.equal(mergeCode(STARTER, "one\ntwo\nthree four\n", "ONE!\ntwo\nthree\n"), "ONE!\ntwo\nthree four\n");
  assert.equal(mergeCode(STARTER, "one\nMINE\nthree\n", "one\nTHEIRS\nthree\n"), "one\nTHEIRS\nthree\n");
});

test("both type at the same moment: nothing is lost and both end up equal", () => {
  const [ann, bob] = twoPeople();
  ann.edit("ONE\ntwo\nthree\n");
  bob.edit("one\ntwo\nthree four\n");
  settle(ann, bob);

  assert.equal(ann.text, "ONE\ntwo\nthree four\n");
  assert.equal(bob.text, ann.text);
});

test("a send that failed is sent again and does not double the typing", () => {
  const [ann, bob] = twoPeople();
  ann.edit("ONE\ntwo\nthree\n");
  ann.publish(); // never arrives
  ann.unsent = true;
  bob.edit("one\ntwo\nthree four\n");
  ann.receive(bob.publish());
  settle(ann, bob);

  assert.equal(ann.text, "ONE\ntwo\nthree four\n");
  assert.equal(bob.text, ann.text);
});

test("someone who was away gets the current code, and an old copy never wins", () => {
  const [ann, bob] = twoPeople();
  for (const text of ["1", "12", "123"]) {
    ann.edit(text);
    ann.publish(); // bob is offline
  }

  assert.equal(ann.receive(bob.latest), false);
  assert.equal(ann.isAheadOf(bob.latest), true);
  assert.equal(bob.receive(ann.latest), true);
  assert.equal(bob.text, "123");
});

test("a language switch survives when the other person is typing", () => {
  for (const switcher of [0, 1]) {
    const people = twoPeople();
    people[switcher].edit("print(1)", "python");
    people[1 - switcher].edit("one\ntwo\nthree four\n");
    settle(...people);

    assert.deepEqual(people.map((person) => [person.language, person.text]), Array(2).fill(["python", "print(1)"]));
  }
});

test("a broken event is ignored", () => {
  const [ann] = twoPeople();
  assert.equal(ann.receive({ type: "evalo_code_change" }), false);
  assert.equal(ann.receive({ code: { text: "x" }, version: 9, writer: "b" }), false);
  assert.equal(ann.receive({ code: "x", version: "9", writer: "b" }), false);
  assert.equal(ann.text, STARTER);
});
