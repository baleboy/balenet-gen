import assert from "node:assert/strict";
import { test } from "node:test";
import { makeTopic, parseTopics, validateMetadata } from "../src/content.ts";
import { parseMarkdown, splitFrontMatter } from "../src/markdown.ts";

test("front matter values are trimmed strings; colons in values are kept", () => {
    const { metadata, body } = splitFrontMatter("---\ntitle:  A: B \ndate: 2026-10-25\n---\nHello\n");
    assert.deepEqual(metadata, { title: "A: B", date: "2026-10-25" });
    assert.equal(body, "Hello\n");
});

test("text without front matter is all body", () => {
    assert.deepEqual(splitFrontMatter("# Hi\n"), { metadata: {}, body: "# Hi\n", hasFrontMatter: false });
});

test("blank lines before the opening fence are ignored", () => {
    const { metadata, body, hasFrontMatter } = splitFrontMatter("\n  \n---\ntitle: T\n---\nHello\n");
    assert.equal(hasFrontMatter, true);
    assert.deepEqual(metadata, { title: "T" });
    assert.equal(body, "Hello\n");
});

test("metadata validation names each missing or malformed field", () => {
    assert.deepEqual(validateMetadata("post", { title: "T", date: "2026-01-31" }), []);
    assert.deepEqual(validateMetadata("post", { date: "31/01/2026" }), [
        'missing "title" (e.g. "title: My title")',
        '"date" must be YYYY-MM-DD, got "31/01/2026"',
    ]);
    assert.deepEqual(validateMetadata("project", { title: "T", order: "high" }), [
        'missing "image" (e.g. "image: header.jpg")',
        '"order" must be an integer, got "high"',
    ]);
});

test("youtube links ending in #embed become an embedded player", () => {
    const { html } = parseMarkdown("[Video](https://www.youtube.com/watch?v=abc_123#embed)");
    assert.match(html, /<iframe src="https:\/\/www\.youtube\.com\/embed\/abc_123"/);
    assert.doesNotMatch(html, /<a /);
});

test("other links are left alone", () => {
    const { html } = parseMarkdown("[Video](https://www.youtube.com/watch?v=abc)");
    assert.match(html, /<a href="https:\/\/www\.youtube\.com\/watch\?v=abc">Video<\/a>/);
});

test("standalone images are not wrapped in a paragraph", () => {
    assert.equal(parseMarkdown("![Alt](a.png)").html.trim(), '<img src="a.png" alt="Alt">');
    assert.match(parseMarkdown("Text ![Alt](a.png)").html, /^<p>Text <img/);
});

test("tables are wrapped in a scrolling container", () => {
    const { html } = parseMarkdown("Before\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\nAfter");
    assert.match(html, /<div class="table-container">\s*<table>[^]*<\/table>\s*<\/div>\s*<p>After<\/p>/);
});

test("headings get unique ids made from their text", () => {
    const { html } = parseMarkdown("## How I *write*\n\n## [Setup](a.html): `npm`!\n\n## Setup npm\n\n## ???");
    assert.deepEqual(
        [...html.matchAll(/<h2 id="([^"]*)">/g)].map((m) => m[1]),
        ["how-i-write", "setup-npm", "setup-npm-2", "section"],
    );
});

test("topics are slugged, capitalized and deduplicated", () => {
    assert.deepEqual(
        parseTopics("Gaming, VR, gaming, ,Retro_Games").map((t) => [t.slug, t.displayName]),
        [["gaming", "Gaming"], ["vr", "Vr"], ["retro-games", "Retro_Games"]],
    );
    // Matches Swift's String.capitalized, which the site used before
    assert.deepEqual(
        ["e-mail", "rock'n'roll", "3d printing", "dé jà"].map((name) => makeTopic(name)?.displayName),
        ["E-Mail", "Rock'n'roll", "3D Printing", "Dé Jà"],
    );
    assert.equal(makeTopic("gaming")?.colorClass, "topic-green");
});
