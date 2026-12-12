// @vitest-environment jsdom

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import AccountPanel from "../src/components/auth/AccountPanel";
import type { AuthUser } from "../src/lib/auth-client";

afterEach(cleanup);

const user: AuthUser = { id: "u1", email: "student@example.com" };

describe("AccountPanel", () => {
  it("shows the signed-in state when a session exists on mount", async () => {
    const getSessionUserImpl = vi.fn(async () => user);
    render(<AccountPanel getSessionUserImpl={getSessionUserImpl} />);

    expect(await screen.findByText(/Signed in as/)).toHaveTextContent("student@example.com");
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
  });

  it("shows the sign-in form when there is no session", async () => {
    const getSessionUserImpl = vi.fn(async () => null);
    render(<AccountPanel getSessionUserImpl={getSessionUserImpl} />);

    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
  });

  it("signs out and returns to the form", async () => {
    const getSessionUserImpl = vi.fn(async () => user);
    const signOutImpl = vi.fn(async () => ({ ok: true }));
    render(<AccountPanel getSessionUserImpl={getSessionUserImpl} signOutImpl={signOutImpl} />);

    fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));

    await waitFor(() => expect(signOutImpl).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
  });
});