// The suite's expected values are for plans that start in 2026. Shift the clock back to
// the same day of 2026 once the real year moves on, or every fixture ages a year each
// January and the deploy gate fails. Time still runs, so timeouts and tokens behave.
// Year rollover itself is covered by yearRollover.test.js.
const RealDate = Date;
const now = new RealDate();
if (now.getFullYear() !== 2026) {
  const then = new RealDate(now);
  then.setFullYear(2026);
  const offset = then.getTime() - now.getTime();
  global.Date = class extends RealDate {
    constructor(...args) { if (args.length) super(...args); else super(RealDate.now() + offset); }
    static now() { return RealDate.now() + offset; }
  };
}
