import { maxConversionUnderCap } from "./maxConversionUnderCap";

// A linear stand-in for the real tax function: each $1 of conversion lifts MAGI
// by $1.50, on top of $100,000 of income that already exists.
const magiAtConv = (c) => 100_000 + 1.5 * c;
const CAP = 200_000;

test("a conversion that fits whole is returned unchanged at its own size", () => {
  // 100,000 + 1.5 x 50,000 = 175,000, inside the cap.
  expect(maxConversionUnderCap({ magiAtConv, convAmt: 50_000, capMagi: CAP })).toBe(50_000);
});

test("a conversion that overshoots is bisected to the largest size that fits", () => {
  // Largest c with 100,000 + 1.5c <= 200,000 is 66,666 (1.5 x 66,667 = 100,000.5).
  expect(maxConversionUnderCap({ magiAtConv, convAmt: 500_000, capMagi: CAP })).toBe(66_666);
});

test("an infinite request terminates instead of looping", () => {
  // hi is clamped to the cap, so the range stays finite and the search ends.
  expect(maxConversionUnderCap({ magiAtConv, convAmt: Infinity, capMagi: CAP })).toBe(66_666);
});

test("a conversion of zero is handed back untouched", () => {
  expect(maxConversionUnderCap({ magiAtConv, convAmt: 0, capMagi: CAP })).toBe(0);
});

test("a non-finite cap or amount never opens a search", () => {
  expect(maxConversionUnderCap({ magiAtConv, convAmt: NaN, capMagi: CAP })).toBeNaN();
  expect(maxConversionUnderCap({ magiAtConv, convAmt: 50_000, capMagi: NaN })).toBe(50_000);
});
