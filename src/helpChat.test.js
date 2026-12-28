import React, { act } from "react";
import { createRoot } from "react-dom/client";
import HelpPage from "./HelpPage.jsx";
import { retrieveHelpEntries, helpContext, plainText } from "./helpChat.js";
import { ABOUT_FEATURES } from "./about.js";

describe("help chat retrieval", () => {
  test("a check-in question finds the check-in entry first", () => {
    const hits = retrieveHelpEntries("How do I save a check-in?", ABOUT_FEATURES);
    expect(hits[0].id).toBe("check-ins");
  });

  test("returns at most k entries, best first", () => {
    const hits = retrieveHelpEntries("roth conversion tax bracket", ABOUT_FEATURES, 2);
    expect(hits.length).toBeLessThanOrEqual(2);
    expect(hits.length).toBeGreaterThan(0);
  });

  test("an empty or stop-word-only question matches nothing", () => {
    expect(retrieveHelpEntries("", ABOUT_FEATURES)).toEqual([]);
    expect(retrieveHelpEntries("what is the", ABOUT_FEATURES)).toEqual([]);
  });

  test("an off-topic question matches nothing, so no AI call is needed", () => {
    expect(retrieveHelpEntries("zebra xylophone", ABOUT_FEATURES)).toEqual([]);
  });

  test("context drops style blocks and tags and caps length", () => {
    const entry = { id: "x", title: "T", body: "<style>.a{color:red}</style><p>Hello <b>world</b></p>" + "z".repeat(5000) };
    expect(plainText(entry.body)).not.toMatch(/color:red|<p>/);
    const ctx = helpContext([entry], 100);
    expect(ctx.startsWith("[x] T\nHello world")).toBe(true);
    expect(ctx.length).toBeLessThan(150);
  });
});

describe("Help page search", () => {
  const titlesFor = (query) => {
    const root = createRoot(document.body.appendChild(document.createElement("div")));
    act(() => root.render(<HelpPage entries={ABOUT_FEATURES} onClose={() => {}} />));
    const box = document.querySelector(".hp-search");
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(box, query);
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const titles = [...document.querySelectorAll(".hp-topic h3")].map((h) => h.textContent);
    act(() => root.unmount());
    return titles;
  };
  const irmaa = ABOUT_FEATURES.find((e) => e.id === "irmaa").title;

  test("a full question finds topics by its words", () => {
    expect(titlesFor("How does a Roth conversion affect Medicare premiums?")).toContain(irmaa);
  });

  test("a keyword still works, and nonsense still matches nothing", () => {
    expect(titlesFor("IRMAA")).toContain(irmaa);
    expect(titlesFor("zebra xylophone")).toEqual([]);
  });
});
