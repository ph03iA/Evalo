// No React and no network in this file, so the tests can play both people.

const isHighSurrogate = (char) => char >= "\uD800" && char <= "\uDBFF";
const isLowSurrogate = (char) => char >= "\uDC00" && char <= "\uDFFF";

/** The one stretch that differs: replacing from[start, end) with `text` gives `to`. */
export const diffRange = (from, to) => {
  const shorter = Math.min(from.length, to.length);

  let start = 0;
  while (start < shorter && from[start] === to[start]) start += 1;
  if (isHighSurrogate(from[start - 1])) start -= 1; // never cut an emoji in half

  let tail = 0;
  while (tail < shorter - start && from[from.length - 1 - tail] === to[to.length - 1 - tail]) tail += 1;
  if (isLowSurrogate(from[from.length - tail])) tail -= 1;

  return { start, end: from.length - tail, text: to.slice(start, to.length - tail) };
};

/**
 * Both people changed `base`. Keeps both edits when they are in different places.
 * shortcut: when they touch the same spot theirs wins, use a CRDT (Yjs) if two people must edit one line together.
 */
export const mergeCode = (base, mine, theirs) => {
  const myEdit = diffRange(base, mine);
  const theirEdit = diffRange(base, theirs);
  const insertMine = (shift) =>
    theirs.slice(0, myEdit.start + shift) + myEdit.text + theirs.slice(myEdit.end + shift);

  if (myEdit.start >= theirEdit.end) return insertMine(theirs.length - base.length);
  if (myEdit.end <= theirEdit.start) return insertMine(0);
  return theirs;
};

// The writer decides a tie, so both sides always pick the same winner.
const isNewer = (a, b) => a.version > b.version || (a.version === b.version && a.writer > b.writer);

const MAX_REMEMBERED_SENDS = 200;

/** One person's copy of the code that both people edit. */
export class SharedCode {
  text = "";
  language = "javascript";
  unsent = false; // `text` holds typing that was not sent yet

  latest; // newest state I sent or received
  #received; // newest state that came from the other side
  #sent = new Map(); // version -> state, my own sends

  constructor(clientId) {
    this.clientId = clientId;
    this.load("");
  }

  /** Starter code. The other side loads the same, so there is nothing to send. */
  load(text) {
    this.text = text;
    this.unsent = false;
    this.latest = this.#received = { code: text, language: this.language, version: 0, writer: "", builtOn: 0 };
    this.#sent.clear();
  }

  edit(text, language = this.language) {
    this.text = text;
    this.language = language;
    this.unsent = true;
  }

  /** Turns unsent typing into the next version. Returns the state to send; set `unsent` again if sending fails. */
  publish() {
    if (this.unsent) {
      this.latest = {
        code: this.text,
        language: this.language,
        version: this.latest.version + 1,
        writer: this.clientId,
        builtOn: this.#received.version,
      };
      this.#sent.set(this.latest.version, this.latest);
      if (this.#sent.size > MAX_REMEMBERED_SENDS) this.#sent.delete(this.#sent.keys().next().value);
      this.unsent = false;
    }
    return this.latest;
  }

  isAheadOf(update) {
    return isNewer(this.latest, update);
  }

  /** Takes over a newer state and keeps my unsent typing. Returns true when the editor must change. */
  receive({ code, language, version, writer, builtOn }) {
    if (typeof code !== "string" || !Number.isSafeInteger(version)) return false;
    const update = { code, language, version, writer, builtOn };
    if (!isNewer(update, this.latest)) return false;

    // Both sides started from my send that they already had, or else from the last one I got from them.
    // A wrong guess here loses or doubles typing when two updates cross or a send fails.
    const theyHad = builtOn > this.#received.version ? this.#sent.get(builtOn) : undefined;
    const base = theyHad ?? this.#received;
    this.latest = this.#received = update;

    const onlyISwitchedLanguage = language !== this.language && language === base.language;
    if (onlyISwitchedLanguage) {
      this.unsent = true;
      return false;
    }

    const text = language === this.language ? mergeCode(base.code, this.text, code) : code;
    const changed = text !== this.text || language !== this.language;

    this.text = text;
    this.language = language;
    this.unsent = text !== code;
    return changed;
  }
}
