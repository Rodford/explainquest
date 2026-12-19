// @vitest-environment jsdom

import React from "react";
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import InstructorClassWorkspace from "../src/components/classroom/InstructorClassWorkspace";
import StudentClassReader from "../src/components/classroom/StudentClassReader";
import { makeMockClassroom } from "../src/lib/classroom-client";

afterEach(cleanup);

describe("InstructorClassWorkspace", () => {
  it("lists classes, shows material for a selected class, and opens the new-material form", async () => {
    render(<InstructorClassWorkspace client={makeMockClassroom("instructor", 0)} />);

    const classButton = await screen.findByText("Intro to Computer Science");
    fireEvent.click(classButton);

    expect(await screen.findByText("Welcome and syllabus")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "New material" }));
    expect(await screen.findByLabelText("Title")).toBeInTheDocument();
  });

  it("shows the access-denied state", async () => {
    render(<InstructorClassWorkspace client={makeMockClassroom("instructorAccessDenied", 0)} />);
    expect(await screen.findByText(/Instructor access is required/)).toBeInTheDocument();
  });

  it("shows a save failure when a save fails", async () => {
    render(<InstructorClassWorkspace client={makeMockClassroom("instructorSaveFailure", 0)} />);

    fireEvent.click(await screen.findByText("Intro to Computer Science"));
    fireEvent.click(await screen.findByRole("button", { name: "New material" }));
    fireEvent.change(await screen.findByLabelText("Title"), { target: { value: "Attempt" } });
    fireEvent.click(screen.getByRole("button", { name: "Save material" }));

    expect(await screen.findByText(/Couldn't save your changes/)).toBeInTheDocument();
  });
});

describe("StudentClassReader", () => {
  it("lets a student open a class and read a material", async () => {
    render(<StudentClassReader client={makeMockClassroom("student", 0)} />);

    fireEvent.click(await screen.findByText("Intro to Computer Science"));
    fireEvent.click(await screen.findByText("Welcome and syllabus"));

    expect(await screen.findByText(/How this class works/)).toBeInTheDocument();
  });

  it("shows the empty state when an enrolled class has no material", async () => {
    render(<StudentClassReader client={makeMockClassroom("studentEmpty", 0)} />);

    fireEvent.click(await screen.findByText("Intro to Computer Science"));
    expect(await screen.findByText(/No material has been posted/)).toBeInTheDocument();
  });
});