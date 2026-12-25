import React from "react";
import ReactDOM from "react-dom";
import { renderToString } from "react-dom/server";
import AiRAForecaster from "./App";

// After a release the cached results are dropped, so the app runs on load. That run must see the saved
// plan, not the defaults: the very first render has to hold the saved values already.
test("the first render already uses the saved plan", () => {
  const year = new Date().getFullYear() + 9;
  localStorage.setItem("aira_profile_v1", JSON.stringify({ dob: `${year - 63}-06-15`, retireAge: 63, endAge: 91, sp: 66_000, port: 750_000,
    accounts: [{ id: "1", category: "pretax", name: "401(k)", balance: 750_000, bucket: 2 }] }));
  const portal = jest.spyOn(ReactDOM, "createPortal").mockReturnValue(null);   // the server renderer has no portals
  const html = renderToString(<AiRAForecaster />);
  portal.mockRestore();
  localStorage.clear();
  expect(html).toContain(`Jun 15, ${year}`);
  expect(html).toContain("750,000");
});
