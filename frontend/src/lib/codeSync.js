import * as Y from "yjs";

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
 * The code in the document that both people share. Yjs merges their typing letter by letter.
 * Until somebody types, there is only the starter code, which both sides have.
 */
export class SharedCode {
  #doc;
  #choice; // the language, and how often each language was reset
  #texts;
  #starterCode;

  constructor(doc, starterCode = {}) {
    this.#doc = doc;
    this.#choice = doc.getMap("choice");
    this.#texts = doc.getMap("texts");
    this.#starterCode = starterCode;
  }

  get language() {
    const language = this.#choice.get("language");
    return Object.hasOwn(this.#starterCode, language) ? language : "javascript";
  }

  get text() {
    return this.#texts.get(this.#name)?.toString() ?? this.#starterCode[this.language] ?? "";
  }

  edit(text) {
    const { start, end, text: typed } = diffRange(this.text, text);
    if (start === end && !typed) return;

    if (!this.#texts.has(this.#name)) this.#begin();
    const shared = this.#texts.get(this.#name);
    this.#doc.transact(() => {
      shared.delete(start, end - start);
      shared.insert(start, typed);
    });
  }

  changeLanguage(language) {
    this.#choice.set("language", language);
  }

  reset() {
    this.#choice.set(this.language, this.#resets + 1);
  }

  get #resets() {
    return this.#choice.get(this.language) ?? 0;
  }

  // every reset starts a new text, so two resets at the same moment are the same as one
  get #name() {
    return `${this.language} ${this.#resets}`;
  }

  // Both people may type their first letter at the same moment. The same clientID makes both copies of the starter code one.
  #begin() {
    const languages = Object.keys(this.#starterCode);
    const starter = new Y.Doc();
    starter.clientID = this.#resets * (languages.length + 1) + languages.indexOf(this.language) + 1;
    starter.getMap("texts").set(this.#name, new Y.Text(this.text));
    Y.applyUpdate(this.#doc, Y.encodeStateAsUpdate(starter));
  }
}
