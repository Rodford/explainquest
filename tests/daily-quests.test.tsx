// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, render, screen, cleanup, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import DailyQuests from "@/components/DailyQuests";
import { studyFetch } from "@/lib/auth-client";
import { ToastProvider } from "@/components/toast/ToastProvider";

vi.mock("@/lib/auth-client", () => ({ studyFetch: vi.fn() }));
afterEach(cleanup);
const day = { date:"2026-12-13", timezone:"UTC", level:1, xp:0, levelSize:100, quests:[] };
const quest = { id:"q", topicId:"t", title:"Loops", status:"open" };

it("ignores a late response after changing the selected quest", async () => {
  let resolve!: (response: Response) => void;
  vi.mocked(studyFetch)
    .mockReturnValueOnce(new Promise<Response>(done => { resolve = done; }))
    .mockResolvedValueOnce(Response.json({...day, quests:[quest]}));
  const view = render(<DailyQuests practice={{quest:"old", topicId:"old"}} />);
  view.rerender(<DailyQuests />);
  expect(await screen.findByText("Loops")).toBeVisible();
  await act(async () => { resolve(new Response(null, {status:401})); });
  expect(screen.getByText("Loops")).toBeVisible();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("loads, retries a failure and handles an empty day", async () => {
  vi.mocked(studyFetch).mockRejectedValueOnce(new Error()).mockResolvedValueOnce(Response.json(day));
  render(<DailyQuests />);
  expect(screen.getByText(/Loading quests/)).toBeVisible();
  fireEvent.click(await screen.findByText("Try again"));
  expect(await screen.findByText(/No quests yet/)).toBeVisible();
});
it.each([401,404])("does not open practice on HTTP %i", async status => {
  vi.mocked(studyFetch).mockResolvedValueOnce(new Response(null, {status}));
  render(<DailyQuests practice={{quest:"q",topicId:"t"}} />);
  expect(await screen.findByRole("alert")).toHaveTextContent(status === 401 ? /Sign in/ : /unavailable/);
  expect(screen.queryByRole("textbox")).toBeNull();
});
it("rejects mismatched practice links", async () => {
  vi.mocked(studyFetch).mockResolvedValueOnce(Response.json({...day,quests:[quest]}));
  render(<DailyQuests practice={{quest:"q",topicId:"different"}} />);
  expect(await screen.findByRole("alert")).toHaveTextContent(/does not match/);
  expect(screen.queryByRole("textbox")).toBeNull();
});
it("links the selected topic and quest and shows persisted level progress", async () => {
  vi.mocked(studyFetch).mockResolvedValueOnce(Response.json({...day, quests:[quest], level:2, xp:150}));
  render(<DailyQuests />);
  expect(await screen.findByText("Loops")).toHaveAttribute("href","/explain?topic=t&quest=q");
  expect(screen.getByText("Level 2 · 150 XP")).toBeVisible();
  expect(screen.getByRole("progressbar")).toHaveAttribute("value","50");
});
it("refreshes saved progress after submission and keeps the resulting feedback", async () => {
  vi.mocked(studyFetch)
    .mockResolvedValueOnce(Response.json({...day,quests:[quest]}))
    .mockResolvedValueOnce(Response.json({attemptId:"a",evaluation:{
      summary:"Good",strengths:[],gaps:[],followUpQuestion:"What stops it?",matchScore:75,needsMoreContext:false
    }}))
    .mockResolvedValueOnce(Response.json({...day,quests:[{...quest,status:"completed"}],xp:50}));
  render(<ToastProvider><DailyQuests practice={{quest:"q",topicId:"t"}} /></ToastProvider>);
  fireEvent.change(await screen.findByLabelText("Your explanation of Loops"),{target:{value:"Loops repeat."}});
  fireEvent.click(screen.getByText("Submit for feedback"));
  expect(await screen.findByText("Level 1 · 50 XP")).toBeVisible();
  expect(screen.getByText("What stops it?")).toBeVisible();
  expect(screen.getByRole("progressbar")).toHaveAttribute("value","50");
  expect(screen.getByText("Quest completed")).toBeDisabled();
});
