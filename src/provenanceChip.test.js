import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { ProvenanceChip, ProvenanceContext, useProvenanceValue, createUserEdited } from "./provenanceChip.jsx";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function renderToText(node) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => { root.render(node); });
  const text = document.body.textContent || "";
  act(() => { root.unmount(); });
  container.remove();
  document.body.innerHTML = "";
  return text;
}

test("a placeholder field is labelled Placeholder", () => {
  expect(renderToText(<ProvenanceChip isEdited={false} />)).toContain("Placeholder");
});

test("an edited field is labelled Your Input", () => {
  expect(renderToText(<ProvenanceChip isEdited={true} />)).toContain("Your Input");
});

test("a field with no provenance renders nothing rather than guessing", () => {
  expect(renderToText(<ProvenanceChip isEdited={null} />).trim()).toBe("");
  expect(renderToText(<ProvenanceChip isEdited={undefined} />).trim()).toBe("");
});

function Probe({ path }) {
  const v = useProvenanceValue(path);
  return <span>{String(v)}</span>;
}

test("useProvenanceValue reads a top-level field", () => {
  const map = { port: true, sp: false };
  const text = renderToText(
    <ProvenanceContext.Provider value={map}><Probe path="port" /></ProvenanceContext.Provider>
  );
  expect(text).toBe("true");
});

test("useProvenanceValue reads a nested field", () => {
  const map = { spouse: { ssb: true } };
  const text = renderToText(
    <ProvenanceContext.Provider value={map}><Probe path="spouse.ssb" /></ProvenanceContext.Provider>
  );
  expect(text).toBe("true");
});

test("useProvenanceValue returns null for a path the map does not cover", () => {
  const text = renderToText(
    <ProvenanceContext.Provider value={{ port: true }}><Probe path="nonexistent" /></ProvenanceContext.Provider>
  );
  expect(text).toBe("null");
});

test("createUserEdited marks a fresh profile as all placeholder", () => {
  const edited = createUserEdited({ port: 1, spouse: { ssb: 0 }, accounts: [{ balance: 0 }] }, false);
  expect(edited.port).toBe(false);
  expect(edited.spouse.ssb).toBe(false);
  expect(edited.accounts[0].balance).toBe(false);
});

test("createUserEdited marks a profile loaded from storage as all your input", () => {
  const edited = createUserEdited({ port: 1, spouse: { ssb: 0 }, accounts: [{ balance: 0 }] }, true);
  expect(edited.port).toBe(true);
  expect(edited.spouse.ssb).toBe(true);
  expect(edited.accounts[0].balance).toBe(true);
});
