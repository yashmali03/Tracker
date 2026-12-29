// @vitest-environment jsdom
import { it, expect } from "vitest";
import { parsePair, payload } from "../src/Pairing";
const code = "AABBCCDDEEFF01234567-12345678";
it.each(["10.3.0.2", "172.16.9.3", "172.31.255.34", "192.168.1.3"])(
  "pairs a private address %s",
  (host) => {
    expect(parsePair(payload(host, code))).toEqual({ host, code });
  },
);
it.each([
  "8.8.8.8",
  "127.0.0.1",
  "172.32.0.1",
  "10.1.1.256",
  "192.168.01.3",
  "desktop.local",
  "user@host",
  "10.1.2.4:90",
])("rejects address %s", (host) => {
  expect(parsePair(payload(host, code))).toBeUndefined();
});
it("rejects other QR formats and incomplete secrets", () => {
  for (const raw of [
    "https://example.org",
    "ARK1|192.168.1.2|1234",
    payload("10.0.0.1", code) + "|extra",
  ])
    expect(parsePair(raw)).toBeUndefined();
});
