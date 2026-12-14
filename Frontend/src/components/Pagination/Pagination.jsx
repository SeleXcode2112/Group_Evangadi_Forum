import React, { useState, useRef, useEffect, useId, useCallback } from "react";
import { createPortal } from "react-dom";
import "./Pagination.css";

const DEFAULT_PAGE_SIZE_OPTIONS = [5, 10, 25, 50, 100, 500, 1000];

export default function Pagination({
  currentPage,
  totalPages,
  totalItems,
  itemsPerPage = 5,
  onPageChange,
  onItemsPerPageChange,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  ariaLabel = "Questions pagination",
}) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState({});
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const optionRefs = useRef({});
  const labelId = useId();
  const triggerId = useId();
  const listboxId = useId();

  const hasPageSizeSelector = typeof onItemsPerPageChange === "function";

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const menuMaxHeight = 232;
    const gap = 4;
    const spaceAbove = rect.top;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceAbove >= menuMaxHeight || spaceAbove >= spaceBelow;
    const minWidth = Math.max(rect.width + 28, 96);
    const maxLeft = Math.max(8, window.innerWidth - minWidth - 8);
    const left = Math.min(Math.max(8, rect.left), maxLeft);

    if (openUpward) {
      setMenuStyle({
        position: "fixed",
        left: `${left}px`,
        bottom: `${Math.max(8, window.innerHeight - rect.top + gap)}px`,
        minWidth: `${minWidth}px`,
        maxHeight: `${Math.min(menuMaxHeight, Math.max(120, spaceAbove - 12))}px`,
      });
    } else {
      setMenuStyle({
        position: "fixed",
        left: `${left}px`,
        top: `${rect.bottom + gap}px`,
        minWidth: `${minWidth}px`,
        maxHeight: `${Math.min(menuMaxHeight, Math.max(120, spaceBelow - 12))}px`,
      });
    }
  }, []);

  useEffect(() => {
    if (!isMenuOpen) return undefined;

    updateMenuPosition();

    const selectedEl = optionRefs.current[itemsPerPage];
    if (selectedEl && typeof selectedEl.scrollIntoView === "function") {
      selectedEl.scrollIntoView({ block: "nearest" });
    }

    const handlePointerDown = (event) => {
      if (
        triggerRef.current?.contains(event.target) ||
        menuRef.current?.contains(event.target)
      ) {
        return;
      }
      setIsMenuOpen(false);
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setIsMenuOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleScroll = (event) => {
      if (menuRef.current && menuRef.current.contains(event.target)) {
        return;
      }
      updateMenuPosition();
    };

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", handleScroll, true);

    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [isMenuOpen, itemsPerPage, updateMenuPosition]);

  if (!totalItems || totalItems <= 0) {
    return null;
  }

  if (!hasPageSizeSelector && (!totalPages || totalPages <= 1)) {
    return null;
  }

  const safeTotalPages = Math.max(
    1,
    totalPages || Math.ceil(totalItems / itemsPerPage),
  );
  const safeCurrentPage = Math.min(Math.max(1, currentPage || 1), safeTotalPages);
  const startItem = (safeCurrentPage - 1) * itemsPerPage + 1;
  const endItem = Math.min(safeCurrentPage * itemsPerPage, totalItems);

  const normalizedOptions = Array.from(
    new Set([...pageSizeOptions, itemsPerPage].filter((n) => Number.isFinite(n) && n > 0)),
  ).sort((a, b) => a - b);

  const handleSelectPageSize = (nextSize) => {
    setIsMenuOpen(false);
    if (nextSize !== itemsPerPage) {
      onItemsPerPageChange(nextSize);
      if (safeCurrentPage !== 1 && typeof onPageChange === "function") {
        onPageChange(1);
      }
    }
    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!isMenuOpen) {
        setIsMenuOpen(true);
      }
    }
  };

  const handleMenuKeyDown = (event) => {
    const buttons = Array.from(
      menuRef.current?.querySelectorAll('[role="option"]') || [],
    );
    if (buttons.length === 0) return;

    const currentIndex = buttons.indexOf(document.activeElement);

    if (event.key === "ArrowDown") {
      event.preventDefault();
      const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % buttons.length : 0;
      buttons[nextIndex].focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const prevIndex =
        currentIndex >= 0
          ? (currentIndex - 1 + buttons.length) % buttons.length
          : buttons.length - 1;
      buttons[prevIndex].focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      buttons[0].focus();
    } else if (event.key === "End") {
      event.preventDefault();
      buttons[buttons.length - 1].focus();
    }
  };

  const dropdownMenu =
    isMenuOpen && hasPageSizeSelector && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-labelledby={labelId}
            className="pagination__sizeMenu"
            style={menuStyle}
            onKeyDown={handleMenuKeyDown}
          >
            {normalizedOptions.map((option) => {
              const isSelected = option === itemsPerPage;
              return (
                <button
                  key={option}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  ref={(el) => {
                    if (el) optionRefs.current[option] = el;
                  }}
                  className={`pagination__sizeOption ${
                    isSelected ? "pagination__sizeOption--selected" : ""
                  }`}
                  onClick={() => handleSelectPageSize(option)}
                >
                  {option}
                </button>
              );
            })}
          </div>,
          document.body,
        )
      : null;

  return (
    <nav
      className={`pagination ${
        hasPageSizeSelector ? "pagination--withSizeSelector" : ""
      }`}
      aria-label={ariaLabel}
    >
      {hasPageSizeSelector && (
        <div className="pagination__perPage">
          <span id={labelId} className="pagination__perPageLabel">
            Items per page
          </span>
          <button
            ref={triggerRef}
            id={triggerId}
            type="button"
            className={`pagination__sizeTrigger ${
              isMenuOpen ? "pagination__sizeTrigger--open" : ""
            }`}
            aria-haspopup="listbox"
            aria-expanded={isMenuOpen}
            aria-controls={isMenuOpen ? listboxId : undefined}
            aria-labelledby={`${labelId} ${triggerId}`}
            onClick={() => setIsMenuOpen((prev) => !prev)}
            onKeyDown={handleTriggerKeyDown}
          >
            <span className="pagination__sizeValue">{itemsPerPage}</span>
            <svg
              className={`pagination__sizeCaret ${
                isMenuOpen ? "pagination__sizeCaret--open" : ""
              }`}
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
              aria-hidden="true"
            >
              <path d="M3 4.5L6 7.5L9 4.5H3Z" fill="currentColor" />
            </svg>
          </button>
          {dropdownMenu}
        </div>
      )}

      <div className="pagination__controls">
        {/* Go to first page */}
        <button
          type="button"
          className="pagination__button"
          disabled={safeCurrentPage === 1}
          onClick={() => onPageChange(1)}
          aria-label="First page"
        >
          |‹
        </button>

        {/* Previous page */}
        <button
          type="button"
          className="pagination__button"
          disabled={safeCurrentPage === 1}
          onClick={() => onPageChange(safeCurrentPage - 1)}
          aria-label="Previous page"
        >
          ‹
        </button>

        {/* Display question range */}
        <span className="pagination__info">
          {startItem}-{endItem} of {totalItems}
        </span>

        {/* Next page */}
        <button
          type="button"
          className="pagination__button"
          disabled={safeCurrentPage === safeTotalPages}
          onClick={() => onPageChange(safeCurrentPage + 1)}
          aria-label="Next page"
        >
          ›
        </button>

        {/* Go to last page */}
        <button
          type="button"
          className="pagination__button"
          disabled={safeCurrentPage === safeTotalPages}
          onClick={() => onPageChange(safeTotalPages)}
          aria-label="Last page"
        >
          ›|
        </button>
      </div>
    </nav>
  );
}
