const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createRequire } = require("node:module");

const classId = "507f1f77bcf86cd799439012";

function fixture(existing = {}) {
  const writes = [];
  const original = {
    _id: classId,
    title: "HATHA",
    allowed_gender: "all",
    start_time: new Date("2026-12-15T11:00:00.000Z"),
    end_time: new Date("2026-12-15T12:00:00.000Z"),
    ...existing,
  };
  function Class(data) {
    Object.assign(this, data);
    this.save = async () => { writes.push({ op: "save", data }); return this; };
  }
  Class.findById = async () => original;
  Class.findByIdAndUpdate = async (_id, update) => {
    writes.push({ op: "update", data: update });
    return { ...original, ...update };
  };
  const filename = path.resolve(__dirname, "../controllers/classController.js");
  const realRequire = createRequire(filename);
  const mod = { exports: {} };
  const localRequire = (name) => {
    if (name === "../models/class") return Class;
    if (name === "../models/course") return { findOne: async () => ({ difficulty: 1 }) };
    if (name === "../models/reservation") return { find: () => ({ populate: async () => [] }) };
    if (name === "../models/lineNotificationOutbox") return { insertMany: async () => {} };
    if (["../models/user", "../models/classCatalog"].includes(name)) return {};
    return realRequire(name);
  };
  vm.runInNewContext(fs.readFileSync(filename, "utf8"), {
    exports: mod.exports, module: mod, require: localRequire, console: { log() {}, error() {} }, Date,
  }, { filename });
  const res = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  return { controller: mod.exports, res, writes };
}

test("create rejects a class that ends before it starts and saves nothing", async () => {
  const f = fixture();
  await f.controller.createClass({ body: {
    title: "HATHA", start_time: "2026-12-15T11:00:00.000Z", end_time: "2026-12-05T12:00:00.000Z",
  } }, f.res);
  assert.equal(f.res.statusCode, 400);
  assert.equal(f.res.body.code, "CLASS_END_BEFORE_START");
  assert.deepEqual(f.writes, []);
});

test("create accepts a one-hour class", async () => {
  const f = fixture();
  await f.controller.createClass({ body: {
    title: "HATHA", start_time: "2026-12-15T11:00:00.000Z", end_time: "2026-12-15T12:00:00.000Z",
  } }, f.res);
  assert.equal(f.res.statusCode, 201);
  assert.equal(f.writes.length, 1);
});

test("update rejects moving start past the stored end", async () => {
  const f = fixture();
  await f.controller.updateClass({ params: { id: classId }, body: { start_time: "2026-12-15T13:00:00.000Z" } }, f.res);
  assert.equal(f.res.statusCode, 400);
  assert.equal(f.res.body.code, "CLASS_END_BEFORE_START");
  assert.deepEqual(f.writes, []);
});

test("update accepts a valid new time range", async () => {
  const f = fixture();
  await f.controller.updateClass({ params: { id: classId }, body: {
    start_time: "2026-12-16T11:00:00.000Z", end_time: "2026-12-16T12:00:00.000Z",
  } }, f.res);
  assert.equal(f.res.statusCode, 200);
  assert.equal(f.writes[0].op, "update");
});

test("duplicate rejects an inverted range", async () => {
  const f = fixture();
  await f.controller.duplicateClass({ params: { id: classId }, body: {
    start_time: "2026-12-20T11:00:00.000Z", end_time: "2026-12-20T10:00:00.000Z",
  } }, f.res);
  assert.equal(f.res.statusCode, 400);
  assert.deepEqual(f.writes, []);
});
