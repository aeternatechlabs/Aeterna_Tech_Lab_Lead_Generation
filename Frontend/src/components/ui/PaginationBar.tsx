import React from 'react';

interface PaginationBarProps {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (page: number) => void;
}

function getPageItems(current: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const items: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);

  if (start > 2) items.push('ellipsis');
  for (let p = start; p <= end; p += 1) {
    items.push(p);
  }
  if (end < totalPages - 1) items.push('ellipsis');
  items.push(totalPages);
  return items;
}

export function PaginationBar({
  page,
  totalPages,
  total,
  onPageChange,
}: PaginationBarProps) {
  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.min(safeTotalPages, Math.max(1, page));
  const pages = getPageItems(safePage, safeTotalPages);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#52584D]">
      <span>
        Showing page <strong className="text-[#181A17]">{safePage}</strong> of{' '}
        <strong className="text-[#181A17]">{safeTotalPages}</strong> (
        {total.toLocaleString()} total)
      </span>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] font-medium text-[#181A17] hover:bg-[#EBE6D8] disabled:opacity-50"
        >
          Previous
        </button>

        {pages.map((item, idx) =>
          item === 'ellipsis' ? (
            <span
              key={`e-${idx}`}
              className="px-1.5 text-[#52584D] select-none"
              aria-hidden="true"
            >
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              aria-current={item === safePage ? 'page' : undefined}
              onClick={() => onPageChange(item)}
              className={`min-w-[36px] min-h-[36px] px-2.5 py-1.5 rounded-lg border text-xs font-semibold tabular-nums transition-colors ${
                item === safePage
                  ? 'border-[#39462D] bg-[#39462D] text-[#F7F5EF]'
                  : 'border-[#D8D2C2] bg-[#FCFBF8] text-[#181A17] hover:bg-[#EBE6D8]'
              }`}
            >
              {item}
            </button>
          ),
        )}

        <button
          type="button"
          disabled={safePage >= safeTotalPages}
          onClick={() => onPageChange(Math.min(safeTotalPages, safePage + 1))}
          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#D8D2C2] bg-[#FCFBF8] font-medium text-[#181A17] hover:bg-[#EBE6D8] disabled:opacity-50"
        >
          Next
        </button>
      </div>
    </div>
  );
}
