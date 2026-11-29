import { useCallback, useEffect, useRef, useState } from "react";

export type CursorPage<T> = {
  items: T[];
  total?: number;
  next_cursor: string | null;
};

/**
 * Cursor-history pagination hook. Keeps a stack of visited cursors so users
 * can step Forward, Back, or jump to First page without duplicating state or
 * accumulating unbounded rows in memory on mobile.
 */
export function useCursorPagination<T>(
  fetcher: (cursor: string | null) => Promise<CursorPage<T>>,
  deps: readonly unknown[],
  pageSize = 25
) {
  const [items, setItems] = useState<T[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [cursorStack, setCursorStack] = useState<(string | null)[]>([null]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestRef = useRef(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const page = cursorStack.length;
  const currentCursor = cursorStack[cursorStack.length - 1] ?? null;

  const loadPage = useCallback(async (targetCursor: string | null) => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError("");
    try {
      const res = await fetcherRef.current(targetCursor);
      if (requestId !== requestRef.current) return;
      setItems(res.items);
      setTotal(typeof res.total === "number" ? res.total : res.items.length);
      setNextCursor(res.next_cursor ?? null);
    } catch (e: any) {
      if (requestId !== requestRef.current) return;
      setError(e?.message || "Could not load records.");
    } finally {
      if (requestId === requestRef.current) {
        setLoading(false);
      }
    }
  }, []);

  // Reset to page 1 whenever filter dependencies change.
  useEffect(() => {
    setCursorStack([null]);
    void loadPage(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadPage, ...deps]);

  const goNext = useCallback(() => {
    if (loading || !nextCursor) return;
    const target = nextCursor;
    setCursorStack((prev) => [...prev, target]);
    void loadPage(target);
  }, [loading, nextCursor, loadPage]);

  const goPrev = useCallback(() => {
    if (loading || cursorStack.length <= 1) return;
    const nextStack = cursorStack.slice(0, -1);
    const target = nextStack[nextStack.length - 1] ?? null;
    setCursorStack(nextStack);
    void loadPage(target);
  }, [loading, cursorStack, loadPage]);

  const goFirst = useCallback(() => {
    if (loading || cursorStack.length <= 1) return;
    setCursorStack([null]);
    void loadPage(null);
  }, [loading, cursorStack.length, loadPage]);

  const refresh = useCallback(() => {
    void loadPage(currentCursor);
  }, [loadPage, currentCursor]);

  const totalPages = total > 0 ? Math.max(1, Math.ceil(total / pageSize)) : page + (nextCursor ? 1 : 0);

  return {
    items,
    setItems,
    total,
    setTotal,
    page,
    pageSize,
    totalPages,
    hasPrev: cursorStack.length > 1,
    hasNext: Boolean(nextCursor),
    loading,
    error,
    goNext,
    goPrev,
    goFirst,
    refresh,
  };
}
