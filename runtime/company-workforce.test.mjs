import test from "node:test";
import assert from "node:assert/strict";
import { routeEmployee, chooseDelegates, needsAssetService } from "./company-workforce.mjs";
const profiles = [
  { slug: "rd-head", name: "RD HEAD" },
  { slug: "rd-marketing", name: "RD MARKETING MANAGER", previous_profile: { name: "RD Marketing" } },
  { slug: "rd-ai-video-generation", name: "RD AI VIDEO GENERATION SPECIALIST" }
];
test("an explicitly addressed head handles requests mentioning a specialist", () => {
  assert.equal(routeEmployee("RD HEAD, ask RD Marketing for a report", profiles).slug, "rd-head");
});
test("legacy employee names still route", () => {
  assert.equal(routeEmployee("RD Marketing, give me a report", profiles).slug, "rd-marketing");
});
test("delegation excludes the head, duplicates and unknown employees", () => {
  const result = chooseDelegates([
    { employee_slug: "rd-head", task: "plan" },
    { employee_slug: "rd-marketing", task: "report" },
    { employee_slug: "rd-marketing", task: "repeat" },
    { employee_slug: "unknown", task: "other" }
  ], profiles);
  assert.deepEqual(result, [{ employee_slug: "rd-marketing", task: "report" }]);
});
test("video files require a service while storyboards remain text work", () => {
  assert.equal(needsAssetService("rd-ai-video-generation", "Generate a video"), true);
  assert.equal(needsAssetService("rd-ai-video-generation", "Prepare a video storyboard"), false);
});
