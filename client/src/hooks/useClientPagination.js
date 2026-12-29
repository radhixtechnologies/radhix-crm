import { useEffect, useMemo, useState } from 'react';

/**
 * Clean client-side pagination hook for lists already loaded in memory.
 * Automatically clamps `page` if filters shrink the result set.
 */
export default function useClientPagination(items = [], initialLimit = 10) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(initialLimit);

  const total = Array.isArray(items) ? items.length : 0;
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, limit)));

  useEffect(() => {
    if (page > totalPages) {
      setPage(1);
    }
  }, [page, totalPages]);

  const pageItems = useMemo(() => {
    if (!Array.isArray(items) || items.length === 0) return [];
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * limit;
    return items.slice(start, start + limit);
  }, [items, page, limit, totalPages]);

  const handleLimitChange = (nextLimit) => {
    setLimit(nextLimit);
    setPage(1);
  };

  return {
    page: Math.min(Math.max(1, page), totalPages),
    limit,
    total,
    totalPages,
    pageItems,
    setPage,
    setLimit: handleLimitChange,
  };
}
