import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { describe, it, expect, vi, beforeEach } from "vitest";
import Sidebar from "./Sidebar";
import { useAuth } from "../../contexts/AuthContext";

vi.mock("../../contexts/AuthContext", () => ({
    useAuth: vi.fn(),
}));

function LocationDisplay() {
    const location = useLocation();
    return (
        <div data-testid="location-display">
            {location.pathname}
            {location.state?.memberId ? `:${location.state.memberId}` : ""}
        </div>
    );
}

describe("Sidebar profile click behavior", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("navigates to /members/profile with memberId state when clicking the sidebar profile name or avatar", () => {
        const onCloseMobile = vi.fn();
        useAuth.mockReturnValue({
            user: {
                id: 42,
                firstName: "ABCD",
                lastName: "EFGH",
                bio: "learn grow win TOGETHER",
            },
            logout: vi.fn(),
            updateUser: vi.fn(),
        });

        render(
            <MemoryRouter initialEntries={["/dashboard"]}>
                <Sidebar isMobileOpen={true} onCloseMobile={onCloseMobile} />
                <Routes>
                    <Route path="*" element={<LocationDisplay />} />
                </Routes>
            </MemoryRouter>,
        );

        expect(screen.getByTestId("location-display")).toHaveTextContent(
            "/dashboard",
        );

        fireEvent.click(screen.getByText("ABCD EFGH"));

        expect(screen.getByTestId("location-display")).toHaveTextContent(
            "/members/profile:42",
        );
        expect(onCloseMobile).toHaveBeenCalledTimes(1);
        expect(
            screen.queryByRole("dialog", { name: /edit profile/i }),
        ).not.toBeInTheDocument();
    });

    it("falls back to opening ProfileModal when user has no id", () => {
        useAuth.mockReturnValue({
            user: {
                firstName: "Guest",
                lastName: "User",
            },
            logout: vi.fn(),
            updateUser: vi.fn(),
        });

        render(
            <MemoryRouter initialEntries={["/dashboard"]}>
                <Sidebar />
            </MemoryRouter>,
        );

        fireEvent.click(
            screen.getByRole("button", { name: /view your profile/i }),
        );

        expect(
            screen.getByRole("dialog", { name: /edit profile/i }),
        ).toBeInTheDocument();
    });
});
