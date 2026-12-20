// `node --import tests/helpers/fake-clock.mjs`: the clock starts at $FAKE_NOW and
// moves $FAKE_TICK ms on every read (Date.now() or new Date()), so date ranges,
// timestamps and durations are fixed but still depend on how they are computed.
const base = Date.parse(process.env.FAKE_NOW);
const tick = Number(process.env.FAKE_TICK ?? 0);
let reads = 0;
const next = () => base + tick * reads++;

const RealDate = Date;
class FakeDate extends RealDate {
  constructor(...args) {
    if (args.length === 0) super(next());
    else super(...args);
  }
  static now() {
    return next();
  }
}
globalThis.Date = FakeDate;
