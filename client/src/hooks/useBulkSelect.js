import { useState, useMemo, useCallback } from 'react';

export function useBulkSelect(items = [], getId = (item) => item?._id) {
  const [selectedIds, setSelectedIds] = useState([]);

  const visibleIds = useMemo(
    () => (Array.isArray(items) ? items.map(getId).filter(Boolean) : []),
    [items, getId]
  );

  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const someVisibleSelected =
    visibleIds.some((id) => selectedIds.includes(id)) && !allVisibleSelected;

  const handleSelectAll = useCallback(
    (e) => {
      if (e.target.checked) {
        setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
      } else {
        const visibleSet = new Set(visibleIds);
        setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
      }
    },
    [visibleIds]
  );

  const toggleSelect = useCallback((id, e) => {
    if (e) e.stopPropagation();
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const clearSelection = useCallback(() => setSelectedIds([]), []);

  return {
    selectedIds,
    setSelectedIds,
    allVisibleSelected,
    someVisibleSelected,
    handleSelectAll,
    toggleSelect,
    clearSelection,
  };
}

export default useBulkSelect;
