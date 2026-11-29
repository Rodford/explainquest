// @vitest-environment jsdom

import React from "react";
import { describe, it, expect, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import AITestPage from "../src/app/ai-test/page";

afterEach(() => {
  cleanup();
});

describe("AI Evaluation Playground", () => {
  it("renders the AI playground", () => {
    render(<AITestPage />);

    expect(
      screen.getByRole("heading", {
        name: "AI Evaluation Playground",
      })
    ).toBeInTheDocument();
  });

  it("disables evaluation when the explanation is empty", () => {
    render(<AITestPage />);

    expect(
      screen.getByRole("button", {
        name: "Evaluate Explanation",
      })
    ).toBeDisabled();
  });

  it("loads a correct sample explanation", () => {
    render(<AITestPage />);

    fireEvent.click(
      screen.getByRole("button", { name: /^Correct$/ })
    );

    const explanation = screen.getByLabelText(
    "Student Explanation"
    ) as HTMLTextAreaElement;

    expect(explanation.value).toContain("Encapsulation");

    expect(
      screen.getByRole("button", {
        name: "Evaluate Explanation",
      })
    ).toBeEnabled();
  });

  it("clears reference notes for the missing notes scenario", () => {
    render(<AITestPage />);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Missing Notes",
      })
    );

    expect(
      screen.getByLabelText("Reference Notes")
    ).toHaveValue("");
  });
});