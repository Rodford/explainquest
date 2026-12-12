// @vitest-environment jsdom

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import AuthForm from "../src/components/auth/AuthForm";
import type { AuthResult } from "../src/lib/auth-client";

afterEach(cleanup);

const activeResult: AuthResult = { ok: true, status: "active", user: { id: "u1", email: "s@example.com" } };

const setEmail = (v: string) => fireEvent.change(screen.getByLabelText("Email"), { target: { value: v } });
const setPassword = (v: string) => fireEvent.change(screen.getByLabelText("Password"), { target: { value: v } });

describe("AuthForm validation", () => {
  it("shows inline errors for missing email and password", () => {
    const signInImpl = vi.fn();
    render(<AuthForm signInImpl={signInImpl} />);

    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(screen.getByText("Enter your email.")).toBeInTheDocument();
    expect(screen.getByText("Enter your password.")).toBeInTheDocument();
    expect(signInImpl).not.toHaveBeenCalled();
  });

  it("rejects an invalid email format", () => {
    const signInImpl = vi.fn();
    render(<AuthForm signInImpl={signInImpl} />);

    setEmail("not-an-email");
    setPassword("a-password");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(signInImpl).not.toHaveBeenCalled();
  });

  it("requires at least 12 characters for a new password on sign-up", () => {
    const signUpImpl = vi.fn();
    render(<AuthForm initialMode="sign-up" signUpImpl={signUpImpl} />);

    setEmail("s@example.com");
    setPassword("short");
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByText("Use at least 12 characters.")).toBeInTheDocument();
    expect(signUpImpl).not.toHaveBeenCalled();
  });
});

describe("AuthForm submission", () => {
  it("calls onAuthenticated on a successful sign-in", async () => {
    const signInImpl = vi.fn(async () => activeResult);
    const onAuthenticated = vi.fn();
    render(<AuthForm signInImpl={signInImpl} onAuthenticated={onAuthenticated} />);

    setEmail("s@example.com");
    setPassword("a-real-password");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledWith({ id: "u1", email: "s@example.com" }));
  });

  it("shows a form error for invalid credentials and does not authenticate", async () => {
    const signInImpl = vi.fn(async (): Promise<AuthResult> => ({
      ok: false,
      kind: "invalid",
      message: "Those details didn't work. Check your email and password.",
    }));
    const onAuthenticated = vi.fn();
    render(<AuthForm signInImpl={signInImpl} onAuthenticated={onAuthenticated} />);

    setEmail("s@example.com");
    setPassword("wrong-password");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Those details didn't work.");
    expect(onAuthenticated).not.toHaveBeenCalled();
  });

  it("shows the confirmation message when sign-up is pending", async () => {
    const signUpImpl = vi.fn(async (): Promise<AuthResult> => ({
      ok: true,
      status: "pending",
      message: "Check your email to confirm your account, then sign in.",
    }));
    render(<AuthForm initialMode="sign-up" signUpImpl={signUpImpl} />);

    setEmail("s@example.com");
    setPassword("a-long-enough-password");
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Check your email to confirm");
  });

  it("prevents a second submit while one is in flight", async () => {
    let resolve: (r: AuthResult) => void = () => {};
    const pending = new Promise<AuthResult>((r) => {
      resolve = r;
    });
    const signInImpl = vi.fn(() => pending);
    render(<AuthForm signInImpl={signInImpl} />);

    setEmail("s@example.com");
    setPassword("a-real-password");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    const busy = screen.getByRole("button", { name: "Signing in..." });
    expect(busy).toBeDisabled();
    fireEvent.click(busy); // second click should be ignored

    expect(signInImpl).toHaveBeenCalledTimes(1);
    resolve(activeResult);
    await waitFor(() => expect(signInImpl).toHaveBeenCalledTimes(1));
  });
});