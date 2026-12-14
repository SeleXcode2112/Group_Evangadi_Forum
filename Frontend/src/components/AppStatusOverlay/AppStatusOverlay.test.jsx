import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AppStatusOverlay from "./AppStatusOverlay.jsx";

function NavigationHarness() {
  const navigate = useNavigate();
  return (
    <>
      <AppStatusOverlay />
      <button type="button" onClick={() => navigate("/dashboard")}>
        Go to Dashboard
      </button>
      <Routes>
        <Route path="/" element={<div>Home</div>} />
        <Route path="/dashboard" element={<div>Dashboard</div>} />
      </Routes>
    </>
  );
}

describe("AppStatusOverlay", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("shows initial loader for 0.8 seconds when opening the website and hides after 0.8s", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <AppStatusOverlay />
      </MemoryRouter>,
    );

    expect(screen.getByText("Loading Evangadi Forum...")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(799);
    });
    expect(screen.getByText("Loading Evangadi Forum...")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(
      screen.queryByText("Loading Evangadi Forum..."),
    ).not.toBeInTheDocument();
  });

  it("shows loader for 0.1 seconds when opening another page after initial open", () => {
    sessionStorage.setItem("evangadi_initial_splash_shown", "1");

    render(
      <MemoryRouter initialEntries={["/"]}>
        <NavigationHarness />
      </MemoryRouter>,
    );

    expect(
      screen.queryByText("Loading questions & answers..."),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Go to Dashboard" }));

    expect(
      screen.getByText("Loading questions & answers..."),
    ).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(99);
    });
    expect(
      screen.getByText("Loading questions & answers..."),
    ).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(
      screen.queryByText("Loading questions & answers..."),
    ).not.toBeInTheDocument();
  });

  it("shows slow connection loader on app:network slow event and clears on healthy", () => {
    sessionStorage.setItem("evangadi_initial_splash_shown", "1");

    render(
      <MemoryRouter initialEntries={["/"]}>
        <AppStatusOverlay />
      </MemoryRouter>,
    );

    act(() => {
      window.dispatchEvent(
        new CustomEvent("app:network", { detail: { type: "slow" } }),
      );
    });

    expect(
      screen.getByText("Loading questions & answers..."),
    ).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(
        new CustomEvent("app:network", { detail: { type: "healthy" } }),
      );
    });

    expect(
      screen.queryByText("Loading questions & answers..."),
    ).not.toBeInTheDocument();
  });

  it("shows unstable connection state with Retry button and recovers when online", () => {
    sessionStorage.setItem("evangadi_initial_splash_shown", "1");

    render(
      <MemoryRouter initialEntries={["/"]}>
        <AppStatusOverlay />
      </MemoryRouter>,
    );

    act(() => {
      window.dispatchEvent(
        new CustomEvent("app:network", { detail: { type: "unstable" } }),
      );
    });

    expect(
      screen.getByText("Connection is unstable or offline"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Retry connection/i }),
    ).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new Event("online"));
    });

    expect(
      screen.queryByText("Connection is unstable or offline"),
    ).not.toBeInTheDocument();
  });
});
