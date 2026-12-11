import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PasswordRequirements from "./PasswordRequirements.jsx";
import {
  PASSWORD_REQUIREMENTS,
  validatePasswordStrength,
} from "../../utils/passwordValidator";

describe("PasswordRequirements", () => {
  it("displays all validation criteria before the user starts typing", () => {
    render(<PasswordRequirements password="" />);

    expect(screen.getByText("Password requirements:")).toBeInTheDocument();
    for (const rule of PASSWORD_REQUIREMENTS) {
      expect(screen.getByText(rule.label)).toBeInTheDocument();
    }
  });

  it("matches validatePasswordStrength for weak and strong passwords", () => {
    expect(validatePasswordStrength("")).toBe("Password is required.");
    expect(validatePasswordStrength("Abc1!"))
      .toBe("Password must be at least 8 characters long.");
    expect(validatePasswordStrength("abcdefg1!"))
      .toBe("Password must contain at least one uppercase letter (A-Z).");
    expect(validatePasswordStrength("ABCDEFG1!"))
      .toBe("Password must contain at least one lowercase letter (a-z).");
    expect(validatePasswordStrength("Abcdefgh!"))
      .toBe("Password must contain at least one number (0-9).");
    expect(validatePasswordStrength("Abcdefg1"))
      .toBe("Password must contain at least one special character (!@#$%^&*...).");
    expect(validatePasswordStrength("Solomon@1")).toBeNull();
  });
});
