import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import ProfileModal from "./ProfileModal";
import { useAuth } from "../../contexts/AuthContext";
import { userService } from "../../services/user/user.service";

vi.mock("../../contexts/AuthContext", () => ({
    useAuth: vi.fn(),
}));

vi.mock("../../services/user/user.service", () => ({
    userService: {
        updateProfile: vi.fn(),
        updateAvatar: vi.fn(),
        deleteAccount: vi.fn(),
    },
}));

const mockUser = {
    id: 7,
    firstName: "ABCD",
    lastName: "EFGH",
    email: "abcd@example.com",
    bio: "learn grow win TOGETHER",
};

describe("ProfileModal", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        useAuth.mockReturnValue({ logout: vi.fn() });
    });

    it("renders Profile and Delete Account tabs without the edit password feature", () => {
        render(
            <ProfileModal
                user={mockUser}
                onClose={vi.fn()}
                onUpdate={vi.fn()}
            />,
        );

        expect(screen.getByRole("tab", { name: /profile/i })).toBeInTheDocument();
        expect(
            screen.getByRole("tab", { name: /delete account/i }),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("tab", { name: /password/i }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByLabelText(/current password/i),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByLabelText(/new password/i),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: /update password/i }),
        ).not.toBeInTheDocument();
    });

    it("falls back to Profile tab if an unsupported initialTab is passed and saves profile updates", async () => {
        const onUpdate = vi.fn();
        userService.updateProfile.mockResolvedValueOnce({
            ...mockUser,
            firstName: "Updated",
        });

        render(
            <ProfileModal
                user={mockUser}
                initialTab="password"
                onClose={vi.fn()}
                onUpdate={onUpdate}
            />,
        );

        const firstNameInput = screen.getByLabelText(/first name/i);
        fireEvent.change(firstNameInput, { target: { value: "Updated" } });
        fireEvent.click(screen.getByRole("button", { name: /save changes/i }));

        await waitFor(() => {
            expect(userService.updateProfile).toHaveBeenCalledWith({
                firstName: "Updated",
                lastName: "EFGH",
                bio: "learn grow win TOGETHER",
            });
        });
        expect(onUpdate).toHaveBeenCalledTimes(1);
    });

    it("keeps the Delete Account tab functional", () => {
        render(
            <ProfileModal
                user={mockUser}
                onClose={vi.fn()}
                onUpdate={vi.fn()}
            />,
        );

        fireEvent.click(screen.getByRole("tab", { name: /delete account/i }));

        expect(
            screen.getByText(/permanent account deletion/i),
        ).toBeInTheDocument();
        expect(
            screen.getByLabelText(/enter your password to confirm/i),
        ).toBeInTheDocument();
    });
});
