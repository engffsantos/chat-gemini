import test from "node:test";
import assert from "node:assert/strict";
import { triageZap } from "../scripts/security/triage-zap.mjs";

const instance = (uri, evidence = "") => ({
  uri: "http://127.0.0.1:4174" + uri,
  method: "GET",
  evidence,
});
const report = (alerts) => ({ site: [{ alerts }] });
const warning = (pluginid, instances, riskcode = "0") => ({
  pluginid,
  alertRef: pluginid === "10049" ? "10049-1" : pluginid,
  riskcode,
  instances,
});
const vendor = "The code in this file is generated from files in ./src/";
const logs = (ids) =>
  ids.map((id) => `WARN-NEW: known [${id}] x 1`).join("\n") +
  "\nFAIL-NEW: 0\tFAIL-INPROG: 0\tWARN-NEW: " +
  ids.length +
  "\tWARN-INPROG: 0\tINFO: 0\tIGNORE: 0\tPASS: 65";

test("ZAP preserves known informational observations without suppressing other warnings", () => {
  const alerts = [
    warning("10027", [
      instance("/vendor/marked/marked.umd.js", "is generated from files in ./src/"),
    ]),
    warning("10049", [instance("/styles.css")]),
  ];
  const result = triageZap(report(alerts), logs(["10027", "10049"]), vendor);
  assert.deepEqual(
    result.map((a) => a.pluginid),
    ["10027", "10049"],
  );
  assert.throws(
    () => triageZap(report(alerts), logs(["10027", "10049", "90004"]), vendor),
    /90004/,
  );
});

test("ZAP fails closed for unreviewed evidence, new paths, elevated severity or incomplete report", () => {
  for (const alert of [
    warning("10027", [instance("/vendor/marked/marked.umd.js", "ADMIN password")]),
    warning("10027", [instance("/app.js", "is generated from files in ./src/")]),
    warning("10049", [instance("/api/session")]),
    warning("10049", [instance("/styles.css")], "2"),
  ])
    assert.throws(() => triageZap(report([alert]), logs([alert.pluginid]), vendor));
  assert.throws(() => triageZap(report([]), logs(["10027"]), vendor));
  assert.throws(() => triageZap(report([]), "incomplete scanner output", vendor));
});
