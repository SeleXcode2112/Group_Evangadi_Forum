import React from "react";
import "./Pagination.css";

export default function Pagination({
  currentPage,
  totalPages,
  totalItems,
  itemsPerPage = 10,
  onPageChange,
}) {
  if (!totalPages || totalPages <= 1) {
    return null;
  }

  const startItem = (currentPage - 1) * itemsPerPage + 1;
  const endItem = Math.min(currentPage * itemsPerPage, totalItems);

  return (
    <nav className="pagination" aria-label="Questions pagination">
      {/* Go to first page */}
      <button
        type="button"
        className="pagination__button"
        disabled={currentPage === 1}
        onClick={() => onPageChange(1)}
        aria-label="First page"
      >
        |‹
      </button>

      {/* Previous page */}
      <button
        type="button"
        className="pagination__button"
        disabled={currentPage === 1}
        onClick={() => onPageChange(currentPage - 1)}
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
        disabled={currentPage === totalPages}
        onClick={() => onPageChange(currentPage + 1)}
        aria-label="Next page"
      >
        ›
      </button>

      {/* Go to last page */}
      <button
        type="button"
        className="pagination__button"
        disabled={currentPage === totalPages}
        onClick={() => onPageChange(totalPages)}
        aria-label="Last page"
      >
        ›|
      </button>
    </nav>
  );
}
