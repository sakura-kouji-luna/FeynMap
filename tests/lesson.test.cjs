// Run with node --test tests/lesson.test.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
global.window = {};
require("../static/coach.js");
const { numeric, parse } = window.FeynCoach;
const ack = {label:"序列号与累计确认",summary:"ACK 表示期望收到的下一个字节序号。"};

test("区分 ACK 计算与乱序场景", () => {
  assert.equal(numeric(ack,"连续收到第 100 字节，返回 ACK=100。").kind,"conflict");
  assert.equal(numeric(ack,"连续收到第 100 字节，返回 ACK=101。").kind,"clear");
  assert.equal(numeric(ack,"乱序收到第 100 字节，返回 ACK=88。"),null);
  assert.equal(numeric(ack,"收到 100 个字节，返回 ACK=200。"),null);
});
test("可导和连续的推理方向", () => {
  const node = {label:"连续与可导"};
  assert.equal(numeric(node,"连续函数一定可导。").kind,"conflict");
  assert.equal(numeric(node,"连续函数不一定可导。"),null);
});
test("只在相同条件和单位下比较讲义数值", () => {
  const node={summary:"在标准大气压下，水的沸点是100摄氏度。"};
  assert.equal(numeric(node,"在标准大气压下，水的沸点是80摄氏度。").kind,"conflict");
  assert.equal(numeric(node,"在高原上，水的沸点是80摄氏度。"),null);
  assert.equal(numeric(node,"在标准大气压下，水的沸点是212华氏度。"),null);
});
test("云端不能将编造的原话当作纠错依据", () => {
  assert.throws(()=>parse('{"kind":"conflict","quote":"我是错的","fix":"检查原文"}',"不同的讲解"));
  assert.equal(parse('{"kind":"conflict","quote":"错误点","fix":"建议"}',"我的错误点").fix,"建议");
});
