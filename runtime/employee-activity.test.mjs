import test from "node:test";
import assert from "node:assert/strict";
import { employeeActivity } from "../assets/employee-activity.js";

test("activity uses recorded tasks and reports for each employee", () => {
  const rows = employeeActivity([{ id: "a", name: "A" }, { id: "b", name: "B" }],
    [{ id: "1", employee_id: "a", updated_at: "2026-12-01" },
      { id: "2", employee_id: "a", updated_at: "2026-12-03" }],
    [{ employee_id: "b", report_date: "2026-12-02" }]);
  assert.equal(rows[0].tasks[0].id, "2");
  assert.equal(rows[0].lastTaskUpdate, "2026-12-03");
  assert.equal(rows[1].lastReportDate, "2026-12-02");
  assert.equal(rows[1].lastTaskUpdate, null);
});
