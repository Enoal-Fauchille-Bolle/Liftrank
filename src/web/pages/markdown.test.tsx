import { renderToString } from "hono/jsx/dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "./markdown.tsx";

const show = (text: string, writing = false) =>
  renderToString(<Markdown text={text} writing={writing} />);

describe("blocks", () => {
  it("writes paragraphs, their line breaks and headings", () => {
    expect(show("## Title ##\nOne\ntwo\n\nThree")).toBe(
      "<h3>Title</h3><p>One<br/>two</p><p>Three</p>",
    );
  });

  it("keeps the levels of headings below the title of the page", () => {
    expect(show("# A\n## B\n### C\n###### D")).toBe(
      "<h2>A</h2><h3>B</h3><h4>C</h4><h4>D</h4>",
    );
  });

  it("writes lists, one inside another", () => {
    expect(show("- a\n- b\n  - c\n\n- d\n\nEnd")).toBe(
      "<ul><li>a</li><li>b<ul><li>c</li></ul></li><li>d</li></ul><p>End</p>",
    );
    expect(show("3. a\n4. b\n   more\n- c")).toBe(
      '<ol start="3"><li>a</li><li>b<br/>more</li></ol><ul><li>c</li></ul>',
    );
  });

  it("writes an item with several paragraphs", () => {
    expect(show("1. a\n\n   b\n2. c")).toBe(
      "<ol><li>a<p>b</p></li><li>c</li></ol>",
    );
  });

  it("writes tables, with their alignment and missing cells", () => {
    const table = show(
      "Here:\n| A | B |\n|:--|--:|\n| 1 \\| 2 | **3** |\n| 4 |",
    );
    expect(table).toContain("<p>Here:</p>");
    expect(table).toContain('<th scope="col" style="text-align: left">A</th>');
    expect(table).toContain('<td style="text-align: left">1 | 2</td>');
    expect(table).toContain(
      '<td style="text-align: right"><strong>3</strong></td>',
    );
    expect(table).toContain('<td style="text-align: right"></td>');
  });

  it("writes code as it is, even before its end", () => {
    expect(show("```js\n**a** <b>\n\n- c\n```\nEnd")).toBe(
      '<pre tabindex="0"><code>**a** &lt;b&gt;\n\n- c</code></pre><p>End</p>',
    );
    expect(show("~~~\na")).toBe('<pre tabindex="0"><code>a</code></pre>');
  });

  it("writes quotes and rules", () => {
    expect(show("> a\n> - b\n\n---")).toBe(
      "<blockquote><p>a</p><ul><li>b</li></ul></blockquote><hr/>",
    );
  });
});

describe("text", () => {
  it("writes bold, italics, struck text and code", () => {
    expect(show("**a *b*** _c_ ~~d~~ `e**f**` ***g***")).toBe(
      "<p><strong>a <em>b</em></strong> <em>c</em> <s>d</s> <code>e**f**</code> <strong><em>g</em></strong></p>",
    );
  });

  it("leaves marks that format nothing", () => {
    for (const text of [
      "2 * 3 * 4",
      "a_b_c",
      "3*4*5",
      "**open",
      "~5 kg~",
      "`x",
    ]) {
      expect(show(text)).toBe(`<p>${text}</p>`);
    }
    expect(show("\\*a\\*")).toBe("<p>*a*</p>");
  });

  it("never lets HTML, a link or an image through", () => {
    expect(show("<img src=x onerror=alert(1)>")).toBe(
      "<p>&lt;img src=x onerror=alert(1)&gt;</p>",
    );
    expect(
      show("[site](https://a.example/?d=1) ![pic](https://a.example/p)"),
    ).toBe("<p>site (https://a.example/?d=1) pic</p>");
    expect(show("| <script> |\n|---|\n| <b>x</b><br>y |")).not.toMatch(
      /<script|<b>/,
    );
  });

  it("closes bold text still being written", () => {
    expect(show("a **b", true)).toBe("<p>a <strong>b</strong></p>");
    expect(show("a **", true)).toBe("<p>a</p>");
  });
});

it("stays fast and shallow on strange texts", () => {
  const start = performance.now();
  for (const piece of [
    "**a ",
    "*a",
    "`",
    "``a`",
    "[a](",
    "> ",
    "- ",
    "| ",
    "_a ",
  ]) {
    show(piece.repeat(15_000));
  }
  show(
    Array.from({ length: 300 }, (_, n) => `${" ".repeat(n * 2)}- a`).join("\n"),
  );
  expect(performance.now() - start).toBeLessThan(3000);
});
