import test from "node:test";
import assert from "node:assert/strict";
import { routeEmployee } from "./company-workforce.mjs";
const profiles = [
  { slug: "rd-head", name: "RD HEAD" },
  { slug: "rd-marketing", name: "RD MARKETING MANAGER" },
  { slug: "rd-finance", name: "RD FINANCE MANAGER" }
];
test("Hindi employee names route correctly", () => {
  assert.equal(routeEmployee("आरडी मार्केटिंग, रिपोर्ट दो", profiles).slug, "rd-marketing");
  assert.equal(routeEmployee("आर डी हेड, आरडी फाइनेंस से पूछो", profiles).slug, "rd-head");
});
test("explicit selection and default remain available", () => {
  assert.equal(routeEmployee("रिपोर्ट दो", profiles, "rd-finance").slug, "rd-finance");
  assert.equal(routeEmployee("आज क्या हुआ?", profiles).slug, "rd-head");
  assert.equal(routeEmployee("RD HEAD, ask RD Marketing", profiles).slug, "rd-head");
});
