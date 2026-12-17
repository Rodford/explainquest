// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import QuestProgress from "@/components/QuestProgress";

const bar = () => screen.getByRole("progressbar") as HTMLProgressElement;
const progress = (xp: number, levelSize = 100) => <QuestProgress xp={xp} levelSize={levelSize} />;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function advance(ms: number) {
  act(() => { vi.advanceTimersByTime(ms); });
}

it("shows saved XP immediately and does not replay unchanged rewards", () => {
  const view = render(progress(150));
  view.rerender(progress(150));
  expect(bar().value).toBe(50);
  expect(vi.getTimerCount()).toBe(0);
});

it("fills toward the confirmed XP while exposing the final accessible value", () => {
  const view = render(progress(0));
  view.rerender(progress(50));
  advance(200);
  expect(bar().value).toBeGreaterThan(0);
  expect(bar().value).toBeLessThan(50);
  expect(bar().getAttribute("aria-valuenow")).toBe("50");
  advance(500);
  expect(bar().value).toBe(50);
});

it("fills the old level before resetting at exactly 100 XP", () => {
  const view = render(progress(50));
  view.rerender(progress(100));
  advance(250);
  expect(bar().value).toBeGreaterThan(50);
  advance(400);
  expect(bar().value).toBe(100);
  advance(250);
  expect(bar().value).toBe(0);
});

it("uses the configured level size and carries remaining XP forward", () => {
  const view = render(progress(65, 80));
  view.rerender(progress(115, 80));
  advance(620);
  expect(bar().value).toBe(80);
  advance(280);
  expect(bar().value).toBeGreaterThan(0);
  expect(bar().value).toBeLessThan(35);
  advance(400);
  expect(bar().value).toBe(35);
});

it("skips motion when reduced motion is requested", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("prefers-reduced-motion") }));
  const view = render(progress(50));
  view.rerender(progress(100));
  expect(bar().value).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
});

it("stops a pending reward when XP is corrected or the panel unmounts", () => {
  const view = render(progress(0));
  view.rerender(progress(50));
  advance(100);
  view.rerender(progress(10));
  advance(1000);
  expect(bar().value).toBe(10);
  view.rerender(progress(60));
  expect(vi.getTimerCount()).toBeGreaterThan(0);
  view.unmount();
  expect(vi.getTimerCount()).toBe(0);
});
