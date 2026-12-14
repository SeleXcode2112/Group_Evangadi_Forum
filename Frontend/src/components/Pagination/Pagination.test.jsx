import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import Pagination from "./Pagination";

describe("Pagination", () => {
  it("renders null when totalItems is 0", () => {
    const { container } = render(
      <Pagination
        currentPage={1}
        totalPages={0}
        totalItems={0}
        itemsPerPage={10}
        onPageChange={vi.fn()}
        onItemsPerPageChange={vi.fn()}
      />,
    );

    expect(container.firstChild).toBeNull();
  });

  it("renders null for single page when onItemsPerPageChange is not provided", () => {
    const { container } = render(
      <Pagination
        currentPage={1}
        totalPages={1}
        totalItems={4}
        itemsPerPage={10}
        onPageChange={vi.fn()}
      />,
    );

    expect(container.firstChild).toBeNull();
  });

  it("keeps rendering on a single page when onItemsPerPageChange is provided", () => {
    render(
      <Pagination
        currentPage={1}
        totalPages={1}
        totalItems={8}
        itemsPerPage={10}
        onPageChange={vi.fn()}
        onItemsPerPageChange={vi.fn()}
      />,
    );

    expect(screen.getByText("Items per page")).toBeInTheDocument();
    expect(screen.getByText("1-8 of 8")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  });

  it("opens the items-per-page menu with expected options and updates selection", () => {
    const onPageChange = vi.fn();
    const onItemsPerPageChange = vi.fn();

    render(
      <Pagination
        currentPage={2}
        totalPages={5}
        totalItems={45}
        itemsPerPage={10}
        onPageChange={onPageChange}
        onItemsPerPageChange={onItemsPerPageChange}
      />,
    );

    expect(screen.getByText("11-20 of 45")).toBeInTheDocument();

    const trigger = screen.getByRole("button", { name: /Items per page/i });
    fireEvent.click(trigger);

    const listbox = screen.getByRole("listbox");
    expect(listbox).toBeInTheDocument();

    for (const value of ["5", "10", "25", "50", "100", "500", "1000"]) {
      expect(screen.getByRole("option", { name: value })).toBeInTheDocument();
    }

    expect(screen.getByRole("option", { name: "10" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    fireEvent.click(screen.getByRole("option", { name: "25" }));

    expect(onItemsPerPageChange).toHaveBeenCalledWith(25);
    expect(onPageChange).toHaveBeenCalledWith(1);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("closes the dropdown on Escape and outside pointerdown", () => {
    render(
      <Pagination
        currentPage={1}
        totalPages={3}
        totalItems={25}
        itemsPerPage={10}
        onPageChange={vi.fn()}
        onItemsPerPageChange={vi.fn()}
      />,
    );

    const trigger = screen.getByRole("button", { name: /Items per page/i });

    fireEvent.click(trigger);
    expect(screen.getByRole("listbox")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    fireEvent.click(trigger);
    expect(screen.getByRole("listbox")).toBeInTheDocument();

    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});
