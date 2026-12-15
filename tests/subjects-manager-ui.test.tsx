// @vitest-environment jsdom

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={typeof href === "string" ? href : "#"} {...rest}>{children}</a>
  ),
}));

import SubjectsManager from "../src/components/topics/SubjectsManager";
import { makeMockMaterials } from "../src/lib/materials-client";

afterEach(cleanup);

const render0 = (scenario: "populated" | "empty" | "loadFailure" = "populated") =>
  render(<SubjectsManager client={makeMockMaterials(scenario, 0)} />);

describe("SubjectsManager", () => {
  it("loads and lists subjects with their topics", async () => {
    render0("populated");
    expect(await screen.findByText("Introduction to Programming")).toBeInTheDocument();
    expect(screen.getByText("Loops")).toBeInTheDocument();
    expect(screen.getByText("Arrays")).toBeInTheDocument();
  });

  it("shows an empty state when there are no subjects", async () => {
    render0("empty");
    expect(await screen.findByText(/don't have any subjects yet/i)).toBeInTheDocument();
  });

  it("shows a load error with a retry button", async () => {
    render0("loadFailure");
    expect(await screen.findByText(/couldn't load your subjects/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("creates a subject", async () => {
    render0("empty");
    await screen.findByText(/don't have any subjects yet/i);
    fireEvent.change(screen.getByLabelText("New subject name"), { target: { value: "Algorithms" } });
    fireEvent.click(screen.getByRole("button", { name: "Add subject" }));
    expect(await screen.findByText("Algorithms")).toBeInTheDocument();
  });

  it("creates a topic under a subject", async () => {
    render0("populated");
    fireEvent.click(await screen.findByRole("button", { name: "Add a topic to Data Structures" }));
    fireEvent.change(screen.getByLabelText("New topic in Data Structures"), { target: { value: "Hash maps" } });
    fireEvent.click(screen.getByRole("button", { name: "Add topic" }));
    expect(await screen.findByText("Hash maps")).toBeInTheDocument();
  });

  it("renames a topic", async () => {
    render0("populated");
    fireEvent.click(await screen.findByRole("button", { name: "Rename topic Loops" }));
    fireEvent.change(screen.getByLabelText("Rename topic Loops"), { target: { value: "While loops" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("While loops")).toBeInTheDocument();
  });

  it("deletes a topic through the confirmation dialog", async () => {
    render0("populated");
    fireEvent.click(await screen.findByRole("button", { name: "Delete topic Loops" }));

    expect(await screen.findByRole("dialog", { name: "Delete topic" })).toBeInTheDocument();
    expect(screen.getByText(/2 attempts and 2 evaluations/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Confirm topic name"), { target: { value: "Loops" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete topic" }));

    await waitFor(() => expect(screen.queryByText("Loops")).toBeNull());
  });
});